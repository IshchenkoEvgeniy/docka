import { parseMarkdown } from './parse';

/** Заголовок документа для оглавления и перехода к разделу. */
export interface OutlineHeading {
  /** 1–6. */
  readonly level: number;
  readonly title: string;
  /** Начало строки заголовка в тексте. */
  readonly from: number;
}

const ATX = /^ATXHeading([1-6])$/;
const SETEXT = /^SetextHeading([12])$/;

function headingTitle(source: string, setext: boolean): string {
  const line = setext ? (source.split('\n')[0] ?? '') : source;
  // Метка блока `^id` — служебная: в название раздела не входит.
  return line
    .replace(/^\s{0,3}#{1,6}(\s+|$)/, '')
    .replace(/\s+\^[A-Za-z0-9-]{1,64}\s*$/, '')
    .replace(/\s+#+\s*$/, '')
    .trim();
}

/** Заголовки документа по порядку; заголовки внутри блоков кода не считаются. */
export function documentOutline(text: string): OutlineHeading[] {
  const headings: OutlineHeading[] = [];
  parseMarkdown(text).iterate({
    enter: (node) => {
      const atx = ATX.exec(node.name);
      const setext = SETEXT.exec(node.name);
      const level = atx?.[1] ?? setext?.[1];
      if (level === undefined) return undefined;
      const title = headingTitle(text.slice(node.from, node.to), setext !== null);
      headings.push({ level: Number(level), title, from: node.from });
      return false;
    },
  });
  return headings;
}
