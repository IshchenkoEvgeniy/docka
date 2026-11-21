import { useState, type SyntheticEvent } from 'react';
import { MIND_MAP_ARC_TITLE_LIMIT, type ElementId } from '../../core';
import { t } from '../../i18n';
import { Button, Dialog, TextField } from '../../ui';
import type { BoardModel } from './model';
import styles from './Board.module.css';

/** Название арки: новая арка вокруг выделенных веток или новое имя существующей. */
export function MindMapArcDialog({
  model,
  elementIds,
  rename,
  onClose,
}: {
  readonly model: BoardModel;
  readonly elementIds: readonly string[];
  readonly rename: boolean;
  readonly onClose: () => void;
}) {
  const [first = ''] = elementIds;
  const [title, setTitle] = useState(() =>
    rename ? (model.mindMaps.getSnapshot().forest.nodes.get(first)?.link.arc?.title ?? '') : '',
  );
  const submit = (event: SyntheticEvent): void => {
    event.preventDefault();
    if (rename)
      model.run({ kind: 'renameMindMapArc', elementId: first as ElementId, title }); // узел доски
    else model.run({ kind: 'setMindMapArc', elementIds: elementIds as ElementId[], title }); // узлы доски
    onClose();
  };
  return (
    <Dialog
      title={t(rename ? 'mindMap.arc.renameTitle' : 'mindMap.arc.createTitle')}
      closeLabel={t('common.cancel')}
      onClose={onClose}
    >
      <form className={styles.form} onSubmit={submit}>
        <TextField
          label={t('mindMap.arc.field')}
          value={title}
          autoFocus
          maxLength={MIND_MAP_ARC_TITLE_LIMIT}
          placeholder={t('mindMap.arc.placeholder')}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
        />
        <Button type="submit" variant="primary">
          {t(rename ? 'common.save' : 'mindMap.arc.submit')}
        </Button>
      </form>
    </Dialog>
  );
}
