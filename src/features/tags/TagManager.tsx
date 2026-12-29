import { useState } from 'react';
import { COLOR_NAMES, type ColorName, type Tag } from '../../core';
import { useTags } from '../../elements';
import { t } from '../../i18n';
import { Button, Dialog, cardColor, useDraft } from '../../ui';
import type { ProjectTags } from './projectTags';
import { realTags } from './tree';
import styles from './Tags.module.css';

function TagName({
  tag,
  onRename,
}: {
  readonly tag: Tag;
  readonly onRename: (name: string) => void;
}) {
  const draft = useDraft(tag.name, onRename);
  return (
    <input
      className={styles.input}
      value={draft.text}
      maxLength={100}
      aria-label={t('tags.name')}
      onChange={(event) => {
        draft.change(event.target.value);
      }}
      onBlur={draft.commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
        if (event.key === 'Escape' && draft.changed) {
          // Иначе окно закрылось бы и записало имя, от которого отказались.
          event.preventDefault();
          event.stopPropagation();
          draft.discard();
        }
      }}
    />
  );
}

/** Удаление и слияние тега меняют весь проект и не отменяются: сначала вопрос. */
interface TagQuestion {
  readonly text: string;
  readonly command: Parameters<ProjectTags['run']>[0];
}

function TagEditor({
  tag,
  others,
  run,
}: {
  readonly tag: Tag;
  readonly others: readonly Tag[];
  readonly run: ProjectTags['run'];
}) {
  const [asking, setAsking] = useState<TagQuestion | null>(null);
  if (asking !== null)
    return (
      <li className={styles.managerRow}>
        <span>{asking.text}</span>
        <Button
          variant="ghost"
          className={styles.danger}
          onClick={() => {
            setAsking(null);
            run(asking.command);
          }}
        >
          {t('tags.confirm')}
        </Button>
        <Button
          onClick={() => {
            setAsking(null);
          }}
        >
          {t('common.cancel')}
        </Button>
      </li>
    );
  return (
    <li className={styles.managerRow}>
      <span className={styles.dot} style={{ background: cardColor(tag.color) }} />
      <TagName
        tag={tag}
        onRename={(name) => run({ kind: 'updateTag', tagId: tag.id, changes: { name } })}
      />
      <select
        className={styles.select}
        aria-label={t('tags.color')}
        value={tag.color}
        onChange={(event) => {
          const color: ColorName =
            COLOR_NAMES.find((item) => item === event.target.value) ?? 'default';
          run({ kind: 'updateTag', tagId: tag.id, changes: { color } });
        }}
      >
        {COLOR_NAMES.map((color) => (
          <option key={color} value={color}>
            {t(`colors.${color}`)}
          </option>
        ))}
      </select>
      <select
        className={styles.select}
        aria-label={t('tags.mergeInto')}
        value=""
        onChange={(event) => {
          const into = others.find((other) => other.id === event.target.value);
          if (into !== undefined)
            setAsking({
              text: t('tags.mergeAsk', { name: tag.name, into: into.name }),
              command: { kind: 'mergeTags', tagId: tag.id, intoId: into.id },
            });
        }}
      >
        <option value="">{t('tags.mergeInto')}</option>
        {others.map((other) => (
          <option key={other.id} value={other.id}>
            {other.name}
          </option>
        ))}
      </select>
      <Button
        variant="ghost"
        className={styles.danger}
        aria-label={t('tags.delete', { name: tag.name })}
        onClick={() => {
          setAsking({
            text: t('tags.deleteAsk', { name: tag.name }),
            command: { kind: 'deleteTag', tagId: tag.id },
          });
        }}
      >
        {t('tags.deleteIcon')}
      </Button>
    </li>
  );
}

/** Управление тегами проекта: переименование, цвет, слияние, удаление — сразу везде (ADR 0006). */
export function TagManager({
  tags,
  onClose,
}: {
  readonly tags: ProjectTags;
  readonly onClose: () => void;
}) {
  const rows = realTags(useTags());
  const [error, setError] = useState<string | null>(null);
  const run: ProjectTags['run'] = (command) => {
    const result = tags.run(command);
    setError(result.ok ? null : result.error);
    return result;
  };
  return (
    <Dialog title={t('tags.manage')} closeLabel={t('common.close')} onClose={onClose}>
      <div className={styles.picker}>
        <p className={styles.muted}>{t('tags.manageHint')}</p>
        {error !== null && <p className={styles.error}>{error}</p>}
        {rows.length === 0 && <p className={styles.muted}>{t('tags.empty')}</p>}
        <ul className={styles.list}>
          {rows.map((tag) => (
            <TagEditor
              key={tag.id}
              tag={tag}
              others={rows.filter((other) => other.id !== tag.id)}
              run={run}
            />
          ))}
        </ul>
      </div>
    </Dialog>
  );
}
