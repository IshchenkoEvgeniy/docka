import { useState } from 'react';
import type { ElementRuntime } from '../../../elements';
import { t } from '../../../i18n';
import { Button, Segmented } from '../../../ui';
import { useMarkdownExport, type MarkdownScope, type MarkdownSource } from './useMarkdownExport';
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
  const [scope, setScope] = useState<MarkdownScope>('board');
  return (
    <div className={styles.form} aria-busy={state.busy}>
      {source.buildProject !== null && (
        <Segmented<MarkdownScope>
          label={t('export.markdown.scope')}
          value={scope}
          onChange={setScope}
          options={[
            { value: 'board', label: t('export.board') },
            { value: 'project', label: t('export.markdown.project') },
          ]}
        />
      )}
      <p className={styles.hint}>
        {scope === 'project' ? t('export.markdown.projectHint') : t('export.markdown.hint')}
      </p>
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
      <Button variant="primary" disabled={state.busy} onClick={() => void state.run(scope)}>
        {state.busy ? t('export.markdown.busy') : t('export.markdown.save')}
      </Button>
    </div>
  );
}
