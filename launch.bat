@echo off
setlocal
cd /d "%~dp0"

set "PY_CMD="
where py >nul 2>nul && set "PY_CMD=py"
if not defined PY_CMD (
    where python >nul 2>nul && set "PY_CMD=python"
)
if not defined PY_CMD (
    echo [Error] Python not found in PATH.
    pause
    exit /b 1
)

set "PS_CMD=powershell"
where pwsh >nul 2>nul && set "PS_CMD=pwsh"

if not exist "backend\server.py" (
    echo [Error] backend\server.py not found. Please place start.bat in the final folder.
    pause
    exit /b 1
)

echo Starting Backend API (8000) in PowerShell...
start "Journal Backend (8000)" /D "backend" %PS_CMD% -NoLogo -NoExit -Command "$Host.UI.RawUI.WindowTitle = 'Journal Backend (8000)'; %PY_CMD% server.py"

echo Starting Frontend Server (5500) in PowerShell...
start "Journal Frontend (5500)" %PS_CMD% -NoLogo -NoExit -Command "$Host.UI.RawUI.WindowTitle = 'Journal Frontend (5500)'; %PY_CMD% -m http.server 5500 --directory frontend"

timeout /t 2 /nobreak >nul
start "" "http://127.0.0.1:5500"