import { useRef, useState } from 'react';
import { documentEditorClass } from '../../features/documents';
import { t } from '../../i18n';
import { cx } from '../../ui';
import {
  BENCH_KEYS,
  BENCH_LINES,
  runEditorBenchmark,
  type EditorBenchmarkResult,
} from './editorTyping';
import styles from './CanvasBenchmark.module.css';
import editorStyles from './EditorBenchmark.module.css';

type Status =
  | { readonly kind: 'idle' }
  | { readonly kind: 'running' }
  | { readonly kind: 'done'; readonly result: EditorBenchmarkResult }
  | { readonly kind: 'failed'; readonly error: string };

function ResultTable({ result }: { result: EditorBenchmarkResult }) {
  const rows = [
    { key: 'full', stats: result.full },
    { key: 'scoped', stats: result.scoped },
  ] as const;
  return (
    <table className={styles.results} data-testid="editor-benchmark-results">
      <thead>
        <tr>
          <th>{t('editorBenchmark.mode')}</th>
          <th>{t('editorBenchmark.average')}</th>
          <th>{t('editorBenchmark.p95')}</th>
          <th>{t('editorBenchmark.worst')}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key} data-mode={row.key}>
            <td>{t(`editorBenchmark.modes.${row.key}`)}</td>
            <td>{row.stats.averageMs}</td>
            <td>{row.stats.p95Ms}</td>
            <td>{row.stats.worstMs}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Замер набора в редакторе документа (адрес #editor-benchmark, шаг 6В.1). */
export function EditorBenchmark() {
  const host = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const start = () => {
    const parent = host.current;
    if (parent === null) return;
    setStatus({ kind: 'running' });
    runEditorBenchmark(parent).then(
      (result) => {
        setStatus({ kind: 'done', result });
      },
      (error: unknown) => {
        console.error('Замер редактора не удался', error);
        setStatus({ kind: 'failed', error: String(error) });
      },
    );
  };
  return (
    <div className={styles.root}>
      <div ref={host} className={cx(editorStyles.editorHost, documentEditorClass)} />
      <div className={styles.panel}>
        <h1 className={styles.panelTitle}>{t('editorBenchmark.title')}</h1>
        <p className={styles.hint}>
          {t('editorBenchmark.hint', { lines: BENCH_LINES, keys: BENCH_KEYS })}
        </p>
        <button
          type="button"
          className={styles.runButton}
          onClick={start}
          disabled={status.kind === 'running'}
        >
          {status.kind === 'running' ? t('editorBenchmark.running') : t('editorBenchmark.run')}
        </button>
        {status.kind === 'done' && <ResultTable result={status.result} />}
        {status.kind === 'failed' && <p role="alert">{status.error}</p>}
      </div>
    </div>
  );
}
