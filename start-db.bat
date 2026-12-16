@echo off
set "PATH=%LOCALAPPDATA%\Programs\pgsql\bin;%PATH%"
title SakuraAPI Local PostgreSQL
echo Starting Local PostgreSQL Database (Port 5432)...
pg_ctl start -D "%~dp0pgsql_data" -l "%~dp0pgsql_data\logfile.log" -o "-p 5432"
echo.
echo Database: sakuraapi
echo Host:     localhost:5432
echo User:     postgres
