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

async function createDocument(page: Page, name: string, text: string) {
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await library(page).getByRole('button', { name: 'Новый документ' }).click();
  await title(page).fill(name);
  await title(page).press('Enter');
  await editor(page).click();
  await page.keyboard.insertText(text);
}

test('индекс: «Ссылаются сюда», поиск по разделу документа, теги в тексте', async ({
  page,
}, info) => {
  const errors = await openExample(page);
  await createDocument(
    page,
    'Таверна',
    '# Таверна\nшум\n## Подвал\nкрысиный король прячется здесь',
  );
  await page.getByRole('button', { name: '← Назад' }).click();
  await createDocument(
    page,
    'Сюжет',
    'Идём в [[Таверна]] #сюжет\n- [ ] спуститься в [[Таверна#Подвал]]',
  );
  await expect(editor(page).locator('.cm-md-tag')).toHaveText('#сюжет');

  await editor(page).locator('.cm-md-wikilink').first().click();
  await expect(title(page)).toHaveValue('Таверна');
  await page.getByRole('button', { name: 'Ссылки', exact: true }).click();
  const panel = page.getByRole('complementary', { name: 'Ссылаются сюда' });
  await expect(panel.getByRole('button', { name: /Сюжет/ })).toBeVisible();
  await expect(panel).toContainText('спуститься в [[Таверна#Подвал]]');
  await page.screenshot({ path: info.outputPath('backlinks.png') });
  await panel.getByRole('button', { name: /Сюжет/ }).click();
  await expect(title(page)).toHaveValue('Сюжет');

  await page.getByRole('button', { name: '← Назад' }).click();
  await page.getByRole('button', { name: 'Поиск', exact: true }).click();
  await page.getByLabel('Искать доски, карточки, документы, сущности и команды…').fill('крысиный');
  const result = page.getByRole('option', { name: /Таверна › Подвал/ });
  await expect(result).toBeVisible();
  await result.click();
  await expect(title(page)).toHaveValue('Таверна');
  await expect(editor(page).locator('.cm-md-h2')).toBeInViewport();
  expect(errors).toEqual([]);
});
