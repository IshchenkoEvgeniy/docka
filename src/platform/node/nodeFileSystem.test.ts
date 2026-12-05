import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createNodeFileSystem, resolveInside } from './nodeFileSystem';

const bytes = (text: string) => new TextEncoder().encode(text);
const text = (data: Uint8Array | null) => (data === null ? null : new TextDecoder().decode(data));

describe('файловая система Node', () => {
  let root = '';
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'doska-fs-'));
  });
  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('пишет атомарно, создаёт папки и не оставляет временных файлов', async () => {
    const fs = createNodeFileSystem(root);
    await fs.writeFileAtomic('data/ai/board.snapshot', bytes('один'));
    await fs.writeFileAtomic('data/ai/board.snapshot', bytes('два'));
    expect(text(await fs.readFile('data/ai/board.snapshot'))).toBe('два');
    expect(await readdir(join(root, 'data', 'ai'))).toEqual(['board.snapshot']);
  });

  it('дописывает в конец, читает отсутствующий файл как null', async () => {
    const fs = createNodeFileSystem(root);
    expect(await fs.readFile('data/ai/board.log')).toBeNull();
    await fs.appendFile('data/ai/board.log', bytes('а'));
    await fs.appendFile('data/ai/board.log', bytes('б'));
    expect(text(await fs.readFile('data/ai/board.log'))).toBe('аб');
  });

  it('список без временных файлов, по алфавиту; нет папки — пусто', async () => {
    const fs = createNodeFileSystem(root);
    await writeFile(join(root, 'b.json'), '');
    await writeFile(join(root, 'a.json'), '');
    await writeFile(join(root, 'a.json.1234.doska-tmp'), '');
    expect(await fs.listDir('')).toEqual(['a.json', 'b.json']);
    expect(await fs.listDir('нет')).toEqual([]);
  });

  it('удаление файла и папки; корень удалить нельзя', async () => {
    const fs = createNodeFileSystem(root);
    await fs.writeFileAtomic('assets/x/y.png', bytes('1'));
    await fs.removeFile('assets/x/y.png');
    await fs.removeFile('assets/x/y.png');
    await fs.removeDirectory('assets');
    expect(await fs.listDir('')).toEqual([]);
    await expect(fs.removeDirectory('')).rejects.toThrow();
  });

  it('дата изменения — самая поздняя среди файлов, пустая папка — null', async () => {
    const fs = createNodeFileSystem(root);
    expect(await fs.latestChange('data')).toBeNull();
    await fs.writeFileAtomic('data/ai/a.log', bytes('1'));
    expect(await fs.latestChange('data')).toBeGreaterThan(0);
  });

  it('не выпускает за пределы корня и не пишет во временные файлы', () => {
    for (const bad of ['../x', 'a/../../x', 'a\b', 'C:/x', 'a//b', 'x.doska-tmp', 'a\u0001'])
      expect(() => resolveInside(root, bad)).toThrow();
    expect(resolveInside(root, 'data/устройство/доска.log')).toBe(
      join(root, 'data', 'устройство', 'доска.log'),
    );
  });
});
