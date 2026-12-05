import { useEffect, useMemo, useRef, type KeyboardEvent } from 'react';
import { t } from '../../i18n';
import { cx } from '../../ui';
import {
  SCHEME_NODE_HEIGHT,
  SCHEME_ROOT,
  layoutScheme,
  type PlacedNode,
  type Scheme,
} from './scheme';
import { useSchemeActions, type SchemeActions } from './useSchemeActions';
import styles from './SectionScheme.module.css';

const HALF = SCHEME_NODE_HEIGHT / 2;

function edgePath(parent: PlacedNode, child: PlacedNode): string {
  const x1 = parent.x + parent.width;
  const y1 = parent.y + HALF;
  const x2 = child.x;
  const y2 = child.y + HALF;
  const bend = (x2 - x1) / 2;
  return `M${String(x1)} ${String(y1)}C${String(x1 + bend)} ${String(y1)},${String(x2 - bend)} ${String(y2)},${String(x2)} ${String(y2)}`;
}

function onNodeKey(event: KeyboardEvent, id: string, actions: SchemeActions): void {
  const handlers: Record<string, () => void> = {
    Tab: () => {
      actions.addChild(id);
    },
    Enter: () => {
      actions.addSibling(id);
    },
    F2: () => {
      actions.startRename(id);
    },
    Delete: () => {
      actions.remove(id);
    },
    Backspace: () => {
      actions.remove(id);
    },
  };
  const handler = event.shiftKey ? undefined : handlers[event.key];
  if (handler === undefined) return;
  event.preventDefault();
  handler();
}

function NodeView({
  node,
  actions,
}: {
  readonly node: PlacedNode;
  readonly actions: SchemeActions;
}) {
  const style = { left: node.x, top: node.y, width: node.width, height: SCHEME_NODE_HEIGHT };
  const root = node.id === SCHEME_ROOT;
  if (actions.renaming === node.id)
    return (
      <input
        className={cx(styles.node, styles.input)}
        style={style}
        defaultValue={node.text}
        autoFocus
        aria-label={t('elements.section.schemeNode')}
        placeholder={t('elements.section.schemePlaceholder')}
        onBlur={(event) => {
          actions.commitRename(node.id, event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === 'Tab') {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
      />
    );
  return (
    <button
      type="button"
      className={cx(styles.node, root && styles.root)}
      style={style}
      data-scheme-node={node.id}
      aria-pressed={actions.selected === node.id}
      title={node.text}
      onClick={() => {
        actions.select(node.id);
      }}
      onDoubleClick={() => {
        actions.startRename(node.id);
      }}
      onKeyDown={(event) => {
        onNodeKey(event, node.id, actions);
      }}
    >
      {node.text === '' ? t('elements.section.schemePlaceholder') : node.text}
    </button>
  );
}

function Toolbar({ actions }: { readonly actions: SchemeActions }) {
  const root = actions.selected === SCHEME_ROOT;
  const buttons = [
    [
      'addBranch',
      () => {
        actions.addChild(actions.selected);
      },
      false,
    ],
    [
      'addSibling',
      () => {
        actions.addSibling(actions.selected);
      },
      false,
    ],
    [
      'rename',
      () => {
        actions.startRename(actions.selected);
      },
      false,
    ],
    [
      'removeNode',
      () => {
        actions.remove(actions.selected);
      },
      root,
    ],
  ] as const; // кортежи кнопок: ключ перевода, действие, недоступна
  return (
    <div className={styles.toolbar}>
      {buttons.map(([key, run, disabled]) => (
        <button key={key} type="button" className={styles.tool} disabled={disabled} onClick={run}>
          {t(`elements.section.scheme.${key}`)}
        </button>
      ))}
    </div>
  );
}

/** Вкладка «Схема»: мини-карта мыслей вправо от секции; узлы правятся на месте. */
export function SectionScheme({
  elementId,
  title,
  scheme,
}: {
  readonly elementId: string;
  readonly title: string;
  readonly scheme: Scheme;
}) {
  const rootText = title.trim() === '' ? t('elements.section.untitled') : title;
  const actions = useSchemeActions(elementId, scheme, title);
  const layout = useMemo(() => layoutScheme(scheme, rootText), [scheme, rootText]);
  const byId = new Map(layout.nodes.map((node) => [node.id, node]));
  const canvas = useRef<HTMLDivElement>(null);
  const { selected, renaming } = actions;
  useEffect(() => {
    // После правки фокус возвращается на выбранный узел: клавиатурой можно продолжать.
    if (renaming !== null) return;
    canvas.current?.querySelector<HTMLElement>(`[data-scheme-node="${selected}"]`)?.focus();
  }, [selected, renaming]);
  return (
    <div className={styles.scheme}>
      <Toolbar actions={actions} />
      <p className={styles.hint}>{t('elements.section.scheme.hint')}</p>
      <div className={styles.viewport}>
        <div
          ref={canvas}
          className={styles.canvas}
          style={{ width: layout.width, height: layout.height }}
        >
          <svg className={styles.edges} width={layout.width} height={layout.height} aria-hidden>
            {layout.nodes.flatMap((node) => {
              const parent = node.parentId === null ? undefined : byId.get(node.parentId);
              return parent === undefined
                ? []
                : [<path key={node.id} d={edgePath(parent, node)} />];
            })}
          </svg>
          {layout.nodes.map((node) => (
            <NodeView key={node.id} node={node} actions={actions} />
          ))}
        </div>
      </div>
    </div>
  );
}
