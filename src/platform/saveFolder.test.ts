import { describe, expect, it } from 'vitest';
import { createMemoryFileSystem } from '../core';
import { freeFolderName, writeExportFolder } from './saveFolder';

const bytes = (text: string) => new TextEncoder().encode(text);

describe('экспорт папкой', () => {
  it('свободное имя без учёта регистра', () => {
    expect(freeFolderName('Таверна', [])).toBe('Таверна');
    expect(freeFolderName('Таверна', ['таверна', 'Таверна (2)'])).toBe('Таверна (3)');
  });

  it('файлы пишутся в новую подпапку, существующая папка не трогается', async () => {
    const fs = createMemoryFileSystem();
    fs.putExternal('Таверна/Таверна.md', bytes('старое'));
    await writeExportFolder(fs, {
      name: 'Таверна',
      files: [
        { path: 'Таверна.md', bytes: bytes('# Таверна') },
        { path: 'assets/Карта.png', bytes: bytes('png') },
      ],
    });
    const files = fs.snapshot();
    expect(new TextDecoder().decode(files.get('Таверна/Таверна.md'))).toBe('старое');
    expect(new TextDecoder().decode(files.get('Таверна (2)/Таверна.md'))).toBe('# Таверна');
    expect(files.has('Таверна (2)/assets/Карта.png')).toBe(true);
  });
});
