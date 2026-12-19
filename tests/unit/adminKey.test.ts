// @vitest-environment node
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { FarkleDb, swapDatabase } from '../../src/storage/db';
import * as repo from '../../src/storage/repo';
import { exportAdminKey, openAdminKey } from '../../src/sync/adminKey';
import { syncGroup } from '../../src/sync/engine';
import { createMemoryAdapter } from '../../src/sync/memoryAdapter';
import {
  adminGroups,
  claimInvite,
  createManagedGroup,
  cutOff,
  invitePerson,
  managedInviteLink,
  parseManagedInvite,
  approveClaim,
  restoreAdminKey,
  rosterOf
} from '../../src/sync/managed';
import type { Group } from '../../src/storage/types';

const FAST = 100_000;
let n = 0;
const phones: Record<string, FarkleDb> = {};
const on = (name: string) => swapDatabase((phones[name] ??= new FarkleDb(`adminkey-${n++}-${name}`)));
beforeEach(() => {
  for (const k of Object.keys(phones)) delete phones[k];
});

async function enrol(adapter: ReturnType<typeof createMemoryAdapter>, admin: Group, label: string, phone: string) {
  on('admin');
  const { group: g1, invite } = await invitePerson(admin, label, adapter);
  const parsed = parseManagedInvite(managedInviteLink(invite, 'https://x/'))!;
  on(phone);
  const claimed = await claimInvite(parsed, label, adapter);
  if ('error' in claimed) throw new Error(claimed.error);
  await repo.saveGroup(claimed.group);
  on('admin');
  const seen = (await syncGroup(g1, adapter)).group;
  const approved = await approveClaim(seen, parsed.inviteId, adapter);
  on(phone);
  return { admin: approved, member: (await syncGroup(claimed.group, adapter)).group };
}

describe('admin key backup', () => {
  it('round trips and refuses a wrong passphrase, a short one and junk', async () => {
    const adapter = createMemoryAdapter();
    on('admin');
    const g = await createManagedGroup('Friday', 'Ada', { autoShare: true, includePlace: false }, adapter);
    const me = (await repo.getIdentity())!;
    expect(await exportAdminKey('short', me, [g], 1, FAST)).toEqual({ error: 'weak' });
    const file = (await exportAdminKey('correct horse', me, [g], 1, FAST)) as string;
    expect(file).not.toContain(me.signPub);
    expect(file).not.toContain(g.epochKeys!['1']);
    expect(await openAdminKey(file, 'wrong horse!')).toEqual({ error: 'passphrase' });
    expect(await openAdminKey('{"x":1}', 'correct horse')).toEqual({ error: 'format' });
    expect(await openAdminKey('not json', 'correct horse')).toEqual({ error: 'format' });
    const damaged = JSON.stringify({ ...JSON.parse(file), ct: 'AAAA' + JSON.parse(file).ct.slice(4) });
    expect(await openAdminKey(damaged, 'correct horse')).toEqual({ error: 'passphrase' });
    const ok = await openAdminKey(file, 'correct horse');
    expect('error' in ok).toBe(false);
    if (!('error' in ok)) {
      expect(ok.identity.signPub).toBe(me.signPub);
      expect(ok.groups[0].epochKeys['1']).toBe(g.epochKeys!['1']);
    }
  });

  it('a new phone becomes the admin again, reads later key epochs and can still manage', async () => {
    const adapter = createMemoryAdapter();
    on('admin');
    const g0 = await createManagedGroup('Friday', 'Ada', { autoShare: true, includePlace: false }, adapter);
    const t = await enrol(adapter, g0, 'Tom', 'tom');
    const c = await enrol(adapter, t.admin, 'Cy', 'cy');
    on('admin');
    const file = (await exportAdminKey('correct horse', (await repo.getIdentity())!, adminGroups([c.admin]), 1, FAST)) as string;
    // the group key changes after the file was made
    const cut = await cutOff(c.admin, Object.values(rosterOf(c.admin).members).find((m) => m.name === 'Cy')!.id, 'remove', adapter);
    expect(cut.epoch).toBe(2);

    // the admin phone is lost; a fresh phone restores
    on('new');
    const opened = await openAdminKey(file, 'correct horse');
    if ('error' in opened) throw new Error(opened.error);
    const r = await restoreAdminKey(opened, { identity: await repo.getIdentity(), groups: [] }, adapter);
    if (!r.ok) throw new Error(r.error);
    await repo.saveIdentity(r.identity);
    expect(r.groups).toHaveLength(1);
    const back = (await syncGroup(r.groups[0], adapter)).group;
    expect(back.role).toBe('admin');
    expect(back.epoch).toBe(2);
    expect(back.epochKeys?.['2']).toBe(cut.epochKeys?.['2']);
    expect(Object.values(rosterOf(back).members).filter((m) => m.state === 'member')).toHaveLength(2);

    // it can invite again, and Tom (who never changed) sees the new admin actions
    const { group: g2 } = await invitePerson(back, 'Eve', adapter);
    expect(Object.keys(rosterOf(g2).invites)).toHaveLength(3);
    on('tom');
    const tom = (await syncGroup(t.member, adapter)).group;
    expect(rosterOf(tom).epoch).toBe(2);
  });

  it('refuses a file for a group the server does not know, and an identity clash', async () => {
    const adapter = createMemoryAdapter();
    on('admin');
    const g = await createManagedGroup('Friday', 'Ada', { autoShare: true, includePlace: false }, adapter);
    const me = (await repo.getIdentity())!;
    const opened = await openAdminKey((await exportAdminKey('correct horse', me, [g], 1, FAST)) as string, 'correct horse');
    if ('error' in opened) throw new Error(opened.error);
    adapter.roots.set(g.id, 'someone-else');
    on('x');
    expect(await restoreAdminKey(opened, { groups: [] }, adapter)).toEqual({ ok: false, error: 'nothing' });
    adapter.roots.set(g.id, g.adminPub!);
    // a phone that is a member elsewhere keeps its own key
    on('tom');
    const other = await createManagedGroup('Other', 'Tom', { autoShare: true, includePlace: false }, adapter);
    expect(await restoreAdminKey(opened, { identity: await repo.getIdentity(), groups: [other] }, adapter)).toEqual({
      ok: false,
      error: 'conflict'
    });
    // the same phone restoring again does not duplicate the group
    on('admin');
    expect(await restoreAdminKey(opened, { identity: me, groups: [g] }, adapter)).toEqual({ ok: false, error: 'nothing' });
  });
});
