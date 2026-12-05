import type { BoardElement, ColorName, ElementPlacement } from '../../../core';
import {
  definitionFor,
  mergeSectionTasks,
  newSectionData,
  sectionDataOf,
  type TaskMerge,
} from '../../../elements';
import type { BoardSnapshot } from '../boardSnapshot';
import { createPlacer, frameAround, type Placer, type Rect } from './placement';
import type { SyncFrame, SyncInput, SyncLink, SyncSection } from './syncInput';

/** План синхронизации: что создать, что дополнить, что не трогать (ADR 0019). */
export interface PlannedSection {
  readonly input: SyncSection;
  readonly placement: ElementPlacement;
  readonly data: Record<string, unknown>;
}
export interface SectionUpdate extends TaskMerge {
  readonly key: string;
  readonly elementId: string;
}
export interface PlannedFrame {
  readonly key: string;
  readonly title: string;
  readonly color: ColorName;
  readonly placement: ElementPlacement;
}
export interface FrameResize {
  readonly key: string;
  readonly elementId: string;
  readonly placement: ElementPlacement;
}
export interface SyncPlan {
  readonly created: readonly PlannedSection[];
  readonly updates: readonly SectionUpdate[];
  readonly unchanged: readonly string[];
  readonly frames: readonly PlannedFrame[];
  readonly frameResizes: readonly FrameResize[];
  readonly links: readonly SyncLink[];
  readonly warnings: readonly string[];
}

const FRAME_PADDING = 24;
const FRAME_HEAD = 56;
const DEFAULT_SIZE = { width: 260, height: 56 };
const MINI_HEIGHT = 32;

const rectOf = (element: BoardElement): Rect => element;

interface Planning {
  readonly snapshot: BoardSnapshot;
  readonly placer: Placer;
  readonly newId: () => string;
  readonly planned: Map<string, PlannedSection>;
  readonly warnings: string[];
}

function sizeFor(section: SyncSection, near: Rect | undefined) {
  const width = near?.width ?? DEFAULT_SIZE.width;
  return { width, height: section.view === 'mini' ? MINI_HEIGHT : DEFAULT_SIZE.height };
}

function rectByKey(planning: Planning, key: string): Rect | undefined {
  const existing = planning.snapshot.byKey.get(key);
  return existing === undefined ? planning.planned.get(key)?.placement : rectOf(existing);
}

/** Новые секции: сначала те, чей сосед уже есть, затем по цепочке; без соседа — столбцом. */
function placeNew(planning: Planning, fresh: readonly SyncSection[]): void {
  let waiting = [...fresh];
  for (let progress = true; progress && waiting.length > 0;) {
    progress = false;
    for (const section of [...waiting]) {
      const near = section.near === undefined ? undefined : rectByKey(planning, section.near);
      if (section.near !== undefined && near === undefined) continue;
      const size = sizeFor(section, near);
      const placement =
        near === undefined ? planning.placer.inNewColumn(size) : planning.placer.above(near, size);
      planning.planned.set(section.key, {
        input: section,
        placement,
        data: newSectionData(section, planning.newId),
      });
      waiting = waiting.filter((item) => item !== section);
      progress = true;
    }
  }
  for (const section of waiting) {
    planning.warnings.push(`Сосед «${String(section.near)}» для «${section.key}» не найден`);
    planning.planned.set(section.key, {
      input: section,
      placement: planning.placer.inNewColumn(sizeFor(section, undefined)),
      data: newSectionData(section, planning.newId),
    });
  }
}

function planSections(planning: Planning, sections: readonly SyncSection[]) {
  const updates: SectionUpdate[] = [];
  const unchanged: string[] = [];
  const fresh: SyncSection[] = [];
  const seen = new Set<string>();
  for (const section of sections) {
    if (seen.has(section.key)) {
      planning.warnings.push(`Ключ «${section.key}» повторяется во входе — взят первый`);
      continue;
    }
    seen.add(section.key);
    const existing = planning.snapshot.byKey.get(section.key);
    if (existing === undefined) {
      fresh.push(section);
      continue;
    }
    const data = sectionDataOf(existing);
    if (data === null) {
      planning.warnings.push(`Ключ «${section.key}» занят элементом «${existing.type}» — пропущен`);
      continue;
    }
    const merge = mergeSectionTasks(data, section.tasks ?? [], planning.newId);
    if (merge.tasks === null) unchanged.push(section.key);
    else updates.push({ key: section.key, elementId: existing.id, ...merge });
  }
  placeNew(planning, fresh);
  return { updates, unchanged };
}

function planFrames(planning: Planning, frames: readonly SyncFrame[]) {
  const created: PlannedFrame[] = [];
  const resizes: FrameResize[] = [];
  for (const frame of frames) {
    const existing = planning.snapshot.byKey.get(frame.key);
    if (existing !== undefined && !definitionFor(existing.type).region) {
      planning.warnings.push(`Ключ рамки «${frame.key}» занят элементом «${existing.type}»`);
      continue;
    }
    const inside = frame.contains.flatMap((key) => rectByKey(planning, key) ?? []);
    if (existing === undefined) {
      const placement = frameAround(inside, FRAME_PADDING, FRAME_HEAD);
      if (placement === null) planning.warnings.push(`Рамка «${frame.key}»: секций не найдено`);
      else
        created.push({
          key: frame.key,
          title: frame.title,
          color: frame.color ?? 'default',
          placement,
        });
      continue;
    }
    // Существующую рамку только растягиваем на новые секции этой синхронизации.
    const added = frame.contains.flatMap((key) => planning.planned.get(key)?.placement ?? []);
    const grown = frameAround([...added], FRAME_PADDING, FRAME_HEAD);
    if (grown === null) continue;
    const union = frameAround([rectOf(existing), grown], 0, 0);
    if (
      union !== null &&
      (union.y < existing.y || union.height > existing.height || union.width > existing.width)
    )
      resizes.push({ key: frame.key, elementId: existing.id, placement: union });
  }
  return { created, resizes };
}

function planLinks(planning: Planning, links: readonly SyncLink[]): SyncLink[] {
  const idOf = (key: string) => planning.snapshot.byKey.get(key)?.id;
  const existing = new Set(
    planning.snapshot.connections.flatMap((connection) =>
      connection.from.kind === 'element' && connection.to.kind === 'element'
        ? [`${connection.from.elementId}>${connection.to.elementId}`]
        : [],
    ),
  );
  const wanted = new Set<string>();
  return links.filter((link) => {
    const known = (key: string) => idOf(key) !== undefined || planning.planned.has(key);
    if (!known(link.from) || !known(link.to)) {
      planning.warnings.push(`Связь ${link.from} → ${link.to}: нет такой секции`);
      return false;
    }
    const pair = `${idOf(link.from) ?? link.from}>${idOf(link.to) ?? link.to}`;
    if (existing.has(pair) || wanted.has(pair)) return false;
    wanted.add(pair);
    return true;
  });
}

/** План без записи: по нему и пробный прогон (dryRun), и применение. */
export function planSync(snapshot: BoardSnapshot, input: SyncInput, newId: () => string): SyncPlan {
  const occupied = snapshot.elements
    .filter((element) => element.parentId === null && !definitionFor(element.type).region)
    .map(rectOf);
  const planning: Planning = {
    snapshot,
    placer: createPlacer(occupied),
    newId,
    planned: new Map(),
    warnings: [...snapshot.duplicateKeys.map((key) => `Ключ «${key}» повторяется на доске`)],
  };
  const { updates, unchanged } = planSections(planning, input.sections);
  const frames = planFrames(planning, input.frames ?? []);
  const links = planLinks(planning, input.links ?? []);
  return {
    created: [...planning.planned.values()],
    updates,
    unchanged,
    frames: frames.created,
    frameResizes: frames.resizes,
    links,
    warnings: planning.warnings,
  };
}
