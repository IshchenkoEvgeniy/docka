import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';

/** Удобство работы: линии, копирование картинок, таблица с клавиатуры. */

interface State {
  elements: {
    id: string;
    type: string;
    width: number;
    height: number;
    tree?: { parentId: string | null } | null;
    data: {
      columns?: Record<string, { name: string; width?: number; removed?: boolean }>;
      rows?: Record<string, { order: number; cells: Record<string, unknown> }>;
    };
  }[];
  connections: { id: string }[];
}
// output формируется только из проверенных записей тестовой доски.
const state = async (page: Page): Promise<State> =>
  JSON.parse((await page.getByTestId('state').textContent()) ?? '{}') as State;
const tableOf = async (page: Page) => {
  const table = (await state(page)).elements.find((element) => element.type === 'table');
  if (table === undefined) throw new Error('Нет таблицы');
  return table;
};
const cellsOf = async (page: Page) =>
  Object.values((await tableOf(page)).data.rows ?? {})
    .sort((a, b) => a.order - b.order)
    .map((row) => [row.cells.name, row.cells.price]);
const nameCell = (page: Page, row: number) =>
  page.locator('[data-table-cell$=":name"] textarea').nth(row);
const picture = (page: Page) =>
  page
    .locator('[data-element-id]')
    .filter({ has: page.locator('img') })
    .first();

/** Середина линии на экране. */
const middleOf = (line: Locator) =>
  line.evaluate((node) => {
    if (!(node instanceof SVGPathElement)) throw new Error('Не линия');
    const point = node.getPointAtLength(node.getTotalLength() / 2);
    const matrix = node.getScreenCTM();
    if (matrix === null) throw new Error('Линия не показана');
    return { x: point.x * matrix.a + matrix.e, y: point.y * matrix.d + matrix.f };
  });

const errors: string[] = [];
test.beforeEach(async ({ page, context }) => {
  errors.length = 0;
  page.on('pageerror', (error) => errors.push(error.message));
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/e2e/comfort-fixture.html');
  await expect(picture(page).locator('img')).toBeVisible();
  await page.evaluate(() => new Promise(requestAnimationFrame));
});
test.afterEach(() => {
  expect(errors).toEqual([]);
});

test('стрелка удаляется клавишей, даже если курсор стоял в ячейке таблицы', async ({ page }) => {
  await nameCell(page, 0).click();
  const [connection] = (await state(page)).connections;
  const line = page.locator(`[data-connection-id="${connection.id}"] path`).first();
  const point = await middleOf(line);
  await page.mouse.click(point.x, point.y);
  await page.keyboard.press('Delete');
  expect((await state(page)).connections).toHaveLength(0);
  expect((await cellsOf(page))[0]).toEqual(['Меч', 10]);
});

test('линия майнд-карты выделяется и удаляется, карточки остаются', async ({ page }) => {
  const child = (await state(page)).elements.find((element) => element.tree?.parentId);
  const line = page.locator(`[data-connection-id="${child?.id ?? ''}"] path`).first();
  const point = await middleOf(line);
  await page.mouse.click(point.x, point.y);
  await page.keyboard.press('Delete');
  await expect(line).toHaveCount(0);
  expect((await state(page)).elements).toHaveLength(6);
  await page.keyboard.press('Control+z');
  await expect(line).toHaveCount(1);
  await page.mouse.click(point.x, point.y, { button: 'right' });
  await page.getByRole('menuitem', { name: 'Удалить линию' }).click();
  await expect(line).toHaveCount(0);
});

test('картинка копируется изображением и вставляется в Доску той же карточкой', async ({
  page,
}) => {
  const types = () =>
    page.evaluate(async () =>
      (await navigator.clipboard.read()).flatMap((item) => [...item.types]),
    );
  await picture(page).click();
  await page.keyboard.press('Control+c');
  await expect.poll(types).toContain('image/png');
  await expect
    .poll(async () => {
      await page.keyboard.press('Control+v');
      await page.waitForTimeout(150);
      return (await state(page)).elements.filter((element) => element.type === 'image').length;
    })
    .toBeGreaterThan(1);
  // Своя картинка вставляется копией карточки: размер прежний, а не 40×30 из файла.
  expect((await state(page)).elements.at(-1)).toMatchObject({ width: 200, height: 150 });
});

test('копия из меню новее картинки, лежавшей в системном буфере', async ({ page }) => {
  await picture(page).click();
  await page.keyboard.press('Control+c');
  const read = () =>
    page.evaluate(async () =>
      (await navigator.clipboard.read()).flatMap((item) => [...item.types]).join(),
    );
  await expect.poll(read).toBe('image/png');
  const note = page.getByText('Начало');
  await note.click();
  await note.click({ button: 'right' });
  await page.getByRole('menuitem', { name: /^Копировать/ }).click();
  await expect.poll(read).toBe('text/plain');
  await page.mouse.click(700, 700, { button: 'right' });
  await page.getByRole('menuitem', { name: /^Вставить Ctrl|^ВставитьCtrl/ }).click();
  await expect.poll(async () => (await state(page)).elements.length).toBe(7);
  expect((await state(page)).elements.at(-1)?.type).toBe('note');
});

test('таблица: Enter, стрелки, Escape и новая строка с клавиатуры', async ({ page }) => {
  const before = (await tableOf(page)).height;
  await nameCell(page, 0).click();
  await page.keyboard.type('Х');
  await page.keyboard.press('Escape');
  await expect(nameCell(page, 0)).toHaveValue('Меч');
  await nameCell(page, 0).click();
  await page.keyboard.press('Enter');
  await expect(nameCell(page, 1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(nameCell(page, 0)).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('[data-table-cell="row1:price"] textarea')).toBeFocused();
  await nameCell(page, 1).click();
  await page.keyboard.press('Enter');
  await expect(nameCell(page, 2)).toBeFocused();
  await page.keyboard.type('Лук');
  await page.keyboard.press('Enter');
  expect((await cellsOf(page))[2]).toEqual(['Лук', undefined]);
  // Высота карточки записана: стрелки и рамка выделения считаются по ней.
  await expect.poll(async () => (await tableOf(page)).height).toBeGreaterThan(before + 20);
});

test('таблица: диапазон из Excel вставляется в ячейки, отмена — один шаг', async ({ page }) => {
  await page.evaluate(() => navigator.clipboard.writeText('Копьё\t7,5\r\nНож\t2\r\nПраща\t1\r\n'));
  await nameCell(page, 1).click();
  await page.keyboard.press('Control+v');
  await expect
    .poll(() => cellsOf(page))
    .toEqual([
      ['Меч', 10],
      ['Копьё', 7.5],
      ['Нож', 2],
      ['Праща', 1],
    ]);
  await page.mouse.click(700, 700);
  await page.keyboard.press('Control+z');
  await expect
    .poll(() => cellsOf(page))
    .toEqual([
      ['Меч', 10],
      ['Щит', 20],
    ]);
});

test('таблица: меню строки и столбца, ширина столбца', async ({ page }, info) => {
  await page.getByRole('button', { name: 'Действия со строкой' }).nth(1).click();
  await page.getByRole('menuitem', { name: 'Переместить строку вверх' }).click();
  expect((await cellsOf(page)).map(([name]) => name)).toEqual(['Щит', 'Меч']);
  await page.getByRole('button', { name: 'Действия со столбцом' }).first().click();
  await page.getByRole('menuitem', { name: 'Вставить столбец справа' }).click();
  await expect(page.getByLabel('Название столбца')).toHaveCount(3);
  const header = page.locator('th').nth(1);
  const box = await header.boundingBox();
  if (box === null) throw new Error('Нет заголовка');
  await page.mouse.move(box.x + box.width, box.y + 10);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width + 50, box.y + 10, { steps: 5 });
  await page.mouse.up();
  const width = (await tableOf(page)).data.columns?.name.width ?? 0;
  expect(Math.abs(width - (box.width + 50))).toBeLessThan(3);
  await nameCell(page, 0).fill(
    'Очень длинное название предмета, которое не помещается в одну строку',
  );
  await page.keyboard.press('Enter');
  await page.screenshot({ path: info.outputPath('table.png') });
});

test('чек-лист: Backspace не удаляет карточку, галочка срабатывает сразу после правки', async ({
  page,
}) => {
  await page.mouse.move(700, 600);
  await page.keyboard.press('c');
  const items = page.getByPlaceholder('Пункт списка');
  await expect(items).toHaveCount(1);
  await items.first().fill('Мост');
  await page.getByRole('checkbox').first().click();
  await expect(page.getByRole('checkbox').first()).toBeChecked();
  await items.first().press('Enter');
  await expect(items).toHaveCount(2);
  await page.keyboard.press('Backspace');
  await expect(items).toHaveCount(1);
  await expect(items.first()).toBeFocused();
  for (let index = 0; index < 6; index += 1) await page.keyboard.press('Backspace');
  await expect(items).toHaveCount(1);
  expect((await state(page)).elements).toHaveLength(7);
});

test('CSP приложения разрешает читать файлы проекта (экспорт, копирование)', async ({ page }) => {
  const config = JSON.parse(readFileSync('src-tauri/tauri.conf.json', 'utf8')) as {
    app: { security: { csp: string } };
  }; // файл проекта, форма известна
  const connect = /connect-src[^;]*/.exec(config.app.security.csp)?.[0] ?? '';
  await page.route('**/csp.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      headers: { 'content-security-policy': connect },
      body: '<p>csp</p>',
    }),
  );
  await page.goto('/csp.html');
  const size = await page.evaluate(async () => {
    const url = URL.createObjectURL(new Blob(['12345']));
    return (await (await fetch(url)).blob()).size;
  });
  expect(size).toBe(5);
});
