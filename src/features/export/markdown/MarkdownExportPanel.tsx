import type { ElementRuntime } from '../../../elements';
import { t } from '../../../i18n';
import { Button } from '../../../ui';
import { useMarkdownExport, type MarkdownSource } from './useMarkdownExport';
import styles from '../Export.module.css';

export function MarkdownExportPanel({
  source,
  runtime,
  title,
}: {
  readonly source: MarkdownSource;
  readonly runtime: ElementRuntime;
  readonly title: string;
}) {
  const state = useMarkdownExport(source, title, runtime);
  return (
    <div className={styles.form} aria-busy={state.busy}>
      <p className={styles.hint}>{t('export.markdown.hint')}</p>
      {state.error !== null && (
        <p className={styles.error} role="alert">
          {state.error}
        </p>
      )}
      {state.saved && (
        <p role="status">
          {state.missing === 0
            ? t('export.markdown.saved')
            : t('export.markdown.savedMissing', { count: state.missing })}
        </p>
      )}
      <Button variant="primary" disabled={state.busy} onClick={() => void state.run()}>
        {state.busy ? t('export.markdown.busy') : t('export.markdown.save')}
      </Button>
    </div>
  );
}
