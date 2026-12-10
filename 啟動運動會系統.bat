@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ====================================================
echo   正在啟動「小學陸運會綜合管理系統 (CAPS 現代版)」...
echo ====================================================
if not exist "dist\index.html" (
  echo 首次啟動，正在建置系統畫面...
  call npm run build
)
start "" "http://localhost:3008"
node server/index.mjs
pause
