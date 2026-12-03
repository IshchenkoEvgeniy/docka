/**
 * Документы Markdown (ТЗ, раздел 6А; ADR 0014): библиотека с папками, экран документа,
 * редактор с живым просмотром поверх Y.Text.
 */
export { DocumentOverlays } from './DocumentOverlays';
export { useDocuments } from './useDocuments';
export { DOCUMENT_HOTKEYS } from './editor/documentHotkeys';
export { EntityDocumentLinks } from './links/EntityDocumentLinks';
export { createDocumentWithText } from './links/duplicateDocument';
export { storeProjectFile as storeDocumentFile } from './io/storeFile';
export { createDocumentBlock } from './board/createDocumentBlock';
export type { DocumentsSession } from './useDocuments';
export type { DocumentNavigation } from './screen/useDocumentLinks';
export { LazyDocumentScreen as DocumentScreen } from './screen/LazyDocumentScreen';
export { DocumentEditor } from './editor/DocumentEditor';
export { documentEditorClass } from './editor/editorClass';
export { documentExtensions } from './editor/documentExtensions';
export type { DocumentEditorOptions } from './editor/documentExtensions';
export { blockScope, scopeBypass } from './editor/blockScope';
export type { BlockScope, ScopeLocator, ScopeRange } from './editor/blockScope';
