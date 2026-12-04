# Команды для работы с проектом

## Лаунчер

Откройте `launcher.cmd` двойным щелчком или из терминала. Меню показывает версию проекта
и возвращается после завершения команды. С аргументом лаунчер запускает одну команду и
возвращает её код завершения, поэтому подходит для терминала и CI.
В PowerShell запускайте файл как `.\launcher.cmd`, в CMD — как `launcher.cmd`.

| Что сделать | Команда |
| --- | --- |
| Запустить Vite или приложение Tauri | `launcher.cmd dev` / `launcher.cmd desktop` |
| Проверить типы, линтер, форматирование, юнит-тесты и зависимости | `launcher.cmd check` |
| Запустить юнит-тесты, все e2e или только e2e документов | `launcher.cmd unit` / `launcher.cmd e2e` / `launcher.cmd documents` |
| Проверить Rust-код Tauri | `launcher.cmd rust` |
| Собрать веб-версию, EXE или APK | `launcher.cmd web` / `launcher.cmd windows` / `launcher.cmd android` |
| Сверить тег, локальные установщики и путь установленной Windows-версии | `launcher.cmd release-status` |
| Увидеть версию и список коммитов будущего релиза | `launcher.cmd release-plan -Bump minor` |
| Включить локальные правки, собрать и опубликовать выпуск | `launcher.cmd release -IncludeChanges -Build -Publish` |

Для e2e нужен Chromium из `pnpm exec playwright install chromium`. Подготовка Windows и
Android описана в [BUILD.md](BUILD.md). Установщики сохраняются в `release/`, логи сборки —
в `build-windows-log.txt` и `build-android-log.txt`.

Сборка Windows или Android берёт файлы из текущей папки и использует версию из настроек
проекта. Новый тег на GitHub создаёт команда выпуска.
План показывает коммиты текущей ветки и отдельно перечисляет локальные правки. В меню
релиза можно подтвердить их включение или передать `-IncludeChanges` в командной строке.
`launcher.cmd help` печатает список команд.

## Отдельные команды

Команды ниже можно запустить файлом `.cmd` или через `pnpm run`.

| Что сделать | Команда | Что происходит |
| --- | --- | --- |
| Сохранить работу на GitHub | `save.cmd "feat(board): что сделано"` | проверки → коммит → отправка |
| Только коммит | `commit.cmd "fix(home): что исправлено"` | проверки → выбор файлов → коммит |
| Только отправка | `push.cmd` | забирает чужие коммиты (rebase), отправляет свои |
| Выпустить версию | `release.cmd` / `release.cmd minor` / `release.cmd 1.0.0` | версия, CHANGELOG, тег `vX.Y.Z`, отправка |
| Узнать версию | `pnpm run app-version` | печатает текущую версию |

То же через pnpm: `pnpm run save "feat(board): ..."`, `pnpm run commit "..."`, `pnpm run push`,
`pnpm run release minor`.

## Сообщение коммита

Формат Conventional Commits на русском (правило проекта): `тип(область): что сделано`.
Типы: `feat` — новая функция, `fix` — исправление, `docs` — документация, `refactor`,
`perf`, `test`, `build`, `ci`, `chore`, `style`, `revert`. Неверное сообщение скрипт не примет
и подскажет пример.

## commit / save

1. Если изменений нет — ничего не делает.
2. Запускает `pnpm check`. Красные проверки — коммита нет (правило проекта).
   `-SkipCheck` пропускает проверки — только если очень нужно.
3. Изменённые файлы добавляет сам. **Новые** файлы показывает и спрашивает, добавлять ли их:
   так случайные папки и файлы не попадут в историю. `-All` или `-Yes` — добавить без вопроса.
4. `save` после коммита отправляет его на GitHub (как `push`).

## push

Если на GitHub есть коммиты с другого компьютера, сначала забирает их (`git pull --rebase
--autostash`), потом отправляет. Конфликт — скрипт остановится и скажет об этом.

## release

```
release.cmd            # 0.1.0 → 0.1.1 (patch)
release.cmd minor      # 0.1.0 → 0.2.0
release.cmd major      # 0.1.0 → 1.0.0
release.cmd 1.4.0      # точная версия
release.cmd -DryRun    # показать, что войдёт в релиз, ничего не меняя
```

Что делает:

1. Проверяет ветку `main` и доступность версии. При локальных правках для выпуска нужен
   `-IncludeChanges` или предварительный коммит.
2. Показывает коммиты с прошлого тега и список локальных файлов, затем спрашивает
   подтверждение (`-Yes` — без вопроса).
3. `pnpm check`.
4. Меняет версию в `package.json`, `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`,
   `src-tauri/Cargo.lock` (`scripts/version.mjs`) и добавляет строку в `docs/CHANGELOG.md`.
5. Коммит `chore(release): версия X.Y.Z`, тег `vX.Y.Z` с описанием, отправка ветки и тега
   на GitHub одной операцией.
   Описание релиза лежит в `release/notes-vX.Y.Z.md`.

Дополнительно:

- `-IncludeChanges` — закоммитить перечисленные изменённые и новые файлы после проверок,
  перед обновлением версии. `-ChangesMessage` задаёт описание этого коммита.
- `-Build` — после тега собрать установщик Windows и APK (`build-windows.ps1`,
  `build-android.ps1`); файлы появятся в `release/`.
- `-Publish` — создать релиз на странице GitHub с файлами из `release/`. Нужен GitHub CLI:
  `winget install GitHub.cli`, затем один раз `gh auth login`.

Полный выпуск с установщиками: `release.cmd minor -Build -Publish`.
