// @vitest-environment node
/* eslint-disable @typescript-eslint/no-explicit-any -- loose JSON bodies in request assertions */
import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { beforeEach, describe, expect, it } from 'vitest';
import { FarkleDb, swapDatabase } from '../../src/storage/db';
import * as repo from '../../src/storage/repo';
import { decryptGame, encryptGame, newGroupCredentials, packText, unpackText } from '../../src/sync/crypto';
import { inviteLink, parseInvite } from '../../src/sync/invite';
import { SyncError } from '../../src/sync/adapter';
import { createFirestoreAdapter } from '../../src/sync/firestoreRest';
import { createMemoryAdapter } from '../../src/sync/memoryAdapter';
import { quotaPause, syncGroup } from '../../src/sync/engine';
import { archivedFixture } from '../fixtures/archived';
import type { Group } from '../../src/storage/types';

let n = 0;
const device = () => swapDatabase(new FarkleDb('sync-' + n++));
beforeEach(() => device());

const GID = 'T'.repeat(22);
const mkGroup = (over: Partial<Group> = {}): Group => ({
  ...newGroupCredentials(),
  id: GID,
  name: 'Friday group',
  createdAt: 1,
  joinedAt: 1,
  autoShare: true,
  includePlace: false,
  syncedIds: [],
  received: 0,
  ...over
});

async function saveArchived(id: string, at: number, groupId: string | null = GID) {
  const { game: base, turns } = archivedFixture(id, ['Ann', 'Bob'], 4, at);
  const game = { ...base, groupId: groupId ?? undefined };
  await repo.saveGame(game);
  for (const t of turns) await repo.appendTurn(game, { ...t, id: id + t.id });
  return game;
}

describe('crypto', () => {
  const g = newGroupCredentials();
  it('creates a 22 character id and a 43 character key (base64url)', () => {
    expect(g.id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect(g.key).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newGroupCredentials().key).not.toBe(g.key);
  });
  it('round-trips and uses a 16 character IV, fresh each time', async () => {
    const plain = new TextEncoder().encode('hello 🎲');
    const a = await encryptGame(g, 'game-1', plain);
    const b = await encryptGame(g, 'game-1', plain);
    expect(a.iv).toMatch(/^[A-Za-z0-9_-]{16}$/);
    expect(a.iv).not.toBe(b.iv);
    expect(a.ct).not.toBe(b.ct);
    expect(new TextDecoder().decode(await decryptGame(g, 'game-1', a.iv, a.ct))).toBe('hello 🎲');
  });
  it('fails for a wrong key, a wrong group, a wrong game id or tampered data', async () => {
    const e = await encryptGame(g, 'game-1', new Uint8Array([1, 2, 3, 4]));
    await expect(decryptGame({ ...g, key: newGroupCredentials().key }, 'game-1', e.iv, e.ct)).rejects.toBeTruthy();
    await expect(decryptGame({ ...g, id: newGroupCredentials().id }, 'game-1', e.iv, e.ct)).rejects.toBeTruthy();
    await expect(decryptGame(g, 'game-2', e.iv, e.ct)).rejects.toBeTruthy();
    const flipped = e.ct.slice(0, -2) + (e.ct.endsWith('AA') ? 'BB' : 'AA');
    await expect(decryptGame(g, 'game-1', e.iv, flipped)).rejects.toBeTruthy();
  });
  it('packs text with compression and unpacks it', async () => {
    const text = JSON.stringify({ a: 'x'.repeat(5000) });
    const packed = await packText(text);
    expect(packed.length).toBeLessThan(500);
    expect(await unpackText(packed)).toBe(text);
    await expect(unpackText(new Uint8Array([9, 1, 2]))).rejects.toBeTruthy();
  });
});

describe('invite links', () => {
  const g = newGroupCredentials();
  it('round-trips with the group name', () => {
    const link = inviteLink({ ...g, name: 'Páteční hráči & friends' }, 'https://h/app/');
    expect(link.startsWith('https://h/app/#/join/')).toBe(true);
    expect(parseInvite(link)).toEqual({ ...g, name: 'Páteční hráči & friends' });
  });
  it('accepts the route part, the bare id.key and rejects junk', () => {
    expect(parseInvite(`#/join/${g.id}.${g.key}`)).toMatchObject({ id: g.id, key: g.key, name: '' });
    expect(parseInvite(`${g.id}.${g.key}`)).toMatchObject({ id: g.id });
    expect(parseInvite('hello')).toBeNull();
    expect(parseInvite(`${g.id}.short`)).toBeNull();
    expect(parseInvite(`#/join/${g.id}.${g.key}?n=%E0%A4%A`)).toMatchObject({ name: '' });
  });
});

describe('Firestore REST adapter (mocked network)', () => {
  const res = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
  const mk = (handler: (url: string, init: RequestInit) => Response | Promise<Response>) => {
    const calls: { url: string; body: Record<string, any> }[] = [];
    const f = (async (url: string, init: RequestInit) => {
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return handler(url, init);
    }) as unknown as typeof fetch;
    const sleeps: number[] = [];
    return { adapter: createFirestoreAdapter('proj-x', f, async (ms) => void sleeps.push(ms)), calls, sleeps };
  };
  const doc = (id: string, createdAt: string) => ({
    document: {
      name: `projects/proj-x/databases/(default)/documents/groups/G/games/${id}`,
      fields: { v: { integerValue: '1' }, iv: { stringValue: 'IV' }, ct: { stringValue: 'CT' }, createdAt: { timestampValue: createdAt } }
    }
  });

  it('pushes with a create-only precondition and server time', async () => {
    const { adapter, calls } = mk(() => res(200));
    expect(await adapter.push('GROUP', { id: 'game-1', iv: 'iv', ct: 'ct' })).toBe('created');
    expect(calls[0].url).toBe('https://firestore.googleapis.com/v1/projects/proj-x/databases/(default)/documents:commit');
    const w = calls[0].body.writes[0];
    expect(w.update.name).toBe('projects/proj-x/databases/(default)/documents/groups/GROUP/games/game-1');
    expect(w.currentDocument).toEqual({ exists: false });
    expect(w.updateTransforms).toEqual([{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }]);
    expect(Object.keys(w.update.fields).sort()).toEqual(['ct', 'iv', 'v']);
    expect(JSON.stringify(calls[0].body)).not.toContain('key=');
  });
  it('writes ops and the root document and reads the root back', async () => {
    const { adapter, calls } = mk((url) =>
      url.endsWith('/meta/root') ? res(200, { fields: { adminPub: { stringValue: 'PUB' } } }) : res(200)
    );
    expect(await adapter.pushOp!('G', { id: 'log-1', iv: 'i', ct: 'c', e: 2 })).toBe('created');
    expect(calls[0].body.writes[0].update.name).toMatch(/groups\/G\/ops\/log-1$/);
    expect(await adapter.createRoot!('G', 'PUB')).toBe('created');
    expect(calls[1].body.writes[0].update.name).toMatch(/groups\/G\/meta\/root$/);
    expect(await adapter.pushOp!('G', { id: 'log-1', iv: 'i', ct: 'c', e: 0 })).toBe('created');
  });
  it('getRoot returns the admin key, undefined when missing, and maps errors', async () => {
    const ok = createFirestoreAdapter('p', (async () =>
      res(200, { fields: { adminPub: { stringValue: 'PUB' } } })) as unknown as typeof fetch);
    expect(await ok.getRoot!('G')).toBe('PUB');
    const none = createFirestoreAdapter('p', (async () => res(404)) as unknown as typeof fetch);
    expect(await none.getRoot!('G')).toBeUndefined();
    const bad = createFirestoreAdapter('p', (async () => res(403)) as unknown as typeof fetch);
    await expect(bad.getRoot!('G')).rejects.toMatchObject({ kind: 'denied' });
    const down = createFirestoreAdapter('p', (() => Promise.reject(new TypeError('x'))) as unknown as typeof fetch);
    await expect(down.getRoot!('G')).rejects.toMatchObject({ kind: 'network' });
  });
  it('pulls ops and keeps the epoch of a game written with a key epoch', async () => {
    const withE = {
      document: {
        name: 'projects/p/databases/(default)/documents/groups/G/ops/log-1',
        fields: {
          iv: { stringValue: 'I' },
          ct: { stringValue: 'C' },
          e: { integerValue: '3' },
          createdAt: { timestampValue: '2026-12-05T10:00:01.000Z' }
        }
      }
    };
    const { adapter } = mk(() => res(200, [withE]));
    const ops = await adapter.pullOps!('G');
    expect(ops[0]).toMatchObject({ id: 'log-1', e: 3 });
    const g = await adapter.push('G', { id: 'x', iv: 'i', ct: 'c', e: 1 });
    expect(g).toBe('created');
  });
  it('treats 409 as already there and maps errors', async () => {
    expect(await mk(() => res(409)).adapter.push('G', { id: 'a', iv: 'i', ct: 'c' })).toBe('exists');
    await expect(mk(() => res(403)).adapter.push('G', { id: 'a', iv: 'i', ct: 'c' })).rejects.toMatchObject({ kind: 'denied' });
    await expect(mk(() => res(429)).adapter.push('G', { id: 'a', iv: 'i', ct: 'c' })).rejects.toMatchObject({ kind: 'quota' });
    await expect(mk(() => res(500)).adapter.push('G', { id: 'a', iv: 'i', ct: 'c' })).rejects.toMatchObject({ kind: 'unexpected' });
    const down = createFirestoreAdapter('p', (() => Promise.reject(new TypeError('offline'))) as unknown as typeof fetch);
    await expect(down.pull('G')).rejects.toBeInstanceOf(SyncError);
    await expect(down.pull('G')).rejects.toMatchObject({ kind: 'network' });
  });
  it('retries a busy answer with a growing pause, then succeeds', async () => {
    let n = 0;
    const { adapter, calls, sleeps } = mk(() => (++n < 3 ? res(429) : res(200)));
    expect(await adapter.push('G', { id: 'a', iv: 'i', ct: 'c' })).toBe('created');
    expect(calls).toHaveLength(3);
    expect(sleeps).toHaveLength(2);
    expect(sleeps[0]).toBeGreaterThanOrEqual(1000);
    expect(sleeps[1]).toBeGreaterThanOrEqual(2000);
  });
  it('gives up as quota after the retries, also for RESOURCE_EXHAUSTED and 503', async () => {
    const a = mk(() => res(429));
    await expect(a.adapter.pull('G')).rejects.toMatchObject({ kind: 'quota' });
    expect(a.calls).toHaveLength(4);
    const b = mk(() => res(503));
    await expect(b.adapter.pushOp!('G', { id: 'o', e: 1, iv: 'i', ct: 'c' })).rejects.toMatchObject({ kind: 'quota' });
    const c = mk(() => res(403, { error: { status: 'RESOURCE_EXHAUSTED' } }));
    await expect(c.adapter.push('G', { id: 'a', iv: 'i', ct: 'c' })).rejects.toMatchObject({ kind: 'quota' });
    const d = mk(() => res(403, { error: { status: 'PERMISSION_DENIED' } }));
    await expect(d.adapter.push('G', { id: 'a', iv: 'i', ct: 'c' })).rejects.toMatchObject({ kind: 'denied' });
    expect(d.calls).toHaveLength(1);
  });
  it('honours Retry-After, capped, and retries getRoot too', async () => {
    let n = 0;
    const sleeps: number[] = [];
    const f = (async () =>
      ++n < 2 ? new Response('{}', { status: 429, headers: { 'Retry-After': '120' } }) : res(404)) as unknown as typeof fetch;
    const adapter = createFirestoreAdapter('proj-x', f, async (ms) => void sleeps.push(ms));
    expect(await adapter.getRoot('G')).toBeUndefined();
    expect(sleeps[0]).toBeGreaterThanOrEqual(8000);
    expect(sleeps[0]).toBeLessThan(8300);
  });
  it('pulls ordered documents, skips rows without a document, and uses the cursor', async () => {
    const { adapter, calls } = mk(() =>
      res(200, [doc('b', '2026-12-05T10:00:02.000Z'), { readTime: 'x' }, doc('a', '2026-12-05T10:00:01.000Z')])
    );
    const docs = await adapter.pull('G', '2026-12-05T09:00:00.000Z');
    expect(docs.map((d) => d.id)).toEqual(['a', 'b']);
    const q = calls[0].body.structuredQuery;
    expect(calls[0].url).toContain('/groups/G:runQuery');
    expect(q.where.fieldFilter.op).toBe('GREATER_THAN_OR_EQUAL');
    expect(q.where.fieldFilter.value.timestampValue).toBe('2026-12-05T09:00:00.000Z');
    expect(q.orderBy[0].direction).toBe('ASCENDING');
    const none = mk(() => res(200, [{ readTime: 'x' }]));
    expect(await none.adapter.pull('G')).toEqual([]);
    expect(none.calls[0].body.structuredQuery.where).toBeUndefined();
  });
  it('pages through full pages without duplicates', async () => {
    let page = 0;
    const full = Array.from({ length: 200 }, (_, i) => doc('p1-' + i, `2026-12-05T10:00:00.${String(i).padStart(3, '0')}Z`));
    const second = [full[199], doc('p2-0', '2026-12-05T10:01:00.000Z')];
    const { adapter, calls } = mk(() => res(200, page++ === 0 ? full : second));
    const docs = await adapter.pull('G');
    expect(docs).toHaveLength(201);
    expect(new Set(docs.map((d) => d.id)).size).toBe(201);
    expect(calls).toHaveLength(2);
  });
});

describe('sync engine across two devices', () => {
  it('a game archived on device A reaches device B once, and never bounces back', async () => {
    const cloud = createMemoryAdapter();
    const group = mkGroup();
    device(); // A
    await saveArchived('g1', 100);
    await saveArchived('g2', 200);
    const a1 = await syncGroup(group, cloud);
    expect(a1.report).toMatchObject({ pushed: 2, pulled: 0, unreadable: 0 });
    expect(a1.group.syncedIds.sort()).toEqual(['g1', 'g2']);
    expect(a1.group.lastError).toBeUndefined();

    device(); // B
    const b1 = await syncGroup({ ...group }, cloud);
    expect(b1.report).toMatchObject({ pushed: 0, pulled: 2 });
    const games = await repo.listArchive();
    expect(games.map((g) => g.id).sort()).toEqual(['g1', 'g2']);
    expect(games[0].origin?.groupId).toBe(group.id);
    expect(games[0].location).toBeUndefined();
    expect(await repo.getTurns('g1')).toHaveLength(8);
    const b2 = await syncGroup(b1.group, cloud);
    expect(b2.report).toMatchObject({ pushed: 0, pulled: 0 });
    expect(cloud.docs.get(group.id)!.size).toBe(2);

    device(); // back on A: own games are not pulled again or duplicated
    await saveArchived('g1', 100);
    await saveArchived('g2', 200);
    const a2 = await syncGroup(a1.group, cloud);
    expect(a2.report).toMatchObject({ pushed: 0, pulled: 0 });
  });

  it('uploads only the compact bundle without coordinates, and the place name only when enabled', async () => {
    const cloud = createMemoryAdapter();
    const read = async (group: Group, id: string) => {
      const d = cloud.docs.get(group.id)!.get(id)!;
      return JSON.parse(await unpackText(await decryptGame(group, id, d.iv, d.ct)));
    };
    device();
    await saveArchived('g1', 100);
    const off = mkGroup();
    await syncGroup(off, cloud);
    const a = await read(off, 'g1');
    expect(a.games[0].placeLabel).toBeUndefined();
    expect(a.games[0].location).toBeUndefined();
    expect(a.turns.every((t: { steps: unknown[] }) => t.steps.length === 0)).toBe(true);
    const on = mkGroup({ includePlace: true, id: 'U'.repeat(22) });
    await repo.saveGame({ ...(await repo.getGame('g1'))!, groupId: on.id });
    await syncGroup(on, cloud);
    const b = await read(on, 'g1');
    expect(b.games[0].placeLabel).toBe('Pub Na Rohu');
    expect(JSON.stringify(b)).not.toContain('50.1');
  });

  it('with auto-share off nothing is uploaded, but games are still received', async () => {
    const cloud = createMemoryAdapter();
    const owner = mkGroup();
    device();
    await saveArchived('g1', 100);
    await syncGroup(owner, cloud);
    device();
    await saveArchived('mine', 300);
    const r = await syncGroup({ ...owner, autoShare: false }, cloud);
    expect(r.report).toMatchObject({ pushed: 0, pulled: 1 });
    expect(cloud.docs.get(owner.id)!.has('mine')).toBe(false);
  });

  it('counts documents it cannot read and adds nothing from them', async () => {
    const cloud = createMemoryAdapter();
    const mine = mkGroup();
    device();
    await saveArchived('g1', 100);
    await syncGroup(mine, cloud);
    device();
    const other = { ...mine, key: newGroupCredentials().key };
    const r = await syncGroup(other, cloud);
    expect(r.report).toMatchObject({ pulled: 0, unreadable: 1 });
    expect(await repo.listArchive()).toHaveLength(0);
  });

  it('rejects a document whose game id does not match its content', async () => {
    const cloud = createMemoryAdapter();
    const group = mkGroup();
    device();
    await saveArchived('real', 100);
    await syncGroup(group, cloud);
    const d = cloud.docs.get(group.id)!.get('real')!;
    // an attacker (or a bug) stores the same ciphertext under another id: AAD binding makes it unreadable
    cloud.docs.get(group.id)!.set('fake-id-12345', { ...d, id: 'fake-id-12345' });
    device();
    const r = await syncGroup(group, cloud);
    expect(r.report).toMatchObject({ pulled: 1, unreadable: 1 });
    expect((await repo.listArchive()).map((g) => g.id)).toEqual(['real']);
  });

  it('keeps progress and reports the error when the network fails', async () => {
    const cloud = createMemoryAdapter();
    device();
    await saveArchived('g1', 100);
    cloud.failWith = new SyncError('network');
    const group = mkGroup();
    const r = await syncGroup(group, cloud);
    expect(r.report.error).toBe('network');
    expect(r.group.lastError).toBe('network');
    expect(r.group.syncedIds).toEqual([]);
    delete cloud.failWith;
    const ok = await syncGroup(r.group, cloud);
    expect(ok.report).toMatchObject({ pushed: 1 });
    expect(ok.group.lastError).toBeUndefined();
    expect(ok.group.lastSyncAt).toBeTruthy();
  });

  it('pauses automatic sync after a quota answer, longer each time, and clears it on success', async () => {
    const cloud = createMemoryAdapter();
    device();
    cloud.failWith = new SyncError('quota');
    const a = await syncGroup(mkGroup(), cloud, 1000);
    expect(a.group).toMatchObject({ lastError: 'quota', quotaStrikes: 1, pausedUntil: 1000 + quotaPause(1) });
    const b = await syncGroup(a.group, cloud, 2000);
    expect(b.group.quotaStrikes).toBe(2);
    expect(b.group.pausedUntil).toBe(2000 + quotaPause(2));
    expect(quotaPause(2)).toBeGreaterThan(quotaPause(1));
    expect(quotaPause(99)).toBe(quotaPause(4));
    delete cloud.failWith;
    const ok = await syncGroup(b.group, cloud, 3000);
    expect(ok.group.lastError).toBeUndefined();
    expect(ok.group.pausedUntil).toBeUndefined();
    expect(ok.group.quotaStrikes).toBeUndefined();
  });

  it('moves the cursor back by the overlap and an overlapping pull is harmless', async () => {
    const cloud = createMemoryAdapter();
    const group = mkGroup();
    device();
    await saveArchived('g1', 100);
    const a = await syncGroup(group, cloud);
    device();
    const b = await syncGroup(group, cloud);
    const newest = Date.parse(cloud.docs.get(group.id)!.get('g1')!.createdAt);
    expect(Date.parse(b.group.cursor!)).toBe(newest - 10 * 60 * 1000);
    const again = await syncGroup(b.group, cloud);
    expect(again.report).toMatchObject({ pulled: 0, unreadable: 0 });
    expect(a.group.cursor).toBeTruthy();
  });
});

describe('database upgrade', () => {
  it('opens a version 1 database, keeps its games and adds the groups table', async () => {
    const name = 'migrate-' + n++;
    const old = new Dexie(name);
    old.version(1).stores({
      players: 'id, name, lastUsedAt',
      games: 'id, status, createdAt, name',
      turns: 'id, gameId, [gameId+index], playerId',
      presets: 'id, name',
      settings: 'id'
    });
    const { game } = archivedFixture('old-game');
    await old.table('games').put(game);
    old.close();
    swapDatabase(new FarkleDb(name));
    expect((await repo.listArchive()).map((g) => g.id)).toEqual(['old-game']);
    expect(await repo.listGroups()).toEqual([]);
    await repo.saveGroup(mkGroup({ id: 'x'.repeat(22) }));
    expect(await repo.listGroups()).toHaveLength(1);
    await repo.deleteGroup('x'.repeat(22));
    expect(await repo.listGroups()).toHaveLength(0);
  });
  it('a reset also removes the groups (and their keys)', async () => {
    await repo.saveGroup(mkGroup());
    await repo.resetAll();
    expect(await repo.listGroups()).toEqual([]);
  });
});

describe('one bad game does not block the group (B-03, B-06)', () => {
  it('pushes the others and still pulls when one push is refused as too large', async () => {
    const cloud = createMemoryAdapter();
    const origPush = cloud.push.bind(cloud);
    cloud.push = async (gid, doc) => {
      if (doc.id === 'big') throw new SyncError('toolarge');
      return origPush(gid, doc);
    };
    const group = mkGroup();
    // a friend's game already in the cloud
    const friend = mkGroup({ ...group });
    device();
    await saveArchived('theirs', 1_000);
    await syncGroup(friend, cloud);
    device();
    await saveArchived('big', 2_000);
    await saveArchived('small', 3_000);
    const r = await syncGroup(group, cloud);
    expect(r.report.pushed).toBe(1);
    expect(r.report.pulled).toBe(1);
    expect(r.report.error).toBe('toolarge');
    expect(r.group.tooLargeIds).toEqual(['big']);
    const again = await syncGroup(r.group, cloud);
    expect(again.report.error).toBeUndefined();
  });

  it('an unreadable document is fetched again and read when it becomes readable', async () => {
    const cloud = createMemoryAdapter();
    const group = mkGroup({ autoShare: false });
    cloud.docs.set(group.id, new Map([['x1', { id: 'x1', iv: 'AAAAAAAAAAAAAAAA', ct: 'AAAA', createdAt: '2026-12-05T10:00:01.000Z' }]]));
    const first = await syncGroup(group, cloud);
    expect(first.report.unreadable).toBe(1);
    expect(first.group.syncedIds).not.toContain('x1');
    expect(first.group.unreadable?.x1.tries).toBe(1);
    const second = await syncGroup(first.group, cloud);
    expect(second.report.unreadable).toBe(1);
    expect(second.group.unreadable?.x1.tries).toBe(2);
  });
});

describe('group game index', () => {
  it('records sent and seen games, and reads a not-yet-indexed group once from the start', async () => {
    const adapter = createMemoryAdapter();
    const a = await saveArchived('g-a', 1000);
    const b = await saveArchived('g-b', 2000);
    const old = mkGroup({ syncedIds: [b.id], cursor: new Date(Date.now() + 1e6).toISOString() });
    // another phone already put g-b in the group
    await syncGroup(mkGroup({ ...old, id: old.id, key: old.key, syncedIds: [], cursor: undefined, indexed: true }), adapter);
    const first = await syncGroup(old, adapter);
    expect(first.group.indexed).toBe(true);
    expect(first.group.gameIds).toContain(a.id);
    expect(first.group.gameIds).toContain(b.id);
    const second = await syncGroup(first.group, adapter);
    expect(second.group.gameIds?.sort()).toEqual(first.group.gameIds?.sort());
  });

  it('does not mark a group as indexed when the pull fails', async () => {
    const adapter = createMemoryAdapter();
    const failing = {
      ...adapter,
      pull: async () => {
        throw new SyncError('network');
      }
    };
    const r = await syncGroup(mkGroup({ autoShare: false }), failing);
    expect(r.group.indexed).toBeFalsy();
  });
});

describe('games never mix between groups', () => {
  it('uploads a game only to its own group; private games stay home; a bundle cannot choose a group', async () => {
    const adapter = createMemoryAdapter();
    await saveArchived('only-a', 1000, 'GA');
    await saveArchived('only-b', 2000, 'GB');
    const p = await saveArchived('private', 3000, null);
    const ga = mkGroup({ id: 'GA', name: 'A' });
    const gb = mkGroup({ id: 'GB', name: 'B' });
    await syncGroup({ ...ga, ...newGroupCredentials(), id: 'GA' }, adapter);
    const ra = await syncGroup({ ...gb, ...newGroupCredentials(), id: 'GB' }, adapter);
    expect(ra.report.pushed).toBe(1);
    expect((await adapter.pull('GA')).map((d) => d.id)).toEqual(['only-a']);
    expect((await adapter.pull('GB')).map((d) => d.id)).toEqual(['only-b']);
    expect(p.groupId).toBeUndefined();
  });
});
