import { expect, test, type Page } from '@playwright/test';

const picture = (page: Page) =>
  page
    .locator('[data-element-id]')
    .filter({ has: page.locator('img') })
    .first();

async function openMenu(page: Page) {
  const box = await picture(page).boundingBox();
  if (box === null) throw new Error('нет картинки');
  await page.mouse.click(box.x + box.width / 2, box.y + 20);
  await page.mouse.click(box.x + box.width / 2, box.y + 20, { button: 'right' });
}

test('комментарий к картинке: добавить, показать, изменить, отменить', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/e2e/resize-fixture.html');
  await expect(picture(page).locator('img')).toBeVisible();

  await openMenu(page);
  await page.getByRole('menuitem', { name: 'Добавить комментарий…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Комментарий' });
  await dialog.getByLabel('Текст комментария').fill('Вход в шахту\nсо стороны реки');
  await dialog.getByRole('button', { name: 'Сохранить' }).click();
  await expect(dialog).toHaveCount(0);
  const caption = picture(page).getByLabel('Комментарий к картинке');
  await expect(caption).toHaveText('Вход в шахту\nсо стороны реки');
  await page.screenshot({ path: info.outputPath('image-comment.png') });

  await openMenu(page);
  await page.getByRole('menuitem', { name: 'Изменить комментарий…' }).click();
  await expect(dialog.getByLabel('Текст комментария')).toHaveValue('Вход в шахту\nсо стороны реки');
  await dialog.getByRole('button', { name: 'Удалить комментарий' }).click();
  await expect(caption).toHaveCount(0);

  await page.keyboard.press('Control+z');
  await expect(caption).toHaveText('Вход в шахту\nсо стороны реки');
  expect(errors).toEqual([]);
});
