import { useState } from 'react';
import type { DocumentFolder, DocumentFolderId, DocumentId, MarkdownDocument } from '../../../core';
import type { MenuEntry } from '../../../ui';
import type { LibraryActions } from './libraryActions';
import { documentMenu, folderMenu, moveMenu, documentLabel } from './libraryMenus';
import { folderOptions } from './libraryModel';

interface Point {
  readonly x: number;
  readonly y: number;
}

export interface LibraryMenu {
  readonly title: string;
  readonly entries: readonly MenuEntry[];
  readonly position: Point;
}

export type LibraryDialog =
  | { readonly kind: 'newFolder'; readonly parentId: DocumentFolderId | null }
  | { readonly kind: 'renameDocument'; readonly document: MarkdownDocument }
  | { readonly kind: 'renameFolder'; readonly folder: DocumentFolder }
  | { readonly kind: 'icon'; readonly target: IconTarget };

/** Чей значок меняется. */
export type IconTarget =
  | { readonly kind: 'document'; readonly document: MarkdownDocument }
  | { readonly kind: 'folder'; readonly folder: DocumentFolder };

interface PopupContext {
  readonly folders: readonly DocumentFolder[];
  readonly actions: LibraryActions;
  readonly open: (documentId: DocumentId) => void;
  readonly place: ((documentId: DocumentId) => void) | null;
  readonly expand: (folderId: DocumentFolderId) => void;
  /** Удаление документа: с подтверждением, если он лежит на досках. */
  readonly remove: (document: MarkdownDocument) => void;
  readonly duplicate: (document: MarkdownDocument) => void;
  readonly exportFile: (document: MarkdownDocument) => void;
}

interface PopupSetters {
  readonly showMenu: (menu: LibraryMenu) => void;
  readonly showDialog: (dialog: LibraryDialog) => void;
}

function documentEntries(
  document: MarkdownDocument,
  at: Point,
  context: PopupContext,
  setters: PopupSetters,
): MenuEntry[] {
  const { actions } = context;
  const { place } = context;
  return documentMenu({
    open: () => {
      context.open(document.id);
    },
    place:
      place === null
        ? null
        : () => {
            place(document.id);
          },
    rename: () => {
      setters.showDialog({ kind: 'renameDocument', document });
    },
    icon: () => {
      setters.showDialog({ kind: 'icon', target: { kind: 'document', document } });
    },
    move: () => {
      const pick = (folderId: DocumentFolderId | null) =>
        actions.run({ kind: 'moveDocument', documentId: document.id, folderId });
      const entries = moveMenu(folderOptions(context.folders), document.folderId, pick);
      setters.showMenu({ title: documentLabel(document), position: at, entries });
    },
    remove: () => {
      context.remove(document);
    },
    duplicate: () => {
      context.duplicate(document);
    },
    exportFile: () => {
      context.exportFile(document);
    },
  });
}

function folderEntries(
  folder: DocumentFolder,
  at: Point,
  context: PopupContext,
  setters: PopupSetters,
): MenuEntry[] {
  const { actions } = context;
  return folderMenu({
    newDocument: () => {
      context.expand(folder.id);
      const id = actions.createDocument(folder.id);
      if (id !== null) context.open(id);
    },
    newFolder: () => {
      setters.showDialog({ kind: 'newFolder', parentId: folder.id });
    },
    rename: () => {
      setters.showDialog({ kind: 'renameFolder', folder });
    },
    icon: () => {
      setters.showDialog({ kind: 'icon', target: { kind: 'folder', folder } });
    },
    move: () => {
      const pick = (parentId: DocumentFolderId | null) =>
        actions.run({ kind: 'moveDocumentFolder', folderId: folder.id, parentId });
      const entries = moveMenu(folderOptions(context.folders, folder.id), folder.parentId, pick);
      setters.showMenu({ title: folder.name, position: at, entries });
    },
    remove: () => {
      actions.run({ kind: 'deleteDocumentFolder', folderId: folder.id });
    },
  });
}

/** Меню «⋯», меню «Переместить в…» и окна названий библиотеки документов. */
export function useLibraryPopups(context: PopupContext) {
  const [menu, setMenu] = useState<LibraryMenu | null>(null);
  const [dialog, setDialog] = useState<LibraryDialog | null>(null);
  const setters: PopupSetters = { showMenu: setMenu, showDialog: setDialog };
  return {
    menu,
    setMenu,
    dialog,
    setDialog,
    documentMenuAt: (document: MarkdownDocument, at: Point) => {
      const entries = documentEntries(document, at, context, setters);
      setMenu({ title: documentLabel(document), position: at, entries });
    },
    folderMenuAt: (folder: DocumentFolder, at: Point) => {
      setMenu({
        title: folder.name,
        position: at,
        entries: folderEntries(folder, at, context, setters),
      });
    },
  };
}
