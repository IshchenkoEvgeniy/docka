import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { executeProjectCommand } from '../data';
import { fixedClock, startHarness, type Harness } from './testHarness';

describe('сервер MCP: проекты и доски', () => {
  let harness: Harness;
  beforeEach(async () => {
    harness = await startHarness();
  });
  afterEach(async () => {
    await harness.dispose();
  });

  it('объявляет инструменты чтения', async () => {
    const { tools } = await harness.client.listTools();
    expect(tools.map((tool) => tool.name)).toEqual(
      expect.arrayContaining(['list_projects', 'list_boards']),
    );
  });

  it('список проектов: пусто, затем проект приложения', async () => {
    expect((await harness.call('list_projects')).text).toContain('Проектов нет');
    await harness.createAppProject('Ферма');
    expect((await harness.call('list_projects')).text).toBe('Ферма · Ферма.doska');
  });

  it('дерево досок; проект ищется по папке без «.doska»; устройство пишет только своё', async () => {
    const app = await harness.createAppProject('Ферма');
    executeProjectCommand(
      app.projectDoc.doc,
      { kind: 'createBoard', parentId: app.meta.rootBoardId, title: 'Карта развития' },
      { clock: fixedClock, ids: { next: () => 'board-map-1' } },
    );
    await app.flushAll();
    const { text, error } = await harness.call('list_boards', { project: 'ферма' });
    expect(error).toBe(false);
    expect(text).toContain('(корень)');
    expect(text).toContain('  board-map-1 · Карта развития · 0 эл.');
    const devices = await readdir(join(harness.folder, 'Ферма.doska', 'data'));
    expect(devices.sort()).toEqual(['app-pc', 'mcp-test-host']);
    const own = await readdir(join(harness.folder, 'Ферма.doska', 'data', 'mcp-test-host'));
    expect(own).toContain('device.json');
  });

  it('неизвестный проект — ошибка со списком известных', async () => {
    await harness.createAppProject('Ферма');
    const { text, error } = await harness.call('list_boards', { project: 'Шахта' });
    expect(error).toBe(true);
    expect(text).toContain('«Ферма» (Ферма.doska)');
  });
});
