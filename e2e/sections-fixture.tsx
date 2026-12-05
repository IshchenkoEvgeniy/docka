import { StrictMode, useSyncExternalStore } from 'react';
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
import { createBoardElementsStore, executeBoardCommand } from '../src/data';
import { BoardCanvas } from '../src/features/board';
import { NO_HOST } from '../src/features/board/host';
import '../src/ui/global.css';
import '../src/ui/tokens.css';

document.documentElement.dataset.theme =
  new URLSearchParams(location.search).get('theme') ?? 'light';
const doc = new Y.Doc();
const boardId = 'sections-board-01' as BoardId; // стабильный id тестовой доски
const environment = { clock: createManualClock(1), ids: createSequentialIdGenerator('map') };

/** Задачи секции: done — сколько первых отмечено. */
function tasks(names: readonly string[], done: number) {
  return Object.fromEntries(
    names.map((text, index) => [`t${String(index)}`, { text, done: index < done, order: index }]),
  );
}

function section(
  title: string,
  x: number,
  y: number,
  extra: Record<string, unknown> = {},
  width = 220,
): NewElement {
  return { type: 'section', data: { title, ...extra }, placement: { x, y, width, height: 56 } };
}

const many = (prefix: string, count: number) =>
  Array.from({ length: count }, (_, index) => `${prefix} ${String(index + 1)}`);

const created = executeBoardCommand(
  doc,
  boardId,
  {
    kind: 'createElements',
    elements: [
      {
        type: 'title',
        richText: plainToRichText('Начало разработки'),
        data: {},
        placement: { x: 300, y: 560, width: 320, height: 56 },
      },
      section('Основа: данные предметов', 350, 440, {
        status: 'done',
        foundation: true,
        tasks: tasks(many('Шаг', 10), 10),
      }),
      section('Игровое время', 60, 300, { status: 'done', foundation: true }),
      section('Грядки и урожай', 350, 300, { status: 'done', tasks: tasks(many('Шаг', 15), 15) }),
      section('Интерьеры зданий', 640, 300, {
        status: 'inProgress',
        tasks: tasks(['Дома', 'Мебель', 'Свет', 'Двери', 'Лестницы', 'Окна', 'Звук'], 4),
      }),
      section('Жители деревни', 60, 160, { status: 'planned', tasks: tasks(many('Шаг', 12), 0) }),
      section('Разлом', 350, 160, { status: 'ready', tasks: tasks(many('Шаг', 6), 0) }),
      section('Конвейеры', 640, 160, { status: 'idea', view: 'mini' }, 160),
      section('Без статуса', 640, 40, { view: 'mini', tasks: tasks(['Набросок'], 0) }, 160),
    ],
  },
  environment,
);
const ids = (created.ok ? (created.value.createdIds ?? []) : []) as ElementId[]; // созданы выше
const end = (index: number) => ({
  kind: 'element' as const, // литерал вида конца стрелки
  elementId: ids[index],
  side: 'auto' as const, // литерал стороны
});
const LINKS: readonly (readonly [number, number])[] = [
  [0, 1],
  [1, 2],
  [1, 3],
  [1, 4],
  [2, 5],
  [3, 6],
  [4, 7],
];
for (const [from, to] of LINKS) {
  executeBoardCommand(
    doc,
    boardId,
    { kind: 'createConnection', from: end(from), to: end(to) },
    environment,
  );
}

const elements = createBoardElementsStore(doc);
const host = { ...NO_HOST };

function Fixture() {
  const snapshot = useSyncExternalStore(elements.subscribe, elements.getSnapshot);
  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      <div style={{ flex: 1, minHeight: 0 }}>
        <BoardCanvas
          doc={doc}
          boardId={boardId}
          environment={environment}
          host={host}
          zoomedOutView="content"
        />
      </div>
      <output hidden data-testid="elements">
        {JSON.stringify([...snapshot.values()].sort((a, b) => a.z - b.z))}
      </output>
    </div>
  );
}
const root = document.getElementById('root');
if (root === null) throw new Error('Нет root');
createRoot(root).render(
  <StrictMode>
    <Fixture />
  </StrictMode>,
);
