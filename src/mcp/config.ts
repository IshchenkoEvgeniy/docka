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
  readonly hostname: string;
  readonly join: (...parts: string[]) => string;
  readonly readText: (path: string) => Promise<string | null>;
}

function argument(argv: readonly string[], name: string): string | null {
  const index = argv.indexOf(name);
  const value = index === -1 ? undefined : argv[index + 1];
  return value === undefined || value.startsWith('--') ? null : value;
}

/** Имя папки устройства: латиница, цифры, дефис (как требует хранилище), 8–64 символа. */
export function deviceIdFor(hostname: string): string {
  const host = hostname
    .replace(/[^A-Za-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
  const id = `mcp-${host === '' ? 'host' : host}`.slice(0, 64);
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

/**
 * Настройки запуска (ADR 0019): `--projects` важнее настроек приложения, те — папки приложения
 * по умолчанию. `--device` задаёт другое устройство, если на компьютере два сервера.
 */
export async function resolveConfig(sources: ConfigSources): Promise<McpConfig> {
  const settings = await readAppSettings(sources);
  const fallback =
    sources.appData === undefined ? null : sources.join(sources.appData, APP_FOLDER, 'projects');
  const projectsFolder =
    argument(sources.argv, '--projects') ?? settings?.projectsFolder ?? fallback;
  if (projectsFolder === null)
    throw new Error('Не найдена папка проектов: укажите её аргументом --projects <папка>');
  const device = argument(sources.argv, '--device');
  return {
    projectsFolder,
    projectPaths: settings?.projectPaths ?? [],
    deviceId: device === null ? deviceIdFor(sources.hostname) : deviceIdFor(device),
    deviceName: `ИИ (${device ?? sources.hostname})`,
  };
}
