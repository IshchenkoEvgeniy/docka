import { useState } from 'react';
import { CONTROL_ATTRIBUTE } from '../../canvas';
import { t } from '../../i18n';
import { Icon, Menu, type MenuEntry } from '../../ui';
import styles from './Table.module.css';

const control = { [CONTROL_ATTRIBUTE]: '' };

interface OpenMenu {
  readonly position: { readonly x: number; readonly y: number };
  readonly entries: readonly MenuEntry[];
}

/** Кнопка «⋯» строки или столбца; пункты собираются при открытии. */
export function MenuButton({
  label,
  entries,
}: {
  readonly label: string;
  readonly entries: () => readonly MenuEntry[];
}) {
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  return (
    <>
      <button
        {...control}
        type="button"
        className={styles.menuButton}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={menu !== null}
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          setMenu({ position: { x: box.left, y: box.bottom }, entries: entries() });
        }}
      >
        <Icon name="more" size={14} />
      </button>
      {menu !== null && (
        <Menu
          title={label}
          closeLabel={t('common.close')}
          entries={menu.entries}
          position={menu.position}
          onClose={() => {
            setMenu(null);
          }}
        />
      )}
    </>
  );
}
