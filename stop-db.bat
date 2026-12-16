@echo off
set "PATH=%LOCALAPPDATA%\Programs\pgsql\bin;%PATH%"
title Stop SakuraAPI Local PostgreSQL
echo Stopping Local PostgreSQL Database...
pg_ctl stop -D "%~dp0pgsql_data"
echo Database stopped.
