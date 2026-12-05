// @vitest-environment node
import 'fake-indexeddb/auto';
import { ProxyAgent, setGlobalDispatcher } from 'undici';
import { describe, expect, it } from 'vitest';
import { FarkleDb, swapDatabase } from '../../src/storage/db';
import * as repo from '../../src/storage/repo';
import { createFirestoreAdapter } from '../../src/sync/firestoreRest';
import { syncGroup } from '../../src/sync/engine';
import { SyncError } from '../../src/sync/adapter';
import { encryptGame, newGroupCredentials, packText } from '../../src/sync/crypto';
import { archivedFixture } from '../fixtures/archived';
import type { Group } from '../../src/storage/types';

// Node's fetch ignores the proxy variables; route it through the sandbox proxy when there is one.
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
if (proxy) setGlobalDispatcher(new ProxyAgent(proxy));

const rand = () => newGroupCredentials().id;
const adapter = createFirestoreAdapter();

async function saveArchived(id: string, at: number) {
  const { game, turns } = archivedFixture(id, ['Ann', 'Bob'], 4, at);
  await repo.saveGame(game);
  for (const t of turns) await repo.appendTurn(game, { ...t, id: id + t.id });
}

describe('live Firestore (project dices-with-friends)', () => {
  // an id that is easy to find and clean up in the console: groups/LIVEtest...
  const group: Group = {
    id: ('LIVEtest' + rand()).slice(0, 22),
    key: newGroupCredentials().key,
    name: 'live test',
    createdAt: 1,
    joinedAt: 1,
    autoShare: true,
    includePlace: false,
    syncedIds: [],
    received: 0
  };
  const gameA = 'live-' + Date.now().toString(36) + '-a';

  it('phone A uploads a game, phone B receives it, a second sync changes nothing', async () => {
    swapDatabase(new FarkleDb('live-A-' + Date.now()));
    await saveArchived(gameA, 100);
    const a = await syncGroup(group, adapter);
    expect(a.report).toMatchObject({ pushed: 1, unreadable: 0 });
    expect(a.report.error).toBeUndefined();

    swapDatabase(new FarkleDb('live-B-' + Date.now()));
    const b = await syncGroup(group, adapter);
    expect(b.report).toMatchObject({ pulled: 1, pushed: 0, unreadable: 0 });
    const games = await repo.listArchive();
    expect(games.map((g) => g.id)).toEqual([gameA]);
    expect(games[0].origin?.groupId).toBe(group.id);
    expect(games[0].location).toBeUndefined();
    expect(games[0].placeLabel).toBeUndefined();
    expect(await repo.getTurns(gameA)).toHaveLength(8);

    const again = await syncGroup(b.group, adapter);
    expect(again.report).toMatchObject({ pulled: 0, pushed: 0 });
  });

  it('a second push of the same id is a harmless no-op and an overwrite is refused', async () => {
    const e = await encryptGame(group, gameA, await packText('{}'));
    expect(await adapter.push(group.id, { id: gameA, ...e })).toBe('exists');
  });

  it('documents of another key are unreadable, not an error', async () => {
    swapDatabase(new FarkleDb('live-C-' + Date.now()));
    const stranger = { ...group, key: newGroupCredentials().key };
    const r = await syncGroup(stranger, adapter);
    expect(r.report).toMatchObject({ pulled: 0, unreadable: 1 });
    expect(await repo.listArchive()).toHaveLength(0);
  });

  it('rejects invalid documents with a clear error kind', async () => {
    await expect(adapter.push('SHORT', { id: 'game-12345', iv: 'AAAAAAAAAAAAAAAA', ct: 'QUJD' })).rejects.toBeInstanceOf(SyncError);
    await expect(adapter.push('SHORT', { id: 'game-12345', iv: 'AAAAAAAAAAAAAAAA', ct: 'QUJD' })).rejects.toMatchObject({ kind: 'denied' });
    await expect(adapter.push(group.id, { id: 'x', iv: 'AAAAAAAAAAAAAAAA', ct: 'QUJD' })).rejects.toMatchObject({ kind: 'denied' });
  });

  it('a listing of an unknown group is simply empty', async () => {
    expect(await adapter.pull(rand())).toEqual([]);
  });
});
