import type { EditorView } from '@codemirror/view';
import { useState } from 'react';
import { t } from '../../../i18n';
import { Menu } from '../../../ui';
import type { DocumentsSession } from '../useDocuments';
import { DocumentHeaderAction } from './DocumentHeaderAction';
import { placeBlockAtCursor, spreadSections } from './placeBlock';

interface PlaceMenuProps {
  readonly view: EditorView | null;
  readonly session: DocumentsSession;
  readonly placeBlock: (blockId: string) => void;
  readonly spread: (blockIds: readonly string[]) => void;
}

/** «На доску»: блок под курсором или все разделы верхнего уровня сеткой (ТЗ, раздел 6А). */
export function PlaceMenu({ view, session, placeBlock, spread }: PlaceMenuProps) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  return (
    <>
      <DocumentHeaderAction
        label={t('documents.block.place')}
        icon="board"
        disabled={view === null}
        title={t('documents.block.placeHint')}
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          setAt({ x: box.left, y: box.bottom });
        }}
      />
      {at !== null && view !== null && (
        <Menu
          title={t('documents.block.place')}
          closeLabel={t('common.close')}
          position={at}
          onClose={() => {
            setAt(null);
          }}
          entries={[
            {
              kind: 'action',
              id: 'block',
              label: t('documents.block.current'),
              onSelect: () => {
                placeBlockAtCursor(view, session, placeBlock);
              },
            },
            {
              kind: 'action',
              id: 'sections',
              label: t('documents.block.sections'),
              onSelect: () => {
                spreadSections(view, session, spread);
              },
            },
          ]}
        />
      )}
    </>
  );
}
