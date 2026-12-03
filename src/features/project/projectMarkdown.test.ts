import { describe, expect, it } from 'vitest';
import {
  BoardIdSchema,
  DocumentFolderIdSchema,
  DocumentIdSchema,
  createManualClock,
  createMemoryFileSystem,
  createSequentialIdGenerator,
  plainToRichText,
  type ProjectCommand,
} from '../../core';
import {
  LOCAL_ORIGIN,
  createProject,
  documentTextOf,
  executeBoardCommand,
  executeProjectCommand,
} from '../../data';
import { buildProjectMarkdown } from './projectMarkdown';

const decoder = new TextDecoder();
const ASSET = `${'a'.repeat(64)}.png`;

async function sampleProject() {
  const ctx = {
    fs: createMemoryFileSystem(),
    deviceId: 'pc',
    clock: createManualClock(1),
    ids: createSequentialIdGenerator('pc'),
  };
  const created = await createProject(ctx, 'Игра');
  if (!created.ok) throw new Error(created.error);
  const project = created.value;
  const run = (command: ProjectCommand) => {
    const result = executeProjectCommand(project.projectDoc.doc, command, ctx);
    return result.ok ? (result.value.createdId ?? '') : '';
  };
  const rootId = project.meta.rootBoardId;
  const childId = BoardIdSchema.parse(run({ kind: 'createBoard', parentId: rootId, title: 'НПС' }));
  const trashed = BoardIdSchema.parse(run({ kind: 'createBoard', parentId: rootId, title: 'Old' }));
  run({ kind: 'deleteBoard', boardId: trashed });
  const folderId = DocumentFolderIdSchema.parse(
    run({ kind: 'createDocumentFolder', parentId: null, name: 'Мир' }),
  );
  const documentId = DocumentIdSchema.parse(
    run({ kind: 'createDocument', folderId, title: 'Сюжет' }),
  );
  const text = await project.openText(documentId);
  text.doc.transact(() => {
    documentTextOf(text.doc).insert(0, `# Сюжет\n\n![карта](assets/${ASSET})\n\nГлава ^b1`);
  }, LOCAL_ORIGIN);
  await project.closeText(documentId);
  const root = await project.openBoard(rootId);
  const place = (y: number) => ({ x: 0, y, width: 200, height: 60 });
  executeBoardCommand(
    root.doc,
    rootId,
    {
      kind: 'createElements',
      elements: [
        { type: 'note', placement: place(0), data: {}, richText: plainToRichText('Завязка') },
        { type: 'board', placement: place(100), data: { boardId: childId } },
        { type: 'document', placement: place(200), data: { documentId, blockId: null } },
        { type: 'document', placement: place(300), data: { documentId, blockId: 'b1' } },
        {
          type: 'image',
          placement: place(400),
          data: { asset: ASSET, naturalWidth: 1, naturalHeight: 1, name: 'карта' },
        },
      ],
    },
    ctx,
  );
  return { project, childId };
}

describe('весь проект папкой Markdown', () => {
  it('файл на доску, документы по папкам, ссылки между файлами, общая assets/', async () => {
    const { project, childId } = await sampleProject();
    const { folder, missing } = await buildProjectMarkdown(project, null);
    const files = new Map(folder.files.map((file) => [file.path, decoder.decode(file.bytes)]));
    expect(folder.name).toBe('Игра');
    expect([...files.keys()].sort()).toEqual(['Мир/Сюжет.md', 'НПС.md', 'Игра.md'].sort());
    const root = files.get('Игра.md') ?? '';
    expect(root).toContain('Завязка');
    expect(root).toContain('[Доска «НПС»](НПС.md)');
    expect(root).toContain('[Сюжет](Мир/Сюжет.md)');
    expect(root).toContain('![[Сюжет#^b1]]');
    expect(root).toMatch(/!\[[^\]]*\]\(assets\/[^)]+\.png\)/);
    const imagePath = /\((assets\/[^)]+\.png)\)/.exec(root)?.[1];
    expect(files.get('Мир/Сюжет.md')).toContain(`![карта](../${imagePath ?? ''})`);
    expect(missing).toBe(1);
    expect(project.openBoardIds()).not.toContain(childId);
  });
});
