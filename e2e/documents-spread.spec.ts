import { expect, test, type Page } from '@playwright/test';

const library = (page: Page) => page.getByRole('complementary', { name: 'Документы' });
const title = (page: Page) => page.getByLabel('Название документа');
const editor = (page: Page) => page.locator('.cm-content').first();

async function openExample(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: /^Пример/ }).click();
  await page.getByRole('button', { name: /Пример 48 карточек/ }).click();
  return errors;
}

test('разложить документ на доску: карточка на каждый раздел верхнего уровня', async ({ page }) => {
  const errors = await openExample(page);
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await library(page).getByRole('button', { name: 'Новый документ' }).click();
  await title(page).fill('Сюжет');
  await title(page).press('Enter');
  await editor(page).click();
  await page.keyboard.insertText('# Акт 1\nтрюм\n## Сцена\nтекст\n# Акт 2\nпорт\n# Акт 3\nфинал');
  await page.getByRole('button', { name: 'На доску', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Все разделы сеткой' }).click();
  const cards = page.locator('[data-element-id]').filter({ hasText: 'Сюжет' });
  await expect(cards).toHaveCount(3);
  await expect(cards.filter({ hasText: 'порт' })).toHaveCount(1);
  await expect(cards.filter({ hasText: 'финал' })).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('собрать доску в документ: новый документ из карточек доски', async ({ page }) => {
  const errors = await openExample(page);
  const canvas = page.locator('[data-canvas-background]').first();
  const box = await canvas.boundingBox();
  if (box === null) throw new Error('нет холста');
  await page.mouse.click(box.x + box.width - 30, box.y + box.height - 30, { button: 'right' });
  await page.getByRole('menuitem', { name: 'Собрать доску в документ' }).click();
  await expect(title(page)).toHaveValue('Пример');
  await expect(editor(page)).toContainText('Таверна «Сытый гусь»');
  expect(errors).toEqual([]);
});
