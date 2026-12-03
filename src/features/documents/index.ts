/**
 * Документы Markdown (ТЗ, раздел 6А; ADR 0014): редактор с живым просмотром поверх Y.Text.
 */
export { DocumentEditor } from './editor/DocumentEditor';
export { documentEditorClass } from './editor/editorClass';
export { documentExtensions } from './editor/documentExtensions';
export type { DocumentEditorOptions } from './editor/documentExtensions';
export { blockScope, scopeBypass } from './editor/blockScope';
export type { BlockScope, ScopeLocator, ScopeRange } from './editor/blockScope';
