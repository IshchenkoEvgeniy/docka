import { useState } from 'react';
import type * as Y from 'yjs';
import {
  addCardChange,
  moveCardChanges,
  type ColumnsColumn,
  type OutlineNode,
} from '../../../core';
import { applyTextChange, applyTextChanges } from '../../../data';
import { t } from '../../../i18n';
import styles from './Columns.module.css';

interface ColumnsViewProps {
  readonly columns: readonly ColumnsColumn[];
  readonly text: Y.Text;
}

function CardRow(props: {
  card: OutlineNode;
  previous: ColumnsColumn | undefined;
  next: ColumnsColumn | undefined;
  onMove: (card: OutlineNode, target: ColumnsColumn) => void;
}) {
  const { card, previous, next, onMove } = props;
  const move = (target: ColumnsColumn | undefined, glyph: string) =>
    target === undefined ? null : (
      <button
        type="button"
        className={styles.move}
        aria-label={t('documents.views.moveTo', { column: target.title })}
        title={t('documents.views.moveTo', { column: target.title })}
        onClick={() => {
          onMove(card, target);
        }}
      >
        {glyph}
      </button>
    );
  return (
    <li className={styles.card}>
      {move(previous, '←')}
      <span className={styles.cardText}>{card.text}</span>
      {move(next, '→')}
    </li>
  );
}

function AddCard({ column, text }: { column: ColumnsColumn; text: Y.Text }) {
  const [value, setValue] = useState('');
  return (
    <input
      className={styles.add}
      aria-label={t('documents.views.addCard', { column: column.title })}
      placeholder={t('documents.views.addCardHint')}
      value={value}
      onChange={(event) => {
        setValue(event.target.value);
      }}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key !== 'Enter' || value.trim() === '') return;
        applyTextChange(text, addCardChange(column, value));
        setValue('');
      }}
    />
  );
}

/**
 * Вид «колонки» (ТЗ, раздел 6А): подзаголовки или пункты верхнего уровня — колонки, пункты
 * под ними — карточки. Перенос карточки переносит её строки в тексте документа.
 */
export function ColumnsView({ columns, text }: ColumnsViewProps) {
  const move = (card: OutlineNode, target: ColumnsColumn) => {
    applyTextChanges(text, moveCardChanges(text.toJSON(), card, target));
  };
  return (
    <div className={styles.view}>
      {columns.map((column, index) => (
        <section key={column.node.from} className={styles.column} aria-label={column.title}>
          <h4 className={styles.title}>{column.title}</h4>
          <ul className={styles.cards}>
            {column.cards.map((card) => (
              <CardRow
                key={card.from}
                card={card}
                previous={columns[index - 1]}
                next={columns[index + 1]}
                onMove={move}
              />
            ))}
          </ul>
          <AddCard column={column} text={text} />
        </section>
      ))}
    </div>
  );
}
