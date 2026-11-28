@echo off
setlocal
cd /d "%~dp0"
title Build My Herald for Windows

echo.
echo  MY HERALD - WINDOWS INSTALLER BUILDER
 echo ======================================
echo.
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found.
  echo Install Node.js 24.17 or newer from https://nodejs.org/ and run this file again.
  echo.
  pause
  exit /b 1
)
for /f "tokens=1" %%v in ('node -p "process.versions.node"') do set NODE_VERSION=%%v
echo Detected Node.js %NODE_VERSION%
node -e "const v=process.versions.node.split('.').map(Number); process.exit(v[0]>24 || (v[0]===24 && v[1]>=17) ? 0 : 1)"
if errorlevel 1 (
  echo My Herald requires Node.js 24.17 or newer to build. Please update Node.js.
  pause
  exit /b 1
)
echo.
echo Installing dependencies. This step needs an internet connection...
call npm install
if errorlevel 1 goto failed

echo.
echo Building the My Herald Windows installer...
call npm run dist:win
if errorlevel 1 goto failed

echo.
echo BUILD COMPLETE.
echo Installer files are in the release folder.
explorer "%~dp0release"
pause
exit /b 0

:failed
echo.
echo BUILD FAILED. The error above should identify the missing dependency or tool.
echo Check the Node.js version and internet connection, then try again.
pause
exit /b 1
