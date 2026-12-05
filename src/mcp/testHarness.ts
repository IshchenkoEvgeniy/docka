import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client, InMemoryTransport } from '@modelcontextprotocol/client';
import { createSequentialIdGenerator, type Clock } from '../core';
import { createProject, type OpenProject } from '../data';
import { createNodeFileSystem } from '../platform/node';
import type { McpConfig } from './config';
import { createDoskaServer } from './server';
import { createWorkspace, type Workspace } from './workspace';

/**
 * Сервер MCP на временной папке проектов и клиент SDK в памяти — для тестов сервера целиком.
 * Часы фиксированы, id детерминированы.
 */
export interface Harness {
  readonly folder: string;
  readonly workspace: Workspace;
  readonly client: Client;
  /** Текст ответа инструмента; isError — в поле error. */
  readonly call: (
    name: string,
    args?: Record<string, unknown>,
  ) => Promise<{ text: string; error: boolean }>;
  /** Проект, открытый «приложением» — другим устройством той же папки. */
  readonly createAppProject: (name: string) => Promise<OpenProject>;
  readonly dispose: () => Promise<void>;
}

export const fixedClock: Clock = { now: () => 1_765_000_000_000 };
/** pid «другого живого сервера» для теста замка. */
export const OTHER_LIVE_PID = 4242;

async function callTool(client: Client, name: string, args: Record<string, unknown>) {
  const result = await client.callTool({ name, arguments: args });
  const text = result.content.map((block) => (block.type === 'text' ? block.text : '')).join('\n');
  return { text, error: result.isError === true };
}

export async function startHarness(overrides: Partial<McpConfig> = {}): Promise<Harness> {
  const folder = await mkdtemp(join(tmpdir(), 'doska-mcp-'));
  const config: McpConfig = {
    projectsFolder: folder,
    projectPaths: [],
    deviceId: 'mcp-test-host',
    deviceName: 'ИИ (тест)',
    ...overrides,
  };
  const workspace = createWorkspace(config, {
    fsAt: createNodeFileSystem,
    join,
    clock: fixedClock,
    ids: createSequentialIdGenerator('srv'),
    lock: { pid: 1, isAlive: (pid) => pid === OTHER_LIVE_PID, now: () => fixedClock.now() },
  });
  const server = createDoskaServer(workspace);
  const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
  await server.connect(serverSide);
  const client = new Client({ name: 'test', version: '1.0.0' });
  await client.connect(clientSide);
  const appIds = createSequentialIdGenerator('app');
  const opened: OpenProject[] = [];
  return {
    folder,
    workspace,
    client,
    call: (name, args = {}) => callTool(client, name, args),
    createAppProject: async (name) => {
      const fs = createNodeFileSystem(join(folder, `${name}.doska`));
      const created = await createProject(
        { fs, clock: fixedClock, ids: appIds, deviceId: 'app-pc' },
        name,
      );
      if (!created.ok) throw new Error(created.error);
      opened.push(created.value);
      return created.value;
    },
    dispose: async () => {
      await client.close();
      await workspace.close();
      for (const project of opened) await project.close();
      await rm(folder, { recursive: true, force: true });
    },
  };
}
