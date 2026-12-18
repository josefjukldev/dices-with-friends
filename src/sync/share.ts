import type { Game, Group } from '../storage/types';

/** A game is shared with its own group only. */
export const isGroupGame = (g: Game, groupId: string): boolean => g.status === 'archived' && g.groupId === groupId;

/** The group id when this phone is in that group; a game of a group we are not in counts as private. */
export const groupOf = (g: Game, groups: Pick<Group, 'id'>[]): string | undefined =>
  g.groupId && groups.some((x) => x.id === g.groupId) ? g.groupId : undefined;

/**
 * Games from before every game had a group: received games go to the group they came from, uploaded games to the
 * group that holds them (the earliest joined when several do). Returns game id to group id; never touches a game
 * that already has a group.
 */
export function legacyAssignments(games: Game[], groups: Pick<Group, 'id' | 'gameIds' | 'joinedAt'>[]): Record<string, string> {
  const byJoin = [...groups].sort((a, b) => a.joinedAt - b.joinedAt);
  const out: Record<string, string> = {};
  for (const g of games) {
    if (g.groupId) continue;
    const from = g.origin?.groupId;
    if (from && groups.some((x) => x.id === from)) {
      out[g.id] = from;
      continue;
    }
    const holder = byJoin.find((x) => (x.gameIds ?? []).includes(g.id));
    if (holder) out[g.id] = holder.id;
  }
  return out;
}

/** True while the game can still be moved: it is in no group's store yet. */
export const canChangeGroup = (g: Game, groups: Pick<Group, 'gameIds'>[]): boolean =>
  !groups.some((x) => (x.gameIds ?? []).includes(g.id)) && !g.origin?.groupId;
