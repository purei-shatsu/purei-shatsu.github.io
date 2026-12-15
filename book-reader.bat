@echo off
cd /d "%~dp0"

if not exist node_modules (
  echo Installing dependencies...
  call npm install || goto :error
)

echo Opening http://localhost:5173 once the server is up...
start "" /min cmd /c "timeout /t 5 >nul & start "" http://localhost:5173"
npm run dev
goto :eof

:error
echo.
echo npm install failed.
pause
