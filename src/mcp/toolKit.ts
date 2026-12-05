import type { CallToolResult } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { readBoardSnapshot, type BoardSnapshot } from '../features/assistant';
import type { OpenProject } from '../data';
import { pickBoard } from './boards';
import { ToolError } from './toolError';

const text = (value: string, isError = false): CallToolResult => ({
  content: [{ type: 'text', text: value }],
  ...(isError ? { isError } : {}),
});

/**
 * Ответ инструмента всегда короткий текст. Ошибки ToolError уходят ИИ как есть; прочие —
 * с пометкой, что это сбой сервера (сообщение и в stderr для журнала клиента).
 */
export async function answer(run: () => Promise<string>): Promise<CallToolResult> {
  try {
    return text(await run());
  } catch (error: unknown) {
    if (error instanceof ToolError) return text(error.message, true);
    console.error(error);
    return text(
      `Сбой сервера Доски: ${error instanceof Error ? error.message : String(error)}`,
      true,
    );
  }
}

export const ProjectArg = z.string().min(1).describe('Название проекта или имя его папки');
export const BoardArg = z.string().min(1).describe('Название доски или её id');

/** Снимок доски по названию или id. */
export async function snapshotOf(project: OpenProject, board: string): Promise<BoardSnapshot> {
  const picked = pickBoard(project, board);
  return readBoardSnapshot(project, picked.id);
}
