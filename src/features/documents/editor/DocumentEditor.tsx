import { Compartment, EditorSelection, EditorState } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { bodyStart } from '../../../core';
import { cx } from '../../../ui';
import {
  documentExtensions,
  previewCompartment,
  previewExtensions,
  type DocumentEditorOptions,
} from './documentExtensions';
import { linkCompartment, linkSupport } from './linkSupport';
import { mediaCompartment, mediaSupport } from './mediaSupport';
import { documentFind } from './documentFind';
import { selectionToolbar } from './selectionToolbar';
import styles from './Editor.module.css';

/** Правка включается и выключается без пересоздания редактора (карточка блока на доске). */
const editableCompartment = new Compartment();

interface DocumentEditorProps extends DocumentEditorOptions {
  readonly className?: string | undefined;
  readonly autoFocus?: boolean;
  /** Подпись поля для экранного диктора. */
  readonly label: string;
  /** Вид редактора для панели кнопок и оглавления; null — редактор закрыт. */
  readonly onView?: ((view: EditorView | null) => void) | undefined;
  /** false — только просмотр; при включении правки редактор получает фокус. */
  readonly editable?: boolean;
  readonly findHost?: RefObject<HTMLDivElement | null> | undefined;
}

function editability(editable: boolean) {
  return [EditorView.editable.of(editable), EditorState.readOnly.of(!editable)];
}

/**
 * Редактор документа Markdown с живым просмотром (CodeMirror 6 поверх Y.Text).
 * Пересоздаётся только при смене текста, истории или блока — `scope` должен быть стабильным.
 */
export function DocumentEditor({
  text,
  undoManager,
  scope,
  links,
  media,
  hint,
  className,
  autoFocus = false,
  label,
  onView,
  editable = true,
  source = false,
  findHost,
}: DocumentEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  // Ссылка, а не зависимость эффекта: новый обработчик не пересоздаёт редактор.
  const viewListener = useRef(onView);
  viewListener.current = onView;
  const [view, setView] = useState<EditorView | null>(null);
  // Цели ссылок меняются вместе с библиотекой — без пересоздания редактора и потери курсора.
  const initialLinks = useRef(links);
  const initialMedia = useRef(media);
  const initialEditable = useRef(editable);
  const editableRef = useRef(editable);
  editableRef.current = editable;
  const sourceRef = useRef(source);
  sourceRef.current = source;
  useEffect(() => {
    if (view === null) return;
    const body = source ? 0 : bodyStart(view.state.doc.toString());
    const hasSelectionInProperties = view.state.selection.ranges.some((range) => range.from < body);
    view.dispatch({
      effects: previewCompartment.reconfigure(
        source ? [] : previewExtensions(hint, scope === undefined),
      ),
      selection: hasSelectionInProperties ? EditorSelection.cursor(body) : undefined,
    });
  }, [view, source, hint, scope]);
  useEffect(() => {
    if (view === null) return;
    view.dispatch({ effects: editableCompartment.reconfigure(editability(editable)) });
    if (editable && !initialEditable.current) view.focus();
  }, [view, editable]);
  useEffect(() => {
    if (view === null) return;
    view.dispatch({
      effects: mediaCompartment.reconfigure(media === undefined ? [] : mediaSupport.of(media)),
    });
  }, [view, media]);
  useEffect(() => {
    if (view === null) return;
    view.dispatch({
      effects: linkCompartment.reconfigure(links === undefined ? [] : linkSupport.of(links)),
    });
  }, [view, links]);
  useEffect(() => {
    const parent = host.current;
    if (parent === null) return undefined;
    const searchHost = findHost?.current;
    const view = new EditorView({
      parent,
      state: EditorState.create({
        doc: text.toJSON(),
        // Курсор — после блока свойств: сам блок правится в панели.
        selection: EditorSelection.cursor(sourceRef.current ? 0 : bodyStart(text.toJSON())),
        extensions: [
          documentExtensions({
            text,
            undoManager,
            scope,
            links: initialLinks.current,
            media: initialMedia.current,
            hint,
            source: sourceRef.current,
          }),
          EditorView.contentAttributes.of({ 'aria-label': label }),
          editableCompartment.of(editability(editableRef.current)),
          searchHost === null || searchHost === undefined
            ? []
            : [documentFind(searchHost), selectionToolbar],
        ],
      }),
    });
    if (autoFocus) view.focus();
    viewListener.current?.(view);
    setView(view);
    return () => {
      viewListener.current?.(null);
      setView(null);
      view.destroy();
    };
  }, [text, undoManager, scope, autoFocus, label, hint, findHost]);
  return <div ref={host} className={cx(styles.editor, source && styles.source, className)} />;
}
