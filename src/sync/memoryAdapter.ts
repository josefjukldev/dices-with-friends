import { SyncError } from './adapter';
import type { PushResult, RemoteDoc, SyncAdapter } from './adapter';

type Store = Map<string, Map<string, RemoteDoc>>;

/** In-memory backend for tests: documents are create-only and get increasing server times. */
export function createMemoryAdapter(
  startMs = Date.parse('2026-12-05T10:00:00Z')
): SyncAdapter & { docs: Store; ops: Store; roots: Map<string, string>; failWith?: SyncError } {
  const docs: Store = new Map();
  const ops: Store = new Map();
  const roots = new Map<string, string>();
  let clock = startMs;
  const adapter: SyncAdapter & { docs: Store; ops: Store; roots: Map<string, string>; failWith?: SyncError } = {
    docs,
    ops,
    roots,
    async push(groupId, doc): Promise<PushResult> {
      return put(docs, groupId, doc);
    },
    async pull(groupId, since): Promise<RemoteDoc[]> {
      return list(docs, groupId, since);
    },
    async pushOp(groupId, doc): Promise<PushResult> {
      return put(ops, groupId, doc);
    },
    async pullOps(groupId, since): Promise<RemoteDoc[]> {
      return list(ops, groupId, since);
    },
    async getRoot(groupId) {
      if (adapter.failWith) throw adapter.failWith;
      return roots.get(groupId);
    },
    async createRoot(groupId, adminPub): Promise<PushResult> {
      if (adapter.failWith) throw adapter.failWith;
      if (roots.has(groupId)) return 'exists';
      roots.set(groupId, adminPub);
      return 'created';
    }
  };
  function put(store: Store, groupId: string, doc: { id: string; iv: string; ct: string; e?: number }): PushResult {
    if (adapter.failWith) throw adapter.failWith;
    const g = store.get(groupId) ?? new Map<string, RemoteDoc>();
    store.set(groupId, g);
    if (g.has(doc.id)) return 'exists';
    clock += 1000;
    g.set(doc.id, { ...doc, createdAt: new Date(clock).toISOString() });
    return 'created';
  }
  function list(store: Store, groupId: string, since?: string): RemoteDoc[] {
    if (adapter.failWith) throw adapter.failWith;
    const sinceMs = since ? Date.parse(since) : 0;
    return [...(store.get(groupId)?.values() ?? [])]
      .filter((d) => Date.parse(d.createdAt) >= sinceMs)
      .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  }
  return adapter;
}
