# One-command launcher for Social Media Sentiment Analytics (Backend + Frontend)
$ErrorActionPreference = "Stop"
$ProjectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path

$UvicornExe = Join-Path $ProjectRoot ".venv\Scripts\uvicorn.exe"
if (-not (Test-Path $UvicornExe)) {
    Write-Error "Virtual environment not found at $UvicornExe. Run setup commands in README.md first."
}

Write-Host "Starting FastAPI backend on http://127.0.0.1:8005 ..." -ForegroundColor Cyan
$BackendJob = Start-Process -FilePath $UvicornExe `
    -ArgumentList "backend.main:app", "--host", "127.0.0.1", "--port", "8005" `
    -WorkingDirectory $ProjectRoot `
    -PassThru

try {
    Write-Host "Starting React + Vite frontend on http://localhost:5173 ..." -ForegroundColor Green
    Push-Location (Join-Path $ProjectRoot "frontend")
    npm run dev
}
finally {
    Pop-Location
    if ($BackendJob -and -not $BackendJob.HasExited) {
        Write-Host "Stopping FastAPI backend (PID $($BackendJob.Id))..." -ForegroundColor Yellow
        Stop-Process -Id $BackendJob.Id -Force -ErrorAction SilentlyContinue
    }
}
