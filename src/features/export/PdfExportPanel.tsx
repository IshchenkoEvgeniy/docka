import { useEffect } from 'react';
import type { FileSaver } from '../../core';
import type { ElementRuntime } from '../../elements';
import { t } from '../../i18n';
import { Button, Segmented } from '../../ui';
import { ExportStaging } from './ExportStaging';
import { MAX_PDF_PAGES, type PdfPaper } from './pdfLayout';
import type { ExportScope, ExportSource } from './plan';
import { usePdfExport, type PdfBoards } from './usePdfExport';
import styles from './Export.module.css';

const PAPERS: readonly PdfPaper[] = ['fit', 'a4', 'a3'];

export function PdfExportPanel({
  source,
  runtime,
  save,
  title,
  boards,
  scopeOptions,
  onBusy,
}: {
  readonly source: ExportSource;
  readonly runtime: ElementRuntime;
  readonly save: FileSaver;
  readonly title: string;
  readonly onBusy: (busy: boolean) => void;
  readonly boards: PdfBoards;
  readonly scopeOptions: readonly { readonly value: ExportScope; readonly label: string }[];
}) {
  const state = usePdfExport(source, runtime, save, title, boards);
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
          <Segmented<PdfPaper>
            label={t('export.pdf.paper')}
            value={state.paper}
            onChange={state.setPaper}
            options={PAPERS.map((value) => ({ value, label: t(`export.pdf.${value}`) }))}
          />
          {state.canNest && (
            <label>
              <input
                type="checkbox"
                checked={state.nested}
                onChange={(event) => {
                  state.setNested(event.target.checked);
                }}
              />{' '}
              {t('export.pdf.nested')}
            </label>
          )}
        </fieldset>
        <p className={styles.hint}>{t('export.pdf.hint')}</p>
        {state.plan !== null && (
          <p className={styles.hint}>{t('export.pdf.pages', { count: state.pageCount })}</p>
        )}
        {!state.valid && (
          <p className={styles.error} role="alert">
            {state.plan === null
              ? t('export.empty')
              : t('export.pdf.tooManyPages', { count: MAX_PDF_PAGES })}
          </p>
        )}
        {state.error !== null && (
          <p className={styles.error} role="alert">
            {state.error}
          </p>
        )}
        {state.saved && <p role="status">{t('export.pdf.saved')}</p>}
        <Button
          variant="primary"
          disabled={!state.valid || state.busy}
          onClick={() => void state.run()}
        >
          {state.busy ? t('export.pdf.busy') : t('export.pdf.save')}
        </Button>
      </div>
      <ExportStaging job={state.job} transparent={false} light sceneRef={state.sceneRef} />
    </>
  );
}
