import { describe, expect, it } from 'vitest';
import {
  analyzeDocument,
  type DocumentId,
  type LinkCandidate,
  type MarkdownDocument,
} from '../../../core';
import { findBacklinks } from './backlinks';

const document = (id: string, title: string): MarkdownDocument => ({
  id: id as DocumentId, // id в тестах заведомо корректные
  title,
  folderId: null,
  tags: {},
  aliases: {},
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
});

const CANDIDATES: LinkCandidate[] = [
  {
    kind: 'document',
    id: 'doc-tavern',
    name: 'Таверна',
    aliases: ['Трактир'],
    qualifier: 'Документ',
  },
  { kind: 'entity', id: 'npc-garret', name: 'Гаррет', aliases: [], qualifier: 'НПС' },
  { kind: 'board', id: 'board-garret', name: 'Гаррет', aliases: [], qualifier: 'Доска' },
];

const DOCUMENTS = [
  document('doc-plot', 'Сюжет'),
  document('doc-tavern', 'Таверна'),
  document('doc-notes', 'Заметки'),
];

const FACTS = new Map([
  ['doc-plot', analyzeDocument('Идём в [[Таверна]].\nТам [[Гаррет]].\nСнова [[трактир]].')],
  ['doc-tavern', analyzeDocument('Сама [[Таверна#Подвал]] и [[Гаррет (Доска)]]')],
  ['doc-notes', analyzeDocument('Без ссылок')],
]);

describe('ссылаются сюда', () => {
  it('документ: по названию и псевдониму, без ссылок на себя', () => {
    const found = findBacklinks(
      { kind: 'document', id: 'doc-tavern' },
      FACTS,
      DOCUMENTS,
      CANDIDATES,
    );
    expect(found.map((item) => [item.document.title, item.lines])).toEqual([
      ['Сюжет', ['Идём в [[Таверна]].', 'Снова [[трактир]].']],
    ]);
  });

  it('неоднозначная ссылка считается только за первую цель; явная форма — за свою', () => {
    const entity = findBacklinks(
      { kind: 'entity', id: 'npc-garret' },
      FACTS,
      DOCUMENTS,
      CANDIDATES,
    );
    expect(entity.map((item) => item.document.title)).toEqual(['Сюжет']);
    const board = findBacklinks(
      { kind: 'board', id: 'board-garret' },
      FACTS,
      DOCUMENTS,
      CANDIDATES,
    );
    expect(board.map((item) => item.document.title)).toEqual(['Таверна']);
  });
});
