# SakuraAPI Local Development Launcher for PowerShell
$ErrorActionPreference = "Continue"

Write-Host "=======================================================" -ForegroundColor Magenta
Write-Host "  🌸 SakuraAPI - Starting Local Development Servers" -ForegroundColor Cyan
Write-Host "=======================================================" -ForegroundColor Magenta

# 1. Ensure PATH contains PostgreSQL and Node.js
$pgBin = "$env:LOCALAPPDATA\Programs\pgsql\bin"
$nodeBin = "$env:LOCALAPPDATA\Programs\nodejs"
$env:Path = "$pgBin;$nodeBin;$env:Path"

# 2. Start PostgreSQL Database
Write-Host "`n[1/3] Checking Local PostgreSQL Database (Port 5432)..." -ForegroundColor Yellow
$pgData = Join-Path $PSScriptRoot "pgsql_data"
$pgLog = Join-Path $pgData "logfile.log"

$pgStatus = & "$pgBin\pg_ctl.exe" status -D $pgData 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "Starting PostgreSQL Database..." -ForegroundColor Green
    & "$pgBin\pg_ctl.exe" start -D $pgData -l $pgLog -o "-p 5432"
    Start-Sleep -Seconds 2
} else {
    Write-Host "Local PostgreSQL is already running on port 5432." -ForegroundColor Green
}

# 3. Start Backend in separate window
Write-Host "`n[2/3] Starting Backend API Server (Port 4000)..." -ForegroundColor Yellow
Start-Process cmd -ArgumentList "/k title SakuraAPI-Backend && cd /d `"$PSScriptRoot`" && set PATH=$pgBin;$nodeBin;%PATH% && npm run dev:backend"

# 4. Start Frontend in separate window
Write-Host "`n[3/3] Starting Frontend Next.js Web (Port 3000)..." -ForegroundColor Yellow
Start-Process cmd -ArgumentList "/k title SakuraAPI-Frontend && cd /d `"$PSScriptRoot`" && set PATH=$pgBin;$nodeBin;%PATH% && npm run dev:frontend"

Write-Host "`n=======================================================" -ForegroundColor Green
Write-Host " [OK] All SakuraAPI Services are launching:" -ForegroundColor Green
Write-Host "   - Database:   localhost:5432 (Database: sakuraapi)" -ForegroundColor White
Write-Host "   - Backend:    http://localhost:4000/api/v1" -ForegroundColor White
Write-Host "   - Swagger:    http://localhost:4000/api/docs" -ForegroundColor White
Write-Host "   - Frontend:   http://localhost:3000" -ForegroundColor White
Write-Host "=======================================================`n" -ForegroundColor Green

