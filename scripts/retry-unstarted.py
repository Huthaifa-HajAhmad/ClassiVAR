"""Restarts a failed run when the only problem is that GitHub had no machine for a job.

Usage: python scripts/retry-unstarted.py OWNER/REPO RUN_ID [--dry-run]

GitHub lends a machine (a "runner") to each job. When none is free, the job is cancelled before
it starts and the run is marked as failed, although nothing was tested. A run with any other
problem is left alone. Needs the `gh` command, signed in.
"""

import argparse
import json
import subprocess
from collections.abc import Callable
from urllib.parse import quote

NO_MACHINE = "was not acquired by Runner"


def should_restart(run_id: int, newest_run_id: int, jobs: list[dict], notes: Callable[[int], list[str]]) -> bool:
    """`notes` gives the messages GitHub attached to a job.

    An old run is never restarted: GitHub would cancel the newer run of the same branch.
    """
    failed = [job for job in jobs if job["conclusion"] not in ("success", "skipped")]
    return (
        run_id == newest_run_id
        and bool(failed)
        and all(
            job["conclusion"] == "cancelled" and any(NO_MACHINE in note for note in notes(job["id"]))
            for job in failed
        )
    )


def gh(*args: str) -> str:
    return subprocess.run(["gh", *args], check=True, capture_output=True, encoding="utf-8").stdout


def main() -> None:
    parser = argparse.ArgumentParser(description="Restart jobs that never got a machine.")
    parser.add_argument("repo")
    parser.add_argument("run_id", type=int)
    parser.add_argument("--dry-run", action="store_true", help="only say what would be done")
    args = parser.parse_args()

    base = f"repos/{args.repo}"
    run = json.loads(gh("api", f"{base}/actions/runs/{args.run_id}"))
    runs = f"{base}/actions/workflows/{run['workflow_id']}/runs?per_page=1&branch={quote(run['head_branch'], safe='')}"
    newest = json.loads(gh("api", runs))["workflow_runs"][0]["id"]
    jobs = json.loads(gh("api", f"{base}/actions/runs/{args.run_id}/jobs?per_page=100"))["jobs"]

    def notes(job_id: int) -> list[str]:
        return [note["message"] for note in json.loads(gh("api", f"{base}/check-runs/{job_id}/annotations"))]

    if not should_restart(args.run_id, newest, jobs, notes):
        print("Leaving the run as it is.")
        return
    print("Restarting the jobs that never got a machine.")
    if not args.dry_run:
        gh("run", "rerun", str(args.run_id), "--failed", "--repo", args.repo)


if __name__ == "__main__":
    main()
