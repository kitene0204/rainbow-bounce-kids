@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==================================================
echo   통통! 무지개 간식 팡팡 실행 중...
echo ==================================================
where node >nul 2>nul
if %errorlevel% neq 0 (
  echo [오류] Node.js가 설치되어 있지 않습니다.
  echo Node.js를 설치한 뒤 다시 실행해 주세요.
  pause
  exit /b 1
)
start "" "http://localhost:3457"
node server.mjs
pause
