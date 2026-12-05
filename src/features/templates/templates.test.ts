import { describe, expect, it } from 'vitest';
import {
  buildMindMapForest,
  createManualClock,
  createMemoryFileSystem,
  createSequentialIdGenerator,
  fieldsOf,
  type ElementId,
} from '../../core';
import {
  createProject,
  executeBoardCommand,
  executeProjectCommand,
  listTemplates,
  readBoards,
  readConnections,
  readElements,
  readEntityTypes,
  saveTemplate,
} from '../../data';
import { definitionFor } from '../../elements';
import { applyTemplate } from './apply';
import { builtinTemplates } from './builtin';
import { captureTemplate } from './capture';

async function newProject() {
  const fs = createMemoryFileSystem();
  const environment = { clock: createManualClock(1), ids: createSequentialIdGenerator('t') };
  const created = await createProject({ fs, deviceId: 'pc', ...environment }, 'Моя игра');
  if (!created.ok) throw new Error(created.error);
  return { fs, environment, project: created.value };
}

const game = () => {
  const template = builtinTemplates().projects.find((item) => item.name === 'Игра');
  if (template === undefined) throw new Error('нет шаблона');
  return template;
};

describe('шаблоны', () => {
  it('проект «Игра» создаётся из шаблона (приёмка этапа 6)', async () => {
    const { environment, project } = await newProject();
    const root = project.meta.rootBoardId;
    const applied = await applyTemplate(project, environment, game(), { boardId: root });
    expect(applied).toEqual({ ok: true, value: root });
    const boards = readBoards(project.projectDoc.doc).items;
    const children = boards.filter((board) => board.parentId === root).map((board) => board.title);
    expect(children.sort()).toEqual(
      ['ГДД', 'Задачи', 'Квесты', 'Локации', 'НПС', 'Предметы'].sort(),
    );
    const cards = readElements((await project.openBoard(root)).doc).items.filter(
      (item) => item.type === 'board',
    );
    expect(new Set(cards.map((card) => card.data.boardId)).size).toBe(6);
    const quest = readEntityTypes(project.projectDoc.doc).items.find(
      (type) => type.name === 'Квест',
    );
    expect(quest === undefined ? [] : fieldsOf(quest).map((field) => field.name)).toEqual([
      'Описание',
      'Статус',
      'Награда',
      'Выдаёт',
      'Где',
    ]);
    const quests = boards.find((board) => board.title === 'Квесты');
    const story = await project.openBoard(quests?.id ?? root);
    expect(readConnections(story.doc).items).toHaveLength(6);
  });

  it('доска → шаблон → файл → новая доска: элементы, стрелки, теги, вложенные доски', async () => {
    const { fs, environment, project } = await newProject();
    const root = project.meta.rootBoardId;
    await applyTemplate(project, environment, game(), { boardId: root });
    executeProjectCommand(
      project.projectDoc.doc,
      { kind: 'createTag', name: 'мир/таверны', color: 'red' },
      environment,
    );
    const template = await captureTemplate(project, root, {
      id: 'my-template-1',
      name: 'Копия игры',
      description: '',
    });
    if (template === null) throw new Error('нет шаблона');
    expect((await saveTemplate(fs, template)).ok).toBe(true);
    expect((await saveTemplate(fs, template)).ok).toBe(false);
    const listed = await listTemplates(fs, project.projectDoc.doc);
    expect(listed.templates.map((item) => item.name)).toEqual(['Копия игры']);
    const copy = await applyTemplate(project, environment, listed.templates[0] ?? template, {
      parentId: root,
    });
    if (!copy.ok) throw new Error(copy.error);
    const nested = readBoards(project.projectDoc.doc).items.filter(
      (board) => board.parentId === copy.value,
    );
    expect(nested).toHaveLength(6);
    executeProjectCommand(
      project.projectDoc.doc,
      { kind: 'removeTemplate', templateId: 'my-template-1' },
      environment,
    );
    expect((await listTemplates(fs, project.projectDoc.doc)).templates).toEqual([]);
    const types = readEntityTypes(project.projectDoc.doc).items.filter(
      (type) => type.name === 'Квест',
    );
    expect(types).toHaveLength(1);
  });

  it('майнд-карта переживает «сохранить как шаблон» и применение', async () => {
    const { environment, project } = await newProject();
    const root = project.meta.rootBoardId;
    const board = await project.openBoard(root);
    const run = (command: Parameters<typeof executeBoardCommand>[2]) => {
      const result = executeBoardCommand(board.doc, root, command, environment);
      if (!result.ok) throw new Error(result.error);
      return (result.value.createdId ?? '') as ElementId; // id новой карточки
    };
    const note = { type: 'note', placement: { x: 0, y: 0, width: 200, height: 40 }, data: {} };
    const center = run({ kind: 'createElement', ...note });
    run({ kind: 'makeMindMapRoot', elementId: center, direction: 'down' });
    const a = run({ kind: 'addMindMapNode', anchorId: center, relation: 'child', element: note });
    run({ kind: 'addMindMapNode', anchorId: a, relation: 'child', element: note });
    run({ kind: 'setMindMapCollapsed', elementId: a, collapsed: true });
    const template = await captureTemplate(project, root, {
      id: 'map-template-1',
      name: 'Карта',
      description: '',
    });
    if (template === null) throw new Error('нет шаблона');
    const copy = await applyTemplate(project, environment, template, { parentId: root });
    if (!copy.ok) throw new Error(copy.error);
    const forest = buildMindMapForest(
      readElements((await project.openBoard(copy.value)).doc).items,
    );
    expect(forest.roots).toHaveLength(1);
    const copiedRoot = forest.nodes.get(forest.roots[0] ?? '');
    expect(copiedRoot?.link.direction).toBe('down');
    const branch = forest.nodes.get(copiedRoot?.children[0] ?? '');
    expect(branch?.link.collapsed).toBe(true);
    expect(branch?.children).toHaveLength(1);
  });

  it('«Карта развития»: секции со статусами, задачами и схемой, стрелки дерева (6Г.5)', async () => {
    const { environment, project } = await newProject();
    const template = builtinTemplates().boards.find((item) => item.id === 'builtin-dev-map');
    if (template === undefined) throw new Error('нет шаблона');
    const root = project.meta.rootBoardId;
    const applied = await applyTemplate(project, environment, template, { parentId: root });
    if (!applied.ok) throw new Error(applied.error);
    const board = await project.openBoard(applied.value);
    const elements = readElements(board.doc).items;
    const sections = elements.filter((item) => item.type === 'section');
    expect(sections).toHaveLength(14); // 6 в легенде и 8 в дереве
    // Данные каждой секции проходят её схему: битая секция дала бы пустой Markdown.
    const context = {} as never; // секции контекст экспорта не нужен
    for (const item of sections)
      expect(definitionFor('section').toMarkdown(item, null, context)).not.toBe('');
    const core = sections.find((item) => item.data.title === 'Ядро геймплея');
    expect(core === undefined ? -1 : definitionFor('section').openTasks(core)).toBe(2);
    expect(readConnections(board.doc).items).toHaveLength(9);
    const titles = readBoards(project.projectDoc.doc).items.map((item) => item.title);
    expect(titles).toContain('Карта развития');
  });
});
