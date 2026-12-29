import { OPTION_NAME_LIMIT, optionsOf, type Column } from './model';

type NewId = () => string;

/** Название варианта: запятая разделяет варианты в поле, поэтому внутри названия её нет. */
const cleanName = (name: string): string =>
  name
    .replace(/[\s,]+/g, ' ')
    .trim()
    .slice(0, OPTION_NAME_LIMIT)
    .trim();

const nextOrder = (column: Column): number =>
  Math.max(0, ...optionsOf(column).map((option) => option.order)) + 1;

/**
 * Правка вариантов списком через запятую. Исправленное на том же месте название — переименование:
 * ячейки хранят id варианта и остаются заполненными. Остальные новые добавляются, пропавшие убираются.
 */
export function optionChanges(column: Column, text: string, newId: NewId): Record<string, unknown> {
  const names = [...new Set(text.split(',').map(cleanName).filter(Boolean))];
  const existing = optionsOf(column);
  const known = new Set(existing.map((option) => option.name));
  const changes: Record<string, unknown> = {};
  const renamed = new Set<string>();
  existing.forEach((option, index) => {
    if (names.includes(option.name)) return;
    const name = names.length === existing.length ? names[index] : undefined;
    if (name === undefined || known.has(name)) {
      changes[option.id] = { removed: true };
      return;
    }
    changes[option.id] = { name };
    renamed.add(name);
  });
  names
    .filter((name) => !known.has(name) && !renamed.has(name))
    .forEach((name, index) => {
      changes[newId()] = { name, order: nextOrder(column) + index };
    });
  return changes;
}

/** Подбирает варианты по тексту ячеек; незнакомый текст становится новым вариантом. */
export function createOptionPicker(newId: NewId) {
  const added = new Map<string, Map<string, string>>();
  const columns = new Map<string, Column>();
  return {
    pick: (column: Column, text: string): string | null => {
      const name = cleanName(text);
      if (name === '') return null;
      const found = optionsOf(column).find((option) => option.name === name);
      if (found !== undefined) return found.id;
      const own = added.get(column.id) ?? new Map<string, string>();
      const id = own.get(name) ?? newId();
      own.set(name, id);
      added.set(column.id, own);
      columns.set(column.id, column);
      return id;
    },
    /** Новые варианты — изменениями столбцов. */
    changes: (): Record<string, unknown> =>
      Object.fromEntries(
        [...columns].map(([columnId, column]) => [
          columnId,
          {
            options: Object.fromEntries(
              [...(added.get(columnId) ?? [])].map(([name, id], index) => [
                id,
                { name, order: nextOrder(column) + index },
              ]),
            ),
          },
        ]),
      ),
  };
}
