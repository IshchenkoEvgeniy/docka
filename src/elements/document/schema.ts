import { z } from 'zod';
import { DocumentIdSchema } from '../../core';

/** Тип элемента — карточка документа Markdown (ADR 0014). */
export const DOCUMENT_ELEMENT_TYPE = 'document';

/** Вид карточки блока документа (ТЗ, раздел 6А). У документа целиком — только «текст». */
export const DOCUMENT_VIEWS = ['text', 'checklist', 'table', 'mindmap', 'columns'] as const;
export type DocumentView = (typeof DOCUMENT_VIEWS)[number];

/** На доске — только ссылка на документ (и блок в нём) и вид; текст общий, как у сущностей. */
export const DocumentElementDataSchema = z.object({
  documentId: DocumentIdSchema,
  /** Метка блока `^id` без «^»; null — документ целиком. */
  blockId: z
    .string()
    .regex(/^[A-Za-z0-9-]{1,64}$/)
    .nullable()
    .default(null),
  view: z.enum(DOCUMENT_VIEWS).default('text'),
});
export type DocumentElementData = z.infer<typeof DocumentElementDataSchema>;
