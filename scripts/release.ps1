# Релиз: новая версия во всех файлах, запись в CHANGELOG, коммит, тег vX.Y.Z и отправка на GitHub.
# Запуск: release.cmd            — patch (0.1.0 → 0.1.1)
#         release.cmd minor      — 0.1.0 → 0.2.0
#         release.cmd major      — 0.1.0 → 1.0.0
#         release.cmd 1.4.0      — точная версия
#   -Build    после тега собрать установщик Windows и APK (build-windows.ps1, build-android.ps1)
#   -Publish  создать релиз на GitHub с файлами из release\ (нужен GitHub CLI: winget install GitHub.cli)
#   -DryRun   только показать, что будет сделано
param(
    [Parameter(Position = 0)][string]$Bump = 'patch',
    [switch]$Build,
    [switch]$Publish,
    [switch]$DryRun,
    [switch]$Yes
)

. "$PSScriptRoot\lib\git-tools.ps1"
Assert-GitReady

$branch = Get-CurrentBranch
if ($branch -ne 'main') { Stop-WithError "Релиз делается из ветки main, а сейчас $branch." }
# Новые неотслеживаемые файлы релизу не мешают: в коммит идут только файлы версии и CHANGELOG.
$tracked = @(git status --porcelain --untracked-files=no)
if ($tracked.Count -gt 0) {
    git status --short --untracked-files=no
    Stop-WithError 'Есть незакоммиченные изменения. Сначала save.cmd "..." или уберите их.'
}

$current = (node scripts/version.mjs).Trim()
$version = (node scripts/version.mjs $Bump --dry-run)
if ($LASTEXITCODE -ne 0) { exit 1 }
$version = $version.Trim()
$tag = "v$version"
if (git tag --list $tag) { Stop-WithError "Тег $tag уже есть." }

$previous = git describe --tags --abbrev=0 2>$null
# Первый релиз (тегов ещё нет) — только последние коммиты, а не вся история.
$range = if ($LASTEXITCODE -eq 0 -and $previous) { @("$previous..HEAD") } else { @('-n', '30', 'HEAD') }
$subjects = @(git log @range --pretty=format:'%s' --no-merges | Where-Object { $_ -notmatch '^chore\(release\)' })

Write-Step "Релиз $current → $version"
Write-Host 'Что войдёт:'
$subjects | ForEach-Object { Write-Host "  • $_" }
if ($DryRun) {
    Write-Host ''
    Write-Host 'Пробный запуск (-DryRun): ничего не изменено.' -ForegroundColor Yellow
    exit 0
}
if (-not (Confirm-Choice "Выпустить $tag?" -Yes:$Yes)) { Stop-WithError 'Отменено.' }

Invoke-ProjectCheck

Write-Step 'Версия и журнал изменений'
Invoke-Checked 'Не удалось поменять версию.' { node scripts/version.mjs $version }
$date = Get-Date -Format 'yyyy-MM-dd'
$changelogPath = Join-Path $script:ProjectDir 'docs\CHANGELOG.md'
$changelog = [System.IO.File]::ReadAllText($changelogPath, [System.Text.Encoding]::UTF8)
$marker = "Новые записи сверху. Формат: дата · шаг ROADMAP · что сделано.`n"
$entry = "`n- $date · релиз $version · Версия ${version}: " + (($subjects | ForEach-Object { $_ -replace '^[a-z]+(\([^)]+\))?!?: ', '' }) -join '; ') + '.'
if (-not $changelog.Contains($marker)) { Stop-WithError 'В docs/CHANGELOG.md не найдена строка-заголовок формата.' }
$changelog = $changelog.Replace($marker, $marker + $entry + "`n")
[System.IO.File]::WriteAllText($changelogPath, $changelog, (New-Object System.Text.UTF8Encoding $false))

$notesDir = Join-Path $script:ProjectDir 'release'
New-Item -ItemType Directory -Force $notesDir | Out-Null
$notesPath = Join-Path $notesDir "notes-$tag.md"
$notes = "## Доска $version`n`n" + (($subjects | ForEach-Object { "- $_" }) -join "`n") + "`n"
[System.IO.File]::WriteAllText($notesPath, $notes, (New-Object System.Text.UTF8Encoding $false))

Write-Step "Коммит и тег $tag"
git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml src-tauri/Cargo.lock docs/CHANGELOG.md
Invoke-Checked 'Коммит релиза не создан.' { git commit -m "chore(release): версия $version" }
Invoke-Checked 'Тег не создан.' { git tag -a $tag -F $notesPath }
Invoke-Push
Invoke-Checked 'Тег не отправлен.' { git push origin $tag }

if ($Build) {
    Write-Step 'Сборка Windows'
    & "$PSScriptRoot\build-windows.ps1" -NoPause
    Write-Step 'Сборка Android'
    & "$PSScriptRoot\build-android.ps1" -NoPause
}

if ($Publish) {
    Write-Step 'Релиз на GitHub'
    if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
        Stop-WithError 'GitHub CLI не найден. Установите: winget install GitHub.cli, затем gh auth login.'
    }
    $assets = @(Get-ChildItem $notesDir -File | Where-Object { $_.Name -like "Doska-$version*" } | ForEach-Object { $_.FullName })
    if ($assets.Count -eq 0) { Write-Host 'Файлов сборки нет — релиз будет без установщиков (добавьте -Build).' -ForegroundColor Yellow }
    Invoke-Checked 'Релиз на GitHub не создан.' { gh release create $tag --title "Доска $version" --notes-file $notesPath @assets }
}

Write-Host ''
Write-Host "Готово: $tag на GitHub." -ForegroundColor Green
