import { describe, expect, it } from 'vitest';
import type { BoardElement, RichNode } from '../../core';
import { definitionFor } from '../registry';
import { SectionDataSchema } from './schema';

const placed = (data: Record<string, unknown>) =>
  ({ type: 'section', data }) as unknown as BoardElement; // определению нужны только type и data

const tasks = {
  a: { text: 'Спрайты', done: true, order: 1 },
  b: { text: 'Порядок слоёв', done: false, order: 2 },
  c: { text: '', done: false, order: 3 },
  d: { text: 'Старое', done: true, order: 4, removed: true },
};

const notes: RichNode[] = [
  { type: 'element', name: 'paragraph', children: [{ type: 'text', text: 'Сначала тайлы' }] },
];

describe('секция (ADR 0018)', () => {
  it('схема: новая секция без полей статуса и вида, неизвестный статус отклоняется', () => {
    const fresh = definitionFor('section').createData();
    expect(SectionDataSchema.safeParse(fresh).success).toBe(true);
    expect(SectionDataSchema.safeParse({ title: 'А', status: 'archived' }).success).toBe(false);
    expect(SectionDataSchema.safeParse({ title: 'А', view: 'huge' }).success).toBe(false);
  });

  it('открытые задачи для поиска: пустые и удалённые пункты не считаются', () => {
    expect(definitionFor('section').openTasks(placed({ title: 'Отрисовка', tasks }))).toBe(1);
  });

  it('Markdown: название, статус, задачи и заметки', () => {
    const element = placed({ title: 'Отрисовка', status: 'inProgress', tasks });
    const context = {} as never; // секции контекст экспорта не нужен
    expect(definitionFor('section').toMarkdown(element, notes, context)).toBe(
      '**Отрисовка** · В процессе реализации\n\n- [x] Спрайты\n- [ ] Порядок слоёв\n\nСначала тайлы',
    );
    expect(definitionFor('section').toPlainText(element, notes)).toBe(
      'Отрисовка\n[x] Спрайты\n[ ] Порядок слоёв\nСначала тайлы',
    );
  });

  it('меню: вид, статус и «основа» отмечены по данным и меняют только своё поле', () => {
    const actions = definitionFor('section').menuActions(
      placed({ title: 'Время', status: 'done', foundation: true, view: 'mini' }),
    );
    expect(actions.filter((action) => action.checked).map((action) => action.id)).toEqual([
      'view-mini',
      'status-done',
      'foundation',
    ]);
    expect(actions.find((action) => action.id === 'foundation')?.changes).toEqual({
      foundation: false,
    });
    expect(actions.find((action) => action.id === 'status-none')?.changes).toEqual({
      status: null,
    });
  });
});
