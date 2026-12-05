import { buildGame } from './makeGame';
import { generateReview } from '../../src/review';
import type { Game, Turn } from '../../src/storage/types';

/** An archived game with turns, ready to be saved into a database. */
export function archivedFixture(id: string, names = ['Ann', 'Bob'], rounds = 4, createdAt = 1000): { game: Game; turns: Turn[] } {
  const specs = Array.from({ length: rounds }, (_, r) =>
    names.map((_n, p) => ({
      p,
      kind: (r + p) % 5 === 0 ? ('bust' as const) : ('bank' as const),
      total: 300 + 50 * ((r * 3 + p * 7) % 12),
      steps: 2
    }))
  ).flat();
  const { game, turns } = buildGame(names, specs, { id });
  return {
    game: {
      ...game,
      createdAt,
      status: 'archived',
      review: generateReview(game, turns),
      placeLabel: 'Pub Na Rohu',
      location: { lat: 50.1, lon: 14.4 },
      activeTurn: undefined
    },
    turns
  };
}
