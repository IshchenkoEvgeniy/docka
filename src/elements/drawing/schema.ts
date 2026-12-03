import { z } from 'zod';
import { ColorNameSchema } from '../../core';

/** Стёртый участок штриха: индексы точек от и до включительно (ADR 0015). */
const RangeSchema = z.tuple([z.number().int().min(0), z.number().int().min(0)]);
export type ErasedRange = z.infer<typeof RangeSchema>;

const MAX_POINTS = 20_000;

export const StrokeSchema = z.object({
  /** [x0, y0, x1, y1, …] в координатах рисунка; не меняется после создания. */
  points: z
    .array(z.number())
    .min(2)
    .max(MAX_POINTS * 2)
    .refine((points) => points.length % 2 === 0),
  color: ColorNameSchema,
  width: z.number().positive().max(1000),
  order: z.number(),
  /** Объединение стёртых участков с разных устройств. */
  erased: z.record(z.string(), RangeSchema),
});
export type Stroke = z.infer<typeof StrokeSchema>;

const RectSchema = z.object({
  x: z.number(),
  y: z.number(),
  width: z.number().positive(),
  height: z.number().positive(),
});
export type DrawingFrame = z.infer<typeof RectSchema>;

export const DrawingDataSchema = z.object({
  /** Прямоугольник пространства рисунка, растянутый на рамку элемента. */
  frame: RectSchema,
  strokes: z.record(z.string(), StrokeSchema),
});
export type DrawingData = z.infer<typeof DrawingDataSchema>;
