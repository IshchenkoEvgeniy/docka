# Общие функции скриптов commit / push / save / release. Подключается через точку: . "$PSScriptRoot\lib\git-tools.ps1"

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$OutputEncoding = [System.Text.Encoding]::UTF8
$script:ProjectDir = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
Set-Location $script:ProjectDir

# Conventional Commits на русском (CLAUDE.md): «feat(canvas): выделение рамкой».
$script:CommitPattern = '^(feat|fix|docs|refactor|perf|test|build|ci|chore|style|revert)(\([^)]+\))?!?: .+'

function Write-Step([string]$Text) {
    Write-Host ''
    Write-Host "=== $Text ===" -ForegroundColor Cyan
}

function Stop-WithError([string]$Text) {
    Write-Host $Text -ForegroundColor Red
    exit 1
}

# Запуск внешней команды: при ошибке — понятное сообщение и выход с кодом 1.
function Invoke-Checked([string]$FailText, [scriptblock]$Command) {
    & $Command
    if ($LASTEXITCODE -ne 0) { Stop-WithError $FailText }
}

function Confirm-Choice([string]$Question, [switch]$Yes) {
    if ($Yes) { return $true }
    $answer = Read-Host "$Question [д/н]"
    return $answer -match '^(д|да|y|yes)$'
}

function Assert-GitReady {
    if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Stop-WithError 'Git не найден. Установите его: winget install Git.Git' }
    if (-not (Test-Path (Join-Path $script:ProjectDir '.git'))) { Stop-WithError 'Папка проекта не под Git.' }
}

function Get-CurrentBranch { (git rev-parse --abbrev-ref HEAD).Trim() }

# Без вывода в stderr: в PowerShell 5.1 он стал бы ошибкой при ErrorActionPreference = Stop.
function Test-HasUpstream {
    $branch = Get-CurrentBranch
    $upstream = git for-each-ref --format='%(upstream:short)' "refs/heads/$branch"
    return -not [string]::IsNullOrWhiteSpace($upstream)
}

function Get-ChangedFiles {
    $lines = git status --porcelain
    if ($null -eq $lines) { return @() }
    return @($lines)
}

function Invoke-ProjectCheck([switch]$Skip) {
    if ($Skip) {
        Write-Host 'Проверки пропущены (-SkipCheck).' -ForegroundColor Yellow
        return
    }
    Write-Step 'Проверки: типы, линтер, форматирование, тесты, слои'
    Invoke-Checked 'pnpm check не прошёл — исправьте ошибки выше и запустите снова.' { pnpm check }
}

function Assert-CommitMessage([string]$Message) {
    if ($Message -notmatch $script:CommitPattern) {
        Stop-WithError ("Сообщение не в формате Conventional Commits: «$Message»`n" +
            "Пример: feat(board): рамка-арка вокруг веток`n" +
            'Типы: feat, fix, docs, refactor, perf, test, build, ci, chore, style, revert.')
    }
}

# Отправка текущей ветки: сначала забирает чужие коммиты (rebase), потом push.
function Invoke-Push {
    $branch = Get-CurrentBranch
    Write-Step "Отправка ветки $branch на GitHub"
    if (Test-HasUpstream) {
        Invoke-Checked 'Не удалось получить изменения с GitHub.' { git fetch --quiet }
        $behind = [int](git rev-list --count 'HEAD..@{u}')
        if ($behind -gt 0) {
            Write-Host "На GitHub есть новые коммиты ($behind) — забираю их." -ForegroundColor Yellow
            Invoke-Checked 'Не удалось забрать изменения (конфликт?). Разрешите его и запустите снова.' { git pull --rebase --autostash }
        }
        $ahead = [int](git rev-list --count '@{u}..HEAD')
        if ($ahead -eq 0) {
            Write-Host 'Нечего отправлять: всё уже на GitHub.' -ForegroundColor Green
            return
        }
        Invoke-Checked 'Отправка не прошла.' { git push }
    } else {
        Invoke-Checked 'Отправка не прошла.' { git push -u origin $branch }
    }
    Write-Host 'Готово: изменения на GitHub.' -ForegroundColor Green
}
