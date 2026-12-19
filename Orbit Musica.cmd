@echo off
setlocal
cd /d "%~dp0"
where node >nul 2>nul || goto missing
where python >nul 2>nul || goto missing
if not exist node_modules\express call npm ci --include=dev
if not exist dist\index.html call npm run build
if not exist .music\yt_dlp\__init__.py node prepare-music.mjs
if not exist dist\index.html goto missing
if not exist .music\yt_dlp\__init__.py goto missing
node open-music.cjs
if errorlevel 1 pause
exit /b
:missing
echo Verifique a instalacao de Node.js 24 e Python 3.10 ou superior.
pause
exit /b 1
