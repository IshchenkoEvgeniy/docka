import { describe, expect, it } from 'vitest';
import { createMemoryFileSystem } from '../core';
import { loadSharedInbox, saveSharedInbox, type StoredSharedItem } from './sharedInbox';

describe('полученное через «Поделиться»', () => {
  it('переживает перезапуск и убирается после укладки на доску', async () => {
    const fs = createMemoryFileSystem();
    const items: StoredSharedItem[] = [
      { kind: 'text', text: 'Идея' },
      { kind: 'file', name: 'a.png', mime: 'image/png', base64: 'AQI=' },
    ];
    await saveSharedInbox(fs, items);
    expect(await loadSharedInbox(fs)).toEqual(items);
    await saveSharedInbox(fs, []);
    expect(await loadSharedInbox(fs)).toEqual([]);
  });

  it('битый файл не мешает запуску', async () => {
    const fs = createMemoryFileSystem();
    await fs.writeFileAtomic('inbox.json', new TextEncoder().encode('{'));
    expect(await loadSharedInbox(fs)).toEqual([]);
  });
});
