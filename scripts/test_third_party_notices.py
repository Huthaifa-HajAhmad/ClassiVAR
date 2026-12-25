"""Tests for scripts/third_party_notices.py."""

import unittest

from third_party_notices import cargo_packages, missing, notices, web_packages


class Notices(unittest.TestCase):
    def test_our_own_packages_and_repeats_are_left_out(self):
        tree = "classivar v1.0.0 (C:\\x)|MIT\nserde v1.0.1|MIT OR Apache-2.0\n\nserde v1.0.1|MIT OR Apache-2.0 (*)\nodd v2.0.0|\n"
        self.assertEqual(
            cargo_packages(tree),
            [("odd", "2.0.0", "not stated in Cargo metadata"), ("serde", "1.0.1", "MIT OR Apache-2.0")],
        )

    def test_only_web_packages_that_reach_the_user_are_listed(self):
        lock = {"packages": {
            "": {"name": "classivar-web"},
            "node_modules/react": {"version": "19.0.0", "license": "MIT"},
            "node_modules/vite": {"version": "8.0.0", "license": "MIT", "dev": True},
            "node_modules/workbox-core": {"version": "7.0.0", "license": "MIT", "dev": True},
        }}
        self.assertEqual(web_packages(lock), [("react", "19.0.0", "MIT"), ("workbox-core", "7.0.0", "MIT")])

    def test_mozilla_licensed_packages_are_named_first(self):
        text = notices([("dwrote", "0.11.5", "MPL-2.0"), ("serde", "1.0.1", "MIT")], [])
        self.assertIn("\n- dwrote 0.11.5\n", text)
        self.assertNotIn("- serde", text)

    def test_a_package_with_another_version_or_licence_is_missing(self):
        listed = ("serde", "1.0.1", "MIT")
        changed = [("serde", "1.0.2", "MIT"), ("serde", "1.0.1", "Apache-2.0"), ("objc2", "0.6.0", "MIT")]
        self.assertEqual(missing([listed, *changed], notices([listed], [])), changed)


if __name__ == "__main__":
    unittest.main()
