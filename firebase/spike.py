# Phase 2 spike: checks the Firestore REST calls, security rules, key restriction and CORS against a real project.
# Usage: FIREBASE_API_KEY=... FIREBASE_PROJECT_ID=... python3 firebase/spike.py
# It writes ONE test document into the group SPIKEtest0000000000001 (rules forbid deleting it; remove it in the console).
import json, os, sys, time, urllib.request, urllib.error

P = os.environ.get('FIREBASE_PROJECT_ID', 'dices-with-friends')
KEY = os.environ.get('FIREBASE_API_KEY', '')  # public web API key; pass it in the environment
G = 'SPIKEtest0000000000001'                    # 22 characters, clearly a test group
BASE = f'https://firestore.googleapis.com/v1/projects/{P}/databases/(default)/documents'
DOCS = f'projects/{P}/databases/(default)/documents'
GOOD_REF = 'https://josefjukldev.github.io/dices-with-friends/'

def call(method, url, body=None, referer=GOOD_REF, origin=None, headers=None):
    h = {'Content-Type': 'application/json'}
    if referer: h['Referer'] = referer
    if origin: h['Origin'] = origin
    if headers: h.update(headers)
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method, headers=h)
    t = time.time()
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            txt = r.read().decode(); return r.status, txt, dict(r.headers), time.time() - t
    except urllib.error.HTTPError as e:
        return e.code, e.read().decode(), dict(e.headers), time.time() - t

def commit_create(doc_id, fields, group=G, precondition=True, referer=GOOD_REF, transform=True, key=KEY):
    w = {'update': {'name': f'{DOCS}/groups/{group}/games/{doc_id}', 'fields': fields},
         'updateMask': {'fieldPaths': list(fields.keys())}}
    if transform: w['updateTransforms'] = [{'fieldPath': 'createdAt', 'setToServerValue': 'REQUEST_TIME'}]
    if precondition: w['currentDocument'] = {'exists': False}
    return call('POST', f'{BASE}:commit?key={key}', {'writes': [w]}, referer=referer)

def good_fields(ct='QUJD'):
    return {'v': {'integerValue': '1'}, 'iv': {'stringValue': 'AAAAAAAAAAAAAAAA'}, 'ct': {'stringValue': ct}}

def short(txt):
    try:
        j = json.loads(txt)
        if isinstance(j, dict) and 'error' in j: return f"{j['error'].get('status')}: {j['error'].get('message','')[:110]}"
        return txt[:110].replace('\n', ' ')
    except Exception: return txt[:110].replace('\n', ' ')

def report(name, expect, res):
    status, txt, hdr, dt = res
    ok = 'PASS' if status in expect else 'FAIL'
    print(f'{ok} [{status}] {name} ({dt*1000:.0f} ms) -> {short(txt)}')
    return res

run = str(int(time.time()))
print('== spike run', run)
# T0 reachability + list empty group
report('T0 list games of an empty group', [200], call('GET', f'{BASE}/groups/{G}/games?key={KEY}&pageSize=5'))
# T1 create
r1 = report('T1 create (exists:false + server time)', [200], commit_create('spike-' + run, good_fields()))
# T2 same id again -> must fail
report('T2 create same id again is rejected', [409, 400, 403], commit_create('spike-' + run, good_fields()))
# T3 update existing without precondition -> denied by rules
report('T3 overwrite existing doc is denied', [403], commit_create('spike-' + run, good_fields('WFla'), precondition=False))
# T4 delete
w = {'delete': f'{DOCS}/groups/{G}/games/spike-{run}'}
report('T4 delete is denied', [403], call('POST', f'{BASE}:commit?key={KEY}', {'writes': [w]}))
# T5 rule violations
report('T5a oversized ct (30001) is denied', [403], commit_create('big-' + run, good_fields('A' * 30001)))
f = good_fields(); f['extra'] = {'stringValue': 'x'}
report('T5b extra field is denied', [403], commit_create('extra-' + run, f))
f = good_fields(); f['iv'] = {'stringValue': 'short'}
report('T5c wrong iv length is denied', [403], commit_create('iv-' + run, f))
f = good_fields(); f['v'] = {'integerValue': '2'}
report('T5d wrong version is denied', [403], commit_create('v-' + run, f))
report('T5e client-supplied createdAt (no server time) is denied', [403], commit_create('ts-' + run, good_fields(), transform=False))
report('T5f group id of wrong length is denied', [403], commit_create('g-' + run, good_fields(), group='SHORT'))
# T6 query since cursor
q = {'structuredQuery': {'from': [{'collectionId': 'games'}],
     'where': {'fieldFilter': {'field': {'fieldPath': 'createdAt'}, 'op': 'GREATER_THAN', 'value': {'timestampValue': '2020-01-01T00:00:00Z'}}},
     'orderBy': [{'field': {'fieldPath': 'createdAt'}, 'direction': 'ASCENDING'}], 'limit': 50}}
st, txt, hdr, dt = report('T6 runQuery createdAt > cursor', [200], call('POST', f'{BASE}/groups/{G}:runQuery?key={KEY}', q))
try:
    rows = [x for x in json.loads(txt) if 'document' in x]
    print('   rows returned:', len(rows), '| sample createdAt:', rows[-1]['document']['fields']['createdAt'].get('timestampValue') if rows else None)
except Exception as e: print('   parse error', e)
# T7 listing the root collection must be denied
report('T7 list /groups root is denied', [403], call('GET', f'{BASE}/groups?key={KEY}&pageSize=5'))
# T8 the API key is NOT checked by Firestore REST for rule-permitted requests (so a key restriction cannot protect it)
report('T8a request with a made-up API key is still served (key not enforced)', [200], call('GET', f'{BASE}/groups/{G}/games?key=AIzaBOGUS&pageSize=1'))
report('T8b request with no key and no referrer is still served', [200], call('GET', f'{BASE}/groups/{G}/games?pageSize=1', referer=None))
report('T8c group id with an invalid character is denied (22 chars)', [403], commit_create('c-' + run, good_fields(), group='SPIKE.test0000000000001'))
report('T8d too short game id is denied', [403], commit_create('x', good_fields()))
# T9 CORS preflight and response headers
st, txt, hdr, dt = call('OPTIONS', f'{BASE}:commit?key={KEY}', origin='https://josefjukldev.github.io',
    headers={'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type'}, referer=None)
low = {k.lower(): v for k, v in hdr.items()}
print(f"{'PASS' if st in (200,204) and 'access-control-allow-origin' in low else 'FAIL'} [{st}] T9 CORS preflight: ACAO={low.get('access-control-allow-origin')} methods={low.get('access-control-allow-methods')} headers={low.get('access-control-allow-headers')}")
st, txt, hdr, dt = call('GET', f'{BASE}/groups/{G}/games?key={KEY}&pageSize=1', origin='https://josefjukldev.github.io')
low = {k.lower(): v for k, v in hdr.items()}
print(f"{'PASS' if 'access-control-allow-origin' in low else 'FAIL'} [{st}] T9b CORS on actual response: ACAO={low.get('access-control-allow-origin')}")
# T10 a plain text/plain POST (no preflight) accepted by the API?
st, txt, hdr, dt = call('POST', f'{BASE}/groups/{G}:runQuery?key={KEY}', q, headers={'Content-Type': 'text/plain'})
print(f"[{st}] T10 runQuery with Content-Type text/plain (avoids preflight) -> {short(txt)}")
