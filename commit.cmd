@echo off
chcp 65001 >nul
rem Коммит с проверками: commit.cmd "feat(board): что сделано"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts${name}.ps1" %*
if errorlevel 1 pause
