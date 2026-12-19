import { SyncError } from './adapter';
import type { PushResult, RemoteDoc, SyncAdapter } from './adapter';
import { FIREBASE_PROJECT_ID } from './config';

const PAGE = 200;
/** Pauses before each retry of a busy answer (about 1 s, 2 s, 4 s), plus a little random jitter. */
const RETRY_DELAYS_MS = [1000, 2000, 4000];
/** A server-suggested wait longer than this is not waited for in the foreground; the sync is paused instead. */
const MAX_RETRY_AFTER_MS = 8000;

/** 429 and 503 mean "slow down"; Firestore also reports a spent quota as RESOURCE_EXHAUSTED. */
async function isBusy(res: Response): Promise<boolean> {
  if (res.status === 429 || res.status === 503) return true;
  if (res.ok || res.status === 404 || res.status === 409) return false;
  try {
    return (await res.clone().text()).includes('RESOURCE_EXHAUSTED');
  } catch {
    return false;
  }
}

function retryDelay(res: Response, base: number): number {
  const jitter = Math.random() * 250;
  const header = Number(res.headers.get('Retry-After'));
  if (Number.isFinite(header) && header > 0) return Math.min(header * 1000, MAX_RETRY_AFTER_MS) + jitter;
  return base + jitter;
}

type Fetch = typeof fetch;
type Field = { stringValue?: string; timestampValue?: string; integerValue?: string };

/** Firestore REST v1 without the SDK. Documents are create-only; see firebase/firestore.rules. */
export function createFirestoreAdapter(
  projectId = FIREBASE_PROJECT_ID,
  fetchImpl: Fetch = (...a) => fetch(...a),
  sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))
): SyncAdapter {
  const root = `projects/${projectId}/databases/(default)/documents`;
  const base = `https://firestore.googleapis.com/v1/${root}`;

  /** Sends one request. A busy or rate-limited answer (429, 503, RESOURCE_EXHAUSTED) is retried a few times with a growing pause. */
  async function send(url: string, init?: RequestInit): Promise<Response> {
    let res: Response | undefined;
    for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
      try {
        res = await fetchImpl(url, init);
      } catch {
        throw new SyncError('network');
      }
      if (!(await isBusy(res))) return res;
      if (attempt === RETRY_DELAYS_MS.length) {
        if (res.status === 429 || res.status === 503) return res;
        throw new SyncError('quota');
      }
      await sleep(retryDelay(res, RETRY_DELAYS_MS[attempt]));
    }
    return res as Response;
  }

  const post = (url: string, body: unknown): Promise<Response> =>
    send(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

  const fail = (res: Response): never => {
    if (res.status === 429 || res.status === 503) throw new SyncError('quota');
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
      const res = await send(`${base}/groups/${groupId}/meta/root`);
      if (res.status === 404) return undefined;
      if (!res.ok) return fail(res);
      const doc = (await res.json()) as { fields?: Record<string, Field> };
      return doc.fields?.adminPub?.stringValue;
    }
  };
}
