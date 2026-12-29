/** Текст с табуляциями, каким обмениваются Excel и Google Таблицы. */

/** Ячейка в кавычках: внутри перевод строки, табуляция или удвоенная кавычка. */
const QUOTED = /"((?:[^"]|"")*)"(?=[\t\n]|$)/y;
const PLAIN = /[^\t\n]*/y;

function readAt(pattern: RegExp, text: string, position: number): RegExpExecArray | null {
  pattern.lastIndex = position;
  return pattern.exec(text);
}

/** Строки — переводы строк, ячейки — табуляции. Просто слово в кавычках остаётся с кавычками. */
export function splitTsv(source: string): string[][] {
  const text = source.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
  const rows: string[][] = [[]];
  for (let position = 0; position <= text.length; position += 1) {
    const quoted = readAt(QUOTED, text, position);
    const inner = quoted?.[1];
    const special = quoted !== null && inner !== undefined && /[\t\n]|""/.test(inner);
    const raw = special ? quoted[0] : (readAt(PLAIN, text, position)?.[0] ?? '');
    rows.at(-1)?.push(special ? inner.replaceAll('""', '"') : raw);
    position += raw.length;
    if (text[position] === '\n') rows.push([]);
  }
  return rows;
}

function quote(cell: string): string {
  const needed = /[\t\n]/.test(cell) || (cell.startsWith('"') && cell.includes('""'));
  return needed ? `"${cell.replaceAll('"', '""')}"` : cell;
}

export function joinTsv(rows: readonly (readonly string[])[]): string {
  return rows.map((cells) => cells.map(quote).join('\t')).join('\n');
}
