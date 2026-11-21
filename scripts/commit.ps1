# Коммит: проверки, выбор файлов, сообщение в формате Conventional Commits.
# Запуск: commit.cmd "feat(board): что сделано"   или   pnpm run commit "feat(board): что сделано"
#   -SkipCheck  не запускать pnpm check (не рекомендуется: правила проекта запрещают красный коммит)
#   -All        добавить и новые файлы без вопроса
#   -Yes        не задавать вопросов (то же, что -All)
param(
    [Parameter(Position = 0)][string]$Message = '',
    [switch]$SkipCheck,
    [switch]$All,
    [switch]$Yes
)

. "$PSScriptRoot\lib\git-tools.ps1"
Assert-GitReady

if ((Get-ChangedFiles).Count -eq 0) {
    Write-Host 'Изменений нет — коммитить нечего.' -ForegroundColor Green
    exit 0
}
if ($Message -eq '') { $Message = Read-Host 'Сообщение коммита (например, feat(board): рамка-арка)' }
Assert-CommitMessage $Message

Invoke-ProjectCheck -Skip:$SkipCheck

Write-Step 'Файлы'
git add --update
$untracked = @(git ls-files --others --exclude-standard)
if ($untracked.Count -gt 0) {
    Write-Host 'Новые файлы:' -ForegroundColor Yellow
    $untracked | ForEach-Object { Write-Host "  $_" }
    if (Confirm-Choice 'Добавить новые файлы в коммит?' -Yes:($All -or $Yes)) {
        git add --all
    } else {
        Write-Host 'Новые файлы не добавлены (останутся в папке).'
    }
}
git status --short
$staged = @(git diff --cached --name-only)
if ($staged.Count -eq 0) { Stop-WithError 'Ничего не выбрано для коммита.' }

Write-Step 'Коммит'
Invoke-Checked 'Коммит не создан.' { git commit -m $Message }
git log --oneline -1
