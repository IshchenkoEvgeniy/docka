import { useRef, useState, type RefObject } from 'react';
import type { FileSaver } from '../../core';
import type { ElementRuntime } from '../../elements';
import { t } from '../../i18n';
import { captureJpeg, sceneBounds } from './capture';
import { makeExportJob, useMounted, waitForScene, type ExportJob } from './exportJob';
import { createPdf, type PdfPage } from './pdf';
import { nestedBoardIds, type BoardReader } from './pdfBoards';
import { MAX_PDF_PAGES, layoutPdfPages, type PdfPaper } from './pdfLayout';
import { createExportPlan, exportFileName, type ExportPlan } from './plan';

export interface PdfOptions {
  readonly paper: PdfPaper;
  /** Вложенные доски — отдельными страницами после доски, где лежит их карточка. */
  readonly nested: boolean;
}

/** Откуда задание берёт сцену, доски и куда сохраняет результат. */
interface PdfContext {
  readonly runtime: ElementRuntime;
  readonly sceneRef: RefObject<HTMLDivElement | null>;
  readonly show: (job: ExportJob) => void;
  readonly isActive: () => boolean;
  readonly readBoard: BoardReader | null;
}

/** Страницы одной доски; null — окно закрыли. */
async function boardPages(
  plan: ExportPlan,
  runtime: ElementRuntime,
  context: PdfContext,
  paper: PdfPaper,
  already: number,
): Promise<PdfPage[] | null> {
  const job = makeExportJob(plan, runtime);
  context.show(job);
  await waitForScene(job);
  const node = context.sceneRef.current;
  if (!context.isActive() || node === null) return null;
  const sheets = layoutPdfPages(await sceneBounds(node, plan), paper);
  if (already + sheets.length > MAX_PDF_PAGES)
    throw new Error(t('export.pdf.tooManyPages', { count: MAX_PDF_PAGES }));
  const pages: PdfPage[] = [];
  for (const sheet of sheets) {
    const shot = await captureJpeg(node, sheet.region, sheet.pixelRatio);
    if (!context.isActive()) return null;
    pages.push({
      width: sheet.pageWidth,
      height: sheet.pageHeight,
      image: {
        jpeg: shot.bytes,
        pixelWidth: shot.width,
        pixelHeight: shot.height,
        ...sheet.placement,
      },
    });
  }
  return pages;
}

/** Готовые страницы доски и доски, вложенные в неё. */
interface BoardResult {
  readonly pages: PdfPage[] | null;
  readonly nested: string[];
}

/** Вложенная доска открыта только на время своих снимков. */
async function nestedBoardPages(
  boardId: string,
  context: PdfContext,
  options: PdfOptions,
  state: { readonly visited: Set<string>; readonly already: number },
): Promise<BoardResult> {
  const content = await context.readBoard?.(boardId);
  if (content === undefined || content === null) return { pages: [], nested: [] };
  try {
    const empty = new Set<string>();
    const plan = createExportPlan(
      { ...content, selection: empty, connectionSelection: empty },
      'board',
    );
    if (plan === null) return { pages: [], nested: [] };
    const runtime = { ...context.runtime, textOf: content.textOf };
    const pages = await boardPages(plan, runtime, context, options.paper, state.already);
    return { pages, nested: nestedBoardIds(plan, context.runtime.boards, state.visited) };
  } finally {
    await content.release();
  }
}

/** Обход в глубину: вложенная доска идёт сразу после своей родительской. */
async function collectPages(
  root: ExportPlan,
  rootBoardId: string | null,
  options: PdfOptions,
  context: PdfContext,
): Promise<PdfPage[] | null> {
  const visited = new Set(rootBoardId === null ? [] : [rootBoardId]);
  const pages = await boardPages(root, context.runtime, context, options.paper, 0);
  if (pages === null || !options.nested || context.readBoard === null) return pages;
  const queue = nestedBoardIds(root, context.runtime.boards, visited);
  for (let boardId = queue.shift(); boardId !== undefined; boardId = queue.shift()) {
    visited.add(boardId);
    const result = await nestedBoardPages(boardId, context, options, {
      visited,
      already: pages.length,
    });
    if (result.pages === null) return null;
    pages.push(...result.pages);
    queue.unshift(...result.nested.filter((id) => !queue.includes(id)));
  }
  return pages;
}

function savePdf(save: FileSaver, title: string, pages: readonly PdfPage[]): Promise<boolean> {
  return save({
    name: exportFileName(title, 'pdf'),
    mime: 'application/pdf',
    bytes: createPdf(pages),
  });
}

interface PdfJobState {
  readonly busy: boolean;
  readonly error: string | null;
  readonly saved: boolean;
  readonly job: ExportJob | null;
}

const IDLE: PdfJobState = { busy: false, error: null, saved: false, job: null };

export function usePdfJob(
  runtime: ElementRuntime,
  save: FileSaver,
  title: string,
  board: { readonly id: string | null; readonly read: BoardReader | null },
) {
  const [state, setState] = useState<PdfJobState>(IDLE);
  const sceneRef = useRef<HTMLDivElement>(null);
  const running = useRef(false);
  const isActive = useMounted();
  const context: PdfContext = {
    runtime,
    sceneRef,
    isActive,
    readBoard: board.read,
    show: (job) => {
      setState((current) => ({ ...current, job }));
    },
  };
  const run = async (plan: ExportPlan, options: PdfOptions): Promise<void> => {
    if (running.current) return;
    running.current = true;
    setState({ busy: true, error: null, saved: false, job: null });
    try {
      const pages = await collectPages(plan, board.id, options, context);
      const saved = pages !== null && isActive() && (await savePdf(save, title, pages));
      if (isActive()) setState({ busy: false, error: null, saved, job: null });
    } catch (failure: unknown) {
      console.error('Экспорт PDF не выполнен', failure);
      if (isActive())
        setState({
          busy: false,
          saved: false,
          job: null,
          error: failure instanceof Error ? failure.message : t('export.pdf.failed'),
        });
    } finally {
      running.current = false;
    }
  };
  return { ...state, sceneRef, run };
}
