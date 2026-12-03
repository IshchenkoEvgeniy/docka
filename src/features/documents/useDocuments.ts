import { useEffect, useMemo, useState } from 'react';
import type { CommandEnvironment, DocumentId } from '../../core';
import type { OpenProject } from '../../data';
import { t } from '../../i18n';
import { createLibraryActions, type LibraryActions } from './library/libraryActions';
import { useDocumentLibrary, type DocumentLibraryData } from './library/useDocumentLibrary';
import { createDocumentIndex, type DocumentIndex } from './links/documentIndex';
import { rewriteEverywhere } from './links/rewriteEverywhere';

const NOTICE_MS = 6000;

/** Сообщение внизу экрана; с кнопкой — например, «Обновить ссылки». */
export interface DocumentNotice {
  readonly message: string;
  readonly action?: { readonly label: string; readonly run: () => void };
}

/** Раздел, к которому перейти после открытия документа (ссылка `[[Документ#Раздел]]`). */
export interface DocumentAnchor {
  readonly documentId: DocumentId;
  readonly heading: string;
}

/** Документы открытого проекта: библиотека, команды, сообщения, переход к разделу. */
export interface DocumentsSession {
  readonly project: OpenProject;
  readonly library: DocumentLibraryData;
  readonly actions: LibraryActions;
  /** Ссылки, теги и задачи всех документов — для «Ссылаются сюда» и фильтра по тегу. */
  readonly index: DocumentIndex;
  readonly notice: DocumentNotice | null;
  /** Сообщение внизу экрана (ошибка сохранения файла и т. п.). */
  readonly notify: (message: string) => void;
  readonly anchor: DocumentAnchor | null;
  readonly setAnchor: (anchor: DocumentAnchor | null) => void;
  /** После переименования: старые ссылки работают, по кнопке — переписать их на новое название. */
  readonly offerRewrite: (previous: string, next: string) => void;
}

export function useDocuments(
  project: OpenProject,
  environment: CommandEnvironment,
): DocumentsSession {
  const projectDoc = project.projectDoc.doc;
  const library = useDocumentLibrary(projectDoc);
  const [notice, setNotice] = useState<DocumentNotice | null>(null);
  const [anchor, setAnchor] = useState<DocumentAnchor | null>(null);
  const index = useMemo(() => createDocumentIndex(project), [project]);
  const actions = useMemo(
    () =>
      createLibraryActions(projectDoc, environment, (message) => {
        setNotice({ message });
      }),
    [projectDoc, environment],
  );
  useEffect(() => {
    if (notice === null) return undefined;
    const timer = setTimeout(() => {
      setNotice(null);
    }, NOTICE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [notice]);
  const offerRewrite = (previous: string, next: string) => {
    const run = () => {
      setNotice(null);
      rewriteEverywhere(project, library, previous, next).then(
        (count) => {
          setNotice({ message: t('documents.links.rewritten', { count }) });
        },
        (error: unknown) => {
          console.error('Ссылки не обновились', error);
          setNotice({ message: t('documents.links.rewriteFailed', { error: String(error) }) });
        },
      );
    };
    setNotice({
      message: t('documents.links.renamed'),
      action: { label: t('documents.links.rewrite'), run },
    });
  };
  const notify = (message: string) => {
    setNotice({ message });
  };
  return { project, library, actions, index, notice, notify, anchor, setAnchor, offerRewrite };
}
