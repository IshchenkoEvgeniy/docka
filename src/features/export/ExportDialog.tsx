import { useState } from 'react';
import type { FileSaver } from '../../core';
import type { ElementRuntime } from '../../elements';
import { t } from '../../i18n';
import { Dialog, Segmented } from '../../ui';
import { MarkdownExportPanel } from './markdown/MarkdownExportPanel';
import type { MarkdownSource } from './markdown/useMarkdownExport';
import { PdfExportPanel } from './PdfExportPanel';
import { PngExportPanel } from './PngExportPanel';
import type { ExportScope, ExportSource } from './plan';
import type { PdfBoards } from './usePdfExport';
import styles from './Export.module.css';

type ExportFormat = 'png' | 'pdf' | 'markdown';

const NO_BOARDS: PdfBoards = { id: null, read: null };

export function ExportDialog({
  source,
  runtime,
  save,
  title,
  boards = NO_BOARDS,
  markdown = null,
  onClose,
}: {
  readonly source: ExportSource;
  readonly runtime: ElementRuntime;
  readonly save: FileSaver;
  readonly title: string;
  readonly boards?: PdfBoards;
  /** null — экспорт папкой на этой платформе недоступен. */
  readonly markdown?: MarkdownSource | null;
  readonly onClose: () => void;
}) {
  const [format, setFormat] = useState<ExportFormat>('png');
  // Смена формата убрала бы панель вместе с идущим экспортом.
  const [busy, setBusy] = useState(false);
  const hasSelection = source.selection.size > 0 || source.connectionSelection.size > 0;
  const scopeOptions: { value: ExportScope; label: string }[] = [
    { value: 'board', label: t('export.board') },
    ...(hasSelection ? [{ value: 'selection' as const, label: t('export.selection') }] : []),
  ];
  const panel = { source, runtime, save, title, scopeOptions, onBusy: setBusy };
  return (
    <Dialog title={t('export.title')} closeLabel={t('common.close')} onClose={onClose}>
      <div className={styles.form}>
        <fieldset className={styles.form} disabled={busy}>
          <Segmented<ExportFormat>
            label={t('export.format')}
            value={format}
            onChange={setFormat}
            options={[
              { value: 'png', label: t('export.png') },
              { value: 'pdf', label: t('export.pdf.label') },
              ...(markdown === null
                ? []
                : [{ value: 'markdown' as const, label: t('export.markdown.label') }]),
            ]}
          />
        </fieldset>
        {format === 'png' && <PngExportPanel {...panel} />}
        {format === 'pdf' && <PdfExportPanel {...panel} boards={boards} />}
        {format === 'markdown' && markdown !== null && (
          <MarkdownExportPanel source={markdown} runtime={runtime} title={title} />
        )}
      </div>
    </Dialog>
  );
}
