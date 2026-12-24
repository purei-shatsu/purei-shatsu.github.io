@echo off
cd /d "%~dp0"

if not exist node_modules (
  echo Installing dependencies...
  call npm install || goto :error
)

node tools\login.js
goto :eof

:error
echo.
echo npm install failed.
pause
