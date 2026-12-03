import { describe, expect, it } from 'vitest';
import {
  analyzeDocument,
  type DocumentId,
  type MarkdownDocument,
  type Tag,
  type TagId,
} from '../../../core';
import { documentHasTag } from './tagFilter';

const TAGS = new Map<string, Tag>([
  ['tag-world1', { id: 'tag-world1' as TagId, name: 'мир/город', color: 'blue' }], // id в тестах корректные
]);

const document = (tags: Record<string, boolean> = {}): MarkdownDocument => ({
  id: 'doc-00001' as DocumentId, // id в тестах заведомо корректный
  title: 'Сюжет',
  folderId: null,
  tags,
  aliases: {},
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
});

describe('фильтр документов по тегу', () => {
  it('тег у записи — с вложенными', () => {
    expect(documentHasTag(document({ 'tag-world1': true }), undefined, 'мир', TAGS)).toBe(true);
    expect(documentHasTag(document({ 'tag-world1': false }), undefined, 'мир', TAGS)).toBe(false);
  });

  it('тег в тексте — по имени без учёта регистра, с вложенными', () => {
    const facts = analyzeDocument('Глава #Сюжет и #мир/порт');
    expect(documentHasTag(document(), facts, 'сюжет', TAGS)).toBe(true);
    expect(documentHasTag(document(), facts, 'мир', TAGS)).toBe(true);
    expect(documentHasTag(document(), facts, 'баг', TAGS)).toBe(false);
  });
});
