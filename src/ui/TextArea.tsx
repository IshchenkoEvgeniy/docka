import { useId, type TextareaHTMLAttributes } from 'react';
import { cx } from './cx';
import styles from './TextField.module.css';

interface TextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> {
  readonly label: string;
}

/** Многострочное поле с подписью: как TextField, но для абзацев (комментарий). */
export function TextArea({ label, ...rest }: TextAreaProps) {
  const id = useId();
  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      <textarea {...rest} id={id} className={cx(styles.input, styles.multiline)} />
    </div>
  );
}
