import { db } from './db';
import { DEFAULT_SETTINGS } from './types';
import type { Game, Group, Identity, Player, Preset, Settings, Turn } from './types';
import type { GameResult } from './types';
import type { GameReview } from '../review/types';

const ACTIVE = ['inProgress', 'finalRound', 'finishedPending'] as const;

export async function saveGame(game: Game): Promise<void> {
  await db.games.put(game);
}

export async function getGame(id: string): Promise<Game | undefined> {
  return db.games.get(id);
}

export async function getActiveGame(): Promise<Game | undefined> {
  return db.games
    .where('status')
    .anyOf([...ACTIVE])
    .first();
}

/** Persists a finished turn together with the updated game in one transaction. */
export async function appendTurn(game: Game, turn: Turn): Promise<void> {
  await db.transaction('rw', db.games, db.turns, async () => {
    await db.turns.put(turn);
    await db.games.put(game);
  });
}

export async function getTurns(gameId: string): Promise<Turn[]> {
  const rows = await db.turns.where('gameId').equals(gameId).toArray();
  return rows.sort((a, b) => a.index - b.index);
}

/** Replaces all turns of a game (used after editing or undoing a past turn). */
export async function replaceTurns(game: Game, turns: Turn[]): Promise<void> {
  await db.transaction('rw', db.games, db.turns, async () => {
    await db.turns.where('gameId').equals(game.id).delete();
    await db.turns.bulkPut(turns);
    await db.games.put(game);
  });
}

export async function finishGame(game: Game, result: GameResult): Promise<void> {
  await db.games.put({ ...game, status: 'finishedPending', endedAt: game.endedAt ?? Date.now(), result });
}

export async function archiveGame(game: Game, review: GameReview): Promise<void> {
  await db.games.put({ ...game, status: 'archived', review, activeTurn: undefined });
}

/** Deletes the game and all its turns atomically. */
export async function forgetGame(gameId: string): Promise<void> {
  await db.transaction('rw', db.games, db.turns, async () => {
    await db.turns.where('gameId').equals(gameId).delete();
    await db.games.delete(gameId);
  });
}

export async function listArchive(filter?: { query?: string; playerName?: string }): Promise<Game[]> {
  const all = await db.games.where('status').equals('archived').toArray();
  const q = filter?.query?.trim().toLowerCase();
  return all
    .filter((g) => !filter?.playerName || g.players.some((p) => p.name === filter.playerName))
    .filter((g) => !q || g.name.toLowerCase().includes(q) || g.players.some((p) => p.name.toLowerCase().includes(q)))
    .sort((a, b) => b.createdAt - a.createdAt);
}

export async function renameGame(id: string, name: string): Promise<void> {
  await db.games.update(id, { name });
}

export async function deleteArchived(id: string): Promise<void> {
  await forgetGame(id);
}

export async function upsertPlayer(p: Player): Promise<void> {
  await db.players.put(p);
}

export async function listRecentPlayers(limit = 8): Promise<Player[]> {
  return await db.players.orderBy('lastUsedAt').reverse().limit(limit).toArray();
}

/** Czech for Czech and Slovak browsers, English for everything else. */
export function detectLanguage(lang = typeof navigator === 'undefined' ? '' : navigator.language): 'cs' | 'en' {
  return /^(cs|sk)\b/i.test(lang) ? 'cs' : 'en';
}

export async function getSettings(): Promise<Settings> {
  const s = await db.settings.get('singleton');
  // first run: follow the phone's language (Czech or Slovak phones get Czech, others English)
  const merged = { ...DEFAULT_SETTINGS, language: s ? DEFAULT_SETTINGS.language : detectLanguage(), ...s };
  // Older installs stored 'system'. Christmas was the default until the seasonal look arrived:
  // move it to 'seasonal' once, so it still shows Christmas in season and game night the rest of the year.
  const known = ['seasonal', 'gamenight', 'christmas', 'light', 'dark'];
  if (!known.includes(merged.theme)) merged.theme = 'seasonal';
  if (!merged.seasonalMigrated) {
    if (merged.theme === 'christmas') merged.theme = 'seasonal';
    merged.seasonalMigrated = true;
  }
  return merged;
}

export async function saveSettings(s: Settings): Promise<void> {
  await db.settings.put(s);
}

export async function listPresets(): Promise<Preset[]> {
  return db.presets.toArray();
}

export async function savePreset(p: Preset): Promise<void> {
  await db.presets.put(p);
}

export async function resetAll(): Promise<void> {
  await db.transaction('rw', [db.games, db.turns, db.players, db.presets, db.settings, db.groups, db.identity], async () => {
    await Promise.all([
      db.games.clear(),
      db.turns.clear(),
      db.players.clear(),
      db.presets.clear(),
      db.settings.clear(),
      db.groups.clear(),
      db.identity.clear()
    ]);
  });
}

/** Random id of this install, created on first use. */
export async function getDeviceId(): Promise<string> {
  const s = await getSettings();
  if (s.deviceId) return s.deviceId;
  const deviceId = crypto.randomUUID();
  await saveSettings({ ...s, deviceId });
  return deviceId;
}

export async function getIdentity(): Promise<Identity | undefined> {
  return db.identity.get('me');
}

export async function saveIdentity(i: Identity): Promise<void> {
  await db.identity.put(i);
}

export async function listGroups(): Promise<Group[]> {
  return (await db.groups.toArray()).sort((a, b) => a.createdAt - b.createdAt);
}

export async function getGroup(id: string): Promise<Group | undefined> {
  return db.groups.get(id);
}

export async function saveGroup(g: Group): Promise<void> {
  await db.groups.put(g);
}

/** Leaves a group on this device: the key is deleted here; documents already in the cloud stay. */
export async function deleteGroup(id: string): Promise<void> {
  await db.groups.delete(id);
}
