import type { Game, Group } from '../storage/types';

/** One person as the archive sees them: a name (after merging spellings), counted from the games. */
export interface PersonRow {
  /** Lower-case display name; stable key. */
  key: string;
  name: string;
  games: number;
  lastPlayedAt: number;
  /** Other spellings merged into this name. */
  spellings: string[];
  groupIds: string[];
}

export type Aliases = Record<string, string>;
type GroupRef = Pick<Group, 'id' | 'gameIds'>;

/** True when the game belongs to the group: assigned to it, or (older games) received from or sent to it. */
export function inGroup(game: Game, group: GroupRef): boolean {
  if (game.groupId) return game.groupId === group.id; // a game belongs to its own group only
  return game.origin?.groupId === group.id || (group.gameIds ?? []).includes(game.id);
}

/** Players seen in the archived games (of one group when `onlyGroupId` is set), spellings merged by alias. */
export function buildPeople(games: Game[], aliases: Aliases, groups: GroupRef[], onlyGroupId?: string): PersonRow[] {
  const map = new Map<string, PersonRow & { raw: Set<string> }>();
  const scope = onlyGroupId ? groups.find((g) => g.id === onlyGroupId) : undefined;
  if (onlyGroupId && !scope) return [];
  for (const g of games) {
    if (g.status !== 'archived') continue;
    if (scope && !inGroup(g, scope)) continue;
    const gids = groups.filter((x) => inGroup(g, x)).map((x) => x.id);
    const seen = new Set<string>();
    for (const p of g.players) {
      const raw = p.name.trim();
      if (!raw) continue;
      const name = aliases[raw.toLowerCase()] ?? raw;
      const key = name.toLowerCase();
      if (seen.has(key)) continue; // a person counts once per game
      seen.add(key);
      let row = map.get(key);
      if (!row) {
        row = { key, name, games: 0, lastPlayedAt: 0, spellings: [], groupIds: [], raw: new Set() };
        map.set(key, row);
      }
      row.games++;
      row.lastPlayedAt = Math.max(row.lastPlayedAt, g.endedAt ?? g.lastActivityAt);
      if (raw.toLowerCase() !== key) row.raw.add(raw);
      for (const id of gids) if (!row.groupIds.includes(id)) row.groupIds.push(id);
    }
  }
  return [...map.values()]
    .map(({ raw, ...r }) => ({ ...r, spellings: [...raw].sort() }))
    .sort((a, b) => b.games - a.games || a.name.localeCompare(b.name));
}

/** "Count `from` as `to`": never chains, case-insensitive. */
export function mergeAlias(aliases: Aliases, from: string, to: string): Aliases {
  const f = from.trim().toLowerCase();
  if (!f || !to.trim() || f === to.trim().toLowerCase()) return aliases;
  const target = aliases[to.trim().toLowerCase()] ?? to.trim();
  const next: Aliases = {};
  for (const [k, v] of Object.entries(aliases)) next[k] = v.toLowerCase() === f ? target : v;
  next[f] = target;
  return next;
}

export function unmergeAlias(aliases: Aliases, key: string): Aliases {
  const next = { ...aliases };
  delete next[key.toLowerCase()];
  return next;
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** Pairs of names that differ only by case, accents, spaces or punctuation: likely the same person. */
export function possibleDuplicates(people: PersonRow[]): [PersonRow, PersonRow][] {
  const by = new Map<string, PersonRow[]>();
  for (const p of people) {
    const k = fold(p.name);
    if (k) by.set(k, [...(by.get(k) ?? []), p]);
  }
  const out: [PersonRow, PersonRow][] = [];
  for (const list of by.values()) for (let i = 1; i < list.length; i++) out.push([list[0], list[i]]);
  return out;
}
