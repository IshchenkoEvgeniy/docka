import { expect, test, type Page } from '@playwright/test';

async function openExample(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: /^Пример/ }).click();
  await page.getByRole('button', { name: /Пример 48 карточек/ }).click();
  return errors;
}

const library = (page: Page) => page.getByRole('complementary', { name: 'Документы' });
const editor = (page: Page) => page.locator('.cm-content');

test('документы: папка, документ с текстом, корзина и восстановление', async ({ page }, info) => {
  const errors = await openExample(page);
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await expect(library(page).getByText('Документов пока нет', { exact: false })).toBeVisible();

  await library(page).getByRole('button', { name: 'Новая папка' }).click();
  await page.getByLabel('Название').fill('Сюжет');
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await library(page).getByRole('button', { name: 'Действия: Сюжет' }).click();
  await page.getByRole('menuitem', { name: 'Новый документ здесь' }).click();

  const title = page.getByLabel('Название документа');
  await expect(title).toHaveValue('');
  await title.fill('Акт 1');
  await title.press('Enter');
  await editor(page).click();
  await page.keyboard.type('# Пробуждение');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Герой встречает **Гаррета**.');
  await page.keyboard.press('Enter');
  await expect(editor(page).locator('.cm-md-h1')).toHaveText('Пробуждение');
  await page.screenshot({ path: info.outputPath('document-screen.png') });

  await page.getByRole('button', { name: '← Назад' }).click();
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await library(page).getByRole('button', { name: 'Развернуть папку «Сюжет»' }).click();
  await library(page).getByRole('button', { name: 'Акт 1', exact: true }).click();
  await expect(editor(page)).toContainText('Герой встречает Гаррета.');

  await page.getByRole('button', { name: '← Назад' }).click();
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await library(page).getByRole('button', { name: 'Действия: Сюжет' }).click();
  await page.getByRole('menuitem', { name: 'Удалить' }).click();
  await expect(library(page).getByRole('button', { name: 'Акт 1', exact: true })).toHaveCount(0);
  await library(page).getByRole('button', { name: 'Корзина (1)' }).click();
  await library(page).getByRole('button', { name: 'Восстановить' }).click();
  await expect(
    library(page).getByRole('button', { name: 'Развернуть папку «Сюжет»' }),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath('document-library.png') });
  expect(errors).toEqual([]);
});

test('документы: перенос документа в папку и отмена набора', async ({ page }) => {
  const errors = await openExample(page);
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await library(page).getByRole('button', { name: 'Новая папка' }).click();
  await page.getByLabel('Название').fill('Мир');
  await page.getByRole('button', { name: 'Сохранить' }).click();
  await library(page).getByRole('button', { name: 'Новый документ' }).click();
  await editor(page).click();
  await page.keyboard.type('Черновик');
  await page.waitForTimeout(800);
  await page.keyboard.type(' второй шаг');
  await page.keyboard.press('Control+z');
  await expect(editor(page)).toHaveText('Черновик');

  await library(page).getByRole('button', { name: 'Действия: Без названия' }).click();
  await page.getByRole('menuitem', { name: 'Переместить в…' }).click();
  await page.getByRole('menuitem', { name: 'Мир' }).click();
  await expect(library(page).getByRole('button', { name: 'Развернуть папку «Мир»' })).toContainText(
    '1',
  );
  expect(errors).toEqual([]);
});

test.describe('телефон', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });

  test('документы: библиотека и экран документа на узком экране', async ({ page }, info) => {
    const errors = await openExample(page);
    await page.getByRole('button', { name: 'Документы', exact: true }).click();
    await library(page).getByRole('button', { name: 'Новый документ' }).click();
    await expect(library(page)).toBeHidden();
    await editor(page).tap();
    await page.keyboard.type('- [ ] Задача с телефона');
    await expect(editor(page)).toContainText('Задача с телефона');
    const box = await page.locator('header').first().boundingBox();
    if (box === null) throw new Error('Нет шапки');
    expect(box.width).toBeLessThanOrEqual(390);
    await page.screenshot({ path: info.outputPath('document-phone.png') });
    await page.getByRole('button', { name: 'Документы', exact: true }).tap();
    await expect(library(page)).toBeVisible();
    await expect(page.getByRole('separator', { name: 'Изменить ширину библиотеки' })).toBeHidden();
    expect(errors).toEqual([]);
  });
});
