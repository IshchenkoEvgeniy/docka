import type { Board, BoardId } from '../../core';
import type { OpenProject } from '../../data';
import { t } from '../../i18n';
import { Button } from '../../ui';
import { Breadcrumbs } from './Breadcrumbs';
import { BackButton, BoardsButton, FavoriteButton, SearchButtons, pathTo } from './ProjectParts';
import { SyncStatus } from './SyncStatus';
import styles from './Project.module.css';

/** Шапка открытой доски: дерево, «← Доски», крошки, поиск, сущности, синхронизация. */
export function BoardHeader(props: {
  readonly board: Board;
  readonly boards: readonly Board[];
  readonly folder: string;
  readonly project: OpenProject;
  readonly treeOpen: boolean;
  readonly onToggleTree: () => void;
  readonly onOpen: (id: BoardId) => void;
  readonly onRename: (id: BoardId) => void;
  readonly onSearch: () => void;
  readonly onLibrary: () => void;
  readonly onDocuments: () => void;
}) {
  const { board, boards, folder, project } = props;
  return (
    <header className={styles.header}>
      <Button
        variant="ghost"
        pressed={props.treeOpen}
        aria-label={t('project.tree.title')}
        title={t('project.tree.title')}
        onClick={props.onToggleTree}
      >
        {'☰'}
      </Button>
      <BoardsButton />
      <Breadcrumbs
        path={pathTo(board, boards)}
        onOpen={props.onOpen}
        onRename={() => {
          props.onRename(board.id);
        }}
      />
      <SearchButtons
        onSearch={props.onSearch}
        onLibrary={props.onLibrary}
        onDocuments={props.onDocuments}
      />
      <SyncStatus folder={folder} />
      <FavoriteButton project={project} folder={folder} board={board} />
    </header>
  );
}

/** Шапка экрана досок проекта: назад, название, поиск, сущности, документы, синхронизация. */
export function GalleryHeader(props: {
  readonly name: string;
  readonly folder: string;
  readonly onSearch: () => void;
  readonly onLibrary: () => void;
  readonly onDocuments: () => void;
}) {
  return (
    <header className={styles.header}>
      <BackButton />
      <h1 className={styles.projectTitle}>{props.name}</h1>
      <SearchButtons
        onSearch={props.onSearch}
        onLibrary={props.onLibrary}
        onDocuments={props.onDocuments}
      />
      <SyncStatus folder={props.folder} />
    </header>
  );
}
