import { blockAt, findBlock, type BlockRange } from './blocks';
import { bodyStart, type TextChange } from './frontmatter';
import { documentOutline } from './outline';
import { parseMarkdown } from './parse';

export type DocumentBlockEdit = 'up' | 'down' | 'duplicate';

interface BlockEdit extends TextChange {
  readonly cursor: number;
}

function withMarker(text: string, block: BlockRange): BlockRange {
  const after = /^\n\^([A-Za-z0-9-]{1,64})[ \t]*(?=\n|$)/.exec(text.slice(block.to));
  if (after?.[1] === undefined || findBlock(text, after[1])?.from !== block.from) return block;
  return { from: block.from, to: block.to + after[0].length };
}

function duplicateText(source: string): string {
  const tree = parseMarkdown(source);
  const markers =
    /^([ \t]*)\^[A-Za-z0-9-]{1,64}[ \t]*(?:\n|$)|[ \t]+\^[A-Za-z0-9-]{1,64}[ \t]*(?=\n|$)/gm;
  return source.replace(markers, (match: string, _indent: string | undefined, at: number) => {
    for (let node = tree.resolveInner(at, 1); node.parent !== null; node = node.parent) {
      if (node.name === 'FencedCode' || node.name === 'CodeBlock') return match;
    }
    return '';
  });
}

function neighbor(text: string, target: BlockRange, direction: 'up' | 'down'): BlockRange | null {
  const headings = documentOutline(text);
  const heading = headings.find((item) => item.from === target.from);
  if (heading !== undefined) {
    const candidates = direction === 'up' ? [...headings].reverse() : headings;
    const next = candidates.find(
      (item) =>
        item.level <= heading.level &&
        (direction === 'up' ? item.from < target.from : item.from >= target.to),
    );
    return next?.level === heading.level ? blockAt(text, next.from) : null;
  }
  if (direction === 'up') {
    const prefix = text.slice(0, target.from).trimEnd();
    return prefix.length > bodyStart(text) ? blockAt(text, prefix.length - 1) : null;
  }
  const offset = text.slice(target.to).search(/\S/);
  return offset < 0 ? null : blockAt(text, target.to + offset);
}

/** Перемещение сохраняет ^id, а копия получает собственные ссылки при размещении на доске. */
export function documentBlockEdit(
  text: string,
  at: number,
  action: DocumentBlockEdit,
): BlockEdit | null {
  if (at < bodyStart(text)) return null;
  const block = blockAt(text, at);
  if (block === null) return null;
  const target = withMarker(text, block);
  if (action === 'duplicate') {
    return {
      from: target.to,
      to: target.to,
      insert: '\n\n' + duplicateText(text.slice(block.from, block.to)),
      cursor: target.to + 2,
    };
  }
  const otherBlock = neighbor(text, target, action);
  if (otherBlock === null) return null;
  const other = withMarker(text, otherBlock);
  const first = action === 'up' ? other : target;
  const last = action === 'up' ? target : other;
  if (first.to > last.from) return null;
  const between = text.slice(first.to, last.from);
  const gap = /\n[ \t]*\n/.test(between) ? between : '\n\n';
  return {
    from: first.from,
    to: last.to,
    insert: text.slice(last.from, last.to) + gap + text.slice(first.from, first.to),
    cursor: action === 'up' ? first.from : first.from + (last.to - last.from) + gap.length,
  };
}
