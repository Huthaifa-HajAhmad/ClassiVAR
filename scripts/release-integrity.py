#!/usr/bin/env python3
"""Checks that stop a release from being built or published in the wrong way.

Used by .github/workflows/release.yml. Standard library only.

  guard     The tag, the version in Cargo.toml, the CHANGELOG.md section, the commit
            and any existing release must agree. Prints "create" (no release yet)
            or "update-draft" (refill the draft). Refuses a published release.
  checksums Writes SHA-256 lines for the installers in a folder.
  merge     Checks every installer against the lines its build wrote, then writes
            one SHA256SUMS file for the whole release.

Usage:
  python scripts/release-integrity.py guard --cargo-toml Cargo.toml --changelog CHANGELOG.md \
      --ref-type tag --ref-name v1.0.0 --head <commit> --remote-tags <text> --releases <text>
  python scripts/release-integrity.py checksums <folder> <out-file>
  python scripts/release-integrity.py merge <folder> <out-file> [--draft <draft.json>]
"""

import argparse
import hashlib
import json
import sys
import tomllib
from pathlib import Path

INSTALLER_SUFFIXES = (".exe", ".dmg")
LISTING_GLOB = "SHA256SUMS-*.txt"


class ReleaseError(Exception):
    """A release check failed. The message says what to fix."""


def read_version(cargo_toml: str) -> str:
    version = tomllib.loads(cargo_toml).get("workspace", {}).get("package", {}).get("version")
    if not version:
        raise ReleaseError("Cargo.toml has no version under [workspace.package]")
    return version


def tag_commit(remote_tags: str, tag: str) -> str | None:
    """The commit a tag on origin points to, or None if origin has no such tag.

    An annotated tag is listed twice: once for the tag object and once, on a line
    ending in ^{}, for the commit it points to. The commit line is the one used.
    """
    direct = None
    for line in remote_tags.splitlines():
        sha, _, ref = line.partition("\t")
        if ref == f"refs/tags/{tag}^{{}}":
            return sha
        if ref == f"refs/tags/{tag}":
            direct = sha
    return direct


def has_changelog_section(changelog: str, version: str) -> bool:
    return any(line.startswith("## ") and line.split()[1:2] == [version] for line in changelog.splitlines())


def draft_flags(releases: str, tag: str) -> list[bool]:
    """One entry per release with this tag: True for a draft, False for a published release."""
    flags = []
    for line in releases.splitlines():
        name, _, draft = line.partition(" ")
        if name == tag:
            flags.append(draft == "true")
    return flags


def release_plan(flags: list[bool]) -> str:
    if not all(flags):
        raise ReleaseError(
            "a published release already uses this tag. Published releases are never replaced: make a new version."
        )
    return "update-draft" if flags else "create"


def guard(
    *, cargo_toml: str, changelog: str, ref_type: str, ref_name: str, head: str, remote_tags: str, releases: str
) -> str:
    version = read_version(cargo_toml)
    tag = f"v{version}"
    if ref_type == "tag" and ref_name != tag:
        raise ReleaseError(f"the tag {ref_name} does not match the version {version} in Cargo.toml")
    if not has_changelog_section(changelog, version):
        raise ReleaseError(f"CHANGELOG.md has no '## {version}' section")
    commit = tag_commit(remote_tags, tag)
    if commit is None:
        raise ReleaseError(f"{tag} is not on origin. Push the tag on this commit, then run again.")
    if commit != head:
        raise ReleaseError(f"{tag} points to {commit}, but this run checked out {head}")
    return release_plan(draft_flags(releases, tag))


def sha256(path: Path) -> str:
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest()


def installers_in(folder: Path) -> list[str]:
    return sorted(p.name for p in folder.iterdir() if p.is_file() and p.name.endswith(INSTALLER_SUFFIXES))


def write_checksums(folder: Path) -> str:
    names = installers_in(folder)
    if not names:
        raise ReleaseError(f"no installer (.exe or .dmg) in {folder}")
    return "".join(f"{sha256(folder / name)}  {name}\n" for name in names)


def read_listing(text: str) -> dict[str, str]:
    """Parse "<sha256>  <file name>" lines into a dict from file name to digest."""
    entries = {}
    for line in text.splitlines():
        digest, _, name = line.partition("  ")
        if not name:
            raise ReleaseError(f"a checksum line is malformed: {line!r}")
        if Path(name).name != name:
            raise ReleaseError(f"{name!r} is not a plain file name")
        if name in entries:
            raise ReleaseError(f"{name} is listed twice in one checksum file")
        entries[name] = digest
    return entries


def merge_checksums(folder: Path, draft: Path | None = None) -> str:
    listings = sorted(folder.glob(LISTING_GLOB))
    if not listings:
        raise ReleaseError(f"no checksum listing ({LISTING_GLOB}) in {folder}")
    expected: dict[str, str] = {}
    for listing in listings:
        for name, digest in read_listing(listing.read_text(encoding="utf-8")).items():
            if name in expected:
                raise ReleaseError(f"{name} is listed in two checksum files")
            expected[name] = digest
    unlisted = [name for name in installers_in(folder) if name not in expected]
    if unlisted:
        raise ReleaseError(f"no checksum for {', '.join(unlisted)}")
    for name, digest in expected.items():
        path = folder / name
        if not path.is_file():
            raise ReleaseError(f"{name} is listed in a checksum file but is missing")
        if sha256(path) != digest:
            raise ReleaseError(f"{name} does not match the checksum its build wrote")
    if draft is not None:
        release = json.loads(draft.read_text(encoding="utf-8"))
        if release["isDraft"] is not True:
            raise ReleaseError("cannot refill a published release")
        names = (asset["name"] for asset in release["assets"])
        stale = [name for name in names if name.lower().endswith(INSTALLER_SUFFIXES) and name not in expected]
        if stale:
            raise ReleaseError(f"draft installers missing from this build: {', '.join(stale)}. Review these files before retrying.")
    return "".join(f"{expected[name]}  {name}\n" for name in sorted(expected))


def write_text(path: Path, text: str) -> None:
    # LF line ends on every system, so the file is identical wherever it is made.
    with path.open("w", encoding="utf-8", newline="\n") as file:
        file.write(text)


def parse_args(argv: list[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Release checks for the release workflow.")
    commands = parser.add_subparsers(dest="command", required=True)
    gate = commands.add_parser("guard", help="check the tag, version, changelog, commit and existing release")
    gate.add_argument("--cargo-toml", type=Path, required=True)
    gate.add_argument("--changelog", type=Path, required=True)
    gate.add_argument("--ref-type", required=True, help="GitHub's ref type: tag or branch")
    gate.add_argument("--ref-name", required=True, help="GitHub's ref name, such as v1.0.0")
    gate.add_argument("--head", required=True, help="the commit that is checked out")
    gate.add_argument("--remote-tags", required=True, help="output of git ls-remote --tags origin")
    gate.add_argument("--releases", required=True, help="lines of '<tag> <true|false>' for releases")
    checksum_commands = (
        ("checksums", "write SHA-256 lines for the installers"),
        ("merge", "check and merge the checksum lines"),
    )
    for name, help_text in checksum_commands:
        command = commands.add_parser(name, help=help_text)
        command.add_argument("folder", type=Path)
        command.add_argument("out", type=Path)
        if name == "merge":
            command.add_argument("--draft", type=Path, help="output of gh release view --json isDraft,assets")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    try:
        if args.command == "guard":
            plan = guard(
                cargo_toml=args.cargo_toml.read_text(encoding="utf-8"),
                changelog=args.changelog.read_text(encoding="utf-8"),
                ref_type=args.ref_type,
                ref_name=args.ref_name,
                head=args.head,
                remote_tags=args.remote_tags,
                releases=args.releases,
            )
            print(plan)
        elif args.command == "checksums":
            write_text(args.out, write_checksums(args.folder))
        else:
            write_text(args.out, merge_checksums(args.folder, args.draft))
    except ReleaseError as error:
        print(f"::error::{error}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
