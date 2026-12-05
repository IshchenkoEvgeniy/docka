import { expect, test, type Page } from '@playwright/test';

const sections = (page: Page) => page.locator('[data-view]');
const sectionNamed = (page: Page, title: string) =>
  sections(page).filter({ has: page.getByTitle(title, { exact: true }) });

async function menuOf(page: Page, title: string, item: string) {
  const box = await sectionNamed(page, title).boundingBox();
  if (box === null) throw new Error(`нет секции ${title}`);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
  await page.getByRole('menuitem', { name: item, exact: true }).click();
}

for (const theme of ['light', 'dark']) {
  test(`секции карты: цвета легенды, прогресс и мини-вид (${theme})`, async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => {
      errors.push(error.message);
    });
    await page.goto(`/e2e/sections-fixture.html?theme=${theme}`);
    await expect(sections(page)).toHaveCount(8);
    const interiors = sectionNamed(page, 'Интерьеры зданий');
    await expect(interiors).toHaveAttribute('data-status', 'inProgress');
    await expect(interiors.getByRole('progressbar', { name: 'Задачи: 4 из 7' })).toBeVisible();
    await expect(interiors).toContainText('4/7');
    await expect(sectionNamed(page, 'Основа: данные предметов')).toHaveCSS(
      'border-top-style',
      'dashed',
    );
    const mini = sectionNamed(page, 'Конвейеры');
    await expect(mini).toHaveAttribute('data-view', 'mini');
    await expect(mini.getByRole('progressbar')).toHaveCount(0);
    await page.getByTitle('Масштаб 100 %', { exact: true }).click();
    await page.screenshot({ path: testInfo.outputPath(`sections-${theme}.png`) });
    expect(errors).toEqual([]);
  });
}

test('секция: вид, статус и «основа» из меню, новая секция из «Ещё»', async ({ page }) => {
  await page.goto('/e2e/sections-fixture.html');
  await expect(sections(page)).toHaveCount(8);
  const rift = sectionNamed(page, 'Разлом');
  await menuOf(page, 'Разлом', 'Вид: мини');
  await expect(rift).toHaveAttribute('data-view', 'mini');
  await expect(rift).toContainText('0/6');
  await menuOf(page, 'Разлом', 'Сделано');
  await expect(rift).toHaveAttribute('data-status', 'done');
  await menuOf(page, 'Разлом', 'Основа (пунктирная рамка)');
  await expect(rift).toHaveCSS('border-top-style', 'dashed');
  await menuOf(page, 'Разлом', 'Без статуса');
  await expect(rift).not.toHaveAttribute('data-status');
  await page.getByRole('button', { name: 'Ещё', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Секция', exact: true }).click();
  await expect(sections(page)).toHaveCount(9);
  await expect(sectionNamed(page, 'Новая секция')).toHaveAttribute('data-view', 'pill');
});
