import { SyncError } from './adapter';
import type { PushResult, RemoteDoc, SyncAdapter } from './adapter';

/** In-memory backend for tests: documents are create-only and get increasing server times. */
export function createMemoryAdapter(): SyncAdapter & { docs: Map<string, Map<string, RemoteDoc>>; failWith?: SyncError } {
  const docs = new Map<string, Map<string, RemoteDoc>>();
  let clock = Date.parse('2026-12-05T10:00:00Z');
  const adapter: SyncAdapter & { docs: typeof docs; failWith?: SyncError } = {
    docs,
    async push(groupId, doc): Promise<PushResult> {
      if (adapter.failWith) throw adapter.failWith;
      const g = docs.get(groupId) ?? new Map<string, RemoteDoc>();
      docs.set(groupId, g);
      if (g.has(doc.id)) return 'exists';
      clock += 1000;
      g.set(doc.id, { ...doc, createdAt: new Date(clock).toISOString() });
      return 'created';
    },
    async pull(groupId, since): Promise<RemoteDoc[]> {
      if (adapter.failWith) throw adapter.failWith;
      const sinceMs = since ? Date.parse(since) : 0;
      return [...(docs.get(groupId)?.values() ?? [])]
        .filter((d) => Date.parse(d.createdAt) >= sinceMs)
        .sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    }
  };
  return adapter;
}
