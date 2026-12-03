/**
 * На что ведёт ссылка `[[Название]]` (ADR 0014): документ, сущность или доска с таким названием
 * или псевдонимом, без учёта регистра. Если подходят несколько — первый по порядку
 * «документ → сущность → доска», и ссылка помечается как неоднозначная. Явная форма
 * `[[Название (Тип)]]` выбирает среди одноимённых по подписи типа.
 */

export type LinkTargetKind = 'document' | 'entity' | 'board';

export interface LinkCandidate {
  readonly kind: LinkTargetKind;
  readonly id: string;
  readonly name: string;
  /** Прежние названия документа: по ним ссылка тоже находит цель. */
  readonly aliases: readonly string[];
  /** Подпись типа для явной формы: «Документ», «НПС», «Доска». */
  readonly qualifier: string;
}

export type LinkResolution =
  | { readonly status: 'missing' }
  | {
      readonly status: 'found' | 'ambiguous';
      readonly candidate: LinkCandidate;
      /** Все подходящие по названию (для подсказки при неоднозначности). */
      readonly matches: readonly LinkCandidate[];
    };

const ORDER: Readonly<Record<LinkTargetKind, number>> = { document: 0, entity: 1, board: 2 };

export function normalizeName(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLocaleLowerCase();
}

const byOrder = (a: LinkCandidate, b: LinkCandidate) => ORDER[a.kind] - ORDER[b.kind];

function named(name: string, candidates: readonly LinkCandidate[]): LinkCandidate[] {
  const wanted = normalizeName(name);
  if (wanted === '') return [];
  return candidates
    .filter(
      (candidate) =>
        normalizeName(candidate.name) === wanted ||
        candidate.aliases.some((alias) => normalizeName(alias) === wanted),
    )
    .sort(byOrder);
}

const QUALIFIED = /^(.*\S)\s*\(([^()]+)\)$/;

export function resolveLink(target: string, candidates: readonly LinkCandidate[]): LinkResolution {
  const matches = named(target, candidates);
  const qualified = QUALIFIED.exec(target.trim());
  if (qualified !== null) {
    const qualifier = normalizeName(qualified[2] ?? '');
    const exact = named(qualified[1] ?? '', candidates).filter(
      (candidate) => normalizeName(candidate.qualifier) === qualifier,
    );
    const chosen = exact[0];
    if (chosen !== undefined && matches.length === 0)
      return {
        status: exact.length > 1 ? 'ambiguous' : 'found',
        candidate: chosen,
        matches: exact,
      };
  }
  const first = matches[0];
  if (first === undefined) return { status: 'missing' };
  return { status: matches.length > 1 ? 'ambiguous' : 'found', candidate: first, matches };
}

/** Текст ссылки на цель: название, а если оно не единственное — явная форма с типом. */
export function linkTextFor(
  candidate: LinkCandidate,
  candidates: readonly LinkCandidate[],
): string {
  return named(candidate.name, candidates).length > 1
    ? `${candidate.name} (${candidate.qualifier})`
    : candidate.name;
}
