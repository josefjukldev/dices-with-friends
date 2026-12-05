import type { BrowserContext, Route } from '@playwright/test';

interface Doc {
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
      const [, gid, , id] = String(w.update.name).split('/documents/')[1].split('/');
      const g = groups.get(gid) ?? new Map<string, Doc>();
      groups.set(gid, g);
      if (g.has(id)) return json(route, 409, { error: { status: 'ALREADY_EXISTS' } });
      clock += 1000;
      g.set(id, { iv: w.update.fields.iv.stringValue, ct: w.update.fields.ct.stringValue, createdAt: new Date(clock).toISOString() });
      return json(route, 200, { writeResults: [{}] });
    }
    if (url.includes(':runQuery')) {
      const gid = url.split('/groups/')[1].split(':')[0];
      const filter = JSON.parse(body).structuredQuery.where?.fieldFilter?.value?.timestampValue as string | undefined;
      const since = filter ? Date.parse(filter) : 0;
      const rows = [...(groups.get(gid)?.entries() ?? [])]
        .filter(([, d]) => Date.parse(d.createdAt) >= since)
        .sort((a, b) => Date.parse(a[1].createdAt) - Date.parse(b[1].createdAt))
        .map(([id, d]) => ({
          document: {
            name: `projects/p/databases/(default)/documents/groups/${gid}/games/${id}`,
            fields: {
              v: { integerValue: '1' },
              iv: { stringValue: d.iv },
              ct: { stringValue: d.ct },
              createdAt: { timestampValue: d.createdAt }
            }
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
    docCount: (gid?: string) => (gid ? (groups.get(gid)?.size ?? 0) : [...groups.values()].reduce((n, g) => n + g.size, 0)),
    setMode: (m: 'ok' | 'down' | 'quota') => {
      mode = m;
    },
    install: (ctx: BrowserContext) => ctx.route('https://firestore.googleapis.com/**', handle)
  };
}
export type FakeFirestore = ReturnType<typeof createFakeFirestore>;
