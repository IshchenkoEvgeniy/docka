import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { deviceIdFor, resolveConfig, type ConfigSources } from './config';

const sources = (over: Partial<ConfigSources> = {}): ConfigSources => ({
  argv: [],
  appData: 'C:/AppData',
  documents: ['C:/Документы', 'C:/OneDrive/Документы'],
  exists: (path) => Promise.resolve(path === join('C:/Документы', 'Доска')),
  hostname: 'DESKTOP-ФЕРМА 1',
  join,
  readText: () => Promise.resolve(null),
  ...over,
});
const settings = (value: unknown) => () => Promise.resolve(JSON.stringify(value));

describe('настройки сервера MCP', () => {
  it('папка проектов: аргумент важнее настроек приложения, те — папки по умолчанию', async () => {
    const fromSettings = await resolveConfig(
      sources({ readText: settings({ projectsFolder: 'L:/docka', projectPaths: ['D:/x.doska'] }) }),
    );
    expect(fromSettings.projectsFolder).toBe('L:/docka');
    expect(fromSettings.projectPaths).toEqual(['D:/x.doska']);
    const fromArg = await resolveConfig(
      sources({ argv: ['--projects', 'E:/p'], readText: settings({ projectsFolder: 'L:/docka' }) }),
    );
    expect(fromArg.projectsFolder).toBe('E:/p');
    const fallback = await resolveConfig(sources());
    expect(fallback.projectsFolder).toBe(join('C:/Документы', 'Доска'));
  });

  it('битые настройки приложения не мешают запуску', async () => {
    const config = await resolveConfig(sources({ readText: () => Promise.resolve('{битый') }));
    expect(config.projectPaths).toEqual([]);
    const odd = await resolveConfig(sources({ readText: settings({ projectsFolder: 5 }) }));
    expect(odd.projectsFolder).toBe(join('C:/Документы', 'Доска'));
  });

  it('без APPDATA — папка приложения по умолчанию', async () => {
    const config = await resolveConfig(sources({ appData: undefined }));
    expect(config.projectsFolder).toBe(join('C:/Документы', 'Доска'));
  });

  it('устройство: имя компьютера, допустимое для папки; --device задаёт своё', async () => {
    expect(deviceIdFor('DESKTOP-ФЕРМА 1')).toMatch(/^mcp-DESKTOP-1-[0-9a-f]{8}$/);
    expect(deviceIdFor('DESKTOP-1')).toBe('mcp-DESKTOP-1');
    expect(deviceIdFor('Ноутбук')).not.toBe(deviceIdFor('Игровой'));
    expect(deviceIdFor('pc')).toBe('mcp-pc-device');
    expect(deviceIdFor('x'.repeat(100))).toHaveLength(64);
    const config = await resolveConfig(sources({ argv: ['--device', 'cursor'] }));
    expect(config.deviceId).toBe('mcp-cursor');
    expect(config.deviceName).toBe('ИИ (cursor)');
    expect((await resolveConfig(sources())).deviceName).toBe('ИИ (DESKTOP-ФЕРМА 1)');
  });

  it('«Документы» перенесены в OneDrive — папка находится там; не нашлась — подсказка', async () => {
    const moved = join('C:/OneDrive/Документы', 'Доска');
    const config = await resolveConfig(
      sources({ exists: (path) => Promise.resolve(path === moved) }),
    );
    expect(config.projectsFolder).toBe(moved);
    for (const found of [false, true])
      await expect(
        resolveConfig(sources({ exists: () => Promise.resolve(found) })),
      ).rejects.toThrow('--projects');
  });
});
