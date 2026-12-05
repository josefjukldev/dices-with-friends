import { SyncError } from './adapter';
import type { PushResult, RemoteDoc, SyncAdapter } from './adapter';
import { FIREBASE_PROJECT_ID } from './config';

const PAGE = 200;

type Fetch = typeof fetch;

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

  return {
    async push(groupId, doc): Promise<PushResult> {
      const res = await post(`${base}:commit`, {
        writes: [
          {
            update: {
              name: `${root}/groups/${groupId}/games/${doc.id}`,
              fields: { v: { integerValue: '1' }, iv: { stringValue: doc.iv }, ct: { stringValue: doc.ct } }
            },
            updateMask: { fieldPaths: ['v', 'iv', 'ct'] },
            updateTransforms: [{ fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' }],
            currentDocument: { exists: false }
          }
        ]
      });
      if (res.ok) return 'created';
      if (res.status === 409) return 'exists';
      return fail(res);
    },

    async pull(groupId, since): Promise<RemoteDoc[]> {
      const seen = new Map<string, RemoteDoc>();
      let cursor = since;
      for (let page = 0; page < 50; page++) {
        const query: Record<string, unknown> = {
          from: [{ collectionId: 'games' }],
          orderBy: [{ field: { fieldPath: 'createdAt' }, direction: 'ASCENDING' }],
          limit: PAGE
        };
        if (cursor) {
          query.where = {
            fieldFilter: { field: { fieldPath: 'createdAt' }, op: 'GREATER_THAN_OR_EQUAL', value: { timestampValue: cursor } }
          };
        }
        const res = await post(`${base}/groups/${groupId}:runQuery`, { structuredQuery: query });
        if (!res.ok) return fail(res);
        const rows = (await res.json()) as {
          document?: { name: string; fields?: Record<string, { stringValue?: string; timestampValue?: string }> };
        }[];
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
            seen.set(id, { id, iv, ct, createdAt });
            fresh++;
          }
        }
        if (count < PAGE || !last || fresh === 0) break;
        cursor = last;
      }
      return [...seen.values()].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
    }
  };
}
