import { EditorSelection, EditorState } from '@codemirror/state';
import { describe, expect, it } from 'vitest';
import { frontmatterHider } from './frontmatterHider';

const TEXT = '---\nстатус: черновик\n---\n# Акт 1';
const BODY = TEXT.indexOf('# Акт');

describe('скрытый блок свойств', () => {
  it('курсор в начале документа переносится за блок свойств', () => {
    const state = EditorState.create({ doc: TEXT, extensions: frontmatterHider() });
    const moved = state.update({ selection: EditorSelection.cursor(0) }).state;
    expect(moved.selection.main.head).toBe(BODY);
    const typed = moved.update({ changes: { from: moved.selection.main.head, insert: 'Я' } }).state;
    expect(typed.doc.toString()).toBe('---\nстатус: черновик\n---\nЯ# Акт 1');
  });

  it('без блока свойств курсор не трогается', () => {
    const state = EditorState.create({ doc: '# Акт 1', extensions: frontmatterHider() });
    expect(state.update({ selection: EditorSelection.cursor(0) }).state.selection.main.head).toBe(
      0,
    );
  });
});
