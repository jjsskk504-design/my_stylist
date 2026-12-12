@echo off
cd /d "%~dp0"
netstat -ano | findstr /c:"127.0.0.1:8770 " | findstr LISTENING >nul
if errorlevel 1 (
  start "MY STYLIST server" /min py server.py
  timeout /t 3 /nobreak >nul
)
rem 크롬으로 열어요. 크롬이 없으면 기본 브라우저로 열어요
start "" chrome "http://localhost:8770/#/find" 2>nul || start "" "http://localhost:8770/#/find"
