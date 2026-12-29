const NOT_TEXT_INPUTS = new Set([
  'checkbox',
  'radio',
  'button',
  'submit',
  'range',
  'color',
  'file',
]);

/** Модальное окно блокирует команды фонового экрана и его буфер обмена. */
export function isModalOpen(): boolean {
  return document.querySelector('dialog[open], [aria-modal="true"]') !== null;
}

/** Панель сбоку от доски со своими кнопками: клавиши доски (Delete, буквы) в ней не действуют. */
export const OWN_KEYS = { 'data-own-keys': '' };

/** Клавиша принадлежит кнопке, выбранной с клавиатуры, или своей панели, а не доске. */
export function isClaimedKey(event: KeyboardEvent): boolean {
  if (!(event.target instanceof Element)) return false;
  const onButton = event.target.matches(
    'button:focus-visible, a:focus-visible, summary:focus-visible',
  );
  if (onButton && ['Enter', ' ', 'Tab'].includes(event.key)) return true;
  if (event.ctrlKey || event.metaKey) return false;
  return event.target.closest('[data-own-keys]') !== null;
}

/** Фокус в поле ввода текста: горячие клавиши и буфер обмена приложения не должны мешать печатать. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target instanceof HTMLInputElement) return !NOT_TEXT_INPUTS.has(target.type);
  return (
    target.isContentEditable ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement
  );
}
