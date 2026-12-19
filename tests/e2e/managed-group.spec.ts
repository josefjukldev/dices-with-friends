import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { archiveGame, fresh } from './helpers';
import { createFakeFirestore } from './support/fakeFirestore';
import type { FakeFirestore } from './support/fakeFirestore';

async function device(browser: Browser, fake: FakeFirestore) {
  const ctx = await browser.newContext({ viewport: { width: 393, height: 740 } });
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

async function createManaged(page: Page, name: string, me: string) {
  await openGroups(page);
  await page.getByRole('button', { name: 'Create group' }).click();
  await page.getByRole('textbox', { name: 'Group name' }).fill(name);
  await page.getByRole('textbox', { name: 'Your name in this group' }).fill(me);
  await page.getByRole('button', { name: 'Create and invite' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
}

async function axe(page: Page, label: string) {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa']).analyze();
  expect(
    r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`),
    label
  ).toEqual([]);
}

test('admin invites, member asks, admin approves, then removes', async ({ browser }) => {
  const fake = createFakeFirestore();
  const a = await device(browser, fake);
  const b = await device(browser, fake);

  await createManaged(a.page, 'Friday group', 'Ann');
  await expect(a.page.getByText('Admin').first()).toBeVisible();
  await axe(a.page, 'admin group detail');

  // a new group opens at its first invite: no name to type, the link is ready
  const linkBox = a.page.getByRole('textbox', { name: 'Invite link' });
  await expect(linkBox).toBeVisible();
  const link = await linkBox.inputValue();
  await a.page.keyboard.press('Escape');
  await expect(a.page.getByText('Invited person 1')).toBeVisible();
  expect(link).toMatch(/#\/join\//);
  await a.page.keyboard.press('Escape');

  await b.page.goto(link);
  await expect(b.page.getByRole('heading', { name: 'Join a group' })).toBeVisible();
  await b.page.getByRole('textbox', { name: 'Your name in this group' }).fill('Bob');
  await axe(b.page, 'join screen');
  await b.page.getByRole('button', { name: 'Ask to join' }).click();
  await expect(b.page.getByText(/waiting for the admin|Waiting for the admin/i).first()).toBeVisible();

  await openGroups(a.page);
  await a.page.getByRole('link', { name: 'Friday group' }).click();
  await a.page.getByRole('button', { name: 'Sync now' }).click();
  await expect(a.page.getByText('Bob wants to join')).toBeVisible();
  await axe(a.page, 'pending claim');
  await a.page.getByRole('button', { name: 'Approve' }).click();
  await expect(a.page.getByText('Bob wants to join')).toBeHidden();

  // a game of the admin reaches the approved member
  await archiveGame(a.page, {});
  await expect.poll(() => fake.docCount()).toBe(1);
  await openGroups(b.page);
  await b.page.getByRole('link', { name: 'Friday group' }).click();
  await b.page.getByRole('button', { name: 'Sync now' }).click();
  await expect(b.page.getByText('1 game received')).toBeVisible();

  // removal: the admin removes Bob; later games are not uploaded for him
  await openGroups(a.page);
  await a.page.getByRole('link', { name: 'Friday group' }).click();
  await a.page.getByRole('button', { name: /Bob/ }).first().click();
  await a.page.getByRole('button', { name: 'Remove', exact: true }).click();
  await a.page.getByRole('button', { name: 'Remove', exact: true }).last().click();
  await expect.poll(() => fake.opCount()).toBeGreaterThan(4);
  await b.page.getByRole('button', { name: 'Sync now' }).click();
  await expect(b.page.getByText(/removed/i).first()).toBeVisible();

  await a.ctx.close();
  await b.ctx.close();
});

test('a second invite needs one tap and no name', async ({ browser }) => {
  const fake = createFakeFirestore();
  const a = await device(browser, fake);
  await createManaged(a.page, 'Friday group', 'Ann');
  await expect(a.page.getByRole('textbox', { name: 'Invite link' })).toBeVisible();
  await a.page.keyboard.press('Escape');
  await a.page.getByRole('button', { name: 'Invite a person' }).click();
  await expect(a.page.getByRole('textbox', { name: 'Invite link' })).toBeVisible();
  await a.page.keyboard.press('Escape');
  await expect(a.page.getByText('Invited person 2')).toBeVisible();
  await a.ctx.close();
});
