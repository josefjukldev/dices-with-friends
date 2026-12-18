import { describe, expect, it } from 'vitest';
import { canChangeGroup, groupOf, isGroupGame, legacyAssignments } from '../../src/sync/share';
import { buildPeople } from '../../src/review/people';
import { archivedFixture } from '../fixtures/archived';
import type { Game } from '../../src/storage/types';

const game = (id: string, over: Partial<Game> = {}): Game => ({ ...archivedFixture(id, ['Ann', 'Bob'], 2, 1000).game, ...over });
const grp = (id: string, joinedAt: number, gameIds: string[] = []) => ({ id, joinedAt, gameIds });

describe('games belong to one group', () => {
  it('shares only archived games of that group', () => {
    expect(isGroupGame(game('a', { groupId: 'G1' }), 'G1')).toBe(true);
    expect(isGroupGame(game('a', { groupId: 'G1' }), 'G2')).toBe(false);
    expect(isGroupGame(game('a'), 'G1')).toBe(false);
    expect(isGroupGame(game('a', { groupId: 'G1', status: 'inProgress' }), 'G1')).toBe(false);
  });
  it('treats a game of an unknown group as private', () => {
    expect(groupOf(game('a', { groupId: 'X' }), [{ id: 'G1' }])).toBeUndefined();
    expect(groupOf(game('a', { groupId: 'G1' }), [{ id: 'G1' }])).toBe('G1');
  });
  it('assigns older games: received to their group, uploaded to the earliest group, others stay private', () => {
    const games = [
      game('recv', { origin: { deviceId: 'd', importedAt: 1, groupId: 'G2' } }),
      game('sent', {}),
      game('both', {}),
      game('mine', {}),
      game('done', { groupId: 'G2' })
    ];
    const groups = [grp('G1', 10, ['sent', 'both']), grp('G2', 5, ['both', 'done'])];
    expect(legacyAssignments(games, groups)).toEqual({ recv: 'G2', sent: 'G1', both: 'G2' });
  });
  it('allows a move only before the game was uploaded', () => {
    expect(canChangeGroup(game('a'), [grp('G1', 1, ['x'])])).toBe(true);
    expect(canChangeGroup(game('a'), [grp('G1', 1, ['a'])])).toBe(false);
    expect(canChangeGroup(game('a', { origin: { deviceId: 'd', importedAt: 1, groupId: 'G1' } }), [])).toBe(false);
  });
  it('lists the players of a group from its own games only', () => {
    const g1 = game('1', { groupId: 'G1' });
    const g2 = archivedFixture('2', ['Cy', 'Di'], 2, 2000).game;
    const rows = buildPeople([g1, { ...g2, groupId: 'G2' }], {}, [{ id: 'G1', gameIds: ['2'] }, { id: 'G2' }], 'G1');
    expect(rows.map((r) => r.name).sort()).toEqual(['Ann', 'Bob']);
  });
});
