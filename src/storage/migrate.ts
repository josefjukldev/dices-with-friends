import type { Game } from './types';

/**
 * Brings a game from an older file format up to the current one. Format 1 is the current format, so nothing
 * changes yet; the first change to the shape of a Game or Turn adds a step here (and raises SCHEMA_VERSION).
 * Called for every game that is imported.
 */
export function migrateGame(game: Game, fromVersion: number): Game {
  void fromVersion;
  return game;
}
