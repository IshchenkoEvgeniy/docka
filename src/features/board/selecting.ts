import { EMPTY_SELECTION } from '../../canvas';
import type { BoardModel } from './model';

/** Выделить элементы. Линии при этом снимаются: иначе Delete убрал бы и забытую стрелку. */
export function selectElements(model: BoardModel, ids: Iterable<string>): void {
  model.interaction.setState({ selection: new Set(ids), connectionSelection: EMPTY_SELECTION });
}
