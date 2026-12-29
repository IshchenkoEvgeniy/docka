import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import {
  SyncInputSchema,
  applySync,
  countPlan,
  planSync,
  updateSection,
  writeSyncMarker,
} from '../features/assistant';
import { SectionEditSchema } from '../elements';
import { syncReportText } from './syncReport';
import { ToolError } from './toolError';
import { BoardArg, ProjectArg, answer, snapshotOf } from './toolKit';
import type { Workspace } from './workspace';

const SYNC_DESCRIPTION =
  'Синхронизирует карту по ключам: секции, которых нет, создаются целиком (над секцией near ' +
  'или столбцом справа); у существующих добавляются только новые задачи (совпадение по key, ' +
  'иначе по тексту) и ставятся отметки done:true. Ничего не снимается, не переименовывается, ' +
  'не двигается и не удаляется — ручные правки на доске целы. Связи и рамки — только ' +
  'недостающие. Повторно отправляйте только изменившееся: новые секции целиком, у ' +
  'существующих — лишь новые и только что отмеченные задачи. dryRun — план без записи. marker ' +
  '(например, коммит репозитория) сохраняется и виден в board_outline.';

function registerSync(server: McpServer, workspace: Workspace): void {
  server.registerTool(
    'sync_sections',
    {
      title: 'Синхронизировать карту',
      description: SYNC_DESCRIPTION,
      inputSchema: SyncInputSchema.extend({
        project: ProjectArg,
        board: BoardArg,
        marker: z.string().min(1).max(200).optional(),
        dryRun: z.boolean().optional(),
      }),
      annotations: { idempotentHint: true, destructiveHint: false },
    },
    ({ project, board, marker, dryRun = false, ...input }) =>
      answer(() =>
        workspace.withProject(
          project,
          async (opened) => {
            const snapshot = await snapshotOf(opened, board);
            const plan = planSync(snapshot, input, () => workspace.environment.ids.next());
            if (dryRun) return syncReportText(plan, countPlan(plan), { dryRun });
            const applied = applySync(snapshot, plan, workspace.environment);
            if (!applied.ok) throw new ToolError(applied.error);
            // Отметка — только о записанном: иначе сбой диска выглядел бы как готовая синхронизация.
            await opened.flushAll();
            if (marker !== undefined)
              await writeSyncMarker(opened.fs, workspace.config.deviceId, snapshot.board.id, {
                marker,
                at: workspace.environment.clock.now(),
              });
            return syncReportText(plan, applied.value, { dryRun, marker });
          },
          dryRun ? 'read' : 'write',
        ),
      ),
  );
}

function registerUpdateSection(server: McpServer, workspace: Workspace): void {
  server.registerTool(
    'update_section',
    {
      title: 'Изменить секцию',
      description:
        'Явная правка одной секции по ключу или id: tick/untick/removeTasks — задачи по ключу или ' +
        'точному тексту; addTasks; title, status, foundation, view; notes дописывается в конец ' +
        'заметок. Так ИИ, работающий над кодом, отмечает сделанное. Неизвестная задача — ошибка, ' +
        'секция не меняется.',
      inputSchema: SectionEditSchema.extend({
        project: ProjectArg,
        board: BoardArg,
        section: z.string().min(1).describe('Ключ или id секции'),
        notes: z.string().max(20_000).optional(),
      }),
      annotations: { destructiveHint: false },
    },
    ({ project, board, section, notes, ...edit }) =>
      answer(() =>
        workspace.withProject(
          project,
          async (opened) => {
            const snapshot = await snapshotOf(opened, board);
            const result = updateSection(snapshot, section, edit, notes, workspace.environment);
            if (!result.ok) throw new ToolError(result.error);
            return `Секция ${section}: ${result.value.join(', ')}`;
          },
          'write',
        ),
      ),
  );
}

/** Запись на доску: синхронизация карты и явная правка секции (ADR 0019). */
export function registerSyncTools(server: McpServer, workspace: Workspace): void {
  registerSync(server, workspace);
  registerUpdateSection(server, workspace);
}
