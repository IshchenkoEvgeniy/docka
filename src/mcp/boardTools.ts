import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { assignKeys, boardOutline, elementDetails, readSyncMarker } from '../features/assistant';
import { ToolError } from './toolError';
import { BoardArg, ProjectArg, answer, snapshotOf } from './toolKit';
import type { Workspace } from './workspace';

const KeyArg = z.string().min(1).max(64);

function registerOutline(server: McpServer, workspace: Workspace): void {
  server.registerTool(
    'board_outline',
    {
      title: 'Обзор доски',
      description:
        'Сжатый обзор доски: строка на элемент — ключ (или id) · тип · первая строка текста · ' +
        'сводка (у секций status=… tasks=сделано/всего). Сначала элементы с ключом, затем без. ' +
        'Дешёвый способ понять доску; подробности — read_elements.',
      inputSchema: z.object({
        project: ProjectArg,
        board: BoardArg,
        types: z
          .array(z.string())
          .optional()
          .describe('Только эти типы, например ["section"]; по умолчанию все'),
      }),
      annotations: { readOnlyHint: true },
    },
    ({ project, board, types }) =>
      answer(() =>
        workspace.withProject(project, async (opened) => {
          const snapshot = await snapshotOf(opened, board);
          const marker = await readSyncMarker(
            opened.fs,
            workspace.config.deviceId,
            snapshot.board.id,
          );
          return boardOutline(snapshot, {
            ...(types === undefined ? {} : { types }),
            marker: marker?.marker ?? null,
          });
        }),
      ),
  );
}

function registerDetails(server: McpServer, workspace: Workspace): void {
  server.registerTool(
    'read_elements',
    {
      title: 'Подробности элементов',
      description:
        'Подробно о выбранных элементах по ключам или id: Markdown содержимого (задачи с [x], ' +
        'схема, заметки) и связи «Зависит от» / «Открывает». Запрашивайте только нужные.',
      inputSchema: z.object({
        project: ProjectArg,
        board: BoardArg,
        refs: z.array(z.string().min(1)).min(1).max(50).describe('Ключи или id элементов'),
      }),
      annotations: { readOnlyHint: true },
    },
    ({ project, board, refs }) =>
      answer(() =>
        workspace.withProject(project, async (opened) =>
          elementDetails(await snapshotOf(opened, board), refs),
        ),
      ),
  );
}

function registerAssignKeys(server: McpServer, workspace: Workspace): void {
  server.registerTool(
    'assign_keys',
    {
      title: 'Присвоить ключи',
      description:
        'Присваивает постоянные ключи элементам по id (id — из board_outline, раздел «Без ключа»). ' +
        'Нужно один раз для карты, созданной без ключей, чтобы sync_sections узнавал её секции. ' +
        'Всё или ничего.',
      inputSchema: z.object({
        project: ProjectArg,
        board: BoardArg,
        keys: z
          .array(z.object({ id: z.string().min(1), key: KeyArg }))
          .min(1)
          .max(500),
      }),
      annotations: { idempotentHint: true },
    },
    ({ project, board, keys }) =>
      answer(() =>
        workspace.withProject(
          project,
          async (opened) => {
            const snapshot = await snapshotOf(opened, board);
            const assignments = keys.map(({ id, key }) => ({ elementId: id, key }));
            const result = assignKeys(snapshot, assignments, workspace.environment);
            if (!result.ok) throw new ToolError(result.error);
            return `Ключи присвоены: ${String(result.value)} из ${String(keys.length)}`;
          },
          'write',
        ),
      ),
  );
}

/** Инструменты одной доски: обзор, подробности, ключи (ADR 0019). */
export function registerBoardTools(server: McpServer, workspace: Workspace): void {
  registerOutline(server, workspace);
  registerDetails(server, workspace);
  registerAssignKeys(server, workspace);
}
