import type { Id } from './types';

export interface RankRow {
  playerId: Id;
  rank: number;
  score: number;
  turns: number;
  busts: number;
  bestTurn: number;
}

export interface RankInput {
  playerId: Id;
  score: number;
  turns: number;
  busts: number;
  bestTurn: number;
}

/** Sort by score descending; equal scores share a rank (1, 1, 3). */
export function rankPlayers(rows: RankInput[]): RankRow[] {
  const sorted = [...rows].sort((a, b) => b.score - a.score);
  return sorted.map((r) => {
    const firstEqual = sorted.findIndex((x) => x.score === r.score);
    return { ...r, rank: firstEqual + 1 };
  });
}

export type LeadStatus = { kind: 'behind' | 'ahead' | 'tied'; points: number };

/** Where a player stands against the best of the others: points behind the leader, points ahead of the next player, or level. */
export function leadStatus(scores: Record<Id, number>, playerId: Id): LeadStatus {
  const own = scores[playerId] ?? 0;
  const others = Object.entries(scores)
    .filter(([id]) => id !== playerId)
    .map(([, s]) => s);
  const best = others.length ? Math.max(...others) : 0;
  return own < best
    ? { kind: 'behind', points: best - own }
    : own > best
      ? { kind: 'ahead', points: own - best }
      : { kind: 'tied', points: 0 };
}
