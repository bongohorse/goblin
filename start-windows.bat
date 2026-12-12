@echo off
setlocal
cd /d "%~dp0"
node scripts\check-node.mjs
if errorlevel 1 goto failed
call npm ci
if errorlevel 1 goto failed
call npm run dev
if errorlevel 1 goto failed
exit /b 0
:failed
pause
exit /b 1
