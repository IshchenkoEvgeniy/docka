import { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { boardTreeText } from './boards';
import { registerBoardTools } from './boardTools';
import { registerEditTools } from './editTools';
import { registerPrompts } from './prompts';
import { registerSyncTools } from './syncTools';
import { ProjectArg, answer } from './toolKit';
import { projectTitle, type Workspace } from './workspace';

export const SERVER_NAME = 'doska';
export const SERVER_VERSION = '0.1.0';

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
  registerBoardTools(server, workspace);
  registerSyncTools(server, workspace);
  registerEditTools(server, workspace);
  registerPrompts(server);
  return server;
}
