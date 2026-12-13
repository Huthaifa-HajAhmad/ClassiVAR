"""Tests for scripts/release-integrity.py: the release gate and the checksum files.

Run from the repository root: python -m unittest discover -s scripts -p "test_*.py"
"""

import hashlib
import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).with_name("release-integrity.py")
_spec = importlib.util.spec_from_file_location("release_integrity", SCRIPT)
release = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(release)

HEAD = "1" * 40
OTHER = "2" * 40
CARGO_TOML = '[workspace]\nmembers = []\n\n[workspace.package]\nversion = "1.0.0"\n'
CHANGELOG = "# Changelog\n\n## Unreleased\n\n- next\n\n## 1.0.0 (2026-11-22)\n\n- first\n"
TAG_LINE = f"{HEAD}\trefs/tags/v1.0.0\n"


def guard(**overrides):
    """Run the gate on a release that passes, with some inputs changed."""
    inputs = {
        "cargo_toml": CARGO_TOML,
        "changelog": CHANGELOG,
        "ref_type": "tag",
        "ref_name": "v1.0.0",
        "head": HEAD,
        "remote_tags": TAG_LINE,
        "releases": "",
    }
    inputs.update(overrides)
    return release.guard(**inputs)


class ReadVersionTests(unittest.TestCase):
    def test_reads_the_workspace_package_version(self):
        self.assertEqual(release.read_version(CARGO_TOML), "1.0.0")

    def test_refuses_a_manifest_without_a_workspace_version(self):
        with self.assertRaisesRegex(release.ReleaseError, "no version"):
            release.read_version("[package]\nname = 'x'\n")


class TagCommitTests(unittest.TestCase):
    def test_a_plain_tag_gives_the_commit_it_names(self):
        self.assertEqual(release.tag_commit(TAG_LINE, "v1.0.0"), HEAD)

    def test_an_annotated_tag_gives_the_commit_it_points_to(self):
        remote = f"{OTHER}\trefs/tags/v1.0.0\n{HEAD}\trefs/tags/v1.0.0^{{}}\n"
        self.assertEqual(release.tag_commit(remote, "v1.0.0"), HEAD)

    def test_a_missing_tag_gives_none(self):
        self.assertIsNone(release.tag_commit(f"{HEAD}\trefs/tags/v0.9.0\n", "v1.0.0"))

    def test_a_longer_tag_name_is_not_a_match(self):
        self.assertIsNone(release.tag_commit(f"{HEAD}\trefs/tags/v1.0.0-rc1\n", "v1.0.0"))


class ChangelogTests(unittest.TestCase):
    def test_finds_the_section_for_the_version(self):
        self.assertTrue(release.has_changelog_section(CHANGELOG, "1.0.0"))

    def test_a_longer_version_number_is_not_a_match(self):
        self.assertFalse(release.has_changelog_section("## 1.0.01 (2026-12-01)\n", "1.0.0"))

    def test_the_unreleased_heading_is_not_a_version(self):
        self.assertFalse(release.has_changelog_section("## Unreleased\n", "1.0.0"))


class GuardTests(unittest.TestCase):
    def test_a_new_tag_on_the_checked_out_commit_creates_the_release(self):
        self.assertEqual(guard(), "create")

    def test_a_tag_run_must_name_the_version_in_cargo_toml(self):
        with self.assertRaisesRegex(release.ReleaseError, "does not match"):
            guard(ref_name="v0.9.0")

    def test_a_manual_run_is_checked_by_the_tag_alone(self):
        self.assertEqual(guard(ref_type="branch", ref_name="main"), "create")

    def test_the_changelog_needs_a_section_for_the_version(self):
        with self.assertRaisesRegex(release.ReleaseError, "CHANGELOG.md"):
            guard(changelog="## Unreleased\n")

    def test_the_tag_must_be_on_origin(self):
        with self.assertRaisesRegex(release.ReleaseError, "not on origin"):
            guard(remote_tags="")

    def test_the_tag_must_point_at_the_commit_being_built(self):
        with self.assertRaisesRegex(release.ReleaseError, "points to"):
            guard(remote_tags=f"{OTHER}\trefs/tags/v1.0.0\n")

    def test_an_annotated_tag_is_checked_by_the_commit_it_points_to(self):
        remote = f"{OTHER}\trefs/tags/v1.0.0\n{HEAD}\trefs/tags/v1.0.0^{{}}\n"
        self.assertEqual(guard(remote_tags=remote), "create")

    def test_a_published_release_is_never_replaced_even_on_a_rerun(self):
        with self.assertRaisesRegex(release.ReleaseError, "published"):
            guard(releases="v1.0.0 false\n")

    def test_a_draft_release_is_refilled(self):
        self.assertEqual(guard(releases="v1.0.0 true\n"), "update-draft")

    def test_releases_for_other_tags_are_ignored(self):
        self.assertEqual(guard(releases="v0.9.0 false\n"), "create")


class ChecksumTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.folder = Path(tmp.name)

    def write(self, name, data=b"installer bytes"):
        (self.folder / name).write_bytes(data)
        return hashlib.sha256(data).hexdigest()

    def listing(self, name, lines):
        (self.folder / name).write_text(lines, encoding="utf-8")

    def merge_with_draft(self, names, is_draft=True):
        self.write("current.exe")
        self.listing("SHA256SUMS-Windows.txt", release.write_checksums(self.folder))
        draft = {"isDraft": is_draft, "assets": [{"name": name} for name in names]}
        self.listing("draft.json", json.dumps(draft))
        return subprocess.run(
            [sys.executable, str(SCRIPT), "merge", self.folder, self.folder / "SHA256SUMS",
             "--draft", self.folder / "draft.json"], capture_output=True, text=True, check=False,
        )

    def test_draft_refuses_installers_missing_from_the_new_release(self):
        result = self.merge_with_draft(["current.exe", "old.exe", "older.DMG"])
        self.assertEqual(result.returncode, 1, result.stderr)
        self.assertIn("old.exe", result.stderr)
        self.assertIn("older.DMG", result.stderr)
        self.assertFalse((self.folder / "SHA256SUMS").exists())

    def test_draft_can_hold_matching_installers_and_unrelated_files(self):
        result = self.merge_with_draft(["current.exe", "README.txt", "SHA256SUMS"])
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_refill_rechecks_draft_status(self):
        result = self.merge_with_draft(["current.exe"], is_draft=False)
        self.assertEqual(result.returncode, 1, result.stderr)
        self.assertIn("published", result.stderr)

    def test_lists_each_installer_once_in_name_order(self):
        win = self.write("ClassiVAR-win.exe", b"win")
        mac = self.write("ClassiVAR-mac.dmg", b"mac")
        self.write("notes.txt")
        self.assertEqual(
            release.write_checksums(self.folder),
            f"{mac}  ClassiVAR-mac.dmg\n{win}  ClassiVAR-win.exe\n",
        )

    def test_a_folder_without_installers_is_an_error(self):
        self.write("notes.txt")
        with self.assertRaisesRegex(release.ReleaseError, "no installer"):
            release.write_checksums(self.folder)

    def test_merge_writes_one_sorted_list_for_every_platform(self):
        win = self.write("ClassiVAR-win.exe", b"win")
        mac = self.write("ClassiVAR-mac.dmg", b"mac")
        self.listing("SHA256SUMS-Windows.txt", f"{win}  ClassiVAR-win.exe\n")
        self.listing("SHA256SUMS-macOS.txt", f"{mac}  ClassiVAR-mac.dmg\n")
        self.assertEqual(
            release.merge_checksums(self.folder),
            f"{mac}  ClassiVAR-mac.dmg\n{win}  ClassiVAR-win.exe\n",
        )

    def test_merge_refuses_an_installer_that_changed_after_its_checksum_was_written(self):
        self.write("ClassiVAR-win.exe", b"changed")
        old = hashlib.sha256(b"original").hexdigest()
        self.listing("SHA256SUMS-Windows.txt", f"{old}  ClassiVAR-win.exe\n")
        with self.assertRaisesRegex(release.ReleaseError, "does not match"):
            release.merge_checksums(self.folder)

    def test_merge_refuses_an_installer_that_has_no_checksum(self):
        self.write("ClassiVAR-win.exe")
        self.write("ClassiVAR-mac.dmg")
        win = hashlib.sha256(b"installer bytes").hexdigest()
        self.listing("SHA256SUMS-Windows.txt", f"{win}  ClassiVAR-win.exe\n")
        with self.assertRaisesRegex(release.ReleaseError, "no checksum for ClassiVAR-mac.dmg"):
            release.merge_checksums(self.folder)

    def test_merge_refuses_a_listed_file_that_is_missing(self):
        self.listing("SHA256SUMS-Windows.txt", f"{'a' * 64}  ghost.exe\n")
        with self.assertRaisesRegex(release.ReleaseError, "missing"):
            release.merge_checksums(self.folder)

    def test_merge_refuses_a_folder_with_no_checksum_listing(self):
        self.write("ClassiVAR-win.exe")
        with self.assertRaisesRegex(release.ReleaseError, "no checksum listing"):
            release.merge_checksums(self.folder)

    def test_merge_refuses_a_file_listed_under_two_platforms(self):
        win = self.write("ClassiVAR-win.exe")
        self.listing("SHA256SUMS-Windows.txt", f"{win}  ClassiVAR-win.exe\n")
        self.listing("SHA256SUMS-macOS.txt", f"{win}  ClassiVAR-win.exe\n")
        with self.assertRaisesRegex(release.ReleaseError, "two checksum files"):
            release.merge_checksums(self.folder)

    def test_a_listed_name_must_be_a_plain_file_name(self):
        self.listing("SHA256SUMS-Windows.txt", f"{'a' * 64}  ../outside.exe\n")
        with self.assertRaisesRegex(release.ReleaseError, "plain file name"):
            release.merge_checksums(self.folder)


class CommandLineTests(unittest.TestCase):
    def run_guard(self, remote_tags):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        cargo = Path(tmp.name, "Cargo.toml")
        changelog = Path(tmp.name, "CHANGELOG.md")
        cargo.write_text(CARGO_TOML, encoding="utf-8")
        changelog.write_text(CHANGELOG, encoding="utf-8")
        return subprocess.run(
            [
                sys.executable, str(SCRIPT), "guard",
                "--cargo-toml", str(cargo), "--changelog", str(changelog),
                "--ref-type", "tag", "--ref-name", "v1.0.0", "--head", HEAD,
                "--remote-tags", remote_tags, "--releases", "",
            ],
            capture_output=True,
            text=True,
            check=False,
        )

    def test_guard_prints_the_plan_for_a_new_release(self):
        result = self.run_guard(TAG_LINE)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), "create")

    def test_a_failed_check_exits_non_zero_with_an_error_annotation(self):
        result = self.run_guard("")
        self.assertEqual(result.returncode, 1)
        self.assertIn("::error::", result.stderr)


if __name__ == "__main__":
    unittest.main()
