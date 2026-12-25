# Runs every check the project requires before a merge. Exits on the first failure.
# Usage: powershell -ExecutionPolicy Bypass -File scripts/check.ps1
$ErrorActionPreference = 'Stop'
$env:CARGO_TERM_COLOR = 'always'

function Run([string[]]$command) {
    & $command[0] $command[1..($command.Length - 1)]
    if ($LASTEXITCODE -ne 0) {
        Write-Host "FAILED: $($command -join ' ')" -ForegroundColor Red
        exit $LASTEXITCODE
    }
}

Run @('cargo', 'fmt', '--all', '--check')
Run @('cargo', 'clippy', '--workspace', '--all-targets', '--locked', '--', '-D', 'warnings')
Run @('cargo', 'clippy', '--locked', '-p', 'classivar-api', '-p', 'classivar-sources', '--features', 'recorded', '--all-targets', '--', '-D', 'warnings')
Run @('cargo', 'test', '--workspace', '--locked')
Run @('cargo', 'build', '--workspace', '--locked')
Run @('python', '-B', '-m', 'unittest', 'discover', '-s', 'scripts', '-p', 'test_*.py')
Run @('python', 'scripts/check_quality.py')
Run @('python', '-B', 'scripts/check_repo.py')
Run @('python', '-B', 'scripts/third_party_notices.py', '--check')
$fuzz = @('fuzz/src/lib.rs', 'fuzz/tests/replay.rs') + (Get-ChildItem 'fuzz/fuzz_targets/*.rs').FullName
Run (@('rustfmt', '--edition', '2024', '--check') + $fuzz)
Run @('cargo', 'clippy', '--manifest-path', 'fuzz/Cargo.toml', '--all-targets', '--locked', '--features', 'libfuzzer', '--', '-D', 'warnings')
Run @('cargo', 'test', '--manifest-path', 'fuzz/Cargo.toml', '--locked')
Run @('powershell', '-ExecutionPolicy', 'Bypass', '-File', 'crates/classivar-wasm/build-wasm.ps1')
Run @('node', 'crates/classivar-wasm/tests/verify-wasm.mjs')
Run @('npm.cmd', '--prefix', 'web', 'run', 'lint')
Run @('npm.cmd', '--prefix', 'web', 'run', 'unused')
Run @('npm.cmd', '--prefix', 'web', 'run', 'size')
Run @('npm.cmd', '--prefix', 'web', 'test')
Run @('npm.cmd', '--prefix', 'web', 'run', 'build')
Run @('npm.cmd', '--prefix', 'web', 'audit', '--omit=dev')

# These need tools that are not on every computer. CI always runs them.
$skipped = @()
if (Get-Command cargo-audit -ErrorAction SilentlyContinue) {
    Run @('cargo', 'audit')
    Run @('cargo', 'audit', '--file', 'fuzz/Cargo.lock')
} else { $skipped += 'cargo audit (cargo-audit is not installed)' }
if (Get-Command cargo-machete -ErrorAction SilentlyContinue) {
    Run @('cargo', 'machete', 'crates')
} else { $skipped += 'cargo machete (cargo-machete is not installed)' }
& python -c "import importlib.util, sys; sys.exit(importlib.util.find_spec('playwright') is None)"
if ($LASTEXITCODE -eq 0) {
    Run @('python', '-B', 'web/tests/e2e/run.py')
} else { $skipped += 'browser tests (Playwright for Python is not installed)' }

foreach ($check in $skipped) { Write-Host "SKIPPED: $check" -ForegroundColor Yellow }
if ($skipped) { Write-Host "Checks passed, $($skipped.Count) skipped." -ForegroundColor Yellow }
else { Write-Host 'All checks passed.' -ForegroundColor Green }
exit 0
