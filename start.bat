@echo off
chcp 65001 >nul
title STADIUM 1인칭 축구
cd /d "%~dp0"
where go >nul 2>nul
if errorlevel 1 (
  echo [!] Go 가 설치되어 있지 않습니다. 설치 페이지를 엽니다. 설치 후 다시 실행하세요.
  start https://go.dev/dl/
  pause
  exit /b
)
for /f "tokens=5" %%p in ('netstat -ano ^| findstr ":3000 " ^| findstr LISTENING') do taskkill /PID %%p /F >nul 2>nul
echo 서버를 켜는 중...
start "" /min cmd /c "cd server && go build -o ..\gameserver.exe . && cd .. && gameserver.exe > server.log 2>&1"
timeout /t 8 /nobreak >nul
start "" http://localhost:3000
echo.
echo  게임이 브라우저에서 열렸습니다:  http://localhost:3000
echo  같은 와이파이 친구는 http://(내 IP):3000  으로 접속
echo  이 창을 닫아도 서버는 계속 돌아갑니다. 끄려면 stop.bat
echo.
pause
