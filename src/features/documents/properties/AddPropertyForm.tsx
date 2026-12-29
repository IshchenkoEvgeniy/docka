import { useState, type SyntheticEvent } from 'react';
import type { PropertyKind, PropertyValue } from '../../../core';
import { t } from '../../../i18n';
import { Button } from '../../../ui';
import styles from './Properties.module.css';

const KINDS: readonly PropertyKind[] = ['text', 'number', 'boolean', 'date', 'list', 'link'];

/** Сегодня по местному времени: по UTC ночью получилось бы вчера. */
function localToday(): string {
  const now = new Date();
  const pad = (part: number) => String(part).padStart(2, '0');
  return `${String(now.getFullYear())}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Пустое значение нового свойства выбранного вида. */
function emptyValue(kind: PropertyKind): PropertyValue {
  switch (kind) {
    case 'number':
      return { kind, value: 0 };
    case 'boolean':
      return { kind, value: false };
    case 'date':
      return { kind, value: localToday() };
    case 'list':
      return { kind, value: [] };
    case 'link':
    case 'text':
      return { kind, value: '' };
  }
}

interface AddPropertyFormProps {
  readonly taken: ReadonlySet<string>;
  readonly onAdd: (key: string, value: PropertyValue) => void;
  readonly onCancel: () => void;
}

/** Новое свойство: название и вид значения. */
export function AddPropertyForm({ taken, onAdd, onCancel }: AddPropertyFormProps) {
  const [name, setName] = useState('');
  const [kind, setKind] = useState<PropertyKind>('text');
  const key = name.trim().replace(/:/g, '');
  const submit = (event: SyntheticEvent) => {
    event.preventDefault();
    if (key === '' || taken.has(key)) return;
    onAdd(key, emptyValue(kind));
  };
  return (
    <form className={styles.addForm} onSubmit={submit}>
      <input
        className={styles.input}
        aria-label={t('documents.properties.name')}
        placeholder={t('documents.properties.name')}
        value={name}
        autoFocus
        maxLength={60}
        onChange={(event) => {
          setName(event.target.value);
        }}
      />
      <select
        className={styles.input}
        aria-label={t('documents.properties.kind')}
        value={kind}
        onChange={(event) => {
          const next = KINDS.find((item) => item === event.target.value);
          if (next !== undefined) setKind(next);
        }}
      >
        {KINDS.map((item) => (
          <option key={item} value={item}>
            {t(`documents.properties.kinds.${item}`)}
          </option>
        ))}
      </select>
      {taken.has(key) && <p role="alert">{t('documents.properties.taken')}</p>}
      <Button type="submit" variant="primary" disabled={key === '' || taken.has(key)}>
        {t('documents.properties.add')}
      </Button>
      <Button onClick={onCancel}>{t('common.cancel')}</Button>
    </form>
  );
}
