import { EMPTY_SELECTION } from '../../canvas';
import type { ConnectionId } from '../../core';
import { detachMindMapNode } from './mindMapActions';
import type { BoardModel } from './model';

/** Выделенные линии: стрелки удаляются, у линии ветви убирается связь с родителем. */
export function deleteSelectedLines(model: BoardModel): void {
  const { connectionSelection } = model.interaction.getState();
  if (connectionSelection.size === 0) return;
  const known = model.connections.getSnapshot();
  const arrows = [...connectionSelection].filter((id) => known.has(id));
  if (arrows.length > 0)
    model.run({ kind: 'deleteConnections', connectionIds: arrows as ConnectionId[] }); // id из снимка стрелок
  for (const id of connectionSelection) if (!known.has(id)) detachMindMapNode(model, id);
  model.interaction.setState({ connectionSelection: EMPTY_SELECTION });
}
