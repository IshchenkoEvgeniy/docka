import { EditorSelection, EditorState, type Text } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import * as Y from 'yjs';
import { documentExtensions, type ScopeLocator } from '../../features/documents';
import { summarizeDurations, type DurationStats } from './frameStats';

/**
 * Замер набора в редакторе документа (шаг 6В.1, ADR 0014): документ на 5000 строк, вставка
 * символа в середину текста. Время нажатия — правка, обновление DOM и пересчёт раскладки (то,
 * что браузер обязан сделать до кадра); ожидание кадра между нажатиями не входит, иначе
 * замер упирается в частоту экрана.
 */

export const BENCH_LINES = 5000;
export const BENCH_KEYS = 300;
const BLOCK_MARK = '^bench';

const SECTION = [
  '## Глава {n}',
  'Герой идёт по **тёмному** коридору и встречает [Гаррета](https://example.com).',
  '- пункт списка с *курсивом*',
  '- [ ] задача главы {n}',
  '> цитата из дневника',
  '`код` и ~~зачёркнутое~~ в одной строке',
  '',
];

/** Документ из повторяющихся глав; в середине — блок с меткой для замера правки части текста. */
export function benchmarkText(lines = BENCH_LINES): string {
  const result: string[] = [];
  for (let n = 1; result.length < lines; n += 1)
    for (const line of SECTION) result.push(line.replaceAll('{n}', String(n)));
  const middle = Math.floor(lines / 2) - (Math.floor(lines / 2) % SECTION.length);
  result[middle] = `## Блок для правки ${BLOCK_MARK}`;
  return result.slice(0, lines).join('\n');
}

/** Блок замера: от строки с меткой до пустой строки. */
export const locateBenchmarkBlock: ScopeLocator = (doc: Text) => {
  const text = doc.toString();
  const start = text.indexOf(BLOCK_MARK);
  if (start < 0) return null;
  const end = text.indexOf('\n\n', start);
  return { from: doc.lineAt(start).from, to: end < 0 ? doc.length : end };
};

const nextFrame = () =>
  new Promise<void>((resolve) => {
    requestAnimationFrame(() => {
      resolve();
    });
  });

async function typeKeys(view: EditorView, at: number): Promise<number[]> {
  const durations: number[] = [];
  view.focus();
  view.dispatch({ selection: EditorSelection.cursor(at), scrollIntoView: true });
  await nextFrame();
  for (let key = 0; key < BENCH_KEYS; key += 1) {
    const started = performance.now();
    const head = view.state.selection.main.head;
    view.dispatch({
      changes: { from: head, insert: 'ж' },
      selection: EditorSelection.cursor(head + 1),
      userEvent: 'input.type',
    });
    // Координаты курсора требуют раскладки: так в замер входит и пересчёт строк.
    view.coordsAtPos(head + 1);
    durations.push(performance.now() - started);
    await nextFrame();
  }
  return durations;
}

export interface EditorBenchmarkResult {
  readonly full: DurationStats;
  readonly scoped: DurationStats;
}

async function measure(parent: HTMLElement, scope?: ScopeLocator): Promise<DurationStats> {
  const doc = new Y.Doc();
  const text = doc.getText('body');
  text.insert(0, benchmarkText());
  const undoManager = new Y.UndoManager(text);
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: text.toJSON(),
      extensions: documentExtensions({ text, undoManager, scope }),
    }),
  });
  const block = locateBenchmarkBlock(view.state.doc);
  const durations = await typeKeys(view, block === null ? 0 : block.from + 3);
  view.destroy();
  doc.destroy();
  return summarizeDurations(durations);
}

/** Замер всего документа, затем правки одного блока — в одном и том же контейнере. */
export async function runEditorBenchmark(parent: HTMLElement): Promise<EditorBenchmarkResult> {
  const full = await measure(parent);
  const scoped = await measure(parent, locateBenchmarkBlock);
  return { full, scoped };
}
