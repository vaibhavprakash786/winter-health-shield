<#
.SYNOPSIS
  Reproducible local development setup for Winter Heart Shield (Windows PowerShell).
.DESCRIPTION
  Detects the repository root, verifies Python >= 3.12, Node.js, npm, and Google Chrome,
  creates/reuses an isolated root .venv, installs backend and intelligence Python packages,
  installs frontend npm dependencies with npm ci, and verifies required imports.
  Safe to run multiple times from any working directory.
#>

[CmdletBinding()]
param()

$ErrorActionPreference = 'Stop'

$RepoRoot = Split-Path -Parent $PSScriptRoot
$VenvDir = Join-Path $RepoRoot '.venv'
$VenvPython = Join-Path $VenvDir 'Scripts\python.exe'
$BackendReqs = Join-Path $RepoRoot 'backend\requirements.txt'
$IntelligenceDir = Join-Path $RepoRoot 'intelligence'
$FrontendDir = Join-Path $RepoRoot 'frontend'

function Write-Step([string]$Message) {
    Write-Host "`n==> $Message" -ForegroundColor Cyan
}

function Fail-Setup([string]$Message) {
    Write-Host "`n[ERROR] $Message" -ForegroundColor Red
    exit 1
}

function Find-Python312 {
    $candidates = @(
        @{ Cmd = 'python'; Args = @() },
        @{ Cmd = 'py'; Args = @('-3.13') },
        @{ Cmd = 'py'; Args = @('-3.12') },
        @{ Cmd = 'py'; Args = @('-3') }
    )
    $localPyPaths = @(
        (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python313\python.exe'),
        (Join-Path $env:LOCALAPPDATA 'Programs\Python\Python312\python.exe'),
        (Join-Path $env:ProgramFiles 'Python313\python.exe'),
        (Join-Path $env:ProgramFiles 'Python312\python.exe')
    ) | Where-Object { $_ -and (Test-Path $_) }
    foreach ($p in $localPyPaths) {
        $candidates += @{ Cmd = $p; Args = @() }
    }
    foreach ($cand in $candidates) {
        $exe = Get-Command $cand.Cmd -ErrorAction SilentlyContinue
        if (-not $exe -and -not (Test-Path $cand.Cmd)) { continue }
        try {
            $allArgs = @($cand.Args) + @('-c', 'import sys; print(sys.version_info[0], sys.version_info[1])')
            $verOut = & $cand.Cmd @allArgs 2>$null
            if ($LASTEXITCODE -eq 0 -and $verOut) {
                $parts = $verOut.Trim().Split(' ')
                if ([int]$parts[0] -eq 3 -and [int]$parts[1] -ge 12) {
                    return @{ Cmd = $cand.Cmd; Args = $cand.Args; Version = "$($parts[0]).$($parts[1])" }
                }
            }
        } catch {
            continue
        }
    }
    return $null
}

function Find-Chrome {
    $paths = @(
        (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
        (Join-Path ${env:ProgramFiles(x86)} 'Google\Chrome\Application\chrome.exe'),
        (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe')
    ) | Where-Object { $_ }
    foreach ($p in $paths) {
        if (Test-Path $p) { return $p }
    }
    $cmd = Get-Command 'chrome' -ErrorAction SilentlyContinue
    if ($cmd) { return $cmd.Source }
    return $null
}

Write-Host "Winter Heart Shield - Local Development Setup" -ForegroundColor Green
Write-Host "Repository root: $RepoRoot"

# 1. Verify Python >= 3.12
Write-Step "Checking Python 3.12+..."
$py = Find-Python312
if (-not $py) {
    Fail-Setup "Python 3.12 or higher was not found on PATH. Install Python 3.12+ from https://www.python.org/downloads/ and re-run this script."
}
Write-Host "Found Python $($py.Version) via '$($py.Cmd) $($py.Args -join ' ')'"

# 2. Verify Node.js and npm
Write-Step "Checking Node.js and npm..."
$nodeCmd = Get-Command 'node' -ErrorAction SilentlyContinue
$npmCmd = Get-Command 'npm.cmd' -ErrorAction SilentlyContinue
if (-not $npmCmd) { $npmCmd = Get-Command 'npm' -ErrorAction SilentlyContinue }
if (-not $nodeCmd -or -not $npmCmd) {
    Fail-Setup "Node.js and npm are required. Install Node.js 24 from https://nodejs.org/ and re-run this script."
}
$nodeVerRaw = (& $nodeCmd.Source -v).Trim()
$nodeMajor = [int]($nodeVerRaw.TrimStart('v').Split('.')[0])
if ($nodeMajor -lt 24) {
    Fail-Setup "Node.js $nodeVerRaw is too old. Please install Node.js 24 or newer."
}
$npmVerRaw = (& $npmCmd.Source -v).Trim()
Write-Host "Found Node.js $nodeVerRaw and npm $npmVerRaw"

# 3. Verify Google Chrome for Playwright
Write-Step "Checking Google Chrome..."
$chromePath = Find-Chrome
if (-not $chromePath) {
    Fail-Setup "Google Chrome was not found. Playwright E2E tests use channel 'chrome'. Install Google Chrome and re-run this script."
}
Write-Host "Found Google Chrome: $chromePath"

# 4. Create or reuse isolated .venv
Write-Step "Ensuring isolated Python virtual environment at .venv..."
if (-not (Test-Path $VenvPython)) {
    $venvArgs = @($py.Args) + @('-m', 'venv', $VenvDir)
    & $py.Cmd @venvArgs
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path $VenvPython)) {
        Fail-Setup "Failed to create Python virtual environment at $VenvDir."
    }
    Write-Host "Created virtual environment at $VenvDir"
} else {
    Write-Host "Reusing existing virtual environment at $VenvDir"
}

# 5. Install Python dependencies from existing manifests
Write-Step "Installing backend dependencies ($BackendReqs)..."
if (-not (Test-Path $BackendReqs)) {
    Fail-Setup "Missing backend requirements file: $BackendReqs"
}
& $VenvPython -c "import sys; sys.exit(int(sys.version_info < (3,12) or sys.prefix == sys.base_prefix))"
if ($LASTEXITCODE -ne 0) { Fail-Setup "Expected an isolated Python 3.12+ environment at $VenvDir." }

$constraints = Join-Path $PSScriptRoot 'constraints.txt'
& $VenvPython -m pip install -c $constraints -r $BackendReqs -e "${IntelligenceDir}[dev]" "moto[dynamodb,sns]"
if ($LASTEXITCODE -ne 0) { Fail-Setup "Failed to install local development dependencies." }
& $VenvPython -m pip check
if ($LASTEXITCODE -ne 0) { Fail-Setup "Incompatible Python packages." }

# 6. Verify required Python imports inside .venv
Write-Step "Verifying required Python imports inside .venv..."
& $VenvPython -c "import boto3, moto; from aws_lambda_powertools import Logger; from winter_heart_shield.models.profile import ProfileContext; print('Python imports verified OK')"
if ($LASTEXITCODE -ne 0) {
    Fail-Setup "Python import verification failed for aws_lambda_powertools or winter_heart_shield."
}

# 7. Install frontend dependencies using npm ci
Write-Step "Installing frontend dependencies with npm ci..."
if (-not (Test-Path (Join-Path $FrontendDir 'package-lock.json'))) {
    Fail-Setup "Missing frontend/package-lock.json at $FrontendDir"
}
Push-Location $FrontendDir
try {
    & $npmCmd.Source ci
    if ($LASTEXITCODE -ne 0) {
        Fail-Setup "npm ci failed in $FrontendDir."
    }
} finally {
    Pop-Location
}

Write-Host "`nSetup completed successfully!" -ForegroundColor Green
Write-Host "Next steps:"
Write-Host "  1. Activate the virtual environment: .\.venv\Scripts\Activate.ps1"
Write-Host "  2. Build & start the local server:   Set-Location frontend; npm.cmd run build; ..\.venv\Scripts\python.exe serve.py"
Write-Host "  3. Open in browser:                  http://127.0.0.1:4174/"
