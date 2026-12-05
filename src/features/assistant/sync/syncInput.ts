import { z } from 'zod';
import { ColorNameSchema, ElementKeySchema } from '../../../core';
import { SectionInputSchema } from '../../../elements';

/** Секция во входе синхронизации: поля секции + ключ, заметки и сосед по ветке (ADR 0019). */
export const SyncSectionSchema = SectionInputSchema.extend({
  key: ElementKeySchema,
  /** Заметки новой секции — обычный текст, абзацы через пустую строку. */
  notes: z.string().max(20_000).optional(),
  /** Ключ секции, над которой поставить новую (ветка растёт вверх, как в карте развития). */
  near: ElementKeySchema.optional(),
});
export type SyncSection = z.infer<typeof SyncSectionSchema>;

export const SyncLinkSchema = z.object({ from: ElementKeySchema, to: ElementKeySchema });
export type SyncLink = z.infer<typeof SyncLinkSchema>;

/** Рамка темы: создаётся, если её нет; охватывает перечисленные секции. */
export const SyncFrameSchema = z.object({
  key: ElementKeySchema,
  title: z.string().trim().min(1).max(200),
  color: ColorNameSchema.optional(),
  contains: z.array(ElementKeySchema).min(1).max(500),
});
export type SyncFrame = z.infer<typeof SyncFrameSchema>;

export const SyncInputSchema = z.object({
  sections: z.array(SyncSectionSchema).max(500),
  links: z.array(SyncLinkSchema).max(1000).optional(),
  frames: z.array(SyncFrameSchema).max(100).optional(),
});
export type SyncInput = z.infer<typeof SyncInputSchema>;
