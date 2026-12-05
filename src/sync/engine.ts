import { buildBundle, importBundle } from '../storage/bundle';
import { getDeviceId, getTurns, listArchive } from '../storage/repo';
import type { Game, Group } from '../storage/types';
import { SyncError } from './adapter';
import type { SyncAdapter, SyncErrorKind } from './adapter';
import { CURSOR_OVERLAP_MS, MAX_PUSH_PER_RUN } from './config';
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
  await adapter.push(group.id, { id: game.id, iv, ct });
}

/**
 * One sync round for one group: push our unsent games (when auto-share is on), then pull and merge new ones.
 * Never throws; the outcome is in the report and in `group.lastError`. The caller saves the returned group.
 */
export async function syncGroup(group: Group, adapter: SyncAdapter, now = Date.now()): Promise<{ group: Group; report: SyncReport }> {
  const report: SyncReport = { pushed: 0, pulled: 0, unreadable: 0 };
  const synced = new Set(group.syncedIds);
  let cursor = group.cursor;
  try {
    const games = await listArchive();
    const have = new Set(games.map((g) => g.id));
    const deviceId = await getDeviceId();

    if (group.autoShare) {
      const todo = games.filter((g) => !synced.has(g.id) && g.origin?.groupId !== group.id).sort((a, b) => a.createdAt - b.createdAt);
      for (const g of todo.slice(0, MAX_PUSH_PER_RUN)) {
        await pushGame(group, g, adapter, deviceId);
        synced.add(g.id);
        report.pushed++;
      }
    }

    const docs = await adapter.pull(group.id, cursor);
    for (const d of docs) {
      synced.add(d.id);
      if (have.has(d.id)) continue;
      try {
        const text = await unpackText(await decryptGame(group, d.id, d.iv, d.ct));
        const inner = JSON.parse(text) as { games?: { id?: string }[] };
        if (inner.games?.[0]?.id !== d.id) throw new Error('id-mismatch');
        const added = await importBundle(text, now, group.id);
        report.pulled += added.length;
        added.forEach((id) => have.add(id));
      } catch {
        report.unreadable++;
      }
    }
    if (docs.length > 0) {
      const newest = Math.max(...docs.map((d) => Date.parse(d.createdAt)));
      cursor = new Date(newest - CURSOR_OVERLAP_MS).toISOString();
    }
  } catch (e) {
    report.error = e instanceof SyncError ? e.kind : 'unexpected';
  }
  return {
    report,
    group: {
      ...group,
      syncedIds: [...synced],
      cursor,
      received: group.received + report.pulled,
      lastSyncAt: report.error ? group.lastSyncAt : now,
      lastError: report.error
    }
  };
}
