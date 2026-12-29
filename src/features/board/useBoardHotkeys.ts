import { useMemo } from 'react';
import { GRID_SIZE, type CameraControls, type Point } from '../../canvas';
import { useHotkeys, type HotkeyHandlers } from '../hotkeys';
import {
  clearSelection,
  createBoardCard,
  createNote,
  createElementAt,
  deleteSelection,
  editSelection,
  nudgeSelection,
  openLibrary,
  reorderSelection,
  selectAll,
  toggleLockSelection,
} from './boardActions';
import type { AddPickers } from './addMenu';
import { BOARD_HOTKEYS } from './boardHotkeys';
import type { MindMapArrow } from '../../core';
import {
  addMindMapBranch,
  moveMindMapSibling,
  selectMindMapNeighbor,
  selectedMindMapNode,
} from './mindMapActions';
import { duplicateSelection } from './copySelection';
import type { BoardModel } from './model';
import { fitAll, worldPoint, zoomBy, zoomTo } from './view';
import { stopDrawing, toggleDrawMode } from './drawingTool';

interface HotkeyContext {
  readonly model: BoardModel;
  readonly controls: CameraControls;
  /** Последняя точка указателя во вьюпорте: туда создаётся заметка по N. */
  readonly pointer: () => Point | null;
  readonly openHelp: () => void;
  readonly pickers: AddPickers;
}

function nudgeHandlers(model: BoardModel): HotkeyHandlers {
  const nudge = (dx: number, dy: number) => () => {
    nudgeSelection(model, dx, dy);
  };
  return {
    nudgeLeft: nudge(-1, 0),
    nudgeRight: nudge(1, 0),
    nudgeUp: nudge(0, -1),
    nudgeDown: nudge(0, 1),
    nudgeLeftFar: nudge(-GRID_SIZE, 0),
    nudgeRightFar: nudge(GRID_SIZE, 0),
    nudgeUpFar: nudge(0, -GRID_SIZE),
    nudgeDownFar: nudge(0, GRID_SIZE),
  };
}

function viewHandlers({ model, controls, openHelp }: HotkeyContext): HotkeyHandlers {
  return {
    fitAll: () => {
      fitAll(model, controls);
    },
    zoom100: () => {
      zoomTo(controls, 1);
    },
    zoomIn: () => {
      zoomBy(controls, 1);
    },
    zoomOut: () => {
      zoomBy(controls, -1);
    },
    toggleGrid: () => {
      model.settings.setState((state) => ({ gridSnap: !state.gridSnap }));
    },
    help: openHelp,
  };
}

/** Создание элементов: в точке под указателем (или в центре экрана). */
function createHandlers(
  model: BoardModel,
  controls: HotkeyContext['controls'],
  pointer: HotkeyContext['pointer'],
  pickers: HotkeyContext['pickers'],
): HotkeyHandlers {
  const here = () => worldPoint(controls, pointer());
  const element = (type: string) => () => {
    createElementAt(model, type, here());
  };
  return {
    addNote: () => {
      createNote(model, here());
    },
    addTitle: element('title'),
    addShape: element('shape'),
    addChecklist: element('checklist'),
    addColumn: element('column'),
    addImage: () => {
      pickers.images(here());
    },
    addLink: () => {
      pickers.link(here());
    },
    addBoard: () => {
      createBoardCard(model, here());
    },
  };
}

/** Enter у узла карты — соседняя ветка, иначе правка текста; Tab — ветка (не у узла — фокус). */
function mindMapHandlers(model: BoardModel): HotkeyHandlers {
  return {
    editText: () => {
      const node = selectedMindMapNode(model);
      if (node === null) editSelection(model);
      else addMindMapBranch(model, node.id, 'sibling');
    },
    editTextAlways: () => {
      editSelection(model);
    },
    mindMapChild: () => {
      const node = selectedMindMapNode(model);
      if (node === null) return false;
      addMindMapBranch(model, node.id, 'child');
      return true;
    },
    ...mindMapMoveHandlers(model),
  };
}

/** Alt+стрелка — к соседнему узлу; Alt+Shift+↑/↓ — переставить ветку среди соседних. */
function mindMapMoveHandlers(model: BoardModel): HotkeyHandlers {
  const go = (arrow: MindMapArrow) => () => selectMindMapNeighbor(model, arrow);
  const move = (step: -1 | 1) => () => {
    const node = selectedMindMapNode(model);
    if (node === null) return false;
    moveMindMapSibling(model, node.id, step);
    return true;
  };
  return {
    mindMapGoLeft: go('left'),
    mindMapGoRight: go('right'),
    mindMapGoUp: go('up'),
    mindMapGoDown: go('down'),
    mindMapMoveUp: move(-1),
    mindMapMoveDown: move(1),
  };
}

function editHandlers({ model, controls, pointer, pickers }: HotkeyContext): HotkeyHandlers {
  const on = (action: (target: BoardModel) => void) => () => {
    action(model);
  };
  return {
    undo: () => void model.undo.undo(),
    redo: () => void model.undo.redo(),
    duplicate: on(duplicateSelection),
    delete: on(deleteSelection),
    ...mindMapHandlers(model),
    ...createHandlers(model, controls, pointer, pickers),
    selectAll: on(selectAll),
    search: () => {
      model.host.openSearch();
    },
    find: () => {
      model.settings.setState({ find: model.settings.getState().find ?? '' });
    },
    openLibrary: on(openLibrary),
    draw: () => {
      toggleDrawMode(model, 'pen');
    },
    // Esc сначала отменяет начатый жест, потом снимает выделение.
    escape: () => {
      if (!controls.gestures.cancel() && !stopDrawing(model)) clearSelection(model);
    },
    lock: on(toggleLockSelection),
    front: on((target) => {
      reorderSelection(target, 'front');
    }),
    back: on((target) => {
      reorderSelection(target, 'back');
    }),
  };
}

export function useBoardHotkeys(context: HotkeyContext, enabled: boolean): void {
  const { model, controls, pointer, openHelp, pickers } = context;
  const handlers = useMemo(() => {
    const full = { model, controls, pointer, openHelp, pickers };
    return { ...editHandlers(full), ...nudgeHandlers(model), ...viewHandlers(full) };
  }, [model, controls, pointer, openHelp, pickers]);
  useHotkeys(BOARD_HOTKEYS, handlers, enabled);
}
