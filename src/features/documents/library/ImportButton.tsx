import { useState } from 'react';
import { t } from '../../../i18n';
import { Button, Menu } from '../../../ui';

/** «Импорт»: файлы .md (с картинками рядом) или папка целиком — хранилище Obsidian. */
export function ImportButton({ onImport }: { onImport: (folder: boolean) => void }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  return (
    <>
      <Button
        variant="ghost"
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          setAt({ x: box.left, y: box.bottom });
        }}
      >
        {t('documents.import.button')}
      </Button>
      {at !== null && (
        <Menu
          title={t('documents.import.button')}
          closeLabel={t('common.close')}
          position={at}
          onClose={() => {
            setAt(null);
          }}
          entries={[
            {
              kind: 'action',
              id: 'files',
              label: t('documents.import.files'),
              onSelect: () => {
                onImport(false);
              },
            },
            {
              kind: 'action',
              id: 'folder',
              label: t('documents.import.folder'),
              onSelect: () => {
                onImport(true);
              },
            },
          ]}
        />
      )}
    </>
  );
}
