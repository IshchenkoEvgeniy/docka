import { boundsOf, type Rect } from '../../canvas';
import { t } from '../../i18n';
import { fittingScale, paddedBounds, type ExportPlan } from './plan';
import { waitForPreviews } from './waitForPreview';

export const nextFrame = (): Promise<void> =>
  new Promise((resolve) =>
    requestAnimationFrame(() => {
      resolve();
    }),
  );

async function settleScene(node: HTMLElement): Promise<void> {
  await document.fonts.ready;
  await waitForPreviews(node);
  await nextFrame();
  const images = [...node.querySelectorAll('img')];
  const decoded = await Promise.allSettled(images.map((img) => img.decode()));
  decoded.forEach((result, index) => {
    if (result.status === 'fulfilled') return;
    // Одна битая картинка не срывает экспорт: вместо неё остаётся пустое место.
    console.error('Картинка не вошла в экспорт', result.reason);
    images[index]?.removeAttribute('src');
  });
}

/** Реальная высота текста и ширина подписей могут отличаться от сохранённых размеров. */
function measureScene(node: HTMLElement, plan: ExportPlan): Rect {
  const origin = node.getBoundingClientRect();
  const measured = [...node.querySelectorAll('[data-export-bounds]')].map((child) => {
    const box = child.getBoundingClientRect();
    return {
      x: box.left - origin.left + plan.bounds.x,
      y: box.top - origin.top + plan.bounds.y,
      width: box.width,
      height: box.height,
    };
  });
  const bounds = boundsOf(measured);
  return bounds === null
    ? plan.bounds
    : (boundsOf([plan.bounds, paddedBounds(bounds)]) ?? plan.bounds);
}

/** Сцена показывает ровно эту часть доски. */
function showRegion(node: HTMLElement, region: Rect): void {
  const world = node.querySelector<HTMLElement>('[data-export-world]');
  if (world !== null)
    world.style.transform = `translate(${String(-region.x)}px, ${String(-region.y)}px)`;
  node.style.width = `${String(region.width)}px`;
  node.style.height = `${String(region.height)}px`;
}

function renderOptions(region: Rect, pixelRatio: number) {
  return {
    width: region.width,
    height: region.height,
    pixelRatio,
    skipAutoScale: true,
    fontEmbedCSS: '',
    // Системный шрифт уже установлен; сеть и внешние iframe в снимке не нужны.
    filter: (child: HTMLElement) => !(child instanceof HTMLIFrameElement),
  };
}

/** Границы содержимого после загрузки шрифтов, превью и картинок. */
export async function sceneBounds(node: HTMLElement, plan: ExportPlan): Promise<Rect> {
  await settleScene(node);
  return measureScene(node, plan);
}

export async function capturePng(
  node: HTMLElement,
  plan: ExportPlan,
  wanted: number,
): Promise<Uint8Array> {
  const bounds = await sceneBounds(node, plan);
  const scale = fittingScale(bounds, wanted);
  showRegion(node, bounds);
  const { toBlob } = await import('html-to-image');
  const blob = await toBlob(node, renderOptions(bounds, scale));
  if (blob === null || blob.size === 0) throw new Error(t('export.failed'));
  return new Uint8Array(await blob.arrayBuffer());
}

export interface JpegShot {
  readonly bytes: Uint8Array;
  readonly width: number;
  readonly height: number;
}

/** Снимок части сцены для страницы PDF; сцена уже подготовлена `sceneBounds`. */
export async function captureJpeg(
  node: HTMLElement,
  region: Rect,
  pixelRatio: number,
): Promise<JpegShot> {
  showRegion(node, region);
  const { toCanvas } = await import('html-to-image');
  const canvas = await toCanvas(node, renderOptions(region, pixelRatio));
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/jpeg', 0.92);
  });
  if (blob === null || blob.size === 0) throw new Error(t('export.pdf.failed'));
  return {
    bytes: new Uint8Array(await blob.arrayBuffer()),
    width: canvas.width,
    height: canvas.height,
  };
}
