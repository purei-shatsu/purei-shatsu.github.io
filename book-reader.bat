@echo off
cd /d "%~dp0"

if not exist node_modules (
  echo Installing dependencies...
  call npm install || goto :error
)

node tools\window.js
goto :eof

:error
echo.
echo npm install failed.
pause
