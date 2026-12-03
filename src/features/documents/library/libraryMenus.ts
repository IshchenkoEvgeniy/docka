import type { DocumentFolder, DocumentFolderId, MarkdownDocument } from '../../../core';
import { t } from '../../../i18n';
import type { MenuEntry } from '../../../ui';
import type { FolderOption } from './libraryModel';

/** Пункты меню «⋯» библиотеки документов. */

export interface DocumentMenuHandlers {
  readonly open: () => void;
  /** «На доску»; null — доска не открыта. */
  readonly place: (() => void) | null;
  readonly rename: () => void;
  /** Свой значок в библиотеке (ADR 0016). */
  readonly icon: () => void;
  readonly move: () => void;
  readonly remove: () => void;
  /** Независимая копия; у папки нет. */
  readonly duplicate?: () => void;
  /** Экспорт в .md; у папки нет. */
  readonly exportFile?: () => void;
}

export function documentMenu(handlers: DocumentMenuHandlers): MenuEntry[] {
  const place: MenuEntry[] =
    handlers.place === null
      ? []
      : [
          {
            kind: 'action',
            id: 'place',
            label: t('documents.menu.place'),
            onSelect: handlers.place,
          },
        ];
  return [
    { kind: 'action', id: 'open', label: t('documents.menu.open'), onSelect: handlers.open },
    ...place,
    { kind: 'action', id: 'rename', label: t('documents.menu.rename'), onSelect: handlers.rename },
    { kind: 'action', id: 'icon', label: t('documents.menu.icon'), onSelect: handlers.icon },
    { kind: 'action', id: 'move', label: t('documents.menu.move'), onSelect: handlers.move },
    ...(handlers.exportFile === undefined
      ? []
      : [
          {
            kind: 'action' as const,
            id: 'export',
            label: t('documents.menu.export'),
            onSelect: handlers.exportFile,
          },
        ]),
    ...(handlers.duplicate === undefined
      ? []
      : [
          {
            kind: 'action' as const,
            id: 'duplicate',
            label: t('documents.menu.duplicate'),
            onSelect: handlers.duplicate,
          },
        ]),
    { kind: 'separator', id: 'danger' },
    {
      kind: 'action',
      id: 'delete',
      label: t('documents.menu.delete'),
      danger: true,
      onSelect: handlers.remove,
    },
  ];
}

export interface FolderMenuHandlers extends Omit<DocumentMenuHandlers, 'open' | 'place'> {
  readonly newDocument: () => void;
  readonly newFolder: () => void;
}

export function folderMenu(handlers: FolderMenuHandlers): MenuEntry[] {
  return [
    {
      kind: 'action',
      id: 'new-document',
      label: t('documents.menu.newDocumentHere'),
      onSelect: handlers.newDocument,
    },
    {
      kind: 'action',
      id: 'new-folder',
      label: t('documents.menu.newFolderHere'),
      onSelect: handlers.newFolder,
    },
    { kind: 'separator', id: 'edit' },
    { kind: 'action', id: 'rename', label: t('documents.menu.rename'), onSelect: handlers.rename },
    { kind: 'action', id: 'icon', label: t('documents.menu.icon'), onSelect: handlers.icon },
    { kind: 'action', id: 'move', label: t('documents.menu.move'), onSelect: handlers.move },
    { kind: 'separator', id: 'danger' },
    {
      kind: 'action',
      id: 'delete',
      label: t('documents.menu.delete'),
      danger: true,
      onSelect: handlers.remove,
    },
  ];
}

/** Куда перенести: корень и папки; текущее место недоступно. */
export function moveMenu(
  options: readonly FolderOption[],
  current: DocumentFolderId | null,
  onPick: (folderId: DocumentFolderId | null) => void,
): MenuEntry[] {
  return [
    { kind: 'heading', id: 'heading', label: t('documents.library.moveTitle') },
    ...options.map((option): MenuEntry => ({
      kind: 'action',
      id: option.id ?? 'root',
      label: option.id === null ? t('documents.library.root') : option.path.join(' / '),
      disabled: option.id === current,
      onSelect: () => {
        onPick(option.id);
      },
    })),
  ];
}

/** Название для показа: пустое — «Без названия». */
export function documentLabel(document: Pick<MarkdownDocument, 'title'>): string {
  return document.title.trim() === '' ? t('documents.untitled') : document.title;
}

export function folderLabel(folder: Pick<DocumentFolder, 'name'>): string {
  return folder.name;
}
