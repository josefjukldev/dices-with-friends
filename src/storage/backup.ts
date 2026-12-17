import { db } from './db';
import type { Game, Player, Preset } from './types';
import { selectImportable } from './importCheck';

const clipGame = (g: Game): Game => ({
  ...g,
  name: String(g.name ?? '').slice(0, 60),
  players: g.players.map((p) => ({ ...p, name: String(p.name ?? '').slice(0, 24) }))
});

/**
 * Version of the backup and game-bundle format. Raise it when the shape of a Game or Turn changes and add a step to
 * `migrateGame` (storage/migrate.ts). The Dexie database version in db.ts counts table changes only.
 */
export const SCHEMA_VERSION = 1;

interface Backup {
  app: 'farkle-scorekeeper';
  schemaVersion: number;
  exportedAt: number;
  games: unknown[];
  turns: unknown[];
  players: unknown[];
  presets: unknown[];
}

/** True for a file made by a newer version of the app: it is not broken, this app just cannot read it yet. */
export function isNewerBackup(json: unknown): boolean {
  const b = json as { app?: unknown; schemaVersion?: unknown } | null;
  return b?.app === 'farkle-scorekeeper' && typeof b.schemaVersion === 'number' && b.schemaVersion > SCHEMA_VERSION;
}

/** Structural check of a backup file (kept dependency-free to keep the app small). */
export function parseBackup(json: unknown): Backup | undefined {
  if (typeof json !== 'object' || json === null) return undefined;
  const b = json as Record<string, unknown>;
  const v = b.schemaVersion;
  const ok =
    b.app === 'farkle-scorekeeper' &&
    typeof v === 'number' &&
    Number.isInteger(v) &&
    v >= 1 &&
    v <= SCHEMA_VERSION &&
    typeof b.exportedAt === 'number' &&
    [b.games, b.turns, b.players, b.presets].every(Array.isArray);
  return ok ? (b as unknown as Backup) : undefined;
}

export interface ImportReport {
  ok: boolean;
  error?: string;
  newGames: number;
  existingGames: number;
  invalidGames: number;
  newPlayers: number;
  newPresets: number;
}

export async function exportAll(opts: { excludeLocation?: boolean } = {}): Promise<Blob> {
  const [games, turns, players, presets] = await Promise.all([
    db.games.where('status').equals('archived').toArray(),
    db.turns.toArray(),
    db.players.toArray(),
    db.presets.toArray()
  ]);
  const ids = new Set(games.map((g) => g.id));
  const outGames = opts.excludeLocation ? games.map((g) => ({ ...g, location: undefined, placeLabel: undefined })) : games;
  const data = {
    app: 'farkle-scorekeeper',
    schemaVersion: SCHEMA_VERSION,
    exportedAt: Date.now(),
    games: outGames,
    turns: turns.filter((t) => ids.has(t.gameId)),
    players,
    presets: presets.filter((p) => !p.builtIn)
  };
  return new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
}

const emptyReport = (error?: string): ImportReport => ({
  ok: !error,
  error,
  newGames: 0,
  existingGames: 0,
  invalidGames: 0,
  newPlayers: 0,
  newPresets: 0
});

/** Validates a backup and merges it by id. With commit=false nothing is written (preview). Never deletes data. */
export async function importAll(text: string, commit: boolean): Promise<ImportReport> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return emptyReport('not-json');
  }
  const b = parseBackup(json);
  if (!b) return emptyReport(isNewerBackup(json) ? 'newer-version' : 'bad-format');
  const report = emptyReport();
  const existingGames = new Set((await db.games.toCollection().primaryKeys()) as string[]);
  const existingPlayers = new Set((await db.players.toCollection().primaryKeys()) as string[]);
  const existingPresets = new Set((await db.presets.toCollection().primaryKeys()) as string[]);

  const existingTurns = new Set((await db.turns.toCollection().primaryKeys()) as string[]);
  const looksLikeGame = (g: unknown): g is Game => {
    const x = g as Game;
    return typeof x?.id === 'string' && Array.isArray(x.players) && !!x.rules && !!x.endCondition && x.status === 'archived' && !!x.result;
  };
  const pick = selectImportable(b.games, b.turns, looksLikeGame, existingGames, existingTurns, 5000, 500000);
  const goodGames = pick.games.map(clipGame);
  report.invalidGames = pick.invalid;
  report.existingGames = pick.existing;
  report.newGames = goodGames.length;
  const newTurns = pick.turns;
  const unique = <T extends { id: string }>(rows: T[], have: Set<string>): T[] => {
    const seen = new Set(have);
    return rows.filter((r) => typeof r?.id === 'string' && !seen.has(r.id) && !!seen.add(r.id));
  };
  const newPlayers = unique(b.players as Player[], existingPlayers);
  const newPresets = unique(b.presets as Preset[], existingPresets);
  report.newPlayers = newPlayers.length;
  report.newPresets = newPresets.length;

  if (commit) {
    await db.transaction('rw', [db.games, db.turns, db.players, db.presets], async () => {
      await db.games.bulkAdd(goodGames);
      await db.turns.bulkPut(newTurns);
      await db.players.bulkAdd(newPlayers);
      await db.presets.bulkAdd(newPresets);
    });
  }
  return report;
}
