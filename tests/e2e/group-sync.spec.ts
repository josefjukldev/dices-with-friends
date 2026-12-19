import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { archiveGame, fresh } from './helpers';
import { createFakeFirestore } from './support/fakeFirestore';
import type { FakeFirestore } from './support/fakeFirestore';

async function device(browser: Browser, fake: FakeFirestore, theme: 'light' | 'dark' = 'light') {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 740 }, colorScheme: theme });
  await fake.install(ctx);
  const page = await ctx.newPage();
  await fresh(page);
  return { ctx, page };
}

async function openGroups(page: Page) {
  await page.evaluate(() => (location.hash = '#/settings'));
  await page.getByRole('link', { name: 'Open groups & players' }).click();
  await expect(page.getByRole('heading', { name: 'Groups & players' })).toBeVisible();
}

/** Creates a group on `page`; returns the invite link. */
async function createGroup(page: Page, name = 'Friday group') {
  await openGroups(page);
  await page.getByRole('button', { name: 'Create group' }).click();
  await page.getByRole('textbox', { name: 'Group name' }).fill(name);
  await page.getByRole('switch', { name: /Managed group/ }).click(); // these tests cover the open-group flow
  await page.getByRole('button', { name: 'Create and invite' }).click();
  const link = page.getByRole('textbox', { name: 'Invite link' });
  await expect(link).toHaveValue(/#\/join\//);
  const value = await link.inputValue();
  await page.keyboard.press('Escape');
  return value;
}

async function join(page: Page, invite: string) {
  await page.goto(invite);
  await expect(page.getByRole('heading', { name: 'Join a group' })).toBeVisible();
  await page.getByRole('button', { name: 'Join the group' }).click();
  await expect(page.getByRole('heading', { name: 'Groups & players' })).toBeVisible();
}

/** Opens the detail page of a group (sync, sharing and leaving live there). */
async function openGroup(page: Page, name = 'Friday group') {
  await openGroups(page);
  await page.getByRole('link', { name }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
}

const goHome = (page: Page) => page.evaluate(() => (location.hash = '#/'));

test('a game archived on phone A shows up on phone B through the group, encrypted in transit', async ({ browser }) => {
  const fake = createFakeFirestore();
  const a = await device(browser, fake);
  const b = await device(browser, fake);

  const invite = await createGroup(a.page);
  await archiveGame(a.page, { place: 'Pub Na Rohu' });
  await expect.poll(() => fake.docCount()).toBe(1);

  await join(b.page, invite);
  await expect(b.page.getByText('1 new game from “Friday group”.')).toBeVisible();
  await b.page.screenshot({ path: 'shots/30-group-received.png' });
  await b.page.getByRole('link', { name: 'Friday group' }).click();
  await expect(b.page.getByText('1 game received')).toBeVisible();
  await b.page.evaluate(() => (location.hash = '#/archive'));
  await expect(b.page.locator('a.link-card')).toHaveCount(1);
  await b.page.locator('a.link-card').click();
  await expect(b.page.getByText(/wins by/)).toBeVisible();
  await expect(b.page.getByText(/shared with you/)).toBeVisible();

  // only ciphertext left the phones. Search for long, distinctive tokens: short words such as "Ann" or "lat"
  // can appear by chance inside random base64 text and would make this test flaky.
  const bodies = fake.requests.map((r) => r.body).join('\n');
  for (const secret of ['"players"', '"location"', '"placeLabel"', '"lat"', '"review"', '"result"', 'Pub Na Rohu', 'wins by'])
    expect(bodies).not.toContain(secret);
  const stored = [...fake.groups.entries()]
    .filter(([k]) => k.endsWith('/games'))
    .flatMap(([, g]) => [...g.values()].map(({ createdAt, ct, iv }) => ({ createdAt, ct, iv })));
  expect(stored.length).toBeGreaterThan(0);
  for (const d of stored) {
    expect(Object.keys(d).sort()).toEqual(['createdAt', 'ct', 'iv']);
    // the ciphertext is not readable JSON/text even when decoded as base64
    const decoded = Buffer.from(d.ct.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('latin1');
    for (const secret of ['Pub Na Rohu', 'placeLabel', 'players', 'Farkle']) expect(decoded).not.toContain(secret);
  }

  await a.ctx.close();
  await b.ctx.close();
});

test('without a group the app makes no Firestore requests', async ({ browser }) => {
  const fake = createFakeFirestore();
  const a = await device(browser, fake);
  await archiveGame(a.page);
  await a.page.evaluate(() => (location.hash = '#/archive'));
  await a.page.waitForTimeout(500);
  expect(fake.requests).toHaveLength(0);
  await a.ctx.close();
});

test('syncing again never duplicates games; both phones end with the same archive', async ({ browser }) => {
  const fake = createFakeFirestore();
  const a = await device(browser, fake);
  const b = await device(browser, fake);
  const invite = await createGroup(a.page);
  await join(b.page, invite);

  await archiveGame(b.page); // B scores a game, A receives it
  await expect.poll(() => fake.docCount()).toBe(1);
  await openGroup(a.page);
  await a.page.getByRole('button', { name: 'Sync now' }).click();
  await expect(a.page.getByText('1 game received')).toBeVisible();
  await a.page.getByRole('button', { name: 'Sync now' }).click();
  await a.page.getByRole('button', { name: 'Sync now' }).click();
  await expect(a.page.getByText('1 game received')).toBeVisible();
  await a.page.evaluate(() => (location.hash = '#/archive'));
  await expect(a.page.locator('a.link-card')).toHaveCount(1);
  expect(fake.docCount()).toBe(1);

  await a.ctx.close();
  await b.ctx.close();
});

test('failures are shown calmly and the app recovers; quota and offline are different messages', async ({ browser }) => {
  const fake = createFakeFirestore();
  const a = await device(browser, fake);
  await createGroup(a.page);
  fake.setMode('down');
  await archiveGame(a.page);
  await openGroup(a.page);
  await a.page.getByRole('button', { name: 'Sync now' }).click();
  await expect(a.page.getByText('No connection. Will retry later.')).toBeVisible();
  expect(fake.docCount()).toBe(0);
  fake.setMode('quota');
  await a.page.getByRole('button', { name: 'Sync now' }).click();
  // the app retries a busy answer a few times (about 7 s) before it shows the calm message
  await expect(a.page.getByText(/The server is busy or the free daily limit is used up/)).toBeVisible({ timeout: 20000 });
  fake.setMode('ok');
  await a.page.getByRole('button', { name: 'Sync now' }).click();
  await expect(a.page.getByText(/Last sync/)).toBeVisible();
  await expect.poll(() => fake.docCount()).toBe(1); // the game archived while offline went out now
  await a.ctx.close();
});

test('leaving a group stops all syncing from that phone', async ({ browser }) => {
  const fake = createFakeFirestore();
  const a = await device(browser, fake);
  await createGroup(a.page);
  await openGroup(a.page);
  await a.page.getByRole('button', { name: 'Leave group' }).click();
  await a.page.getByRole('dialog').getByRole('button', { name: 'Leave group' }).click();
  await expect(a.page.getByText(/You are not in a group yet/)).toBeVisible();
  const before = fake.requests.length;
  await goHome(a.page);
  await archiveGame(a.page);
  await a.page.waitForTimeout(500);
  expect(fake.requests.length).toBe(before);
  expect(fake.docCount()).toBe(0);
  await a.ctx.close();
});

test('with auto-share off a game can still be added to the group by hand', async ({ browser }) => {
  const fake = createFakeFirestore();
  const a = await device(browser, fake);
  await createGroup(a.page);
  await openGroup(a.page);
  await a.page.getByRole('switch', { name: 'Share my new games' }).click();
  await goHome(a.page);
  await archiveGame(a.page);
  await a.page.waitForTimeout(400);
  expect(fake.docCount()).toBe(0);
  await a.page.getByRole('button', { name: 'Send to players' }).first().click();
  await a.page.getByRole('button', { name: 'Add to “Friday group”' }).click();
  await expect(a.page.getByText('Added to “Friday group”.')).toBeVisible();
  expect(fake.docCount()).toBe(1);
  await a.ctx.close();
});

test('the detail page lists the players seen in the group, and the Players tab merges spellings', async ({ browser }) => {
  const fake = createFakeFirestore();
  const a = await device(browser, fake);
  await createGroup(a.page);
  await archiveGame(a.page);
  await expect.poll(() => fake.docCount()).toBe(1);
  await openGroups(a.page);
  await expect(a.page.getByRole('link', { name: 'Friday group' })).toContainText('2 players');
  await a.page.getByRole('link', { name: 'Friday group' }).click();
  await expect(a.page.getByRole('heading', { name: 'Players in this group' })).toBeVisible();
  await expect(a.page.getByRole('button', { name: /^Ann/ })).toContainText('1 game');
  await a.page.evaluate(() => (location.hash = '#/groups'));
  await a.page.getByRole('button', { name: 'Players', exact: true }).click();
  await a.page.getByRole('button', { name: /^Bob/ }).click();
  const dlg = a.page.getByRole('dialog', { name: 'Bob' });
  await dlg.getByLabel('Count Bob as').selectOption('Ann');
  await dlg.getByRole('button', { name: 'Merge', exact: true }).click();
  await expect(a.page.getByRole('button', { name: /^Bob/ })).toHaveCount(0);
  await expect(a.page.getByRole('button', { name: /^Ann/ })).toContainText('1 game');
  await a.ctx.close();
});

test('a new group can replace an old one for the people who stay', async ({ browser }) => {
  const fake = createFakeFirestore();
  const a = await device(browser, fake);
  await createGroup(a.page);
  await openGroup(a.page);
  await a.page.getByRole('button', { name: 'New group (replace this one)' }).click();
  await a.page.getByRole('button', { name: 'Create and invite' }).click();
  await expect(a.page.getByRole('textbox', { name: 'Invite link' })).toHaveValue(/#\/join\//);
  await a.page.keyboard.press('Escape');
  await expect(a.page.getByRole('heading', { name: 'Friday group' })).toBeVisible();
  await a.page.evaluate(() => (location.hash = '#/groups'));
  await expect(a.page.getByRole('link', { name: 'Friday group' })).toHaveCount(2);
  await a.ctx.close();
});

test('a game goes only to its own group; private games never leave the phone', async ({ browser }) => {
  const fake = createFakeFirestore();
  const a = await device(browser, fake);
  const inviteA = await createGroup(a.page, 'Alpha');
  await createGroup(a.page, 'Beta');
  await archiveGame(a.page, { group: 'Alpha' });
  await archiveGame(a.page, { group: 'Beta' });
  await archiveGame(a.page, { group: 'No group (private)' });
  await expect.poll(() => fake.docCount()).toBe(2);
  await a.page.waitForTimeout(500);
  expect(fake.docCount()).toBe(2); // the private game stayed home

  // a second phone in Alpha receives exactly one game
  const b = await device(browser, fake);
  await b.page.goto(inviteA);
  await b.page.getByRole('button', { name: 'Join the group' }).click();
  await expect(b.page.getByRole('heading', { name: 'Groups & players' })).toBeVisible();
  await expect(b.page.getByRole('link', { name: 'Alpha' })).toContainText('1 game');
  await b.page.evaluate(() => (location.hash = '#/archive'));
  await expect(b.page.locator('a.link-card')).toHaveCount(1);

  // the archive on phone A filters by group
  await a.page.evaluate(() => (location.hash = '#/archive'));
  await expect(a.page.locator('a.link-card')).toHaveCount(3);
  await a.page.getByRole('button', { name: 'Private', exact: true }).click();
  await expect(a.page.locator('a.link-card')).toHaveCount(1);
  await a.page.getByRole('button', { name: 'Beta', exact: true }).click();
  await expect(a.page.locator('a.link-card')).toHaveCount(1);

  // an uploaded game cannot be moved
  await a.page.locator('a.link-card').click();
  await a.page.getByRole('button', { name: 'Group…' }).click();
  await expect(a.page.getByText(/cannot be changed or moved/)).toBeVisible();
  await a.ctx.close();
  await b.ctx.close();
});

test('a wrong invite or an invite for a group you are already in is explained', async ({ browser }) => {
  const fake = createFakeFirestore();
  const a = await device(browser, fake);
  const invite = await createGroup(a.page);
  await a.page.goto(invite);
  await expect(a.page.getByText('You are already in this group.')).toBeVisible();
  await a.page.goto('/#/join/not-an-invite');
  await expect(a.page.getByRole('alert')).toContainText('not a valid invite link');
  await openGroups(a.page);
  await a.page.getByRole('button', { name: 'Join with a link' }).click();
  await a.page.getByRole('textbox', { name: 'Invite link' }).fill('hello');
  await a.page.getByRole('button', { name: 'Check link' }).click();
  await expect(a.page.getByRole('alert')).toContainText('not a valid invite link');
  await a.ctx.close();
});

for (const theme of ['light', 'dark'] as const) {
  test(`group screens pass the accessibility scan, ${theme}`, async ({ browser }) => {
    const fake = createFakeFirestore();
    const a = await device(browser, fake, theme);
    await a.page.evaluate(() => (location.hash = '#/settings'));
    await a.page.getByRole('button', { name: theme === 'dark' ? 'Dark' : 'Light' }).click();
    const scan = async (name: string) => {
      const r = await new AxeBuilder({ page: a.page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
      expect(
        r.violations.map(
          (v) =>
            `${v.id}: ${v.nodes
              .map((n) => n.target.join(' '))
              .slice(0, 2)
              .join(' | ')}`
        ),
        name
      ).toEqual([]);
    };
    await scan('settings');
    await openGroups(a.page);
    await scan('groups empty');
    await a.page.getByRole('button', { name: 'Create group' }).click();
    await scan('create sheet');
    await a.page.getByRole('textbox', { name: 'Group name' }).fill('Friday group');
    await a.page.getByRole('switch', { name: /Managed group/ }).click();
    await a.page.getByRole('button', { name: 'Create and invite' }).click();
    await expect(a.page.getByRole('textbox', { name: 'Invite link' })).toBeVisible();
    await scan('invite sheet');
    const invite = await a.page.getByRole('textbox', { name: 'Invite link' }).inputValue();
    await a.page.keyboard.press('Escape');
    await scan('groups with a group');
    await a.page.getByRole('link', { name: 'Friday group' }).click();
    await scan('group detail');
    await a.page.evaluate(() => (location.hash = '#/groups'));
    await a.page.getByRole('button', { name: 'Players', exact: true }).click();
    await scan('players tab');
    await a.page.getByRole('button', { name: 'Groups', exact: true }).click();
    await a.page.screenshot({ path: `shots/31-groups-${theme}.png` });
    const b = await device(browser, fake, theme);
    await b.page.goto(invite);
    await expect(b.page.getByRole('heading', { name: 'Join a group' })).toBeVisible();
    const r = await new AxeBuilder({ page: b.page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    expect(r.violations.map((v) => v.id)).toEqual([]);
    await b.page.screenshot({ path: `shots/32-join-${theme}.png` });
    await a.ctx.close();
    await b.ctx.close();
  });
}
