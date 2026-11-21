import type { ElementId, MindMapDirection } from '../model';
import type { NewElement } from './newElement';

/**
 * Команды майнд-карты (ADR 0011). Раскладку после каждой выполняет слой data в той же
 * транзакции: одна команда — один шаг отмены.
 */
export type MindMapCommand =
  /** Обычная карточка на доске становится корнем новой карты. */
  | {
      readonly kind: 'makeMindMapRoot';
      readonly elementId: ElementId;
      readonly direction?: MindMapDirection;
    }
  /** Новая карточка — ветка узла (child) или соседняя (sibling; у корня — тоже ветка). */
  | {
      readonly kind: 'addMindMapNode';
      readonly anchorId: ElementId;
      readonly relation: 'child' | 'sibling';
      readonly element: NewElement;
    }
  /** Существующие карточки (или узлы с ветками) — последними ветками узла parentId. */
  | {
      readonly kind: 'attachToMindMap';
      readonly elementIds: readonly ElementId[];
      readonly parentId: ElementId;
    }
  /** Узел с ветками становится отдельной картой. */
  | { readonly kind: 'detachMindMapBranch'; readonly elementId: ElementId }
  /** Узел становится обычной карточкой, его ветки переходят к его родителю. */
  | { readonly kind: 'removeFromMindMap'; readonly elementId: ElementId }
  /** Вся карта становится обычными карточками на своих местах. */
  | { readonly kind: 'dissolveMindMap'; readonly rootId: ElementId }
  /**
   * В корзину: с ветками (branch) или только узел — ветки переходят к родителю (node);
   * у корня в режиме node остальные карточки карты становятся обычными.
   */
  | {
      readonly kind: 'deleteMindMapNode';
      readonly elementId: ElementId;
      readonly mode: 'branch' | 'node';
    }
  | {
      readonly kind: 'setMindMapCollapsed';
      readonly elementId: ElementId;
      readonly collapsed: boolean;
    }
  | {
      readonly kind: 'setMindMapDirection';
      readonly rootId: ElementId;
      readonly direction: MindMapDirection;
    }
  /** Ручной сдвиг узла с веткой; null — вернуть на место раскладки. */
  | {
      readonly kind: 'setMindMapOffset';
      readonly elementId: ElementId;
      readonly offset: { readonly dx: number; readonly dy: number } | null;
    }
  /** Узел меняется местами с соседом по ряду: -1 — раньше, 1 — позже. */
  | { readonly kind: 'moveMindMapSibling'; readonly elementId: ElementId; readonly step: -1 | 1 }
  /** Свернуть вложенные ветки узла или развернуть ветку целиком. */
  | {
      readonly kind: 'setMindMapBranchCollapsed';
      readonly elementId: ElementId;
      readonly collapsed: boolean;
    }
  /** Развернуть свёрнутых предков, чтобы узел стал виден. */
  | { readonly kind: 'revealMindMapNode'; readonly elementId: ElementId }
  /** Рамка-арка вокруг соседних веток одного родителя (ADR 0013). */
  | {
      readonly kind: 'setMindMapArc';
      readonly elementIds: readonly ElementId[];
      readonly title: string;
    }
  | { readonly kind: 'renameMindMapArc'; readonly elementId: ElementId; readonly title: string }
  | { readonly kind: 'removeMindMapArc'; readonly elementId: ElementId };

export type MindMapCommandKind = MindMapCommand['kind'];

const MIND_MAP_KINDS: ReadonlySet<string> = new Set<MindMapCommandKind>([
  'makeMindMapRoot',
  'addMindMapNode',
  'attachToMindMap',
  'detachMindMapBranch',
  'removeFromMindMap',
  'dissolveMindMap',
  'deleteMindMapNode',
  'setMindMapCollapsed',
  'setMindMapDirection',
  'setMindMapOffset',
  'moveMindMapSibling',
  'setMindMapBranchCollapsed',
  'revealMindMapNode',
  'setMindMapArc',
  'renameMindMapArc',
  'removeMindMapArc',
]);

/** Команда карты среди команд доски. */
export function isMindMapCommand(command: { readonly kind: string }): command is MindMapCommand {
  return MIND_MAP_KINDS.has(command.kind);
}
