@echo off
setlocal

echo Stopping Journal Backend (8000) and Journal Frontend (5500)...

rem 1. 依 CommandLine 標記精準關閉由 start.bat 開啟的 PowerShell 視窗與子程序（不誤關其他分頁）
powershell -NoProfile -Command "$targets = Get-CimInstance Win32_Process | Where-Object { $_.ProcessId -ne $PID -and $_.Name -in @('powershell.exe','pwsh.exe') -and ($_.CommandLine -like '*Journal Backend (8000)*' -or $_.CommandLine -like '*Journal Frontend (5500)*') }; foreach ($p in $targets) { & taskkill /PID $p.ProcessId /T /F 2>$null | Out-Null }"

rem 2. 補清仍監聽 8000 / 5500 port 的殘留程序（相容手動啟動的伺服器）
for %%P in (8000 5500) do (
    for /f "tokens=5" %%A in ('netstat -ano ^| findstr /R ":%%P .*LISTENING"') do (
        if not "%%A"=="0" (
            taskkill /PID %%A /T /F >nul 2>&1
        )
    )
)

echo Done! Both servers have been stopped.
timeout /t 2 /nobreak >nul