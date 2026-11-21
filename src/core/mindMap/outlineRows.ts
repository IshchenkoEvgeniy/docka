import type { MindMapForest } from './forest';

/** Строка структуры карты: узел, его уровень и номер вида «2.1.3». */
export interface MindMapOutlineRow {
  readonly id: string;
  /** 0 — корень. */
  readonly depth: number;
  /** Пустая строка у корня; у веток — номера по порядку на каждом уровне. */
  readonly number: string;
  /** Узел лежит внутри свёрнутой ветки и на доске не виден. */
  readonly hidden: boolean;
  readonly collapsed: boolean;
}

/**
 * Карта списком в порядке чтения (обход в глубину), включая свёрнутые ветки:
 * для сюжета важен весь текст, а не только раскрытая часть.
 */
export function mindMapOutlineRows(forest: MindMapForest, rootId: string): MindMapOutlineRow[] {
  const rows: MindMapOutlineRow[] = [];
  const visit = (id: string, depth: number, number: string, hidden: boolean): void => {
    const node = forest.nodes.get(id);
    if (node === undefined) return;
    rows.push({ id, depth, number, hidden, collapsed: node.link.collapsed });
    node.children.forEach((child, index) => {
      const own = String(index + 1);
      visit(
        child,
        depth + 1,
        number === '' ? own : `${number}.${own}`,
        hidden || node.link.collapsed,
      );
    });
  };
  visit(rootId, 0, '', false);
  return rows;
}

const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

/** Число слов в тексте: буквы и цифры, слова через дефис и апостроф — одно слово. */
export function countWords(text: string): number {
  return text.match(WORD)?.length ?? 0;
}
