import { useState } from 'react';
import type { FileSaver } from '../../core';
import type { ElementRuntime } from '../../elements';
import { nestedBoardIds, type BoardReader } from './pdfBoards';
import { MAX_PDF_PAGES, layoutPdfPages, type PdfPaper } from './pdfLayout';
import { createExportPlan, type ExportScope, type ExportSource } from './plan';
import { usePdfJob } from './usePdfJob';

/** Текущая доска и чтение других досок проекта (для вложенных досок). */
export interface PdfBoards {
  readonly id: string | null;
  readonly read: BoardReader | null;
}

export function usePdfExport(
  source: ExportSource,
  runtime: ElementRuntime,
  save: FileSaver,
  title: string,
  boards: PdfBoards,
) {
  const [scope, setScope] = useState<ExportScope>('board');
  const [paper, setPaper] = useState<PdfPaper>('fit');
  const [nested, setNested] = useState(false);
  const { run, ...job } = usePdfJob(runtime, save, title, boards);
  const plan = createExportPlan(source, scope);
  const pageCount = plan === null ? 0 : layoutPdfPages(plan.bounds, paper).length;
  const visited = new Set(boards.id === null ? [] : [boards.id]);
  const canNest =
    boards.read !== null &&
    scope === 'board' &&
    plan !== null &&
    nestedBoardIds(plan, runtime.boards, visited).length > 0;
  const valid = plan !== null && pageCount <= MAX_PDF_PAGES;
  return {
    ...job,
    scope,
    setScope,
    paper,
    setPaper,
    nested: canNest && nested,
    setNested,
    canNest,
    plan,
    pageCount,
    valid,
    run: () => (valid ? run(plan, { paper, nested: canNest && nested }) : Promise.resolve()),
  };
}
