import { indentLess, indentMore } from '@codemirror/commands';
import type { Command, EditorView } from '@codemirror/view';
import type * as Y from 'yjs';
import { t, type TranslationKey } from '../../../i18n';
import { asCommand } from '../editor/documentHotkeys';
import { pickAndInsert } from '../editor/mediaInput';
import {
  insertPair,
  insertText,
  setHeading,
  toggleInline,
  toggleTask,
} from '../editor/formatCommands';
import styles from './DocumentScreen.module.css';

interface ToolbarButton {
  readonly id: string;
  readonly label: TranslationKey;
  readonly glyph: TranslationKey;
  readonly run: Command;
}

function buttons(undoManager: Y.UndoManager): readonly ToolbarButton[] {
  return [
    {
      id: 'link',
      label: 'documents.toolbar.link',
      glyph: 'documents.toolbar.linkGlyph',
      run: asCommand(insertPair('[[', ']]')),
    },
    {
      id: 'tag',
      label: 'documents.toolbar.tag',
      glyph: 'documents.toolbar.tagGlyph',
      run: asCommand(insertText('#')),
    },
    {
      id: 'task',
      label: 'documents.toolbar.task',
      glyph: 'documents.toolbar.taskGlyph',
      run: asCommand(toggleTask),
    },
    {
      id: 'heading',
      label: 'documents.toolbar.heading',
      glyph: 'documents.toolbar.headingGlyph',
      run: asCommand(setHeading(2)),
    },
    {
      id: 'bold',
      label: 'documents.toolbar.bold',
      glyph: 'documents.toolbar.boldGlyph',
      run: asCommand(toggleInline('**')),
    },
    {
      id: 'italic',
      label: 'documents.toolbar.italic',
      glyph: 'documents.toolbar.italicGlyph',
      run: asCommand(toggleInline('*')),
    },
    {
      id: 'outdent',
      label: 'documents.toolbar.outdent',
      glyph: 'documents.toolbar.outdentGlyph',
      run: indentLess,
    },
    {
      id: 'indent',
      label: 'documents.toolbar.indent',
      glyph: 'documents.toolbar.indentGlyph',
      run: indentMore,
    },
    {
      id: 'file',
      label: 'documents.toolbar.file',
      glyph: 'documents.toolbar.fileGlyph',
      run: (view) => {
        void pickAndInsert(view);
        return true;
      },
    },
    {
      id: 'undo',
      label: 'documents.toolbar.undo',
      glyph: 'documents.toolbar.undoGlyph',
      run: () => undoManager.undo() !== null,
    },
    {
      id: 'redo',
      label: 'documents.toolbar.redo',
      glyph: 'documents.toolbar.redoGlyph',
      run: () => undoManager.redo() !== null,
    },
  ];
}

/**
 * Кнопки разметки над клавиатурой телефона (ТЗ, раздел 6А): печатать «[[», «#» и «- [ ]»
 * пальцем неудобно. На компьютере скрыта — там горячие клавиши.
 */
export function DocumentToolbar({
  view,
  undoManager,
}: {
  view: EditorView | null;
  undoManager: Y.UndoManager;
}) {
  return (
    <div className={styles.toolbar} role="toolbar" aria-label={t('documents.toolbar.label')}>
      {buttons(undoManager).map((button) => (
        <button
          key={button.id}
          type="button"
          className={styles.toolbarButton}
          aria-label={t(button.label)}
          title={t(button.label)}
          disabled={view === null}
          // Фокус остаётся в тексте — клавиатура телефона не прячется.
          onPointerDown={(event) => {
            event.preventDefault();
          }}
          onClick={() => {
            if (view === null) return;
            button.run(view);
            view.focus();
          }}
        >
          {t(button.glyph)}
        </button>
      ))}
    </div>
  );
}
