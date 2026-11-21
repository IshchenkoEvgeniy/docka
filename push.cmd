@echo off
chcp 65001 >nul
rem Отправить коммиты на GitHub: push.cmd
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts${name}.ps1" %*
if errorlevel 1 pause
