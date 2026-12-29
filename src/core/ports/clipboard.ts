export interface ClipboardFile {
  readonly name: string;
  readonly mime: string;
  readonly bytes: Uint8Array;
}

export interface SystemClipboard {
  /** Время последней системной записи (Android); позволяет отличить свежую копию карточки от старого буфера. */
  readonly changedAt?: number;
  readonly text: string;
  readonly files: readonly ClipboardFile[];
}

/** Что положить в системный буфер: картинку (PNG) или, если её нет, текст. */
export interface ClipboardOutput {
  readonly text: string;
  /** Обещание, а не байты: запись должна начаться сразу по действию пользователя. */
  readonly png: Promise<Uint8Array> | null;
}

export type ClipboardWriter = (output: ClipboardOutput) => Promise<void>;

/** Только явное действие пользователя; адаптер может отказать в доступе. */
export type ClipboardReader = () => Promise<SystemClipboard>;
