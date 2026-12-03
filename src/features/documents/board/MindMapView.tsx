import { useState, type KeyboardEvent } from 'react';
import type * as Y from 'yjs';
import {
  addChildChange,
  addSiblingChange,
  addedNodeStart,
  removeNodeChange,
  renameNodeChange,
  type OutlineNode,
  type TextChange,
} from '../../../core';
import { applyTextChange } from '../../../data';
import { t } from '../../../i18n';
import { Button, cx } from '../../../ui';
import styles from './MindMap.module.css';

interface MapState {
  readonly selected: number | null;
  readonly renaming: number | null;
  readonly select: (from: number | null) => void;
  readonly rename: (from: number | null) => void;
  readonly commit: (node: OutlineNode, value: string) => void;
  readonly onKey: (event: KeyboardEvent, node: OutlineNode, root: boolean) => void;
}

function Label({ node, root, state }: { node: OutlineNode; root: boolean; state: MapState }) {
  const className = root ? styles.rootLabel : styles.label;
  if (state.renaming === node.from)
    return (
      <input
        className={styles.input}
        aria-label={t('documents.views.branchName')}
        defaultValue={node.text}
        autoFocus
        onFocus={(event) => {
          event.target.select();
        }}
        onBlur={(event) => {
          state.commit(node, event.target.value);
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter') event.currentTarget.blur();
          if (event.key === 'Escape') state.rename(null);
        }}
      />
    );
  return (
    <button
      type="button"
      className={cx(className, state.selected === node.from && styles.selected)}
      title={node.text}
      onClick={() => {
        state.select(node.from);
      }}
      onDoubleClick={() => {
        if (node.kind !== 'virtual') state.rename(node.from);
      }}
      onKeyDown={(event) => {
        state.onKey(event, node, root);
      }}
    >
      {node.text}
    </button>
  );
}

function Branch({ node, root, state }: { node: OutlineNode; root: boolean; state: MapState }) {
  return (
    <div className={styles.node}>
      <Label node={node} root={root} state={state} />
      {node.children.length > 0 && (
        <div className={styles.children}>
          {node.children.map((child) => (
            <div key={child.from} className={styles.branch}>
              <Branch node={child} root={false} state={state} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function find(node: OutlineNode, from: number | null): OutlineNode | null {
  if (from === null) return null;
  if (node.from === from) return node;
  for (const child of node.children) {
    const found = find(child, from);
    if (found !== null) return found;
  }
  return null;
}

/** Правки карты: точечные правки строк списка и выбор новой ветки для названия. */
function useMapState(
  text: Y.Text,
  tree: OutlineNode,
): MapState & {
  readonly add: (node: OutlineNode, child: boolean) => void;
  readonly remove: (node: OutlineNode) => void;
} {
  const [selected, select] = useState<number | null>(null);
  const [renaming, rename] = useState<number | null>(null);
  const run = (change: TextChange | null) => {
    if (change !== null) applyTextChange(text, change);
  };
  const add = (node: OutlineNode, child: boolean) => {
    const value = t('documents.views.newBranch');
    const change =
      child || node.from === tree.from
        ? addChildChange(node, value)
        : addSiblingChange(node, value);
    if (change === null) return;
    run(change);
    select(addedNodeStart(change));
    rename(addedNodeStart(change));
  };
  const remove = (node: OutlineNode) => {
    if (node.from === tree.from) return;
    run(removeNodeChange(text.toJSON(), node));
    select(null);
  };
  return {
    selected,
    renaming,
    select,
    rename,
    add,
    remove,
    commit: (node, value) => {
      if (value.trim() !== '' && value !== node.text) run(renameNodeChange(node, value));
      rename(null);
    },
    onKey: (event, node, root) => {
      const actions: Record<string, () => void> = {
        Tab: () => {
          add(node, true);
        },
        Enter: () => {
          add(node, root);
        },
        F2: () => {
          if (node.kind !== 'virtual') rename(node.from);
        },
        Delete: () => {
          remove(node);
        },
      };
      const action = actions[event.key];
      if (action === undefined) return;
      // Клавиши карты не доходят до доски: Delete иначе удалил бы саму карточку.
      event.preventDefault();
      event.stopPropagation();
      action();
    },
  };
}

/**
 * Вид «майнд-карта»: вложенный список блока деревом вправо (ТЗ, раздел 6А). Ветки
 * добавляются, переименовываются и удаляются прямо на карте — это правки строк списка.
 */
export function MindMapView({ tree, text }: { tree: OutlineNode; text: Y.Text }) {
  const state = useMapState(text, tree);
  const current = find(tree, state.selected);
  const isRoot = current?.from === tree.from;
  return (
    <div className={styles.view}>
      <Branch node={tree} root state={state} />
      {current !== null && state.renaming === null && (
        <div className={styles.actions} role="toolbar" aria-label={t('documents.views.mapActions')}>
          <Button
            onClick={() => {
              state.add(current, true);
            }}
          >
            {t('documents.views.addChild')}
          </Button>
          <Button
            disabled={isRoot}
            onClick={() => {
              state.add(current, false);
            }}
          >
            {t('documents.views.addSibling')}
          </Button>
          <Button
            disabled={current.kind === 'virtual'}
            onClick={() => {
              state.rename(current.from);
            }}
          >
            {t('documents.views.renameBranch')}
          </Button>
          <Button
            disabled={isRoot}
            onClick={() => {
              state.remove(current);
            }}
          >
            {t('documents.views.removeBranch')}
          </Button>
        </div>
      )}
    </div>
  );
}
