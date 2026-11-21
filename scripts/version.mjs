// Версия приложения в одном месте для всех файлов: package.json, tauri.conf.json, Cargo.toml, Cargo.lock.
// Запуск: node scripts/version.mjs [patch|minor|major|1.2.3] [--dry-run]
// Без аргументов печатает текущую версию. Файлы правятся заменой строки — форматирование не меняется.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SEMVER = /^(\d+)\.(\d+)\.(\d+)$/;
const VERSION_FIELD = /^\s*"version":\s*"([^"]+)"/m;

/** Файл и как в нём найти строку версии приложения (а не зависимостей). */
const TARGETS = [
  { file: 'package.json', pattern: /^(\s*"version":\s*")([^"]+)(")/m },
  { file: 'src-tauri/tauri.conf.json', pattern: /^(\s*"version":\s*")([^"]+)(")/m },
  { file: 'src-tauri/Cargo.toml', pattern: /^(\[package\][^[]*?\nversion\s*=\s*")([^"]+)(")/m },
  { file: 'src-tauri/Cargo.lock', pattern: /^(name = "doska"\nversion = ")([^"]+)(")/m },
];

/** @param {string} message @returns {never} */
function fail(message) {
  console.error(message);
  process.exit(1);
}

/** @returns {string} */
function current() {
  const text = readFileSync(join(root, 'package.json'), 'utf8');
  const version = VERSION_FIELD.exec(text)?.[1];
  if (version === undefined || !SEMVER.test(version))
    fail(`В package.json нет версии вида X.Y.Z: ${version ?? 'нет поля'}`);
  return version;
}

/** @param {string} version @param {string} request @returns {string} */
function next(version, request) {
  if (SEMVER.test(request)) return request;
  const parts = SEMVER.exec(version);
  if (parts === null) return fail(`Версия не вида X.Y.Z: ${version}`);
  // Три группы шаблона SEMVER есть всегда, когда exec нашёл совпадение.
  const [major = 0, minor = 0, patch = 0] = parts.slice(1).map(Number);
  if (request === 'major') return [major + 1, 0, 0].join('.');
  if (request === 'minor') return [major, minor + 1, 0].join('.');
  if (request === 'patch') return [major, minor, patch + 1].join('.');
  return fail(`Нужно patch, minor, major или версия X.Y.Z, а не «${request}»`);
}

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const request = args.find((arg) => !arg.startsWith('--'));
const version = current();
if (request === undefined) {
  process.stdout.write(`${version}\n`);
  process.exit(0);
}
const target = next(version, request);
if (target === version) fail(`Версия уже ${version}`);

const updates = TARGETS.map(({ file, pattern }) => {
  const path = join(root, file);
  const text = readFileSync(path, 'utf8');
  if (!pattern.test(text)) fail(`Не нашёл версию в ${file}`);
  return { path, text: text.replace(pattern, `$1${target}$3`) };
});
if (!dryRun) for (const { path, text } of updates) writeFileSync(path, text);
process.stdout.write(`${target}\n`);
