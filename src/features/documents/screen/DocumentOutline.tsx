import { EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import type * as Y from 'yjs';
import { t } from '../../../i18n';
import { Button } from '../../../ui';
import { useOutline } from './useOutline';
import styles from './DocumentScreen.module.css';

interface DocumentOutlineProps {
  readonly text: Y.Text;
  readonly view: EditorView | null;
  readonly onClose: () => void;
}

const NARROW_SCREEN = '(max-width: 640px)';

/** Оглавление: заголовки документа, нажатие переводит к разделу (ТЗ, раздел 6А). */
export function DocumentOutline({ text, view, onClose }: DocumentOutlineProps) {
  const outline = useOutline(text, true);
  const jump = (from: number) => {
    if (view === null) return;
    view.dispatch({
      selection: EditorSelection.cursor(from),
      effects: EditorView.scrollIntoView(from, { y: 'start', yMargin: 16 }),
    });
    view.focus();
    if (window.matchMedia(NARROW_SCREEN).matches) onClose();
  };
  return (
    <aside className={styles.outline} aria-label={t('documents.outline.title')}>
      <header className={styles.outlineHeader}>
        <span className={styles.outlineTitle}>{t('documents.outline.title')}</span>
        <Button variant="ghost" onClick={onClose}>
          {t('common.close')}
        </Button>
      </header>
      {outline.length === 0 ? (
        <p className={styles.outlineEmpty}>{t('documents.outline.empty')}</p>
      ) : (
        <ol className={styles.outlineList}>
          {outline.map((heading) => (
            <li key={heading.from} data-level={heading.level}>
              <button
                type="button"
                className={styles.outlineItem}
                onClick={() => {
                  jump(heading.from);
                }}
              >
                {heading.title === '' ? t('documents.outline.untitledHeading') : heading.title}
              </button>
            </li>
          ))}
        </ol>
      )}
    </aside>
  );
}
