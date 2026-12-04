. "$PSScriptRoot\lib\git-tools.ps1"
Assert-GitReady

$version = node scripts/version.mjs
if ($LASTEXITCODE -ne 0) { exit 1 }
$commit = git log -1 --oneline
if ($LASTEXITCODE -ne 0) { exit 1 }
$tags = git tag --merged HEAD --list 'v*' --sort=-version:refname
if ($LASTEXITCODE -ne 0) { exit 1 }
$tag = $tags | Select-Object -First 1
$pending = @(git status --short)
if ($LASTEXITCODE -ne 0) { exit 1 }

Write-Step 'Исходники в этой папке'
Write-Host "Папка: $script:ProjectDir"
Write-Host "Версия: $version"
Write-Host "Текущий коммит: $commit"
if ($tag) {
    Write-Host "Последний тег в истории этой ветки: $tag"
    $count = git rev-list --count "$tag..HEAD"
    Write-Host "Коммитов после тега: $count"
}
Write-Host "Изменённых и новых файлов: $($pending.Count)"

Write-Step 'Локальные установщики'
foreach ($name in "Doska-$version-setup.exe", "Doska-$version.apk") {
    $path = Join-Path $script:ProjectDir "release\$name"
    $file = Get-Item -LiteralPath $path -ErrorAction SilentlyContinue
    if ($file) {
        Write-Host ('{0:yyyy-MM-dd HH:mm:ss}  {1}' -f $file.LastWriteTime, $file.FullName)
    } else {
        Write-Host "Файла нет: $path"
    }
}

Write-Step 'Установленная копия Windows'
$uninstall = 'Software\Microsoft\Windows\CurrentVersion\Uninstall\Doska'
$install = Get-ItemProperty -LiteralPath "HKCU:\$uninstall", "HKLM:\$uninstall" -ErrorAction SilentlyContinue
foreach ($entry in $install) {
    Write-Host "Версия: $($entry.DisplayVersion)"
    if ($entry.InstallLocation) {
        $exe = Join-Path $entry.InstallLocation.Trim('"') 'doska.exe'
        $file = Get-Item -LiteralPath $exe -ErrorAction SilentlyContinue
        if ($file) {
            Write-Host ('{0:yyyy-MM-dd HH:mm:ss}  {1}' -f $file.LastWriteTime, $file.FullName)
        } else {
            Write-Host "Файла нет: $exe"
        }
    }
}
if (-not $install) { Write-Host 'Копия Doska в списке установленных программ не найдена.' }
exit 0
