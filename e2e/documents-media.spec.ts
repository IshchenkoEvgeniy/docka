import { expect, test, type Page } from '@playwright/test';

const editor = (page: Page) => page.locator('.cm-content');
const library = (page: Page) => page.getByRole('complementary', { name: 'Документы' });
const title = (page: Page) => page.getByLabel('Название документа');

/** Красный квадрат 2×2 в PNG. */
const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR4nGP4z8DAwMDAxMDAAAAoAAX7GqZmAAAAAElFTkSuQmCC';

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

test('медиа: картинка из буфера сохраняется в файлы проекта и показывается', async ({
  page,
}, info) => {
  const errors = await openExample(page);
  await createDocument(page, 'Карта', 'Схема трюма:\n');
  await editor(page).evaluate((element, base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], 'трюм.png', { type: 'image/png' }));
    element.dispatchEvent(
      new ClipboardEvent('paste', { clipboardData: transfer, bubbles: true, cancelable: true }),
    );
  }, PNG);
  await page.keyboard.press('Enter');
  await page.keyboard.type('конец');
  const image = editor(page).locator('.cm-md-image img');
  await expect(image).toHaveAttribute('src', /^blob:/);
  await expect(image).toHaveAttribute('alt', 'трюм');
  await page.screenshot({ path: info.outputPath('image.png') });
  expect(errors).toEqual([]);
});

test('медиа: вставка раздела другого документа и переход к источнику', async ({ page }) => {
  const errors = await openExample(page);
  await createDocument(page, 'Таверна', '# Таверна\n## Подвал\nбочки и крысы\n## Зал\nшум');
  await page.getByRole('button', { name: '← Назад' }).click();
  await createDocument(page, 'Сюжет', '![[Таверна#Подвал]]\nдалее');
  const embed = editor(page).locator('.cm-md-embed');
  await expect(embed).toContainText('бочки и крысы');
  await expect(embed).not.toContainText('шум');
  await embed.getByRole('button', { name: 'Таверна › Подвал' }).click();
  await expect(title(page)).toHaveValue('Таверна');
  expect(errors).toEqual([]);
});
