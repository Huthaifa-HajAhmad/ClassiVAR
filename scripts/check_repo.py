"""Checks on the files themselves: damaged text, and rule changes without a new version.

Usage: python scripts/check_repo.py [text] [rules]   (no argument runs both)
"""

from pathlib import Path
import re
import subprocess
import sys
import tomllib

RULES = "rules/acmg-amp-points.toml"
ROADMAP = "docs/ROADMAP.md"
BASE = "origin/main"

# UTF-8 text that was read as Windows-1252: one character turns into two to four odd ones.
# The first of them tells how many there are (accents and symbols, Greek, punctuation, emoji).
DAMAGED = re.compile(r"[\u00c2\u00c3\u00ce\u00cf][^\x00-\x7f]|\u00e2[^\x00-\x7f]{2}|\u00f0[^\x00-\x7f]{3}")
REPLACEMENT = "\ufffd"


def damaged(text):
    """Yield (line number, damaged text) for each place where the encoding went wrong."""
    for number, line in enumerate(text.splitlines(), 1):
        if REPLACEMENT in line:
            yield number, REPLACEMENT
        for match in DAMAGED.finditer(line):
            try:
                match[0].encode("cp1252").decode("utf-8")
            except UnicodeError:
                continue
            yield number, match[0]


def text():
    names = subprocess.check_output(["git", "ls-files", "-z", "--cached", "--others", "--exclude-standard"])
    for name in filter(None, names.decode("utf-8").split("\0")):
        path = Path(name)
        content = path.read_bytes() if path.is_file() else b""
        if b"\0" in content:
            continue  # an image or a font
        try:
            decoded = content.decode("utf-8")
        except UnicodeDecodeError:
            yield f"{name} is not UTF-8."
            continue
        for number, found in damaged(decoded):
            yield f"{name}:{number} has damaged text {found!a}. A script probably read the file with the wrong encoding."


def rule_change_problems(before, after, roadmap):
    """A changed rule needs a new version, and the roadmap must name that version. Comments may change freely."""
    old, new = tomllib.loads(before), tomllib.loads(after)
    if old == new:
        return []
    version = new["meta"]["version"]
    problems = []
    if old["meta"]["version"] == version:
        problems.append(f"{RULES} changed but its version is still {version}. Give it a new version.")
    # The whole version, so that 0.15.3 is not found inside 0.15.30.
    if not re.search(rf"(?<![\w.-]){re.escape(version)}(?![\w-]|\.\d)", roadmap):
        problems.append(f"{ROADMAP} does not name rules {version}. Describe the change, its source and its test there.")
    return problems


def git(*arguments):
    return subprocess.run(["git", *arguments], capture_output=True, encoding="utf-8")


def rules():
    # A branch behind main is compared with the commit it started from. The short copy
    # of the history in CI does not know that commit, but there HEAD already includes main.
    start = git("merge-base", BASE, "HEAD").stdout.strip() or BASE
    shown = git("show", f"{start}:{RULES}")
    if shown.returncode:
        yield f"Cannot read the rules on {BASE}. Run: git fetch origin +refs/heads/main:refs/remotes/{BASE}"
        return
    yield from rule_change_problems(shown.stdout, Path(RULES).read_text("utf-8"), Path(ROADMAP).read_text("utf-8"))


if __name__ == "__main__":
    checks = {"text": text, "rules": rules}
    failures = [issue for name in sys.argv[1:] or checks for issue in checks[name]()]
    for failure in failures:
        print(failure, file=sys.stderr)
    sys.exit(bool(failures))
