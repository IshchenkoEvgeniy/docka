import { describe, expect, it } from 'vitest';
import { documentLinks, parseLinkBody } from './links';
import { linkTextFor, resolveLink, type LinkCandidate } from './resolve';

describe('ссылки [[ ]]', () => {
  it('цель, раздел, блок и подпись', () => {
    expect(parseLinkBody('Гаррет')).toEqual({
      target: 'Гаррет',
      heading: null,
      block: null,
      label: null,
    });
    expect(parseLinkBody('Сюжет#Акт 1|начало')).toEqual({
      target: 'Сюжет',
      heading: 'Акт 1',
      block: null,
      label: 'начало',
    });
    expect(parseLinkBody('Сюжет#^b1')).toEqual({
      target: 'Сюжет',
      heading: null,
      block: 'b1',
      label: null,
    });
    expect(parseLinkBody('#Раздел')).toMatchObject({ target: '', heading: 'Раздел' });
  });

  it('ссылки и вставки по порядку с позициями; в коде и без закрытия — нет', () => {
    const text = 'См. [[Гаррет]] и ![[Карта#Трюм]].\n`[[код]]`\n```\n[[блок]]\n```\n[[не закрыта';
    const links = documentLinks(text);
    expect(links.map((link) => [link.target, link.embed, link.heading])).toEqual([
      ['Гаррет', false, null],
      ['Карта', true, 'Трюм'],
    ]);
    expect(text.slice(links[0]?.from, links[0]?.to)).toBe('[[Гаррет]]');
    expect(text.slice(links[1]?.from, links[1]?.to)).toBe('![[Карта#Трюм]]');
  });

  it('обычная ссылка Markdown не считается ссылкой Obsidian', () => {
    expect(documentLinks('[текст](https://example.com) и [один] [[]]')).toEqual([]);
  });
});

const candidate = (
  kind: LinkCandidate['kind'],
  id: string,
  name: string,
  qualifier: string,
  aliases: string[] = [],
): LinkCandidate => ({ kind, id, name, qualifier, aliases });

const CANDIDATES = [
  candidate('board', 'board-1', 'Гаррет', 'Доска'),
  candidate('entity', 'npc-1', 'Гаррет', 'НПС'),
  candidate('document', 'doc-1', 'Сюжет', 'Документ', ['Черновик']),
  candidate('entity', 'place-1', 'Таверна', 'Локация'),
];

describe('на что ведёт ссылка', () => {
  it('по названию без учёта регистра и по псевдониму', () => {
    expect(resolveLink('таверна', CANDIDATES)).toMatchObject({
      status: 'found',
      candidate: { id: 'place-1' },
    });
    expect(resolveLink(' черновик ', CANDIDATES)).toMatchObject({
      status: 'found',
      candidate: { id: 'doc-1' },
    });
    expect(resolveLink('Нет такого', CANDIDATES)).toEqual({ status: 'missing' });
  });

  it('одноимённые: первая по порядку «документ → сущность → доска», ссылка неоднозначна', () => {
    const resolution = resolveLink('Гаррет', CANDIDATES);
    expect(resolution).toMatchObject({ status: 'ambiguous', candidate: { id: 'npc-1' } });
    expect(resolution.status !== 'missing' && resolution.matches.length).toBe(2);
  });

  it('явная форма с типом выбирает нужную цель', () => {
    expect(resolveLink('Гаррет (Доска)', CANDIDATES)).toMatchObject({
      status: 'found',
      candidate: { id: 'board-1' },
    });
    const [board, , , tavern] = CANDIDATES;
    if (board === undefined || tavern === undefined) throw new Error('нет целей');
    expect(linkTextFor(board, CANDIDATES)).toBe('Гаррет (Доска)');
    expect(linkTextFor(tavern, CANDIDATES)).toBe('Таверна');
  });
});
