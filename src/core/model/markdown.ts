import { MENTION_NODE, TAG_MENTION_CHAR, type RichNode } from './richText';

type RichElement = Extract<RichNode, { type: 'element' }>;

/** Символы, которые Markdown иначе прочтёт как разметку. */
export function escapeMarkdown(text: string): string {
  return text
    .replace(/[\\`*_[\]<>|]/g, (char) => `\\${char}`)
    .replace(/^(\s*)([#+-]|\d+\.)(?=\s|$)/gm, (_all, space: string, mark: string) =>
      mark.endsWith('.') ? `${space}${mark.slice(0, -1)}\\.` : `${space}\\${mark}`,
    );
}

/** Адрес ссылки: пробелы и скобки ломают ссылку Markdown, остальное (кириллица) допустимо. */
export function markdownPath(path: string): string {
  return path.replace(/[ ()]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
}

function wrapMarks(text: string, marks: Readonly<Record<string, unknown>> | undefined): string {
  if (text.trim() === '' || marks === undefined) return text;
  if ('code' in marks) return `\`${text.replaceAll('`', '')}\``;
  let result = escapeMarkdown(text);
  if ('bold' in marks) result = `**${result}**`;
  if ('italic' in marks) result = `*${result}*`;
  if ('strike' in marks) result = `~~${result}~~`;
  const link = marks.link;
  const href: unknown =
    typeof link === 'object' && link !== null ? Reflect.get(link, 'href') : undefined;
  return typeof href === 'string' ? `[${result}](${markdownPath(href)})` : result;
}

function inline(nodes: readonly RichNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === 'text')
        return node.marks === undefined
          ? escapeMarkdown(node.text)
          : wrapMarks(node.text, node.marks);
      if (node.name === 'hardBreak') return '  \n';
      if (node.name === MENTION_NODE) {
        const label = typeof node.attrs?.label === 'string' ? node.attrs.label : '';
        const sign = node.attrs?.mentionSuggestionChar === TAG_MENTION_CHAR ? '#' : '@';
        return `${sign}${escapeMarkdown(label)}`;
      }
      return inline(node.children);
    })
    .join('');
}

function indent(text: string, by: string): string {
  return text
    .split('\n')
    .map((line, index) => (index === 0 || line === '' ? line : by + line))
    .join('\n');
}

function listItems(
  node: RichElement,
  marker: (index: number, item: RichElement) => string,
): string {
  return node.children
    .flatMap((child) => (child.type === 'element' ? [child] : []))
    .map((item, index) => {
      const mark = marker(index, item);
      const body = item.children
        .map(block)
        .filter((part) => part !== '')
        .join('\n');
      return mark + indent(body, ' '.repeat(mark.length));
    })
    .join('\n');
}

function block(node: RichNode): string {
  if (node.type === 'text') return escapeMarkdown(node.text);
  switch (node.name) {
    case 'paragraph':
      return inline(node.children);
    case 'heading': {
      const level = typeof node.attrs?.level === 'number' ? node.attrs.level : 1;
      return `${'#'.repeat(Math.min(6, Math.max(1, level)))} ${inline(node.children)}`;
    }
    case 'bulletList':
      return listItems(node, () => '- ');
    case 'orderedList': {
      const start = typeof node.attrs?.start === 'number' ? node.attrs.start : 1;
      return listItems(node, (index) => `${String(start + index)}. `);
    }
    case 'taskList':
      return listItems(node, (_index, item) =>
        item.attrs?.checked === true ? '- [x] ' : '- [ ] ',
      );
    case 'blockquote':
      return blocks(node.children)
        .split('\n')
        .map((line) => (line === '' ? '>' : `> ${line}`))
        .join('\n');
    case 'codeBlock':
      return `\`\`\`\n${node.children.map((child) => (child.type === 'text' ? child.text : '')).join('')}\n\`\`\``;
    case 'horizontalRule':
      return '---';
    default:
      return inline(node.children);
  }
}

function blocks(nodes: readonly RichNode[]): string {
  return nodes
    .map(block)
    .filter((part) => part.trim() !== '')
    .join('\n\n');
}

/** Форматированный текст → Markdown (CommonMark и задачи GitHub). */
export function richTextToMarkdown(nodes: readonly RichNode[]): string {
  return blocks(nodes).trim();
}

/** Таблица Markdown; переводы строк в ячейках заменяются пробелом. Пустая таблица — ''. */
export function markdownTable(
  header: readonly string[],
  rows: readonly (readonly string[])[],
): string {
  if ([header, ...rows].every((cells) => cells.every((text) => text.trim() === ''))) return '';
  const cell = (text: string): string => escapeMarkdown(text.replace(/\s*\n\s*/g, ' ')) || ' ';
  const line = (cells: readonly string[]): string =>
    `| ${header.map((_, index) => cell(cells[index] ?? '')).join(' | ')} |`;
  return [line(header), `| ${header.map(() => '---').join(' | ')} |`, ...rows.map(line)].join('\n');
}
