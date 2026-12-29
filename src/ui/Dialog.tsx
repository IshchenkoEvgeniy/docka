import { useEffect, useRef, type ReactNode } from 'react';
import { Button } from './Button';
import styles from './Dialog.module.css';
import { keepDialogFocus } from './dialogFocus';

const FIELD = ':not([type="checkbox"], [type="radio"], [type="file"], [disabled])';
const FIRST_FIELD = `input${FIELD}, textarea${FIELD}`;

interface DialogProps {
  readonly title: string;
  /** Подпись кнопки закрытия (ui не знает о переводах — текст передаёт вызывающий). */
  readonly closeLabel: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}

/** Модальное окно поверх приложения; закрывается по Esc, кнопке и клику по фону. */
export function Dialog({ title, closeLabel, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const previousFocus = useRef(document.activeElement);
  const pressedBackdrop = useRef(false);
  const requestClose = (): void => {
    // Поля записывают введённое при уходе из них.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    onClose();
  };
  useEffect(() => {
    const dialog = ref.current;
    const previous = previousFocus.current;
    dialog?.showModal();
    // Окно открывают, чтобы ввести: курсор сразу в поле. На телефоне это вызвало бы клавиатуру.
    if (dialog !== null && window.matchMedia('(pointer: fine)').matches)
      dialog.querySelector<HTMLElement>(FIRST_FIELD)?.focus();
    return () => {
      dialog?.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.modal}
      aria-label={title}
      onKeyDown={keepDialogFocus}
      onCancel={(event) => {
        event.preventDefault();
        requestClose();
      }}
    >
      <div
        className={styles.backdrop}
        onPointerDown={(event) => {
          pressedBackdrop.current = event.target === event.currentTarget;
        }}
        onClick={(event) => {
          // Выделение текста, законченное за краем окна, его не закрывает.
          if (pressedBackdrop.current && event.target === event.currentTarget) requestClose();
        }}
      >
        <div className={styles.dialog}>
          <header className={styles.header}>
            <h2 className={styles.title}>{title}</h2>
            <Button variant="ghost" onClick={requestClose}>
              {closeLabel}
            </Button>
          </header>
          <div className={styles.body}>{children}</div>
        </div>
      </div>
    </dialog>
  );
}
