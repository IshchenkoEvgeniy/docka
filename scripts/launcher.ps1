param(
    [Parameter(Position = 0)]
    [ValidateSet('menu', 'dev', 'desktop', 'check', 'unit', 'e2e', 'documents', 'rust', 'web', 'mcp', 'windows', 'android', 'release-status', 'release-plan', 'release', 'help')]
    [string]$Action = 'menu',
    [string]$Bump = 'patch',
    [switch]$Build,
    [switch]$Publish,
    [switch]$IncludeChanges,
    [string]$ChangesMessage = 'chore(project): включить локальные изменения в выпуск'
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
Set-Location (Split-Path -Parent $PSScriptRoot)

$commands = [ordered]@{
    dev            = @{ Label = 'Запустить в браузере'; Run = { pnpm dev } }
    desktop        = @{ Label = 'Запустить приложение Tauri'; Run = { pnpm tauri dev } }
    check          = @{ Label = 'Типы, линтер, форматирование, юнит-тесты и зависимости'; Run = { pnpm check } }
    unit           = @{ Label = 'Юнит-тесты'; Run = { pnpm test } }
    e2e            = @{ Label = 'Все браузерные тесты'; Run = { pnpm test:e2e } }
    documents      = @{ Label = 'Браузерные тесты документов'; Run = { pnpm test:e2e 'documents[-.]' } }
    rust           = @{ Label = 'Юнит-тесты Tauri (Rust)'; Run = { cargo test --manifest-path src-tauri/Cargo.toml --lib } }
    web            = @{ Label = 'Собрать веб-версию в dist'; Run = { pnpm build } }
    mcp            = @{
        Label = 'Собрать MCP-сервер для ИИ и показать строки подключения'
        Run = { powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\build-mcp.ps1" }
    }
    windows        = @{
        Label = 'Собрать установщик Windows из текущих файлов'
        Run = { powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\build-windows.ps1" -NoPause }
    }
    android        = @{
        Label = 'Собрать подписанный APK Android из текущих файлов'
        Run = { powershell -NoProfile -ExecutionPolicy Bypass -File "$PSScriptRoot\build-android.ps1" -NoPause }
    }
    'release-status' = @{
        Label = 'Проверить исходники, установщики и установленную версию'
        Run = { & "$PSScriptRoot\release-status.ps1" }
    }
    'release-plan' = @{
        Label = 'Посмотреть план релиза'
        Run = {
            & "$PSScriptRoot\release.ps1" $Bump -DryRun -IncludeChanges:$IncludeChanges -ChangesMessage $ChangesMessage
        }
    }
    release        = @{
        Label = 'Выпустить версию и отправить тег на GitHub'
        Run = {
            & "$PSScriptRoot\release.ps1" $Bump -Build:$Build -Publish:$Publish `
                -IncludeChanges:$IncludeChanges -ChangesMessage $ChangesMessage
        }
    }
}

function Invoke-LauncherAction([string]$Name) {
    $command = $commands[$Name]
    Write-Host ""
    Write-Host $command.Label -ForegroundColor Cyan
    $global:LASTEXITCODE = 0
    try {
        & $command.Run
        $script:actionExitCode = $LASTEXITCODE
    } catch {
        Write-Host $_.Exception.Message -ForegroundColor Red
        $script:actionExitCode = 1
    }
    if ($script:actionExitCode -ne 0) {
        Write-Host "Команда завершилась с кодом $script:actionExitCode." -ForegroundColor Red
    }
}

if ($Action -eq 'help') {
    Write-Host 'launcher.cmd [команда] [-Bump patch|minor|major|X.Y.Z] [-Build] [-Publish] [-IncludeChanges] [-ChangesMessage "тип(область): описание"]'
    foreach ($name in $commands.Keys) { Write-Host ('  {0,-13} {1}' -f $name, $commands[$name].Label) }
    exit 0
}

if ($Action -ne 'menu') {
    Invoke-LauncherAction $Action
    exit $script:actionExitCode
}

$names = @($commands.Keys)
while ($true) {
    $version = (Get-Content package.json -Raw -Encoding UTF8 | ConvertFrom-Json).version
    Write-Host ""
    Write-Host "Доска $version" -ForegroundColor Cyan
    for ($i = 0; $i -lt $names.Count; $i++) {
        Write-Host ('{0,2}. {1}' -f ($i + 1), $commands[$names[$i]].Label)
    }
    Write-Host ' 0. Выход'
    $answer = Read-Host 'Номер команды'
    if ([string]::IsNullOrWhiteSpace($answer) -or $answer -eq '0') { exit 0 }
    $choice = 0
    if (-not [int]::TryParse($answer, [ref]$choice) -or $choice -lt 1 -or $choice -gt $names.Count) {
        Write-Host 'Выберите номер из меню.' -ForegroundColor Yellow
        continue
    }
    $name = $names[$choice - 1]
    if ($name -eq 'release-plan' -or $name -eq 'release') {
        $Bump = Read-Host 'Новая версия [patch / minor / major / X.Y.Z, Enter — patch]'
        if ([string]::IsNullOrWhiteSpace($Bump)) { $Bump = 'patch' }
        $IncludeChanges = $false
        if (@(git status --porcelain).Count -gt 0) {
            $IncludeChanges = (Read-Host 'Включить изменённые и новые файлы в выпуск? [д/н]') -match '^(д|да|y|yes)$'
            if ($IncludeChanges) {
                $description = Read-Host 'Описание изменений [Enter — использовать общее]'
                $ChangesMessage = if ([string]::IsNullOrWhiteSpace($description)) {
                    'chore(project): включить локальные изменения в выпуск'
                } else {
                    $description
                }
            }
        }
    }
    if ($name -eq 'release') {
        $Build = (Read-Host 'Собрать Windows и Android? [д/н]') -match '^(д|да|y|yes)$'
        $Publish = (Read-Host 'Создать релиз на GitHub? [д/н]') -match '^(д|да|y|yes)$'
    }
    Invoke-LauncherAction $name
}
