import type { Clock, CommandEnvironment, FileSystem, IdGenerator, ProjectMeta } from '../core';
import {
  listProjects,
  openProject,
  readProjectEntry,
  readProjectName,
  recordDeviceName,
  type OpenProject,
} from '../data';
import type { McpConfig } from './config';
import { acquireLock, releaseLock, type LockDeps } from './deviceLock';
import { ToolError } from './toolError';

export interface WorkspaceDeps {
  /** Файловая система с корнем в папке (Node — `createNodeFileSystem`). */
  readonly fsAt: (path: string) => FileSystem;
  readonly join: (...parts: string[]) => string;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  readonly lock: LockDeps;
}

export interface ProjectRef {
  readonly name: string;
  /** Имя подпапки в папке проектов или полный путь проекта вне её. */
  readonly folder: string;
  readonly path: string;
  readonly meta: ProjectMeta;
}

export interface Workspace {
  readonly config: McpConfig;
  /** Часы и id для команд, которыми сервер меняет документы. */
  readonly environment: CommandEnvironment;
  readonly listProjects: () => Promise<ProjectRef[]>;
  /**
   * Открывает проект (с кэшем), перечитывает правки других устройств, выполняет действие
   * и записывает свои правки на диск.
   */
  readonly withProject: <T>(
    query: string,
    action: (project: OpenProject) => Promise<T>,
    /** write — правка: нужен замок устройства (иначе понятная ошибка). */
    mode?: 'read' | 'write',
  ) => Promise<T>;
  readonly close: () => Promise<void>;
}

const strip = (folder: string) => folder.replace(/\.doska$/i, '');
const same = (a: string, b: string) =>
  a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();

async function collectProjects(config: McpConfig, deps: WorkspaceDeps): Promise<ProjectRef[]> {
  const inFolder = (await listProjects(deps.fsAt(config.projectsFolder))).map((entry) => ({
    entry,
    path: deps.join(config.projectsFolder, entry.folder),
  }));
  const outside = await Promise.all(
    config.projectPaths.map(async (path) => ({
      entry: await readProjectEntry(deps.fsAt(path), path),
      path,
    })),
  );
  return [...inFolder, ...outside].flatMap(({ entry, path }) =>
    entry?.status === 'ok'
      ? [{ name: entry.meta.name, folder: entry.folder, path, meta: entry.meta }]
      : [],
  );
}

/** Проект по названию, имени папки (с «.doska» или без) или пути; неоднозначность — ошибка. */
export function pickProject(projects: readonly ProjectRef[], query: string): ProjectRef {
  const found = projects.filter(
    (project) =>
      same(project.name, query) ||
      same(project.folder, query) ||
      same(strip(project.folder), query) ||
      same(project.path, query),
  );
  const [first] = found;
  if (found.length === 1 && first !== undefined) return first;
  const known = projects.map((project) => `«${project.name}» (${project.folder})`).join(', ');
  if (found.length === 0)
    throw new ToolError(
      `Проект «${query}» не найден. Есть: ${known === '' ? 'нет проектов' : known}`,
    );
  throw new ToolError(`Несколько проектов «${query}»: укажите папку. Есть: ${known}`);
}

const lockedError = (ref: ProjectRef, config: McpConfig) =>
  new ToolError(
    `Проект «${ref.name}» уже правит другой сервер Доски с устройством ${config.deviceId}. ` +
      'Закройте его или запустите этот сервер с другим --device.',
  );

/** Проект, который правит другой сервер, только читается. */
function readOnly(fs: FileSystem): FileSystem {
  const skip = (): Promise<void> => Promise.resolve();
  return {
    ...fs,
    writeFileAtomic: skip,
    appendFile: skip,
    removeFile: skip,
    removeDirectory: skip,
  };
}

/** Замок — до открытия: оно само пишет (миграция, корзина), а журнал устройства один на двоих. */
async function openLocked(ref: ProjectRef, fs: FileSystem, config: McpConfig, deps: WorkspaceDeps) {
  const own = await acquireLock(fs, config.deviceId, deps.lock);
  const result = await openProject({
    fs: own ? fs : readOnly(fs),
    clock: deps.clock,
    ids: deps.ids,
    deviceId: config.deviceId,
  });
  if (!result.ok) {
    if (own) await releaseLock(fs, config.deviceId, deps.lock.pid);
    throw new ToolError(`Проект «${ref.name}» не открылся: ${result.error}`);
  }
  if (own) await recordDeviceName(fs, config.deviceId, config.deviceName);
  return { project: result.value, own };
}

/** Не записалось — ИИ повторит вызов, поэтому несохранённое не должно остаться в памяти. */
async function saveOrForget(project: OpenProject, forget: () => void): Promise<void> {
  try {
    await project.flushAll();
  } catch (error: unknown) {
    forget();
    await project.close().catch(() => undefined);
    throw error;
  }
}

export function createWorkspace(config: McpConfig, deps: WorkspaceDeps): Workspace {
  const opened = new Map<string, Promise<OpenProject>>();
  /** Проекты, где замок устройства у этого процесса. */
  const locked = new Map<string, OpenProject>();

  const open = (ref: ProjectRef): Promise<OpenProject> => {
    const cached = opened.get(ref.path);
    if (cached !== undefined) return cached;
    const fs = deps.fsAt(ref.path);
    const opening = openLocked(ref, fs, config, deps)
      .then(({ project, own }) => {
        if (own) locked.set(ref.path, project);
        return project;
      })
      .catch((error: unknown) => {
        opened.delete(ref.path);
        throw error;
      });
    opened.set(ref.path, opening);
    return opening;
  };

  return {
    config,
    environment: { clock: deps.clock, ids: deps.ids },
    listProjects: () => collectProjects(config, deps),
    withProject: async (query, action, mode = 'read') => {
      const ref = pickProject(await collectProjects(config, deps), query);
      const project = await open(ref);
      if (mode === 'write' && !locked.has(ref.path)) throw lockedError(ref, config);
      await project.refreshAll();
      try {
        return await action(project);
      } finally {
        await saveOrForget(project, () => opened.delete(ref.path));
      }
    },
    close: async () => {
      const projects = await Promise.allSettled(opened.values());
      opened.clear();
      for (const project of locked.values())
        await releaseLock(project.fs, config.deviceId, deps.lock.pid);
      locked.clear();
      for (const project of projects)
        if (project.status === 'fulfilled') await project.value.close();
    },
  };
}

/** Название проекта с учётом переименования внутри документа. */
export const projectTitle = (project: OpenProject): string =>
  readProjectName(project.projectDoc.doc, project.meta.name);
