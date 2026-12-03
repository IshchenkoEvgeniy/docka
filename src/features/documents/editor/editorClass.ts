import styles from './Editor.module.css';

/** Класс оформления живого просмотра — для редакторов, собранных не через DocumentEditor (замер). */
export const documentEditorClass: string = styles.editor ?? '';
