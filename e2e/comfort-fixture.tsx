import { useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import * as Y from 'yjs';
import {
  BoardIdSchema,
  createManualClock,
  createSequentialIdGenerator,
  plainToRichText,
  type BoardCommand,
  type ElementId,
} from '../src/core';
import {
  createBoardConnectionsStore,
  createBoardElementsStore,
  executeBoardCommand,
  type AssetState,
  type AssetStore,
} from '../src/data';
import { BoardCanvas } from '../src/features/board';
import { NO_HOST } from '../src/features/board/host';
import { readSystemClipboard, writeSystemClipboard } from '../src/platform';
import '../src/ui/global.css';
import '../src/ui/tokens.css';

document.documentElement.dataset.theme =
  new URLSearchParams(location.search).get('theme') ?? 'light';
const environment = { clock: createManualClock(1), ids: createSequentialIdGenerator('comfort') };
const doc = new Y.Doc();
const boardId = BoardIdSchema.parse('board-comfort');

function run(command: BoardCommand): ElementId {
  const result = executeBoardCommand(doc, boardId, command, environment);
  if (!result.ok) throw new Error(result.error);
  return (result.value.createdId ?? '') as ElementId; // id новой карточки
}

/** Картинка 40×30 одного цвета: рисуется на месте, файлов в тестах нет. */
function pictureUrl(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 40;
  canvas.height = 30;
  const context = canvas.getContext('2d');
  if (context === null) throw new Error('Нет Canvas');
  context.fillStyle = 'rgb(200, 40, 40)';
  context.fillRect(0, 0, 40, 30);
  return canvas.toDataURL('image/png');
}
const ready: AssetState = { status: 'ready', url: pictureUrl() };
const assets: AssetStore = {
  put: () => Promise.resolve({ ok: true, value: 'pasted.png' }),
  get: () => ready,
  subscribe: () => () => undefined,
  retryMissing: () => undefined,
  dispose: () => undefined,
};

const note = (text: string, x: number, y: number) =>
  run({
    kind: 'createElement',
    type: 'note',
    placement: { x, y, width: 200, height: 48 },
    data: {},
    richText: plainToRichText(text),
  });

run({
  kind: 'createElement',
  type: 'table',
  placement: { x: 0, y: 0, width: 420, height: 170 },
  data: {
    columns: {
      name: { name: 'Имя', kind: 'text', order: 1 },
      price: { name: 'Цена', kind: 'number', order: 2 },
    },
    rows: {
      row1: { order: 1, cells: { name: 'Меч', price: 10 } },
      row2: { order: 2, cells: { name: 'Щит', price: 20 } },
    },
    sort: null,
  },
});
run({
  kind: 'createElement',
  type: 'image',
  placement: { x: 0, y: 280, width: 200, height: 150 },
  data: { asset: 'picture.png', naturalWidth: 40, naturalHeight: 30, name: 'red.png' },
});
const from = note('Начало', 520, 0);
const to = note('Конец', 900, 0);
run({
  kind: 'createConnection',
  from: { kind: 'element', elementId: from, side: 'auto' },
  to: { kind: 'element', elementId: to, side: 'auto' },
  style: { lineStyle: 'straight', endMarker: 'arrow' },
});
const root = note('Карта', 520, 300);
run({ kind: 'makeMindMapRoot', elementId: root, direction: 'right' });
run({
  kind: 'addMindMapNode',
  anchorId: root,
  relation: 'child',
  element: {
    type: 'note',
    placement: { x: 0, y: 0, width: 200, height: 48 },
    data: {},
    richText: plainToRichText('Ветка'),
  },
});

const elements = createBoardElementsStore(doc);
const connections = createBoardConnectionsStore(doc);
const host = {
  ...NO_HOST,
  assets,
  readClipboard: readSystemClipboard,
  writeClipboard: writeSystemClipboard,
};

function Fixture() {
  const items = useSyncExternalStore(elements.subscribe, elements.getSnapshot);
  const lines = useSyncExternalStore(connections.subscribe, connections.getSnapshot);
  return (
    <>
      <BoardCanvas
        boardId={boardId}
        doc={doc}
        environment={environment}
        host={host}
        zoomedOutView="content"
      />
      <output hidden data-testid="state">
        {JSON.stringify({ elements: [...items.values()], connections: [...lines.values()] })}
      </output>
    </>
  );
}

const container = document.getElementById('root');
if (container === null) throw new Error('Нет #root');
createRoot(container).render(<Fixture />);
