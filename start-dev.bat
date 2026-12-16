@echo off
set "PATH=%LOCALAPPDATA%\Programs\pgsql\bin;%LOCALAPPDATA%\Programs\nodejs;%PATH%"
title SakuraAPI Server Launcher
echo =======================================================
echo   🌸 SakuraAPI - Starting Local Development Servers
echo =======================================================

echo [1/3] Checking Local PostgreSQL Database (Port 5432)...
pg_ctl status -D "%~dp0pgsql_data" >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo Starting PostgreSQL Database...
    pg_ctl start -D "%~dp0pgsql_data" -l "%~dp0pgsql_data\logfile.log" -o "-p 5432"
    timeout /t 2 /nobreak >nul
) else (
    echo Local PostgreSQL is already running.
)

echo.
echo [2/3] Starting Backend Server (Port 4000)...
start "SakuraAPI - Backend (Port 4000)" cmd /k "set PATH=%LOCALAPPDATA%\Programs\nodejs;%%PATH%% && npm run dev:backend"

echo.
echo [3/3] Starting Frontend Server (Port 3000)...
start "SakuraAPI - Frontend (Port 3000)" cmd /k "set PATH=%LOCALAPPDATA%\Programs\nodejs;%%PATH%% && npm run dev:frontend"

echo.
echo =======================================================
echo [OK] All services are running on Localhost:
echo   - Local Database:     localhost:5432 (Database: sakuraapi)
echo   - Frontend Portal:    http://localhost:3000
echo   - Backend REST API:   http://localhost:4000/api/v1
echo   - Swagger API Docs:   http://localhost:4000/api/docs
echo =======================================================
