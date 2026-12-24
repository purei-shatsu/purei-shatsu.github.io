@echo off
cd /d "%~dp0app"

call gradlew.bat assembleRelease || goto :error
echo.
echo book-reader.apk is in the project folder.
goto :eof

:error
echo.
echo The build failed.
pause
