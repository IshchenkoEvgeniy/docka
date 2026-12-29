import { access, readFile } from 'node:fs/promises';
import { homedir, hostname } from 'node:os';
import { join } from 'node:path';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createRandomIdGenerator, systemClock } from '../core';
import { createNodeFileSystem } from '../platform/node';
import { resolveConfig } from './config';
import { createDoskaServer } from './server';
import { createWorkspace } from './workspace';

/** Точка входа сервера MCP (ADR 0019): stdout занят протоколом, журнал — только в stderr. */
async function readText(path: string): Promise<string | null> {
  try {
    return await readFile(path, 'utf8');
  } catch {
    return null;
  }
}

/** Жив ли процесс: сигнал 0 только проверяет; EPERM — процесс есть, но чужой. */
function isAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error: unknown) {
    return error instanceof Error && 'code' in error && error.code === 'EPERM';
  }
}

async function main(): Promise<void> {
  const config = await resolveConfig({
    argv: process.argv.slice(2),
    appData: process.env.APPDATA,
    documents: [homedir(), process.env.OneDrive]
      .filter((folder) => folder !== undefined)
      .flatMap((folder) => [join(folder, 'Documents'), join(folder, 'Документы')]),
    exists: (path) =>
      access(path).then(
        () => true,
        () => false,
      ),
    hostname: hostname(),
    join,
    readText,
  });
  const workspace = createWorkspace(config, {
    fsAt: createNodeFileSystem,
    join,
    clock: systemClock,
    ids: createRandomIdGenerator(),
    lock: { pid: process.pid, isAlive, now: () => systemClock.now() },
  });
  const server = createDoskaServer(workspace);
  const shutdown = (): void => {
    void workspace.close().finally(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.stdin.on('close', shutdown);
  await server.connect(new StdioServerTransport());
  console.error(
    `Доска MCP: папка проектов ${config.projectsFolder}, устройство ${config.deviceId}`,
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
