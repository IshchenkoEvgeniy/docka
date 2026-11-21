# Отправить коммиты на GitHub; если там есть чужие коммиты — сначала забрать их (rebase).
# Запуск: push.cmd   или   pnpm run push
. "$PSScriptRoot\lib\git-tools.ps1"
Assert-GitReady
$dirty = Get-ChangedFiles
if ($dirty.Count -gt 0) {
    Write-Host 'Есть незакоммиченные изменения — они не отправятся (для коммита и отправки: save.cmd):' -ForegroundColor Yellow
    git status --short
}
Invoke-Push
