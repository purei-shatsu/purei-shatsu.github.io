@echo off
rem Relaunched through hidden.vbs so the reader leaves no console behind - the first pass only
rem hands the script over, the second is the one with work to do and carries the log to write.
if "%~1"=="" (
  start "" wscript.exe //nologo "%~dp0tools\hidden.vbs" "%~f0"
  exit /b
)

cd /d "%~dp0"

set BOOKREADER_LOG=%~1

if not exist node_modules (
  call npm install >> "%BOOKREADER_LOG%" 2>&1 || exit /b 1
)

node tools\window.js
