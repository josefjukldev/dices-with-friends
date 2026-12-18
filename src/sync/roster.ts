/**
 * The roster of a managed group, rebuilt from its operation log. Pure: no storage, no network, no crypto.
 * Signatures and member ids are checked before an operation gets here (see managed.ts); this module decides
 * what the operations mean and rejects what does not follow the rules.
 */
export type OpType = 'rotate' | 'invite' | 'revoke' | 'decline' | 'approve' | 'deactivate' | 'remove' | 'activate' | 'transfer' | 'leave';

export interface OpBody {
  t: OpType;
  /** Author's signing public key. */
  by: string;
  /** Admin operations count 1, 2, 3, ... in order; replays and reordering do nothing. Members' `leave` uses 0. */
  seq: number;
  ts: number;
  d: Record<string, unknown>;
}

export type MemberState = 'member' | 'deactivated' | 'removed' | 'left';
export interface Member {
  id: string;
  name: string;
  signPub: string;
  dhPub: string;
  state: MemberState;
  inviteId?: string;
  /** Admin clock time when access was taken away: later uploads with an older key are not accepted. */
  cutAt?: number;
}
export type InviteState = 'invited' | 'approved' | 'declined' | 'revoked';

export interface Roster {
  admin: string;
  epoch: number;
  members: Record<string, Member>;
  invites: Record<string, { label: string; state: InviteState }>;
  /** Who may sign games of an epoch: the active members while that epoch was the newest. */
  epochMembers: Record<number, string[]>;
  lastSeq: number;
}

export const emptyRoster = (admin: string): Roster => ({ admin, epoch: 0, members: {}, invites: {}, epochMembers: {}, lastSeq: 0 });

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.length > 0 && v.length < 400 ? v : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) ? v : undefined);

const active = (r: Roster): string[] =>
  Object.values(r.members)
    .filter((m) => m.state === 'member')
    .map((m) => m.id);

/** Applies verified operations in order. An operation that breaks a rule is skipped. */
export function reduceRoster(adminPub: string, ops: OpBody[]): Roster {
  const r = emptyRoster(adminPub);
  const byAdmin = ops.filter((o) => o.t !== 'leave').sort((a, b) => a.seq - b.seq);
  const leaves = ops.filter((o) => o.t === 'leave');
  for (const o of byAdmin) {
    if (o.by !== r.admin) continue;
    if (o.seq !== r.lastSeq + 1) continue; // a gap waits for the missing operation; a repeat is ignored
    if (apply(r, o)) r.lastSeq = o.seq;
  }
  for (const o of leaves) {
    const m = Object.values(r.members).find((x) => x.signPub === o.by);
    if (m && m.state === 'member' && m.signPub !== r.admin) {
      m.state = 'left';
      m.cutAt = o.ts;
    }
  }
  return r;
}

function apply(r: Roster, o: OpBody): boolean {
  const d = o.d;
  switch (o.t) {
    case 'rotate': {
      const epoch = num(d.epoch);
      if (epoch === undefined || epoch !== r.epoch + 1) return false;
      const id = str(d.memberId);
      const name = str(d.name);
      const dhPub = str(d.dhPub);
      if (epoch === 1 && id && name && dhPub) r.members[id] = { id, name, signPub: o.by, dhPub, state: 'member' };
      r.epoch = epoch;
      r.epochMembers[epoch] = active(r);
      return true;
    }
    case 'invite': {
      const id = str(d.inviteId);
      const label = str(d.label);
      if (!id || !label || r.invites[id]) return false;
      r.invites[id] = { label, state: 'invited' };
      return true;
    }
    case 'revoke':
    case 'decline': {
      const inv = r.invites[str(d.inviteId) ?? ''];
      if (!inv || inv.state !== 'invited') return false;
      inv.state = o.t === 'revoke' ? 'revoked' : 'declined';
      return true;
    }
    case 'approve': {
      const inviteId = str(d.inviteId);
      const id = str(d.memberId);
      const name = str(d.name);
      const signPub = str(d.signPub);
      const dhPub = str(d.dhPub);
      const inv = inviteId ? r.invites[inviteId] : undefined;
      if (!inviteId || !inv || inv.state !== 'invited' || !id || !name || !signPub || !dhPub || r.members[id]) return false;
      r.members[id] = { id, name, signPub, dhPub, state: 'member', inviteId };
      inv.state = 'approved';
      r.epochMembers[r.epoch] = active(r);
      return true;
    }
    case 'deactivate':
    case 'remove': {
      const m = r.members[str(d.memberId) ?? ''];
      const epoch = num(d.epoch);
      if (!m || m.signPub === r.admin || epoch !== r.epoch + 1) return false;
      if (o.t === 'deactivate' ? m.state !== 'member' : m.state === 'removed') return false;
      m.state = o.t === 'remove' ? 'removed' : 'deactivated';
      m.cutAt = o.ts;
      r.epoch = epoch;
      r.epochMembers[epoch] = active(r);
      return true;
    }
    case 'activate': {
      const m = r.members[str(d.memberId) ?? ''];
      if (!m || m.state !== 'deactivated') return false;
      m.state = 'member';
      delete m.cutAt;
      r.epochMembers[r.epoch] = active(r);
      return true;
    }
    case 'transfer': {
      const next = str(d.newAdminPub);
      const m = Object.values(r.members).find((x) => x.signPub === next && x.state === 'member');
      if (!next || !m) return false;
      r.admin = next;
      return true;
    }
    default:
      return false;
  }
}

/** My state in the roster, by my signing key. */
export function stateOf(r: Roster, signPub: string): MemberState | 'unknown' {
  const m = Object.values(r.members).find((x) => x.signPub === signPub);
  return m ? m.state : 'unknown';
}
