import { describe, expect, it } from 'vitest';
import type { TextChange } from './frontmatter';
import { blockTable, blockTasks, cellChange, toggleTaskChange } from './views';

const apply = (text: string, change: TextChange) =>
  text.slice(0, change.from) + change.insert + text.slice(change.to);
const whole = (text: string) => ({ from: 0, to: text.length });

describe('вид «чек-лист»', () => {
  it('задачи с отметкой и вложенностью; метка блока не входит в текст', () => {
    const text = '- [ ] Пролог ^tasks\n  - [x] Сцена в трюме\n- обычный пункт\n- [X] Финал';
    expect(
      blockTasks(text, whole(text)).map((task) => [task.text, task.checked, task.depth]),
    ).toEqual([
      ['Пролог', false, 0],
      ['Сцена в трюме', true, 1],
      ['Финал', true, 0],
    ]);
  });

  it('флажок меняет только знак в скобках', () => {
    const text = '- [ ] Пролог\n- [x] Финал';
    const [first, second] = blockTasks(text, whole(text));
    if (first === undefined || second === undefined) throw new Error('нет задач');
    expect(apply(text, toggleTaskChange(first))).toBe('- [x] Пролог\n- [x] Финал');
    expect(apply(text, toggleTaskChange(second))).toBe('- [ ] Пролог\n- [ ] Финал');
  });
});

describe('вид «таблица»', () => {
  const text =
    '| Имя | Роль |\n| --- | :-: |\n| Гаррет | трактирщик |\n|  | стражник \\| ночью |\n^t1';

  it('заголовок и строки; экранированная черта — часть ячейки; метка не строка', () => {
    const table = blockTable(text, whole(text));
    expect(table?.header.map((cell) => cell.text)).toEqual(['Имя', 'Роль']);
    expect(table?.rows.map((row) => row.map((cell) => cell.text))).toEqual([
      ['Гаррет', 'трактирщик'],
      ['', 'стражник | ночью'],
    ]);
  });

  it('правка ячейки меняет только её содержимое', () => {
    const table = blockTable(text, whole(text));
    const empty = table?.rows[1]?.[0];
    const role = table?.rows[0]?.[1];
    if (empty === undefined || role === undefined) throw new Error('нет ячеек');
    expect(apply(text, cellChange(role, 'хозяин | бара'))).toContain(
      '| Гаррет | хозяин \\| бара |',
    );
    expect(apply(text, cellChange(empty, 'Мира'))).toContain('| Мира | стражник');
  });

  it('без строки-разделителя таблицы нет', () => {
    expect(blockTable('| a | b |\nтекст', whole('| a | b |\nтекст'))).toBeNull();
  });

  it('обратная косая черта перед чертой ячейки сохраняется без лишнего столбца', () => {
    const first = blockTable(text, whole(text))?.rows[0]?.[0];
    if (first === undefined) throw new Error('нет ячейки');
    const value = String.raw`путь \| склад`;
    const updated = apply(text, cellChange(first, value));
    expect(blockTable(updated, whole(updated))?.rows[0]?.map((cell) => cell.text)).toEqual([
      value,
      'трактирщик',
    ]);
  });
});
