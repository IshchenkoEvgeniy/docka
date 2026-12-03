import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.locator('.cm-content');
const library = (page: Page) => page.getByRole('complementary', { name: 'Документы' });
const title = (page: Page) => page.getByLabel('Название документа');

async function openExample(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: /^Пример/ }).click();
  await page.getByRole('button', { name: /Пример 48 карточек/ }).click();
  return errors;
}

/** Новый документ с названием и текстом; остаётся открытым. */
async function createDocument(page: Page, name: string, text: string) {
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await library(page).getByRole('button', { name: 'Новый документ' }).click();
  await title(page).fill(name);
  await title(page).press('Enter');
  await editor(page).click();
  await page.keyboard.insertText(text);
}

/** Подсказки не принимают Enter первые 75 мс после обновления списка. */
async function pick(page: Page) {
  await page.waitForTimeout(120);
  await page.keyboard.press('Enter');
}

test('ссылки: автодополнение, переход к документу и разделу, создание по ненайденной', async ({
  page,
}, info) => {
  const errors = await openExample(page);
  await createDocument(page, 'Таверна', '# Таверна\nшум\n## Подвал\nбочки');
  await page.getByRole('button', { name: '← Назад' }).click();
  await createDocument(page, 'Сюжет', 'Герой идёт в ');
  await page.keyboard.type('[[Тав');
  await expect(page.locator('.cm-tooltip-autocomplete')).toContainText('Таверна');
  await pick(page);
  await page.keyboard.insertText(', потом в [[Таверна#Подвал]] и в [[Пещера]].\n');
  await expect(editor(page)).toContainText(
    'Герой идёт в Таверна, потом в Таверна#Подвал и в Пещера.',
  );
  await expect(editor(page).locator('.cm-md-wikilink-missing')).toHaveText('Пещера');
  await page.screenshot({ path: info.outputPath('links.png') });

  await editor(page).locator('.cm-md-wikilink', { hasText: 'Таверна#Подвал' }).click();
  await expect(title(page)).toHaveValue('Таверна');
  await expect(editor(page).locator('.cm-md-h2')).toHaveText('Подвал');
  await expect(editor(page).locator('.cm-md-h2')).toBeInViewport();

  await page.getByRole('button', { name: '← Назад' }).click();
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await library(page).getByRole('button', { name: 'Сюжет', exact: true }).click();
  await editor(page).locator('.cm-md-wikilink-missing').click();
  await page.getByRole('menuitem', { name: 'Создать документ «Пещера»' }).click();
  await expect(title(page)).toHaveValue('Пещера');
  expect(errors).toEqual([]);
});

test('ссылки: переименование оставляет старые ссылки рабочими и переписывает их по кнопке', async ({
  page,
}) => {
  const errors = await openExample(page);
  await createDocument(page, 'Таверна', 'шум');
  await page.getByRole('button', { name: '← Назад' }).click();
  await createDocument(page, 'Сюжет', 'Идём в [[Таверна]].\n');
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await library(page).getByRole('button', { name: 'Действия: Таверна' }).click();
  await page.getByRole('menuitem', { name: 'Открыть' }).click();
  await title(page).fill('Трактир');
  await title(page).press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'Документ переименован' })).toBeVisible();
  await page.getByRole('button', { name: 'Обновить ссылки' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Обновлено ссылок: 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await library(page).getByRole('button', { name: 'Сюжет', exact: true }).click();
  await expect(editor(page)).toContainText('Идём в Трактир.');
  await expect(editor(page).locator('.cm-md-wikilink-found')).toHaveText('Трактир');
  expect(errors).toEqual([]);
});

test('ссылки: на доску ведёт переход к доске', async ({ page }) => {
  const errors = await openExample(page);
  await createDocument(page, 'Сюжет', 'Карта: ');
  await page.keyboard.type('[[Прим');
  await expect(page.locator('.cm-tooltip-autocomplete')).toContainText('Доска');
  await pick(page);
  await page.keyboard.press('Enter');
  await editor(page).locator('.cm-md-wikilink').click();
  await expect(page.locator('[data-canvas-background]').first()).toBeVisible();
  expect(errors).toEqual([]);
});
