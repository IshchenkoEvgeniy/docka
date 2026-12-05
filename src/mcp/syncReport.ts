import type { SyncCounts, SyncPlan } from '../features/assistant';

const KEYS_SHOWN = 30;

function keyList(keys: readonly string[]): string {
  const shown = keys.slice(0, KEYS_SHOWN).join(', ');
  const rest = keys.length - KEYS_SHOWN;
  return rest > 0 ? `${shown} … и ещё ${String(rest)}` : shown;
}

/** Короткий ответ синхронизации: счётчики и ключи изменённого, без содержимого доски. */
export function syncReportText(
  plan: SyncPlan,
  counts: SyncCounts,
  options: { readonly dryRun: boolean; readonly marker?: string | undefined },
): string {
  const lines = [
    ...(options.dryRun ? ['Пробный прогон — ничего не записано.'] : []),
    `Создано секций: ${String(counts.createdKeys.length)}` +
      (counts.createdKeys.length > 0 ? ` (${keyList(counts.createdKeys)})` : ''),
    `Дополнено секций: ${String(counts.updatedKeys.length)}` +
      (counts.updatedKeys.length > 0 ? ` (${keyList(counts.updatedKeys)})` : ''),
    `Новых задач: ${String(counts.tasksAdded)}, отмечено сделанными: ${String(counts.ticked)}`,
    `Новых связей: ${String(counts.links)}, рамок: ${String(counts.frames)}, растянуто рамок: ${String(counts.framesGrown)}`,
    `Без изменений: ${String(plan.unchanged.length)}`,
    ...(plan.warnings.length > 0 ? [`Предупреждения:\n- ${plan.warnings.join('\n- ')}`] : []),
    ...(options.marker !== undefined && !options.dryRun ? [`Отметка: ${options.marker}`] : []),
  ];
  return lines.join('\n');
}
