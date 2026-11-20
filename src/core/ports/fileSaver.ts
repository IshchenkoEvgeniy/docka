export interface ExportFile {
  readonly name: string;
  readonly mime: string;
  readonly bytes: Uint8Array;
}

/** Системное «Сохранить как». false — пользователь отменил выбор. */
export type FileSaver = (file: ExportFile) => Promise<boolean>;

/** Файл папки экспорта; путь относительный, разделитель «/» (например, 'assets/карта.png'). */
export interface FolderFile {
  readonly path: string;
  readonly bytes: Uint8Array;
}

export interface ExportFolder {
  /** Имя новой папки; если такая уже есть, реализация выбирает свободное («Имя (2)»). */
  readonly name: string;
  readonly files: readonly FolderFile[];
}

/**
 * Системный выбор места и запись новой папки с файлами (экспорт в Markdown).
 * false — пользователь отменил выбор. Существующие файлы не перезаписываются.
 */
export type FolderSaver = (folder: ExportFolder) => Promise<boolean>;
