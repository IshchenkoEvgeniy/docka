import { describe, expect, it } from 'vitest';
import { liveTaskItems, taskLines, tasksAfter, type TaskItemData } from './taskItems';

describe('вставка списка в пункт', () => {
  it('маркеры и пустые строки убираются, обычный текст не меняется', () => {
    expect(taskLines('- [ ] Мост\r\n\r\n2. Башня\n• Ров\n-5 к урону')).toEqual([
      'Мост',
      'Башня',
      'Ров',
      '-5 к урону',
    ]);
  });

  it('новые пункты встают по порядку между текущим и следующим', () => {
    const items: Record<string, TaskItemData> = {
      a: { text: 'а', done: false, order: 1 },
      b: { text: 'б', done: false, order: 2 },
    };
    const [first, second] = liveTaskItems(items);
    if (first === undefined) throw new Error('нет пункта');
    let id = 0;
    const added = tasksAfter(['1', '2'], first, second, () => `n${String((id += 1))}`);
    expect(liveTaskItems({ ...items, ...added }).map((item) => item.text)).toEqual([
      'а',
      '1',
      '2',
      'б',
    ]);
  });
});
