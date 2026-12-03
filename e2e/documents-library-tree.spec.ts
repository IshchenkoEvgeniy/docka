import { expect, test, type Locator, type Page } from '@playwright/test';

/** Библиотека документов: линии дерева, свои значки, перенос мышью (ADR 0016). */

async function openExample(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: /^Пример/ }).click();
  await page.getByRole('button', { name: /Пример 48 карточек/ }).click();
  return errors;
}

const library = (page: Page) => page.getByRole('complementary', { name: 'Документы' });

async function newFolder(page: Page, name: string) {
  await library(page).getByRole('button', { name: 'Новая папка' }).click();
  await page.getByLabel('Название').fill(name);
  await page.getByRole('button', { name: 'Сохранить' }).click();
}

/** Перенос мышью: нажать, протащить в несколько шагов (как рука), отпустить. */
async function dragTo(page: Page, from: Locator, to: Locator) {
  const source = await from.boundingBox();
  const target = await to.boundingBox();
  if (source === null || target === null) throw new Error('Строка не видна');
  await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
  await page.mouse.down();
  await page.mouse.move(source.x + source.width / 2 + 10, source.y + source.height / 2 + 10);
  await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 });
  await page.mouse.up();
}

/** Папки «Мир» и «Сюжет», документ «Гаррет»; значки 🌍 из готовых и 🧙 — свой символ. */
async function prepareLibrary(page: Page) {
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await newFolder(page, 'Мир');
  await newFolder(page, 'Сюжет');
  await library(page).getByRole('button', { name: 'Новый документ' }).click();
  await page.getByLabel('Название документа').fill('Гаррет');
  await page.getByLabel('Название документа').press('Enter');
  await page.getByRole('button', { name: 'Документы', exact: true }).click();
  await library(page).getByRole('button', { name: 'Действия: Мир' }).click();
  await page.getByRole('menuitem', { name: 'Значок…' }).click();
  await page.getByRole('button', { name: 'Значок 🌍' }).click();
  await library(page).getByRole('button', { name: 'Действия: Гаррет' }).click();
  await page.getByRole('menuitem', { name: 'Значок…' }).click();
  await page.getByLabel('Свой значок (любой эмодзи или символ)').fill('🧙 маг');
  await page.getByRole('button', { name: 'Поставить' }).click();
}

const garret = (page: Page) => library(page).getByRole('button', { name: 'Гаррет', exact: true });

test('документы: значки и перенос мышью в папку', async ({ page }, info) => {
  const errors = await openExample(page);
  await prepareLibrary(page);
  const world = library(page).getByRole('button', { name: 'Развернуть папку «Мир»' });
  await expect(world).toContainText('🌍');
  await expect(garret(page)).toContainText('🧙');

  await dragTo(page, garret(page), world);
  const opened = library(page).getByRole('button', { name: 'Свернуть папку «Мир»' });
  await expect(opened).toContainText('1');
  await dragTo(
    page,
    library(page).getByRole('button', { name: 'Развернуть папку «Сюжет»' }),
    opened,
  );
  await expect(library(page).locator('li li')).toHaveCount(2);

  // Папку нельзя бросить в саму себя: ничего не меняется.
  await dragTo(page, opened, opened);
  await expect(library(page).locator('li li')).toHaveCount(2);
  await page.screenshot({ path: info.outputPath('library-tree-light.png') });
  await page.evaluate(() => {
    document.documentElement.setAttribute('data-theme', 'dark');
  });
  await page.screenshot({ path: info.outputPath('library-tree-dark.png') });
  expect(errors).toEqual([]);
});

test('документы: путь документа и перенос в корень', async ({ page }, info) => {
  const errors = await openExample(page);
  await prepareLibrary(page);
  await dragTo(page, garret(page), library(page).getByRole('button', { name: /папку «Мир»/ }));
  await garret(page).click();
  const path = page.getByRole('button', { name: 'Расположение: Мир. Открыть библиотеку' });
  await expect(path).toContainText('🌍');
  await page.screenshot({ path: info.outputPath('document-path.png') });

  await path.click();
  await page.getByRole('button', { name: 'Развернуть папку «Мир»' }).click();
  const box = await garret(page).boundingBox();
  if (box === null) throw new Error('Строка не видна');
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + 40, box.y + box.height / 2 + 20, { steps: 4 });
  // Место «в корень» появляется только во время переноса.
  const root = library(page).getByText('Перетащите сюда, чтобы вынести в корень библиотеки');
  const zone = await root.boundingBox();
  if (zone === null) throw new Error('Нет места «в корень»');
  await page.mouse.move(zone.x + zone.width / 2, zone.y + zone.height / 2, { steps: 6 });
  await page.mouse.up();
  await expect(library(page).locator('li li')).toHaveCount(0);
  await expect(garret(page)).toBeVisible();
  expect(errors).toEqual([]);
});
