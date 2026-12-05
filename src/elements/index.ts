/**
 * Типы элементов доски: по папке на тип, регистрация в registry.ts. Импорт извне — только через index.ts папки элемента.
 */
export {
  definitionFor,
  definitionForFile,
  draftFromPastedText,
  elementTypes,
  isKnownType,
} from './registry';
export type {
  ElementData,
  ElementDraft,
  StoredFile,
  ElementDefinition,
  ElementMenuAction,
  ElementViewProps,
  ElementLinks,
  LinkedElement,
  ElementPanelProps,
  PanelContext,
  MarkdownContext,
  OpenTarget,
  RegisteredElement,
} from './types';
export { ElementRuntimeContext } from './runtime';
export type {
  BoardDirectory,
  BoardEntry,
  DocumentBlockProps,
  DocumentDirectory,
  DocumentEntry,
  ElementRuntime,
  DrawingPreview,
  LinkedBoardPreviewProps,
} from './runtime';
export { RichTextView, TEXT_EDIT_ORIGIN, TextEditor } from './text';
export type { TextEditorHost } from './text';
export { useAsset, useAssetIn } from './image';
export { compareInColumn } from './column';
export {
  compareElementLayers,
  elementVisualRect,
  encloses,
  endpointInRegion,
  withRegionContents,
} from './regions';
export * from './entity';
export * from './document';
export * from './drawing';
export * from './section';
export { frame } from './frame';
