import { t } from '../../i18n';
import type { ElementLinks, LinkedElement } from '../types';
import styles from './SectionPanel.module.css';

function LinkList({
  heading,
  empty,
  items,
  goTo,
}: {
  readonly heading: string;
  readonly empty: string;
  readonly items: readonly LinkedElement[];
  readonly goTo: (elementId: string) => void;
}) {
  return (
    <section className={styles.linkGroup} aria-label={heading}>
      <h3 className={styles.linkHeading}>{heading}</h3>
      {items.length === 0 ? (
        <p className={styles.empty}>{empty}</p>
      ) : (
        <ul className={styles.linkList}>
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                className={styles.link}
                onClick={() => {
                  goTo(item.id);
                }}
              >
                <span className={styles.linkTitle}>
                  {item.title === '' ? item.typeLabel : item.title}
                </span>
                <span className={styles.linkType}>{item.typeLabel}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Вкладка «Связи»: стрелки карты к секции и от неё; щелчок — перейти к соседу. */
export function SectionLinks({
  links,
  goTo,
}: {
  readonly links: ElementLinks;
  readonly goTo: (elementId: string) => void;
}) {
  return (
    <div className={styles.links}>
      <LinkList
        heading={t('elements.section.links.incoming')}
        empty={t('elements.section.links.noIncoming')}
        items={links.incoming}
        goTo={goTo}
      />
      <LinkList
        heading={t('elements.section.links.outgoing')}
        empty={t('elements.section.links.noOutgoing')}
        items={links.outgoing}
        goTo={goTo}
      />
      <p className={styles.hint}>{t('elements.section.links.hint')}</p>
    </div>
  );
}
