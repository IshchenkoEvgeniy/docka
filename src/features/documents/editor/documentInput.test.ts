import { CompletionContext } from '@codemirror/autocomplete';
import { EditorSelection, EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { parseHotkeys } from '../../hotkeys';
import { DOCUMENT_HOTKEYS, documentKeymap, toCodeMirrorKey } from './documentHotkeys';
import { slashCompletions, slashItems } from './slashMenu';

describe('горячие клавиши документа', () => {
  it('сочетания не повторяются', () => {
    expect(() => parseHotkeys(DOCUMENT_HOTKEYS)).not.toThrow();
  });

  it('физические клавиши переводятся в имена CodeMirror', () => {
    expect(toCodeMirrorKey('Mod+KeyB')).toBe('Mod-b');
    expect(toCodeMirrorKey('Mod+Shift+KeyX')).toBe('Mod-Shift-x');
    expect(toCodeMirrorKey('Mod+Alt+Digit1')).toBe('Mod-Alt-1');
    expect(toCodeMirrorKey('Mod+Enter')).toBe('Mod-Enter');
  });

  it('в раскладку попадают только клавиши, которые не обрабатывает сам редактор', () => {
    const keys = documentKeymap().map((binding) => binding.key);
    expect(keys).toContain('Mod-b');
    expect(keys).toContain('Mod-Enter');
    expect(keys).not.toContain('Mod-z');
    expect(keys).not.toContain('Tab');
  });
});

function complete(text: string) {
  const state = EditorState.create({ doc: text, selection: EditorSelection.cursor(text.length) });
  return slashCompletions(new CompletionContext(state, text.length, false));
}

describe('меню «/»', () => {
  it('открывается в начале строки и после пробела, но не внутри слова', () => {
    expect(complete('/')?.from).toBe(0);
    expect(complete('текст /')?.from).toBe(6);
    expect(complete('http://')).toBeNull();
  });

  it('набранное после «/» фильтрует пункты', () => {
    expect(slashItems('').length).toBeGreaterThan(8);
    expect(slashItems('загол').map((item) => item.id)).toEqual(['h1', 'h2', 'h3', 'h4']);
    expect(complete('/таблиц')?.options.map((option) => option.label)).toEqual(['Таблица']);
    expect(complete('/ничего')).toBeNull();
  });
});
