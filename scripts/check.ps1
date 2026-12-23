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
Run @('cargo', 'test', '--workspace', '--locked')
Run @('cargo', 'build', '--workspace', '--locked')
Run @('python', '-B', '-m', 'unittest', 'discover', '-s', 'scripts', '-p', 'test_*.py')
Run @('python', 'scripts/check_quality.py')
Run @('powershell', '-ExecutionPolicy', 'Bypass', '-File', 'crates/classivar-wasm/build-wasm.ps1')
Run @('node', 'crates/classivar-wasm/tests/verify-wasm.mjs')
Run @('npm.cmd', '--prefix', 'web', 'run', 'lint')
Run @('npm.cmd', '--prefix', 'web', 'run', 'unused')
Run @('npm.cmd', '--prefix', 'web', 'test')
Run @('npm.cmd', '--prefix', 'web', 'run', 'build')
Write-Host 'All checks passed.' -ForegroundColor Green
