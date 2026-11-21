import { COLOR_NAMES, type ColorName } from '../../core';
import { sortProjects, type ProjectEntry } from '../../data';

/** Карточка-набросок на обложке проекта: место и размер в процентах обложки. */
export interface CoverCard {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
  readonly tone: 'light' | 'ink';
}

export interface ProjectCover {
  readonly color: ColorName;
  readonly initials: string;
  readonly cards: readonly CoverCard[];
}

/** Без «нет цвета»: обложка должна быть цветной. */
const COVER_COLORS = COLOR_NAMES.filter((color) => color !== 'default');
const CARD_COUNT = 4;

/** FNV-1a: одинаковый на всех устройствах, обложка проекта не «прыгает». */
function hash(text: string): number {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 0x01000193) >>> 0;
  }
  return value;
}

/** Генератор чисел из зерна: раскладка карточек обложки повторяется для того же проекта. */
function sequence(seed: number): () => number {
  let state = seed || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return ((state >>> 0) % 1000) / 1000;
  };
}

/** Буквы строки как их видит человек (составные символы не разрываются). */
function graphemes(text: string): string[] {
  const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
  return Array.from(segmenter.segment(text), (part) => part.segment);
}

/** Две буквы: первые буквы двух первых слов или две первые буквы единственного слова. */
export function projectInitials(name: string): string {
  const words = name.split(/[\s\-_.]+/u).filter((word) => /[\p{L}\p{N}]/u.test(word));
  const [first = [], second] = words.map(graphemes);
  const letters = second === undefined ? first.slice(0, 2) : [first[0], second[0]];
  return letters.join('').toUpperCase();
}

/** Обложка проекта из его id: цвет, буквы и набросок «доски» из нескольких карточек. */
export function projectCover(id: string, name: string): ProjectCover {
  const seed = hash(id);
  const random = sequence(seed);
  const color = COVER_COLORS[seed % COVER_COLORS.length] ?? 'blue';
  const cards: CoverCard[] = [];
  for (let index = 0; index < CARD_COUNT; index += 1) {
    const column = index % 2;
    const row = Math.floor(index / 2);
    cards.push({
      left: Math.round(50 + column * 24 + random() * 4),
      top: Math.round(12 + row * 42 + random() * 8),
      width: Math.round(14 + random() * 6),
      height: Math.round(22 + random() * 12),
      tone: index === Math.floor(random() * CARD_COUNT) ? 'ink' : 'light',
    });
  }
  return { color, initials: projectInitials(name), cards };
}

/** Порядок плиток: недавно изменённые сверху или по названию. */
export type ProjectOrder = 'recent' | 'name';

const nameOf = (entry: ProjectEntry): string =>
  entry.status === 'ok' ? entry.meta.name : entry.folder;

/** Отбор по строке поиска (без учёта регистра) и сортировка плиток главного экрана. */
export function arrangeProjects(
  entries: readonly ProjectEntry[],
  query: string,
  order: ProjectOrder,
  collator: Intl.Collator,
): ProjectEntry[] {
  const needle = query.trim().toLocaleLowerCase();
  const found = entries.filter((entry) => nameOf(entry).toLocaleLowerCase().includes(needle));
  if (order === 'name') return found.sort((a, b) => collator.compare(nameOf(a), nameOf(b)));
  return sortProjects(found);
}

const DAY = 24 * 60 * 60 * 1000;

/** Сколько календарных дней прошло (по местному времени): 0 — сегодня, 1 — вчера. */
export function daysAgo(time: number, now: number): number {
  const start = (value: number): number => {
    const date = new Date(value);
    return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  };
  return Math.max(0, Math.round((start(now) - start(time)) / DAY));
}
