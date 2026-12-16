import type { Game } from '../storage/types';

export interface PlayerTotals {
  name: string;
  games: number;
  wins: number;
  winRate: number;
  turns: number;
  busts: number;
  bustRate: number;
  /** Banked points per turn, busts counting as 0. */
  avgTurn: number;
  bestTurn: number;
  /** Most banks in a row without a bust, in any one game. */
  bestStreak: number;
  /** Biggest deficit overcome in a game this player won (0 when none). */
  bestComeback: number;
  /** Head-to-head against the most frequent opponent: games where this player finished ahead or behind. */
  rival?: { name: string; ahead: number; behind: number };
}

/** Cross-game statistics from archived games. Players are matched by name, ignoring case. */
export function aggregatePlayers(games: Game[], aliases: Record<string, string> = {}): PlayerTotals[] {
  type Row = {
    name: string;
    games: number;
    wins: number;
    turns: number;
    busts: number;
    points: number;
    best: number;
    streak: number;
    comeback: number;
    vs: Map<string, { name: string; ahead: number; behind: number }>;
  };
  const map = new Map<string, Row>();
  const shownName = (n: string) => aliases[n.trim().toLowerCase()] ?? n.trim();
  for (const g of games) {
    if (g.status !== 'archived' || !g.review) continue;
    for (const p of g.players) {
      const shown = shownName(p.name);
      const key = shown.toLowerCase();
      const st = g.review.stats[p.playerId];
      if (!st) continue;
      const row: Row = map.get(key) ?? {
        name: shown,
        games: 0,
        wins: 0,
        turns: 0,
        busts: 0,
        points: 0,
        best: 0,
        streak: 0,
        comeback: 0,
        vs: new Map()
      };
      const won = !!g.result?.winnerIds.includes(p.playerId);
      row.games += 1;
      row.wins += won ? 1 : 0;
      row.turns += st.turns;
      row.busts += st.busts;
      row.points += st.avgTurnAll * st.turns;
      row.best = Math.max(row.best, st.bestTurn);
      row.streak = Math.max(row.streak, st.longestBankStreak ?? 0);
      if (won) row.comeback = Math.max(row.comeback, st.comeback ?? 0);
      for (const o of g.players) {
        const os = g.review.stats[o.playerId];
        if (o.playerId === p.playerId || !os) continue;
        const oName = shownName(o.name);
        const v = row.vs.get(oName.toLowerCase()) ?? { name: oName, ahead: 0, behind: 0 };
        if (st.rank < os.rank) v.ahead += 1;
        else if (st.rank > os.rank) v.behind += 1;
        row.vs.set(oName.toLowerCase(), v);
      }
      map.set(key, row);
    }
  }
  return [...map.values()]
    .map((r) => ({
      name: r.name,
      games: r.games,
      wins: r.wins,
      winRate: r.games ? r.wins / r.games : 0,
      turns: r.turns,
      busts: r.busts,
      bustRate: r.turns ? r.busts / r.turns : 0,
      avgTurn: r.turns ? r.points / r.turns : 0,
      bestTurn: r.best,
      bestStreak: r.streak,
      bestComeback: r.comeback,
      rival: [...r.vs.values()].sort((a, b) => b.ahead + b.behind - (a.ahead + a.behind) || a.name.localeCompare(b.name))[0]
    }))
    .sort((a, b) => b.wins - a.wins || b.winRate - a.winRate || a.name.localeCompare(b.name));
}

const nameSet = (g: Game) =>
  g.players
    .map((p) => p.name.trim().toLowerCase())
    .sort()
    .join('|');

/**
 * Possible duplicates: the same players, started within a few hours of each other, with different ids
 * (two scorekeepers recorded the same evening). Maps the later game's id to the earlier game's id.
 */
export function findDuplicateHints(games: Game[], windowMs = 4 * 60 * 60 * 1000): Map<string, string> {
  const hints = new Map<string, string>();
  const sorted = [...games].sort((a, b) => a.createdAt - b.createdAt);
  for (let i = 0; i < sorted.length; i++) {
    for (let j = 0; j < i; j++) {
      if (
        sorted[i].id !== sorted[j].id &&
        sorted[i].createdAt - sorted[j].createdAt <= windowMs &&
        nameSet(sorted[i]) === nameSet(sorted[j])
      ) {
        hints.set(sorted[i].id, sorted[j].id);
        break;
      }
    }
  }
  return hints;
}

export interface SeasonSummary {
  year: number;
  games: number;
  /** Most wins this year (first by wins, then win rate, then name). */
  topWinner?: { name: string; wins: number };
  bestTurn?: { name: string; points: number };
}

/** A small summary of one calendar year of archived games, for the Home screen. */
export function seasonSummary(games: Game[], year: number, aliases: Record<string, string> = {}): SeasonSummary {
  const inYear = games.filter((g) => g.status === 'archived' && new Date(g.createdAt).getFullYear() === year);
  const rows = aggregatePlayers(inYear, aliases);
  const best = [...rows].sort((a, b) => b.bestTurn - a.bestTurn || a.name.localeCompare(b.name))[0];
  return {
    year,
    games: inYear.length,
    topWinner: rows[0] && rows[0].wins > 0 ? { name: rows[0].name, wins: rows[0].wins } : undefined,
    bestTurn: best && best.bestTurn > 0 ? { name: best.name, points: best.bestTurn } : undefined
  };
}
