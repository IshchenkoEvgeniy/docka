import { useState } from 'react';
import { newLocalId } from '../localId';
import { useElementRuntime } from '../runtime';
import {
  SCHEME_ROOT,
  addChildPatch,
  addSiblingPatch,
  removeBranchPatch,
  schemeForest,
  type Scheme,
} from './scheme';

export interface SchemeActions {
  readonly selected: string;
  readonly renaming: string | null;
  readonly select: (id: string) => void;
  readonly addChild: (parentId: string) => void;
  readonly addSibling: (id: string) => void;
  readonly remove: (id: string) => void;
  readonly startRename: (id: string) => void;
  readonly commitRename: (id: string, text: string) => void;
  readonly cancelRename: () => void;
}

/**
 * Правка data после переименования: корень — название секции. Пустая только что созданная
 * мысль удаляется ('remove'), чтобы не оставаться мусором; null — менять нечего.
 */
function renamePatch(
  scheme: Scheme,
  title: string,
  id: string,
  text: string,
): Readonly<Record<string, unknown>> | 'remove' | null {
  const value = text.trim();
  if (id === SCHEME_ROOT)
    return value !== '' && value !== title ? { title: value.slice(0, 200) } : null;
  const before = scheme[id]?.text ?? '';
  if (value === '' && before === '') return 'remove';
  return value === before ? null : { scheme: { [id]: { text: value.slice(0, 500) } } };
}

/** Действия схемы: каждое — одна правка data, то есть одна транзакция и один шаг отмены. */
export function useSchemeActions(elementId: string, scheme: Scheme, title: string): SchemeActions {
  const runtime = useElementRuntime();
  const [selected, setSelected] = useState<string>(SCHEME_ROOT);
  const [renaming, setRenaming] = useState<string | null>(null);
  const update = (patch: Readonly<Record<string, unknown>>) => {
    runtime.updateData(elementId, patch);
  };
  const created = (id: string) => {
    setSelected(id);
    setRenaming(id);
  };
  const remove = (id: string) => {
    if (id === SCHEME_ROOT) return;
    const parentId = schemeForest(scheme).nodes.get(id)?.parentId ?? SCHEME_ROOT;
    update(removeBranchPatch(scheme, id));
    setSelected(parentId);
    setRenaming(null);
  };
  return {
    selected,
    renaming,
    select: setSelected,
    addChild: (parentId) => {
      const id = newLocalId();
      update(addChildPatch(scheme, parentId, id));
      created(id);
    },
    addSibling: (id) => {
      const next = newLocalId();
      update(
        id === SCHEME_ROOT ? addChildPatch(scheme, id, next) : addSiblingPatch(scheme, id, next),
      );
      created(next);
    },
    remove,
    startRename: setRenaming,
    commitRename: (id, text) => {
      setRenaming(null);
      const patch = renamePatch(scheme, title, id, text);
      if (patch === 'remove') remove(id);
      else if (patch !== null) update(patch);
    },
    cancelRename: () => {
      setRenaming(null);
    },
  };
}
