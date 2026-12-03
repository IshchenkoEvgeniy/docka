import type { SyntaxNodeRef } from '@lezer/common';
import { normalizeName } from './resolve';
import { parseProperties, type DocumentProperty } from './frontmatter';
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

const TAG_KEYS = new Set(['теги', 'tags', 'tag', 'тег']);
const LINK_VALUE = /^\[\[(.+)\]\]$/;

/** Значения свойства строками: элементы списка или одно значение. */
function propertyStrings(property: DocumentProperty): string[] {
  const { value } = property;
  if (value.kind === 'list') return [...value.value];
  return value.kind === 'text' || value.kind === 'link' ? [value.value] : [];
}

/** Ссылки и теги из свойств: `герой: "[[Гаррет]]"`, `теги: [сюжет]`. */
function fromProperties(text: string): { links: LinkInContext[]; tags: string[] } {
  const links: LinkInContext[] = [];
  const tags: string[] = [];
  for (const property of parseProperties(text)) {
    const line = text.slice(property.from, property.to).replace(/\s+/g, ' ').trim();
    if (TAG_KEYS.has(normalizeName(property.key)))
      tags.push(
        ...propertyStrings(property)
          .flatMap((item) => item.split(/[\s,]+/))
          .map((item) => item.replace(/^#/, ''))
          .filter((item) => item !== ''),
      );
    const targets =
      property.value.kind === 'link'
        ? [property.value.value]
        : propertyStrings(property).flatMap((item) => LINK_VALUE.exec(item)?.[1] ?? []);
    for (const target of targets)
      links.push({
        from: property.from,
        to: property.to,
        embed: false,
        ...parseLinkBody(target),
        line,
      });
  }
  return { links, tags };
}

/** Один разбор документа — ссылки, теги и открытые задачи (вместе со свойствами). */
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
  const properties = fromProperties(text);
  for (const name of properties.tags) {
    const key = name.toLocaleLowerCase();
    if (!tags.has(key)) tags.set(key, name);
  }
  return { links: [...properties.links, ...links], tags: [...tags.values()], openTasks };
}
