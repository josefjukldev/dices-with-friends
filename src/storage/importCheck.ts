import { validateRuleSet } from '../engine/validate';
import type { Game, Turn } from './types';

const RESULTS = ['banked', 'bust', 'discarded'];
const num = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const str = (x: unknown, max = 64): x is string => typeof x === 'string' && x.length > 0 && x.length <= max;

/** Shape of a turn row that comes from a file or another device. */
export function validTurn(t: unknown): t is Turn {
  const x = t as Turn;
  return (
    str(x?.id, 100) &&
    str(x.gameId) &&
    str(x.playerId) &&
    RESULTS.includes(x.result) &&
    [x.round, x.index, x.turnTotal, x.lostTotal, x.penalty, x.scoreBefore, x.scoreAfter].every(num) &&
    Array.isArray(x.steps) &&
    x.steps.length <= 200
  );
}

/** Deeper checks that the rules and the result of a game from outside are consistent with each other. */
export function consistentGame(g: Game): boolean {
  if (validateRuleSet(g.rules).length > 0) return false;
  const ids = new Set(g.players.map((p) => p.playerId));
  if (ids.size !== g.players.length) return false;
  return g.result?.ranking.every((r) => ids.has(r.playerId)) ?? false;
}

export interface Importable {
  games: Game[];
  turns: Turn[];
  existing: number;
  invalid: number;
}

/**
 * Chooses what may be added: games that are valid, new and unique in the file, and only the turns that belong to
 * them, have a good shape and do not reuse the id of a turn already stored (an import never overwrites).
 */
export function selectImportable(
  games: unknown[],
  turns: unknown[],
  isValidGame: (g: unknown) => g is Game,
  existingGameIds: Set<string>,
  existingTurnIds: Set<string>,
  maxGames: number,
  maxTurns = 20000
): Importable {
  const fresh = new Map<string, Game>();
  let existing = 0;
  let invalid = Math.max(0, games.length - maxGames);
  for (const g of games.slice(0, maxGames)) {
    if (!isValidGame(g) || !consistentGame(g)) invalid++;
    else if (existingGameIds.has(g.id)) existing++;
    else if (fresh.has(g.id)) invalid++;
    else fresh.set(g.id, g);
  }
  const seen = new Set<string>();
  const keep: Turn[] = [];
  for (const t of turns.slice(0, maxTurns)) {
    if (!validTurn(t) || !fresh.has(t.gameId) || existingTurnIds.has(t.id) || seen.has(t.id)) continue;
    seen.add(t.id);
    keep.push(t);
  }
  return { games: [...fresh.values()], turns: keep, existing, invalid };
}
