@echo off
cd /d "%~dp0"
start "Carely server" /min cmd /k "node server.mjs"
timeout /t 2 /nobreak >nul
start "" "http://localhost:4173"
