"""Regression checks for the repository checks."""

import unittest
from check_quality import production_lines, exceeds_limit, same_report


class QualityTests(unittest.TestCase):
    def test_only_a_trailing_test_module_is_free(self):
        body = "fn main() {}\n#[cfg(test)]\nmod tests {\n    fn test() {}\n}\n"
        self.assertEqual(production_lines(body), 1)
        self.assertEqual(production_lines(body + "fn more() {}\n"), 6)

    def test_existing_exceptions_cannot_grow_or_transfer(self):
        self.assertFalse(exceeds_limit("case.rs", "check", 53, 50))
        self.assertTrue(exceeds_limit("case.rs", "check", 54, 50))
        self.assertTrue(exceeds_limit("case.rs", "another", 51, 50))
        self.assertTrue(exceeds_limit("case.rs", "check", 11, 10))

    def test_only_line_endings_may_differ(self):
        self.assertTrue(same_report(b"score\r\n", b"score\n"))
        self.assertFalse(same_report(b"score 1\n", b"score 2\n"))
