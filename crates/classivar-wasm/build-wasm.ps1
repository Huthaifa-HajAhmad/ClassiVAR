# Builds crates/classivar-wasm to WebAssembly and generates web/src/pkg/.
# Usage: powershell -ExecutionPolicy Bypass -File crates/classivar-wasm/build-wasm.ps1
param(
    [switch]$DebugBuild
)

$ErrorActionPreference = 'Stop'

$crateDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$repoRoot = (Resolve-Path (Join-Path $crateDir '..\..')).Path
$cargoToml = Join-Path $crateDir 'Cargo.toml'
$outDir = Join-Path $repoRoot 'web\src\pkg'

$lockPath = Join-Path $repoRoot 'Cargo.lock'
$expectedVersion = $null
if (Test-Path $lockPath) {
    $lockText = Get-Content -Path $lockPath -Raw
    $lockMatch = [regex]::Match($lockText, '\[\[package\]\]\s+name = "wasm-bindgen"\s+version = "([^"]+)"')
    if ($lockMatch.Success) { $expectedVersion = $lockMatch.Groups[1].Value }
}
if (-not $expectedVersion) {
    $expectedLine = Select-String -Path $cargoToml -Pattern 'wasm-bindgen\s*=\s*"([^"]+)"' | Select-Object -First 1
    if (-not $expectedLine) {
        throw "Could not read wasm-bindgen version from $lockPath or $cargoToml"
    }
    $expectedVersion = $expectedLine.Matches[0].Groups[1].Value
}

$wasmBindgen = Get-Command wasm-bindgen -ErrorAction SilentlyContinue
if (-not $wasmBindgen) {
    throw "wasm-bindgen CLI not found. Install matching version: cargo install --locked wasm-bindgen-cli --version $expectedVersion"
}
$cliVersionOutput = (& wasm-bindgen --version).Trim()
if ($cliVersionOutput -ne "wasm-bindgen $expectedVersion") {
    throw "wasm-bindgen CLI mismatch: found '$cliVersionOutput', expected 'wasm-bindgen $expectedVersion'."
}

$installedTargets = & rustup target list --installed
if (-not ($installedTargets -contains 'wasm32-unknown-unknown')) {
    throw "Missing Rust target wasm32-unknown-unknown. Install with: rustup target add wasm32-unknown-unknown"
}

Push-Location $repoRoot
try {
    $profileDir = if ($DebugBuild) { 'debug' } else { 'release' }
    $cargoArgs = @('build', '--locked', '-p', 'classivar-wasm', '--target', 'wasm32-unknown-unknown')
    if (-not $DebugBuild) {
        # Preserve the wasm target_features custom section for wasm-bindgen.
        $cargoArgs += @('--release', '--config', 'profile.release.strip=false')
    }
    & cargo @cargoArgs
    if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
    }

    $targetDir = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { Join-Path $repoRoot 'target' }
    $wasmPath = Join-Path $targetDir "wasm32-unknown-unknown\$profileDir\classivar_wasm.wasm"
    if (-not (Test-Path $wasmPath)) {
        throw "Expected compiled wasm at $wasmPath"
    }

    if (Test-Path $outDir) {
        Remove-Item -Recurse -Force $outDir
    }
    New-Item -ItemType Directory -Force -Path $outDir | Out-Null

    & wasm-bindgen --target web --out-dir $outDir --out-name classivar_wasm $wasmPath
    if ($LASTEXITCODE -ne 0) {
        exit $LASTEXITCODE
    }

    foreach ($file in @('classivar_wasm.js', 'classivar_wasm.d.ts', 'classivar_wasm_bg.wasm')) {
        $full = Join-Path $outDir $file
        if (-not (Test-Path $full)) {
            throw "Expected generated artifact missing: $full"
        }
    }

    $wasmSize = (Get-Item (Join-Path $outDir 'classivar_wasm_bg.wasm')).Length
    Write-Host "Generated web/src/pkg/ ($profileDir, wasm $wasmSize bytes)." -ForegroundColor Green
} finally {
    Pop-Location
}
