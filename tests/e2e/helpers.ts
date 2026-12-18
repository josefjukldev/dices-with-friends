import { expect } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';

export async function fresh(page: Page, lang: 'en' | 'cs' = 'en') {
  await page.goto('/');
  await page.evaluate(async () => {
    sessionStorage.clear();
    const dbs = await indexedDB.databases();
    await Promise.all(
      dbs.map(
        (d) =>
          new Promise((r) => {
            const q = indexedDB.deleteDatabase(d.name!);
            q.onsuccess = q.onerror = q.onblocked = () => r(null);
          })
      )
    );
  });
  await page.goto('/');
  if (lang === 'en') {
    await page.getByRole('link', { name: 'Nastavení' }).click();
    await page.getByRole('button', { name: 'English' }).click();
    await page.getByRole('link', { name: 'Home' }).click();
  }
}

export async function startGame(page: Page, names: string[], opts: { target?: number; minutes?: number } = {}) {
  await page.getByRole('button', { name: /New game|Nová hra|Start your first game|Začít první hru/ }).click();
  const inputs = page.getByRole('textbox', { name: /Player \d name|Jméno hráče \d/ });
  // the New game screen loads on first use: wait for it before counting the rows
  await expect(inputs.first()).toBeVisible();
  for (let i = 0; i < names.length; i++) {
    if ((await inputs.count()) <= i) await page.getByRole('button', { name: /Add player|Přidat hráče/ }).click();
    await inputs.nth(i).fill(names[i]);
  }
  await page.getByRole('button', { name: /^Next$|^Další$/ }).click();
  if (opts.target) {
    await page.getByRole('button', { name: /^Custom$|^Vlastní$/ }).click();
    await page.locator('input[inputmode="numeric"]').fill(String(opts.target));
  }
  if (opts.minutes) {
    await page.getByRole('button', { name: /Time limit|Časový limit/ }).click();
    await page.getByRole('button', { name: /^Custom$|^Vlastní$/ }).click();
    await page.locator('input[inputmode="numeric"]').fill(String(opts.minutes));
  }
  await page.getByRole('button', { name: /Start game|Začít hru/ }).click();
  await expect(page.getByRole('button', { name: /Start turn|Začít kolo/ })).toBeVisible();
}

export const startTurn = (page: Page) => page.getByRole('button', { name: /Start turn|Začít kolo/ }).click();
export const quick = (page: Page) => page.getByRole('button', { name: /^Quick picks$|^Rychlé volby$/ }).click();

/** Plays a banked turn of exactly `total` points using 3x4 (400) + 1 (100) style picks. */
export async function bankTurn(page: Page, picks: string[]) {
  await startTurn(page);
  await quick(page);
  for (const p of picks) await page.getByRole('button', { name: new RegExp(`^${p.replace(/[+×]/g, (c) => '\\' + c)} \\+`) }).click();
  await bank(page);
}

/** Taps Bank. A normal bank goes straight to the hand-over; a bank that ends the game asks to confirm first. */
export async function bank(page: Page) {
  await page.getByRole('button', { name: /^BANK/ }).click();
  const confirm = page.getByRole('button', { name: /(Bank|Bust) & pass|Zapsat a|Propad a/ });
  const next = page.getByRole('button', { name: /Start turn|Začít kolo/ });
  await expect(confirm.or(next)).toBeVisible();
  if (await confirm.isVisible()) await confirm.click();
}

export async function newDevice(browser: Browser) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 740 }, acceptDownloads: true });
  const page = await ctx.newPage();
  await fresh(page);
  return { ctx, page };
}

/** Plays and archives a 2-player game on `page`; leaves it on the game detail with the send prompt. */
export async function archiveGame(page: Page, opts: { place?: string; group?: string } = {}) {
  await page.evaluate(() => (location.hash = '#/'));
  await page.getByRole('button', { name: /New game|Start your first game/ }).click();
  await page.getByRole('textbox', { name: 'Player 1 name' }).fill('Ann');
  await page.getByRole('textbox', { name: 'Player 2 name' }).fill('Bob');
  if (opts.group !== undefined) await page.getByRole('combobox').selectOption({ label: opts.group });
  await page.getByRole('button', { name: 'Next' }).click();
  await page.getByRole('button', { name: /^Custom$/ }).click();
  await page.locator('input[inputmode="numeric"]').fill('1000');
  if (opts.place) {
    await page.getByRole('switch', { name: /Save location/ }).click();
    await page.getByRole('textbox', { name: /Place name/ }).fill(opts.place);
  }
  await page.getByRole('button', { name: 'Start game' }).click();
  await startTurn(page);
  await quick(page);
  await page.getByRole('button', { name: /^3×1 \+/ }).click();
  await page.getByRole('button', { name: /^1 \+/ }).click();
  await bank(page);
  await bankTurn(page, ['3×4', '1']);
  await page.getByRole('button', { name: 'Archive game' }).click();
  await expect(page.getByText(/wins by/)).toBeVisible();
}
