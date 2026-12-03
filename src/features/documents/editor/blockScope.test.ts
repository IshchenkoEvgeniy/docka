import type { Text } from '@codemirror/state';
import { EditorState, type ChangeSpec } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { YSyncConfig, ySyncAnnotation } from 'y-codemirror.next';
import * as Y from 'yjs';
import { blockScope, scopeBypass, type ScopeLocator } from './blockScope';

const TEXT = ['# Документ', 'вступление', '## Блок ^b1', '- пункт', '## Дальше', 'хвост'].join(
  '\n',
);

/** Блок — от строки с меткой до следующего заголовка (настоящий поиск — шаг 6В.9). */
const locateB1: ScopeLocator = (doc: Text) => {
  const lines = doc.toString().split('\n');
  const start = lines.findIndex((line) => line.includes('^b1'));
  if (start < 0) return null;
  const next = lines.findIndex((line, index) => index > start && line.startsWith('#'));
  const last = (next < 0 ? lines.length : next) - 1;
  return { from: doc.line(start + 1).from, to: doc.line(last + 1).to };
};

function setup(text = TEXT) {
  const scope = blockScope(locateB1);
  const state = EditorState.create({ doc: text, extensions: scope.extension });
  const apply = (changes: ChangeSpec, annotations: { remote?: boolean; bypass?: boolean } = {}) => {
    const list = [];
    if (annotations.remote === true)
      list.push(ySyncAnnotation.of(new YSyncConfig(new Y.Doc().getText('t'), null)));
    if (annotations.bypass === true) list.push(scopeBypass.of(true));
    return state.update({ changes, annotations: list }).state.doc.toString();
  };
  return { state, scope, apply };
}

describe('правка одного блока', () => {
  it('границы блока — целые строки от метки до следующего заголовка', () => {
    const { state, scope } = setup();
    const range = state.field(scope.field);
    expect(range).not.toBeNull();
    expect(state.doc.sliceString(range?.from ?? 0, range?.to ?? 0)).toBe('## Блок ^b1\n- пункт');
  });

  it('набор в начале, середине и конце блока проходит', () => {
    const { state, apply } = setup();
    const from = state.doc.line(3).from;
    const end = state.doc.line(4).to;
    expect(apply({ from, insert: 'Я' })).toContain('Я## Блок');
    expect(apply({ from: end, insert: ' ещё' })).toContain('- пункт ещё\n## Дальше');
    expect(apply({ from: end, insert: '\n- новый' })).toContain('- пункт\n- новый\n## Дальше');
  });

  it('правки до блока и после него отбрасываются', () => {
    const { state, apply } = setup();
    expect(apply({ from: state.doc.line(2).to, insert: '!' })).toBe(TEXT);
    expect(apply({ from: state.doc.line(6).from, insert: '!' })).toBe(TEXT);
    const cleared = apply({ from: 0, to: TEXT.length, insert: '' });
    expect(cleared).toContain('вступление');
    expect(cleared).not.toContain('пункт');
  });

  it('Backspace в начале блока и Delete в конце не склеивают его с соседями', () => {
    const { state, apply } = setup();
    const from = state.doc.line(3).from;
    const end = state.doc.line(4).to;
    expect(apply({ from: from - 1, to: from })).toBe(TEXT);
    expect(apply({ from: end, to: end + 1 })).toBe(TEXT);
  });

  it('правки другого устройства и команды вида проходят где угодно', () => {
    const { apply } = setup();
    expect(apply({ from: 0, insert: 'X' }, { remote: true })).toBe(`X${TEXT}`);
    expect(apply({ from: 0, insert: 'Y' }, { bypass: true })).toBe(`Y${TEXT}`);
  });

  it('чужая правка выше блока сдвигает его границы', () => {
    const { state, scope } = setup();
    const remote = ySyncAnnotation.of(new YSyncConfig(new Y.Doc().getText('t'), null));
    const next = state.update({
      changes: { from: 0, insert: 'новая строка\n' },
      annotations: remote,
    }).state;
    const range = next.field(scope.field);
    expect(next.doc.sliceString(range?.from ?? 0, range?.to ?? 0)).toBe('## Блок ^b1\n- пункт');
  });

  it('удалённый блок нельзя править', () => {
    const { scope } = setup();
    const state = EditorState.create({ doc: 'без метки', extensions: scope.extension });
    expect(state.field(scope.field)).toBeNull();
    expect(state.update({ changes: { from: 0, insert: '!' } }).state.doc.toString()).toBe(
      'без метки',
    );
  });
});

describe('правка одного блока: края документа', () => {
  it('вставка в самое начало и конец документа за блоком отбрасывается', () => {
    const { apply } = setup();
    expect(apply({ from: TEXT.length, insert: '!' })).toBe(TEXT);
    expect(apply({ from: 0, insert: '!' })).toBe(TEXT);
  });
});
