# Releasing ClassiVAR

How to build the installers and publish a release. The release notes are in
`CHANGELOG.md`.

## What a release is

- A Windows installer (`classivar_<version>_x64-setup.exe`, NSIS, installs for
  the current user without administrator rights) and a universal macOS disk image
  (`ClassiVAR_<version>_universal.dmg` holding a universal `ClassiVAR.app` for
  both Apple silicon and Intel Macs).
- Both carry `LICENSE-MIT`, `LICENSE-APACHE`, `THIRD-PARTY-NOTICES.md` and
  `THIRD-PARTY-LICENSES.html`.
- A `SHA256SUMS` file lists a SHA-256 checksum for each installer.
- Each installer has a signed build record (a provenance attestation): proof that this repository's
  workflow built it from the tagged commit. Check it with
  `gh attestation verify <installer> --repo Huthaifa-HajAhmad/ClassiVAR`.
- The rules stay `UNVERIFIED` until every entry of `rules/review-signoff.toml`
  has a human sign-off. A release never changes that, and the app says so on
  every class.

## Checklist

1. `docs/ROADMAP.md` has no open item marked as blocking a release.
2. The version in `Cargo.toml` (`[workspace.package]`) and the top entry of
   `CHANGELOG.md` match.
3. After any change to `Cargo.lock`: run
   `powershell -ExecutionPolicy Bypass -File scripts/third-party-notices.ps1`
   and commit both generated files.
4. The merge gate passes: `scripts/check.ps1`.
5. The live sources answer: `cargo test -p classivar-sources -- --ignored`.
6. The Windows UI smoke test passes on a free machine: `scripts/gui-smoke.ps1`.
7. Build the Windows installer locally (below), install it, open it from the
   Start menu, check a real variant, then uninstall it from Windows settings.
8. Push a tag `v<version>` on the commit that passed steps 4 to 6. The `release`
   workflow checks the tag, runs the full merge gate on that commit, builds both
   installers and attaches them, with `SHA256SUMS`, to a **draft** release.
9. Download both installers and `SHA256SUMS` from the draft, check the
   checksums (below), try the installers on a clean Windows and a clean Mac,
   then publish the release.

## Building locally

Once: `cargo install cargo-packager --locked` (and, for the licence texts,
`cargo install cargo-about --locked --features cli`).

```powershell
cargo packager -p classivar --release -f nsis       # Windows, on Windows
cargo packager -p classivar --release -f app,dmg    # macOS, on a Mac (host architecture only)
```

For a universal macOS `.dmg` (matching `release.yml`), build both targets with
`MACOSX_DEPLOYMENT_TARGET=11.0`, combine them with `lipo` into
`target/universal-apple-darwin/release/classivar`, and run
`cargo packager -p classivar --release --target universal-apple-darwin -f app,dmg`.

The files land in `target/packages/`. The settings are under
`[package.metadata.packager]` in `crates/classivar/Cargo.toml`; the icons are in
`crates/classivar/assets/icons/`, and `crates/classivar/build.rs` puts the icon
into the Windows program file.

## Signing

Unsigned installers work, but Windows shows a SmartScreen warning and macOS
blocks the app until the user allows it. To sign, add these repository secrets.
The `release` workflow signs when they exist, warns when they do not, and, when
they do, **checks the signature on the real files** and fails if it is not valid
(it never infers "signed" from the secrets).

- Windows (code-signing certificate): `WINDOWS_CERTIFICATE` (the `.pfx` file,
  base64), `WINDOWS_CERTIFICATE_PASSWORD`. The installer is signed with
  `signtool`; the check reads `Get-AuthenticodeSignature` and wants `Valid`.
- macOS (Developer ID Application certificate): `APPLE_CERTIFICATE` (the `.p12`
  file, base64), `APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY` (for
  example `Developer ID Application: Name (TEAMID)`).
- macOS notarization (without it the app is signed but macOS still warns):
  `APPLE_ID`, `APPLE_PASSWORD` (an app-specific password), `APPLE_TEAM_ID`.

How the macOS part works: cargo-packager signs and notarizes only when
`signing-identity` is in its config. The workflow appends that line to the
`[package.metadata.packager.macos]` table of `crates/classivar/Cargo.toml` (so that
table must stay the last one in the file; the workflow checks) and passes the
`APPLE_*` variables to the build step. cargo-packager imports the certificate into
its own keychain. Afterwards the workflow runs `codesign --verify --deep --strict`,
checks for a Developer ID authority, and, with notarization secrets, `spctl -a -vv`.
The build step without signing has no `APPLE_*` variables at all, because
cargo-packager treats an empty `APPLE_CERTIFICATE` as a certificate.

**None of the signing steps has run yet:** no certificate has been added. The
first signed release needs a hand check too (Windows: the file's Properties >
Digital Signatures; macOS: `spctl -a -vv ClassiVAR.app`).

## How the release is published

The `release` workflow has four stages. The Windows and macOS jobs run in parallel within the checks and packaging stages.

1. **guard** checks, before any build: the tag `v<version>` (the version under
   `[workspace.package]` in `Cargo.toml`) is on origin and is the tag that started
   the run; `CHANGELOG.md` has a `## <version>` section; the tag points at the
   commit being built; and no **published** release already uses the tag. It also
   runs the tests of the release scripts (`scripts/test_release_integrity.py`).
2. **checks** runs the full merge gate on that commit: `scripts/check.ps1` on
   Windows and `scripts/check.sh` on macOS. A release cannot come from a tree that
   fails it.
3. **package** (Windows, macOS on `macos-15`) builds, signs and checks each
   installer, then writes a SHA-256 line for each installer. On macOS it builds
   both `aarch64-apple-darwin` and `x86_64-apple-darwin` (with
   `MACOSX_DEPLOYMENT_TARGET=11.0`), combines them with `lipo`, packages a
   universal `.app` and `.dmg`, and checks that both architectures are present.
4. **publish** checks everything again, because a release may have been
   published while the installers were built. It checks each downloaded installer
   against its SHA-256 line, creates the draft (or refills an existing draft),
   uses this version's section of `CHANGELOG.md` as the notes, and attaches both
   installers and `SHA256SUMS`.

Rules that follow from this:

- A rerun after publication stops at the guard. Publish only after the workflow
  finishes. The draft check and the upload are separate operations, so publishing
  during the upload could allow replacement of a public asset. To fix a published
  release, make a new version.
- **A draft may be refilled.** Before replacing the notes or uploading assets,
  the workflow checks the draft again. It stops and names any existing installer
  outside the new checksum list. Review those assets before retrying. The workflow
  leaves unrelated attachments alone and uses `--clobber` for matching names.
- **A manual run** (the Actions tab) builds the commit it runs on. The tag must
  already be on origin and point at that same commit, or the run stops at guard.
- **A tag moved after the build** stops the run at publish, because the tag no
  longer points at the built commit.

## Checksums

`SHA256SUMS` uses the usual `sha256sum` format: one line per file, the hash, two
spaces, then the file name. The lines are written after signing, because signing
changes the bytes. Publish checks every downloaded installer against them, so a
file that was changed or damaged between the build and the release is refused.

To check your download, put `SHA256SUMS` in the folder with the installers, then:

- macOS or Linux: `shasum -a 256 -c SHA256SUMS` (Linux: `sha256sum -c SHA256SUMS`).
- Windows (PowerShell): `Get-FileHash -Algorithm SHA256 <file>` and compare the
  hash with the line for that file.

A checksum shows that a download matches the release. Signing (above) is what
shows who published it.

## Release scripts

`scripts/release-integrity.py` holds the checks (standard library only). Its tests
run in the `guard` job; to run them locally from the repository root:

```powershell
python -m unittest discover -s scripts -p "test_*.py"
```
