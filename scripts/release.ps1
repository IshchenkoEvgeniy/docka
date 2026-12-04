# Релиз: новая версия во всех файлах, запись в CHANGELOG, коммит, тег vX.Y.Z и отправка на GitHub.
# Запуск: release.cmd            — patch (0.1.0 → 0.1.1)
#         release.cmd minor      — 0.1.0 → 0.2.0
#         release.cmd major      — 0.1.0 → 1.0.0
#         release.cmd 1.4.0      — точная версия
#   -Build    после тега собрать установщик Windows и APK (build-windows.ps1, build-android.ps1)
#   -Publish  создать релиз на GitHub с файлами из release\ (нужен GitHub CLI: winget install GitHub.cli)
#   -DryRun   только показать, что будет сделано
#   -IncludeChanges  добавить показанные локальные файлы отдельным коммитом
param(
    [Parameter(Position = 0)][string]$Bump = 'patch',
    [switch]$Build,
    [switch]$Publish,
    [switch]$DryRun,
    [switch]$Yes,
    [switch]$IncludeChanges,
    [string]$ChangesMessage = 'chore(project): включить локальные изменения в выпуск'
)

. "$PSScriptRoot\lib\git-tools.ps1"
Assert-GitReady

$branch = Get-CurrentBranch
$pending = @(git status --short)
if ($LASTEXITCODE -ne 0) { Stop-WithError 'Не удалось проверить состояние файлов проекта.' }
if (-not $DryRun -and $branch -ne 'main') {
    Stop-WithError "Релиз делается из ветки main, а сейчас $branch."
}
if ($pending.Count -gt 0 -and $IncludeChanges) {
    Assert-CommitMessage $ChangesMessage
}

$current = node scripts/version.mjs
if ($LASTEXITCODE -ne 0) { exit 1 }
$current = $current.Trim()
$version = (node scripts/version.mjs $Bump --dry-run)
if ($LASTEXITCODE -ne 0) { exit 1 }
$version = $version.Trim()
$tag = "v$version"
if (git tag --list $tag) { Stop-WithError "Тег $tag уже есть." }

$tags = git tag --merged HEAD --list 'v*' --sort=-version:refname
if ($LASTEXITCODE -ne 0) { Stop-WithError 'Не удалось получить предыдущий тег.' }
$previous = $tags | Select-Object -First 1
# Первый релиз (тегов ещё нет) — только последние коммиты, а не вся история.
$range = if ($previous) { "$previous..HEAD" } else { '-n', '30', 'HEAD' }
$range = @($range)
$commits = @(git log @range --pretty=format:'%s' --no-merges --)
if ($LASTEXITCODE -ne 0) { Stop-WithError 'Не удалось прочитать коммиты для релиза.' }
$subjects = @($commits | Where-Object { $_ -notmatch '^chore\(release\)' })
if ($pending.Count -gt 0 -and $IncludeChanges) {
    $subjects = @($ChangesMessage) + $subjects
}

Write-Step "Релиз $current → $version"
Write-Host 'Что войдёт:'
$subjects | ForEach-Object { Write-Host "  • $_" }
if ($subjects.Count -eq 0) { Write-Host '  Новых коммитов с изменениями нет.' }
if ($pending.Count -gt 0) {
    if ($IncludeChanges) {
        Write-Host 'Локальные файлы, которые будут добавлены в релиз:' -ForegroundColor Yellow
    } else {
        Write-Host 'Локальные файлы пока не входят в релиз. Включите их через -IncludeChanges или сделайте коммит.' -ForegroundColor Yellow
    }
    $pending | ForEach-Object { Write-Host "  $_" }
}
if ($DryRun) {
    if ($branch -ne 'main') { Write-Host 'Для выпуска переключитесь на main.' -ForegroundColor Yellow }
    Write-Host ''
    Write-Host 'Пробный запуск (-DryRun): ничего не изменено.' -ForegroundColor Yellow
    exit 0
}
if ($pending.Count -gt 0 -and -not $IncludeChanges) {
    Stop-WithError 'Выпуск остановлен: есть локальные файлы вне релиза.'
}
$question = "Выпустить $tag?"
if ($pending.Count -gt 0) { $question = "Включить перечисленные локальные файлы и выпустить $tag?" }
if (-not (Confirm-Choice $question -Yes:$Yes)) { Stop-WithError 'Отменено.' }

Invoke-Checked 'Не удалось сверить main с GitHub.' { git fetch --quiet origin }
if (git tag --list $tag) { Stop-WithError "Тег $tag уже есть." }
git show-ref --verify --quiet refs/remotes/origin/main
if ($LASTEXITCODE -eq 0) {
    git merge-base --is-ancestor origin/main HEAD
    if ($LASTEXITCODE -ne 0) {
        Stop-WithError 'В origin/main есть изменения. Обновите локальную ветку main и повторите выпуск.'
    }
}

Invoke-ProjectCheck
if ((@(git status --short) -join "`n") -cne ($pending -join "`n")) {
    Stop-WithError 'Список локальных файлов изменился во время проверок. Повторите выпуск и подтвердите новый список.'
}

Write-Step 'Версия и журнал изменений'
$date = Get-Date -Format 'yyyy-MM-dd'
$changelogPath = Join-Path $script:ProjectDir 'docs\CHANGELOG.md'
$changelog = [System.IO.File]::ReadAllText($changelogPath, [System.Text.Encoding]::UTF8)
$marker = "Новые записи сверху. Формат: дата · шаг ROADMAP · что сделано.`n"
if (-not $changelog.Contains($marker)) {
    $marker = $marker.Replace("`n", "`r`n")
    if (-not $changelog.Contains($marker)) { Stop-WithError 'В docs/CHANGELOG.md не найдена строка-заголовок формата.' }
}
if ($pending.Count -gt 0) {
    Write-Step 'Коммит локальных изменений'
    Invoke-Checked 'Не удалось добавить локальные файлы.' { git add --all }
    Invoke-Checked 'Коммит локальных изменений не создан.' { git commit -m $ChangesMessage }
}
$changes = ($subjects | ForEach-Object { $_ -replace '^[a-z]+(\([^)]+\))?!?: ', '' }) -join '; '
$entry = "`n- $date · релиз $version · Версия $version."
if ($changes) { $entry = "`n- $date · релиз $version · Версия ${version}: $changes." }
Invoke-Checked 'Не удалось поменять версию.' { node scripts/version.mjs $version }
$changelog = $changelog.Replace($marker, $marker + $entry + "`n")
[System.IO.File]::WriteAllText($changelogPath, $changelog, (New-Object System.Text.UTF8Encoding $false))

$notesDir = Join-Path $script:ProjectDir 'release'
New-Item -ItemType Directory -Force $notesDir | Out-Null
$notesPath = Join-Path $notesDir "notes-$tag.md"
$notes = "## Доска $version`n`n" + (($subjects | ForEach-Object { "- $_" }) -join "`n") + "`n"
[System.IO.File]::WriteAllText($notesPath, $notes, (New-Object System.Text.UTF8Encoding $false))

Write-Step "Коммит и тег $tag"
Invoke-Checked 'Не удалось добавить файлы версии.' {
    git add package.json src-tauri/tauri.conf.json src-tauri/Cargo.toml src-tauri/Cargo.lock docs/CHANGELOG.md
}
Invoke-Checked 'Коммит релиза не создан.' { git commit -m "chore(release): версия $version" }
Invoke-Checked 'Тег не создан.' { git tag -a $tag -F $notesPath }
Invoke-Checked 'Ветка и тег не отправлены.' { git push --atomic --set-upstream origin main "refs/tags/$tag" }

if ($Build) {
    Write-Step 'Сборка Windows'
    Invoke-Checked 'Сборка Windows прервана.' {
        & "$PSScriptRoot\build-windows.ps1" -NoPause
    }
    Write-Step 'Сборка Android'
    Invoke-Checked 'Сборка Android прервана.' {
        & "$PSScriptRoot\build-android.ps1" -NoPause
    }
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
