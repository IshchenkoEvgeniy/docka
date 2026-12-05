import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { deviceIdFor, resolveConfig, type ConfigSources } from './config';

const sources = (over: Partial<ConfigSources> = {}): ConfigSources => ({
  argv: [],
  appData: 'C:/AppData',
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
    expect(fallback.projectsFolder).toBe(join('C:/AppData', 'app.doska', 'projects'));
  });

  it('битые настройки приложения не мешают запуску', async () => {
    const config = await resolveConfig(sources({ readText: () => Promise.resolve('{битый') }));
    expect(config.projectPaths).toEqual([]);
    const odd = await resolveConfig(sources({ readText: settings({ projectsFolder: 5 }) }));
    expect(odd.projectsFolder).toBe(join('C:/AppData', 'app.doska', 'projects'));
  });

  it('без APPDATA и без аргумента — понятная ошибка', async () => {
    await expect(resolveConfig(sources({ appData: undefined }))).rejects.toThrow('--projects');
  });

  it('устройство: имя компьютера, допустимое для папки; --device задаёт своё', async () => {
    expect(deviceIdFor('DESKTOP-ФЕРМА 1')).toBe('mcp-DESKTOP-1');
    expect(deviceIdFor('pc')).toBe('mcp-pc-device');
    expect(deviceIdFor('x'.repeat(100))).toHaveLength(64);
    const config = await resolveConfig(sources({ argv: ['--device', 'cursor'] }));
    expect(config.deviceId).toBe('mcp-cursor');
    expect(config.deviceName).toBe('ИИ (cursor)');
    expect((await resolveConfig(sources())).deviceName).toBe('ИИ (DESKTOP-ФЕРМА 1)');
  });
});
