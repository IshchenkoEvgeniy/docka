import { randomUUID } from 'node:crypto';
import { mkdir, open, readFile, readdir, rename, rm, stat, unlink } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { FileSystem } from '../../core';

/** Суффикс временных файлов атомарной записи — тот же, что в Rust (`.stignore`, слежение). */
export const TEMP_SUFFIX = '.doska-tmp';
/** Проект — это data/<устройство>/<файл> и assets/<файл>: глубже для даты изменения не идём. */
const LATEST_CHANGE_DEPTH = 4;

const isMissing = (error: unknown): boolean =>
  error instanceof Error && 'code' in error && error.code === 'ENOENT';

/**
 * Путь внутри корня: как `resolve_inside` в Rust — без пустых частей, `.`/`..`, обратных слэшей,
 * двоеточий, управляющих символов и прямой записи во временные файлы.
 */
export function resolveInside(root: string, relative: string): string {
  if (relative === '') return root;
  const segments = relative.split('/');
  // Обратный слэш, двоеточие и управляющие символы (коды < 32).
  const forbidden = (segment: string): boolean =>
    segment.includes('\\') ||
    segment.includes(':') ||
    Array.from({ length: segment.length }, (_, index) => segment.charCodeAt(index)).some(
      (code) => code < 32,
    );
  for (const segment of segments) {
    const invalid =
      segment === '' ||
      segment === '.' ||
      segment === '..' ||
      segment.endsWith(TEMP_SUFFIX) ||
      forbidden(segment);
    if (invalid) throw new Error(`Недопустимый путь «${relative}»`);
  }
  return join(root, ...segments);
}

async function writeAtomic(target: string, data: Uint8Array): Promise<void> {
  await mkdir(dirname(target), { recursive: true });
  // Своё имя временного файла на запись: два процесса не пишут в один временный файл.
  const temp = `${target}.${randomUUID().slice(0, 8)}${TEMP_SUFFIX}`;
  try {
    const handle = await open(temp, 'w');
    try {
      await handle.writeFile(data);
      await handle.sync();
    } finally {
      await handle.close();
    }
    await rename(temp, target);
  } catch (error: unknown) {
    await rm(temp, { force: true });
    throw error;
  }
}

async function listNames(path: string): Promise<string[]> {
  try {
    const names = await readdir(path);
    return names.filter((name) => !name.endsWith(TEMP_SUFFIX)).sort();
  } catch (error: unknown) {
    if (isMissing(error)) return [];
    throw error;
  }
}

async function latestIn(path: string, depth: number): Promise<number | null> {
  let latest: number | null = null;
  let entries;
  try {
    entries = await readdir(path, { withFileTypes: true });
  } catch (error: unknown) {
    if (isMissing(error)) return null;
    throw error;
  }
  for (const entry of entries) {
    if (entry.name.endsWith(TEMP_SUFFIX)) continue;
    const full = join(path, entry.name);
    const candidate = entry.isDirectory()
      ? depth === 0
        ? null
        : await latestIn(full, depth - 1)
      : (await stat(full)).mtimeMs;
    if (candidate !== null && (latest === null || candidate > latest)) latest = candidate;
  }
  return latest;
}

/** Файловая система порта core на обычной папке (сервер MCP, ADR 0019). */
export function createNodeFileSystem(rootPath: string): FileSystem {
  const root = resolve(rootPath);
  const at = (relative: string) => resolveInside(root, relative);
  return {
    readFile: async (path) => {
      try {
        return new Uint8Array(await readFile(at(path)));
      } catch (error: unknown) {
        if (isMissing(error)) return null;
        throw error;
      }
    },
    writeFileAtomic: (path, data) => writeAtomic(at(path), data),
    appendFile: async (path, data) => {
      const target = at(path);
      await mkdir(dirname(target), { recursive: true });
      const handle = await open(target, 'a');
      try {
        await handle.write(data);
        await handle.datasync();
      } finally {
        await handle.close();
      }
    },
    listDir: (path) => listNames(at(path)),
    removeFile: async (path) => {
      try {
        await unlink(at(path));
      } catch (error: unknown) {
        if (!isMissing(error)) throw error;
      }
    },
    removeDirectory: async (path) => {
      if (path === '') throw new Error('Нельзя удалить корень');
      await rm(at(path), { recursive: true, force: true });
    },
    latestChange: (path) => latestIn(at(path), LATEST_CHANGE_DEPTH),
  };
}
