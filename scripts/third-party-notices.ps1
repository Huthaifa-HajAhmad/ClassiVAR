# Writes THIRD-PARTY-NOTICES.md (every package ClassiVAR builds with, its version and
# licence, plus web runtime packages when web/package-lock.json exists) and
# THIRD-PARTY-LICENSES.html (the licence texts, gathered by cargo-about; install it once
# with `cargo install cargo-about --locked --features cli`). Run from the repository root
# after changing Cargo.lock or web/package-lock.json:
#   powershell -ExecutionPolicy Bypass -File scripts/third-party-notices.ps1
$ErrorActionPreference = "Stop"
$ours = @("classivar", "classivar-core", "classivar-sources", "classivar-api", "classivar-wasm")
# Workspace normal dependencies across desktop, API and WASM (build scripts and test-only
# packages are left out, matching about.toml). `{p}` is "name vX.Y.Z (details)" and `{l}`
# is the licence expression.
$tree = cargo tree --workspace --locked -e normal --target all --prefix none --format "{p}|{l}"
if ($LASTEXITCODE -ne 0) { throw "cargo tree failed" }
# cargo tree puts a blank line between the workspace packages; those lines have no "|".
$packages = $tree | Where-Object { $_ -match "\|" } | ForEach-Object {
    $parts = $_ -split "\|", 2
    $id = $parts[0] -split " "
    [pscustomobject]@{ name = $id[0]; version = $id[1].TrimStart("v"); license = $parts[1].Trim() }
} | Where-Object { $_.name -notin $ours } |
    Group-Object name, version | ForEach-Object { $_.Group[0] } | Sort-Object name, version
$lines = @(
    "# Third-party notices",
    "",
    "ClassiVAR itself is licensed under MIT OR Apache-2.0 (see LICENSE-MIT and LICENSE-APACHE).",
    "This list covers Cargo workspace dependencies (desktop app, local lookup API, and WebAssembly",
    "engine; build scripts and test-only packages are omitted). The Cargo licence texts are in",
    "THIRD-PARTY-LICENSES.html, which ships with the installers. Where a package offers a choice that includes GPL or LGPL, ClassiVAR uses",
    "its MIT or Apache-2.0 option.",
    "",
    "Packages offered under several licences (``A OR B``) can be used under any one of them.",
    "Packages under MPL-2.0 keep their own licence on their own files:",
    ""
)
$mpl = $packages | Where-Object { $_.license -match "MPL-2.0" }
foreach ($p in $mpl) { $lines += "- $($p.name) $($p.version)" }
$lines += @("", "| Package | Version | Licence |", "|---|---|---|")
foreach ($p in $packages) {
    $licence = if ($p.license) { $p.license } else { "not stated in Cargo metadata" }
    $lines += "| $($p.name) | $($p.version) | $licence |"
}
if (Test-Path "web/package-lock.json") {
    $webRows = python -c "import json; d=json.load(open('web/package-lock.json',encoding='utf-8')); rows=sorted({(k.removeprefix('node_modules/'),v.get('version',''),v.get('license','not stated in npm lock')) for k,v in d.get('packages',{}).items() if k and (not v.get('dev') or k.startswith('node_modules/workbox-'))}); print('\n'.join(f'| {n} | {ver} | {lic} |' for n,ver,lic in rows))"
    if ($LASTEXITCODE -ne 0) { throw "Could not read web/package-lock.json" }
    if ($webRows) {
        $lines += @("", "## Web runtime packages", "", 'Production npm packages (and Workbox service-worker runtime bundled by `vite-plugin-pwa`):', "", "| Package | Version | Licence |", "|---|---|---|")
        $lines += ($webRows -split "`r?`n" | Where-Object { $_ })
    }
}
# UTF-8 without a byte-order mark, and LF line ends, so the file is the same on every system.
$text = ($lines -join "`n") + "`n"
[IO.File]::WriteAllText((Join-Path $PWD.Path "THIRD-PARTY-NOTICES.md"), $text, (New-Object System.Text.UTF8Encoding $false))
Write-Host "Wrote THIRD-PARTY-NOTICES.md ($($packages.Count) packages)."
cargo about generate about.hbs --locked -o THIRD-PARTY-LICENSES.html
if ($LASTEXITCODE -ne 0) { throw "cargo about could not gather the licence texts (see about.toml)" }
Write-Host "Wrote THIRD-PARTY-LICENSES.html."
