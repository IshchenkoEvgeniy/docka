import {
  buildMindMapForest,
  escapeMarkdown,
  formatOutline,
  type BoardElement,
  type MindMapForest,
  type OutlineItem,
  type RichNode,
} from '../../../core';
import { compareInColumn, definitionFor, type MarkdownContext } from '../../../elements';
import { createAssetPaths, type AssetPaths, type MarkdownAsset } from './assetPaths';

/** Что нужно, чтобы описать доску документом Markdown. */
export interface BoardMarkdownSource {
  readonly title: string;
  /** Все элементы доски, включая свёрнутые ветки майнд-карт. */
  readonly elements: ReadonlyMap<string, BoardElement>;
  readonly richTextOf: (elementId: string) => readonly RichNode[] | null;
  /** Сущность списком полей; asset — путь к картинке поля в папке экспорта. */
  readonly entity: (entityId: string, asset: MarkdownContext['asset']) => string;
  /** Ссылка на доску или её название. */
  readonly board: (boardId: string) => string;
  /** Ссылка на документ или вставка его блока (ADR 0014). */
  readonly document: MarkdownContext['document'];
}

export interface BoardMarkdown {
  readonly markdown: string;
  /** Файлы проекта, на которые ссылается документ: их нужно положить рядом. */
  readonly assets: readonly MarkdownAsset[];
}

/** ТЗ, раздел 9: сверху вниз, затем слева направо. */
function readingOrder(left: BoardElement, right: BoardElement): number {
  return left.y - right.y || left.x - right.x || (left.id < right.id ? -1 : 1);
}

function joinBlocks(parts: readonly string[]): string {
  return parts.filter((part) => part.trim() !== '').join('\n\n');
}

interface Builder {
  readonly source: BoardMarkdownSource;
  readonly children: ReadonlyMap<string, BoardElement[]>;
  readonly forest: MindMapForest;
  readonly asset: MarkdownContext['asset'];
}

function plainLine(builder: Builder, id: string): string {
  const element = builder.source.elements.get(id);
  if (element === undefined) return '';
  const text = definitionFor(element.type).toPlainText(element, builder.source.richTextOf(id));
  return escapeMarkdown(text.replace(/\s*\n\s*/g, ' ').trim());
}

/** Ветки майнд-карты — вложенным списком под корнем (ADR 0011: так же карта копируется). */
function outlineOf(builder: Builder, id: string): OutlineItem[] {
  const node = builder.forest.nodes.get(id);
  return (node?.children ?? []).map((child) => ({
    text: plainLine(builder, child),
    children: outlineOf(builder, child),
  }));
}

function elementMarkdown(builder: Builder, element: BoardElement): string {
  const context: MarkdownContext = {
    asset: builder.asset,
    entity: (entityId) => builder.source.entity(entityId, builder.asset),
    board: builder.source.board,
    document: builder.source.document,
    children: () =>
      joinBlocks(
        (builder.children.get(element.id) ?? []).map((child) => elementMarkdown(builder, child)),
      ),
  };
  const own = definitionFor(element.type).toMarkdown(
    element,
    builder.source.richTextOf(element.id),
    context,
  );
  const branches = outlineOf(builder, element.id);
  return branches.length === 0 ? own : joinBlocks([own, formatOutline(branches).join('\n')]);
}

function childrenByParent(elements: readonly BoardElement[]): Map<string, BoardElement[]> {
  const result = new Map<string, BoardElement[]>();
  for (const element of elements) {
    if (element.parentId === null) continue;
    result.set(element.parentId, [...(result.get(element.parentId) ?? []), element]);
  }
  for (const list of result.values()) list.sort(compareInColumn);
  return result;
}

/**
 * Доска как документ: название — «#», элементы по порядку чтения, файлы — в assets/.
 * paths — общие имена файлов, когда в одну папку экспортируется несколько досок.
 */
export function boardMarkdown(
  source: BoardMarkdownSource,
  paths: AssetPaths = createAssetPaths(),
): BoardMarkdown {
  const live = [...source.elements.values()].filter((element) => element.deletedAt === null);
  const ids = new Set(live.map((element) => element.id));
  const top = live.filter((element) => element.parentId === null || !ids.has(element.parentId));
  const forest = buildMindMapForest(top);
  const builder: Builder = {
    source,
    children: childrenByParent(live),
    forest,
    asset: (asset, name) => (asset === '' ? '' : paths.pathOf(asset, name)),
  };
  const blocks = top
    .filter((element) => (forest.nodes.get(element.id)?.parentId ?? null) === null)
    .sort(readingOrder)
    .map((element) => elementMarkdown(builder, element));
  const title = `# ${escapeMarkdown(source.title)}`;
  return { markdown: `${joinBlocks([title, ...blocks])}\n`, assets: paths.list() };
}
