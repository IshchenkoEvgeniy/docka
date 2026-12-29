import { fillElementData } from '../../data';
import { definitionFor } from '../../elements';
import { t } from '../../i18n';
import type { BoardModel } from './model';

/**
 * Данные элемента из сети (превью ссылки, ADR 0005): что подтянуть — решает тип элемента.
 * Пишется без шага отмены: это не действие пользователя.
 */
export async function enrichElement(model: BoardModel, elementId: string): Promise<void> {
  const element = model.elements.getSnapshot().get(elementId);
  if (element === undefined) return;
  const { enrich, enrichSource } = definitionFor(element.type);
  if (enrich === null) return;
  const network = model.host.network;
  if (network === null) {
    model.showNotice(t('board.notice.noNetwork'));
    return;
  }
  try {
    const changes = await enrich(element.data, { network, assets: model.host.assets });
    const current = model.elements.getSnapshot().get(elementId);
    // Пока шёл запрос, адрес сменили: превью старого сайта на новой ссылке не нужно.
    if (current === undefined || enrichSource(current.data) !== enrichSource(element.data)) return;
    if (changes === null) return;
    // Превью приходит и через полминуты: карточка вырастет, её высоту нужно записать.
    model.markForMeasure([elementId]);
    const result = fillElementData(model.doc, elementId, changes, model.now());
    if (!result.ok) console.error('Превью не записано', result.error);
  } catch (error: unknown) {
    console.error('Превью не получено', error);
    model.showNotice(t('board.notice.previewFailed'));
  }
}
