import { describe, expect, it } from 'vitest';
import { ElementSchema, plainToRichText, type BoardElement, type RichNode } from '../../../core';
import { draftFromPastedText } from '../../../elements';
import { boardMarkdown, type BoardMarkdownSource } from './boardMarkdown';

const ASSET_A = `${'a'.repeat(64)}.png`;
const ASSET_B = `${'b'.repeat(64)}.png`;

function element(
  id: string,
  type: string,
  at: { x: number; y: number },
  changes: Partial<Record<string, unknown>> = {},
): BoardElement {
  return ElementSchema.parse({
    id,
    boardId: 'board-0001',
    type,
    x: at.x,
    y: at.y,
    width: 200,
    height: 100,
    z: 0,
    parentId: null,
    color: 'default',
    locked: false,
    tags: {},
    data: {},
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
    ...changes,
  });
}

const node = (parentId: string | null, order: number) => ({
  tree: { parentId, order, collapsed: parentId === null, offset: null },
});

function source(elements: BoardElement[], texts: Record<string, string>): BoardMarkdownSource {
  const rich = new Map<string, RichNode[]>(
    Object.entries(texts).map(([id, text]) => [id, plainToRichText(text)]),
  );
  return {
    title: 'Таверна «Пони»',
    elements: new Map(elements.map((item) => [item.id, item])),
    richTextOf: (id) => rich.get(id) ?? null,
    entity: (entityId, asset) => `### ${entityId}\n\n![портрет](${asset(ASSET_A, 'Борис')})`,
    board: (boardId) => `[${boardId}](${boardId}.md)`,
    document: (documentId) => `[[${documentId}]]`,
  };
}

const table = draftFromPastedText('Имя\tРоль\nБорис\tхозяин | повар');

describe('доска в Markdown', () => {
  it('порядок чтения, заголовки, колонка разделом, чек-лист, таблица, доска и сущность', () => {
    const result = boardMarkdown(
      source(
        [
          element('note-0002', 'note', { x: 300, y: 0 }),
          element('title-001', 'title', { x: 0, y: -100 }),
          element('note-0001', 'note', { x: 0, y: 0 }),
          element('column-01', 'column', { x: 0, y: 200 }),
          element('child-002', 'note', { x: 0, y: 90 }, { parentId: 'column-01' }),
          element('child-001', 'note', { x: 0, y: 40 }, { parentId: 'column-01' }),
          element(
            'check-001',
            'checklist',
            { x: 0, y: 400 },
            {
              data: {
                items: {
                  b: { text: 'Ключ', done: false, order: 2 },
                  a: { text: 'Сундук', done: true, order: 1 },
                  c: { text: 'Старое', done: false, order: 3, removed: true },
                },
              },
            },
          ),
          element('table-001', 'table', { x: 0, y: 500 }, { data: table?.draft.data ?? {} }),
          element('board-001', 'board', { x: 0, y: 600 }, { data: { boardId: 'board-cellar' } }),
          element(
            'entity-01',
            'entity',
            { x: 0, y: 700 },
            {
              data: { entityId: 'entity-boris', view: 'card' },
            },
          ),
          element('note-gone', 'note', { x: 0, y: 800 }, { deletedAt: 5 }),
        ],
        {
          'title-001': 'Первый этаж',
          'note-0001': 'Слева *важно*',
          'note-0002': 'Справа',
          'column-01': 'Персонал',
          'child-001': 'Повар',
          'child-002': 'Официант',
          'check-001': 'Найти',
          'note-gone': 'Удалённая',
        },
      ),
    );
    expect(result.markdown).toBe(
      [
        '# Таверна «Пони»',
        '## Первый этаж',
        'Слева \\*важно\\*',
        'Справа',
        '## Персонал',
        'Повар',
        'Официант',
        '**Найти**',
        '- [x] Сундук\n- [ ] Ключ',
        '| Имя | Роль |\n| --- | --- |\n| Борис | хозяин \\| повар |',
        '[board-cellar](board-cellar.md)',
        '### entity-boris',
        '![портрет](assets/Борис.png)',
      ].join('\n\n') + '\n',
    );
    expect(result.assets).toEqual([{ asset: ASSET_A, path: 'assets/Борис.png' }]);
  });

  it('файлы: читаемые имена без совпадений, один файл — одна копия', () => {
    const result = boardMarkdown(
      source(
        [
          element(
            'image-001',
            'image',
            { x: 0, y: 0 },
            {
              data: { asset: ASSET_A, naturalWidth: 10, naturalHeight: 10, name: 'Карта мира.png' },
            },
          ),
          element(
            'image-002',
            'image',
            { x: 0, y: 100 },
            {
              data: { asset: ASSET_B, naturalWidth: 10, naturalHeight: 10, name: 'карта мира' },
            },
          ),
          element(
            'image-003',
            'image',
            { x: 0, y: 200 },
            {
              data: { asset: ASSET_A, naturalWidth: 10, naturalHeight: 10, name: 'Копия' },
            },
          ),
          element(
            'file-0001',
            'file',
            { x: 0, y: 300 },
            {
              data: { asset: ASSET_B, name: 'карта мира', mime: 'image/png', size: 1 },
            },
          ),
        ],
        {},
      ),
    );
    expect(result.markdown).toBe(
      [
        '# Таверна «Пони»',
        '![Карта мира.png](assets/Карта%20мира.png)',
        '![карта мира](assets/карта%20мира%20%282%29.png)',
        '![Копия](assets/Карта%20мира.png)',
        '[карта мира](assets/карта%20мира%20%282%29.png)',
      ].join('\n\n') + '\n',
    );
    expect(result.assets).toHaveLength(2);
  });

  it('майнд-карта — корень и вложенный список, включая свёрнутые ветки', () => {
    const result = boardMarkdown(
      source(
        [
          element('root-0001', 'note', { x: 0, y: 0 }, node(null, 0)),
          element('child-002', 'note', { x: 300, y: 100 }, node('root-0001', 2)),
          element('child-001', 'note', { x: 300, y: -100 }, node('root-0001', 1)),
          element('grand-001', 'note', { x: 600, y: -100 }, node('child-001', 1)),
        ],
        {
          'root-0001': 'Квест',
          'child-001': 'Найти кузнеца',
          'child-002': 'Вернуть\nмеч',
          'grand-001': 'Спросить в таверне',
        },
      ),
    );
    expect(result.markdown).toBe(
      '# Таверна «Пони»\n\nКвест\n\n- Найти кузнеца\n  - Спросить в таверне\n- Вернуть меч\n',
    );
  });
});
