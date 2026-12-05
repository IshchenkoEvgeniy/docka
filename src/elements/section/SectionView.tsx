import { CONTROL_ATTRIBUTE } from '../../canvas';
import { t } from '../../i18n';
import { Icon, cardColor, cx } from '../../ui';
import { useElementRuntime } from '../runtime';
import { countTasks, type TaskCount } from '../taskItems';
import { useMeasuredHeight } from '../text';
import type { ElementViewProps } from '../types';
import { sectionTasks, type SectionData } from './schema';
import styles from './Section.module.css';

function Progress({ count, compact }: { readonly count: TaskCount; readonly compact: boolean }) {
  const label = t('elements.section.progress', { done: count.done, total: count.total });
  return (
    <div className={compact ? styles.progressMini : styles.progress}>
      <div
        className={styles.track}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={count.total}
        aria-valuenow={count.done}
      >
        <div
          className={styles.fill}
          style={{ width: `${String((count.done / count.total) * 100)}%` }}
        />
      </div>
      <span className={styles.count}>{`${String(count.done)}/${String(count.total)}`}</span>
    </div>
  );
}

/** Секция на карте: цвет — статус легенды, без статуса — цвет карточки. */
export function SectionView({ element, data }: ElementViewProps<SectionData>) {
  const ref = useMeasuredHeight(element.id);
  const runtime = useElementRuntime();
  const count = countTasks(sectionTasks(data));
  const view = data.view ?? 'pill';
  const status = data.status ?? null;
  const title = data.title.trim();
  return (
    <div
      ref={ref}
      className={cx(styles.section, styles.legend)}
      data-view={view}
      data-status={status ?? undefined}
      data-foundation={data.foundation === true || undefined}
      style={status === null ? { background: cardColor(element.color) } : {}}
    >
      <div className={styles.head}>
        <div className={title === '' ? styles.untitled : styles.title} title={title}>
          {title === '' ? t('elements.section.untitled') : title}
        </div>
        {view === 'pill' && runtime.openPanel !== undefined && (
          <button
            {...{ [CONTROL_ATTRIBUTE]: '' }}
            type="button"
            className={styles.open}
            aria-label={t('elements.section.open', {
              title: title || t('elements.section.untitled'),
            })}
            title={t('elements.section.open', { title: title || t('elements.section.untitled') })}
            onClick={(event) => {
              event.stopPropagation();
              runtime.openPanel?.(element.id);
            }}
          >
            <Icon name="line" size={18} />
          </button>
        )}
      </div>
      {count.total > 0 && <Progress count={count} compact={view === 'mini'} />}
    </div>
  );
}
