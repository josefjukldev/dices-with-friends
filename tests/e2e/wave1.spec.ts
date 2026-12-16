import { expect, test } from '@playwright/test';
import { bankTurn, fresh, quick, startGame, startTurn } from './helpers';

test('Bank shows where banking leaves the player', async ({ page }) => {
  await fresh(page);
  await startGame(page, ['Ann', 'Bob']);
  await bankTurn(page, ['3×4', '1']); // Ann 500
  await startTurn(page);
  await quick(page);
  await page.getByRole('button', { name: /^3×4/ }).click();
  await page.getByRole('button', { name: /^5\s*\+50/ }).click(); // Bob 450 this turn, 2 dice left
  await expect(page.getByRole('button', { name: /^BANK/ })).toContainText('→ 450 · 50 behind Ann');
  await page.getByRole('button', { name: /^1\s*\+100/ }).click(); // 550
  await expect(page.getByRole('button', { name: /^BANK/ })).toContainText('→ 550 · takes the lead');
});

test('Play again archives the game and starts the same players with the next one first', async ({ page }) => {
  await fresh(page);
  await startGame(page, ['Ann', 'Bob'], { target: 1000 });
  await bankTurn(page, ['3×1', '1']); // Ann reaches 1,100, Bob gets a final turn
  await bankTurn(page, ['3×4', '1']); // Bob 500, game over
  await expect(page.getByText('Game over')).toBeVisible();
  await page.getByRole('button', { name: 'Play again' }).click();
  await expect(page.getByRole('button', { name: /Start turn/ })).toBeVisible();
  await expect(page.locator('h1')).toHaveText('Bob');
  await expect(page.getByText(/1,000 to go/)).toBeVisible();
  // the finished game is in the archive
  await page.goto('/#/archive');
  await expect(page.getByText(/Farkle –/).first()).toBeVisible();
});

test('each new screen is named in the title and gets focus', async ({ page }) => {
  await fresh(page);
  await page.getByRole('navigation').getByRole('link', { name: 'Archive' }).click();
  await expect(page).toHaveTitle(/^Archive · Dices with Friends$/);
  await expect(page.locator('h1')).toBeFocused();
  await page.getByRole('link', { name: 'Home' }).click();
  await startGame(page, ['Ann', 'Bob']);
  await startTurn(page);
  await expect(page).toHaveTitle(/^Ann's turn · Dices with Friends$/);
});

test('a double tap on "Bust & pass" records one turn only', async ({ page }) => {
  await fresh(page);
  await startGame(page, ['Ann', 'Bob']);
  await startTurn(page);
  await page.getByRole('button', { name: 'BUST' }).click();
  await page.getByRole('button', { name: /Bust & pass/ }).dblclick();
  await expect(page.locator('h1')).toHaveText('Bob');
});
