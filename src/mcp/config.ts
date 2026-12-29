import { z } from 'zod';

/** Папка данных приложения на Windows (`tauri.conf.json`, identifier). */
const APP_FOLDER = 'app.doska';
const SETTINGS_FILE = 'settings.json';

/** Что сервер берёт из настроек приложения — только чтение, файл принадлежит приложению. */
const AppSettingsSchema = z.object({
  projectsFolder: z.string().min(1).nullable().catch(null),
  projectPaths: z.array(z.string().min(1)).catch([]),
});

export interface McpConfig {
  readonly projectsFolder: string;
  /** Проекты вне папки проектов (настройка приложения `projectPaths`). */
  readonly projectPaths: readonly string[];
  readonly deviceId: string;
  readonly deviceName: string;
}

export interface ConfigSources {
  readonly argv: readonly string[];
  /** `%APPDATA%`; нет — настройки приложения не читаются. */
  readonly appData: string | undefined;
  /** Где может быть папка «Документы»: Windows переносит её, например в OneDrive. */
  readonly documents: readonly string[];
  readonly exists: (path: string) => Promise<boolean>;
  readonly hostname: string;
  readonly join: (...parts: string[]) => string;
  readonly readText: (path: string) => Promise<string | null>;
}

function argument(argv: readonly string[], name: string): string | null {
  const index = argv.indexOf(name);
  const value = index === -1 ? undefined : argv[index + 1];
  return value === undefined || value.startsWith('--') ? null : value;
}

/** FNV-1a: короткий постоянный отпечаток строки. */
function fingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (const char of text) hash = Math.imul(hash ^ (char.codePointAt(0) ?? 0), 0x01000193);
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Имя папки устройства: латиница, цифры, дефис (как требует хранилище), 8–64 символа. */
export function deviceIdFor(hostname: string): string {
  const host = hostname
    .replace(/[^A-Za-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
  // Разные русские имена дали бы одну папку на два компьютера: их различает отпечаток имени.
  const mark = /[^\x20-\x7e]/.test(hostname) ? `-${fingerprint(hostname)}` : '';
  const id = `mcp-${host === '' ? 'host' : host}`.slice(0, 64 - mark.length) + mark;
  return id.length >= 8 ? id : `${id}-device`;
}

async function readAppSettings(sources: ConfigSources) {
  if (sources.appData === undefined) return null;
  const text = await sources.readText(sources.join(sources.appData, APP_FOLDER, SETTINGS_FILE));
  if (text === null) return null;
  try {
    const parsed = AppSettingsSchema.safeParse(JSON.parse(text));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** Папка приложения по умолчанию; не нашлась или их несколько — честная ошибка с подсказкой. */
async function defaultFolder(sources: ConfigSources): Promise<string> {
  const found: string[] = [];
  for (const documents of new Set(sources.documents)) {
    const folder = sources.join(documents, 'Доска');
    if (await sources.exists(folder)) found.push(folder);
  }
  const [only, ...others] = found;
  if (only !== undefined && others.length === 0) return only;
  const reason =
    only === undefined
      ? 'Папка проектов не найдена'
      : `Папок проектов несколько: ${found.join(', ')}`;
  throw new Error(`${reason}. Укажите её: --projects "путь к папке"`);
}

/**
 * Настройки запуска (ADR 0019): `--projects` важнее настроек приложения, те — папки приложения
 * по умолчанию. `--device` задаёт другое устройство, если на компьютере два сервера.
 */
export async function resolveConfig(sources: ConfigSources): Promise<McpConfig> {
  const settings = await readAppSettings(sources);
  const projectsFolder =
    argument(sources.argv, '--projects') ??
    settings?.projectsFolder ??
    (await defaultFolder(sources));
  const device = argument(sources.argv, '--device');
  return {
    projectsFolder,
    projectPaths: settings?.projectPaths ?? [],
    deviceId: device === null ? deviceIdFor(sources.hostname) : deviceIdFor(device),
    deviceName: `ИИ (${device ?? sources.hostname})`,
  };
}
