import { Compartment, Facet, type Extension } from '@codemirror/state';
import { resolveLink, type LinkCandidate, type LinkResolution } from '../../../core';

/** Что нажали: ссылка в тексте и на что она ведёт (ADR 0014). */
export interface FollowRequest {
  readonly target: string;
  readonly heading: string | null;
  readonly block: string | null;
  readonly resolution: LinkResolution;
  /** Начало и конец ссылки в тексте — чтобы переписать её («Связать с…»). */
  readonly from: number;
  readonly to: number;
  /** Точка нажатия в координатах окна — для меню. */
  readonly at: { readonly x: number; readonly y: number };
}

export interface LinkSupport {
  /** Документы, сущности и доски проекта, на которые может вести ссылка. */
  readonly candidates: readonly LinkCandidate[];
  /** Имена тегов проекта — подсказки после «#». */
  readonly tags: readonly string[];
  readonly follow: (request: FollowRequest) => void;
}

const NO_LINKS: LinkSupport = { candidates: [], tags: [], follow: () => undefined };

export const linkSupport = Facet.define<LinkSupport, LinkSupport>({
  combine: (values) => values[0] ?? NO_LINKS,
});

/** Отсек для замены целей ссылок без пересоздания редактора (библиотека меняется часто). */
export const linkCompartment = new Compartment();

export function linkSupportExtension(support: LinkSupport | undefined): Extension {
  return linkCompartment.of(support === undefined ? [] : linkSupport.of(support));
}

export type LinkStatus = 'found' | 'missing' | 'ambiguous';

/** Состояние ссылки для оформления: найдена, не найдена, неоднозначна. */
export function linkStatus(target: string, candidates: readonly LinkCandidate[]): LinkStatus {
  // Ссылка на раздел этого же документа ([[#Раздел]]) всегда найдена.
  if (target.trim() === '') return 'found';
  return resolveLink(target, candidates).status;
}
