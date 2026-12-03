import { useState, type SyntheticEvent } from 'react';
import { normalizeLibraryIcon } from '../../../core';
import { t } from '../../../i18n';
import { Button, Dialog, TextField } from '../../../ui';
import styles from './Library.module.css';

/** Готовые значки под игры и программы: мир, персонажи, механики, код, задачи. */
const PRESET_ICONS = (
  '📁 📂 🗂️ 📄 📝 📜 📘 📕 🌍 🏰 🏠 🌲 ⛰️ 🌊 🗺️ 🧭 🧙 🧝 🐉 👤 👥 🤖 👾 🎭 ⚔️ 🛡️ 🗡️ 🏹 ' +
  '🧪 💎 💰 🔑 🎮 🎲 🧩 🏆 ⭐ ❤️ ⚡ 🔥 💡 🎯 ⚙️ 🔧 💻 🧱 🐞 ✅ 📌 📅 🎨 🎵 🎬 📷 🔒 ❓'
).split(' ');

interface IconDialogProps {
  readonly name: string;
  readonly current: string | undefined;
  /** Ставит значок (пустая строка — обычный); возвращает ошибку или null. */
  readonly onSave: (icon: string) => string | null;
  readonly onClose: () => void;
}

/** Выбор значка документа или папки: готовые эмодзи или свой символ. */
export function IconDialog({ name, current, onSave, onClose }: IconDialogProps) {
  const [custom, setCustom] = useState(current ?? '');
  const [error, setError] = useState<string | null>(null);
  const save = (icon: string) => {
    const failure = onSave(icon);
    if (failure === null) onClose();
    else setError(failure);
  };
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    save(normalizeLibraryIcon(custom));
  };
  return (
    <Dialog
      title={t('documents.icon.title', { name })}
      closeLabel={t('common.cancel')}
      onClose={onClose}
    >
      <div className={styles.iconGrid} role="group" aria-label={t('documents.icon.presets')}>
        {PRESET_ICONS.map((icon) => (
          <button
            key={icon}
            type="button"
            className={icon === current ? styles.iconChoiceActive : styles.iconChoice}
            aria-label={t('documents.icon.pick', { icon })}
            aria-pressed={icon === current}
            onClick={() => {
              save(icon);
            }}
          >
            {icon}
          </button>
        ))}
      </div>
      <form className={styles.form} onSubmit={submit}>
        <TextField
          label={t('documents.icon.custom')}
          value={custom}
          error={error}
          maxLength={32}
          onChange={(event) => {
            setCustom(event.target.value);
            setError(null);
          }}
        />
        <div className={styles.dialogActions}>
          <Button type="submit" variant="primary" disabled={normalizeLibraryIcon(custom) === ''}>
            {t('documents.icon.apply')}
          </Button>
          <Button
            onClick={() => {
              save('');
            }}
          >
            {t('documents.icon.remove')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
