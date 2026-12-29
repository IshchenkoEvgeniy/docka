import { memo, useMemo, useSyncExternalStore } from 'react';
import {
  ElementFrame,
  OverviewCanvas,
  intersects,
  useDetailLevel,
  useInteraction,
  useProgressiveMount,
  useRenderRect,
  type CameraControls,
  type InteractionStore,
} from '../../canvas';
import { tagIdsOf, type BoardElement, type ZoomedOutView } from '../../core';
import { compareElementLayers, definitionFor } from '../../elements';
import { t } from '../../i18n';
import { ErrorBoundary, cardColorToken } from '../../ui';
import { TagChips } from '../tags';
import type { BoardModel } from './model';
import styles from './Board.module.css';

/** Теги элемента метками под карточкой (не меняют её высоту). */
export function ElementTags({
  element,
  inline = false,
}: {
  readonly element: BoardElement;
  /** В колонке метки идут в потоке, а не поверх следующей карточки. */
  readonly inline?: boolean;
}) {
  if (tagIdsOf(element.tags).length === 0) return null;
  return (
    <div className={inline ? styles.tagInline : styles.tagStrip}>
      <TagChips tags={element.tags} />
    </div>
  );
}

/** Элементы прямо на доске; карточки колонок рисует сама колонка. */
function topLevel(elements: ReadonlyMap<string, BoardElement>): BoardElement[] {
  return [...elements.values()].filter(
    (element) => element.parentId === null || !elements.has(element.parentId),
  );
}

/** «Авто»: контуры на мелком масштабе только там, где DOM-карточек слишком много для 60 FPS. */
export const AUTO_OUTLINE_ELEMENTS = 300;

export function simplifiesZoomedOut(view: ZoomedOutView, elementCount: number): boolean {
  if (view === 'auto') return elementCount > AUTO_OUTLINE_ELEMENTS;
  return view === 'outline';
}

function useBoardElements(model: BoardModel): ReadonlyMap<string, BoardElement> {
  return useSyncExternalStore(model.elements.subscribe, model.elements.getSnapshot);
}

/** Перерисовывается, только когда изменился сам элемент (объект из снимка тот же — memo пропускает). */
const BoardItem = memo(function BoardItem({
  element,
  store,
}: {
  readonly element: BoardElement;
  readonly store: InteractionStore;
}) {
  const { Render, resize, region } = definitionFor(element.type);
  const editing = useInteraction(store, (state) => state.editingId === element.id);
  return (
    <ElementFrame
      id={element.id}
      rect={element}
      locked={element.locked}
      resize={resize}
      store={store}
      passthrough={region}
    >
      <ErrorBoundary
        resetKey={element}
        fallback={() => <div className={styles.broken}>{t('board.elementFailed')}</div>}
      >
        <Render element={element} editing={editing} />
      </ErrorBoundary>
      <ElementTags element={element} />
    </ElementFrame>
  );
});

/** DOM-элементы только рядом с экраном и только на детальном масштабе (ADR 0001). */
export function ElementLayer({
  model,
  controls,
  zoomedOutView,
}: {
  readonly model: BoardModel;
  readonly controls: CameraControls;
  readonly zoomedOutView: ZoomedOutView;
}) {
  const elements = useBoardElements(model);
  const sorted = useMemo(() => topLevel(elements).sort(compareElementLayers), [elements]);
  const renderRect = useRenderRect(controls);
  const detail = useDetailLevel(controls, simplifiesZoomedOut(zoomedOutView, elements.size));
  const dragged = useInteraction(model.interaction, (state) => state.drag?.ids ?? null);
  const editingId = useInteraction(model.interaction, (state) => state.editingId);
  const editingRoot = editingId === null ? null : (elements.get(editingId)?.parentId ?? editingId);
  const visible = useMemo(() => {
    // Перетаскиваемое остаётся смонтированным, даже если ушло за край области отрисовки.
    return sorted.filter(
      (element) =>
        element.id === editingRoot ||
        dragged?.has(element.id) === true ||
        (renderRect !== null && detail !== 'compact' && intersects(renderRect, element)),
    );
  }, [sorted, renderRect, detail, dragged, editingRoot]);
  const visibleIds = useMemo(() => visible.map((element) => element.id), [visible]);
  const mounted = useProgressiveMount(visibleIds);
  return visible
    .filter((element) => mounted.has(element.id))
    .map((element) => <BoardItem key={element.id} element={element} store={model.interaction} />);
}

/** Мелкий масштаб: все элементы одной картинкой. */
export function BoardOverview({
  model,
  controls,
  zoomedOutView,
}: {
  readonly model: BoardModel;
  readonly controls: CameraControls;
  readonly zoomedOutView: ZoomedOutView;
}) {
  const elements = useBoardElements(model);
  const detail = useDetailLevel(controls, simplifiesZoomedOut(zoomedOutView, elements.size));
  const items = useMemo(
    () =>
      topLevel(elements)
        .sort(compareElementLayers)
        .map((element) => ({ rect: element, fill: cardColorToken(element.color) })),
    [elements],
  );
  return <OverviewCanvas controls={controls} items={items} active={detail === 'compact'} />;
}
