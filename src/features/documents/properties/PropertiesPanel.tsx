import type { EditorView } from '@codemirror/view';
import { useState } from 'react';
import type * as Y from 'yjs';
import { t } from '../../../i18n';
import { AddPropertyForm } from './AddPropertyForm';
import { PropertyValueEditor } from './PropertyValueEditor';
import { useProperties } from './useProperties';
import styles from './Properties.module.css';

interface PropertiesPanelProps {
  readonly text: Y.Text;
  readonly view: EditorView | null;
  readonly onFollow: (target: string, at: { x: number; y: number }) => void;
  readonly reading?: boolean;
}

/**
 * Свойства документа над текстом, как в Obsidian (ТЗ, раздел 6А): правка в панели меняет
 * блок frontmatter в начале текста; сам блок в редакторе скрыт.
 */
export function PropertiesPanel({ text, view, onFollow, reading = false }: PropertiesPanelProps) {
  const { properties, set } = useProperties(text, view);
  const [adding, setAdding] = useState(false);
  return (
    <section className={styles.panel} aria-label={t('documents.properties.title')}>
      {properties.length > 0 && (
        <h2 className={styles.panelTitle}>{t('documents.properties.title')}</h2>
      )}
      {properties.length > 0 && (
        <dl className={styles.rows}>
          {properties.map((property) => (
            <div key={property.key} className={styles.row}>
              <dt className={styles.key}>{property.key}</dt>
              <dd className={styles.value}>
                {reading ? (
                  property.value.kind === 'list' ? (
                    property.value.value.join(', ')
                  ) : (
                    String(property.value.value)
                  )
                ) : (
                  <>
                    <PropertyValueEditor
                      name={property.key}
                      value={property.value}
                      onChange={(value) => {
                        set(property.key, value);
                      }}
                      onFollow={onFollow}
                    />
                    <button
                      type="button"
                      className={styles.remove}
                      aria-label={t('documents.properties.remove', { name: property.key })}
                      onClick={() => {
                        set(property.key, null);
                      }}
                    >
                      ×
                    </button>
                  </>
                )}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {reading ? null : adding ? (
        <AddPropertyForm
          taken={new Set(properties.map((property) => property.key))}
          onAdd={(key, value) => {
            set(key, value);
            setAdding(false);
          }}
          onCancel={() => {
            setAdding(false);
          }}
        />
      ) : (
        <button
          type="button"
          className={styles.addButton}
          disabled={view === null}
          onClick={() => {
            setAdding(true);
          }}
        >
          {t('documents.properties.addButton')}
        </button>
      )}
    </section>
  );
}
