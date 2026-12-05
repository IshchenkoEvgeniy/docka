import { expect, test } from '@playwright/test';

for (const theme of ['light', 'dark']) {
  test(`шаблон «Карта развития»: легенда, дерево секций и стрелки (${theme})`, async ({
    page,
  }, testInfo) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => {
      errors.push(error.message);
    });
    await page.goto(`/e2e/devmap-fixture.html?theme=${theme}`);
    await expect(page.locator('[data-view]')).toHaveCount(14);
    await expect(page.locator('[data-view="mini"]')).toHaveCount(7);
    for (const status of ['idea', 'planned', 'ready', 'inProgress', 'done'])
      await expect(page.locator(`[data-status="${status}"]`).first()).toBeVisible();
    await expect(page.getByText('Начало разработки')).toBeVisible();
    const core = page.locator('[data-view]').filter({ has: page.getByTitle('Ядро геймплея') });
    await expect(core).toContainText('2/4');
    await core.getByRole('button', { name: 'Открыть секцию «Ядро геймплея»' }).click();
    await page.getByRole('tab', { name: 'Схема' }).click();
    await expect(page.getByRole('button', { name: 'Игровой цикл', exact: true })).toBeVisible();
    await page.getByRole('tab', { name: /Связи/ }).click();
    await expect(page.getByRole('region', { name: 'Зависит от' })).toContainText('Основа игры');
    await page.keyboard.press('Escape');
    await page.screenshot({ path: testInfo.outputPath(`devmap-${theme}.png`) });
    expect(errors).toEqual([]);
  });
}
