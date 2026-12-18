export interface RemoteDoc {
  id: string;
  iv: string;
  ct: string;
  /** RFC 3339 server time. */
  createdAt: string;
  /** Key epoch (managed groups). */
  e?: number;
}

export type PushResult = 'created' | 'exists';

export type SyncErrorKind = 'network' | 'denied' | 'quota' | 'toolarge' | 'unexpected';

export class SyncError extends Error {
  constructor(
    public kind: SyncErrorKind,
    message?: string
  ) {
    super(message ?? kind);
  }
}

/** A dumb, append-only blob store per group. Any backend can implement this. */
export interface SyncAdapter {
  /** Adds one document; `exists` when the id is already there (idempotent retry). */
  push(groupId: string, doc: { id: string; iv: string; ct: string; e?: number }): Promise<PushResult>;
  /** All documents created at or after `since` (everything when undefined), oldest first. */
  pull(groupId: string, since?: string): Promise<RemoteDoc[]>;
  /** Managed groups: roster log, claims and wrapped keys. Same create-only rules as games. */
  pushOp(groupId: string, doc: { id: string; e: number; iv: string; ct: string }): Promise<PushResult>;
  pullOps(groupId: string, since?: string): Promise<RemoteDoc[]>;
  /** The admin public key pinned for the group, when it exists. */
  getRoot(groupId: string): Promise<string | undefined>;
  /** Pins the admin key. `exists` when the group already has one. */
  createRoot(groupId: string, adminPub: string): Promise<PushResult>;
}
