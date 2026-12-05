import { expect, test, type Page } from '@playwright/test';

/** Вид страницы документа: лист, значок, название, сведения, свойства таблицей, подсказка. */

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
  return errors;
}

test('страница документа: название, значок, сведения и подсказка', async ({ page }, info) => {
  const errors = await newDocument(page);
  // Пустой документ: подсказка видна сразу, название — крупное поле на листе.
  await expect(page.locator('.cm-md-hint')).toHaveAttribute('data-hint', /«\/» — команды/);
  const title = page.getByRole('article').getByLabel('Название документа');
  await title.fill('Квест «Пропавший кузнец»');
  await title.press('Enter');
  await expect(page.getByRole('tab', { name: 'Квест «Пропавший кузнец»' })).toBeVisible();

  await page.getByRole('button', { name: '☺ Добавить значок' }).click();
  await page.getByRole('button', { name: 'Значок 📜' }).click();
  await expect(page.getByRole('button', { name: 'Сменить значок 📜' })).toBeVisible();

  await properties(page).getByRole('button', { name: '+ Свойство' }).click();
  await properties(page).getByLabel('Название свойства').fill('статус');
  await properties(page).getByRole('button', { name: 'Добавить' }).click();
  await properties(page).getByLabel('Значение «статус»').fill('черновик');
  await properties(page).getByLabel('Значение «статус»').press('Enter');

  await editor(page).click();
  await page.keyboard.type('# Завязка');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Кузнец пропал ночью.');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect(page.locator('.cm-md-hint')).toHaveCount(1);
  await expect(page.getByText(/4 слова · \d+ символ/)).toBeVisible();
  await page.screenshot({ path: info.outputPath('document-page-light.png') });
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
  });
  await page.screenshot({ path: info.outputPath('document-page-dark.png') });
  expect(errors).toEqual([]);
});

test('исходный Markdown редактируется и сохраняет историю при переключении', async ({
  page,
}, info) => {
  await newDocument(page);
  const text = editor(page);
  await text.click();
  await page.keyboard.insertText('---\nстатус: черновик\n---\n\n# Завязка\n**Ключ** найден.');
  const mode = page.getByRole('button', { name: 'Исходный Markdown' });
  await mode.click();
  await expect(text.getByText('---', { exact: true })).toHaveCount(2);
  await expect(text.getByText('# Завязка', { exact: true })).toBeVisible();
  await expect(properties(page)).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('document-source.png') });

  const status = text.getByText('статус: черновик', { exact: true });
  await status.click();
  await page.keyboard.press('End');
  await page.keyboard.insertText(' сюжета');
  await mode.click();
  await expect(properties(page).getByLabel('Значение «статус»')).toHaveValue('черновик сюжета');
  await expect(text.getByText('---', { exact: true })).toHaveCount(0);
  await expect(text.locator('.cm-md-h1')).toHaveText('Завязка');

  await text.press('Control+z');
  await expect(properties(page).getByLabel('Значение «статус»')).toHaveValue('черновик');
});

test.describe('телефон', () => {
  test.use({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });

  test('страница документа на узком экране — лист во всю ширину', async ({ page }, info) => {
    const errors = await newDocument(page);
    const sheet = await page.getByRole('article').boundingBox();
    if (sheet === null) throw new Error('Нет листа');
    expect(sheet.width).toBeGreaterThanOrEqual(380);
    await expect(page.getByRole('button', { name: '☺ Добавить значок' })).toBeVisible();
    const commands = page.getByRole('button', { name: 'Команды документа' });
    const search = page.getByRole('button', { name: 'Поиск (Ctrl+K)', exact: true });
    await expect(search).toBeHidden();
    await expect(commands).toBeInViewport();
    await commands.tap();
    await expect(search).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Исходный Markdown' })).toBeInViewport();
    await expect(page.getByRole('button', { name: 'Документы', exact: true })).toBeInViewport();
    await page.screenshot({ path: info.outputPath('document-page-phone.png') });
    await search.tap();
    await expect(commands).toHaveAttribute('aria-expanded', 'false');
    await expect(
      page.getByLabel('Искать доски, карточки, документы, сущности и команды…'),
    ).toBeFocused();
    expect(errors).toEqual([]);
  });
});
