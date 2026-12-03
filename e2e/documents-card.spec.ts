import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.locator('.cm-content');
const library = (page: Page) => page.getByRole('complementary', { name: 'Документы' });
const title = (page: Page) => page.getByLabel('Название документа');
const card = (page: Page, text: string) =>
  page.locator('[data-element-id]').filter({ hasText: text }).first();

async function openExample(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: /^Пример/ }).click();
  await page.getByRole('button', { name: /Пример 48 карточек/ }).click();
  return errors;
}

async function documentMenu(page: Page, name: string, item: string) {
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await library(page)
    .getByRole('button', { name: `Действия: ${name}`, exact: true })
    .click();
  await page.getByRole('menuitem', { name: item }).click();
}

test('карточка документа: на доску, открыть, где лежит, удаление с вопросом, копия', async ({
  page,
}, info) => {
  const errors = await openExample(page);
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await library(page).getByRole('button', { name: 'Новый документ' }).click();
  await title(page).fill('Сюжет');
  await title(page).press('Enter');
  await editor(page).click();
  await page.keyboard.insertText('# Акт 1\nГерой просыпается в трюме.');
  await page.getByRole('button', { name: '← Назад' }).click();

  await documentMenu(page, 'Сюжет', 'На доску');
  await page
    .getByRole('complementary', { name: 'Документы' })
    .getByRole('button', { name: 'Закрыть' })
    .click();
  await expect(card(page, 'Сюжет')).toContainText('Акт 1 Герой просыпается в трюме.');
  await page.screenshot({ path: info.outputPath('document-card.png') });

  await card(page, 'Сюжет').dblclick();
  await expect(title(page)).toHaveValue('Сюжет');
  await page.getByRole('button', { name: 'Ссылки', exact: true }).click();
  await expect(page.getByRole('complementary', { name: 'Ссылаются сюда' })).toContainText(
    '1 карточка',
  );
  await page.getByRole('button', { name: '← Назад' }).click();

  await documentMenu(page, 'Сюжет', 'Дублировать');
  await expect(title(page)).toHaveValue('Сюжет (копия)');
  await expect(editor(page)).toContainText('Герой просыпается в трюме.');
  await page.getByRole('button', { name: '← Назад' }).click();

  await documentMenu(page, 'Сюжет', 'Удалить');
  await expect(page.getByRole('dialog', { name: 'Удалить документ?' })).toContainText(
    'лежит на 1 доске',
  );
  await page.getByRole('button', { name: 'Удалить', exact: true }).click();
  await page
    .getByRole('complementary', { name: 'Документы' })
    .getByRole('button', { name: 'Закрыть' })
    .click();
  await expect(card(page, 'Документ удалён')).toBeVisible();
  expect(errors).toEqual([]);
});
