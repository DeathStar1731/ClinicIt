@echo off
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Start-Process powershell.exe -Verb RunAs -Wait -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File ""%~dp0Enable-Carely-LAN.ps1""'"
if errorlevel 1 (
  echo Could not add the private-network firewall rule. Try running this launcher as administrator.
  pause
  exit /b 1
)
start "Carely server" /min cmd /k "set PORT=4174&& node server.mjs"
timeout /t 2 /nobreak >nul
start "" "http://localhost:4174"
echo Carely is running. On this PC, open http://localhost:4174
echo On another PC on the same private network, use http://HOST-PC-IP:4174
echo Find HOST-PC-IP by running ipconfig on this PC and reading its IPv4 Address.
pause
