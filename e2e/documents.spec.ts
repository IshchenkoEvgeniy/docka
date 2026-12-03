import { expect, test, type Page } from '@playwright/test';

const full = (page: Page) => page.getByTestId('full').locator('.cm-content');
const scoped = (page: Page) => page.getByTestId('scoped').locator('.cm-content');
const source = (page: Page) => page.getByTestId('source');

async function open(page: Page, theme = 'light') {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(`/e2e/documents-fixture.html?theme=${theme}`);
  await expect(full(page)).toBeVisible();
  return errors;
}

for (const theme of ['light', 'dark']) {
  test(`документ: живой просмотр без курсора (${theme})`, async ({ page }, testInfo) => {
    const errors = await open(page, theme);
    const heading = full(page).locator('.cm-line.cm-md-h1');
    await expect(heading).toHaveText('Акт 1. Пробуждение');
    await expect(full(page)).not.toContainText('**');
    await expect(full(page)).not.toContainText('https://example.com');
    await expect(full(page).locator('input.cm-md-checkbox')).toHaveCount(2);
    await page.screenshot({ path: testInfo.outputPath(`document-${theme}.png`) });
    expect(errors).toEqual([]);
  });
}

test('документ: на строке с курсором видна разметка', async ({ page }) => {
  const errors = await open(page);
  await full(page).locator('.cm-line').nth(1).click();
  await expect(full(page).locator('.cm-line').nth(1)).toContainText('**Гаррета**');
  await expect(full(page).locator('.cm-line.cm-md-h1')).toHaveText('Акт 1. Пробуждение');
  expect(errors).toEqual([]);
});

test('документ: флажок задачи меняет текст и отменяется', async ({ page }) => {
  const errors = await open(page);
  await full(page).locator('input.cm-md-checkbox').first().click();
  await expect(source(page)).toContainText('- [x] Пролог');
  await full(page).locator('.cm-line').first().click();
  await page.keyboard.press('Control+z');
  await expect(source(page)).toContainText('- [ ] Пролог');
  expect(errors).toEqual([]);
});

test('документ: карточка-блок показывает и правит только свой блок', async ({ page }) => {
  const errors = await open(page);
  await expect(scoped(page)).toContainText('Задачи');
  await expect(scoped(page)).not.toContainText('Пробуждение');
  await expect(scoped(page)).not.toContainText('цитата');
  await scoped(page).getByText('Диалог с Гарретом').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' — готово');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Эпилог');
  await expect(source(page)).toContainText('Диалог с Гарретом — готово\n- [ ] Эпилог\n\n## Хвост');
  await expect(full(page)).toContainText('Эпилог');
  await page.keyboard.press('Control+End');
  await page.keyboard.type('!');
  await expect(source(page)).not.toContainText('цитата!');
  expect(errors).toEqual([]);
});

test('документ: правка в полном редакторе видна в карточке-блоке', async ({ page }) => {
  const errors = await open(page);
  await full(page).getByText('Пролог').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' в трюме');
  await expect(scoped(page)).toContainText('Пролог в трюме');
  expect(errors).toEqual([]);
});
