@echo off
setlocal
cd /d "%~dp0"
where.exe node.exe >nul 2>nul
if errorlevel 1 (
    echo Install Node.js 22.13 or newer and Python first.
    pause
    exit /b 1
)
node.exe scripts\demo.js
if errorlevel 1 pause
