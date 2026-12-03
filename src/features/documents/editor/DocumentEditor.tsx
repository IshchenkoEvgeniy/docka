import { EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useEffect, useRef } from 'react';
import { cx } from '../../../ui';
import { documentExtensions, type DocumentEditorOptions } from './documentExtensions';
import styles from './Editor.module.css';

interface DocumentEditorProps extends DocumentEditorOptions {
  readonly className?: string | undefined;
  readonly autoFocus?: boolean;
  /** Подпись поля для экранного диктора. */
  readonly label: string;
  /** Вид редактора для панели кнопок и оглавления; null — редактор закрыт. */
  readonly onView?: ((view: EditorView | null) => void) | undefined;
}

/**
 * Редактор документа Markdown с живым просмотром (CodeMirror 6 поверх Y.Text).
 * Пересоздаётся только при смене текста, истории или блока — `scope` должен быть стабильным.
 */
export function DocumentEditor({
  text,
  undoManager,
  scope,
  className,
  autoFocus = false,
  label,
  onView,
}: DocumentEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  // Ссылка, а не зависимость эффекта: новый обработчик не пересоздаёт редактор.
  const viewListener = useRef(onView);
  viewListener.current = onView;
  useEffect(() => {
    const parent = host.current;
    if (parent === null) return undefined;
    const view = new EditorView({
      parent,
      state: EditorState.create({
        doc: text.toJSON(),
        extensions: [
          documentExtensions({ text, undoManager, scope }),
          EditorView.contentAttributes.of({ 'aria-label': label }),
        ],
      }),
    });
    if (autoFocus) view.focus();
    viewListener.current?.(view);
    return () => {
      viewListener.current?.(null);
      view.destroy();
    };
  }, [text, undoManager, scope, autoFocus, label]);
  return <div ref={host} className={cx(styles.editor, className)} />;
}
