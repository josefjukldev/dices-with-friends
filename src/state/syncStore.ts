import { create } from 'zustand';
import { deleteGroup, getDeviceId, getIdentity, listArchive, listGroups, saveGame, saveGroup, saveIdentity } from '../storage/repo';
import type { Game, Group } from '../storage/types';
import { SyncError } from '../sync/adapter';
import type { SyncAdapter } from '../sync/adapter';
import { exportAdminKey, openAdminKey } from '../sync/adminKey';
import type { AdminKeyError } from '../sync/adminKey';
import { MAX_GROUPS, MIN_SYNC_GAP_MS } from '../sync/config';
import { newGroupCredentials } from '../sync/crypto';
import { codecFor, pushGame, quotaPause, syncGroup } from '../sync/engine';
import type { SyncReport } from '../sync/engine';
import { createFirestoreAdapter } from '../sync/firestoreRest';
import type { Invite } from '../sync/invite';
import { groupOf, legacyAssignments } from '../sync/share';
import {
  activateMember,
  adminGroups,
  announceLeave,
  approveClaim,
  claimInvite,
  closeInvite,
  createManagedGroup,
  cutOff,
  invitePerson,
  isManaged,
  managedInviteLink,
  restoreAdminKey,
  transferAdmin
} from '../sync/managed';
import type { ManagedInvite } from '../sync/managed';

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
  /** Managed groups (members and an admin). */
  createManaged: (name: string, myName: string, opts: GroupOptions) => Promise<Group | 'limit'>;
  joinManaged: (invite: ManagedInvite, myName: string) => Promise<Group | 'limit' | 'already' | 'unknown' | 'mismatch' | 'used' | 'failed'>;
  upgradeGroup: (id: string, myName: string) => Promise<Group | 'limit' | 'failed'>;
  invitePerson: (id: string, label: string) => Promise<string | undefined>;
  approve: (id: string, inviteId: string) => Promise<boolean>;
  closeInvite: (id: string, inviteId: string, kind: 'decline' | 'revoke') => Promise<boolean>;
  cutOff: (id: string, memberId: string, kind: 'deactivate' | 'remove') => Promise<boolean>;
  activate: (id: string, memberId: string) => Promise<boolean>;
  makeAdmin: (id: string, memberId: string) => Promise<boolean>;
  /** The admin key and the groups it manages, locked with a passphrase: the text of the file. */
  exportAdminKey: (passphrase: string) => Promise<string | 'weak' | 'none'>;
  /** Puts an admin key file on this phone. Returns how many groups came back. */
  restoreAdminKey: (text: string, passphrase: string) => Promise<number | AdminKeyError | 'conflict' | 'nothing' | 'failed'>;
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

  let link: string | undefined;
  /** Runs one change to a managed group (an admin action) and saves the result. Never runs next to a sync. */
  const mutate = async (id: string, fn: (g: Group) => Promise<Group>): Promise<Group | undefined> => {
    const g = get().groups.find((x) => x.id === id);
    if (!g || get().busy[id]) return undefined;
    set({ busy: { ...get().busy, [id]: true } });
    try {
      const next = await fn(g);
      await saveGroup(next);
      set({ groups: replace(get().groups, next) });
      return next;
    } catch (e) {
      // a busy server is not a failure of the person's action: show the calm status line and let them try again later
      if (e instanceof SyncError && e.kind === 'quota') {
        const strikes = (g.quotaStrikes ?? 0) + 1;
        const paused = { ...g, lastError: 'quota', quotaStrikes: strikes, pausedUntil: Date.now() + quotaPause(strikes) };
        await saveGroup(paused).catch(() => undefined);
        set({ groups: replace(get().groups, paused) });
      }
      return undefined;
    } finally {
      set({ busy: { ...get().busy, [id]: false } });
    }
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

    createManaged: async (name, myName, opts) => {
      if (get().groups.length >= MAX_GROUPS) return 'limit';
      const g = await createManagedGroup(name, myName, opts, getAdapter());
      await saveGroup(g);
      if (opts.shareExisting) await get().assignGames(g.id);
      set({ groups: [...get().groups, g] });
      return g;
    },

    joinManaged: async (invite, myName) => {
      if (get().groups.some((g) => g.id === invite.id)) return 'already';
      if (get().groups.length >= MAX_GROUPS) return 'limit';
      try {
        const r = await claimInvite(invite, myName, getAdapter());
        if ('error' in r) return r.error;
        await saveGroup(r.group);
        set({ groups: [...get().groups, r.group] });
        void get().syncNow(r.group.id, true);
        return r.group;
      } catch {
        return 'failed';
      }
    },

    // An open group has no identities, so it cannot be changed in place: the admin starts a managed group with the
    // same name and the games of the old one move over. Everyone is invited again.
    upgradeGroup: async (id, myName) => {
      const old = get().groups.find((g) => g.id === id);
      if (!old) return 'failed';
      if (get().groups.length >= MAX_GROUPS) return 'limit';
      try {
        const g = await createManagedGroup(old.name, myName, { autoShare: old.autoShare, includePlace: old.includePlace }, getAdapter());
        await saveGroup(g);
        for (const game of await listArchive()) if (game.groupId === id) await saveGame({ ...game, groupId: g.id });
        set({ groups: [...get().groups, g] });
        return g;
      } catch {
        return 'failed';
      }
    },

    invitePerson: async (id, label) => {
      const r = await mutate(id, async (g) => {
        const out = await invitePerson(g, label, getAdapter());
        link = managedInviteLink(out.invite);
        return out.group;
      });
      return r ? link : undefined;
    },
    approve: (id, inviteId) => mutate(id, (g) => approveClaim(g, inviteId, getAdapter())).then(Boolean),
    closeInvite: (id, inviteId, kind) => mutate(id, (g) => closeInvite(g, inviteId, kind, getAdapter())).then(Boolean),
    cutOff: (id, memberId, kind) => mutate(id, (g) => cutOff(g, memberId, kind, getAdapter())).then(Boolean),
    activate: (id, memberId) => mutate(id, (g) => activateMember(g, memberId, getAdapter())).then(Boolean),
    makeAdmin: (id, memberId) => mutate(id, (g) => transferAdmin(g, memberId, getAdapter())).then(Boolean),

    exportAdminKey: async (passphrase) => {
      const me = await getIdentity();
      const mine = adminGroups(get().groups);
      if (!me || mine.length === 0) return 'none';
      const r = await exportAdminKey(passphrase, me, mine);
      return typeof r === 'string' ? r : 'weak';
    },

    restoreAdminKey: async (text, passphrase) => {
      const opened = await openAdminKey(text, passphrase);
      if ('error' in opened) return opened.error;
      try {
        const r = await restoreAdminKey(opened, { identity: await getIdentity(), groups: get().groups }, getAdapter());
        if (!r.ok) return r.error;
        await saveIdentity(r.identity);
        for (const g of r.groups) await saveGroup(g);
        set({ groups: [...get().groups, ...r.groups] });
        // reads the roster and the keys handed to this admin since the file was made
        for (const g of r.groups) await get().syncNow(g.id, true);
        return r.groups.length;
      } catch {
        return 'failed';
      }
    },

    leaveGroup: async (id) => {
      const g = get().groups.find((x) => x.id === id);
      if (g && isManaged(g)) await announceLeave(g, getAdapter()).catch(() => undefined);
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
      // automatic runs wait out the pause after a quota answer; "Sync now" and other taps still try
      if (!force && g.pausedUntil && Date.now() < g.pausedUntil) return undefined;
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
        await pushGame(g, game, getAdapter(), await getDeviceId(), await codecFor(g));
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
