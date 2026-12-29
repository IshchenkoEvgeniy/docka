import { afterEach, describe, expect, it, vi } from 'vitest';
import { createMemoryFileSystem, type FileSystem } from '../core';
import { openDocument } from './documentStore';

describe('автосохранение', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('непрерывные правки сохраняются, не дожидаясь паузы', async () => {
    vi.useFakeTimers();
    const fs = createMemoryFileSystem();
    const stored = await openDocument({ fs, deviceId: 'pc', autoFlushMs: 1000 }, 'board');
    for (let index = 0; index < 12; index += 1) {
      stored.doc.getMap('test').set('n', index);
      await vi.advanceTimersByTimeAsync(500);
    }
    stored.close();
    const reopened = await openDocument({ fs, deviceId: 'pc' }, 'board');
    expect(reopened.doc.getMap('test').get('n')).toBeGreaterThan(5);
    reopened.close();
  });

  it('неудачная запись повторяется без новой правки', async () => {
    vi.useFakeTimers();
    const disk = createMemoryFileSystem();
    let busy = true;
    const fs: FileSystem = {
      ...disk,
      appendFile: (path, data) =>
        busy ? Promise.reject(new Error('Файл занят')) : disk.appendFile(path, data),
      writeFileAtomic: (path, data) =>
        busy ? Promise.reject(new Error('Файл занят')) : disk.writeFileAtomic(path, data),
    };
    const stored = await openDocument({ fs, deviceId: 'pc', autoFlushMs: 100 }, 'board');
    stored.doc.getMap('test').set('a', 1);
    await vi.advanceTimersByTimeAsync(200);
    busy = false;
    await vi.advanceTimersByTimeAsync(6000);
    stored.close();
    const reopened = await openDocument({ fs: disk, deviceId: 'pc' }, 'board');
    expect(reopened.doc.getMap('test').get('a')).toBe(1);
    reopened.close();
  });

  it('повреждённый журнал сохраняется рядом до сжатия', async () => {
    const fs = createMemoryFileSystem();
    const damaged = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9]);
    await fs.writeFileAtomic('data/pc/board.log', damaged);
    const stored = await openDocument({ fs, deviceId: 'pc' }, 'board');
    stored.close();
    expect(await fs.readFile('data/pc/board.log-damaged')).toEqual(damaged);
  });
});

describe('восстановление сохранения после ошибок диска', () => {
  it('повторяет запись после частично записанного кадра и сохраняет последующие правки', async () => {
    const disk = createMemoryFileSystem();
    let failed = false;
    const fs: FileSystem = {
      ...disk,
      appendFile: async (path, data) => {
        if (!failed) {
          failed = true;
          await disk.appendFile(path, data.subarray(0, 10));
          throw new Error('Диск недоступен');
        }
        await disk.appendFile(path, data);
      },
    };
    const stored = await openDocument({ fs, deviceId: 'pc' }, 'board');
    stored.doc.getMap('test').set('first', 'до сбоя');
    await expect(stored.flush()).rejects.toThrow('Диск недоступен');
    stored.doc.getMap('test').set('second', 'после сбоя');
    await stored.flush();
    stored.close();
    const reopened = await openDocument({ fs: disk, deviceId: 'pc' }, 'board');
    expect(reopened.doc.getMap('test').toJSON()).toEqual({
      first: 'до сбоя',
      second: 'после сбоя',
    });
    reopened.close();
  });

  it('не теряет правки, сделанные во время записи снимка с последующим сбоем очистки журнала', async () => {
    const disk = createMemoryFileSystem();
    let fail = true;
    const fs: FileSystem = {
      ...disk,
      writeFileAtomic: async (path, data) => {
        if (path.endsWith('.log') && fail) {
          fail = false;
          throw new Error('Ошибка очистки');
        }
        await disk.writeFileAtomic(path, data);
      },
    };
    const stored = await openDocument({ fs, deviceId: 'pc' }, 'board');
    stored.doc.getMap('test').set('first', 1);
    await expect(stored.compact()).rejects.toThrow('Ошибка очистки');
    stored.doc.getMap('test').set('second', 2);
    await stored.flush();
    stored.close();
    const reopened = await openDocument({ fs: disk, deviceId: 'pc' }, 'board');
    expect(reopened.doc.getMap('test').toJSON()).toEqual({ first: 1, second: 2 });
    reopened.close();
  });

  it('не удаляет из очереди изменения, пришедшие во время записи', async () => {
    const disk = createMemoryFileSystem();
    let duringWrite = (): void => undefined;
    const fs: FileSystem = {
      ...disk,
      appendFile: async (path, data) => {
        duringWrite();
        await disk.appendFile(path, data);
      },
    };
    const stored = await openDocument({ fs, deviceId: 'pc' }, 'board');
    stored.doc.getMap('test').set('first', 1);
    duringWrite = () => {
      stored.doc.getMap('test').set('second', 2);
      duringWrite = () => undefined;
    };
    await stored.flush();
    await stored.flush();
    stored.close();
    const reopened = await openDocument({ fs: disk, deviceId: 'pc' }, 'board');
    expect(reopened.doc.getMap('test').toJSON()).toEqual({ first: 1, second: 2 });
    reopened.close();
  });
});
