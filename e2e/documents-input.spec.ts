import { expect, test, type Page } from '@playwright/test';

/** Пример проекта → новый документ, курсор в тексте. */
async function newDocument(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: /^Пример/ }).click();
  await page.getByRole('button', { name: /Пример 48 карточек/ }).click();
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await page
    .getByRole('complementary', { name: 'Документы' })
    .getByRole('button', { name: 'Новый документ' })
    .click();
  await editor(page).click();
  return errors;
}

const editor = (page: Page) => page.locator('.cm-content');

/** Подсказки не принимают Enter первые 75 мс после обновления списка (защита от случайного выбора). */
async function pick(page: Page) {
  await page.waitForTimeout(120);
  await page.keyboard.press('Enter');
}

test('документ: меню «/» вставляет заголовок и таблицу', async ({ page }, info) => {
  const errors = await newDocument(page);
  await page.keyboard.type('/');
  const list = page.locator('.cm-tooltip-autocomplete');
  await expect(list).toBeVisible();
  await page.screenshot({ path: info.outputPath('slash-menu.png') });
  await page.keyboard.type('загол');
  await expect(list.getByRole('option')).toHaveCount(3);
  await page.keyboard.press('ArrowDown');
  await pick(page);
  await page.keyboard.type('Таверна');
  await expect(editor(page).locator('.cm-md-h2')).toHaveText('## Таверна');
  await page.keyboard.press('Enter');
  await page.keyboard.type('/табл');
  await expect(list.getByRole('option')).toHaveCount(1);
  await pick(page);
  await expect(editor(page).locator('.cm-md-table')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('документ: горячие клавиши жирного и задачи', async ({ page }) => {
  const errors = await newDocument(page);
  await page.keyboard.type('очень важно');
  await page.keyboard.press('Shift+Home');
  await page.keyboard.press('Control+b');
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Купить меч');
  await page.keyboard.press('Control+Enter');
  await page.keyboard.press('Control+Enter');
  await page.keyboard.press('ArrowUp');
  const lines = editor(page).locator('.cm-line');
  await expect(lines.nth(0)).toHaveText('**очень важно**');
  await expect(editor(page).locator('input.cm-md-checkbox')).toBeChecked();
  await lines.nth(1).click();
  await expect(lines.nth(0)).toHaveText('очень важно');
  await expect(lines.nth(0).locator('.cm-md-strong').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('документ: оглавление переводит к разделу', async ({ page }) => {
  const errors = await newDocument(page);
  const filler = Array.from({ length: 60 }, (_, index) => `строка ${String(index)}`).join('\n');
  await page.evaluate(() => navigator.clipboard.writeText('')).catch(() => undefined);
  await page.keyboard.type('# Акт 1\n');
  await page.keyboard.insertText(`${filler}\n## Таверна\nконец`);
  await page.getByRole('button', { name: 'Оглавление' }).click();
  const outline = page.getByRole('complementary', { name: 'Оглавление' });
  await outline.getByRole('button', { name: 'Акт 1' }).click();
  await outline.getByRole('button', { name: 'Таверна' }).click();
  await expect(editor(page).locator('.cm-md-h2')).toHaveText('## Таверна');
  await expect(editor(page).locator('.cm-md-h2')).toBeInViewport();
  expect(errors).toEqual([]);
});

test('документ: на компьютере панели кнопок нет', async ({ page }) => {
  await newDocument(page);
  await expect(page.getByRole('toolbar', { name: 'Разметка' })).toBeHidden();
});

test.describe('телефон', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });

  test('документ: кнопки над клавиатурой вставляют разметку, фокус остаётся в тексте', async ({
    page,
  }, info) => {
    const errors = await newDocument(page);
    const toolbar = page.getByRole('toolbar', { name: 'Разметка' });
    await expect(toolbar).toBeVisible();
    await page.keyboard.type('Найти кузнеца');
    await toolbar.getByRole('button', { name: 'Задача' }).tap();
    await toolbar.getByRole('button', { name: 'Ссылка [[ ]]' }).tap();
    await page.keyboard.type('Гаррет');
    await expect(editor(page)).toContainText('[[Гаррет]]');
    await expect(editor(page)).toBeFocused();
    for (const button of await toolbar.getByRole('button').all()) {
      const box = await button.boundingBox();
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
    }
    await page.screenshot({ path: info.outputPath('toolbar-phone.png') });
    expect(errors).toEqual([]);
  });
});
