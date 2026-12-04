import { EditorView } from '@codemirror/view';
import { useState } from 'react';
import type * as Y from 'yjs';
import { documentBlockEdit, type DocumentBlockEdit } from '../../../core';
import { t } from '../../../i18n';
import { Menu, type MenuEntry } from '../../../ui';
import type { DocumentsSession } from '../useDocuments';
import { DocumentHeaderAction } from './DocumentHeaderAction';
import { placeBlockAtCursor } from './placeBlock';

const commands = ['up', 'down', 'duplicate'] as const;

interface BlockMenuProps {
  readonly view: EditorView | null;
  readonly session: DocumentsSession;
  readonly undoManager: Y.UndoManager | null;
  readonly place: ((blockId: string) => void) | null;
}

export function BlockMenu({ view, session, undoManager, place }: BlockMenuProps) {
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const edit = (action: DocumentBlockEdit) => {
    if (view === null || view.state.readOnly) return;
    const change = documentBlockEdit(
      view.state.doc.toString(),
      view.state.selection.main.head,
      action,
    );
    if (change === null) return;
    undoManager?.stopCapturing();
    view.dispatch({
      changes: change,
      selection: { anchor: change.cursor },
      effects: EditorView.scrollIntoView(change.cursor, { y: 'nearest' }),
      userEvent: 'input.block',
    });
    undoManager?.stopCapturing();
    view.focus();
  };
  const entries: MenuEntry[] = [];
  if (anchor !== null && view !== null) {
    const text = view.state.doc.toString();
    const position = view.state.selection.main.head;
    for (const action of commands) {
      entries.push({
        kind: 'action',
        id: action,
        label: t(`documents.block.${action}`),
        disabled: documentBlockEdit(text, position, action) === null,
        onSelect: () => {
          edit(action);
        },
      });
    }
    if (place !== null)
      entries.push({
        kind: 'action',
        id: 'place',
        label: t('documents.block.current'),
        onSelect: () => {
          placeBlockAtCursor(view, session, place);
        },
      });
  }
  return (
    <>
      <DocumentHeaderAction
        label={t('documents.block.actions')}
        icon="more"
        disabled={view === null}
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          setAnchor({ x: rect.left, y: rect.bottom });
        }}
      />
      {anchor !== null && entries.length > 0 && (
        <Menu
          title={t('documents.block.actions')}
          closeLabel={t('common.close')}
          entries={entries}
          position={anchor}
          onClose={() => {
            setAnchor(null);
          }}
        />
      )}
    </>
  );
}
