import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.locator('.cm-content');
const properties = (page: Page) => page.getByRole('region', { name: 'Свойства' });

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
  const title = page.getByLabel('Название документа');
  await title.fill('Сюжет');
  await title.press('Enter');
  return errors;
}

async function addProperty(page: Page, name: string, kind: string) {
  await properties(page).getByRole('button', { name: '+ Свойство' }).click();
  await properties(page).getByLabel('Название свойства').fill(name);
  await properties(page).getByLabel('Вид значения').selectOption({ label: kind });
  await properties(page).getByRole('button', { name: 'Добавить' }).click();
}

test('свойства: добавление, правка, список, скрытый блок и набор после него', async ({
  page,
}, info) => {
  const errors = await newDocument(page);
  await editor(page).click();
  await page.keyboard.type('Текст документа');
  await addProperty(page, 'статус', 'Текст');
  await properties(page).getByLabel('Значение «статус»').fill('черновик');
  await properties(page).getByLabel('Значение «статус»').press('Enter');
  await addProperty(page, 'места', 'Список');
  await properties(page).getByLabel('Добавить в «места»').fill('Таверна');
  await properties(page).getByLabel('Добавить в «места»').press('Enter');
  await addProperty(page, 'готово', 'Да/нет');
  await properties(page).getByLabel('Значение «готово»').check();

  await expect(editor(page)).not.toContainText('статус');
  await expect(editor(page)).not.toContainText('---');
  await editor(page).click();
  await page.keyboard.press('Control+Home');
  await page.keyboard.type('Начало. ');
  await expect(editor(page).locator('.cm-line').first()).toHaveText('Начало. Текст документа');
  await page.screenshot({ path: info.outputPath('properties.png') });

  await page.getByRole('button', { name: '← Назад' }).click();
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await page
    .getByRole('complementary', { name: 'Документы' })
    .getByRole('button', { name: 'Сюжет', exact: true })
    .click();
  await expect(properties(page).getByLabel('Значение «статус»')).toHaveValue('черновик');
  await expect(properties(page)).toContainText('Таверна');
  await expect(properties(page).getByLabel('Значение «готово»')).toBeChecked();
  await properties(page).getByRole('button', { name: 'Удалить свойство «готово»' }).click();
  await expect(properties(page).getByLabel('Значение «готово»')).toHaveCount(0);
  expect(errors).toEqual([]);
});
