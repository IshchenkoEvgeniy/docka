import { expect, test, type Page } from '@playwright/test';

async function openExample(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: /^Пример/ }).click();
  await page.getByRole('button', { name: /Пример 48 карточек/ }).click();
  await page.getByRole('button', { name: 'Показать всё', exact: true }).waitFor();
  return errors;
}

async function stroke(
  page: Page,
  first: readonly [number, number],
  ...rest: readonly [number, number][]
) {
  await page.mouse.move(first[0], first[1]);
  await page.mouse.down();
  for (const [x, y] of rest) await page.mouse.move(x, y, { steps: 8 });
  await page.mouse.up();
}

test('рисование: карандаш, второй штрих в тот же рисунок, ластик и отмена', async ({
  page,
}, info) => {
  const errors = await openExample(page);
  const cards = page.locator('[data-element-id]');
  const before = await cards.count();
  await page.getByRole('button', { name: 'Рисовать', exact: true }).click();
  const toolbar = page.getByRole('toolbar', { name: 'Рисование' });
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole('radio', { name: 'Синий' }).click();
  await toolbar.getByRole('radio', { name: 'Толстая' }).check();

  // Рисуем поверх доски, даже если под указателем карточка: жест — штрих, а не перенос.
  await stroke(page, [500, 300], [700, 320]);
  await expect(page.locator('[data-drawing-preview]')).toHaveCount(0);
  await stroke(page, [710, 330], [710, 450]);
  const drawing = page.getByRole('img', { name: 'Рисунок' });
  await expect(drawing).toHaveCount(1);
  await expect(cards).toHaveCount(before + 1);
  await expect(drawing.locator('path')).toHaveCount(2);
  await page.screenshot({ path: info.outputPath('drawing.png') });

  await toolbar.getByRole('button', { name: 'Ластик' }).click();
  await stroke(page, [600, 260], [600, 360]);
  // Ластик разрезал первую линию на два куска.
  await expect(drawing.locator('path')).toHaveCount(3);
  await page.keyboard.press('Control+z');
  await expect(drawing.locator('path')).toHaveCount(2);

  await page.keyboard.press('Escape');
  await expect(toolbar).toHaveCount(0);
  await page.keyboard.press('KeyD');
  await expect(toolbar).toBeVisible();
  await toolbar.getByRole('button', { name: 'Готово' }).click();
  await expect(toolbar).toHaveCount(0);
  expect(errors).toEqual([]);
});

test.describe('телефон', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('панель карандаша помещается в экран, кнопки удобны пальцу', async ({ page }, info) => {
    const errors = await openExample(page);
    await page.getByRole('button', { name: 'Рисовать', exact: true }).click();
    const toolbar = page.getByRole('toolbar', { name: 'Рисование' });
    const box = await toolbar.boundingBox();
    expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(390);
    for (const name of ['Карандаш', 'Ластик', 'Готово']) {
      const button = await toolbar.getByRole('button', { name }).boundingBox();
      expect(button?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    await page.screenshot({ path: info.outputPath('drawing-phone.png') });
    expect(errors).toEqual([]);
  });
});
