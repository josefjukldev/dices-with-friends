import { getIdentity, saveIdentity } from '../storage/repo';
import type { Group, Identity, LogEntry } from '../storage/types';
import { SyncError } from './adapter';
import type { RemoteDoc, SyncAdapter } from './adapter';
import { newGroupCredentials, packText, unpackText } from './crypto';
import {
  fingerprint,
  newEpochKey,
  newIdentity,
  openClaim,
  openWithEpoch,
  randomToken,
  sealClaim,
  sealWithEpoch,
  sign,
  unwrapKey,
  verify,
  wrapKey
} from './identity';
import { reduceRoster, stateOf } from './roster';
import type { OpBody, OpType, Roster } from './roster';
import type { Codec } from './engine';
import type { AdminKeyPayload } from './adminKey';

/** Managed groups: members, an admin, and group keys that change when someone loses access. See the Release 2 spec. */
const enc = new TextEncoder();
const dec = new TextDecoder();

const aadOp = (gid: string, id: string, e: number) => `o2|${gid}|${id}|${e}`;
const aadKey = (gid: string, id: string) => `k2|${gid}|${id}`;
const aadClaim = (gid: string, id: string) => `c2|${gid}|${id}`;
const aadGame = (gid: string, gameId: string, e: number) => `g2|${gid}|${gameId}|${e}`;

const MAX_HELD = 500;
/** Phones and the server clock may differ a little. */
const CUT_GRACE_MS = 5 * 60 * 1000;

export async function ensureIdentity(name?: string): Promise<Identity> {
  let id = await getIdentity();
  if (!id) {
    id = await newIdentity((name ?? '').trim().slice(0, 24) || 'Me');
    await saveIdentity(id);
  } else if (name && name.trim() && id.name !== name.trim().slice(0, 24)) {
    id = { ...id, name: name.trim().slice(0, 24) };
    await saveIdentity(id);
  }
  return id;
}

export const isManaged = (g: Group): boolean => g.mode === 'managed';

export function rosterOf(g: Group): Roster {
  const ops = (g.log ?? []).map((l) => JSON.parse(l.b) as OpBody);
  return reduceRoster(g.adminPub ?? '', ops);
}

// ---- writing operations ------------------------------------------------------------------------------------------

/** Signs an operation, encrypts it with an epoch key, uploads it and adds it to the local log. */
async function writeOp(
  group: Group,
  adapter: SyncAdapter,
  me: Identity,
  t: OpType,
  d: Record<string, unknown>,
  e = group.epoch ?? 1
): Promise<Group> {
  const seq = t === 'leave' ? 0 : rosterOf(group).lastSeq + 1;
  const body: OpBody = { t, by: me.signPub, seq, ts: Date.now(), d };
  const b = JSON.stringify(body);
  const s = await sign(me, b);
  const key = group.epochKeys?.[String(e)];
  if (!key) throw new SyncError('unexpected', 'no-key');
  const id = 'log-' + randomToken(12);
  const { iv, ct } = await sealWithEpoch(key, aadOp(group.id, id, e), enc.encode(JSON.stringify({ b, s })));
  await adapter.pushOp(group.id, { id, e, iv, ct });
  return { ...group, log: [...(group.log ?? []), { id, b, s }] };
}

/** Creates a managed group; this phone becomes the admin. */
export async function createManagedGroup(
  name: string,
  myName: string,
  opts: { autoShare: boolean; includePlace: boolean },
  adapter: SyncAdapter,
  now = Date.now()
): Promise<Group> {
  const me = await ensureIdentity(myName);
  const gid = newGroupCredentials().id;
  const k1 = newEpochKey();
  await adapter.createRoot(gid, me.signPub);
  let group: Group = {
    id: gid,
    name: name.trim().slice(0, 40) || 'Group',
    key: k1,
    createdAt: now,
    joinedAt: now,
    autoShare: opts.autoShare,
    includePlace: opts.includePlace,
    syncedIds: [],
    gameIds: [],
    indexed: true,
    received: 0,
    mode: 'managed',
    role: 'admin',
    adminPub: me.signPub,
    epochKeys: { '1': k1 },
    epoch: 1,
    log: [],
    invites: {},
    claims: {}
  };
  group = await writeOp(
    group,
    adapter,
    me,
    'rotate',
    { epoch: 1, memberId: await fingerprint(me.signPub), name: me.name, dhPub: me.dhPub },
    1
  );
  return group;
}

export interface ManagedInvite {
  id: string;
  inviteId: string;
  secret: string;
  name: string;
  /** Fingerprint of the admin key, to check the group's root document against. */
  admin: string;
}

const MANAGED_RE = /([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{16})\.([A-Za-z0-9_-]{43})(?:\?([^#\s]*))?/;

export function parseManagedInvite(input: string): ManagedInvite | null {
  const m = input.trim().match(MANAGED_RE);
  if (!m) return null;
  const q = new URLSearchParams(m[4] ?? '');
  const admin = q.get('a') ?? '';
  if (!/^[A-Za-z0-9_-]{22}$/.test(admin)) return null;
  return { id: m[1], inviteId: m[2], secret: m[3], name: (q.get('n') ?? '').slice(0, 40), admin };
}

export function managedInviteLink(inv: ManagedInvite, base = location.origin + location.pathname): string {
  return `${base}#/join/${inv.id}.${inv.inviteId}.${inv.secret}?n=${encodeURIComponent(inv.name.slice(0, 40))}&a=${inv.admin}`;
}

/** Admin: one single-use invitation for one person (by label). */
export async function invitePerson(group: Group, label: string, adapter: SyncAdapter): Promise<{ group: Group; invite: ManagedInvite }> {
  const me = await ensureIdentity();
  const inviteId = randomToken(12);
  const secret = randomToken(32);
  const next = await writeOp(group, adapter, me, 'invite', { inviteId, label: label.trim().slice(0, 24) });
  return {
    group: {
      ...next,
      invites: { ...(group.invites ?? {}), [inviteId]: { label: label.trim().slice(0, 24), secret, createdAt: Date.now() } }
    },
    invite: { id: group.id, inviteId, secret, name: group.name, admin: await fingerprint(group.adminPub ?? '') }
  };
}

export type ClaimResult = { group: Group } | { error: 'unknown' | 'mismatch' | 'used' };

/** Joiner: opens an invite and writes the claim. The admin still has to approve. */
export async function claimInvite(inv: ManagedInvite, myName: string, adapter: SyncAdapter, now = Date.now()): Promise<ClaimResult> {
  const adminPub = await adapter.getRoot(inv.id);
  if (!adminPub) return { error: 'unknown' };
  if ((await fingerprint(adminPub)) !== inv.admin) return { error: 'mismatch' };
  const me = await ensureIdentity(myName);
  const opId = 'claim-' + inv.inviteId;
  const plain = enc.encode(JSON.stringify({ signPub: me.signPub, dhPub: me.dhPub, name: me.name }));
  const { iv, ct } = await sealClaim(inv.secret, aadClaim(inv.id, opId), plain);
  const r = await adapter.pushOp(inv.id, { id: opId, e: 0, iv, ct });
  if (r === 'exists') {
    // maybe our own earlier attempt: the claim names our key
    const docs = await adapter.pullOps(inv.id);
    const mine = docs.find((d) => d.id === opId);
    let ok = false;
    if (mine) {
      try {
        ok =
          (JSON.parse(dec.decode(await openClaim(inv.secret, aadClaim(inv.id, opId), mine.iv, mine.ct))) as { signPub?: string })
            .signPub === me.signPub;
      } catch {
        ok = false;
      }
    }
    if (!ok) return { error: 'used' };
  }
  return {
    group: {
      id: inv.id,
      name: inv.name || 'Group',
      key: '',
      createdAt: now,
      joinedAt: now,
      autoShare: true,
      includePlace: false,
      syncedIds: [],
      gameIds: [],
      indexed: true,
      received: 0,
      mode: 'managed',
      role: 'pending',
      adminPub,
      epochKeys: {},
      epoch: 0,
      log: [],
      myInvite: { id: inv.inviteId, secret: inv.secret }
    }
  };
}

const wrapAll = async (group: Group, adapter: SyncAdapter, memberId: string, dhPub: string, epochs: number[]) => {
  for (const e of epochs) {
    const key = group.epochKeys?.[String(e)];
    if (!key) continue;
    const id = `key-${memberId}-${e}`;
    const { iv, ct } = await wrapKey(key, dhPub, aadKey(group.id, id));
    await adapter.pushOp(group.id, { id, e, iv, ct });
  }
};

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

/** Admin: lets a claimed invite in. The member gets every epoch key, so the group's earlier games are readable. */
export async function approveClaim(group: Group, inviteId: string, adapter: SyncAdapter): Promise<Group> {
  const me = await ensureIdentity();
  const c = group.claims?.[inviteId];
  if (!c) return group;
  const memberId = await fingerprint(c.signPub);
  await wrapAll(group, adapter, memberId, c.dhPub, range(group.epoch ?? 1));
  const next = await writeOp(group, adapter, me, 'approve', { inviteId, memberId, signPub: c.signPub, dhPub: c.dhPub, name: c.name });
  const claims = { ...(next.claims ?? {}) };
  delete claims[inviteId];
  return { ...next, claims };
}

export async function closeInvite(group: Group, inviteId: string, kind: 'decline' | 'revoke', adapter: SyncAdapter): Promise<Group> {
  const me = await ensureIdentity();
  const next = await writeOp(group, adapter, me, kind, { inviteId });
  const claims = { ...(next.claims ?? {}) };
  delete claims[inviteId];
  return { ...next, claims };
}

/** Admin: takes access away for the future. The group key changes and is handed to everyone except that member. */
export async function cutOff(group: Group, memberId: string, kind: 'deactivate' | 'remove', adapter: SyncAdapter): Promise<Group> {
  const me = await ensureIdentity();
  const roster = rosterOf(group);
  const target = roster.members[memberId];
  if (!target) return group;
  const e = (group.epoch ?? 1) + 1;
  const key = newEpochKey();
  const keep = Object.values(roster.members).filter((m) => m.state === 'member' && m.id !== memberId && m.signPub !== me.signPub);
  const withKey: Group = { ...group, epochKeys: { ...(group.epochKeys ?? {}), [String(e)]: key } };
  for (const m of keep) await wrapAll(withKey, adapter, m.id, m.dhPub, [e]);
  // the admin's own copy lives on the server too, so a restored admin key can read every later epoch
  await wrapAll(withKey, adapter, await fingerprint(me.signPub), me.dhPub, [e]);
  // the notice is readable with the old key, so the person learns what happened
  const next = await writeOp(withKey, adapter, me, kind, { memberId, epoch: e }, group.epoch ?? 1);
  return { ...next, epoch: e };
}

export async function activateMember(group: Group, memberId: string, adapter: SyncAdapter): Promise<Group> {
  const me = await ensureIdentity();
  const m = rosterOf(group).members[memberId];
  if (!m || m.state !== 'deactivated') return group;
  await wrapAll(group, adapter, memberId, m.dhPub, range(group.epoch ?? 1));
  return writeOp(group, adapter, me, 'activate', { memberId });
}

export async function transferAdmin(group: Group, memberId: string, adapter: SyncAdapter): Promise<Group> {
  const me = await ensureIdentity();
  const m = rosterOf(group).members[memberId];
  if (!m || m.state !== 'member') return group;
  return writeOp(group, adapter, me, 'transfer', { newAdminPub: m.signPub });
}

/** Member: tells the group this phone is leaving (best effort; the caller deletes the local group). */
export async function announceLeave(group: Group, adapter: SyncAdapter): Promise<void> {
  const me = await getIdentity();
  if (!me || !group.epochKeys?.[String(group.epoch ?? 1)]) return;
  await writeOp(group, adapter, me, 'leave', {});
}

// ---- reading -----------------------------------------------------------------------------------------------------

interface Parsed {
  entry: LogEntry;
  body: OpBody;
}

async function readLogDoc(
  group: Group,
  d: { id: string; e: number; iv: string; ct: string },
  keys: Record<string, string>
): Promise<Parsed | 'held' | 'bad'> {
  const key = keys[String(d.e)];
  if (!key) return 'held';
  try {
    const inner = JSON.parse(dec.decode(await openWithEpoch(key, aadOp(group.id, d.id, d.e), d.iv, d.ct))) as { b?: string; s?: string };
    if (typeof inner.b !== 'string' || typeof inner.s !== 'string') return 'bad';
    const body = JSON.parse(inner.b) as OpBody;
    if (!body || typeof body.by !== 'string' || typeof body.t !== 'string' || !(await verify(body.by, inner.b, inner.s))) return 'bad';
    if (body.t === 'approve' && body.d.memberId !== (await fingerprint(String(body.d.signPub ?? '')))) return 'bad';
    return { entry: { id: d.id, b: inner.b, s: inner.s }, body };
  } catch {
    return 'bad';
  }
}

export interface RefreshResult {
  group: Group;
  /** True when this phone may read and write the group's games now. */
  canSync: boolean;
  newClaims: number;
}

/** Reads the `ops` collection: wrapped keys for me, claims (admin), and the roster log. Then works out my role. */
export async function refreshManaged(group: Group, adapter: SyncAdapter): Promise<RefreshResult> {
  const me = await getIdentity();
  if (!me) throw new SyncError('unexpected', 'no-identity');
  const myId = await fingerprint(me.signPub);
  const docs = await adapter.pullOps(group.id, group.opsCursor);
  const keys: Record<string, string> = { ...(group.epochKeys ?? {}) };

  // 1. keys handed to me
  for (const d of docs) {
    if (!d.id.startsWith(`key-${myId}-`)) continue;
    const e = String(d.e ?? d.id.split('-').pop());
    if (keys[e]) continue;
    try {
      keys[e] = await unwrapKey(me, aadKey(group.id, d.id), d.iv, d.ct);
    } catch {
      /* not for me or damaged: ignore */
    }
  }

  // 2. the roster log (documents that cannot be read yet wait for a key)
  const log = [...(group.log ?? [])];
  const known = new Set(log.map((l) => l.id));
  const held: NonNullable<Group['heldOps']> = { ...(group.heldOps ?? {}) };
  const incoming = [
    ...docs.filter((d) => d.id.startsWith('log-')).map((d) => ({ id: d.id, e: d.e ?? 0, iv: d.iv, ct: d.ct, createdAt: d.createdAt })),
    ...Object.entries(held).map(([id, v]) => ({ id, ...v }))
  ];
  for (const d of incoming) {
    if (known.has(d.id)) {
      delete held[d.id];
      continue;
    }
    const r = await readLogDoc(group, d, keys);
    if (r === 'held') {
      if (Object.keys(held).length < MAX_HELD) held[d.id] = { e: d.e, iv: d.iv, ct: d.ct, createdAt: d.createdAt };
    } else {
      delete held[d.id];
      if (r !== 'bad') {
        log.push(r.entry);
        known.add(d.id);
      }
    }
  }
  const trial: Group = { ...group, log };
  const roster = rosterOf(trial);

  // 3. admin: claims for my invitations
  const claims = { ...(group.claims ?? {}) };
  let newClaims = 0;
  const iAmAdmin = roster.admin === me.signPub;
  if (iAmAdmin) {
    for (const d of docs) {
      if (!d.id.startsWith('claim-')) continue;
      const inviteId = d.id.slice('claim-'.length);
      const inv = group.invites?.[inviteId];
      if (!inv || claims[inviteId] || roster.invites[inviteId]?.state !== 'invited') continue;
      try {
        const c = JSON.parse(dec.decode(await openClaim(inv.secret, aadClaim(group.id, d.id), d.iv, d.ct))) as {
          signPub?: string;
          dhPub?: string;
          name?: string;
        };
        if (c.signPub && c.dhPub && c.name) {
          claims[inviteId] = {
            name: String(c.name).slice(0, 24),
            signPub: c.signPub,
            dhPub: c.dhPub,
            at: Date.parse(d.createdAt) || Date.now()
          };
          newClaims++;
        }
      } catch {
        /* a claim that does not open with the secret is not from the link's holder */
      }
    }
    for (const id of Object.keys(claims)) if (roster.invites[id]?.state !== 'invited') delete claims[id];
  }

  // 4. my role
  const state = stateOf(roster, me.signPub);
  const epochs = Object.keys(keys).map(Number);
  let role: Group['role'] = group.role;
  if (iAmAdmin) role = 'admin';
  else if (state === 'member') role = 'member';
  else if (state === 'deactivated') role = 'deactivated';
  else if (state === 'removed' || state === 'left') role = 'removed';
  else role = 'pending';

  let cursor = group.opsCursor;
  if (docs.length > 0) cursor = new Date(Math.max(...docs.map((d) => Date.parse(d.createdAt))) - 10 * 60 * 1000).toISOString();
  const next: Group = {
    ...group,
    key: group.key || keys['1'] || '',
    epochKeys: keys,
    epoch: Math.max(roster.epoch, epochs.length ? Math.max(...epochs) : 0),
    log,
    heldOps: held,
    claims,
    opsCursor: cursor,
    adminPub: group.adminPub,
    role
  };
  const cur = roster.epoch;
  return { group: next, canSync: (role === 'admin' || role === 'member') && !!keys[String(cur)], newClaims };
}

// ---- games in a managed group ------------------------------------------------------------------------------------

/** Signs and encrypts games with the newest key; checks the signer and the epoch when reading. */
export async function managedCodec(group: Group): Promise<Codec | undefined> {
  const me = await getIdentity();
  if (!me) return undefined;
  const roster = rosterOf(group);
  const myId = await fingerprint(me.signPub);
  const e = roster.epoch;
  const keys = group.epochKeys ?? {};
  return {
    epoch: e,
    async seal(gameId, text) {
      const key = keys[String(e)];
      if (!key) throw new SyncError('unexpected', 'no-key');
      const envelope = JSON.stringify({ m: myId, s: await sign(me, text), b: text });
      return sealWithEpoch(key, aadGame(group.id, gameId, e), await packText(envelope));
    },
    async open(d: RemoteDoc) {
      const epoch = d.e ?? 0;
      const key = keys[String(epoch)];
      if (!key) throw new Error('no-key');
      const env = JSON.parse(await unpackText(await openWithEpoch(key, aadGame(group.id, d.id, epoch), d.iv, d.ct))) as {
        m?: string;
        s?: string;
        b?: string;
      };
      const member = roster.members[env.m ?? ''];
      if (!member || typeof env.b !== 'string' || typeof env.s !== 'string') throw new Error('unknown-member');
      if (!(roster.epochMembers[epoch] ?? []).includes(member.id)) throw new Error('not-a-member-then');
      // someone who lost access can still hold an old key: only what reached the server before the cut counts
      if (member.cutAt !== undefined && Date.parse(d.createdAt) > member.cutAt + CUT_GRACE_MS) throw new Error('after-cut');
      if (!(await verify(member.signPub, env.b, env.s))) throw new Error('bad-signature');
      return env.b;
    }
  };
}

// ---- admin key backup --------------------------------------------------------------------------------------------

/** Groups this phone administers, in the form the key file stores. */
export const adminGroups = (groups: Group[]): Group[] => groups.filter((g) => isManaged(g) && g.role === 'admin');

export type RestoreResult =
  | { ok: true; groups: Group[]; skipped: number; identity: Identity }
  | { ok: false; error: 'conflict' | 'nothing' };

/**
 * Puts an opened admin key on this phone. The group's pinned root document on the server must name the same admin key,
 * so a file for another group, or a forged one, restores nothing. The caller saves the result and syncs.
 */
export async function restoreAdminKey(
  payload: AdminKeyPayload,
  current: { identity?: Identity; groups: Group[] },
  adapter: SyncAdapter,
  now = Date.now()
): Promise<RestoreResult> {
  const same = current.identity?.signPub === payload.identity.signPub;
  // a different identity would cut this phone off from managed groups it already belongs to
  if (!same && current.identity && current.groups.some((g) => isManaged(g))) return { ok: false, error: 'conflict' };
  const have = new Set(current.groups.map((g) => g.id));
  const groups: Group[] = [];
  let skipped = 0;
  for (const b of payload.groups) {
    let root: string | undefined;
    try {
      root = await adapter.getRoot(b.id);
    } catch (e) {
      if (e instanceof SyncError && e.kind === 'network') throw e;
    }
    if (!root || root !== b.adminPub || have.has(b.id)) {
      skipped++;
      continue;
    }
    const mine = b.adminPub === payload.identity.signPub;
    groups.push({
      id: b.id,
      name: b.name,
      key: b.epochKeys['1'] ?? '',
      createdAt: b.createdAt,
      joinedAt: now,
      autoShare: b.autoShare,
      includePlace: b.includePlace,
      syncedIds: [],
      gameIds: [],
      indexed: false,
      received: 0,
      mode: 'managed',
      role: mine ? 'admin' : 'pending',
      adminPub: b.adminPub,
      epochKeys: b.epochKeys,
      epoch: b.epoch,
      log: [],
      invites: b.invites,
      claims: {}
    });
  }
  if (groups.length === 0) return { ok: false, error: 'nothing' };
  return { ok: true, groups, skipped, identity: payload.identity };
}

