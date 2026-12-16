import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { fresh, startGame, startTurn } from './helpers';

// The gingerbread, the Christmas player icons, star lights, snow and the shooting star belong to the Christmas look only.
const THEMES = [
  { name: 'Game night', xmas: false },
  { name: 'Light', xmas: false },
  { name: 'Dark', xmas: false },
  { name: 'Christmas', xmas: true }
];

const decor = (page: Page) => ({
  mascot: page.locator('img.gb').count(),
  lights: page.locator('.fx-lights').count(),
  flakes: page.locator('.flake').count(),
  sky: page.locator('.shooting-sky').count(),
  portrait: page.locator('.badge image').count()
});

for (const t of THEMES) {
  test(`${t.xmas ? 'shows' : 'hides'} the Christmas elements in the ${t.name} look`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 780 });
    await fresh(page);
    await page.getByRole('link', { name: 'Settings' }).click();
    await page.getByRole('button', { name: t.name, exact: true }).click();
    await page.getByRole('link', { name: 'Home' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', t.name === 'Game night' ? 'gamenight' : t.name.toLowerCase());
    const check = async () => {
      const d = await Promise.all(Object.values(decor(page)));
      const [mascot, lights, flakes, sky, portrait] = d;
      if (t.xmas) {
        expect(mascot + lights + flakes + sky).toBeGreaterThan(0);
      } else {
        expect({ mascot, lights, flakes, sky, portrait }).toEqual({ mascot: 0, lights: 0, flakes: 0, sky: 0, portrait: 0 });
      }
    };
    await check(); // Home
    await startGame(page, ['Ann', 'Bob'], { target: 1000 });
    await check(); // hand-over, with the player icons
    if (!t.xmas) await expect(page.locator('.badge').first()).toBeVisible();
    await startTurn(page);
    await page.getByRole('button', { name: /^BUST/ }).click();
    await check(); // the bust confirmation
    if (!t.xmas) await expect(page.locator('.mascot-slot')).toHaveCount(0);
  });
}
