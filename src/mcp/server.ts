import { McpServer, type CallToolResult } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { boardTreeText } from './boards';
import { ToolError } from './toolError';
import { projectTitle, type Workspace } from './workspace';

export const SERVER_NAME = 'doska';
export const SERVER_VERSION = '0.1.0';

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

function registerReadTools(server: McpServer, workspace: Workspace): void {
  server.registerTool(
    'list_projects',
    {
      title: 'Проекты',
      description:
        'Проекты Доски на этом компьютере: строка на проект — название и папка. Начинайте с него.',
      annotations: { readOnlyHint: true },
    },
    () =>
      answer(async () => {
        const projects = await workspace.listProjects();
        if (projects.length === 0) return `Проектов нет в папке ${workspace.config.projectsFolder}`;
        return projects.map((project) => `${project.name} · ${project.folder}`).join('\n');
      }),
  );
  server.registerTool(
    'list_boards',
    {
      title: 'Доски проекта',
      description:
        'Дерево досок проекта: отступ — вложенность, строка — id · название · число элементов.',
      inputSchema: z.object({ project: ProjectArg }),
      annotations: { readOnlyHint: true },
    },
    ({ project }) =>
      answer(() =>
        workspace.withProject(project, async (opened) => {
          const tree = await boardTreeText(opened);
          return `Проект «${projectTitle(opened)}»\n${tree}`;
        }),
      ),
  );
}

/** Сервер MCP Доски (ADR 0019): инструменты регистрируются здесь, транспорт подключает main. */
export function createDoskaServer(workspace: Workspace): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });
  registerReadTools(server, workspace);
  return server;
}
