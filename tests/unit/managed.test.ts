// @vitest-environment node
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { FarkleDb, swapDatabase } from '../../src/storage/db';
import * as repo from '../../src/storage/repo';
import { syncGroup } from '../../src/sync/engine';
import { createMemoryAdapter } from '../../src/sync/memoryAdapter';
import {
  activateMember,
  approveClaim,
  claimInvite,
  createManagedGroup,
  cutOff,
  invitePerson,
  managedCodec,
  managedInviteLink,
  parseManagedInvite,
  rosterOf,
  transferAdmin
} from '../../src/sync/managed';
import { reduceRoster } from '../../src/sync/roster';
import type { OpBody } from '../../src/sync/roster';
import { archivedFixture } from '../fixtures/archived';
import type { Group } from '../../src/storage/types';

let n = 0;
const phones: Record<string, FarkleDb> = {};
const on = (name: string) => swapDatabase((phones[name] ??= new FarkleDb(`managed-${n++}-${name}`)));
beforeEach(() => {
  for (const k of Object.keys(phones)) delete phones[k];
});

async function archive(id: string, groupId: string, at: number) {
  const { game, turns } = archivedFixture(id, ['Ann', 'Bob'], 4, at);
  const g = { ...game, groupId };
  await repo.saveGame(g);
  for (const t of turns) await repo.appendTurn(g, { ...t, id: id + t.id });
}

/** Admin side: invite `label`, then a phone joins, then the admin approves. Returns both groups. */
async function enrol(adapter: ReturnType<typeof createMemoryAdapter>, admin: Group, label: string, phone: string) {
  on('admin');
  const { group: g1, invite } = await invitePerson(admin, label, adapter);
  const link = managedInviteLink(invite, 'https://x/');
  on(phone);
  const parsed = parseManagedInvite(link)!;
  const claimed = await claimInvite(parsed, label, adapter);
  if ('error' in claimed) throw new Error(claimed.error);
  let mine = (await syncGroup(claimed.group, adapter)).group; // pending: nothing to read yet
  expect(mine.role).toBe('pending');
  on('admin');
  const seen = (await syncGroup(g1, adapter)).group; // the claim shows up
  expect(Object.keys(seen.claims ?? {})).toEqual([parsed.inviteId]);
  const approved = await approveClaim(seen, parsed.inviteId, adapter);
  on(phone);
  mine = (await syncGroup(mine, adapter)).group;
  return { admin: approved, member: mine };
}

describe('managed groups', () => {
  it('invite, claim, approve: the member gets the keys and the roster', async () => {
    const adapter = createMemoryAdapter();
    on('admin');
    const g0 = await createManagedGroup('Friday', 'Ada', { autoShare: true, includePlace: false }, adapter);
    expect(adapter.roots.get(g0.id)).toBe(g0.adminPub);
    const { admin, member } = await enrol(adapter, g0, 'Tom', 'tom');
    expect(member.role).toBe('member');
    expect(member.epochKeys?.['1']).toBe(admin.epochKeys?.['1']);
    const roster = rosterOf(member);
    expect(
      Object.values(roster.members)
        .map((m) => [m.name, m.state])
        .sort()
    ).toEqual([
      ['Ada', 'member'],
      ['Tom', 'member']
    ]);
    expect(roster.invites[Object.keys(roster.invites)[0]].state).toBe('approved');
  });

  it('an invite works once and only for the link holder', async () => {
    const adapter = createMemoryAdapter();
    on('admin');
    const g = await createManagedGroup('Friday', 'Ada', { autoShare: true, includePlace: false }, adapter);
    const { invite } = await invitePerson(g, 'Tom', adapter);
    on('tom');
    expect('error' in (await claimInvite(invite, 'Tom', adapter))).toBe(false);
    on('eve');
    expect(await claimInvite(invite, 'Eve', adapter)).toEqual({ error: 'used' });
    // a link that names another admin is refused
    on('mal');
    expect(await claimInvite({ ...invite, admin: 'A'.repeat(22) }, 'Mal', adapter)).toEqual({ error: 'mismatch' });
    expect(await claimInvite({ ...invite, id: 'B'.repeat(22) }, 'Mal', adapter)).toEqual({ error: 'unknown' });
  });

  it('games flow between members, signed, and a removed member loses access to new games', async () => {
    const adapter = createMemoryAdapter();
    on('admin');
    const g0 = await createManagedGroup('Friday', 'Ada', { autoShare: true, includePlace: false }, adapter);
    const t = await enrol(adapter, g0, 'Tom', 'tom');
    const c = await enrol(adapter, t.admin, 'Cy', 'cy');
    let admin = c.admin;
    let tom = t.member;
    let cy = c.member;

    on('admin');
    await archive('g1', admin.id, 1000);
    admin = (await syncGroup(admin, adapter)).group;
    on('tom');
    tom = (await syncGroup(tom, adapter)).group;
    expect((await repo.getGame('g1'))?.groupId).toBe(admin.id);
    on('cy');
    cy = (await syncGroup(cy, adapter)).group;
    expect(await repo.getGame('g1')).toBeTruthy();

    // the admin removes Tom: the key changes
    on('admin');
    const tomId = Object.values(rosterOf(admin).members).find((m) => m.name === 'Tom')!.id;
    admin = await cutOff(admin, tomId, 'remove', adapter);
    expect(admin.epoch).toBe(2);
    await archive('g2', admin.id, 2000);
    admin = (await syncGroup(admin, adapter)).group;
    on('cy');
    cy = (await syncGroup(cy, adapter)).group;
    expect(cy.epoch).toBe(2);
    expect(await repo.getGame('g2')).toBeTruthy();
    on('tom');
    tom = (await syncGroup(tom, adapter)).group;
    expect(tom.role).toBe('removed');
    expect(tom.epochKeys?.['2']).toBeUndefined();
    expect(await repo.getGame('g2')).toBeUndefined();

    // Tom, still holding the old key, cannot slip a game in later (the server clock says it came after the cut)
    on('tom');
    const old = await managedCodec({ ...tom, log: t.member.log, epoch: 1 });
    const bundle = JSON.stringify({ games: [{ id: 'forged' }] });
    const sealed = await old!.seal('forged', bundle);
    const late = createMemoryAdapter(Date.now() + 10_000_000);
    for (const [gid, m] of adapter.ops) for (const d of m.values()) late.ops.set(gid, (late.ops.get(gid) ?? new Map()).set(d.id, d));
    for (const [gid, m] of adapter.docs) for (const d of m.values()) late.docs.set(gid, (late.docs.get(gid) ?? new Map()).set(d.id, d));
    await late.push(admin.id, { id: 'forged', ...sealed, e: 1 });
    on('cy');
    const r = await syncGroup(cy, late);
    expect(r.report.unreadable).toBe(1);
    expect(await repo.getGame('forged')).toBeUndefined();
  });

  it('deactivate and activate: access stops, then returns with all keys', async () => {
    const adapter = createMemoryAdapter();
    on('admin');
    const g0 = await createManagedGroup('Friday', 'Ada', { autoShare: true, includePlace: false }, adapter);
    const t = await enrol(adapter, g0, 'Tom', 'tom');
    let admin = t.admin;
    let tom = t.member;
    const tomId = Object.values(rosterOf(admin).members).find((m) => m.name === 'Tom')!.id;
    on('admin');
    admin = await cutOff(admin, tomId, 'deactivate', adapter);
    on('tom');
    tom = (await syncGroup(tom, adapter)).group;
    expect(tom.role).toBe('deactivated');
    on('admin');
    await archive('while-away', admin.id, 5000);
    admin = (await syncGroup(admin, adapter)).group;
    admin = await activateMember(admin, tomId, adapter);
    on('tom');
    tom = (await syncGroup(tom, adapter)).group;
    expect(tom.role).toBe('member');
    tom = (await syncGroup(tom, adapter)).group;
    expect(await repo.getGame('while-away')).toBeTruthy();
  });

  it('only the admin changes the roster; forged and out-of-order operations are ignored', () => {
    const admin = 'ADMIN';
    const op = (t: OpBody['t'], seq: number, by = admin, d: Record<string, unknown> = {}): OpBody => ({ t, by, seq, ts: 1, d });
    const ops = [
      op('rotate', 1, admin, { epoch: 1, memberId: 'a', name: 'Ada', dhPub: 'x' }),
      op('invite', 2, admin, { inviteId: 'i1', label: 'Tom' }),
      op('approve', 3, 'MALLORY', { inviteId: 'i1', memberId: 't', signPub: 'T', dhPub: 'y', name: 'Tom' }), // not the admin
      op('invite', 5, admin, { inviteId: 'i2', label: 'Gap' }), // seq 4 is missing
      op('approve', 3, admin, { inviteId: 'i1', memberId: 't', signPub: 'T', dhPub: 'y', name: 'Tom' }),
      op('approve', 3, admin, { inviteId: 'i1', memberId: 'z', signPub: 'Z', dhPub: 'y', name: 'Replay' }) // repeat of seq 3
    ];
    const r = reduceRoster(admin, ops);
    expect(
      Object.values(r.members)
        .map((m) => m.name)
        .sort()
    ).toEqual(['Ada', 'Tom']);
    expect(r.invites.i2).toBeUndefined();
    expect(r.lastSeq).toBe(3);
  });

  it('transferring the admin role makes the new admin sign the next operations', async () => {
    const adapter = createMemoryAdapter();
    on('admin');
    const g0 = await createManagedGroup('Friday', 'Ada', { autoShare: true, includePlace: false }, adapter);
    const t = await enrol(adapter, g0, 'Tom', 'tom');
    on('admin');
    const tomId = Object.values(rosterOf(t.admin).members).find((m) => m.name === 'Tom')!.id;
    const after = await transferAdmin(t.admin, tomId, adapter);
    on('tom');
    const tom = (await syncGroup(t.member, adapter)).group;
    expect(tom.role).toBe('admin');
    const { group: next } = await invitePerson(tom, 'Cy', adapter);
    expect(Object.values(rosterOf(next).invites).map((i) => i.label)).toContain('Cy');
    on('admin');
    const ada = (await syncGroup(after, adapter)).group;
    expect(ada.role).toBe('member');
  });

  it('the reducer applies the whole life cycle and ignores what breaks a rule', () => {
    const A = 'ADMIN';
    let seq = 0;
    const person = (n: string) => ({ memberId: n, signPub: 'S' + n, dhPub: 'D' + n, name: n });
    const op = (t: OpBody['t'], d: Record<string, unknown>): OpBody => ({ t, by: A, seq: ++seq, ts: 1000 + seq, d });
    // a rejected operation does not advance the counter: the next valid one reuses its number
    const bad = (t: OpBody['t'], d: Record<string, unknown>): OpBody => ({ t, by: A, seq: seq + 1, ts: 0, d });
    const ops: OpBody[] = [
      bad('rotate', { epoch: 2 }), // wrong epoch
      op('rotate', { epoch: 1, memberId: 'a', name: 'Ada', dhPub: 'DA' }),
      op('invite', { inviteId: 'i1', label: 'Bob' }),
      op('invite', { inviteId: 'i2', label: 'Cy' }),
      op('invite', { inviteId: 'i3', label: 'Di' }),
      op('revoke', { inviteId: 'i2' }),
      op('decline', { inviteId: 'i3' }),
      bad('decline', { inviteId: 'i3' }), // already closed
      op('approve', { inviteId: 'i1', ...person('b') }),
      op('deactivate', { memberId: 'b', epoch: 2 }),
      op('activate', { memberId: 'b' }),
      bad('activate', { memberId: 'b' }), // not deactivated any more
      op('remove', { memberId: 'b', epoch: 3 }),
      bad('remove', { memberId: 'b', epoch: 4 }), // already removed
      bad('transfer', { newAdminPub: 'nobody' }), // not a member
      bad('bogus' as OpBody['t'], {})
    ];
    const r = reduceRoster(A, ops);
    expect(r.members.b.state).toBe('removed');
    expect(r.invites.i2.state).toBe('revoked');
    expect(r.invites.i3.state).toBe('declined');
    expect(r.epoch).toBe(3);
    expect(r.admin).toBe(A);
  });

  it('a member can announce leaving; the admin cannot', () => {
    const A = 'ADMIN';
    const ops: OpBody[] = [
      { t: 'rotate', by: A, seq: 1, ts: 1, d: { epoch: 1, memberId: 'a', name: 'Ada', dhPub: 'DA' } },
      { t: 'invite', by: A, seq: 2, ts: 2, d: { inviteId: 'i1', label: 'Bob' } },
      { t: 'approve', by: A, seq: 3, ts: 3, d: { inviteId: 'i1', memberId: 'b', signPub: 'SB', dhPub: 'DB', name: 'Bob' } },
      { t: 'leave', by: 'SB', seq: 0, ts: 50, d: {} },
      { t: 'leave', by: A, seq: 0, ts: 60, d: {} },
      { t: 'leave', by: 'stranger', seq: 0, ts: 70, d: {} },
      { t: 'rotate', by: 'someone-else', seq: 4, ts: 4, d: { epoch: 2 } }
    ];
    const r = reduceRoster(A, ops);
    expect(r.members.b).toMatchObject({ state: 'left', cutAt: 50 });
    expect(r.members.a.state).toBe('member');
  });
});
