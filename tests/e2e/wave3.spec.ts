import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { bankTurn, fresh, startGame } from './helpers';

test('table view shows big standings and follows the game', async ({ page }) => {
  await fresh(page);
  await startGame(page, ['Ann', 'Ben']);
  await bankTurn(page, ['3×4', '1']);
  await page.goto('/#/table');
  await expect(page.getByRole('heading', { name: 'Table view' })).toBeVisible();
  const rows = page.locator('.table-rows li');
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText('Ann');
  await expect(page.locator('.table-rows li.current')).toContainText('Ben');
  await expect(page.locator('.tv-last')).toContainText('Ann');
  const results = await new AxeBuilder({ page }).analyze();
  expect(results.violations).toEqual([]);
  await page.getByRole('link', { name: /Back/ }).click();
  await expect(page.getByRole('button', { name: /Start turn/ })).toBeVisible();
});
