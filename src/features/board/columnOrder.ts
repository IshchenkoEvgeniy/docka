/** Шаг ключей порядка карточек в колонке (поле y карточки). */
export const ORDER_STEP = 16;

/**
 * count ключей между соседями before и after (undefined — соседа нет): остальные карточки колонки
 * не переписываются. null — места между ключами нет, порядок нужно пересчитать целиком.
 */
export function slotKeys(
  before: number | undefined,
  after: number | undefined,
  count: number,
): number[] | null {
  const indexes = Array.from({ length: count }, (_, index) => index + 1);
  if (after === undefined) return indexes.map((index) => (before ?? 0) + index * ORDER_STEP);
  if (before === undefined) return indexes.map((index) => after - (count - index + 1) * ORDER_STEP);
  const step = (after - before) / (count + 1);
  const keys = indexes.map((index) => before + index * step);
  // У старых карточек ключи могли совпасть, а между очень близкими числами места уже нет.
  const distinct = [before, ...keys, after].every(
    (key, index, all) => index === 0 || key > (all[index - 1] ?? key),
  );
  return distinct ? keys : null;
}
