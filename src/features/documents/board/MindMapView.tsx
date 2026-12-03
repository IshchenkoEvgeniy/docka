import type { OutlineNode } from '../../../core';
import styles from './MindMap.module.css';

/** Ветка карты: подпись и дети столбиком справа, линии рисует CSS. */
function Branch({ node, root }: { node: OutlineNode; root: boolean }) {
  return (
    <div className={styles.node}>
      <span className={root ? styles.rootLabel : styles.label} title={node.text}>
        {node.text}
      </span>
      {node.children.length > 0 && (
        <div className={styles.children}>
          {node.children.map((child) => (
            <div key={child.from} className={styles.branch}>
              <Branch node={child} root={false} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Вид «майнд-карта»: вложенный список блока деревом вправо (ТЗ, раздел 6А). Данные —
 * сам список: правка текста сразу видна на карте.
 */
export function MindMapView({ tree }: { tree: OutlineNode }) {
  return (
    <div className={styles.view}>
      <Branch node={tree} root />
    </div>
  );
}
