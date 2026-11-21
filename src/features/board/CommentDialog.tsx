import { useState, type SyntheticEvent } from 'react';
import type { ElementId } from '../../core';
import { definitionFor } from '../../elements';
import { t } from '../../i18n';
import { Button, Dialog, TextArea } from '../../ui';
import type { BoardModel } from './model';
import styles from './Board.module.css';

/** Предел поля ввода; тип элемента всё равно обрежет по своему пределу. */
const COMMENT_INPUT_LIMIT = 2000;

/** Комментарий к элементу (подпись картинки): правка одним шагом отмены. */
export function CommentDialog({
  model,
  elementId,
  onClose,
}: {
  readonly model: BoardModel;
  readonly elementId: string;
  readonly onClose: () => void;
}) {
  const element = model.elements.getSnapshot().get(elementId);
  const comment = element === undefined ? null : definitionFor(element.type).comment;
  const [text, setText] = useState(() =>
    element === undefined || comment === null ? '' : comment.read(element),
  );
  if (comment === null) return null;
  const save = (value: string): void => {
    model.run({
      kind: 'updateElement',
      elementId: elementId as ElementId, // id из снимка доски
      changes: { data: comment.changes(value) },
    });
    onClose();
  };
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    save(text);
  };
  const hadComment = element !== undefined && comment.read(element) !== '';
  return (
    <Dialog title={t('board.dialog.comment')} closeLabel={t('common.cancel')} onClose={onClose}>
      <form className={styles.form} onSubmit={submit}>
        <TextArea
          label={t('board.dialog.commentField')}
          value={text}
          autoFocus
          maxLength={COMMENT_INPUT_LIMIT}
          placeholder={t('board.dialog.commentPlaceholder')}
          onChange={(event) => {
            setText(event.target.value);
          }}
        />
        <Button type="submit" variant="primary">
          {t('common.save')}
        </Button>
        {hadComment && (
          <Button
            onClick={() => {
              save('');
            }}
          >
            {t('board.dialog.removeComment')}
          </Button>
        )}
      </form>
    </Dialog>
  );
}
