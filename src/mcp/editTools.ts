import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import {
  ElementMoveSchema,
  NewTextElementSchema,
  addTextElements,
  createChildBoard,
  moveBoardElements,
} from '../features/assistant';
import { pickBoard } from './boards';
import { ToolError } from './toolError';
import { BoardArg, ProjectArg, answer, snapshotOf } from './toolKit';
import type { Workspace } from './workspace';

function registerCreateBoard(server: McpServer, workspace: Workspace): void {
  server.registerTool(
    'create_board',
    {
      title: 'Создать доску',
      description:
        'Новая доска внутри parent (по умолчанию — корневая доска проекта) и её карточка на ' +
        'родительской доске. Возвращает id новой доски.',
      inputSchema: z.object({
        project: ProjectArg,
        title: z.string().trim().min(1).max(200),
        parent: BoardArg.optional(),
      }),
      annotations: { destructiveHint: false },
    },
    ({ project, title, parent }) =>
      answer(() =>
        workspace.withProject(
          project,
          async (opened) => {
            const parentId =
              parent === undefined ? opened.meta.rootBoardId : pickBoard(opened, parent).id;
            const created = await createChildBoard(opened, parentId, title, workspace.environment);
            if (!created.ok) throw new ToolError(created.error);
            return `Доска «${title}» создана: ${created.value}`;
          },
          'write',
        ),
      ),
  );
}

function registerAddElements(server: McpServer, workspace: Workspace): void {
  server.registerTool(
    'add_elements',
    {
      title: 'Добавить элементы',
      description:
        'Кладёт на доску элементы с текстом (note — заметка, title — заголовок, frame — рамка ' +
        'с подписью) одним действием. Без x/y — столбцом справа от содержимого. key — чтобы ' +
        'потом находить элемент. Возвращает ключи или id.',
      inputSchema: z.object({
        project: ProjectArg,
        board: BoardArg,
        elements: z.array(NewTextElementSchema).min(1).max(200),
      }),
      annotations: { destructiveHint: false },
    },
    ({ project, board, elements }) =>
      answer(() =>
        workspace.withProject(
          project,
          async (opened) => {
            const snapshot = await snapshotOf(opened, board);
            const added = addTextElements(snapshot, elements, workspace.environment);
            if (!added.ok) throw new ToolError(added.error);
            return `Добавлено: ${added.value.join(', ')}`;
          },
          'write',
        ),
      ),
  );
}

function registerMoveElements(server: McpServer, workspace: Workspace): void {
  server.registerTool(
    'move_elements',
    {
      title: 'Переставить элементы',
      description:
        'Переставляет элементы по ключам или id в мировые координаты x, y (левый верхний угол), ' +
        'по желанию — новый размер (рамки). Только по прямой просьбе человека: ручную раскладку ' +
        'доски без просьбы не трогать. Одним действием; неизвестный или закреплённый элемент — ' +
        'ошибка без правок.',
      inputSchema: z.object({
        project: ProjectArg,
        board: BoardArg,
        moves: z.array(ElementMoveSchema).min(1).max(500),
      }),
      annotations: { destructiveHint: false, idempotentHint: true },
    },
    ({ project, board, moves }) =>
      answer(() =>
        workspace.withProject(
          project,
          async (opened) => {
            const snapshot = await snapshotOf(opened, board);
            const moved = moveBoardElements(snapshot, moves, workspace.environment);
            if (!moved.ok) throw new ToolError(moved.error);
            return `Переставлено: ${String(moved.value)}`;
          },
          'write',
        ),
      ),
  );
}

/** Создание доски, элементов с текстом и перестановка (ADR 0019). */
export function registerEditTools(server: McpServer, workspace: Workspace): void {
  registerCreateBoard(server, workspace);
  registerAddElements(server, workspace);
  registerMoveElements(server, workspace);
}
