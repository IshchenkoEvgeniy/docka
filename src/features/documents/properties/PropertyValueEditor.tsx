import type { PropertyValue } from '../../../core';
import { t } from '../../../i18n';
import { useDraft } from '../../../ui';
import styles from './Properties.module.css';

interface EditorProps {
  readonly name: string;
  readonly value: PropertyValue;
  readonly onChange: (value: PropertyValue) => void;
  readonly onFollow: (target: string, at: { x: number; y: number }) => void;
}

/** Поле, которое сохраняется по Enter и при уходе из него (а не на каждую букву). */
function LazyField({
  value,
  label,
  type,
  onCommit,
}: {
  value: string;
  label: string;
  type: string;
  onCommit: (value: string) => void;
}) {
  const draft = useDraft(value, onCommit);
  return (
    <input
      className={styles.input}
      type={type}
      aria-label={label}
      value={draft.text}
      onChange={(event) => {
        draft.change(event.target.value);
      }}
      onBlur={(event) => {
        // «-» или «1e» поле числа отдаёт пустой строкой: прежнее значение не стирается.
        if (event.target.validity.badInput) draft.discard();
        else draft.commit();
      }}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && draft.changed) {
          // Escape отменяет только правку поля, а не закрывает всё окно.
          event.preventDefault();
          event.stopPropagation();
          draft.discard();
        } else if (event.key === 'Enter') draft.commit();
      }}
    />
  );
}

function ListEditor({
  name,
  items,
  onChange,
}: {
  name: string;
  items: readonly string[];
  onChange: (items: string[]) => void;
}) {
  return (
    <div className={styles.list}>
      {items.map((item, index) => (
        <span key={`${item}-${String(index)}`} className={styles.chip}>
          {item}
          <button
            type="button"
            className={styles.chipRemove}
            aria-label={t('documents.properties.removeItem', { item })}
            onClick={() => {
              onChange(items.filter((_, other) => other !== index));
            }}
          >
            ×
          </button>
        </span>
      ))}
      <LazyField
        value=""
        type="text"
        label={t('documents.properties.addItem', { name })}
        onCommit={(item) => {
          if (item.trim() !== '') onChange([...items, item.trim()]);
        }}
      />
    </div>
  );
}

/** Правка значения свойства по его виду: текст, число, да/нет, дата, список, ссылка. */
export function PropertyValueEditor({ name, value, onChange, onFollow }: EditorProps) {
  const label = t('documents.properties.value', { name });
  switch (value.kind) {
    case 'boolean':
      return (
        <input
          type="checkbox"
          className={styles.checkbox}
          aria-label={label}
          checked={value.value}
          onChange={(event) => {
            onChange({ kind: 'boolean', value: event.target.checked });
          }}
        />
      );
    case 'number':
      return (
        <LazyField
          value={String(value.value)}
          type="number"
          label={label}
          onCommit={(next) => {
            onChange(
              next.trim() === ''
                ? { kind: 'text', value: '' }
                : { kind: 'number', value: Number(next) },
            );
          }}
        />
      );
    case 'date':
      return (
        <LazyField
          value={value.value}
          type="date"
          label={label}
          onCommit={(next) => {
            onChange({ kind: 'date', value: next });
          }}
        />
      );
    case 'list':
      return (
        <ListEditor
          name={name}
          items={value.value}
          onChange={(items) => {
            onChange({ kind: 'list', value: items });
          }}
        />
      );
    case 'link':
      return (
        <div className={styles.link}>
          <button
            type="button"
            className={styles.linkButton}
            onClick={(event) => {
              onFollow(value.value, { x: event.clientX, y: event.clientY });
            }}
          >
            {value.value}
          </button>
          <LazyField
            value={value.value}
            type="text"
            label={label}
            onCommit={(next) => {
              onChange({ kind: 'link', value: next.trim() });
            }}
          />
        </div>
      );
    case 'text':
      return (
        <LazyField
          value={value.value}
          type="text"
          label={label}
          onCommit={(next) => {
            onChange({ kind: 'text', value: next });
          }}
        />
      );
  }
}
