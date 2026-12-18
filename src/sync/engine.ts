import { buildBundle, importBundle } from '../storage/bundle';
import { getDeviceId, getTurns, listArchive } from '../storage/repo';
import type { Game, Group } from '../storage/types';
import { SyncError } from './adapter';
import type { SyncAdapter, SyncErrorKind } from './adapter';
import { CURSOR_OVERLAP_MS, MAX_CT_CHARS, MAX_PUSH_PER_RUN, MAX_UNREADABLE_TRIES } from './config';
import { isGroupGame } from './share';
import { decryptGame, encryptGame, packText, unpackText } from './crypto';

export interface SyncReport {
  pushed: number;
  pulled: number;
  unreadable: number;
  error?: SyncErrorKind;
}

/** Encrypts one game for a group and uploads it. Idempotent: an existing id counts as done. */
export async function pushGame(group: Group, game: Game, adapter: SyncAdapter, deviceId: string): Promise<void> {
  const turns = await getTurns(game.id);
  const bundle = buildBundle(game, turns, { includePlace: group.includePlace, compact: true, deviceId });
  const { iv, ct } = await encryptGame(group, game.id, await packText(JSON.stringify(bundle)));
  if (ct.length > MAX_CT_CHARS) throw new SyncError('toolarge');
  await adapter.push(group.id, { id: game.id, iv, ct });
}

/**
 * One sync round for one group: push our unsent games (when auto-share is on), then pull and merge new ones.
 * Never throws; the outcome is in the report and in `group.lastError`. The caller saves the returned group.
 */
export async function syncGroup(group: Group, adapter: SyncAdapter, now = Date.now()): Promise<{ group: Group; report: SyncReport }> {
  const report: SyncReport = { pushed: 0, pulled: 0, unreadable: 0 };
  const synced = new Set(group.syncedIds);
  const tooLarge = new Set(group.tooLargeIds ?? []);
  const unreadable: Record<string, { createdAt: string; tries: number }> = { ...(group.unreadable ?? {}) };
  const inGroup = new Set(group.gameIds ?? []);
  let indexed = group.indexed === true;
  // a group not indexed yet is read from the start once, to learn which games it already holds
  let cursor = group.cursor;
  const fail = (e: unknown) => {
    const kind = e instanceof SyncError ? e.kind : 'unexpected';
    // a real fault (network, quota, refusal) outranks a single oversize game
    if (!report.error || report.error === 'toolarge') report.error = kind;
  };
  try {
    const games = await listArchive();
    const have = new Set(games.map((g) => g.id));
    const deviceId = await getDeviceId();

    if (group.autoShare) {
      const todo = games
        .filter((g) => isGroupGame(g, group.id) && !synced.has(g.id) && !tooLarge.has(g.id))
        .sort((a, b) => a.createdAt - b.createdAt);
      for (const g of todo.slice(0, MAX_PUSH_PER_RUN)) {
        try {
          await pushGame(group, g, adapter, deviceId);
          synced.add(g.id);
          inGroup.add(g.id);
          report.pushed++;
        } catch (e) {
          // one game that cannot be sent must not stop the others, nor the pull below
          if (e instanceof SyncError && e.kind === 'toolarge') {
            tooLarge.add(g.id);
            fail(e);
          } else if (e instanceof SyncError && (e.kind === 'network' || e.kind === 'quota')) {
            fail(e);
            break;
          } else {
            fail(e);
          }
        }
      }
    }

    const docs = await adapter.pull(group.id, indexed ? cursor : undefined);
    let oldestUnreadable: string | undefined;
    for (const d of docs) {
      inGroup.add(d.id);
      if (have.has(d.id)) {
        synced.add(d.id);
        delete unreadable[d.id];
        continue;
      }
      try {
        const text = await unpackText(await decryptGame(group, d.id, d.iv, d.ct));
        const inner = JSON.parse(text) as { games?: { id?: string }[] };
        if (inner.games?.[0]?.id !== d.id) throw new Error('id-mismatch');
        const added = await importBundle(text, now, group.id);
        report.pulled += added.length;
        added.forEach((id) => have.add(id));
        synced.add(d.id);
        delete unreadable[d.id];
      } catch {
        report.unreadable++;
        const tries = (unreadable[d.id]?.tries ?? 0) + 1;
        if (tries >= MAX_UNREADABLE_TRIES) {
          synced.add(d.id);
          delete unreadable[d.id];
        } else {
          unreadable[d.id] = { createdAt: d.createdAt, tries };
          if (!oldestUnreadable || Date.parse(d.createdAt) < Date.parse(oldestUnreadable)) oldestUnreadable = d.createdAt;
        }
      }
    }
    indexed = true;
    if (docs.length > 0) {
      const newest = Math.max(...docs.map((d) => Date.parse(d.createdAt)));
      let next = newest - CURSOR_OVERLAP_MS;
      // stay at the oldest document that could not be read yet, so it is fetched again next time
      if (oldestUnreadable) next = Math.min(next, Date.parse(oldestUnreadable));
      cursor = new Date(next).toISOString();
    }
  } catch (e) {
    fail(e);
  }
  return {
    report,
    group: {
      ...group,
      syncedIds: [...synced],
      gameIds: [...inGroup],
      indexed,
      tooLargeIds: [...tooLarge],
      unreadable,
      cursor,
      received: group.received + report.pulled,
      lastSyncAt: report.error && report.error !== 'toolarge' ? group.lastSyncAt : now,
      lastError: report.error
    }
  };
}
