import { t } from '../../i18n';
import { defineElement } from '../defineElement';
import { DocumentCard } from './DocumentCard';

/** Виды, которые уже умеет карточка блока (майнд-карта и колонки — следующие шаги). */
const BLOCK_VIEWS = ['text', 'checklist', 'table'] as const;
import {
  DOCUMENT_ELEMENT_TYPE,
  DocumentElementDataSchema,
  type DocumentElementData,
} from './schema';

/** Карточка документа Markdown: текст общий, место, размер и вид — у размещения (ADR 0014). */
export const documentCard = defineElement<DocumentElementData>({
  type: DOCUMENT_ELEMENT_TYPE,
  label: () => t('elementTypes.document'),
  dataSchema: DocumentElementDataSchema,
  defaultSize: { width: 280, height: 200 },
  minSize: { width: 160, height: 80 },
  resize: 'both',
  richText: false,
  activate: 'open',
  createData: () => DocumentElementDataSchema.parse({ documentId: '00000000' }),
  View: DocumentCard,
  // Название и текст живут в документе; в простой текст и поиск их отдаёт сам документ.
  toPlainText: () => '',
  toMarkdown: (data, _rich, context) => context.document(data.documentId, data.blockId),
  target: (data) => ({ kind: 'document', id: data.documentId }),
  // Вид выбирается только у карточки блока: документ целиком показывается текстом.
  menuActions: (data) =>
    data.blockId === null
      ? []
      : BLOCK_VIEWS.map((view) => ({
          id: `view-${view}`,
          label: t(`elements.document.views.${view}`),
          checked: data.view === view,
          changes: { view },
        })),
});
