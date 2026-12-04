import type { Command, KeyBinding } from '@codemirror/view';
import type { HotkeyDefinition } from '../../hotkeys';
import { setHeading, toggleInline, toggleTask, type FormatCommand } from './formatCommands';

export const DOCUMENT_FIND_COMBO = 'Mod+KeyF';

/**
 * Все горячие клавиши документа — единственное место, где они назначаются (ТЗ, раздел 4).
 * Список показывается в настройках; клавиши с `native` обрабатывает сам редактор
 * (отмена — история документа, Tab — отступ), здесь они только для списка.
 */
export const DOCUMENT_HOTKEYS: readonly HotkeyDefinition[] = [
  {
    id: 'find',
    combos: [DOCUMENT_FIND_COMBO],
    label: 'documents.find.title',
    group: 'hotkeys.group.document',
    native: true,
  },
  {
    id: 'undo',
    combos: ['Mod+KeyZ'],
    label: 'hotkeys.undo',
    group: 'hotkeys.group.document',
    native: true,
  },
  {
    id: 'redo',
    combos: ['Mod+Shift+KeyZ', 'Mod+KeyY'],
    label: 'hotkeys.redo',
    group: 'hotkeys.group.document',
    native: true,
  },
  { id: 'bold', combos: ['Mod+KeyB'], label: 'hotkeys.bold', group: 'hotkeys.group.document' },
  { id: 'italic', combos: ['Mod+KeyI'], label: 'hotkeys.italic', group: 'hotkeys.group.document' },
  {
    id: 'strike',
    combos: ['Mod+Shift+KeyX'],
    label: 'hotkeys.strike',
    group: 'hotkeys.group.document',
  },
  {
    id: 'code',
    combos: ['Mod+KeyE'],
    label: 'hotkeys.inlineCode',
    group: 'hotkeys.group.document',
  },
  { id: 'task', combos: ['Mod+Enter'], label: 'hotkeys.task', group: 'hotkeys.group.document' },
  {
    id: 'heading1',
    combos: ['Mod+Alt+Digit1'],
    label: 'hotkeys.heading1',
    group: 'hotkeys.group.document',
  },
  {
    id: 'heading2',
    combos: ['Mod+Alt+Digit2'],
    label: 'hotkeys.heading2',
    group: 'hotkeys.group.document',
  },
  {
    id: 'heading3',
    combos: ['Mod+Alt+Digit3'],
    label: 'hotkeys.heading3',
    group: 'hotkeys.group.document',
  },
  {
    id: 'paragraph',
    combos: ['Mod+Alt+Digit0'],
    label: 'hotkeys.paragraph',
    group: 'hotkeys.group.document',
  },
  {
    id: 'indent',
    combos: ['Tab', 'Shift+Tab'],
    label: 'hotkeys.indent',
    group: 'hotkeys.group.document',
    native: true,
  },
];

const COMMANDS: Readonly<Record<string, FormatCommand>> = {
  bold: toggleInline('**'),
  italic: toggleInline('*'),
  strike: toggleInline('~~'),
  code: toggleInline('`'),
  task: toggleTask,
  heading1: setHeading(1),
  heading2: setHeading(2),
  heading3: setHeading(3),
  paragraph: setHeading(0),
};

/** Правка разметки как команда редактора (одна правка — один шаг отмены). */
export function asCommand(format: FormatCommand): Command {
  return (view) => {
    if (view.state.readOnly) return false;
    const spec = format(view.state);
    if (spec === null) return false;
    view.dispatch(view.state.update(spec, { userEvent: 'input.format', scrollIntoView: true }));
    return true;
  };
}

/** «Mod+Alt+Digit1» → «Mod-Alt-1»: имена клавиш CodeMirror (в русской раскладке тоже работают). */
export function toCodeMirrorKey(combo: string): string {
  return combo
    .split('+')
    .map((part) =>
      part
        .replace(/^Key([A-Z])$/, (_, letter: string) => letter.toLowerCase())
        .replace(/^Digit(\d)$/, '$1'),
    )
    .join('-');
}

/** Раскладка клавиш редактора из списка: только то, что не обрабатывает сам редактор. */
export function documentKeymap(): KeyBinding[] {
  return DOCUMENT_HOTKEYS.filter((hotkey) => hotkey.native !== true).flatMap((hotkey) => {
    const format = COMMANDS[hotkey.id];
    if (format === undefined) return [];
    return hotkey.combos.map((combo) => ({ key: toCodeMirrorKey(combo), run: asCommand(format) }));
  });
}
