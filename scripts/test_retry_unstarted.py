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


if __name__ == "__main__":
    unittest.main()
