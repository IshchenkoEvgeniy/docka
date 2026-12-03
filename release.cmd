@echo off
chcp 65001 >nul
rem Релиз: release.cmd [patch|minor|major|X.Y.Z] [-Build] [-Publish] [-DryRun]
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\release.ps1" %*
if errorlevel 1 pause
