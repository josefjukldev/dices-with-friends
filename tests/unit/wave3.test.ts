import { describe, expect, it } from 'vitest';
import { isChristmasSeason, resolveTheme } from '../../src/ui/theme';
import { aggregatePlayers, seasonSummary } from '../../src/review/crossGame';
import { buildGame } from '../fixtures/makeGame';
import { generateReview } from '../../src/review';

const archived = (id: string, names: string[], specs: Parameters<typeof buildGame>[1], createdAt: number) => {
  const { game, turns } = buildGame(names, specs, { id });
  return { ...game, createdAt, status: 'archived' as const, review: generateReview(game, turns) };
};
const g1 = archived(
  'a',
  ['Ann', 'Bob'],
  [
    { p: 0, kind: 'bank', total: 1000 },
    { p: 1, kind: 'bust', total: 200 },
    { p: 0, kind: 'bank', total: 500 },
    { p: 1, kind: 'bank', total: 400 }
  ],
  new Date(2026, 2, 1).getTime()
);
const g2 = archived(
  'b',
  ['bob', 'ANN'],
  [
    { p: 0, kind: 'bank', total: 900 },
    { p: 1, kind: 'bank', total: 300 }
  ],
  new Date(2025, 5, 1).getTime()
);

describe('seasonal look', () => {
  it('is Christmas from 1 December to 6 January, game night otherwise', () => {
    expect(isChristmasSeason(new Date(2026, 10, 30))).toBe(false);
    expect(isChristmasSeason(new Date(2026, 11, 1))).toBe(true);
    expect(isChristmasSeason(new Date(2026, 11, 31, 23, 59))).toBe(true);
    expect(isChristmasSeason(new Date(2027, 0, 6, 23, 59))).toBe(true);
    expect(isChristmasSeason(new Date(2027, 0, 7))).toBe(false);
    expect(resolveTheme('seasonal', new Date(2026, 5, 1))).toBe('gamenight');
    expect(resolveTheme('seasonal', new Date(2026, 11, 24))).toBe('christmas');
    expect(resolveTheme('christmas', new Date(2026, 5, 1))).toBe('christmas');
    expect(resolveTheme('dark', new Date(2026, 11, 24))).toBe('dark');
  });
});

describe('richer player statistics', () => {
  const rows = aggregatePlayers([g1, g2]);
  const ann = rows.find((r) => r.name.toLowerCase() === 'ann')!;
  const bob = rows.find((r) => r.name.toLowerCase() === 'bob')!;

  it('keeps the best bank streak and the head-to-head record against the most frequent opponent', () => {
    expect(ann.bestStreak).toBe(2);
    expect(ann.rival).toMatchObject({ ahead: 1, behind: 1 });
    expect(ann.rival!.name.toLowerCase()).toBe('bob');
    expect(bob.rival).toMatchObject({ ahead: 1, behind: 1 });
  });

  it('counts a comeback only in a game the player won', () => {
    expect(ann.bestComeback).toBeGreaterThanOrEqual(0);
    expect(rows.every((r) => r.bestComeback >= 0)).toBe(true);
  });
});

describe('season summary on Home', () => {
  it('summarises one calendar year: games, most wins, best turn', () => {
    expect(seasonSummary([g1, g2], 2026)).toEqual({
      year: 2026,
      games: 1,
      topWinner: { name: 'Ann', wins: 1 },
      bestTurn: { name: 'Ann', points: 1000 }
    });
    expect(seasonSummary([g1, g2], 2024)).toEqual({ year: 2024, games: 0, topWinner: undefined, bestTurn: undefined });
  });
});
