# Writes THIRD-PARTY-NOTICES.md (every package ClassiVAR ships, its version and licence)
# and THIRD-PARTY-LICENSES.html (the licence texts, gathered by cargo-about; install it once
# with `cargo install cargo-about --locked --features cli`). Run from the repository root
# after changing Cargo.lock or web/package-lock.json:
#   powershell -ExecutionPolicy Bypass -File scripts/third-party-notices.ps1
$ErrorActionPreference = "Stop"
python -B scripts/third_party_notices.py
if ($LASTEXITCODE -ne 0) { throw "Could not write THIRD-PARTY-NOTICES.md" }
cargo about generate about.hbs --locked -o THIRD-PARTY-LICENSES.html
if ($LASTEXITCODE -ne 0) { throw "cargo about could not gather the licence texts (see about.toml)" }
Write-Host "Wrote THIRD-PARTY-LICENSES.html."
