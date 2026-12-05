import { err, ok, plainToRichText, type CommandEnvironment, type Result } from '../../core';
import { executeBoardCommand } from '../../data';
import { sectionDataOf, sectionEditChanges, type SectionEdit } from '../../elements';
import type { BoardSnapshot } from './boardSnapshot';

/**
 * Явная правка секции ИИ (update_section, ADR 0019) одной транзакцией: поля, задачи и заметка в
 * конец. Возвращает строки «что изменено».
 */
export function updateSection(
  snapshot: BoardSnapshot,
  ref: string,
  edit: SectionEdit,
  notes: string | undefined,
  environment: CommandEnvironment,
): Result<string[]> {
  const element = snapshot.byKey.get(ref) ?? snapshot.elements.find((item) => item.id === ref);
  if (element === undefined) return err(`Секция «${ref}» не найдена на доске`);
  const data = sectionDataOf(element);
  if (data === null) return err(`«${ref}» — не секция (тип ${element.type})`);
  const changes = sectionEditChanges(data, edit, () => environment.ids.next());
  if (!changes.ok) return changes;
  const { doc } = snapshot.stored;
  const elementId = element.id;
  const failures: string[] = [];
  doc.transact(() => {
    if (Object.keys(changes.value.data).length > 0) {
      const result = executeBoardCommand(
        doc,
        snapshot.board.id,
        { kind: 'updateElement', elementId, changes: { data: changes.value.data } },
        environment,
      );
      if (!result.ok) failures.push(result.error);
    }
    if (notes !== undefined && notes.trim() !== '') {
      const result = executeBoardCommand(
        doc,
        snapshot.board.id,
        { kind: 'appendText', elementId, richText: plainToRichText(notes) },
        environment,
      );
      if (!result.ok) failures.push(result.error);
    }
  });
  const [failure] = failures;
  if (failure !== undefined) return err(failure);
  const report = [...changes.value.report, ...(notes?.trim() ? ['заметка дописана'] : [])];
  return ok(report.length === 0 ? ['ничего не изменилось'] : report);
}
