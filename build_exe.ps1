# One-click Windows build script for TermKeep.exe
$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Py = Join-Path $Root ".venv\Scripts\python.exe"

if (-not (Test-Path $Py)) {
    Write-Host "Creating virtual environment..." -ForegroundColor Cyan
    python -m venv (Join-Path $Root ".venv")
    & $Py -m pip install -r (Join-Path $Root "requirements.txt")
}

Write-Host "Syncing shared glossary..." -ForegroundColor Cyan
& $Py (Join-Path $Root "scripts\sync_glossary.py")

Write-Host "Generating icons..." -ForegroundColor Cyan
& $Py (Join-Path $Root "scripts\generate_icon.py")

Write-Host "Running unit tests..." -ForegroundColor Cyan
& $Py (Join-Path $Root "tests\test_core.py")

Write-Host "Building standalone TermKeep.exe..." -ForegroundColor Cyan
& $Py -m PyInstaller --noconfirm --clean (Join-Path $Root "termkeep.spec") --distpath (Join-Path $Root "dist") --workpath (Join-Path $Root "build")

$OutExe = Join-Path $Root "dist\TermKeep.exe"
if (Test-Path $OutExe) {
    $SizeMB = [math]::Round((Get-Item $OutExe).Length / 1MB, 2)
    Write-Host "Build succeeded: $OutExe ($SizeMB MB)" -ForegroundColor Green
} else {
    throw "Build failed: TermKeep.exe not found"
}
