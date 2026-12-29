import type { InputHTMLAttributes } from 'react';
import { useDraft } from '../../ui';
import styles from './Entities.module.css';

interface LazyInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'onBlur'
> {
  readonly value: string;
  /** Вызывается при уходе из поля или Enter, если текст изменился. */
  readonly onCommit: (value: string) => void;
}

/** Поле ввода, которое пишет в документ один раз, а не на каждую букву (один шаг отмены). */
export function LazyInput({ value, onCommit, className, ...rest }: LazyInputProps) {
  const draft = useDraft(value, onCommit);
  return (
    <input
      {...rest}
      className={className ?? styles.input}
      value={draft.text}
      onChange={(event) => {
        draft.change(event.target.value);
      }}
      onBlur={draft.commit}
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
