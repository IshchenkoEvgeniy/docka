import type * as Y from 'yjs';
import {
  BoardIdSchema,
  DocumentIdSchema,
  ProjectMetaSchema,
  err,
  ok,
  validate,
  type BoardId,
  type Clock,
  type DocumentId,
  type FileSystem,
  type IdGenerator,
  type ProjectMeta,
  type Result,
} from '../core';
import {
  openDocument,
  type DocumentStoreOptions,
  type RefreshReport,
  type StoredDocument,
} from './documentStore';
import { purgeDocuments } from './documentPurge';
import { dropCarriageReturns, releaseOrphans } from './documentRepair';
import { checkMigrationChain, migrateDocument, type DocumentKind } from './migrations';
import {
  APP_FORMAT,
  NEWER_VERSION,
  PROJECT_FILE,
  loadProjectMeta,
  type ProjectFormat,
} from './projectMeta';
import { PROJECT_DOC_ID, insertBoard } from './projectDocument';
import { purgeBoardDocument, purgeEntities, purgeProjectDocument } from './trashPurge';

/**
 * Проект на диске: project.json + документ проекта + документы досок, открываемые по требованию.
 * Файловая раскладка — docs/format.md.
 */

export interface ProjectContext extends Omit<DocumentStoreOptions, 'fs'> {
  readonly fs: FileSystem;
  readonly clock: Clock;
  readonly ids: IdGenerator;
  /** Версия формата и миграции; по умолчанию — приложения. Подменяются только в тестах. */
  readonly format?: ProjectFormat;
}

const formatOf = (context: ProjectContext): ProjectFormat => context.format ?? APP_FORMAT;

export interface OpenProject {
  readonly meta: ProjectMeta;
  /** Папка проекта (свои шаблоны templates/, ADR 0006). */
  readonly fs: FileSystem;
  readonly projectDoc: StoredDocument;
  /** Документ доски; открывается при первом обращении, дальше берётся из кэша. */
  readonly openBoard: (boardId: BoardId) => Promise<StoredDocument>;
  /** Сохраняет и выгружает документ доски (например, когда её давно не открывали). */
  readonly closeBoard: (boardId: BoardId) => Promise<void>;
  readonly openBoardIds: () => BoardId[];
  /** Yjs-документ с текстом документа Markdown (ADR 0014); кэшируется, как доска. */
  readonly openText: (documentId: DocumentId) => Promise<StoredDocument>;
  readonly closeText: (documentId: DocumentId) => Promise<void>;
  readonly openTextIds: () => DocumentId[];
  /** Записывает несохранённые правки всех открытых документов. */
  readonly flushAll: () => Promise<void>;
  /** Перечитывает правки других устройств во всех открытых документах. */
  readonly refreshAll: () => Promise<RefreshReport[]>;
  /** Сохраняет всё и закрывает проект. */
  readonly close: () => Promise<void>;
}

export const STIGNORE_FILE = '.stignore';
/** Временные файлы атомарной записи не должны синхронизироваться (ADR 0002). */
const STIGNORE_PATTERN = '*.doska-tmp';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

/**
 * .stignore не синхронизируется Syncthing, поэтому каждое устройство само следит,
 * чтобы в нём было исключение временных файлов. Свои строки пользователя сохраняются.
 */
async function ensureStignore(fs: FileSystem): Promise<void> {
  const existing = await fs.readFile(STIGNORE_FILE);
  const text = existing === null ? '' : decoder.decode(existing);
  if (text.split(/\r?\n/).some((line) => line.trim() === STIGNORE_PATTERN)) return;
  const prefix = text === '' || text.endsWith('\n') ? text : `${text}\n`;
  await fs.writeFileAtomic(STIGNORE_FILE, encoder.encode(`${prefix}${STIGNORE_PATTERN}\n`));
}

/** Создаёт новый проект в пустой папке: project.json, корневую доску, .stignore. */
export async function createProject(
  context: ProjectContext,
  name: string,
): Promise<Result<OpenProject>> {
  if ((await context.fs.readFile(PROJECT_FILE)) !== null)
    return err('В этой папке уже есть проект');
  const now = context.clock.now();
  const meta = validate(ProjectMetaSchema, {
    formatVersion: formatOf(context).version,
    id: context.ids.next(),
    name,
    rootBoardId: context.ids.next(),
    createdAt: now,
  });
  if (!meta.ok) return meta;

  const opened = await openWithMeta(context, meta.value, true);
  if (!opened.ok) return opened;
  const project = opened.value;
  insertBoard(project.projectDoc.doc, {
    id: meta.value.rootBoardId,
    title: meta.value.name,
    parentId: null,
    icon: null,
    color: 'default',
    background: 'dots',
    tags: {},
    status: null,
    foundation: false,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });
  await project.projectDoc.flush();
  // Последним: сбой раньше не оставит в списке проект без корневой доски.
  await context.fs.writeFileAtomic(
    PROJECT_FILE,
    encoder.encode(JSON.stringify(meta.value, null, 2)),
  );
  return ok(project);
}

export async function openProject(context: ProjectContext): Promise<Result<OpenProject>> {
  const format = formatOf(context);
  const chain = checkMigrationChain(format.migrations, format.version);
  if (!chain.ok) return chain;
  const loaded = await loadProjectMeta(context.fs, format);
  if (!loaded.ok) return loaded;
  // Единственный случай, когда project.json переписывается после создания (docs/format.md).
  if (loaded.value.upgraded)
    await context.fs.writeFileAtomic(
      PROJECT_FILE,
      encoder.encode(JSON.stringify(loaded.value.meta, null, 2)),
    );
  return openWithMeta(context, loaded.value.meta, false);
}

/** Файлы удалённых досок и документов в папке своего устройства (чужие удалит их владелец). */
async function removeOwnFiles(context: ProjectContext, docIds: readonly string[]): Promise<void> {
  for (const docId of docIds) {
    await context.fs.removeFile(`data/${context.deviceId}/${docId}.snapshot`);
    await context.fs.removeFile(`data/${context.deviceId}/${docId}.log`);
    await context.fs.removeFile(`data/${context.deviceId}/${docId}.log-damaged`);
  }
}

const isEmptyDocument = (doc: Y.Doc): boolean => doc.store.clients.size === 0;

/** Документ проекта с очисткой корзины от досок старше 30 дней. */
async function openProjectDocument(
  context: ProjectContext,
  created: boolean,
): Promise<Result<StoredDocument>> {
  const projectDoc = await openDocument(context, PROJECT_DOC_ID);
  // project.json приехал раньше data/: миграция пустого документа создала бы встроенные типы
  // заново, и при слиянии они могли бы вытеснить настроенные на другом устройстве.
  // Данные мигрируют, когда приедут (migrateWhenArrived).
  if (!created && isEmptyDocument(projectDoc.doc)) return ok(projectDoc);
  const format = formatOf(context);
  if (!migrateDocument(projectDoc.doc, 'project', format.migrations, format.version)) {
    projectDoc.close();
    return err(NEWER_VERSION);
  }
  const now = context.clock.now();
  const purgedFiles = [
    ...purgeProjectDocument(projectDoc.doc, now),
    ...purgeDocuments(projectDoc.doc, now),
  ];
  const purgedEntities = purgeEntities(projectDoc.doc, now);
  if (purgedEntities > 0 || purgedFiles.length > 0) await projectDoc.flush();
  await removeOwnFiles(context, purgedFiles);
  return ok(projectDoc);
}

/**
 * Проект открыли раньше, чем приехала папка data/: миграция и проверка версии — после первого
 * чтения, принёсшего корневую доску (своя правка в пустом проекте данными не считается).
 */
function migrateWhenArrived(
  context: ProjectContext,
  meta: ProjectMeta,
  doc: Y.Doc,
  created: boolean,
): () => void {
  let waiting = !created && isEmptyDocument(doc);
  const format = formatOf(context);
  return () => {
    if (!waiting || !doc.getMap('boards').has(meta.rootBoardId)) return;
    if (!migrateDocument(doc, 'project', format.migrations, format.version))
      throw new Error(NEWER_VERSION);
    waiting = false;
  };
}

interface CacheKind {
  readonly kind: DocumentKind;
  /** id становится именем файла: проверяем ещё раз, даже если он пришёл из типизированного кода. */
  readonly isValidId: (id: string) => boolean;
  /** «доски», «документа» — для сообщений об ошибках. */
  readonly noun: string;
  readonly newerError: string;
  readonly afterOpen?: (document: StoredDocument) => void;
}

/**
 * Открытые документы одного вида (доски, тексты документов): по требованию, с кэшем.
 * Документ общий для всех, кто его открыл (экран, копия, поиск), поэтому закрывается только
 * с последним close: иначе фоновое чтение остановило бы запись правок открытой доски.
 */
function createDocumentCache<Id extends string>(context: ProjectContext, kind: CacheKind) {
  const opened = new Map<Id, Promise<StoredDocument>>();
  const users = new Map<Id, number>();
  const usersOf = (id: Id): number => users.get(id) ?? 0;
  let closed = false;
  const forget = (id: Id): void => {
    opened.delete(id);
    users.delete(id);
  };
  return {
    opened,
    /** После закрытия проекта опоздавшее чтение не должно снова начать запись в журнал. */
    shut: (): void => {
      closed = true;
      opened.clear();
    },
    open: (id: Id): Promise<StoredDocument> => {
      if (!kind.isValidId(id))
        return Promise.reject(new Error(`Недопустимый id ${kind.noun}: ${id}`));
      if (closed) return Promise.reject(new Error('Проект уже закрыт'));
      users.set(id, usersOf(id) + 1);
      const cached = opened.get(id);
      if (cached !== undefined) return cached;
      const format = formatOf(context);
      const opening = openDocument(context, id).then((document) => {
        if (!migrateDocument(document.doc, kind.kind, format.migrations, format.version)) {
          document.close();
          throw new Error(kind.newerError);
        }
        kind.afterOpen?.(document);
        return document;
      });
      opened.set(id, opening);
      // Ошибка чтения не остаётся в кэше: следующая попытка читает файлы заново.
      opening.catch(() => {
        forget(id);
      });
      return opening;
    },
    close: async (id: Id): Promise<void> => {
      const opening = opened.get(id);
      if (opening === undefined) return;
      users.set(id, usersOf(id) - 1);
      if (usersOf(id) > 0) return;
      const document = await opening;
      await document.flush();
      // Пока шла запись, документ могли открыть снова (тогда он остаётся) или уже закрыть.
      if (usersOf(id) > 0 || opened.get(id) !== opening) return;
      forget(id);
      document.close();
    },
  };
}

function createCaches(context: ProjectContext) {
  return {
    boards: createDocumentCache<BoardId>(context, {
      kind: 'board',
      isValidId: (id) => BoardIdSchema.safeParse(id).success,
      noun: 'доски',
      newerError: 'Доска сохранена более новой версией приложения — обновите приложение',
      afterOpen: (board) => {
        purgeBoardDocument(board.doc, context.clock.now());
        releaseOrphans(board.doc);
      },
    }),
    texts: createDocumentCache<DocumentId>(context, {
      kind: 'text',
      isValidId: (id) => DocumentIdSchema.safeParse(id).success,
      noun: 'документа',
      newerError: 'Документ сохранён более новой версией приложения — обновите приложение',
      afterOpen: (text) => {
        dropCarriageReturns(text.doc);
      },
    }),
  };
}

/** Документы, которые удалось прочитать: об ошибке остальных узнаёт тот, кто их открывал. */
async function readable(opening: Iterable<Promise<StoredDocument>>): Promise<StoredDocument[]> {
  const settled = await Promise.allSettled(opening);
  return settled.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []));
}

async function openWithMeta(
  context: ProjectContext,
  meta: ProjectMeta,
  created: boolean,
): Promise<Result<OpenProject>> {
  await ensureStignore(context.fs);
  const opened = await openProjectDocument(context, created);
  if (!opened.ok) return opened;
  const projectDoc = opened.value;
  const migrateArrived = migrateWhenArrived(context, meta, projectDoc.doc, created);
  const { boards, texts } = createCaches(context);
  const allDocuments = async (): Promise<StoredDocument[]> => [
    projectDoc,
    ...(await readable(boards.opened.values())),
    ...(await readable(texts.opened.values())),
  ];

  return ok({
    meta,
    fs: context.fs,
    projectDoc,
    openBoard: boards.open,
    closeBoard: boards.close,
    openBoardIds: () => [...boards.opened.keys()],
    openText: texts.open,
    closeText: texts.close,
    openTextIds: () => [...texts.opened.keys()],
    flushAll: async () => {
      await Promise.all((await allDocuments()).map((document) => document.flush()));
    },
    refreshAll: async () => {
      const documents = await allDocuments();
      const reports = await Promise.all(documents.map((document) => document.refresh()));
      migrateArrived();
      return reports;
    },
    close: async () => {
      const documents = await allDocuments();
      boards.shut();
      texts.shut();
      const saved = await Promise.allSettled(documents.map((document) => document.flush()));
      documents.forEach((document) => {
        document.close();
      });
      const failure = saved.find((result) => result.status === 'rejected');
      if (failure !== undefined) throw failure.reason;
    },
  });
}
