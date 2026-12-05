import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.getByLabel('Текст документа', { exact: true });
const library = (page: Page) => page.getByRole('complementary', { name: 'Документы' });
const title = (page: Page) => page.getByLabel('Название документа', { exact: true });

async function openProject(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: /^Пример/ }).click();
  await page.getByRole('button', { name: /Пример 48 карточек/ }).click();
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
}

async function createDocument(page: Page, name: string) {
  await library(page).getByRole('button', { name: 'Новый документ' }).click();
  await title(page).fill(name);
  await title(page).press('Enter');
  await editor(page).click();
}

async function findInTable(page: Page, value: string) {
  const table = page.getByRole('table', { name: 'Таблица' });
  await editor(page).press('Control+f');
  const search = page.getByRole('searchbox', { name: 'Поиск по странице' });
  await search.fill(value);
  await search.press('Enter');
  await expect(table.locator('[data-search-match=true] input')).toHaveValue(value);
  await search.press('Escape');
  await expect(table).toBeVisible();
}

async function tableCommand(page: Page, name: string) {
  const more = page.getByRole('button', { name: 'Действия с таблицей', exact: true });
  await more.locator('../..').hover();
  await more.click();
  await page
    .getByRole('group', { name: 'Действия с таблицей' })
    .getByRole('button', { name, exact: true })
    .click();
}

async function pasteInventory(page: Page) {
  const first = page.getByLabel('Строка 1, столбец 1', { exact: true });
  await first.focus();
  const grid = Array.from(
    { length: 20 },
    (_, index) => `Предмет ${String(index + 1)}\t${String(index + 10)}`,
  ).join('\r\n');
  await first.evaluate((input, text) => {
    const clipboard = new DataTransfer();
    clipboard.setData('text/plain', text);
    input.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true, cancelable: true }),
    );
  }, grid);
  return first;
}

test('таблица принимает диапазон из 20 предметов, меняет строки и столбцы и ведёт по Tab', async ({
  page,
}, info) => {
  await openProject(page);
  await createDocument(page, 'Снаряжение');
  await page.keyboard.type('/табл');
  await page.getByRole('option', { name: 'Таблица', exact: true }).click();
  const first = await pasteInventory(page);
  const table = page.getByRole('table', { name: 'Таблица' });
  await expect(table.getByRole('row')).toHaveCount(21);
  await expect(page.getByLabel('Строка 20, столбец 1', { exact: true })).toHaveValue('Предмет 20');
  await page.getByRole('button', { name: '+ Столбец', exact: true }).click();
  const rarity = page.getByLabel('Заголовок столбца 3', { exact: true });
  await rarity.fill('Редкость');
  await rarity.press('Tab');
  await expect(first).toBeFocused();
  await first.press('Tab');
  await expect(page.getByLabel('Строка 1, столбец 2', { exact: true })).toBeFocused();
  await page.getByLabel('Строка 1, столбец 2', { exact: true }).click({ button: 'right' });
  await page
    .getByRole('group', { name: 'Действия с таблицей' })
    .getByRole('button', { name: 'Переместить строку вниз' })
    .click();
  await expect(first).toHaveValue('Предмет 2');
  await expect(page.getByLabel('Строка 2, столбец 1', { exact: true })).toHaveValue('Предмет 1');
  await tableCommand(page, 'Удалить строку');
  await expect(table.getByRole('row')).toHaveCount(20);
  await rarity.focus();
  await tableCommand(page, 'Переместить столбец влево');
  await expect(page.getByLabel('Заголовок столбца 2', { exact: true })).toHaveValue('Редкость');
  await page.getByLabel('Заголовок столбца 3', { exact: true }).focus();
  await tableCommand(page, 'Удалить столбец');
  await expect(table.getByRole('columnheader')).toHaveCount(2);
  const end = page.getByLabel('Строка 19, столбец 2', { exact: true });
  await end.press('Tab');
  await expect(table.getByRole('row')).toHaveCount(21);
  await expect(page.getByLabel('Строка 20, столбец 1', { exact: true })).toBeFocused();
  await page.getByRole('button', { name: 'Исходный Markdown', exact: true }).click();
  await expect(editor(page)).toContainText('| Столбец 1 | Редкость |');
  await page.getByRole('button', { name: 'Исходный Markdown', exact: true }).click();
  await findInTable(page, 'Предмет 20');
  await page.getByRole('button', { name: '+ Столбец', exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('catalog-table.png') });
});

test('две панели работают одновременно, исходящие ссылки открывают документ', async ({
  page,
}, info) => {
  await openProject(page);
  await library(page).getByRole('button', { name: 'Закрепить библиотеку' }).click();
  await createDocument(page, 'Локация');
  await createDocument(page, 'Квест');
  await page.keyboard.insertText('## Завязка\n\nПереходим в [[Локация]].');
  const outline = page.getByRole('button', { name: 'Оглавление', exact: true });
  await outline.click();
  const header = outline.locator('xpath=ancestor::header');
  await expect(header.getByRole('tab', { name: 'Квест', exact: true })).toBeVisible();
  // При закреплённой библиотеке команды должны оставаться в одной строке.
  await expect.poll(async () => (await header.boundingBox())?.height ?? Infinity).toBeLessThan(48);
  const sidebar = page.getByRole('group', { name: 'Правая панель' });
  await expect(sidebar).toBeVisible();
  const filter = library(page).getByRole('searchbox', { name: 'Документы по названию' });
  await filter.fill('Квест');
  await expect(library(page).getByRole('button', { name: 'Квест', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(library(page).getByRole('button', { name: 'Локация', exact: true })).toHaveCount(0);
  await filter.clear();
  await sidebar.getByRole('button', { name: 'Исходящие' }).click();
  await page.screenshot({ path: info.outputPath('document-panels.png') });
  await page
    .getByRole('region', { name: 'Исходящие' })
    .getByRole('button', { name: 'Локация' })
    .click();
  await expect(title(page)).toHaveValue('Локация');
  await expect(sidebar.getByRole('button', { name: 'Исходящие' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});

test('границы панелей меняют ширину мышью и с клавиатуры', async ({ page }) => {
  await openProject(page);
  await library(page).getByRole('button', { name: 'Закрепить библиотеку' }).click();
  await createDocument(page, 'Квест');
  await page.getByRole('button', { name: 'Оглавление', exact: true }).click();
  const left = page.getByRole('separator', { name: 'Изменить ширину библиотеки' });
  const right = page.getByRole('separator', { name: 'Изменить ширину правой панели' });
  for (const [handle, dx] of [
    [left, 60],
    [right, -60],
  ] as const) {
    const box = await handle.boundingBox();
    if (box === null) throw new Error('Граница панели скрыта');
    const before = Number(await handle.getAttribute('aria-valuenow'));
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + dx, y, { steps: 4 });
    await page.mouse.up();
    await expect(handle).toHaveAttribute('aria-valuenow', String(before + 60));
    await expect
      .poll(async () => Math.round((await handle.boundingBox())?.x ?? 0))
      .toBe(Math.round(box.x + dx));
    await handle.press(dx > 0 ? 'ArrowLeft' : 'ArrowRight');
    await expect(handle).toHaveAttribute('aria-valuenow', String(before + 44));
  }
  await createDocument(page, 'Локация');
  await expect(left).toHaveAttribute('aria-valuenow', '292');
  await expect(right).toHaveAttribute('aria-valuenow', '300');
});

test('левая библиотека открывается вместе с документом и переключается из шапки', async ({
  page,
}, info) => {
  await openProject(page);
  await createDocument(page, 'Квест');
  const toggle = page.getByRole('button', { name: 'Документы', exact: true });
  const divider = page.getByRole('separator', { name: 'Изменить ширину библиотеки' });
  await expect(divider).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await library(page).getByRole('button', { name: 'Закрыть' }).click();
  await expect(library(page)).toBeHidden();
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await toggle.click();
  await expect(divider).toBeVisible();
  await expect(library(page).getByRole('button', { name: 'Квест', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(editor(page)).toBeVisible();
  await page.screenshot({ path: info.outputPath('library-default.png') });
});

test('поиск, форматирование, режим чтения и перестановка блоков', async ({ page }) => {
  await openProject(page);
  await createDocument(page, 'План');
  const text = editor(page);
  await page.keyboard.insertText('Первый склад\n\nРечной склад\n\n- [ ] Задача');
  await text.press('Control+Home');
  await text.press('Shift+End');
  const formatting = page.getByRole('toolbar', { name: 'Форматирование выделения' });
  await formatting.getByRole('button', { name: /Жирн/ }).click();
  await text.press('Control+f');
  const search = page.getByRole('searchbox', { name: 'Поиск по странице' });
  await search.fill('Речной склад');
  await search.press('Enter');
  await expect(text.locator('.cm-searchMatch-selected')).toHaveText('Речной склад');
  await search.press('Escape');
  await page.getByRole('button', { name: 'Действия с блоком', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Переместить блок вверх' }).click();
  await expect(text.locator('.cm-line').first()).toHaveText('Речной склад');
  await page.getByRole('button', { name: 'Действия с блоком', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Дублировать блок' }).click();
  await expect(text.getByText('Речной склад', { exact: true })).toHaveCount(2);
  await page.getByRole('button', { name: 'Режим чтения', exact: true }).click();
  await expect(text).toHaveAttribute('contenteditable', 'false');
  await expect(page.getByRole('heading', { name: 'План' })).toBeVisible();
  await expect(text.locator('input.cm-md-checkbox')).toBeDisabled();
  await text.press('Control+z');
  await expect(text.getByText('Речной склад', { exact: true })).toHaveCount(2);
  await expect(text.locator('.cm-md-strong')).toHaveText('Первый склад');
  await page.getByRole('button', { name: 'Режим чтения', exact: true }).click();
  await expect(text).toHaveAttribute('contenteditable', 'true');
});

test('закреплённая библиотека и вкладки восстанавливают позицию страницы', async ({
  page,
}, info) => {
  await openProject(page);
  await library(page).getByRole('button', { name: 'Закрепить библиотеку' }).click();
  await createDocument(page, 'Квест');
  const text = editor(page);
  await page.keyboard.insertText(
    Array.from({ length: 80 }, (_, index) => `Этап ${String(index + 1)}`).join('\n\n'),
  );
  const bottom = text.getByText('Этап 80', { exact: true });
  await expect(bottom).toBeInViewport();
  const readScroll = () =>
    page.getByRole('article').evaluate((element) => element.parentElement?.scrollTop ?? 0);
  await expect.poll(readScroll).toBeGreaterThan(400);
  const scroll = await readScroll();
  await expect(library(page)).toBeVisible();
  await createDocument(page, 'Локация');
  await page.keyboard.insertText('Локация у реки');
  await page.getByRole('tab', { name: 'Локация', exact: true }).press('ArrowLeft');
  await expect(page.getByRole('tab', { name: 'Квест', exact: true })).toBeFocused();
  await expect(title(page)).toHaveValue('Квест');
  await expect.poll(async () => Math.abs((await readScroll()) - scroll)).toBeLessThan(24);
  await page.keyboard.press('Control+f');
  const search = page.getByRole('searchbox', { name: 'Поиск по странице' });
  await expect(search).toBeFocused();
  await search.press('Escape');
  await editor(page).press('End');
  await page.keyboard.insertText(' — продолжение');
  await expect(text.getByText('Этап 80 — продолжение', { exact: true })).toBeInViewport();
  await page.screenshot({ path: info.outputPath('pinned-workspace.png') });
  await page.getByRole('button', { name: 'Закрыть вкладку «Квест»' }).click();
  await expect(title(page)).toHaveValue('Локация');
  await expect(page.getByRole('tab', { name: 'Квест', exact: true })).toHaveCount(0);
});
