import { expect, test, type Locator, type Page } from '@playwright/test';

const library = (page: Page) => page.getByRole('complementary', { name: 'Документы' });
const title = (page: Page) => page.getByLabel('Название документа');
const editor = (page: Page) => page.locator('.cm-content').first();
const card = (page: Page) => page.locator('[data-element-id]').filter({ hasText: 'Сюжет' }).first();

async function blockOnBoard(page: Page, text: string, cursor: string | ((page: Page) => Locator)) {
  await page.goto('/');
  await page.getByRole('button', { name: /^Пример/ }).click();
  await page.getByRole('button', { name: /Пример 48 карточек/ }).click();
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await library(page).getByRole('button', { name: 'Новый документ' }).click();
  await title(page).fill('Сюжет');
  await title(page).press('Enter');
  await editor(page).click();
  await page.keyboard.insertText(text);
  await (typeof cursor === 'string' ? editor(page).getByText(cursor) : cursor(page)).click();
  await page.getByRole('button', { name: 'На доску', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Блок под курсором' }).click();
  await expect(card(page)).toBeVisible();
}

async function chooseView(page: Page, view: RegExp) {
  // Щелчок по шапке карточки координатами: так же, как пользователь.
  const box = await card(page).boundingBox();
  if (box === null) throw new Error('нет карточки');
  await page.mouse.click(box.x + 20, box.y + 10, { button: 'right' });
  await page.getByRole('menuitem', { name: view }).click();
  // Ручки размера выделенной карточки закрывают её края на мелком масштабе.
  await page.keyboard.press('Escape');
}

test('вид «чек-лист»: флажок на карточке отмечает задачу в документе', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await blockOnBoard(page, '- [ ] Пролог\n- [ ] Диалог\n\nХвост', 'Диалог');
  await chooseView(page, /Вид: чек-лист/);
  await expect(card(page)).toContainText('Сделано 0 из 2');
  await card(page).getByRole('checkbox', { name: 'Диалог' }).check();
  await expect(card(page)).toContainText('Сделано 1 из 2');
  await page.screenshot({ path: info.outputPath('checklist.png') });
  await card(page).getByRole('button', { name: 'Открыть документ «Сюжет»' }).click();
  await expect(editor(page).locator('input.cm-md-checkbox').nth(1)).toBeChecked();
  expect(errors).toEqual([]);
});

test('вид «таблица»: правка ячейки на карточке меняет таблицу в документе', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await blockOnBoard(
    page,
    '| Имя | Роль |\n| --- | --- |\n| Гаррет | трактирщик |\n\nХвост',
    (page) => editor(page).getByLabel('Строка 1, столбец 1'),
  );
  await chooseView(page, /Вид: таблица/);
  const cell = card(page).getByRole('textbox', { name: 'Ячейка таблицы' }).nth(3);
  await expect(cell).toHaveValue('трактирщик');
  await cell.fill('хозяин');
  await cell.press('Enter');
  await card(page).getByRole('button', { name: 'Открыть документ «Сюжет»' }).click();
  await expect(editor(page).getByLabel('Строка 1, столбец 2')).toHaveValue('хозяин');
  expect(errors).toEqual([]);
});

test('вид «таблица»: Ctrl+Z отменяет сначала набранное, потом записанную ячейку', async ({
  page,
}) => {
  await blockOnBoard(
    page,
    '| Имя | Роль |\n| --- | --- |\n| Гаррет | трактирщик |\n\nХвост',
    (page) => editor(page).getByLabel('Строка 1, столбец 1'),
  );
  await chooseView(page, /Вид: таблица/);
  const cells = card(page).getByRole('textbox', { name: 'Ячейка таблицы' });
  await cells.nth(2).fill('Гаррет Старый');
  await cells.nth(2).press('Enter');
  await cells.nth(3).click();
  await cells.nth(3).press('End');
  await page.keyboard.type('X');
  await page.keyboard.press('Control+z');
  await expect(cells.nth(2)).toHaveValue('Гаррет Старый');
  await expect(cells.nth(3)).toHaveValue('трактирщик');
  await page.keyboard.press('Control+z');
  await expect(cells.nth(2)).toHaveValue('Гаррет');
  await expect(cells.nth(3)).toHaveValue('трактирщик');
});

test('вид «майнд-карта»: вложенный список деревом, правка текста видна на карте', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await blockOnBoard(
    page,
    '- Побег\n  - Через вентиляцию\n  - Подкупить охранника\n    - Нужны деньги\n\nХвост',
    'Через вентиляцию',
  );
  await chooseView(page, /Вид: майнд-карта/);
  await expect(card(page).getByTitle('Побег')).toBeVisible();
  await expect(card(page).getByTitle('Нужны деньги')).toBeVisible();
  await page.screenshot({
    path: info.outputPath('mindmap.png'),
    clip: (await card(page).boundingBox()) ?? undefined,
  });
  await card(page).getByRole('button', { name: 'Открыть документ «Сюжет»' }).click();
  await editor(page).getByText('Нужны деньги').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' и ключ');
  await page.getByRole('button', { name: '← Назад' }).click();
  await expect(card(page).getByTitle('Нужны деньги и ключ')).toBeVisible();
  expect(errors).toEqual([]);
});

test('вид «майнд-карта»: ветки добавляются, переименовываются и удаляются на карте', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await blockOnBoard(page, '- Побег\n  - Вентиляция\n  - Охранник\n\nХвост', 'Вентиляция');
  await chooseView(page, /Вид: майнд-карта/);
  await card(page).getByRole('button', { name: 'Побег', exact: true }).click();
  await card(page).getByRole('button', { name: '+ Ветка' }).click();
  const name = card(page).getByRole('textbox', { name: 'Название ветки' });
  await name.fill('Подкоп');
  await name.press('Enter');
  await card(page).getByRole('button', { name: 'Вентиляция', exact: true }).click();
  await page.keyboard.press('Tab');
  await name.fill('Решётка');
  await name.press('Enter');
  await card(page).getByRole('button', { name: 'Охранник', exact: true }).click();
  await page.keyboard.press('Delete');
  await expect(card(page).getByRole('button', { name: 'Охранник', exact: true })).toHaveCount(0);
  await expect(card(page)).toBeVisible();
  await card(page).getByRole('button', { name: 'Открыть документ «Сюжет»' }).click();
  await expect(editor(page)).toContainText('Подкоп');
  const source = (await editor(page).textContent()) ?? '';
  expect(source).toContain('Вентиляция');
  expect(source).toContain('Решётка');
  expect(source).toContain('Подкоп');
  expect(source).not.toContain('Охранник');
  expect(errors).toEqual([]);
});

test('вид «колонки»: перенос карточки и новая карточка меняют разделы документа', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await blockOnBoard(
    page,
    '## Задачи\n### Надо\n- Пролог\n- Диалог\n### Готово\n- Карта\n\n## Хвост',
    'Задачи',
  );
  await chooseView(page, /Вид: колонки/);
  const todo = card(page).getByRole('region', { name: 'Надо' });
  await expect(todo).toContainText('Диалог');
  await todo.getByRole('button', { name: 'В колонку «Готово»' }).nth(1).click();
  await expect(card(page).getByRole('region', { name: 'Готово' })).toContainText('Диалог');
  const add = card(page).getByRole('textbox', { name: 'Новая карточка в «Надо»' });
  await add.fill('Эпилог');
  await add.press('Enter');
  await expect(todo).toContainText('Эпилог');
  await page.screenshot({ path: info.outputPath('columns.png') });
  await card(page).getByRole('button', { name: 'Открыть документ «Сюжет»' }).click();
  const lines = await editor(page).locator('.cm-line').allTextContents();
  expect(lines.join('\n')).toContain('Надо\n• Пролог\n• Эпилог\nГотово\n• Карта\n• Диалог');
  expect(errors).toEqual([]);
});
