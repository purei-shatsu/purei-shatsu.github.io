@echo off
rem Relaunched through hidden.vbs so the reader leaves no console behind - the first pass
rem only hands the script over, the second ("run") is the one with work to do.
if "%~1"=="" (
  start "" wscript.exe //nologo "%~dp0tools\hidden.vbs" "%~f0"
  exit /b
)

cd /d "%~dp0"

if not exist "%LOCALAPPDATA%\BookReader" mkdir "%LOCALAPPDATA%\BookReader"
set LOG=%LOCALAPPDATA%\BookReader\launch.log

if not exist node_modules (
  call npm install >> "%LOG%" 2>&1 || exit /b 1
)

node tools\window.js >> "%LOG%" 2>&1
