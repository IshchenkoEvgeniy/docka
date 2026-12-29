import { useEffect } from 'react';
import type { FileSaver } from '../../core';
import type { ElementRuntime } from '../../elements';
import { t } from '../../i18n';
import { Button, Segmented } from '../../ui';
import { ExportStaging } from './ExportStaging';
import type { ExportScope, ExportSource } from './plan';
import { usePngExport } from './usePngExport';
import styles from './Export.module.css';

export function PngExportPanel({
  source,
  runtime,
  save,
  title,
  scopeOptions,
  onBusy,
}: {
  readonly source: ExportSource;
  readonly runtime: ElementRuntime;
  readonly save: FileSaver;
  readonly title: string;
  readonly onBusy: (busy: boolean) => void;
  readonly scopeOptions: readonly { readonly value: ExportScope; readonly label: string }[];
}) {
  const state = usePngExport(source, runtime, save, title);
  const { busy } = state;
  useEffect(() => {
    onBusy(busy);
  }, [busy, onBusy]);
  return (
    <>
      <div className={styles.form} aria-busy={state.busy}>
        <fieldset className={styles.form} disabled={state.busy}>
          <Segmented<ExportScope>
            label={t('export.scope')}
            value={state.scope}
            onChange={state.setScope}
            options={scopeOptions}
          />
          <Segmented
            label={t('export.scale')}
            value={String(state.scale)}
            onChange={(value) => {
              state.setScale(Number(value));
            }}
            options={['1', '2', '3'].map((value) => ({ value, label: `${value}×` }))}
          />
          <label>
            <input
              type="checkbox"
              checked={state.transparent}
              onChange={(event) => {
                state.setTransparent(event.target.checked);
              }}
            />{' '}
            {t('export.transparent')}
          </label>
        </fieldset>
        <p className={styles.hint}>{t('export.hint')}</p>
        {state.plan !== null && (
          <p className={styles.hint}>
            {t('export.dimensions', {
              width: Math.ceil(state.plan.bounds.width * state.fitted),
              height: Math.ceil(state.plan.bounds.height * state.fitted),
            })}
          </p>
        )}
        {state.fitted < state.scale && <p className={styles.hint}>{t('export.shrunk')}</p>}
        {!state.valid && (
          <p className={styles.error} role="alert">
            {t('export.empty')}
          </p>
        )}
        {state.error !== null && (
          <p className={styles.error} role="alert">
            {state.error}
          </p>
        )}
        {state.saved && <p role="status">{t('export.saved')}</p>}
        <Button
          variant="primary"
          disabled={!state.valid || state.busy}
          onClick={() => void state.run()}
        >
          {state.busy ? t('export.busy') : t('export.save')}
        </Button>
      </div>
      <ExportStaging job={state.job} transparent={state.transparent} sceneRef={state.sceneRef} />
    </>
  );
}
