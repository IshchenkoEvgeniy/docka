import { expect, test } from '@playwright/test';

// Выбор шаблона был только в дереве досок открытой доски: из галереи проекта его не найти.
test('галерея проекта: плитка «Из шаблона» создаёт доску «Карта развития»', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: /^Пример/ }).click();

  await page.getByRole('button', { name: /Из шаблона/ }).click();
  const picker = page.getByRole('dialog', { name: 'Новая доска из шаблона' });
  await expect(picker.getByText('Встроенные шаблоны')).toBeVisible();
  await picker.getByRole('button', { name: /^Карта развития/ }).click();

  await expect(picker).toBeHidden();
  await expect(page.locator('[data-view]')).toHaveCount(14);
  await expect(page.getByText('Начало разработки')).toBeVisible();
  await page.getByRole('button', { name: '← Доски' }).click();
  await expect(
    page.getByRole('main').getByRole('button', { name: /^Карта развития/ }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
