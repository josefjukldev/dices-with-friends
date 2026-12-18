import { create } from 'zustand';
import { deleteGroup, getDeviceId, listArchive, listGroups, saveGame, saveGroup } from '../storage/repo';
import type { Game, Group } from '../storage/types';
import type { SyncAdapter } from '../sync/adapter';
import { MAX_GROUPS, MIN_SYNC_GAP_MS } from '../sync/config';
import { newGroupCredentials } from '../sync/crypto';
import { pushGame, syncGroup } from '../sync/engine';
import type { SyncReport } from '../sync/engine';
import { createFirestoreAdapter } from '../sync/firestoreRest';
import type { Invite } from '../sync/invite';
import { groupOf, legacyAssignments } from '../sync/share';

export interface GroupOptions {
  autoShare: boolean;
  includePlace: boolean;
  /** Also upload the games that are already in this archive. */
  shareExisting: boolean;
}

interface SyncState {
  groups: Group[];
  loaded: boolean;
  busy: Record<string, boolean>;
  /** Games with no group yet (private). */
  assignGames: (groupId: string, ids?: string[]) => Promise<number>;
  /** Shown once as a banner after games arrived from a group. */
  notice?: { name: string; n: number };
  load: () => Promise<void>;
  createGroup: (name: string, opts: GroupOptions) => Promise<Group | 'limit'>;
  joinGroup: (invite: Invite, opts: GroupOptions) => Promise<Group | 'limit' | 'already'>;
  leaveGroup: (id: string) => Promise<void>;
  updateGroup: (id: string, patch: Partial<Pick<Group, 'autoShare' | 'includePlace' | 'name'>>) => Promise<void>;
  syncNow: (id: string, force?: boolean) => Promise<SyncReport | undefined>;
  syncAll: (force?: boolean) => Promise<void>;
  shareGame: (groupId: string, game: Game) => Promise<'ok' | 'failed'>;
  dismissNotice: () => void;
}

let adapter: SyncAdapter | undefined;
const getAdapter = (): SyncAdapter => (adapter ??= createFirestoreAdapter());
/** Tests can replace the backend. */
export const setSyncAdapter = (a: SyncAdapter | undefined) => {
  adapter = a;
};

const replace = (groups: Group[], g: Group): Group[] => groups.map((x) => (x.id === g.id ? g : x));

export const useSync = create<SyncState>((set, get) => {
  const initialGroup = async (base: { id: string; key: string; name: string }, opts: GroupOptions): Promise<Group> => {
    const now = Date.now();
    return {
      id: base.id,
      key: base.key,
      name: base.name.trim().slice(0, 40) || 'Group',
      createdAt: now,
      joinedAt: now,
      autoShare: opts.autoShare,
      includePlace: opts.includePlace,
      syncedIds: [],
      received: 0
    };
  };

  return {
    groups: [],
    loaded: false,

    busy: {},

    load: async () => {
      const groups = await listGroups();
      // games from before every game had a group: attach them to the group that holds them (idempotent, uploads nothing)
      const games = await listArchive();
      const plan = legacyAssignments(games, groups);
      for (const g of games) if (plan[g.id]) await saveGame({ ...g, groupId: plan[g.id] });
      set({ groups, loaded: true });
    },

    assignGames: async (groupId, ids) => {
      const known = get().groups;
      const games = (await listArchive()).filter((g) => !groupOf(g, known) && (!ids || ids.includes(g.id)));
      for (const g of games) await saveGame({ ...g, groupId });
      return games.length;
    },

    createGroup: async (name, opts) => {
      if (get().groups.length >= MAX_GROUPS) return 'limit';
      const g = await initialGroup({ ...newGroupCredentials(), name }, opts);
      await saveGroup(g);
      if (opts.shareExisting) await get().assignGames(g.id);
      set({ groups: [...get().groups, g] });
      void get().syncNow(g.id, true);
      return g;
    },

    joinGroup: async (invite, opts) => {
      if (get().groups.some((g) => g.id === invite.id)) return 'already';
      if (get().groups.length >= MAX_GROUPS) return 'limit';
      const g = await initialGroup(invite, opts);
      await saveGroup(g);
      if (opts.shareExisting) await get().assignGames(g.id);
      set({ groups: [...get().groups, g] });
      void get().syncNow(g.id, true);
      return g;
    },

    leaveGroup: async (id) => {
      await deleteGroup(id);
      set({ groups: get().groups.filter((g) => g.id !== id) });
    },

    updateGroup: async (id, patch) => {
      const g = get().groups.find((x) => x.id === id);
      if (!g) return;
      const next = { ...g, ...patch };
      await saveGroup(next);
      set({ groups: replace(get().groups, next) });
    },

    syncNow: async (id, force = false) => {
      const g = get().groups.find((x) => x.id === id);
      if (!g || get().busy[id]) return undefined;
      if (!force && !g.lastError && g.lastSyncAt && Date.now() - g.lastSyncAt < MIN_SYNC_GAP_MS) return undefined;
      set({ busy: { ...get().busy, [id]: true } });
      try {
        const { group, report } = await syncGroup(g, getAdapter());
        await saveGroup(group);
        const groups = get().groups.some((x) => x.id === id) ? replace(get().groups, group) : get().groups;
        set({ groups, notice: report.pulled > 0 ? { name: g.name, n: report.pulled } : get().notice });
        return report;
      } finally {
        set({ busy: { ...get().busy, [id]: false } });
      }
    },

    syncAll: async (force = false) => {
      if (!get().loaded) await get().load();
      for (const g of get().groups) await get().syncNow(g.id, force);
    },

    shareGame: async (groupId, game) => {
      const g = get().groups.find((x) => x.id === groupId);
      if (!g) return 'failed';
      // a game belongs to one group only: a game of another group is never sent here
      if (game.groupId && game.groupId !== groupId && get().groups.some((x) => x.id === game.groupId)) return 'failed';
      try {
        if (!game.groupId) await saveGame({ ...game, groupId });
        await pushGame(g, game, getAdapter(), await getDeviceId());
        const next = { ...g, syncedIds: [...new Set([...g.syncedIds, game.id])], gameIds: [...new Set([...(g.gameIds ?? []), game.id])] };
        await saveGroup(next);
        set({ groups: replace(get().groups, next) });
        return 'ok';
      } catch {
        return 'failed';
      }
    },

    dismissNotice: () => set({ notice: undefined })
  };
});
