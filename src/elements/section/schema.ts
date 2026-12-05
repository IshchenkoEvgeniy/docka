import { z } from 'zod';
import { LegendStatusSchema } from '../../core';
import { TaskItemsSchema, liveTaskItems, type TaskItem } from '../taskItems';
import { SchemeSchema } from './scheme';

export const SECTION_TYPE = 'section';

/** Виды секции на карте (ADR 0018): плашка с кнопкой «Открыть» и мини — название и прогресс. */
export const SECTION_VIEWS = ['pill', 'mini'] as const;
export type SectionView = (typeof SECTION_VIEWS)[number];

/** Узел карты развития: название, статус легенды, отметка «основа», задачи (ADR 0018). */
export const SectionDataSchema = z.object({
  title: z.string().max(200),
  status: LegendStatusSchema.nullable().optional(),
  foundation: z.boolean().optional(),
  view: z.enum(SECTION_VIEWS).optional(),
  tasks: TaskItemsSchema.optional(),
  /** Мини-карта мыслей вкладки «Схема». */
  scheme: SchemeSchema.optional(),
});
export type SectionData = z.infer<typeof SectionDataSchema>;

export const sectionTasks = (data: SectionData): TaskItem[] => liveTaskItems(data.tasks);
