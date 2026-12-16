import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';
import { bank, fresh, quick, startTurn } from './helpers';

// Visual snapshots of the key screens at four widths. A design change shows up as an image diff
// in the Playwright report (soft checks: one run reports every screen that changed). Update the baselines on purpose with: npm run test:visual -- --update-snapshots
// December shows the Christmas look; June shows the everyday game night look (the default "Seasonal" theme).
const RUNS = [
  { width: 360, height: 640, date: '2026-12-16T19:30:00', look: '' },
  { width: 390, height: 780, date: '2026-12-16T19:30:00', look: '' },
  { width: 430, height: 860, date: '2026-12-16T19:30:00', look: '' },
  { width: 820, height: 1180, date: '2026-12-16T19:30:00', look: '' },
  { width: 360, height: 640, date: '2026-06-16T19:30:00', look: 'gamenight-' },
  { width: 820, height: 1180, date: '2026-06-16T19:30:00', look: 'gamenight-' }
];

// the gingerbread is a picture fetched on demand: wait until every picture on the page has loaded and been decoded
const picturesReady = (page: Page) =>
  page.evaluate(() =>
    Promise.all(
      [...document.images].map((i) =>
        i.complete
          ? i.decode().catch(() => undefined)
          : new Promise((r) => {
              i.onload = i.onerror = () => r(null);
            })
      )
    )
  );

const snap = async (page: Page, name: string, w: string) => {
  await picturesReady(page);
  await expect.soft(page).toHaveScreenshot(`${w}-${name}.png`, { animations: 'disabled', caret: 'hide', maxDiffPixelRatio: 0.01 });
};

for (const run of RUNS) {
  const vp = { width: run.width, height: run.height };
  test(`key screens look as approved at ${run.width} px ${run.look ? 'in game night ' : ''}@visual`, async ({ page }) => {
    test.setTimeout(120000);
    // fixed date so game names and times are the same on every run
    await page.clock.setFixedTime(new Date(run.date));
    await page.setViewportSize(vp);
    await fresh(page);
    const w = `${run.look}${vp.width}`;
    await snap(page, '01-home-first-run', w);
    await page.getByRole('button', { name: /Start your first game/ }).click();
    await page.getByRole('textbox', { name: 'Player 1 name' }).fill('Ann');
    await page.getByRole('textbox', { name: 'Player 2 name' }).fill('Bob');
    await page.getByRole('button', { name: 'Add player' }).click();
    await page.getByRole('textbox', { name: 'Player 3 name' }).fill('Cy');
    await snap(page, '02-new-game-players', w);
    await page.getByRole('button', { name: 'Next' }).click();
    await snap(page, '03-new-game-rules', w);
    await page.getByRole('button', { name: /^Custom$/ }).click();
    await page.locator('input[inputmode="numeric"]').fill('1000');
    await page.getByRole('button', { name: 'Start game' }).click();
    await expect(page.getByRole('button', { name: 'Start turn' })).toBeVisible();
    await snap(page, '04-hand-over', w);
    await startTurn(page);
    await quick(page);
    await snap(page, '05-turn-quick', w);
    await page.getByRole('button', { name: /^3×4 \+/ }).click();
    await page.getByRole('button', { name: /^1 \+/ }).click();
    await snap(page, '06-turn-bankable', w);
    await page.getByRole('button', { name: 'By dice', exact: true }).click();
    await page.getByRole('button', { name: '1', exact: true }).click();
    await snap(page, '07-turn-by-dice', w);
    await page.getByRole('button', { name: 'Manual', exact: true }).click();
    await snap(page, '08-turn-manual', w);
    await page.getByRole('button', { name: /^BANK/ }).click();
    await expect(page.getByRole('button', { name: /^↶ Undo$/ })).toBeVisible();
    await snap(page, '09-hand-over-undo', w);
    await startTurn(page);
    await page.getByRole('button', { name: /^BUST/ }).click();
    await snap(page, '10-confirm-bust', w);
    await page.getByRole('button', { name: /(Bank|Bust) & pass/ }).click();
    await startTurn(page);
    await quick(page);
    await page.getByRole('button', { name: /^3×1 \+/ }).click();
    await page.getByRole('button', { name: /^1 \+/ }).click();
    await bank(page); // Cy reaches the target: final round
    await page.getByRole('link', { name: 'Scoreboard' }).click();
    await snap(page, '11-scoreboard', w);
    await page.goBack();
    await startTurn(page);
    await page.getByRole('button', { name: /^BUST/ }).click();
    await page.getByRole('button', { name: /(Bank|Bust) & pass/ }).click();
    await startTurn(page);
    await page.getByRole('button', { name: /^BUST/ }).click();
    await page.getByRole('button', { name: /(Bank|Bust) & pass/ }).click();
    await expect(page.getByText('Game over')).toBeVisible();
    await snap(page, '12-final', w);
    await page.getByRole('button', { name: 'Archive game' }).click();
    await expect(page.getByText(/wins by/)).toBeVisible();
    await snap(page, '13-game-detail', w);
    await page.goto('/#/archive');
    await snap(page, '14-archive', w);
    await page.goto('/#/settings');
    await snap(page, '15-settings', w);
  });
}
