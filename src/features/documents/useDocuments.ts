import { useEffect, useMemo, useState } from 'react';
import { blockIdFrom, type CommandEnvironment, type DocumentId } from '../../core';
import type { OpenProject } from '../../data';
import { t } from '../../i18n';
import { createLibraryActions, type LibraryActions } from './library/libraryActions';
import { useDocumentLibrary, type DocumentLibraryData } from './library/useDocumentLibrary';
import { createDocumentDirectory, type ProjectDocumentDirectory } from './links/documentDirectory';
import { createDocumentIndex, type DocumentIndex } from './links/documentIndex';
import { createDocumentPlacements, type DocumentPlacements } from './links/placements';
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
  /** Который по счёту раздел с таким названием (с нуля). */
  readonly index: number;
}

/** Документы открытого проекта: библиотека, команды, сообщения, переход к разделу. */
export interface DocumentsSession {
  readonly project: OpenProject;
  readonly library: DocumentLibraryData;
  readonly actions: LibraryActions;
  /** Ссылки, теги и задачи всех документов — для «Ссылаются сюда» и фильтра по тегу. */
  readonly index: DocumentIndex;
  /** Документы для карточек на досках: название и начало текста. */
  readonly directory: ProjectDocumentDirectory;
  /** «На доску» из библиотеки: карточки забирает открытая доска. */
  readonly placements: DocumentPlacements;
  readonly notice: DocumentNotice | null;
  /** Сообщение внизу экрана (ошибка сохранения файла и т. п.). */
  readonly notify: (message: string) => void;
  /** Новая метка блока `^id`. */
  readonly newBlockId: () => string;
  readonly anchor: DocumentAnchor | null;
  readonly setAnchor: (anchor: DocumentAnchor | null) => void;
  /** После переименования: старые ссылки работают, по кнопке — переписать их на новое название. */
  readonly offerRewrite: (previous: string, next: string) => void;
}

/** Сообщение внизу экрана, которое само скрывается. */
function useNotice() {
  const [notice, setNotice] = useState<DocumentNotice | null>(null);
  useEffect(() => {
    if (notice === null) return undefined;
    const timer = setTimeout(() => {
      setNotice(null);
    }, NOTICE_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [notice]);
  return [notice, setNotice] as const;
}

/** Каталог документов для карточек: живёт, пока открыт проект. */
function useDirectory(project: OpenProject, library: DocumentLibraryData) {
  const directory = useMemo(() => createDocumentDirectory(project), [project]);
  useEffect(() => {
    directory.setLibrary(library);
  }, [directory, library]);
  useEffect(
    () => () => {
      directory.dispose();
    },
    [directory],
  );
  return directory;
}

/** «Документ переименован…» с кнопкой «Обновить ссылки» и итогом. */
function rewriteOffer(
  project: OpenProject,
  library: DocumentLibraryData,
  setNotice: (notice: DocumentNotice | null) => void,
) {
  return (previous: string, next: string) => {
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
}

export function useDocuments(
  project: OpenProject,
  environment: CommandEnvironment,
): DocumentsSession {
  const projectDoc = project.projectDoc.doc;
  const library = useDocumentLibrary(projectDoc);
  const [notice, setNotice] = useNotice();
  const [anchor, setAnchor] = useState<DocumentAnchor | null>(null);
  const index = useMemo(() => createDocumentIndex(project), [project]);
  const directory = useDirectory(project, library);
  const [placements] = useState(createDocumentPlacements);
  const actions = useMemo(
    () =>
      createLibraryActions(projectDoc, environment, (message) => {
        setNotice({ message });
      }),
    [projectDoc, environment, setNotice],
  );
  return {
    project,
    library,
    actions,
    index,
    directory,
    placements,
    notice,
    notify: (message) => {
      setNotice({ message });
    },
    newBlockId: () => blockIdFrom(environment.ids.next()),
    anchor,
    setAnchor,
    offerRewrite: rewriteOffer(project, library, setNotice),
  };
}
