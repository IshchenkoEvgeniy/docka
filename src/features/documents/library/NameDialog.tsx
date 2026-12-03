import { useState, type SyntheticEvent } from 'react';
import { t } from '../../../i18n';
import { Button, Dialog, TextField } from '../../../ui';
import styles from './Library.module.css';

interface NameDialogProps {
  readonly title: string;
  readonly label: string;
  readonly initial: string;
  /** Возвращает текст ошибки или null — тогда окно закрывается. */
  readonly onSave: (name: string) => string | null;
  readonly onClose: () => void;
}

/** Название документа или папки: создание и переименование. */
export function NameDialog({ title, label, initial, onSave, onClose }: NameDialogProps) {
  const [value, setValue] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    const failure = onSave(value.trim());
    if (failure === null) onClose();
    else setError(failure);
  };
  return (
    <Dialog title={title} closeLabel={t('common.cancel')} onClose={onClose}>
      <form className={styles.form} onSubmit={submit}>
        <TextField
          label={label}
          value={value}
          error={error}
          autoFocus
          maxLength={200}
          onFocus={(event) => {
            event.target.select();
          }}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
        />
        <Button type="submit" variant="primary" disabled={value.trim() === ''}>
          {t('common.save')}
        </Button>
      </form>
    </Dialog>
  );
}
