"""Tests for scripts/check_repo.py."""

import unittest

from check_repo import damaged, rule_change_problems

RULES = '# note\n[meta]\nversion = "{version}"\n[class_min_points]\nlikely_pathogenic = {limit}\n'


def rules(version="1", limit=6):
    return RULES.format(version=version, limit=limit)


class DamagedText(unittest.TestCase):
    def test_text_read_with_the_wrong_encoding_is_found(self):
        for good in ["•", "·", "→", "é", "’"]:
            bad = good.encode("utf-8").decode("cp1252", errors="ignore")
            if len(bad) < len(good.encode("utf-8")):
                continue  # this character has a byte Windows-1252 cannot show
            self.assertEqual(list(damaged(f"fine\na {bad} b")), [(2, bad)], good)

    def test_real_symbols_and_words_pass(self):
        self.assertEqual(list(damaged("• · → ≥ × ½ ×½ é naïve Â â Ångström “quoted” – café")), [])

    def test_the_replacement_character_is_found(self):
        self.assertEqual(len(list(damaged("a \ufffd b"))), 1)


class RuleVersion(unittest.TestCase):
    def test_a_comment_change_needs_nothing(self):
        self.assertEqual(rule_change_problems(rules(), rules().replace("note", "other"), ""), [])

    def test_a_changed_limit_needs_a_new_version(self):
        problems = rule_change_problems(rules(), rules(limit=5), "rules 1")
        self.assertEqual(len(problems), 1)
        self.assertIn("still 1", problems[0])

    def test_a_new_version_must_be_in_the_roadmap(self):
        self.assertEqual(rule_change_problems(rules(), rules("2", 5), "rules 2 changed"), [])
        self.assertIn("ROADMAP", rule_change_problems(rules(), rules("2", 5), "")[0])


if __name__ == "__main__":
    unittest.main()
