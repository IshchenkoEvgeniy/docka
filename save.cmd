@echo off
chcp 65001 >nul
rem Проверки, коммит и отправка: save.cmd "fix(board): что исправлено"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts${name}.ps1" %*
if errorlevel 1 pause
