import { Compartment, Facet, type Extension } from '@codemirror/state';
import type { AssetStore } from '../../../data';

/** Что вставка `![[Документ#Раздел]]` показывает внутри документа. */
export interface EmbedContent {
  readonly title: string;
  readonly text: string;
}

/**
 * Файлы и вставки в тексте документа (ТЗ, раздел 6А): картинки из assets/, открытие файлов,
 * сохранение вставленных файлов и содержимое вставок других документов.
 */
export interface MediaSupport {
  readonly assets: AssetStore | null;
  /** Файл из assets/ — системной программой. */
  readonly openAsset: (name: string) => void;
  /** Сохраняет файл в assets/ и возвращает его имя; null — не сохранён (сообщение уже показано). */
  readonly storeFile: (file: File) => Promise<string | null>;
  /** Системный выбор файлов (кнопка над клавиатурой, меню «/»). */
  readonly pickFiles: () => Promise<readonly File[]>;
  readonly embed: (target: string, heading: string | null) => Promise<EmbedContent | null>;
  /** Нажатие на заголовок вставки — переход к источнику. */
  readonly openEmbed: (target: string, heading: string | null) => void;
}

const NO_MEDIA: MediaSupport = {
  assets: null,
  openAsset: () => undefined,
  storeFile: () => Promise.resolve(null),
  pickFiles: () => Promise.resolve([]),
  embed: () => Promise.resolve(null),
  openEmbed: () => undefined,
};

export const mediaSupport = Facet.define<MediaSupport, MediaSupport>({
  combine: (values) => values[0] ?? NO_MEDIA,
});

export const mediaCompartment = new Compartment();

export function mediaSupportExtension(support: MediaSupport | undefined): Extension {
  return mediaCompartment.of(support === undefined ? [] : mediaSupport.of(support));
}

/** Адрес файла проекта в тексте: `assets/<sha256>.<ext>`. */
const ASSET_URL = /^assets\/([0-9a-f]{64}\.[a-z0-9]{1,5})$/;

export function assetFromUrl(url: string): string | null {
  return ASSET_URL.exec(url.trim())?.[1] ?? null;
}
