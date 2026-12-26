"""Tests for scripts/retry-unstarted.py: when a failed CI run is restarted by itself.

Run from the repository root: python -m unittest discover -s scripts -p "test_*.py"
"""

import importlib.util
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("retry-unstarted.py")
_spec = importlib.util.spec_from_file_location("retry_unstarted", SCRIPT)
retry = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(retry)

# The notes GitHub attached to a job no machine picked up (run 51537517445).
NO_MACHINE = [
    "The job was not acquired by Runner of type hosted even after multiple attempts",
    "Due to capacity constraints, jobs targeting macOS arm64 runners may experience longer queue times.",
]


def decide(jobs, notes=None, run=1, newest=1):
    """Jobs are given by their results; job number n gets notes[n]."""
    listed = [{"id": number, "conclusion": result} for number, result in enumerate(jobs)]
    return retry.should_restart(run, newest, listed, lambda number: (notes or {}).get(number, []))


class ShouldRestart(unittest.TestCase):
    def test_restarts_when_the_only_problem_is_a_job_without_a_machine(self):
        self.assertTrue(decide(["success", "cancelled", "skipped"], {1: NO_MACHINE}))

    def test_leaves_a_run_with_a_real_failure(self):
        self.assertFalse(decide(["failure", "cancelled"], {1: NO_MACHINE}))

    def test_leaves_a_job_cancelled_for_another_reason(self):
        self.assertFalse(decide(["cancelled"], {0: ["The operation was canceled."]}))

    def test_leaves_a_run_where_nothing_went_wrong(self):
        self.assertFalse(decide(["success", "skipped"]))

    def test_leaves_an_old_run_so_the_newer_one_is_not_cancelled(self):
        self.assertFalse(decide(["cancelled"], {0: NO_MACHINE}, run=1, newest=2))

    def test_restarts_run_51537517445_matrix_shape_with_tail_job(self):
        jobs = [
            {"id": 1, "name": "fmt", "conclusion": "success"},
            {"id": 2, "name": "clippy (windows-latest)", "conclusion": "success"},
            {"id": 3, "name": "clippy (macos-15)", "conclusion": "cancelled"},
            {"id": 4, "name": "test (windows-latest)", "conclusion": "success"},
            {"id": 5, "name": "test (macos-15)", "conclusion": "success"},
            {"id": 6, "name": "build (windows-latest)", "conclusion": "success"},
            {"id": 7, "name": "build (macos-15)", "conclusion": "success"},
            {"id": 8, "name": "audit", "conclusion": "success"},
            {"id": 9, "name": "web", "conclusion": "success"},
            {"id": 10, "name": "retry-unstarted", "conclusion": "success"},
        ]
        self.assertTrue(retry.should_restart(51537517445, 51537517445, jobs, lambda jid: NO_MACHINE if jid == 3 else []))

    def test_leaves_run_when_newest_run_is_unknown(self):
        self.assertFalse(decide(["cancelled"], {0: NO_MACHINE}, run=1, newest=None))


class WaitForCompletion(unittest.TestCase):
    def test_returns_immediately_when_already_completed(self):
        sleeps = []
        run = retry.wait_for_completion(lambda: {"status": "completed", "conclusion": "failure"}, sleep=sleeps.append)
        self.assertEqual(run["status"], "completed")
        self.assertEqual(sleeps, [])

    def test_polls_until_run_completes(self):
        states = iter([
            {"status": "in_progress", "conclusion": None},
            {"status": "in_progress", "conclusion": None},
            {"status": "completed", "conclusion": "failure"},
        ])
        sleeps = []
        run = retry.wait_for_completion(lambda: next(states), sleep=sleeps.append, attempts=5, interval=2.0)
        self.assertEqual(run["status"], "completed")
        self.assertEqual(sleeps, [2.0, 2.0])

    def test_stops_after_attempt_limit_if_never_completed(self):
        sleeps = []
        run = retry.wait_for_completion(
            lambda: {"status": "in_progress", "conclusion": None},
            sleep=sleeps.append,
            attempts=3,
            interval=1.0,
        )
        self.assertEqual(run["status"], "in_progress")
        self.assertEqual(sleeps, [1.0, 1.0])


class RunEligibility(unittest.TestCase):
    def test_accepts_completed_failure_under_attempt_limit(self):
        self.assertTrue(retry.run_is_retryable({"status": "completed", "conclusion": "failure", "run_attempt": 3}))

    def test_rejects_run_at_attempt_limit(self):
        self.assertFalse(retry.run_is_retryable({"status": "completed", "conclusion": "failure", "run_attempt": 4}))

    def test_rejects_non_failure_or_incomplete_run(self):
        self.assertFalse(retry.run_is_retryable({"status": "completed", "conclusion": "success", "run_attempt": 1}))
        self.assertFalse(retry.run_is_retryable({"status": "completed", "conclusion": "cancelled", "run_attempt": 1}))
        self.assertFalse(retry.run_is_retryable({"status": "in_progress", "conclusion": None, "run_attempt": 1}))

    def test_finds_newest_run_for_branch_or_tag_client_side(self):
        runs = [
            {"id": 300, "head_branch": "other"},
            {"id": 250, "head_branch": "v1.0.0"},
            {"id": 100, "head_branch": "v1.0.0"},
        ]
        self.assertEqual(retry.newest_run_for_ref(runs, "v1.0.0"), 250)
        self.assertIsNone(retry.newest_run_for_ref(runs, "v2.0.0"))
        self.assertIsNone(retry.newest_run_for_ref([], "main"))
        self.assertIsNone(retry.newest_run_for_ref(runs, None))


if __name__ == "__main__":
    unittest.main()
