/** Работа с пикселями картинок для буфера обмена. */

/** Системный буфер перекодирует PNG: сравниваются пиксели, малые расхождения допустимы. */
const PIXEL_TOLERANCE = 3;

function draw(source: CanvasImageSource, width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (context === null) throw new Error('Canvas недоступен');
  context.drawImage(source, 0, 0, width, height);
  return { canvas, context };
}

/** Любая показанная картинка (JPEG, WebP, SVG) → PNG: другие форматы буфер не принимает. */
export async function pictureToPng(url: string): Promise<Uint8Array> {
  const image = new Image();
  image.src = url;
  await image.decode();
  const { canvas } = draw(image, image.naturalWidth, image.naturalHeight);
  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, 'image/png');
  });
  if (blob === null) throw new Error('Картинка не преобразована в PNG');
  return new Uint8Array(await blob.arrayBuffer());
}

async function pixelsOf(blob: Blob): Promise<ImageData> {
  const bitmap = await createImageBitmap(blob);
  const { width, height } = bitmap;
  const { context } = draw(bitmap, width, height);
  bitmap.close();
  return context.getImageData(0, 0, width, height);
}

/** Та же картинка, что была скопирована из приложения? Нечитаемый файл — не она. */
export async function isSamePicture(png: Uint8Array, file: Blob): Promise<boolean> {
  try {
    const [own, other] = await Promise.all([
      pixelsOf(new Blob([png.slice().buffer], { type: 'image/png' })),
      pixelsOf(file),
    ]);
    if (own.width !== other.width || own.height !== other.height) return false;
    return own.data.every((value, index) => {
      // Цвет прозрачных пикселей при перекодировании не сохраняется — важна только их прозрачность.
      const alpha = own.data[index - (index % 4) + 3] ?? 255;
      if (index % 4 !== 3 && alpha < 255) return true;
      return Math.abs(value - (other.data[index] ?? 0)) <= PIXEL_TOLERANCE;
    });
  } catch (error: unknown) {
    console.error('Картинка из буфера не сравнена со скопированной', error);
    return false;
  }
}
