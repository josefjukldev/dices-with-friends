import { expect, test } from '@playwright/test';
import { archiveGame, fresh } from './helpers';

test('wide screen: archive list and the chosen game side by side', async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 });
  await fresh(page);
  await archiveGame(page);
  await page.evaluate(() => (location.hash = '#/archive'));
  await expect(page.getByText('Pick a game to see its review here.')).toBeVisible();
  await page.locator('a.link-card').first().click();
  // the list stays, the review opens in the right pane and its back button is hidden
  await expect(page.locator('a.link-card.selected')).toHaveCount(1);
  await expect(page.locator('.detail-pane').getByText(/wins by/)).toBeVisible();
  await expect(page.locator('.detail-pane .back')).toBeHidden();
  await page.screenshot({ path: 'test-results/archive-panes.png' });
});

test('phone width: archive stays a single column', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 780 });
  await fresh(page);
  await archiveGame(page);
  await page.evaluate(() => (location.hash = '#/archive'));
  await expect(page.locator('.detail-pane')).toHaveCount(0);
  await page.locator('a.link-card').first().click();
  await expect(page.getByText(/wins by/)).toBeVisible();
  await expect(page.locator('a.link-card')).toHaveCount(0);
});
