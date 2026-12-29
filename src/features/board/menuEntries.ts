import type { AlignMode, DistributeAxis, Point, PointerTarget } from '../../canvas';
import { t, type TranslationKey } from '../../i18n';
import { action } from './menuAction';
import type { MenuEntry } from '../../ui';
import {
  alignSelection,
  createNote,
  deleteSelection,
  distributeSelection,
  reorderSelection,
  selectAll,
  selectedElements,
  toggleLockSelection,
} from './boardActions';
import { copyToClipboards } from './copying';
import { deleteCopied, duplicateSelection } from './copySelection';
import type { BoardModel } from './model';
import { connectionMenuEntries } from './connectionMenu';
import { elementTypeEntries } from './elementMenu';
import { mindMapArcEntries } from './mindMapArcMenu';
import { mindMapEntries, mindMapLineEntries } from './mindMapMenu';
import { pasteAsMindMap, pasteFromApp } from './pasting';

export interface MenuContext {
  readonly model: BoardModel;
  readonly target: PointerTarget;
  /** Точка мира, где открыто меню (туда вставляется и создаётся). */
  readonly at: Point;
  readonly fitAll: () => void;
}

const separator = (id: string): MenuEntry => ({ kind: 'separator', id });
const heading = (id: string, label: TranslationKey): MenuEntry => ({
  kind: 'heading',
  id,
  label: t(label),
});

const ALIGN: readonly (readonly [AlignMode, TranslationKey])[] = [
  ['left', 'board.menu.alignLeft'],
  ['centerX', 'board.menu.alignCenterX'],
  ['right', 'board.menu.alignRight'],
  ['top', 'board.menu.alignTop'],
  ['centerY', 'board.menu.alignCenterY'],
  ['bottom', 'board.menu.alignBottom'],
];

const DISTRIBUTE: readonly (readonly [DistributeAxis, TranslationKey])[] = [
  ['horizontal', 'board.menu.distributeH'],
  ['vertical', 'board.menu.distributeV'],
];

function arrangeEntries(model: BoardModel, count: number): MenuEntry[] {
  return [
    heading('align', 'board.menu.align'),
    ...ALIGN.map(([mode, label]) =>
      action(
        `align-${mode}`,
        label,
        () => {
          alignSelection(model, mode);
        },
        { disabled: count < 2 },
      ),
    ),
    ...DISTRIBUTE.map(([axis, label]) =>
      action(
        `distribute-${axis}`,
        label,
        () => {
          distributeSelection(model, axis);
        },
        { disabled: count < 3 },
      ),
    ),
  ];
}

function clipboardEntries(model: BoardModel, at: Point): MenuEntry[] {
  const copy = (): void => {
    copyToClipboards(model);
  };
  const cut = (): void => {
    copy();
    deleteCopied(model);
  };
  const paste = (): void => {
    void pasteFromApp(model, at);
  };
  return [
    action('copy', 'board.menu.copy', copy, { hotkey: 'copy' }),
    action('cut', 'board.menu.cut', cut, { hotkey: 'cut' }),
    action('paste', 'board.menu.paste', paste, { hotkey: 'paste' }),
  ];
}

function elementEntries({ model, at }: MenuContext): MenuEntry[] {
  const selected = selectedElements(model);
  const allLocked = selected.every((element) => element.locked);
  const run = (fn: (target: BoardModel) => void) => () => {
    fn(model);
  };
  const openColor = (): void => {
    model.overlay.setState({ dialog: { kind: 'elementColor' } });
  };
  const [only] = selected;
  return [
    ...(only !== undefined && selected.length === 1 ? elementTypeEntries(model, only) : []),
    ...(only !== undefined && selected.length === 1 ? mindMapEntries(model, only) : []),
    ...mindMapArcEntries(model, selected),
    ...clipboardEntries(model, at),
    action('duplicate', 'board.menu.duplicate', run(duplicateSelection), { hotkey: 'duplicate' }),
    separator('s1'),
    action(
      'front',
      'board.menu.front',
      run((target) => {
        reorderSelection(target, 'front');
      }),
      { hotkey: 'front' },
    ),
    action(
      'back',
      'board.menu.back',
      run((target) => {
        reorderSelection(target, 'back');
      }),
      { hotkey: 'back' },
    ),
    action('color', 'board.menu.color', openColor),
    action(
      'tags',
      'board.menu.tags',
      () => {
        model.overlay.setState({ dialog: { kind: 'tags' } });
      },
      { disabled: model.host.tags === null },
    ),
    action('lock', allLocked ? 'board.menu.unlock' : 'board.menu.lock', run(toggleLockSelection), {
      hotkey: 'lock',
    }),
    separator('s2'),
    // Выравнивать имеет смысл только несколько элементов.
    ...(selected.length < 2 ? [] : [...arrangeEntries(model, selected.length), separator('s3')]),
    action('delete', 'board.menu.delete', run(deleteSelection), { danger: true, hotkey: 'delete' }),
  ];
}

function backgroundEntries({ model, at, fitAll }: MenuContext): MenuEntry[] {
  return [
    action(
      'addNote',
      'board.menu.addNote',
      () => {
        createNote(model, at);
      },
      { hotkey: 'addNote' },
    ),
    action(
      'paste',
      'board.menu.paste',
      () => {
        void pasteFromApp(model, at);
      },
      { hotkey: 'paste' },
    ),
    action('pasteAsMindMap', 'mindMap.pasteAsMap', () => {
      void pasteAsMindMap(model, at);
    }),
    separator('s1'),
    action(
      'selectAll',
      'board.menu.selectAll',
      () => {
        selectAll(model);
      },
      { hotkey: 'selectAll' },
    ),
    action('fitAll', 'board.menu.fitAll', fitAll, { hotkey: 'fitAll' }),
    action('background', 'board.menu.background', () => {
      model.overlay.setState({ dialog: { kind: 'background' } });
    }),
    action('boardTags', 'board.menu.boardTags', model.host.editBoardTags, {
      disabled: model.host.tags === null,
    }),
    action('saveTemplate', 'board.menu.saveTemplate', model.host.saveAsTemplate, {
      disabled: model.host.tags === null,
    }),
    action(
      'collectToDocument',
      'board.menu.collectToDocument',
      () => {
        model.host.collectToDocument?.();
      },
      { disabled: model.host.collectToDocument === null },
    ),
  ];
}

export function boardMenuEntries(context: MenuContext): MenuEntry[] {
  const { target, model } = context;
  if (target.kind === 'connection') {
    const connection = model.connections.getSnapshot().get(target.id);
    return connection === undefined
      ? mindMapLineEntries(model, target.id)
      : connectionMenuEntries(model, connection);
  }
  return target.kind === 'background' ? backgroundEntries(context) : elementEntries(context);
}
