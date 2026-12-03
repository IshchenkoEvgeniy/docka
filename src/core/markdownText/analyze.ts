import type { SyntaxNodeRef } from '@lezer/common';
import { parseLinkBody, type WikiLinkRef } from './links';
import { parseMarkdown } from './parse';

/** Ссылка с её строкой — для панели «Ссылаются сюда». */
export interface LinkInContext extends WikiLinkRef {
  readonly line: string;
}

/** Всё, что о документе нужно индексу: ссылки, теги, открытые задачи (ADR 0014). */
export interface DocumentFacts {
  readonly links: readonly LinkInContext[];
  /** Имена тегов из текста без «#», без повторов (по первому написанию). */
  readonly tags: readonly string[];
  readonly openTasks: number;
}

const LINE_LIMIT = 160;

function lineAround(text: string, from: number): string {
  const start = text.lastIndexOf('\n', from - 1) + 1;
  const end = text.indexOf('\n', from);
  const line = text.slice(start, end < 0 ? text.length : end).trim();
  return line.length > LINE_LIMIT ? `${line.slice(0, LINE_LIMIT)}…` : line;
}

function wikiLink(text: string, node: SyntaxNodeRef): LinkInContext {
  const embed = text.charCodeAt(node.from) === 33;
  const body = text.slice(node.from + (embed ? 3 : 2), node.to - 2);
  return {
    from: node.from,
    to: node.to,
    embed,
    ...parseLinkBody(body),
    line: lineAround(text, node.from),
  };
}

/** Один разбор документа — ссылки, теги и открытые задачи. */
export function analyzeDocument(text: string): DocumentFacts {
  const links: LinkInContext[] = [];
  const tags = new Map<string, string>();
  let openTasks = 0;
  parseMarkdown(text).iterate({
    enter: (node) => {
      if (node.name === 'WikiLink') {
        links.push(wikiLink(text, node));
        return false;
      }
      if (node.name === 'Hashtag') {
        const name = text.slice(node.from + 1, node.to);
        const key = name.toLocaleLowerCase();
        if (!tags.has(key)) tags.set(key, name);
        return false;
      }
      if (node.name === 'TaskMarker' && text.slice(node.from, node.to) === '[ ]') openTasks += 1;
      return undefined;
    },
  });
  return { links, tags: [...tags.values()], openTasks };
}
