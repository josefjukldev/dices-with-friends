import { describe, expect, it } from 'vitest';
import { buildPeople, mergeAlias, possibleDuplicates, unmergeAlias } from '../../src/review/people';
import { archivedFixture } from '../fixtures/archived';

const game = (id: string, names: string[], at: number, origin?: { groupId: string }) => {
  const g = archivedFixture(id, names, 2, at).game;
  return origin ? { ...g, origin: { deviceId: 'd', importedAt: 1, ...origin } } : g;
};

describe('buildPeople', () => {
  const games = [game('1', ['Tom', 'Anna'], 1000), game('2', ['tomas', 'Anna'], 2000, { groupId: 'G' }), game('3', ['Bob', 'Anna'], 3000)];
  it('counts people, merging spellings by alias', () => {
    const rows = buildPeople(games, { tomas: 'Tom' }, []);
    expect(rows.map((r) => [r.name, r.games])).toEqual([
      ['Anna', 3],
      ['Tom', 2],
      ['Bob', 1]
    ]);
    expect(rows.find((r) => r.name === 'Tom')?.spellings).toEqual(['tomas']);
  });
  it('limits to one group by origin or gameIds', () => {
    const groups = [{ id: 'G', gameIds: ['3'] }];
    const rows = buildPeople(games, {}, groups, 'G');
    expect(rows.map((r) => r.name).sort()).toEqual(['Anna', 'Bob', 'tomas']);
    expect(rows.find((r) => r.name === 'Anna')?.games).toBe(2);
    expect(buildPeople(games, {}, groups, 'missing')).toEqual([]);
  });
  it('lists the groups a person is in', () => {
    const rows = buildPeople(games, {}, [{ id: 'G', gameIds: ['1'] }]);
    expect(rows.find((r) => r.name === 'Tom')?.groupIds).toEqual(['G']);
    expect(rows.find((r) => r.name === 'Bob')?.groupIds).toEqual([]);
  });
});

describe('aliases', () => {
  it('never chains and can be undone', () => {
    let a = mergeAlias({}, 'Tomas', 'Tom');
    a = mergeAlias(a, 'Tom', 'Thomas');
    expect(a).toEqual({ tomas: 'Thomas', tom: 'Thomas' });
    expect(mergeAlias(a, 'Thomas', 'thomas')).toEqual(a);
    expect(unmergeAlias(a, 'Tom')).toEqual({ tomas: 'Thomas' });
  });
  it('finds names that differ only by case, accents or spaces', () => {
    const rows = buildPeople([game('1', ['Jiří', 'Jiri', 'Eve'], 1)], {}, []);
    expect(possibleDuplicates(rows)).toHaveLength(1);
  });
});
