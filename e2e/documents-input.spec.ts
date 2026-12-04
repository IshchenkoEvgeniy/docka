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
  await expect(list.getByRole('option')).toHaveCount(4);
  await expect(list.locator('.document-command-hint').last()).toHaveText('####');
  await page.keyboard.press('ArrowDown');
  await pick(page);
  await page.keyboard.type('Таверна');
  await expect(editor(page).locator('.cm-md-h2')).toHaveText('## Таверна');
  await page.keyboard.press('Enter');
  await page.keyboard.type('- /табл');
  await expect(list.getByRole('option')).toHaveCount(1);
  await pick(page);
  await page.keyboard.type('После таблицы');
  const table = editor(page).getByRole('table', { name: 'Таблица' });
  await expect(table.getByRole('columnheader')).toHaveCount(2);
  await expect(table.getByRole('row')).toHaveCount(2);
  await expect(editor(page).getByText('После таблицы', { exact: true })).toBeVisible();
  await expect(table.getByLabel('Заголовок столбца 1')).toHaveValue('Столбец 1');
  const cell = table.getByLabel('Строка 1, столбец 1');
  await cell.fill('Меч | щит');
  await cell.press('Enter');
  await expect(cell).toHaveValue('Меч | щит');
  await editor(page).press('Control+z');
  await expect(cell).toHaveValue('');
  await editor(page).press('Control+y');
  await expect(cell).toHaveValue('Меч | щит');
  await page.screenshot({ path: info.outputPath('live-table.png') });
  const mode = page.getByRole('button', { name: 'Исходный Markdown' });
  await mode.click();
  const lines = editor(page).locator('.cm-line');
  await expect(lines.getByText('| Столбец 1 | Столбец 2 |', { exact: true })).toBeVisible();
  await expect(lines.getByText('| --- | --- |', { exact: true })).toBeVisible();
  await expect(editor(page)).toContainText('Меч \\| щит');
  await expect(table).toHaveCount(0);
  await mode.click();
  await expect(cell).toHaveValue('Меч | щит');
  expect(errors).toEqual([]);
});

test('таблица из меню «/» в исходнике сохраняет текст слева и справа', async ({ page }) => {
  const errors = await newDocument(page);
  const text = editor(page);
  const mode = page.getByRole('button', { name: 'Исходный Markdown' });
  await mode.click();
  await text.press('Home');
  await page.keyboard.insertText('До  После');
  await page.keyboard.press('Home');
  for (let index = 0; index < 3; index += 1) await page.keyboard.press('ArrowRight');
  await page.keyboard.type('/табл');
  await page.getByRole('option', { name: 'Таблица', exact: true }).click();
  await expect(text.getByText('До', { exact: true })).toBeVisible();
  await expect(text.getByText('| Столбец 1 | Столбец 2 |', { exact: true })).toBeVisible();
  await expect(text.getByText('После', { exact: true })).toBeVisible();
  await mode.click();
  await expect(text.getByRole('table', { name: 'Таблица' }).getByRole('row')).toHaveCount(2);
  expect(errors).toEqual([]);
});

const SLASH_BLOCKS = [
  ['загол', 'Заголовок 1', 'Текст', '# Текст', '.cm-md-h1'],
  ['загол', 'Заголовок 2', 'Текст', '## Текст', '.cm-md-h2'],
  ['загол', 'Заголовок 3', 'Текст', '### Текст', '.cm-md-h3'],
  ['спис', 'Список', 'Текст', '- Текст', '.cm-md-bullet'],
  ['нум', 'Нумерованный список', 'Текст', '1. Текст', '.cm-line'],
  ['зада', 'Задача', 'Текст', '- [ ] Текст', '.cm-md-checkbox'],
  ['цит', 'Цитата', 'Текст', '> Текст', '.cm-md-quote'],
  ['выно', 'Выноска', 'Текст', '> [!note]', '.cm-md-callout-label'],
  ['код', 'Блок кода', 'a | b', '```', '.cm-md-code'],
  ['разд', 'Разделитель', '', '***', '.cm-md-rule'],
] as const;

for (const source of [false, true]) {
  test(`все текстовые блоки меню «/» в режиме ${source ? 'Markdown' : 'живого просмотра'}`, async ({
    page,
  }) => {
    const errors = await newDocument(page);
    const text = editor(page);
    if (source) await page.getByRole('button', { name: 'Исходный Markdown' }).click();
    for (const [query, label, typed, raw, selector] of SLASH_BLOCKS) {
      await test.step(label, async () => {
        await text.press('Control+a');
        await text.press('Backspace');
        await page.keyboard.type(`/${query}`);
        await page.getByRole('option', { name: label, exact: true }).click();
        if (typed !== '') await page.keyboard.insertText(typed);
        await page.getByLabel('Название документа').focus();
        if (source)
          await expect(text.getByText(raw, { exact: true })).toHaveCount(
            label === 'Блок кода' ? 2 : 1,
          );
        else await expect(text.locator(selector).first()).toBeVisible();
        if (label === 'Блок кода') {
          await expect(text.getByText('a | b', { exact: true })).toBeVisible();
          if (!source) await expect(text.getByText(raw, { exact: true })).toHaveCount(0);
        }
        if (label === 'Выноска' && !source) {
          await expect(text.locator(selector)).toHaveText('Заметка');
        }
        if (label === 'Разделитель' && !source) {
          await text.press('Control+End');
          await page.keyboard.type('Текст между разделителями\n/разд');
          await page.getByRole('option', { name: 'Разделитель', exact: true }).click();
          await expect(text.locator(selector)).toHaveCount(2);
          await expect(text.getByText('Текст между разделителями', { exact: true })).toBeVisible();
        }
      });
    }
    expect(errors).toEqual([]);
  });
}

test('вложение из меню «/» открывает выбор файла и вставляет ссылку', async ({ page }) => {
  const errors = await newDocument(page);
  await page.keyboard.type('/файл');
  const chosen = page.waitForEvent('filechooser');
  await page.getByRole('option', { name: 'Картинка или файл' }).click();
  await (
    await chosen
  ).setFiles({
    name: 'План.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('Текст плана'),
  });
  await page.getByLabel('Название документа').focus();
  await expect(editor(page).locator('.cm-md-file')).toHaveText('План');
  await page.getByRole('button', { name: 'Исходный Markdown' }).click();
  await expect(editor(page)).toContainText(/\[План\]\(assets\/[a-f0-9]{64}\.txt\)/);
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

  test('широкая таблица прокручивается внутри документа и сохраняет размер ячеек', async ({
    page,
  }) => {
    await newDocument(page);
    await page.keyboard.insertText(
      '| А | Б | В | Г | Д |\n| --- | --- | --- | --- | --- |\n| 1 | 2 | 3 | 4 | 5 |',
    );
    const table = page.getByRole('table', { name: 'Таблица' });
    await expect(table).toBeVisible();
    const cell = table.getByLabel('Строка 1, столбец 1', { exact: true });
    expect((await cell.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    const addRow = page.getByRole('button', { name: '+ Строка', exact: true });
    await expect(addRow.locator('..')).toHaveCSS('opacity', '0');
    await cell.tap();
    await expect(addRow.locator('..')).toHaveCSS('opacity', '1');
    const frame = table.locator('..');
    expect(
      await frame.evaluate((element) => element.scrollWidth - element.clientWidth),
    ).toBeGreaterThan(0);
    const scroller = editor(page).locator('xpath=ancestor::div[contains(@class,"cm-scroller")]');
    expect(await scroller.evaluate((element) => element.scrollWidth - element.clientWidth)).toBe(0);
  });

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
