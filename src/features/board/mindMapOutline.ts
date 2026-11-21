import type { CameraControls } from '../../canvas';
import { countWords, mindMapOutlineRows, type MindMapOutlineRow } from '../../core';
import { definitionFor } from '../../elements';
import { elementText } from './highlight';
import { revealMindMapNode } from './mindMapActions';
import type { BoardModel } from './model';
import { focusElement } from './view';

/** Строка панели «Структура»: номер, заголовок карточки и её слова. */
export interface OutlineEntry extends MindMapOutlineRow {
  readonly title: string;
  readonly words: number;
}

export interface MindMapOutline {
  readonly rootId: string;
  readonly entries: readonly OutlineEntry[];
  readonly words: number;
}

/** Заголовок узла — первая непустая строка текста; у карточки без текста — название типа. */
function titleOf(text: string, fallback: string): string {
  const line = text
    .split('\n')
    .map((part) => part.trim())
    .find((part) => part !== '');
  return line ?? fallback;
}

/** Карта узла списком: от корня, со свёрнутыми ветками, с подсчётом слов. */
export function mindMapOutline(model: BoardModel, nodeId: string): MindMapOutline | null {
  const maps = model.mindMaps.getSnapshot();
  const rootId = maps.forest.nodes.get(nodeId)?.rootId;
  if (rootId === undefined) return null;
  let words = 0;
  const entries = mindMapOutlineRows(maps.forest, rootId).flatMap((row): OutlineEntry[] => {
    const element = maps.elements.get(row.id);
    if (element === undefined) return [];
    const text = elementText(model, element);
    const count = countWords(text);
    words += count;
    return [{ ...row, title: titleOf(text, definitionFor(element.type).label()), words: count }];
  });
  return { rootId, entries, words };
}

/** Переход из структуры: свёрнутый путь разворачивается, карточка встаёт в центр и выделяется. */
export function goToMindMapNode(model: BoardModel, controls: CameraControls, id: string): void {
  revealMindMapNode(model, id);
  focusElement(model, controls, id);
}

/** Открыть или закрыть фокус на ветке узла. */
export function toggleMindMapFocus(model: BoardModel, nodeId: string): void {
  const current = model.settings.getState().mindMapFocus;
  model.settings.setState({ mindMapFocus: current === nodeId ? null : nodeId });
}
