import type { BrowserContext, Route } from '@playwright/test';

type Fields = Record<string, { stringValue?: string; integerValue?: string }>;
interface Doc {
  fields: Fields;
  iv: string;
  ct: string;
  createdAt: string;
}

/** A tiny stand-in for the Firestore REST calls the app makes (create-only commit and runQuery), shared by several browser contexts. */
export function createFakeFirestore() {
  const groups = new Map<string, Map<string, Doc>>();
  const requests: { method: string; url: string; body: string }[] = [];
  let clock = Date.parse('2026-12-05T10:00:00Z');
  let mode: 'ok' | 'down' | 'quota' = 'ok';

  const cors = {
    'access-control-allow-origin': '*',
    'access-control-allow-methods': 'POST,GET,OPTIONS',
    'access-control-allow-headers': 'content-type'
  };
  const json = (route: Route, status: number, body: unknown) =>
    route.fulfill({ status, headers: { ...cors, 'content-type': 'application/json' }, body: JSON.stringify(body) });

  async function handle(route: Route) {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const url = req.url();
    const body = req.postData() ?? '';
    requests.push({ method: req.method(), url, body });
    if (mode === 'down') return route.abort('internetdisconnected');
    if (mode === 'quota') return json(route, 429, { error: { status: 'RESOURCE_EXHAUSTED' } });

    if (url.includes(':commit')) {
      const w = JSON.parse(body).writes[0];
      const [gid, col, id] = String(w.update.name).split('/documents/groups/')[1].split('/');
      const key = `${gid}/${col}`;
      const g = groups.get(key) ?? new Map<string, Doc>();
      groups.set(key, g);
      if (g.has(id)) return json(route, 409, { error: { status: 'ALREADY_EXISTS' } });
      clock += 1000;
      const f = w.update.fields as Fields;
      g.set(id, { fields: f, iv: f.iv?.stringValue ?? '', ct: f.ct?.stringValue ?? '', createdAt: new Date(clock).toISOString() });
      return json(route, 200, { writeResults: [{}] });
    }
    if (req.method() === 'GET' && url.includes('/meta/root')) {
      const gid = url.split('/groups/')[1].split('/')[0];
      const d = groups.get(`${gid}/meta`)?.get('root');
      return d ? json(route, 200, { name: 'x', fields: d.fields }) : json(route, 404, {});
    }
    if (url.includes(':runQuery')) {
      const gid = url.split('/groups/')[1].split(':')[0];
      const sq = JSON.parse(body).structuredQuery;
      const col = sq.from[0].collectionId as string;
      const filter = sq.where?.fieldFilter?.value?.timestampValue as string | undefined;
      const since = filter ? Date.parse(filter) : 0;
      const rows = [...(groups.get(`${gid}/${col}`)?.entries() ?? [])]
        .filter(([, d]) => Date.parse(d.createdAt) >= since)
        .sort((a, b) => Date.parse(a[1].createdAt) - Date.parse(b[1].createdAt))
        .map(([id, d]) => ({
          document: {
            name: `projects/p/databases/(default)/documents/groups/${gid}/${col}/${id}`,
            fields: { ...d.fields, createdAt: { timestampValue: d.createdAt } }
          },
          readTime: 'x'
        }));
      return json(route, 200, rows.length ? rows : [{ readTime: 'x' }]);
    }
    return json(route, 404, {});
  }

  return {
    requests,
    groups,
    /** Number of game documents (optionally of one group). */
    docCount: (gid?: string) =>
      [...groups.entries()].filter(([k]) => k.endsWith('/games') && (!gid || k === `${gid}/games`)).reduce((n, [, g]) => n + g.size, 0),
    opCount: (gid?: string) =>
      [...groups.entries()].filter(([k]) => k.endsWith('/ops') && (!gid || k === `${gid}/ops`)).reduce((n, [, g]) => n + g.size, 0),
    setMode: (m: 'ok' | 'down' | 'quota') => {
      mode = m;
    },
    install: (ctx: BrowserContext) => ctx.route('https://firestore.googleapis.com/**', handle)
  };
}
export type FakeFirestore = ReturnType<typeof createFakeFirestore>;
