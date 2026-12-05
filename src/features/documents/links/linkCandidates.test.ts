import { describe, expect, it } from 'vitest';
import type {
  Board,
  BoardId,
  DocumentId,
  Entity,
  EntityId,
  EntityType,
  EntityTypeId,
  MarkdownDocument,
} from '../../../core';
import { buildLinkCandidates } from './linkCandidates';

const document = (
  id: string,
  title: string,
  extra: Partial<MarkdownDocument> = {},
): MarkdownDocument => ({
  id: id as DocumentId, // id в тестах заведомо корректные
  title,
  folderId: null,
  tags: {},
  aliases: {},
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
  ...extra,
});

const board = (id: string, title: string): Board => ({
  id: id as BoardId, // id в тестах заведомо корректные
  title,
  parentId: null,
  icon: null,
  color: 'default',
  background: 'dots',
  tags: {},
  status: null,
  foundation: false,
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
});

const npcType = { id: 'type-npc' as EntityTypeId, name: '', builtin: 'npc' } as EntityType; // в тесте нужны только имя и вид
const entity = (id: string, name: string, deletedAt: number | null = null) =>
  ({ id: id as EntityId, typeId: npcType.id, name, deletedAt }) as Entity; // в тесте нужны только эти поля

describe('цели ссылок', () => {
  it('живые документы с активными псевдонимами, сущности с типом, доски', () => {
    const candidates = buildLinkCandidates({
      documents: [
        document('doc-00001', 'Сюжет', { aliases: { Черновик: true, Старое: false } }),
        document('doc-00002', 'Удалённый', { deletedAt: 5 }),
        document('doc-00003', ''),
      ],
      folders: [],
      boards: [board('board-0001', 'Карта мира')],
      entities: new Map([
        ['npc-00001', entity('npc-00001', 'Гаррет')],
        ['npc-00002', entity('npc-00002', 'Призрак', 9)],
      ]),
      types: new Map([[npcType.id, npcType]]),
    });
    expect(candidates).toEqual([
      {
        kind: 'document',
        id: 'doc-00001',
        name: 'Сюжет',
        aliases: ['Черновик'],
        qualifier: 'Документ',
      },
      { kind: 'entity', id: 'npc-00001', name: 'Гаррет', aliases: [], qualifier: 'НПС' },
      { kind: 'board', id: 'board-0001', name: 'Карта мира', aliases: [], qualifier: 'Доска' },
    ]);
  });
});
