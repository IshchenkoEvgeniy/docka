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

  await context.fs.writeFileAtomic(
    PROJECT_FILE,
    encoder.encode(JSON.stringify(meta.value, null, 2)),
  );
  const opened = await openWithMeta(context, meta.value);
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
  return openWithMeta(context, loaded.value.meta);
}

/** Файлы удалённых досок и документов в папке своего устройства (чужие удалит их владелец). */
async function removeOwnFiles(context: ProjectContext, docIds: readonly string[]): Promise<void> {
  for (const docId of docIds) {
    await context.fs.removeFile(`data/${context.deviceId}/${docId}.snapshot`);
    await context.fs.removeFile(`data/${context.deviceId}/${docId}.log`);
  }
}

/** Документ проекта с очисткой корзины от досок старше 30 дней. */
async function openProjectDocument(context: ProjectContext): Promise<Result<StoredDocument>> {
  const projectDoc = await openDocument(context, PROJECT_DOC_ID);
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

interface CacheKind {
  readonly kind: DocumentKind;
  /** id становится именем файла: проверяем ещё раз, даже если он пришёл из типизированного кода. */
  readonly isValidId: (id: string) => boolean;
  /** «доски», «документа» — для сообщений об ошибках. */
  readonly noun: string;
  readonly newerError: string;
  readonly afterOpen?: (document: StoredDocument) => void;
}

/** Открытые документы одного вида (доски, тексты документов): по требованию, с кэшем. */
function createDocumentCache<Id extends string>(context: ProjectContext, kind: CacheKind) {
  const opened = new Map<Id, Promise<StoredDocument>>();
  return {
    opened,
    open: (id: Id): Promise<StoredDocument> => {
      if (!kind.isValidId(id))
        return Promise.reject(new Error(`Недопустимый id ${kind.noun}: ${id}`));
      const cached = opened.get(id);
      if (cached !== undefined) return cached;
      const format = formatOf(context);
      const opening = openDocument(context, id).then((document) => {
        if (!migrateDocument(document.doc, kind.kind, format.migrations, format.version)) {
          document.close();
          opened.delete(id);
          throw new Error(kind.newerError);
        }
        kind.afterOpen?.(document);
        return document;
      });
      opened.set(id, opening);
      return opening;
    },
    close: async (id: Id): Promise<void> => {
      const opening = opened.get(id);
      if (opening === undefined) return;
      opened.delete(id);
      const document = await opening;
      await document.flush();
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
      },
    }),
    texts: createDocumentCache<DocumentId>(context, {
      kind: 'text',
      isValidId: (id) => DocumentIdSchema.safeParse(id).success,
      noun: 'документа',
      newerError: 'Документ сохранён более новой версией приложения — обновите приложение',
    }),
  };
}

async function openWithMeta(
  context: ProjectContext,
  meta: ProjectMeta,
): Promise<Result<OpenProject>> {
  await ensureStignore(context.fs);
  const opened = await openProjectDocument(context);
  if (!opened.ok) return opened;
  const projectDoc = opened.value;
  const { boards, texts } = createCaches(context);
  const allDocuments = async (): Promise<StoredDocument[]> => [
    projectDoc,
    ...(await Promise.all(boards.opened.values())),
    ...(await Promise.all(texts.opened.values())),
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
    refreshAll: async () =>
      Promise.all((await allDocuments()).map((document) => document.refresh())),
    close: async () => {
      const documents = await allDocuments();
      await Promise.all(documents.map((document) => document.flush()));
      documents.forEach((document) => {
        document.close();
      });
      boards.opened.clear();
      texts.opened.clear();
    },
  });
}
