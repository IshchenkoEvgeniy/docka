import { describe, expect, it } from 'vitest';
import { EntitySchema, EntityTypeSchema, plainToRichText } from '../../../core';
import { entityMarkdown, type EntityMarkdownSource } from './entityMarkdown';

const field = (name: string, kind: string, order: number, extra: object = {}) => ({
  name,
  builtin: null,
  kind,
  order,
  onCard: true,
  deletedAt: null,
  ...extra,
});

const type = EntityTypeSchema.parse({
  id: 'type-npc01',
  name: 'Персонаж',
  builtin: null,
  icon: '🙂',
  color: 'default',
  fields: {
    roleField: field('Роль', 'select', 1, {
      options: {
        cookOpt1: { name: 'Повар', builtin: null, order: 1, color: 'default' },
        guardOpt: { name: 'Стража', builtin: null, order: 2, color: 'default' },
      },
    }),
    ageField01: field('Возраст', 'number', 2),
    aliveField: field('Жив', 'boolean', 3),
    homeField1: field('Дом', 'relation', 4),
    photoField: field('Портрет', 'image', 5),
    storyField: field('История', 'longText', 6),
    emptyField: field('Прозвище', 'text', 7),
    goneField1: field('Удалено', 'text', 8, { deletedAt: 3 }),
  },
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
});

const entity = (id: string, name: string, values: Record<string, unknown>) =>
  EntitySchema.parse({
    id,
    typeId: 'type-npc01',
    name,
    values,
    tags: {},
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  });

const source: EntityMarkdownSource = {
  entities: new Map([
    [
      'entity-boris',
      entity('entity-boris', 'Борис *Пузо*', {
        roleField: 'cookOpt1',
        ageField01: 52,
        aliveField: true,
        homeField1: 'entity-tavern',
        photoField: `${'c'.repeat(64)}.jpg`,
        goneField1: 'скрыто',
      }),
    ],
    ['entity-tavern', entity('entity-tavern', 'Таверна', {})],
  ]),
  types: new Map([[type.id, type]]),
  longText: (entityId, fieldId) =>
    entityId === 'entity-boris' && fieldId === 'storyField'
      ? plainToRichText('Пришёл с севера.\nУмеет петь.')
      : null,
  asset: (asset) => `assets/${asset.slice(0, 4)}.jpg`,
};

describe('сущность в Markdown', () => {
  it('заголовок с типом, заполненные поля списком, длинный текст абзацами', () => {
    expect(entityMarkdown('entity-boris', source)).toBe(
      [
        '### Борис \\*Пузо\\* · Персонаж',
        [
          '- **Роль:** Повар',
          '- **Возраст:** 52',
          '- **Жив:** Да',
          '- **Дом:** Таверна',
          '- **Портрет:** ![Портрет](assets/cccc.jpg)',
        ].join('\n'),
        '**История**\n\nПришёл с севера.\n\nУмеет петь.',
      ].join('\n\n'),
    );
  });

  it('пустая сущность — только заголовок; удалённая или неизвестная — ничего', () => {
    expect(entityMarkdown('entity-tavern', source)).toBe('### Таверна · Персонаж');
    expect(entityMarkdown('entity-none', source)).toBe('');
  });
});
