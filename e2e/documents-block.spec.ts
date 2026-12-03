import { expect, test, type Page } from '@playwright/test';

const library = (page: Page) => page.getByRole('complementary', { name: 'Документы' });
const title = (page: Page) => page.getByLabel('Название документа');
const screenEditor = (page: Page) => page.locator('.cm-content').first();
const card = (page: Page) => page.locator('[data-element-id]').filter({ hasText: 'Сюжет' }).first();

test('блок документа на доске: метка, показ только блока, правка в карточке', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: /^Пример/ }).click();
  await page.getByRole('button', { name: /Пример 48 карточек/ }).click();
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await library(page).getByRole('button', { name: 'Новый документ' }).click();
  await title(page).fill('Сюжет');
  await title(page).press('Enter');
  await screenEditor(page).click();
  await page.keyboard.insertText('# Акт 1\nВступление\n\n- [ ] Пролог\n- [ ] Диалог\n\nХвост');
  await screenEditor(page).getByText('Диалог').click();
  await page.getByRole('button', { name: 'На доску', exact: true }).click();
  await page.getByRole('menuitem', { name: 'Блок под курсором' }).click();

  await expect(card(page)).toContainText('Пролог');
  await expect(card(page)).toContainText('Диалог');
  await expect(card(page)).not.toContainText('Хвост');
  await expect(card(page)).not.toContainText('^');
  await page.screenshot({ path: info.outputPath('block-card.png') });

  await card(page).getByRole('button', { name: 'Править «Сюжет» в карточке' }).click();
  await card(page).getByText('Диалог').click();
  await page.keyboard.press('End');
  await page.keyboard.type(' с Гарретом');
  await page.keyboard.press('Escape');
  await card(page).getByRole('button', { name: 'Открыть документ «Сюжет»' }).click();
  await expect(screenEditor(page)).toContainText('Диалог с Гарретом');
  await expect(screenEditor(page)).toContainText('Хвост');
  await expect(screenEditor(page)).not.toContainText('^');
  expect(errors).toEqual([]);
});
