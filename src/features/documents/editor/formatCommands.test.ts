import { EditorSelection, EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import {
  insertPair,
  insertText,
  setHeading,
  toggleInline,
  toggleTask,
  type FormatCommand,
} from './formatCommands';

/** Текст с «|» — курсор, «‹…›» — выделение; результат в той же записи. */
function run(command: FormatCommand, marked: string): string {
  const from = marked.includes('‹') ? marked.indexOf('‹') : marked.indexOf('|');
  const plain = marked.replace('‹', '').replace('›', '').replace('|', '');
  const to = marked.includes('›') ? marked.indexOf('›') - 1 : from;
  const state = EditorState.create({
    doc: plain,
    selection: EditorSelection.range(from, to),
    extensions: EditorState.allowMultipleSelections.of(true),
  });
  const spec = command(state);
  if (spec === null) return marked;
  const next = state.update(spec).state;
  const main = next.selection.main;
  const text = next.doc.toString();
  return main.empty
    ? `${text.slice(0, main.from)}|${text.slice(main.from)}`
    : `${text.slice(0, main.from)}‹${text.slice(main.from, main.to)}›${text.slice(main.to)}`;
}

describe('оформление текста', () => {
  it('жирный оборачивает выделение и снимает обёртку повторно', () => {
    expect(run(toggleInline('**'), 'Герой ‹Гаррет› идёт')).toBe('Герой **‹Гаррет›** идёт');
    expect(run(toggleInline('**'), 'Герой **‹Гаррет›** идёт')).toBe('Герой ‹Гаррет› идёт');
    expect(run(toggleInline('*'), 'текст|')).toBe('текст*|*');
  });

  it('заголовок ставится, меняет уровень и снимается тем же уровнем', () => {
    expect(run(setHeading(2), 'Тав|ерна')).toBe('## Тав|ерна');
    expect(run(setHeading(1), '## Тав|ерна')).toBe('# Тав|ерна');
    expect(run(setHeading(1), '# Тав|ерна')).toBe('Тав|ерна');
  });

  it('задача: из строки, из пункта списка и смена отметки', () => {
    expect(run(toggleTask, 'Купить| меч')).toBe('- [ ] Купить| меч');
    expect(run(toggleTask, '  - пункт|')).toBe('  - [ ] пункт|');
    expect(run(toggleTask, '- [ ] гото|во')).toBe('- [x] гото|во');
    expect(run(toggleTask, '- [x] гото|во')).toBe('- [ ] гото|во');
  });

  it('задача на нескольких строках выделения', () => {
    expect(run(toggleTask, '‹один\nдва›')).toBe('- [ ] ‹один\n- [ ] два›');
  });

  it('пара для ссылки — курсор внутри, вставка текста — на место выделения', () => {
    expect(run(insertPair('[[', ']]'), 'см. |')).toBe('см. [[|]]');
    expect(run(insertText('#'), 'тег |')).toBe('тег #|');
  });
});
