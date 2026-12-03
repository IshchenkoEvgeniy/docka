import { describe, expect, it } from 'vitest';
import type { BoardElement } from '../../core';
import { definitionFor } from '../registry';
import type { MarkdownContext } from '../types';
import { DocumentElementDataSchema } from './schema';

const placed = (data: Record<string, unknown>) =>
  ({ type: 'document', data, color: 'default' }) as unknown as BoardElement; // нужны только эти поля

const context: MarkdownContext = {
  asset: () => '',
  entity: () => '',
  board: () => '',
  document: (documentId, blockId) => `[[${documentId}${blockId === null ? '' : `#^${blockId}`}]]`,
  children: () => '',
};

describe('элемент «Документ»', () => {
  const definition = definitionFor('document');

  it('схема: документ целиком по умолчанию, вид «текст»; неверная метка блока не проходит', () => {
    expect(DocumentElementDataSchema.parse({ documentId: 'doc-00001' })).toEqual({
      documentId: 'doc-00001',
      blockId: null,
      view: 'text',
    });
    expect(
      DocumentElementDataSchema.safeParse({ documentId: 'doc-00001', blockId: 'а б' }).success,
    ).toBe(false);
    expect(DocumentElementDataSchema.safeParse({ documentId: 'x' }).success).toBe(false);
  });

  it('Markdown — ссылка на документ или вставка блока; двойной щелчок открывает документ', () => {
    expect(definition.toMarkdown(placed({ documentId: 'doc-00001' }), null, context)).toBe(
      '[[doc-00001]]',
    );
    expect(
      definition.toMarkdown(placed({ documentId: 'doc-00001', blockId: 'b1' }), null, context),
    ).toBe('[[doc-00001#^b1]]');
    expect(definition.activate).toBe('open');
    expect(definition.target(placed({ documentId: 'doc-00001' }))).toEqual({
      kind: 'document',
      id: 'doc-00001',
    });
  });
});

describe('элемент «Документ»: виды', () => {
  const definition = definitionFor('document');

  it('у документа целиком видов нет, у блока — текст, чек-лист, таблица и карта с отметкой', () => {
    expect(definition.menuActions(placed({ documentId: 'doc-00001' }))).toEqual([]);
    const actions = definition.menuActions(
      placed({ documentId: 'doc-00001', blockId: 'b1', view: 'checklist' }),
    );
    expect(actions.map((action) => [action.changes, action.checked])).toEqual([
      [{ view: 'text' }, false],
      [{ view: 'checklist' }, true],
      [{ view: 'table' }, false],
      [{ view: 'mindmap' }, false],
      [{ view: 'columns' }, false],
    ]);
  });
});
