// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { FarkleDb, swapDatabase } from '../../src/storage/db';
import * as repo from '../../src/storage/repo';
import { setSyncAdapter, useSync } from '../../src/state/syncStore';
import { createMemoryAdapter } from '../../src/sync/memoryAdapter';
import { SyncError } from '../../src/sync/adapter';
import { archivedFixture } from '../fixtures/archived';

const opts = { autoShare: true, includePlace: false, shareExisting: false };
let n = 0;
beforeEach(() => {
  swapDatabase(new FarkleDb('syncstore-' + n++));
  setSyncAdapter(createMemoryAdapter());
  useSync.setState({ groups: [], loaded: false, busy: {}, notice: undefined });
});

describe('sync store: managed groups (admin side)', () => {
  it('creates a managed group, invites, revokes, and leaves', async () => {
    const s = useSync.getState();
    const g = await s.createManaged('Friday', 'Ann', opts);
    if (g === 'limit') throw new Error('limit');
    expect(g.mode).toBe('managed');
    expect(g.role).toBe('admin');
    const link = await useSync.getState().invitePerson(g.id, 'Bob');
    expect(link).toMatch(/#\/join\/|\./);
    const cur = useSync.getState().groups[0];
    const inviteId = Object.keys(cur.invites ?? {})[0];
    expect(inviteId).toBeTruthy();
    expect(await useSync.getState().closeInvite(g.id, inviteId, 'revoke')).toBe(true);
    // unknown people change nothing
    for (const r of [
      await useSync.getState().cutOff(g.id, 'nobody', 'remove'),
      await useSync.getState().activate(g.id, 'nobody'),
      await useSync.getState().makeAdmin(g.id, 'nobody')
    ])
      expect(typeof r).toBe('boolean');
    expect(await useSync.getState().cutOff('missing', 'x', 'remove')).toBe(false);
    await useSync.getState().leaveGroup(g.id);
    expect(useSync.getState().groups).toHaveLength(0);
  });

  it('upgrades an open group: games move into the new managed group', async () => {
    const open = await useSync.getState().createGroup('Old', opts);
    if (open === 'limit') throw new Error('limit');
    const { game, turns } = archivedFixture('g1', ['Ann', 'Bob'], 4, 1_000);
    const grouped = { ...game, groupId: open.id };
    await repo.saveGame(grouped);
    for (const t of turns) await repo.appendTurn(grouped, { ...t, id: 'g1' + t.id });
    const up = await useSync.getState().upgradeGroup(open.id, 'Ann');
    if (typeof up === 'string') throw new Error(up);
    expect(up.mode).toBe('managed');
    expect((await repo.listArchive()).find((x) => x.id === 'g1')?.groupId).toBe(up.id);
    expect(await useSync.getState().upgradeGroup('missing', 'Ann')).toBe('failed');
  });

  it('shares a game through a managed group with the managed codec', async () => {
    const g = await useSync.getState().createManaged('Friday', 'Ann', opts);
    if (g === 'limit') throw new Error('limit');
    const { game: base, turns } = archivedFixture('g2', ['Ann', 'Bob'], 4, 2_000);
    const game = { ...base, groupId: g.id };
    await repo.saveGame(game);
    for (const t of turns) await repo.appendTurn(game, { ...t, id: 'g2' + t.id });
    expect(await useSync.getState().shareGame(g.id, game)).toBe('ok');
    expect(useSync.getState().groups[0].syncedIds).toContain('g2');
  });
});

describe('sync store: quota pause', () => {
  it('skips automatic sync while paused, still syncs on demand, and shows a calm status on a busy roster action', async () => {
    const cloud = createMemoryAdapter();
    setSyncAdapter(cloud);
    const g = await useSync.getState().createManaged('Friday', 'Ann', opts);
    if (g === 'limit') throw new Error('limit');
    cloud.failWith = new SyncError('quota');
    expect(await useSync.getState().invitePerson(g.id, 'Bob')).toBeUndefined();
    const paused = useSync.getState().groups[0];
    expect(paused.lastError).toBe('quota');
    expect(paused.pausedUntil).toBeGreaterThan(Date.now());
    delete cloud.failWith;
    expect(await useSync.getState().syncNow(g.id)).toBeUndefined();
    const forced = await useSync.getState().syncNow(g.id, true);
    expect(forced?.error).toBeUndefined();
    expect(useSync.getState().groups[0].pausedUntil).toBeUndefined();
  });
});
