import {
  EditorSelection,
  type ChangeSpec,
  type EditorState,
  type Line,
  type TransactionSpec,
} from '@codemirror/state';

/**
 * Правки разметки для горячих клавиш, панели над клавиатурой и меню «/»: функции
 * «состояние → правка», проверяются без DOM. Разметка остаётся текстом Markdown (ADR 0014).
 */
export type FormatCommand = (state: EditorState) => TransactionSpec | null;

/** Строки, которых касается выделение, без повторов. */
function selectedLines(state: EditorState): Line[] {
  const lines = new Map<number, Line>();
  for (const range of state.selection.ranges) {
    const first = state.doc.lineAt(range.from).number;
    const last = state.doc.lineAt(range.to).number;
    for (let number = first; number <= last; number += 1) lines.set(number, state.doc.line(number));
  }
  return [...lines.values()];
}

/** Жирный, курсив, код, зачёркнутый: обернуть выделение или снять обёртку. */
export function toggleInline(marker: string): FormatCommand {
  const size = marker.length;
  return (state) =>
    state.changeByRange((range) => {
      const before = state.sliceDoc(range.from - size, range.from);
      const after = state.sliceDoc(range.to, range.to + size);
      if (before === marker && after === marker) {
        return {
          changes: [
            { from: range.from - size, to: range.from },
            { from: range.to, to: range.to + size },
          ],
          range: EditorSelection.range(range.from - size, range.to - size),
        };
      }
      return {
        changes: [
          { from: range.from, insert: marker },
          { from: range.to, insert: marker },
        ],
        range: EditorSelection.range(range.from + size, range.to + size),
      };
    });
}

const HEADING_PREFIX = /^\s{0,3}(#{1,6})\s+/;

/** Заголовок уровня 1–6 у строк выделения; тот же уровень ещё раз — обычный текст. */
export function setHeading(level: number): FormatCommand {
  return (state) => {
    const changes: ChangeSpec[] = selectedLines(state).map((line) => {
      const current = HEADING_PREFIX.exec(line.text);
      const same = current?.[1]?.length === level;
      const insert = level === 0 || same ? '' : `${'#'.repeat(level)} `;
      return { from: line.from, to: line.from + (current?.[0].length ?? 0), insert };
    });
    return { changes };
  };
}

const TASK = /^(\s*)([-*+]) \[([ xX])\] /;
const BULLET = /^(\s*)([-*+]) /;
const INDENT = /^\s*/;

function taskChange(line: Line): ChangeSpec {
  const task = TASK.exec(line.text);
  if (task !== null) {
    const at = line.from + (task[1] ?? '').length + 3;
    return { from: at, to: at + 1, insert: task[3] === ' ' ? 'x' : ' ' };
  }
  const bullet = BULLET.exec(line.text);
  if (bullet !== null) return { from: line.from + bullet[0].length, insert: '[ ] ' };
  return { from: line.from + (INDENT.exec(line.text)?.[0].length ?? 0), insert: '- [ ] ' };
}

/** Задача: обычная строка или пункт списка становится задачей, у задачи меняется отметка. */
export const toggleTask: FormatCommand = (state) => ({
  changes: selectedLines(state).map(taskChange),
});

/** Вставка пары с курсором посередине: `[[` + `]]` для ссылки. */
export function insertPair(open: string, close: string): FormatCommand {
  return (state) =>
    state.changeByRange((range) => ({
      changes: [
        { from: range.from, insert: open },
        { from: range.to, insert: close },
      ],
      range: EditorSelection.range(range.from + open.length, range.to + open.length),
    }));
}

/** Вставка текста на место выделения. */
export function insertText(text: string): FormatCommand {
  return (state) => state.replaceSelection(text);
}
