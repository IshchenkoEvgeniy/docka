import type { BoardElement } from '../../core';
import { definitionFor, type MarkdownContext } from '../../elements';
import type { BoardSnapshot } from './boardSnapshot';

/** Ссылки на файлы, сущности и доски — именами: ИИ нужен смысл, не путь; вложенное — по порядку. */
function markdownOf(snapshot: BoardSnapshot, element: BoardElement): string {
  const context: MarkdownContext = {
    asset: (_asset, name) => name,
    entity: () => '',
    board: (boardId) => boardId,
    document: () => '',
    children: () =>
      snapshot.elements
        .filter((child) => child.parentId === element.id)
        .sort((a, b) => a.y - b.y || a.x - b.x)
        .map((child) => markdownOf(snapshot, child))
        .join('\n\n'),
  };
  return definitionFor(element.type).toMarkdown(element, snapshot.richOf(element.id), context);
}

const refOf = (snapshot: BoardSnapshot, element: BoardElement) =>
  `${element.key ?? element.id} (${snapshot.titleOf(element)})`;

function links(snapshot: BoardSnapshot, element: BoardElement): string[] {
  const byId = new Map(snapshot.elements.map((item) => [item.id, item]));
  const ends = (side: 'from' | 'to', other: 'from' | 'to') =>
    snapshot.connections.flatMap((connection) => {
      const self = connection[side];
      const far = connection[other];
      if (self.kind !== 'element' || self.elementId !== element.id || far.kind !== 'element')
        return [];
      const target = byId.get(far.elementId);
      return target === undefined ? [] : [refOf(snapshot, target)];
    });
  const incoming = ends('to', 'from');
  const outgoing = ends('from', 'to');
  return [
    ...(incoming.length === 0 ? [] : [`Зависит от: ${incoming.join(', ')}`]),
    ...(outgoing.length === 0 ? [] : [`Открывает: ${outgoing.join(', ')}`]),
  ];
}

/** Подробности элементов по ключам или id: Markdown типа (задачи, схема, заметки) и связи. */
export function elementDetails(snapshot: BoardSnapshot, refs: readonly string[]): string {
  const byId = new Map<string, BoardElement>(
    snapshot.elements.map((element) => [element.id, element]),
  );
  return refs
    .map((ref) => {
      const element = snapshot.byKey.get(ref) ?? byId.get(ref);
      if (element === undefined) return `## ${ref}\nНе найден на доске`;
      const definition = definitionFor(element.type);
      const summary = definition.summary(element);
      const body = markdownOf(snapshot, element);
      return [
        `## ${element.key ?? element.id} · ${element.type}${summary === '' ? '' : ` · ${summary}`}`,
        body,
        ...links(snapshot, element),
      ]
        .filter((part) => part.trim() !== '')
        .join('\n');
    })
    .join('\n\n');
}
