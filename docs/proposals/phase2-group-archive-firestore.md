# Phase 2: automatic group archive on Cloud Firestore (free Spark plan)

Status: **implemented** on branch `feat/group-sync` (decision: Firestore). Builds on Phase 1 (`shared-archive.md`). FR-617 deferred.
Facts about quotas below were read from the official pages on 2026-12-05. The first spike has run (results in section 11); what is still open is in section 11b.

## 1. Decision and summary
Players who play together should see the same archive on every phone without anyone sending links. We use **Cloud Firestore on the free Spark plan** as a dumb, encrypted blob store:

- No server code to write or run; access is controlled by a Firestore **rules file**.
- No payment method and no accounts for players. A **group** is a random id plus a random encryption key, handed over in an **invite link**.
- Every archived game is **encrypted on the phone** before upload (AES-256-GCM). Google stores ciphertext only.
- Games are immutable and have unique ids, so syncing is a conflict-free merge by id (the Phase 1 importer does the merge).
- The app stays fully usable offline and without any group. Phase 1 link/file sharing remains as the fallback.

Non-goals: live multi-device scoring, real accounts, a central statistics service (statistics are computed locally from the synced games), editing an archived game on two devices.

## 2. Why Firestore (assessment recap)
| Option | Verdict |
|---|---|
| **Firestore Spark** | **Chosen.** Free, no payment method, no server code, fail-closed quotas, EU region possible, plain REST (no SDK). |
| Apps Script + Google Sheet | Good fallback if the owner wants the data in their own Drive; slower, script to maintain, browser-access behaviour not verified. |
| Cloudflare Worker + KV | Best control, but it is server code the owner has to deploy and keep. Fallback if Google lock-in becomes a problem. |
| Each user's Google Drive | The hidden `appDataFolder` is private to one user and cannot be shared; shared files need Google accounts plus a file picker; sign-in tokens expire. Rejected. |
| Supabase free | Projects are paused after 1 week of inactivity: unsuitable for a game group. Rejected. |

Because the sync code sits behind a small adapter interface (section 4.3), changing the backend later does not touch the rest of the app.

## 3. Verified facts that shape the design
| Fact | Source (read 2026-12-05) |
|---|---|
| Spark plan: "No payment method needed" | firebase.google.com/pricing |
| Firestore no-cost quota: 1 GiB stored, 10 GiB/month egress, 20K writes/day, 50K reads/day, 20K deletes/day | firebase.google.com/pricing |
| Over quota the calls fail (fail-closed on Spark), nothing is billed | follows from "no payment method"; confirm in spike |
| Google OAuth consent screens in *Testing* status: max 100 test users, grants expire after 7 days; *In production* with non-sensitive scopes shows no unverified-app warning | support.google.com/cloud/answer/15549945 |
| Drive `appDataFolder` is accessible only by the app that created the data and hidden from other apps (so not shareable) | developers.google.com/drive/api/guides/appdata |
| Cloudflare Workers Free 100K requests/day, 10 ms CPU; KV Free 1,000 writes/day, 100K reads/day, 1 GB; Supabase Free pauses after 1 week of inactivity | cloudflare and supabase docs |

## 4. Architecture
### 4.1 Group, invite link, keys
- `groupId`: 128 random bits, base64url (22 characters). It is the capability to find the group's data.
- `K`: 256 random bits, base64url. Encrypts everything. It never leaves the devices except inside the invite link.
- **Invite link**: `https://<app>/#/join/<groupId>.<K>?n=<group name>`. Everything after `#` is never sent to a server or logged by the host.
- Anyone holding the invite can read and add games (not change or delete them). If it leaks, create a new group and re-invite (section 7).
- Local table `groups` (IndexedDB): `{ id, name, key, createdAt, joinedAt, cursor, syncedIds[], autoShare, includePlace }`. The key is stored raw so any member can re-share the invite; this is the same trust model as the link itself (documented in the privacy note).
- Up to 3 groups per device in v1.

### 4.2 Data layout in Firestore (project `farkle-<random>`, EU region)
```
groups/{groupId}/games/{gameId}      { v: 1, iv: <16 chars>, ct: <base64url>, createdAt: <server time> }
groups/{groupId}/removed/{gameId}    { v: 1, iv, ct, createdAt }   // optional "remove for everyone", see 4.6
```
- `gameId` is the game's UUID (reveals nothing). Documents are **create-only**: rules deny update and delete, which enforces immutability in the database itself.
- `ct` = AES-256-GCM( deflate( compact bundle JSON ) ) with a fresh random 96-bit IV per document. The additional authenticated data is `v|groupId|gameId`, so a document cannot be moved to another group or id without failing decryption.
- The plaintext is the Phase 1 **compact bundle** (game, review, turns without steps; place name only if the group's `includePlace` is on; never coordinates). Typical size 3-7 KB; the rules cap a document at 30 KB.
- Visible to Google or anyone with the group id but not the key: group id, number of documents, timestamps, sizes, and IP addresses in Google's logs.

### 4.3 Client modules (`src/sync/`)
```
adapter.ts        interface SyncAdapter { push(gameId, blob): Promise<'created'|'exists'>; pull(since): Promise<Blob[]>; }
firestoreRest.ts  the adapter: Firestore REST v1 (no SDK, about 3 KB of code)
crypto.ts         WebCrypto: generateGroup(), encryptGame(), decryptGame(), AAD binding
groups.ts         group table, invite link build/parse, cursor and syncedIds bookkeeping
engine.ts         syncGroup(group): push unsynced, pull new, merge, report; pure and adapter-injected
```
- **Push**: `documents:commit` with an `update` write, `currentDocument: { exists: false }` and a server-time transform for `createdAt`. A second push of the same game returns "already exists", which counts as success (idempotent).
- **Pull**: `runQuery` on collection `games` of the group: `where createdAt > cursor`, `orderBy createdAt`, page size 50. The cursor is the newest `createdAt` seen minus a 10-minute overlap; duplicates are harmless because merging is by id.
- **Merge**: decrypt, validate with the Phase 1 sanitiser (`inspectBundle`/`importBundle` logic, shared code), add games whose id is missing, set `origin = { deviceId, importedAt, groupId }`. Never overwrites.
- The adapter is a plain interface so unit tests use an in-memory adapter and a later move to Cloudflare or Apps Script changes one file.

### 4.4 Draft security rules (to be tested in the spike)
```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    match /groups/{gid}/games/{gameId} {
      allow get, list: if true;
      allow create: if gid.matches('[A-Za-z0-9_-]{22}') && gameId.matches('[A-Za-z0-9-]{8,40}')
        && request.resource.data.keys().hasOnly(['v', 'iv', 'ct', 'createdAt'])
        && request.resource.data.v == 1
        && request.resource.data.iv is string && request.resource.data.iv.size() == 16
        && request.resource.data.ct is string && request.resource.data.ct.size() <= 60000
        && request.resource.data.createdAt == request.time;
      allow update, delete: if false;
    }
    match /groups/{gid}/removed/{gameId} { /* same shape, ct <= 2000 */ }
    // everything else, including listing /groups, is denied by default
  }
}
```
**The API key does not protect Firestore here.** The spike showed that Firestore's REST API serves rule-permitted requests with a made-up key or with no key at all (section 11). So the app does not need to send a key, and protection rests on three things only: encryption (confidentiality), create-only rules with strict id and size checks (integrity), and the free quota failing closed (cost).

### 4.5 When syncing runs
App start, after archiving a game, when the app returns to the foreground or the phone goes back online, and every 5 minutes while open. Each pull that finds nothing costs one read, so a device uses well under 300 reads per hour even if polling all day.
Offline: nothing blocks; `syncedIds` is the queue, so unsent games go out later.

### 4.6 Removing games
v1: **Delete stays local** (it is already so). Optional v1.1: "Remove for everyone" writes a `removed/{gameId}` document; other devices hide the game after confirmation. Real deletion of stored documents is done by the project owner in the Firebase console.

## 5. User experience
Settings > **Group archive** (and a prompt after archiving when the user has a group):
1. **Create group**: name, switches "Share every archived game automatically" (default **on** for the creator) and "Include place name" (default **off**), then the invite link via the share sheet or copy.
2. **Join**: open the invite link. A screen shows the group name and what joining means ("Games you share become readable by everyone with this invite"). Confirm, then the first pull runs. A second question, "Also share your N archived games with this group?", defaults to **No**.
3. **Group status**: last sync, number of games received, **Sync now**, **Invite again**, **Leave group** (stops syncing and deletes the key from this phone; remote data stays), **New group (if the invite leaked)**.
4. A toast "2 new games from Friday group" after a sync; imported games carry the existing "shared with you" label plus the group name.
All new screens follow the fit-to-screen rule, Czech and English, accessibility checks.

## 6. Requirements (to be merged into `02_functional_requirements.md` when work starts)
| ID | Requirement | Pri |
|---|---|---|
| FR-610 | Create a group: random id and key, invite link; per-group options auto-share (default on for the creator) and include place name (default off). | M |
| FR-611 | Join a group from an invite link with a confirmation screen; sharing existing games is a separate question, default no. | M |
| FR-612 | Archived games of a group with auto-share are encrypted on the device and uploaded create-only; coordinates never; place name only if enabled. | M |
| FR-613 | New games from the group are pulled, decrypted, validated and merged by id without overwriting; the user is told how many arrived. | M |
| FR-614 | Sync runs on start, after archiving, on foreground/online and every 5 minutes while open; it never blocks the UI; failures retry silently and show a status. | M |
| FR-615 | Group status screen with Sync now, Invite again, Leave group, New group. | M |
| FR-616 | Without a group the app makes no network calls to Firestore. Network access to Firestore is opt-in. | M |
| FR-617 | Remove for everyone via a tombstone document. | C |

Data model additions: table `groups`; `Game.origin.groupId`; `Settings.groupDefaults`. Project rule changes needed: see section 9.

## 7. Security and privacy
| Risk | Effect | Mitigation |
|---|---|---|
| Invite link leaks | A stranger can read (decrypt) and add games | Create a new group and re-invite; the old data stays but new games go to the new group |
| Anyone who knows the project id (it is in the public app code) floods writes into any group id | Fills storage (1 GiB) or exhausts the daily 20K writes: an availability problem for the free quota, **not** a data leak or tamper risk | Strict id and 30 KB size checks, create-only rules; Spark fails closed (no bill); the app keeps working offline and Phase 1 sharing remains; the owner watches the Usage tab and can clear junk in the console; **App Check** (attestation) and Firebase anonymous sign-in are hardening options, not verified here |
| Google reads the data | Cannot: only ciphertext | Client-side AES-GCM; key only in the invite link fragment |
| Metadata | Group id, timestamps, sizes, IPs | Stated in the in-app privacy note |
| Key stored on the phone | Anyone with the unlocked phone can read the key | Same as the archive itself; stated in the note |
| GDPR (users in the EU) | Google is a processor of encrypted data | Choose an EU region; privacy note; get legal advice before a public launch |

## 8. Cost and quota model
Per game: 1 write. Per device per sync: 1 query (min 1 read) plus 1 read per new game. A group of 8 players with 3 games a week and the app open 2 hours a week: about 3 writes and a few hundred reads a week against 20K writes and 50K reads **per day**. Storage at about 6 KB per game: 1 GiB holds roughly 170,000 games. One project can host thousands of groups before the free quota matters. If the app ever outgrows it, Blaze (pay as you go) is the upgrade path and the adapter allows a move to another backend.

## 9. Changes this brings to the project rules
- `CLAUDE.md` non-negotiable 2 ("no server, no third-party network calls at runtime") must be amended to: *"No server of our own. The only network calls are user-triggered sharing, and, once the user creates or joins a group, encrypted sync with Cloud Firestore."* Not changed yet; **the owner decides**.
- `index.html` Content-Security-Policy: `connect-src 'self' https://firestore.googleapis.com`.
- `07_architecture_and_tech.md`: add `src/sync/`; `01_product_overview.md`: scope note; `04_data_model_and_storage.md`: `groups` table (Dexie version 2 with a tested migration).

## 10. Implementation plan
| Step | Content | Size |
|---|---|---|
| **2a Spike** (done 2026-12-05, see section 11) | Owner creates the Firebase project (below). Prove from a browser page on the real app address: unauthenticated REST create with `exists:false` and server time, `runQuery` with cursor, the draft rules in the Firebase emulator and in production, referrer-restricted key, behaviour over quota, TTL option | S |
| 2b Core | `crypto.ts`, `groups.ts`, `adapter.ts`, in-memory adapter, `engine.ts` with unit tests (round trip, tamper and AAD failure, idempotent push, cursor overlap, merge by id) | M |
| 2c Firestore adapter | REST adapter, rules file in the repo (`firebase/firestore.rules`), contract tests run against the emulator in CI | M |
| 2d UX | Create/join/status screens, prompt after archiving, i18n, fit and axe tests | M |
| 2e Hardening | Offline queue behaviour, error states (quota, key mismatch, unreachable), privacy note, docs | S |
| Tests | Two-browser e2e with a small local fake of the REST subset; real-project smoke test by hand | M |

**Owner tasks (cannot be done by me, ~15 minutes, a Google account is enough):** create a Firebase project on the Spark plan; add Firestore in an EU location in production mode; publish the rules file; create a web API key and restrict it to the app address and the Firestore API; send me `projectId` and the API key (public values, not secrets). I will supply a click-by-click checklist.

Acceptance: a game archived on phone A appears on phone B within about 5 minutes (or immediately on "Sync now") without anyone sending a link; the same game is never added twice; the server only ever holds ciphertext; no Firestore request is made before a group exists; works offline and recovers; fit-to-screen and accessibility checks stay green.

## 11. Spike results (2026-12-05, real project `dices-with-friends`, EU)
Run with `firebase/spike.py` against the live project, sending the app's address as referrer.
| Check | Result |
|---|---|
| Rules compile and are live; unauthenticated REST with only the public API key works | **Pass** |
| Create with `commit`, precondition `exists: false` and server-time transform | **Pass** (about 0.6 s) |
| Creating the same id again | **Pass**: `409 ALREADY_EXISTS` (so a retry is a harmless no-op) |
| Overwrite and delete of an existing document | **Pass**: `403 PERMISSION_DENIED` (create-only works) |
| Oversized ciphertext (over 30,000), extra field, wrong IV length, wrong version, client-supplied time, wrong group id length | **Pass**: all `403` |
| `runQuery` with `createdAt > cursor`, ordered, paged | **Pass** (returns the stored document with the server timestamp) |
| Listing `/groups` (all groups) | **Pass**: `403` |
| Browser access (CORS): preflight and responses echo the caller's origin, allow `content-type`; also for `localhost` | **Pass** |
| API key restriction (referrer) | **Has no effect on Firestore REST.** After the owner restricted the key correctly (referrers and APIs), a request with a made-up key, with no key, and with a foreign referrer were all served (200). The key is not needed or checked for rule-permitted calls. The app will not use it |
| Rules v2 (strict group and game id formats, 30 KB cap) | Published and rechecked in the follow-up run (see section 11c) |

Notes: round trips take 0.4 to 0.8 s from the test container. One test document remains (`groups/SPIKEtest0000000000001/games/spike-...`); the rules forbid deleting it from the app, so remove it in the console (Firestore > Data).

## 11b. Still open
- Hardening against quota flooding: App Check or anonymous sign-in (not verified; decide after the sync works).
- Behaviour when the daily quota is exceeded (not exercised; expected: errors and no billing on Spark).
- Whether TTL policies are available on the free plan (console check).
- A test from a real browser page (the two-browser end-to-end test in phase 2b covers it).
- Whether Firebase Hosting should serve the app at one stable address (owner decision 5).

## 11c. Rules v2 recheck
Rules v2 are live. The spike was rerun on 2026-12-05 and all checks pass, including the new ones: a group id with an invalid character and a too short game id are refused (403), and a 30,001 character ciphertext is refused. A live test of the real sync code (`npm run test:live`) also passes: phone A uploads, phone B receives and decrypts the game, a second sync changes nothing, a repeated push is a no-op, a stranger's key reads nothing, invalid ids are denied.

## 12. Decisions still needed
1. Approve amending non-negotiable 2 as in section 9.
2. Which Google account owns the Firebase project, and which EU region (for example `eur3` multi-region or a single `europe-west` location).
3. Defaults: creator's auto-share on, place name off, "also share my existing games" no. OK?
4. Maximum groups per device (proposed 3) and whether "Remove for everyone" (FR-617) is wanted at launch.
5. Do you want the app moved to a single stable address (Firebase Hosting or similar) as part of this phase?
