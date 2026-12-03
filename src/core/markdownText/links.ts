import { parseMarkdown } from './parse';

/** Ссылка `[[цель#раздел|подпись]]` или вставка `![[…]]` в тексте документа. */
export interface WikiLinkRef {
  readonly from: number;
  readonly to: number;
  readonly embed: boolean;
  /** Название документа, сущности или доски; пусто — раздел этого же документа. */
  readonly target: string;
  readonly heading: string | null;
  /** Метка блока `^id` без «^». */
  readonly block: string | null;
  readonly label: string | null;
}

export interface LinkBody {
  readonly target: string;
  readonly heading: string | null;
  readonly block: string | null;
  readonly label: string | null;
}

/** Содержимое между `[[` и `]]`. */
export function parseLinkBody(body: string): LinkBody {
  const bar = body.indexOf('|');
  const address = bar < 0 ? body : body.slice(0, bar);
  const label = bar < 0 ? null : body.slice(bar + 1).trim() || null;
  const hash = address.indexOf('#');
  const target = (hash < 0 ? address : address.slice(0, hash)).trim();
  const anchor = hash < 0 ? null : address.slice(hash + 1).trim();
  const block = anchor?.startsWith('^') === true ? anchor.slice(1) || null : null;
  const heading = anchor !== null && block === null && anchor !== '' ? anchor : null;
  return { target, heading, block, label };
}

/** Все ссылки и вставки документа по порядку; внутри кода ссылок нет. */
export function documentLinks(text: string): WikiLinkRef[] {
  const links: WikiLinkRef[] = [];
  parseMarkdown(text).iterate({
    enter: (node) => {
      if (node.name !== 'WikiLink') return undefined;
      const embed = text.charCodeAt(node.from) === 33;
      const body = text.slice(node.from + (embed ? 3 : 2), node.to - 2);
      links.push({ from: node.from, to: node.to, embed, ...parseLinkBody(body) });
      return false;
    },
  });
  return links;
}
