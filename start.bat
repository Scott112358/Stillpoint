@echo off
setlocal
title Stillpoint
cd /d "%~dp0" || goto failed
where node >nul 2>nul || (echo Install Node.js 24 or newer from https://nodejs.org/ & goto failed)
if exist "dist\index.html" goto play
echo Building Stillpoint...
if not exist "node_modules\" (
  call npm ci --omit=dev || goto failed
)
call npm run build || goto failed
:play
node server.mjs --open
if errorlevel 1 goto failed
exit /b 0
:failed
echo Stillpoint could not start. Check the error above and the setup in README.md.
pause
exit /b 1
