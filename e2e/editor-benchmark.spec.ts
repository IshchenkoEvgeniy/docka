import { expect, test, type Page } from '@playwright/test';

interface Row {
  readonly mode: string;
  readonly average: number;
  readonly p95: number;
}

async function runBenchmark(page: Page): Promise<Row[]> {
  await page.goto('/#editor-benchmark');
  await page.getByRole('button', { name: 'Запустить замер' }).click();
  const table = page.getByTestId('editor-benchmark-results');
  await expect(table).toBeVisible({ timeout: 40_000 });
  return table.locator('tbody tr').evaluateAll((rows) =>
    rows.map((row) => {
      const cells = [...row.querySelectorAll('td')].map((cell) => cell.textContent);
      return {
        mode: row.getAttribute('data-mode') ?? '',
        average: Number(cells[1]),
        p95: Number(cells[2]),
      };
    }),
  );
}

// Нажатие на документе 5000 строк укладывается в полкадра, на медленном процессоре — в кадр (ADR 0014). Замедление процессора в 4 раза —
// грубая замена телефона; настоящий замер на телефоне — по адресу #editor-benchmark.
for (const slowdown of [1, 4]) {
  test(`редактор документа: набор на 5000 строк, процессор ×${String(slowdown)}`, async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setCPUThrottlingRate', { rate: slowdown });
    const rows = await runBenchmark(page);
    console.warn(`замер редактора ×${String(slowdown)}: ${JSON.stringify(rows)}`);
    expect(rows.map((row) => row.mode)).toEqual(['full', 'scoped']);
    for (const row of rows) expect(row.average).toBeLessThan(8 * slowdown);
  });
}
