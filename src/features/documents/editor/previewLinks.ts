import type { SyntaxNodeRef } from '@lezer/common';
import { parseLinkBody } from '../../../core';
import type { LinkStatus } from './linkSupport';
import type { PreviewItem } from './previewTypes';

/** Ссылка `[[цель#раздел|подпись]]` в живом просмотре: что спрятать и как оформить. */
export function wikiLinkItems(
  source: (from: number, to: number) => string,
  node: SyntaxNodeRef,
  active: boolean,
  status: (target: string) => LinkStatus,
): PreviewItem[] {
  const embed = source(node.from, node.from + 1) === '!';
  const bodyFrom = node.from + (embed ? 3 : 2);
  const bodyTo = node.to - 2;
  const body = source(bodyFrom, bodyTo);
  const link = parseLinkBody(body);
  const bar = body.indexOf('|');
  // Подпись заменяет адрес; без подписи видно всё содержимое скобок.
  const visibleFrom = !active && link.label !== null && bar >= 0 ? bodyFrom + bar + 1 : bodyFrom;
  if (embed && !active)
    return [
      { kind: 'embed', from: node.from, to: node.to, target: link.target, heading: link.heading },
    ];
  const items: PreviewItem[] = [
    {
      kind: 'link',
      from: visibleFrom,
      to: bodyTo,
      target: link.target,
      status: status(link.target),
    },
  ];
  if (active) return items;
  items.push({ kind: 'hide', from: node.from, to: visibleFrom });
  items.push({ kind: 'hide', from: bodyTo, to: node.to });
  return items;
}
