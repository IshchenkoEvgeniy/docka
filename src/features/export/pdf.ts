/** Снимок части доски в JPEG и место, где он лежит на странице (в пунктах PDF). */
export interface PdfImage {
  readonly jpeg: Uint8Array;
  readonly pixelWidth: number;
  readonly pixelHeight: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface PdfPage {
  readonly width: number;
  readonly height: number;
  readonly image: PdfImage;
}

const encoder = new TextEncoder();

function number(value: number): string {
  return String(Math.round(value * 100) / 100);
}

class PdfWriter {
  private readonly chunks: Uint8Array[] = [];
  private length = 0;
  readonly offsets: number[] = [];

  write(part: string | Uint8Array): void {
    const bytes = typeof part === 'string' ? encoder.encode(part) : part;
    this.chunks.push(bytes);
    this.length += bytes.length;
  }

  object(id: number, body: string, stream?: Uint8Array): void {
    this.offsets[id] = this.length;
    this.write(`${String(id)} 0 obj\n${body}\n`);
    if (stream !== undefined) {
      this.write('stream\n');
      this.write(stream);
      this.write('\nendstream\n');
    }
    this.write('endobj\n');
  }

  get position(): number {
    return this.length;
  }

  bytes(): Uint8Array {
    const result = new Uint8Array(this.length);
    let offset = 0;
    for (const chunk of this.chunks) {
      result.set(chunk, offset);
      offset += chunk.length;
    }
    return result;
  }
}

function writePage(writer: PdfWriter, page: PdfPage, firstId: number): void {
  const [pageId, contentId, imageId] = [firstId, firstId + 1, firstId + 2];
  const { image } = page;
  // Начало координат PDF внизу слева, а раскладка считает от верхнего края страницы.
  const bottom = page.height - image.y - image.height;
  const content = encoder.encode(
    `q ${number(image.width)} 0 0 ${number(image.height)} ${number(image.x)} ${number(bottom)} cm /Im0 Do Q`,
  );
  writer.object(
    pageId,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${number(page.width)} ${number(page.height)}] ` +
      `/Resources << /XObject << /Im0 ${String(imageId)} 0 R >> >> /Contents ${String(contentId)} 0 R >>`,
  );
  writer.object(contentId, `<< /Length ${String(content.length)} >>`, content);
  writer.object(
    imageId,
    `<< /Type /XObject /Subtype /Image /Width ${String(image.pixelWidth)} ` +
      `/Height ${String(image.pixelHeight)} /ColorSpace /DeviceRGB /BitsPerComponent 8 ` +
      `/Filter /DCTDecode /Length ${String(image.jpeg.length)} >>`,
    image.jpeg,
  );
}

/**
 * Минимальный PDF 1.4: каждая страница — одна JPEG-картинка (JPEG встраивается без
 * перекодирования фильтром DCTDecode), поэтому отдельная библиотека PDF не нужна.
 */
export function createPdf(pages: readonly PdfPage[]): Uint8Array {
  if (pages.length === 0) throw new Error('PDF без страниц');
  const writer = new PdfWriter();
  // Байты выше 127 во второй строке говорят программам, что файл двоичный.
  writer.write('%PDF-1.4\n%âãÏÓ\n');
  const pageIds = pages.map((_, index) => 3 + index * 3);
  writer.object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  writer.object(
    2,
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${String(id)} 0 R`).join(' ')}] /Count ${String(pages.length)} >>`,
  );
  pages.forEach((page, index) => {
    writePage(writer, page, pageIds[index] ?? 0);
  });
  const size = 3 + pages.length * 3;
  const xref = writer.position;
  writer.write(`xref\n0 ${String(size)}\n0000000000 65535 f \n`);
  for (let id = 1; id < size; id++)
    writer.write(`${String(writer.offsets[id] ?? 0).padStart(10, '0')} 00000 n \n`);
  writer.write(
    `trailer\n<< /Size ${String(size)} /Root 1 0 R >>\nstartxref\n${String(xref)}\n%%EOF\n`,
  );
  return writer.bytes();
}
