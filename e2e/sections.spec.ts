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

const panel = (page: Page) => page.locator('[data-element-panel]');

test('окно секции: задачи, заметки, статус и закрытие', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => {
    errors.push(error.message);
  });
  await page.goto('/e2e/sections-fixture.html');
  const interiors = sectionNamed(page, 'Интерьеры зданий');
  await interiors.getByRole('button', { name: 'Открыть секцию «Интерьеры зданий»' }).click();
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByRole('tab', { name: /Задачи/ })).toContainText('4/7');
  await expect(panel(page).getByRole('checkbox', { name: 'Выполнено' })).toHaveCount(7);

  await panel(page).getByRole('checkbox', { name: 'Выполнено' }).nth(4).check();
  await expect(interiors).toContainText('5/7');

  await panel(page).getByRole('button', { name: '+ Задача' }).click();
  await page.keyboard.type('Камин');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Ковры');
  await page.keyboard.press('Escape');
  await expect(interiors).toContainText('5/9');
  await panel(page).getByRole('button', { name: 'Удалить задачу' }).last().click();
  await expect(interiors).toContainText('5/8');
  await expect(sections(page)).toHaveCount(8);

  const title = panel(page).getByRole('textbox', { name: 'Название секции' });
  await title.fill('Интерьеры и мебель');
  await title.press('Enter');
  await expect(sectionNamed(page, 'Интерьеры и мебель')).toBeVisible();

  await panel(page).getByRole('combobox', { name: 'Статус' }).selectOption({ label: 'Сделано' });
  await expect(sectionNamed(page, 'Интерьеры и мебель')).toHaveAttribute('data-status', 'done');
  await panel(page).getByRole('checkbox', { name: 'Основа (пунктирная рамка)' }).check();
  await expect(sectionNamed(page, 'Интерьеры и мебель')).toHaveCSS('border-top-style', 'dashed');

  await panel(page).getByRole('tab', { name: 'Заметки' }).click();
  const notes = panel(page).locator('[contenteditable="true"]');
  await notes.click();
  await page.keyboard.type('Свет из окон зависит от времени суток.');
  await page.keyboard.press('Escape');
  await panel(page)
    .getByRole('tab', { name: /Задачи/ })
    .click();
  await panel(page).getByRole('tab', { name: 'Заметки' }).click();
  await expect(notes).toContainText('Свет из окон зависит от времени суток.');
  const saved = await page.getByTestId('elements').textContent();
  expect(saved).toContain('Камин');
  // Удалённый пункт остаётся с меткой removed: так удаление сливается с другим устройством.
  expect(saved).toMatch(/"text":"Ковры","done":false,"order":\d+,"removed":true/);

  // Вкладка заметок ставит курсор в текст: первый Escape выходит из текста, второй закрывает окно.
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(sections(page)).toHaveCount(8);
  expect(errors).toEqual([]);
});

test('окно секции: двойной щелчок по мини-виду и пункт меню «Открыть»', async ({ page }) => {
  await page.goto('/e2e/sections-fixture.html');
  await sectionNamed(page, 'Конвейеры').dblclick();
  await expect(panel(page)).toBeVisible();
  await expect(panel(page).getByText('Задач пока нет')).toBeVisible();
  await panel(page).getByRole('button', { name: 'Закрыть' }).click();
  await expect(panel(page)).toHaveCount(0);
  await menuOf(page, 'Разлом', 'Открыть');
  await expect(panel(page).getByRole('textbox', { name: 'Название секции' })).toHaveValue('Разлом');
});

test('окно секции на телефоне — на весь экран', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await page.goto('/e2e/sections-fixture.html?theme=dark');
  await sectionNamed(page, 'Интерьеры зданий')
    .getByRole('button', { name: 'Открыть секцию «Интерьеры зданий»' })
    .click();
  const box = await panel(page).boundingBox();
  expect(box?.width).toBe(390);
  await page.screenshot({ path: testInfo.outputPath('section-panel-phone.png') });
});

for (const theme of ['light', 'dark']) {
  test(`окно секции: вид (${theme})`, async ({ page }, testInfo) => {
    await page.goto(`/e2e/sections-fixture.html?theme=${theme}`);
    await sectionNamed(page, 'Интерьеры зданий')
      .getByRole('button', { name: 'Открыть секцию «Интерьеры зданий»' })
      .click();
    await expect(panel(page)).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath(`section-panel-${theme}.png`) });
  });
}
