# Всё сразу: проверки, коммит и отправка на GitHub.
# Запуск: save.cmd "fix(board): что исправлено"   или   pnpm run save "fix(board): что исправлено"
param(
    [Parameter(Position = 0)][string]$Message = '',
    [switch]$SkipCheck,
    [switch]$All,
    [switch]$Yes
)

& "$PSScriptRoot\commit.ps1" -Message $Message -SkipCheck:$SkipCheck -All:$All -Yes:$Yes
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
. "$PSScriptRoot\lib\git-tools.ps1"
Invoke-Push
