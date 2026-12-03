import { expect, test, type Page } from '@playwright/test';

async function openExample(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: /^Пример/ }).click();
  await page.getByRole('button', { name: /Пример 48 карточек/ }).click();
  return errors;
}

const library = (page: Page) => page.getByRole('complementary', { name: 'Документы' });

// Однопиксельный PNG: картинка рядом с документом должна попасть в файлы проекта.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

test('документы: импорт .md с картинкой и экспорт обратно в .md', async ({ page }) => {
  const errors = await openExample(page);
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await library(page).getByRole('button', { name: 'Импорт' }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('menuitem', { name: 'Файлы .md…' }).click();
  await (
    await chooser
  ).setFiles([
    {
      name: 'Порт.md',
      mimeType: 'text/markdown',
      buffer: Buffer.from('# Порт\n\nКарта: ![[карта.png]]\n\nСм. [[Гаррет]]', 'utf8'),
    },
    { name: 'карта.png', mimeType: 'image/png', buffer: PIXEL },
  ]);
  await expect(
    page.getByText('Импортировано документов: 1, файлов: 1', { exact: false }),
  ).toBeVisible();

  await library(page).getByRole('button', { name: 'Порт', exact: true }).click();
  const editor = page.locator('.cm-content');
  await expect(editor).toContainText('Порт');
  await expect(editor.locator('.cm-md-image img')).toHaveAttribute('src', /^blob:/);

  await page.getByRole('button', { name: '← Назад' }).click();
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await library(page).getByRole('button', { name: 'Действия: Порт' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('menuitem', { name: 'Экспорт в .md…' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Порт.md');
  const stream = await file.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer); // поток скачивания отдаёт Buffer
  const text = Buffer.concat(chunks).toString('utf8');
  expect(text).toMatch(/^# Порт\n\nКарта: !\[карта\.png\]\(assets\/[0-9a-f]{64}\.png\)/);
  expect(text).toContain('[[Гаррет]]');
  expect(errors).toEqual([]);
});
