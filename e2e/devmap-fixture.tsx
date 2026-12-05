import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import * as Y from 'yjs';
import {
  createManualClock,
  createSequentialIdGenerator,
  plainToRichText,
  type BoardId,
  type ElementId,
  type NewElement,
} from '../src/core';
import { executeBoardCommand } from '../src/data';
import { BoardCanvas } from '../src/features/board';
import { NO_HOST } from '../src/features/board/host';
import { builtinTemplates } from '../src/features/templates/builtin';
import '../src/ui/global.css';
import '../src/ui/tokens.css';

document.documentElement.dataset.theme =
  new URLSearchParams(location.search).get('theme') ?? 'light';
const doc = new Y.Doc();
const boardId = 'devmap-board-01' as BoardId; // стабильный id тестовой доски
const environment = { clock: createManualClock(1), ids: createSequentialIdGenerator('dev') };
const board = builtinTemplates().boards.find((item) => item.id === 'builtin-dev-map')?.board;
if (board === undefined) throw new Error('Нет шаблона «Карта развития»');

// Как applyTemplate, но без проекта: фикстуре нужна только одна доска шаблона.
const elements: NewElement[] = board.elements.map((item) => ({
  type: item.type,
  data: item.data ?? {},
  color: item.color ?? 'default',
  placement: { x: item.x, y: item.y, width: item.width, height: item.height },
  ...(item.text === undefined ? {} : { richText: plainToRichText(item.text) }),
}));
const created = executeBoardCommand(
  doc,
  boardId,
  { kind: 'createElements', elements },
  environment,
);
const ids = (created.ok ? (created.value.createdIds ?? []) : []) as ElementId[]; // созданы выше
const end = (index: number) => ({
  kind: 'element' as const, // литерал вида конца стрелки
  elementId: ids[index] ?? ('' as ElementId), // индексы стрелок шаблона проверены тестом шаблона
  side: 'auto' as const, // литерал стороны
});
for (const connection of board.connections ?? [])
  executeBoardCommand(
    doc,
    boardId,
    { kind: 'createConnection', from: end(connection.from), to: end(connection.to) },
    environment,
  );

const root = document.getElementById('root');
if (root === null) throw new Error('Нет root');
createRoot(root).render(
  <StrictMode>
    <div style={{ height: '100%' }}>
      <BoardCanvas doc={doc} boardId={boardId} environment={environment} host={NO_HOST} />
    </div>
  </StrictMode>,
);
