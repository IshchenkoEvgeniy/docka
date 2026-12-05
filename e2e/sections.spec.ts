import { expect, test, type Page } from '@playwright/test';
import { z } from 'zod';

/** Только то, что тестам нужно из выгрузки элементов фикстуры. */
const SavedSchema = z.array(
  z.object({
    data: z.object({
      title: z.string().optional(),
      scheme: z.record(z.string(), z.object({ removed: z.boolean().optional() })).optional(),
    }),
  }),
);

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

  const saved = await page.getByTestId('elements').textContent();
  expect(saved).toContain('Камин');
  // Удалённый пункт остаётся с меткой removed: так удаление сливается с другим устройством.
  expect(saved).toMatch(/"text":"Ковры","done":false,"order":\d+,"removed":true/);
  expect(errors).toEqual([]);
});

test('окно секции: заметки сохраняются; Escape выходит из текста, затем закрывает окно', async ({
  page,
}) => {
  await page.goto('/e2e/sections-fixture.html');
  await sectionNamed(page, 'Интерьеры зданий')
    .getByRole('button', { name: 'Открыть секцию «Интерьеры зданий»' })
    .click();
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
  // Вкладка заметок ставит курсор в текст: первый Escape выходит из текста, второй закрывает окно.
  await expect(notes).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toHaveCount(0);
  await expect(sections(page)).toHaveCount(8);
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

async function openSection(page: Page, title: string) {
  await sectionNamed(page, title)
    .getByRole('button', { name: `Открыть секцию «${title}»` })
    .click();
  await expect(panel(page)).toBeVisible();
}

const savedData = async (page: Page) => (await page.getByTestId('elements').textContent()) ?? '';

test('схема секции: ветки клавиатурой и кнопками, удаление ветки', async ({ page }, testInfo) => {
  await page.goto('/e2e/sections-fixture.html');
  await openSection(page, 'Грядки и урожай');
  await panel(page).getByRole('tab', { name: 'Схема' }).click();
  const node = (text: string) => panel(page).getByRole('button', { name: text, exact: true });
  await node('Грядки и урожай').focus();
  await page.keyboard.press('Tab');
  await page.keyboard.type('Полив');
  await page.keyboard.press('Enter');
  await expect(node('Полив')).toBeFocused();
  await page.keyboard.press('Enter');
  await page.keyboard.type('Удобрения');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Tab');
  await page.keyboard.type('Компост');
  await page.keyboard.press('Enter');
  await expect(node('Компост')).toBeVisible();
  const compost = await node('Компост').boundingBox();
  const fertilizer = await node('Удобрения').boundingBox();
  expect(compost && fertilizer && compost.x > fertilizer.x + fertilizer.width).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('section-scheme.png') });

  await node('Удобрения').click();
  await panel(page).getByRole('button', { name: '+ Ветка' }).click();
  await page.keyboard.press('Escape');
  await expect(panel(page)).toBeVisible();
  const scheme = () =>
    savedData(page).then((text) => {
      const all = SavedSchema.parse(JSON.parse(text));
      const fields = all.find((item) => item.data.title === 'Грядки и урожай')?.data.scheme ?? {};
      return Object.values(fields).filter((node) => node.removed !== true).length;
    });
  // Пустая новая мысль после Escape не остаётся в схеме.
  expect(await scheme()).toBe(3);

  await node('Удобрения').click();
  await page.keyboard.press('Delete');
  await expect(node('Компост')).toHaveCount(0);
  await expect(node('Полив')).toBeVisible();
  await expect(sections(page)).toHaveCount(8);
  const saved = await savedData(page);
  expect(saved).toMatch(/"text":"Компост","parentId":"[^"]+","order":[\d.]+,"removed":true/);

  await node('Грядки и урожай').dblclick();
  const rename = panel(page).getByRole('textbox', { name: 'Мысль' });
  await rename.fill('Грядки и поливка');
  await rename.press('Enter');
  await expect(sectionNamed(page, 'Грядки и поливка')).toBeVisible();
});

test('связи секции: от чего зависит и что открывает, переход к соседу', async ({ page }) => {
  await page.goto('/e2e/sections-fixture.html');
  await openSection(page, 'Грядки и урожай');
  await expect(panel(page).getByRole('tab', { name: /Связи/ })).toContainText('2');
  await panel(page).getByRole('tab', { name: /Связи/ }).click();
  const incoming = panel(page).getByRole('region', { name: 'Зависит от' });
  const outgoing = panel(page).getByRole('region', { name: 'Открывает' });
  await expect(incoming.getByRole('button')).toHaveText(['Основа: данные предметовСекция']);
  await expect(outgoing.getByRole('button')).toHaveText(['РазломСекция']);
  await outgoing.getByRole('button', { name: /Разлом/ }).click();
  await expect(panel(page).getByRole('textbox', { name: 'Название секции' })).toHaveValue('Разлом');
  await panel(page).getByRole('tab', { name: /Связи/ }).click();
  await expect(panel(page).getByText('Стрелок от секции нет')).toBeVisible();
});

test('Delete в окне не удаляет секцию с доски, отмена работает', async ({ page }) => {
  await page.goto('/e2e/sections-fixture.html');
  await sectionNamed(page, 'Интерьеры зданий').dblclick();
  await expect(panel(page)).toBeVisible();
  const first = panel(page).getByRole('checkbox', { name: 'Выполнено' }).first();
  await first.focus();
  await page.keyboard.press('Delete');
  await page.keyboard.press('Backspace');
  await expect(sections(page)).toHaveCount(8);
  await first.uncheck();
  await expect(sectionNamed(page, 'Интерьеры зданий')).toContainText('3/7');
  await page.keyboard.press('Control+z');
  await expect(sectionNamed(page, 'Интерьеры зданий')).toContainText('4/7');
});
