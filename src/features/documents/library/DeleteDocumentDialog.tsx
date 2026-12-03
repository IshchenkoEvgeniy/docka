import type { MarkdownDocument } from '../../../core';
import { t } from '../../../i18n';
import { Button, Dialog } from '../../../ui';
import { documentLabel } from './libraryMenus';
import styles from './Library.module.css';

interface DeleteDocumentDialogProps {
  readonly document: MarkdownDocument;
  /** На скольких досках лежат его карточки. */
  readonly count: number;
  readonly onConfirm: () => void;
  readonly onClose: () => void;
}

/** Удаление документа, который лежит на досках: карточки останутся с пометкой. */
export function DeleteDocumentDialog({
  document,
  count,
  onConfirm,
  onClose,
}: DeleteDocumentDialogProps) {
  return (
    <Dialog
      title={t('documents.deleteDialog.title')}
      closeLabel={t('common.cancel')}
      onClose={onClose}
    >
      <div className={styles.form}>
        <p>{t('documents.deleteDialog.body', { title: documentLabel(document), count })}</p>
        <Button
          variant="primary"
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {t('documents.deleteDialog.confirm')}
        </Button>
      </div>
    </Dialog>
  );
}
