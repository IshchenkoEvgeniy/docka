import { EditorSelection, EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { hintLineStart } from './emptyLineHint';

const at = (doc: string, cursor: number) =>
  EditorState.create({ doc, selection: EditorSelection.cursor(cursor) });

describe('подсказка в пустой строке', () => {
  it('пустой документ — подсказка в первой строке и без фокуса', () => {
    expect(hintLineStart(at('', 0), false)).toBe(0);
  });

  it('у пустого текста после свойств — в первой строке текста', () => {
    const doc = '---\nстатус: идея\n---\n';
    expect(hintLineStart(at(doc, doc.length), false)).toBe(doc.length);
  });

  it('в тексте — только в пустой строке с курсором и при фокусе', () => {
    const doc = 'Акт 1\n\nСцена';
    expect(hintLineStart(at(doc, 6), true)).toBe(6);
    expect(hintLineStart(at(doc, 6), false)).toBeNull();
    expect(hintLineStart(at(doc, 2), true)).toBeNull();
  });
});
