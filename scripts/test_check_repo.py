"""Tests for scripts/check_repo.py."""

from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from check_repo import ROADMAP, RULES as RULES_FILE, damaged, rule_change_problems

SCRIPT = Path(__file__).with_name("check_repo.py")

RULES = '# note\n[meta]\nversion = "{version}"\n[class_min_points]\nlikely_pathogenic = {limit}\n'


def rules(version="1", limit=6):
    return RULES.format(version=version, limit=limit)


class DamagedText(unittest.TestCase):
    def test_text_read_with_the_wrong_encoding_is_found(self):
        for good in ["•", "·", "→", "é", "’", "α", "μ"]:
            bad = good.encode("utf-8").decode("cp1252", errors="ignore")
            if len(bad) < len(good.encode("utf-8")):
                continue  # this character has a byte Windows-1252 cannot show
            self.assertEqual(list(damaged(f"fine\na {bad} b")), [(2, bad)], good)

    def test_damage_is_found_next_to_a_real_symbol(self):
        bullet = "•".encode("utf-8").decode("cp1252")
        self.assertEqual(list(damaged(f"{bullet}·")), [(1, bullet)])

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
        for roadmap in ["", "rules 2.1 changed", "rules 12 changed", "rules 2-draft changed"]:
            self.assertIn("ROADMAP", rule_change_problems(rules(), rules("2", 5), roadmap)[0], roadmap)

    def test_a_branch_behind_main_is_compared_with_the_commit_it_started_from(self):
        with tempfile.TemporaryDirectory() as folder:
            def git(*arguments):
                identity = ["-c", "user.name=Test", "-c", "user.email=test@example.org", "-c", "commit.gpgsign=false"]
                subprocess.run(["git", *identity, *arguments], cwd=folder, check=True, capture_output=True)

            def commit(text):
                Path(folder, RULES_FILE).write_text(text, "utf-8")
                git("add", ".")
                git("commit", "-m", "rules")

            Path(folder, "rules").mkdir()
            Path(folder, "docs").mkdir()
            Path(folder, ROADMAP).write_text("rules 1 and rules 2", "utf-8")
            git("init", "-b", "main")
            commit(rules("1"))
            git("branch", "behind")
            commit(rules("2"))
            git("update-ref", "refs/remotes/origin/main", "main")
            git("checkout", "behind")
            commit(rules("1", limit=5))
            shown = subprocess.run([sys.executable, "-B", SCRIPT, "rules"], cwd=folder, capture_output=True, text=True)
            self.assertIn("still 1", shown.stderr)


if __name__ == "__main__":
    unittest.main()
