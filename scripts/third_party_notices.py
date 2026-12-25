"""Write THIRD-PARTY-NOTICES.md: every package ClassiVAR ships, its version and its licence.

Usage: python scripts/third_party_notices.py [--check]
With --check nothing is written; the script fails when the file is out of date.
Run both on Windows: cargo picks the packages that macros need for the computer it runs
on, so other systems list a few different ones.
The full licence texts are a separate file, see scripts/third-party-notices.ps1.
"""

import difflib
import json
from pathlib import Path
import subprocess
import sys

NOTICES = Path("THIRD-PARTY-NOTICES.md")
WEB_LOCK = Path("web/package-lock.json")

INTRO = """# Third-party notices

ClassiVAR itself is licensed under MIT OR Apache-2.0 (see LICENSE-MIT and LICENSE-APACHE).
This list covers Cargo workspace dependencies (desktop app, local lookup API, and WebAssembly
engine; build scripts and test-only packages are omitted). The Cargo licence texts are in
THIRD-PARTY-LICENSES.html, which ships with the installers. Where a package offers a choice that includes GPL or LGPL, ClassiVAR uses
its MIT or Apache-2.0 option.

Packages offered under several licences (`A OR B`) can be used under any one of them.
Packages under MPL-2.0 keep their own licence on their own files:
"""
WEB_INTRO = """
## Web runtime packages

Production npm packages (and Workbox service-worker runtime bundled by `vite-plugin-pwa`):
"""
HEADER = "\n| Package | Version | Licence |\n|---|---|---|\n"


def cargo_packages(tree):
    """Read `cargo tree` lines written as "name vX.Y.Z (details)|licence"."""
    rows = set()
    for line in tree.splitlines():
        package, separator, licence = line.partition("|")
        if not separator:
            continue  # a blank line between workspace packages
        licence = licence.removesuffix(" (*)")  # cargo's mark for a package it already listed
        name, version = package.split(" ")[:2]
        if name != "classivar" and not name.startswith("classivar-"):
            rows.add((name, version.removeprefix("v"), licence.strip() or "not stated in Cargo metadata"))
    return sorted(rows)


def web_packages(lock):
    rows = set()
    for key, package in lock["packages"].items():
        if key and (not package.get("dev") or key.startswith("node_modules/workbox-")):
            name = key.removeprefix("node_modules/")
            rows.add((name, package.get("version", ""), package.get("license", "not stated in npm lock")))
    return sorted(rows)


def table(rows):
    return HEADER + "".join(f"| {name} | {version} | {licence} |\n" for name, version, licence in rows)


def notices(cargo, web):
    mpl = "".join(f"- {name} {version}\n" for name, version, licence in cargo if "MPL-2.0" in licence)
    return f"{INTRO}\n{mpl}{table(cargo)}{WEB_INTRO}{table(web)}"


def main():
    command = ["cargo", "--color", "never", "tree", "--workspace", "--locked", "-e", "normal", "--target", "all",
               "--prefix", "none", "--format", "{p}|{l}"]
    tree = subprocess.check_output(command, encoding="utf-8")
    text = notices(cargo_packages(tree), web_packages(json.loads(WEB_LOCK.read_text("utf-8"))))
    if "--check" not in sys.argv:
        NOTICES.write_text(text, encoding="utf-8", newline="\n")
        print(f"Wrote {NOTICES}.")
    elif (written := NOTICES.read_text("utf-8")) != text:
        print(*difflib.unified_diff(written.splitlines(), text.splitlines(), lineterm="", n=0), sep="\n")
        sys.exit(f"{NOTICES} is out of date. Run scripts/third-party-notices.ps1, which also updates the licence texts.")


if __name__ == "__main__":
    main()
