import { SyncError } from './adapter';
import type { PushResult, RemoteDoc, SyncAdapter } from './adapter';
import { FIREBASE_PROJECT_ID } from './config';

const PAGE = 200;

type Fetch = typeof fetch;
type Field = { stringValue?: string; timestampValue?: string; integerValue?: string };

/** Firestore REST v1 without the SDK. Documents are create-only; see firebase/firestore.rules. */
export function createFirestoreAdapter(projectId = FIREBASE_PROJECT_ID, fetchImpl: Fetch = (...a) => fetch(...a)): SyncAdapter {
  const root = `projects/${projectId}/databases/(default)/documents`;
  const base = `https://firestore.googleapis.com/v1/${root}`;

  async function post(url: string, body: unknown): Promise<Response> {
    try {
      return await fetchImpl(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    } catch {
      throw new SyncError('network');
    }
  }

  const fail = (res: Response): never => {
    if (res.status === 429) throw new SyncError('quota');
    if (res.status === 403 || res.status === 401) throw new SyncError('denied');
    throw new SyncError('unexpected', `HTTP ${res.status}`);
  };

  /** Create-only write of one document with a server-set `createdAt`. */
  async function create(path: string, fields: Record<string, Field>): Promise<PushResult> {
    const res = await post(`${base}:commit`, {
      writes: [
        {
          update: { name: `${root}/${path}`, fields },
          updateMask: { fieldPaths: Object.keys(fields) },
          updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
          currentDocument: { exists: false }
        }
      ]
    });
    if (res.ok) return 'created';
    if (res.status === 409) return 'exists';
    return fail(res);
  }

  async function query(groupId: string, collection: string, since?: string): Promise<RemoteDoc[]> {
    const seen = new Map<string, RemoteDoc>();
    let cursor = since;
    for (let page = 0; page < 50; page++) {
      const q: Record<string, unknown> = {
        from: [{ collectionId: collection }],
        orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'ASCENDING' }],
        limit: PAGE
      };
      if (cursor) {
        q.where = { fieldFilter: { field: { fieldPath: 'createdAt' }, op: 'GREATER_THAN_OR_EQUAL', value: { timestampValue: cursor } } };
      }
      const res = await post(`${base}/groups/${groupId}:runQuery`, { structuredQuery: q });
      if (!res.ok) return fail(res);
      const rows = (await res.json()) as { document?: { name: string; fields?: Record<string, Field> } }[];
      let fresh = 0;
      let last: string | undefined;
      let count = 0;
      for (const row of rows) {
        const d = row.document;
        if (!d?.fields) continue;
        count++;
        const id = d.name.split('/').pop() ?? '';
        const iv = d.fields.iv?.stringValue;
        const ct = d.fields.ct?.stringValue;
        const createdAt = d.fields.createdAt?.timestampValue;
        if (!id || !iv || !ct || !createdAt) continue;
        last = createdAt;
        if (!seen.has(id)) {
          const e = d.fields.e?.integerValue;
          seen.set(id, { id, iv, ct, createdAt, ...(e !== undefined ? { e: Number(e) } : {}) });
          fresh++;
        }
      }
      if (count < PAGE || !last || fresh === 0) break;
      cursor = last;
    }
    return [...seen.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  }

  return {
    push: (groupId, doc) =>
      create(`groups/${groupId}/games/${doc.id}`, {
        v: { integerValue: doc.e === undefined ? '1' : '2' },
        ...(doc.e === undefined ? {} : { e: { integerValue: String(doc.e) } }),
        iv: { stringValue: doc.iv },
        ct: { stringValue: doc.ct }
      }),
    pull: (groupId, since) => query(groupId, 'games', since),
    pushOp: (groupId, doc) =>
      create(`groups/${groupId}/ops/${doc.id}`, {
        v: { integerValue: '2' },
        e: { integerValue: String(doc.e) },
        iv: { stringValue: doc.iv },
        ct: { stringValue: doc.ct }
      }),
    pullOps: (groupId, since) => query(groupId, 'ops', since),
    createRoot: (groupId, adminPub) =>
      create(`groups/${groupId}/meta/root`, { v: { integerValue: '2' }, adminPub: { stringValue: adminPub } }),
    async getRoot(groupId) {
      let res: Response;
      try {
        res = await fetchImpl(`${base}/groups/${groupId}/meta/root`);
      } catch {
        throw new SyncError('network');
      }
      if (res.status === 404) return undefined;
      if (!res.ok) return fail(res);
      const doc = (await res.json()) as { fields?: Record<string, Field> };
      return doc.fields?.adminPub?.stringValue;
    }
  };
}
