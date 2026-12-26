"""Restarts a failed run when the only problem is that GitHub had no machine for a job.

Usage: python scripts/retry-unstarted.py OWNER/REPO RUN_ID [--dry-run]

GitHub lends a machine (a "runner") to each job. When none is free, the job is cancelled before
it starts and the run is marked as failed, although nothing was tested. A run with any other
problem is left alone. Needs the `gh` command, signed in.
"""

import argparse
import json
import subprocess
import time
from collections.abc import Callable

NO_MACHINE = "was not acquired by Runner"
MAX_RUN_ATTEMPT = 4


def wait_for_completion(
    fetch_run: Callable[[], dict],
    sleep: Callable[[float], None] = time.sleep,
    attempts: int = 12,
    interval: float = 5.0,
) -> dict:
    """Poll until the dispatched parent run finishes its own tail job."""
    run = fetch_run()
    for _ in range(attempts - 1):
        if run.get("status") == "completed":
            return run
        sleep(interval)
        run = fetch_run()
    return run


def run_is_retryable(run: dict) -> bool:
    """Only completed failed runs under the retry cap may be restarted."""
    return (
        run.get("status") == "completed"
        and run.get("conclusion") == "failure"
        and int(run.get("run_attempt") or 0) < MAX_RUN_ATTEMPT
    )


def newest_run_for_ref(workflow_runs: list[dict], head_branch: str | None) -> int | None:
    """Return the newest run id matching `head_branch` (branch or tag), client-side."""
    if not head_branch:
        return None
    for run in workflow_runs:
        if run.get("head_branch") == head_branch:
            return run["id"]
    return None


def should_restart(run_id: int, newest_run_id: int | None, jobs: list[dict], notes: Callable[[int], list[str]]) -> bool:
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
    run = wait_for_completion(lambda: json.loads(gh("api", f"{base}/actions/runs/{args.run_id}")))
    if not run_is_retryable(run):
        print("Leaving the run as it is.")
        return

    workflow_runs = json.loads(gh("api", f"{base}/actions/workflows/{run['workflow_id']}/runs?per_page=30"))[
        "workflow_runs"
    ]
    newest = newest_run_for_ref(workflow_runs, run.get("head_branch"))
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
