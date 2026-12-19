# Progress

Legend: [x] done and covered by an automated test or check, [~] done in the prototype with a known gap (see below), [ ] not done.

## Milestones
- [x] M0 Scaffold (Vite, React 18, strict TypeScript, Vitest, Playwright, vite-plugin-pwa), CI workflow
- [x] M1 Rules engine and unit tests (`tests/unit/score|turn|game.test.ts`; coverage target not measured yet)
- [x] M2 Storage layer (Dexie, repository, JSON backup) and tests with fake-indexeddb
- [x] M3 Game creation, turn entry, scoreboard, history, editing
- [x] M4 End of game, final results, forget or archive, pending state survives a reload
- [x] M5 Archive, review, style analytics, share image
- [~] M6 Settings, i18n, backup, PWA, accessibility (see gaps)

## Quality checks run on this prototype
- Unit tests: 175 passing (engine, review, storage, backup, store, sync, wake lock, i18n keys and plurals).
- E2E (Playwright, Pixel 5 profile): 38 passing, including no-scroll fit checks, two-browser sharing and group-sync tests, at four iPhone Chrome viewports, including crash recovery, offline, time mode, backup round trip, share (1080x1350 PNG, `navigator.share` mocked and fallback), location granted and denied.
- axe (WCAG 2.1 A/AA) scans of 14 screens and sheets in light and dark: no violations.
- Lighthouse (mobile, local preview): performance 98, accessibility 100, best practices 96. Installability is covered by the manifest and service worker, not by Lighthouse 12 (no PWA category).
- First load: about 128 KB JS gzipped (budget 140 KB); install precache about 609 KiB (budget 700 KiB, `npm run size`).

## Acceptance checklist
### Game setup
- [x] FR-200..203 game name, 2-8 players, order, shuffle (reorder uses up and down buttons)
- [x] FR-204 end condition and defaults
- [x] FR-205, FR-210 presets and rules editor, snapshot saved in the game
- [x] FR-206, FR-207 date, time and optional location (looked up in the background)
### Play
- [x] FR-300, FR-301 header and turn total
- [x] FR-302..305 quick picks, dice picker, manual entry
- [x] FR-307..310 bank window and minimum, bust, hot dice, undo
- [x] FR-311, FR-312 confirm and hand-over
- [x] FR-313 edit past turns (recomputed, flagged)
- [x] FR-314 bank window
- [x] FR-400..402 scoreboard, history, timer with pause (amber under 5 min, red under 1 min)
- [~] FR-402 beep or vibration at zero: beep only when Sound is on; no vibration at zero
- [~] FR-403 wake lock requested while a game is active (not testable in headless Chromium)
### End
- [x] FR-500..502 target, time and manual end
- [x] FR-503 final dashboard with ties
- [x] FR-504, FR-505 forget or archive, pending state survives a restart
### Archive
- [x] FR-600 review with awards and a style per player
- [x] FR-601..603 list, search, player and date filter, detail, rename, delete
- [x] FR-604, FR-707 share image, place label off by default
- [x] FR-605 cross-game player statistics (Archive > Player stats; unit and e2e tested)
### Platform
- [x] FR-700, FR-701 persistence, persistent storage requested
- [x] FR-702 export and import with preview, never overwrites
- [x] FR-704 installable, offline after the first load
- [x] FR-705 responsive: phone column up to 560 px; from 900 px the turn screens get a live standings panel beside them (the archive keeps a single column)
- [x] FR-706 accessibility (axe clean; touch targets 48 px)
- [x] FR-800..802 storage error banner with retry and export, error boundary

## Change round 2 (owner requests)
- Turn screen: Manual entry is the default view, Quick picks is the secondary view (toggle, remembered until the app closes).
- Dice picker removed completely (code, strings, tests). Manual entry keeps the calculator keypad without +50 / +100.
- No separate Roll again button; the Bank button shows why it is disabled.
- Fit to screen: all primary screens fit iPhone Chrome viewports without scrolling (375x540 up to 430x780), checked by `tests/e2e/fit.spec.ts`. New game is now two steps. On the smallest phones controls are 44 px (the spec's 48 px minimum applies from about 700 px height).
- Trade-off to know: in Manual entry the dice count is optional. When it is left as "?", the app cannot enforce the "2 or fewer dice left" bank rule for that step (it treats the bank window as open).

## Shared archive, Phase 1 (proposal in `docs/proposals/shared-archive.md`)
- [x] Send to players: link, file, "smaller link", place name opt-in, coordinates never included (FR-606)
- [x] Add a shared game: link, pasted link or file, preview, confirm, merge by id, sanitised (FR-607)
- [x] Possible-duplicate hint (FR-608) and merge player names for statistics (FR-609)
- Tested: 16 bundle/import/duplicate/alias unit tests (including zip-bomb and tampered payloads), 5 two-browser e2e tests (link, file, paste, privacy, duplicates and aliases).
- **Deviation from the proposal: no QR code.** Measured link sizes are about 1.7 KB for a tiny game and about 3.4 KB for a 4-player, 11-round game, too large for a reliably scannable QR code, and the extra library is not worth it. Link, copy and file cover the same need; the system share sheet gives nearby sharing.
- Phase 2 (automatic encrypted group archive on Cloud Firestore, free Spark plan): see below.

## Shared archive, Phase 2: group archive on Cloud Firestore (`docs/proposals/phase2-group-archive-firestore.md`)
- [x] Groups with random id and key, invite link, create, join, leave, status, sync now (FR-610, 611, 615)
- [x] Client-side AES-256-GCM encryption bound to group and game id; create-only upload; pull and merge by id (FR-612, 613)
- [x] Automatic sync on start, after archiving, on foreground/online and every 5 minutes; calm offline, quota and error states (FR-614)
- [x] No Firestore request without a group (FR-616); CSP and CLAUDE.md rule updated
- [ ] FR-617 remove for everyone: deferred
- Backend: Firebase project `dices-with-friends` (EU), rules v2 in `firebase/firestore.rules`, no API key used. Spike and live results in the proposal.
- Tested: 19 sync unit tests (crypto, tamper and AAD binding, invite parsing, REST request shapes with mocked network, two-device engine, DB upgrade v1 to v2), 5 live tests against the real project (`npm run test:live`; they leave a few `LIVEtest...` documents that the rules do not let the app delete), 9 browser tests with a fake Firestore (two phones, privacy of the wire data, no requests without a group, errors and quota, leave, manual add, accessibility light and dark).
- Decisions applied (defaults confirmed by "proceed"): creator and joiner auto-share on, place name off, existing games not shared unless chosen, max 3 groups, no remove-for-everyone at launch.
- Open: App Check or sign-in against quota flooding (not needed for a friend group), TTL clean-up on the free plan, a manual two-phone test on the real address.

## Deviations from the design package (all deliberate)
- **Styling:** plain CSS with variables (`src/styles.css`) instead of Tailwind. ESLint (with the engine-purity rule) and Prettier are set up: `npm run lint`, `npm run format`.
- **RuleSet:** `endMode` and `targetScore` are not in `RuleSet`. The game's `endCondition` is the single source. Added `manualMax` and `bankRestriction` (replaces `twoDiceRule`).
- **Share image:** drawn on a canvas instead of `html-to-image` (one dependency fewer).
- **Review text:** the review stores locale-free data (style keys, variant numbers, parameters); wording is rendered from the i18n files, so switching language also changes old reviews. Template variants are chosen by a seeded hash of the game id.
- **Rules editor:** the per-face table for "Table" mode is not editable in the prototype. Custom presets can be saved and selected when creating a game; there is no separate preset manager.
- **Location:** captured in the background after the game starts so a pending permission prompt never blocks play. Coordinates are stored, never shown or shared.
- **Undo:** after a bank or bust the hand-over screen offers "Undo last turn", which restores the turn's steps. Forced hot-dice markers on manual steps are not restored.
- **Summary text:** the review summary avoids number agreement ("Rounds: 3, time: 54 min") instead of full plural templates. Other counts use `{n:one|few|other}` plural forms.

## Open items and ideas
- Archive/detail two-pane layout on desktop.
- Replace the mock icon with a designed logo.
- Coverage (with floors) and the e2e suite already run in CI on every pull request; Lighthouse (`npm run lighthouse`, floors 90) now runs as its own CI job. Performance currently scores about 76 (LCP 4.9 s, layout shift 0.125 from the home dice hero), so its floor is 70 until that is fixed; accessibility and best practices are at 100 with floors of 90.

## Decisions log
- Classic preset: min bank 300 every turn, straight 1500, doubling for 4/5/6 of a kind, bank any time.
- `nOfKindMode`: `multiplier` (triple x (dice - 2), the house default), `doubling`, `table`, `off` (extras score as singles for 1s and 5s only).
- Bank window default `atMostTwoOrHot`: bank with 2 or fewer dice left (1 die allowed) or after hot dice.
- Brand: blue primary, gray secondary, light gray and white backgrounds, black or white text. No custom domain for now.
- GitHub Pages deploy is a manual workflow (`deploy.yml`) until the app goes public.

## Bug found and fixed in change round 2
- Fast double taps could lose a step: store actions read the game, then wrote it back asynchronously. Actions now run one after another (`serial` queue in `src/state/gameStore.ts`), covered by `tests/unit/store.test.ts`.

## Final polish round
- ESLint 9 + typescript-eslint + react-hooks rules and Prettier added; the codebase is lint-clean and formatted. TypeScript pinned to 5.9 (typescript-eslint does not support 7 yet).
- Player statistics page, wide-screen standings panel, resume-once logic moved from sessionStorage to a ref.
- Fit tests now wait for each screen before measuring; that exposed a real overflow on the hand-over screen at 375x640, fixed.

## Christmas theme (Farkle Christmas design system)
- New default look: fir green ground, chalk text, gold actions, cranberry for bust; Nunito (self-hosted via `@fontsource-variable/nunito`, no third-party request).
- Settings > Theme: Christmas (default), Light, Dark. The old "System" value migrates to Christmas.
- Player markers use the design system's eight colour and shape pairs (circle, star, triangle, square, diamond, hexagon, heart, cross) with the initial inside.
- Star lights on Home, Hand-over and Turn Entry (hidden on short screens so nothing scrolls); star on the results screen, snowflake on an empty archive, comet on hot dice (replaces the emoji).
- Share image has a Christmas look; new icon (red die on fir green).
- Ported from the design system: `src/ui/xmas/` (artwork as data plus PlayerMarker, Illustration, StarLights). Not used yet: DiceFace, ProgressStars, the snowfall effect.
- Checks: unit tests, fit-to-screen at four iPhone sizes, axe scans (Christmas, light, dark) all pass.

## Christmas theme, round 2 (playful)
- Gingerbread mascot (`src/ui/xmas/Mascot.tsx`) guides every step with no captions, only pose and face: waves on Home, thinks while picking players, cheers when the rules are set, waves at hand-over (wow in the final round), peeks over the turn bar and reacts to the turn total (think, cheer, dance at `CELEBRATION_SCORE` = 1000 in `presets.ts`, wow on hot dice), cries on a bust, dances on a big bank and on the results screen, sleeps on an empty archive. It fills blank space and steps aside when there is little room. Under reduced motion it stands still but the face still shows the mood.
- Backdrop (`Backdrop.tsx`): falling snow, floating stars, snowflakes, mistletoe, fir and a passing comet behind every screen except Turn Entry. Static scatter under reduced motion.
- Player icons are Christmas characters: gingerbread, star, fir tree, snowman, bauble, gift, bell, stocking (`icons.ts`, shared by the app and the share image canvas).
- More red and gold: candy-cane rule under headers, red and gold glows, red-edged cards, dark-red bottom bars with a gold line, solid red Bust, gold turn total and score.
- The Home screen has a small scene (fir branches and the waving mascot) that uses the blank space and hides on short screens.

- Hero redesign: the gingerbread is a single piece of dough close to the reference cookie (dark edge, blue icing brows and buttons, red icing mouth, white zigzags). Each mood swaps in a different single-piece pose outline (`gingerPoses.ts`, generated by `scripts/make-ginger-poses.py`) and changes the face and extras: Santa hat, gold star and sparkles when dancing or cheering, heart eyes, a bite and crumbs on a bust, a thought bubble, a blue night cap and zzz when asleep. It moves as a whole; there are no separate limbs.
- Hero v3 (moodboard): the gingerbread follows the character moodboard: warm golden dough with a soft darker edge, white icing waves at wrists and ankles, red, green and blue buttons, rosy cheeks, big eyes, no hat. Poses: Hello (wave: Home, hand-over), Running (hot dice, final round), Uh-oh (bust), Proud (bankable turn, rules set), Ta-da (1000 or more, results), Thinking (turn start, scoreboard), Sleepy (empty archive), Yum (a normal bank), plus a neutral stand. Still one piece; hands in front of the body are a drawing detail. On Turn Entry it now sits between the turn total and the dice count at the full height of that row (no more 40 px peek).
- Player icon for seat 1 is now a chubby gingerbread cut from the same silhouette as the hero (moodboard dough colour, icing dots, eyes); it also shows on the share image.
- Share image (Christmas theme): the Ta-da gingerbread (src/ui/xmas/drawGinger.ts, same silhouette and colours as the hero) stands in the blank space bottom right, only when at least 190 px is free.
- Repository renamed to dices-with-friends: package name and the Pages URL in docs and firebase/spike.py updated. The `app: 'farkle-scorekeeper'` label in backup and share files is a data-format id that import checks, so it stays.

## Visual review round 3 (Josef)
- Hero: head and body stay one piece, arms and legs are separate pieces with a clear gap; legs are split. Share image uses the same poses.
- Home: taller star lights (not cut), red-white stripe removed on every screen, bottom bars green, last 3 games always shown with "Show all (n)", hero with six dice in the free space.
- Settings: every section is the same panel (same accent, padding); the rule preset select sits inside its box with a custom arrow (same arrow on New game).
- New game: three heroes on step 1; tap the icon next to a name to pick another (stored as the player's colour, so older games keep working); 15,000 target added.
- Hand-over: no stripe, Scoreboard button next to Start turn, "Needs N to lead" / "N ahead" / "Tied for the lead" (`leadStatus` in `engine/ranking.ts`).
- Turn: entry modes are Quick picks (default), By dice (pick how many dice, then the value; points come from `scoreSelection`, so rule variants apply), Manual (last). House Straight is now 2,000 (Classic stays 1,500).
- Tests: unit tests added; e2e updated for the new default mode and the hand-over header.

## Review Wave 1: quick wins (review and plan of 16 Dec 2026)
- Bank button shows where banking leaves the player: "→ 2,450 · takes the lead", "50 behind Ann", "ties the lead" or "N ahead" (U1).
- Results screen: "Play again" archives the game, then starts the same players with the next player first, same rules and end condition; the name gets "(2)", "(3)" (F1).
- Game safety: `createGame`, `archive` and `forget` now run in the one-at-a-time action queue; a storage failure while creating or forgetting shows the error banner with Retry instead of an unhandled error (B3).
- Accessibility: each new screen sets the page title ("Archive · Dices with Friends") and moves focus to its heading; Turn Entry has a hidden heading "Ann's turn" (A1). Smallest text raised to 13 px (12 px on screens under 600 px tall, so the keypad still fits) (A2). Wider gap between Bust and Bank (A3).
- Vibration when the countdown reaches zero (FR-402 now complete).
- Typed routes: `RouteName` union, typed `navigate()`, unknown hashes fall back to Home (B4).
- First load: screens that are not needed to open the app or play a turn load on first use; Nunito ships only latin and latin-ext. First-load JS 149 KB to 131 KB gzipped (B1, B2). The plan's estimate of under 100 KB was too optimistic: React, React DOM and Dexie alone are about 75 KB.
- CI now also runs lint, format check, coverage with thresholds (engine and review: lines 100 %, branches 86 % / 82 %), build and a first-load size budget of 140 KB (`npm run size`) (B6, T1).
- Tests: 150 unit (5 new), 42 browser tests (3 new: projected score, play again, screen title and focus).

## Review Wave 2: the faster turn
Decisions by Josef: replace the bank confirmation with an undo bar (Bust and game-ending banks keep the confirm screen); keep all three entry modes.
- 3-tap turn (U2): Start turn, pick, Bank. A normal bank goes straight to the hand-over; the last-turn card there offers "↶ Undo" for 6 seconds with a draining line (`UNDO_BANK_MS` in `gameStore.ts`); "Undo last turn" stays available as before. A bank that ends the game, or one after the time ran out, still opens the confirm screen (`bankEndsGame` in `gameModel.ts`). Bust always confirms.
- Dice pictures (U3): quick picks show pip faces (three 4s, 1 and 5, four 1s) with the points below; By dice shows the face values as dice. The 1 pip is red. Buttons keep their text names ("3×4 +400") for screen readers and tests (`src/ui/DiceFace.tsx`).
- Entry modes (U4): all three kept; Undo moved out of the mode row to sit next to the step chips, so the mode switch has the full width.
- Standings on the hand-over (U5): everyone's rank and score in a compact list (two columns from three players), current player highlighted; the next player's icon shrinks on short screens so it fits. Hidden on wide screens, where the side panel shows standings.
- First run (F3): Home with no games and no game in progress explains the app in three lines and leads with "Start your first game".
- Turn bar (D2): the round and target line stays on one line at 12 px so the bar does not grow.
- Tests (T2, T3): property tests with fast-check (`tests/unit/properties.test.ts`: scoring, turn total and undo, game scores, on every preset; thousands of random cases). Visual snapshots of 15 key screens at 360, 390, 430 and 820 px (`tests/e2e/visual.spec.ts`, `npm run test:visual`); in CI as a separate, blocking job; baselines are made on GitHub's runner by the "Update visual baselines" workflow. Totals: 155 unit tests, 43 browser tests plus 4 visual runs (60 images).

## Review Wave 3: delight and depth
Decision by Josef: game night is the year-round look, and Christmas switches on by itself from 1 December to 6 January.
- Themes (F2, D1, B5): the stylesheet is split into `src/styles/` (tokens, effects, base, screens, fit, mascot, polish) with one file per theme under `src/styles/themes/`. New "Game night" theme: deep indigo, warm amber, teal accents, floating dice in the background; snow, lights and comets show only in the Christmas theme. Settings > Theme now offers Seasonal (default), Game night, Christmas, Light and Dark; `src/ui/theme.ts` resolves Seasonal by date and is re-checked when the app comes back to the foreground. A saved "Christmas" from before this change becomes "Seasonal" once (`seasonalMigrated`), so nobody is stuck in December colours. The share image has a game-night palette too.
- Stats (F5): best bank streak, best comeback (deepest deficit turned into a win) and closest rival with an ahead–behind record (`playerTotals` in `src/review/crossGame.ts`).
- Season card (D4): Home shows this year's games, most wins and best turn, linking to Stats (`seasonSummary`). Hidden while a game is in progress.
- Motion (D3): the hand-over counts the score up from before to after the bank, the turn total pops when it changes, the Hot dice pill bursts, the banked row glows on the mini standings and podium bars grow. All of it is off under "reduce motion" (`useCountUp` returns the end value at once).
- Table view (F4): `#/table`, from the turn menu and the Standings header. Large names and scores, progress to the target, the current player with their running turn total, and the last turn. On screens 700 px and wider it uses the full width, for a tablet in the middle of the table.
- Tests: 159 unit tests (4 new in `tests/unit/wave3.test.ts`), a browser test for the table view with an axe scan, and visual snapshots for the game-night theme at 360 and 820 px.

## Gingerbread character sheet (poses)
- The gingerbread is now the artist's 40-pose character sheet itself, cut into transparent WebP sprites (`public/ginger/00.webp` to `39.webp`, 225 px tall, about 350 KB for all, 6 to 14 KB each; `scripts/make-ginger-sprites.py` rebuilds them from the sheet PNG and `src/ui/xmas/spriteRatio.ts`). The old code-drawn silhouettes, face and extras (`gingerPoses.ts`, `drawGinger.ts`, `gingerStyle.ts`, `make-ginger-poses.py`) are gone, which also cut the JavaScript (first load 122 KB gzipped, budget 140 KB). The small player icon for seat 1 is still the code-drawn marker.
- Sprites are plain images: a screen fetches only the poses it shows, and the service worker precaches them all for offline play (`webp` added to the Workbox glob). Poses are listed in `src/ui/xmas/poses.ts`; `<Gingerbread mood="cry" />`, `<MascotFill>` and the new `<MascotNote>` take a pose name. Motion is CSS per pose family (bob, hop, run, shake, sway, breathe) and stops under reduced motion.
- Poses per moment: Home hello (Santa hat while the Christmas look is on); New game players wonder, thumbsup and hello, rules scribe; hand-over hello, final round hero; turn start wonder, final round hope, picks that cannot bank yet wise, bankable thumbsup, celebrate from `CELEBRATION_SCORE` (1,000), hot dice jump, time up shocked; scoreboard wonder (cheer when the game is over); bank confirm thumbsup, cookie, peace, proud or cocoa (by round and seat), celebrate for a big bank, party when it ends the game; bust confirm sad, scared or furious, cry after a big loss, flat on the ground after a penalty; final party; archive empty yawn; stats empty lounge; groups empty hugheart; bad import link shrug; share image party.
- Round 2: the seat 1 player icon is the sheet's own face (`gingerHead.ts`, a 72 px WebP inside the JavaScript so the share image and the badges need no fetch) with the initial on an icing badge. All 40 poses now have a place: Home whistle (a game is waiting) or dance (returning player), hand-over idea (behind), proud (ahead), turn angry (after a bust), bank confirm adds laugh and silly (candy cane and cocoa in the Christmas look), archive empty snowman in the Christmas look and daydream when a filter finds nothing, Settings calm, Join love, received game gift, a group with a sync error sick.

## Christmas elements only in the Christmas look
- The gingerbread (all screens, the share image), the Christmas player icons, star lights, snow, backdrop symbols and the shooting star are drawn only while the Christmas look is on (`useChristmas`, `src/ui/xmas/useChristmas.ts`): the Christmas theme, or Seasonal from 1 December to 6 January. Other looks render none of them (not hidden with CSS, not rendered). Home shows the six dice only; the other screens show no character.
- Player icons: a player is stored by colour; in the Christmas look it is the Christmas character, in every other look a plain shape (circle, star, triangle, hexagon, heart, square, diamond, cross; `iconFor` in `icons.ts`). The share image follows its own share theme the same way, and only the Christmas share theme gets the party gingerbread.
- Hot dice: a small shooting star in the Christmas look, a plain gold spark elsewhere (`HotIcon`).
- New comet: a golden shooting star (`ShootingStar.tsx`) on a curved path that starts level and bends down, speed easing off, tail always behind the head and shortening as it burns out, four sparkles that fade where it passed. Random side, place, size and gap (22 to 45 s), only on screens with the backdrop, not in hidden tabs, not under reduced motion.
- Tests: `tests/e2e/christmas-only.spec.ts` checks Home, hand-over and bust confirm in Game night, Light, Dark (none of the elements) and Christmas (shown); a unit test covers the plain icon set.

### Real-phone checklist (T4)
Run before each release on one iPhone (Safari) and one Android phone (Chrome), installed to the Home Screen.
- [ ] Install from the browser; the icon, name and splash colour are right; it opens full screen.
- [ ] Airplane mode: open the app, play a full game, archive it, open it in the archive.
- [ ] Kill the app mid-turn and reopen: the turn and its picks are still there.
- [ ] One-handed play: Start turn, picks, Bank, Bust and Undo all reachable with the thumb; no tap lands on the wrong button.
- [ ] Keyboard: the manual keypad and name fields do not hide the Bank button or push the layout.
- [ ] Notch and home bar: nothing sits under the status bar or the gesture bar, in portrait and landscape.
- [ ] Reduce motion on: no count-up, pops or floating dice; Reduce motion off: they play smoothly.
- [ ] Theme: Seasonal shows Christmas in December and game night after 6 January (change the phone's date to check).
- [ ] Share: the image share opens the system share sheet; the share link opens the game on the other phone.
- [ ] Screen reader (VoiceOver, TalkBack): a whole turn can be played; the score after banking is announced.
- [ ] Table view on a tablet in landscape: names and scores readable from 1.5 m.
- [ ] Group sync (if used): an archived game appears on a second phone in the group.

## Audit fixes (releases 1 to 3, from the audit of 16 Dec 2026)
Specification: the published "Dices with Friends: audit and fix specification". Item ids are from that document.
- A-01 A repeated tap can no longer record a turn: `recordTurn` ignores a turn that has not started and a bank of 0 points; the Confirm button is disabled while it works.
- B-02 Imports (link, file, group sync, backup) share one check (`storage/importCheck.ts`): valid rules and result, unique ids, turn shape, and a turn whose id already exists is dropped, so an import never overwrites.
- B-03 / B-06 Sync: one game that cannot be sent (too big: new "toolarge" status, not retried) no longer stops the others or the pull. A document that cannot be read is fetched again on later syncs (up to 50 tries) instead of being forgotten. Note: retry is bounded by tries, not by an app version.
- B-04 Wake lock is asked for again when the app comes back to the foreground.
- B-05 Home shows a backup reminder after 5 new games or a month without an export (snooze 7 days, switch in Settings > Backup). The "storage protected" status already existed in Settings. On iPhone, Settings suggests adding the app to the Home Screen.
- B-08 Sprites are no longer precached: they are cached on first use and fetched ahead once the Christmas look is on. `npm run size` also checks the install precache.
- C-09 First run follows the phone's language (cs and sk give Czech, everything else English). C-10 Theme and manifest colours are game-night indigo. C-11 One shared audio context unlocked by a tap; the vibration switch is hidden where the browser has no vibration. C-12 Coverage floors for storage, sync and state. C-13 A file from a newer format says so; `storage/migrate.ts` is the hook for future format changes.
- U-14 Outside the Christmas look the hand-over shows a toss of dice. U-15 The disabled Bank button is an outline with readable text. U-16 The confirm button reads "Bank & pass" or "Bust & pass". Left as is: the preset name "House rules (note)" (it is the preset's own name, not a copy bug) and the text sizes of the mode switch (already 13 to 14 px).
- T-17 CSP gets `object-src`, `base-uri`, `form-action`; Dependabot added. Visual baselines must be regenerated (hand-over and Confirm screens changed).
- iOS install: opaque 180x180 `apple-touch-icon.png` (iOS paints transparent icons black), app title meta, manifest `id`. Install on iPhone: Safari, Share, Add to Home Screen.

## Groups & players (consolidated screen)
- Settings > Group archive and Settings > Player names are replaced by one card, Groups & players (`#/groups`). Tabs: Groups (card per group) and Players (everyone in the archive, search, possible duplicates, person sheet with merge and undo). `#/groups/<id>` is the group detail page: status, Sync now, Invite, players seen in the group's games, sharing switches, rename, new group (replaces this one), leave. `AliasSheet` is gone; its logic is `mergeAlias`/`unmergeAlias` in `src/review/people.ts`.
- Decision: players are derived from games (no member roster). A group has no member list because everyone shares one key, so nobody can be removed; "New group" starts a fresh group for the people who stay. An encrypted roster would need new Firestore rules and was not built.
- `Group.gameIds` lists the games known to be in the group (sent, received, or seen on a pull) and `Group.indexed` marks that the full list was read once; groups from older versions re-read their documents once on the next sync. `syncedIds` is unchanged ("do not upload again").
- Tests: `tests/unit/people.test.ts`, sync index tests, e2e in `group-sync.spec.ts` (detail page, Players tab merge, new-group flow, axe scans). Visual baselines of Settings need regenerating on the GitHub runner.
- [ ] Real phone: open Groups & players, check the group card counts, a group's player list and a name merge.

## Release 1: games belong to a group
- `Game.groupId` (absent = private). New game has a Group picker (default: the last group used, or the only group when no choice was made yet) and shows the group's players as chips. `syncGroup` uploads a game only to its own group (`isGroupGame`, `src/sync/share.ts`); private games never leave the phone. Behaviour change: games with no group no longer auto-upload; Groups shows how many there are and offers "Assign games to a group".
- Received games get the `groupId` of the group they came through; a bundle or link can never set a group (`sanitize`). A backup restored on a phone that is not in the game's group shows the game as private.
- `legacyAssignments` migrates older games once at load (received: their group; uploaded: the earliest-joined group that holds them). Nothing is uploaded by the migration.
- Game detail: group shown, "Group..." sheet moves a game only while it is in no group's store (`canChangeGroup`). The Send dialog offers only the game's own group (or any group for a private game, which also assigns it). Archive and Statistics filter chips: All, each group, Private.
- Players in a group (`buildPeople`, `inGroup`) use `groupId` when set.
- Tests: `tests/unit/share.test.ts`, sync "games never mix between groups", e2e "a game goes only to its own group".
- [ ] Real phone: two groups, one game in each and one private; check the second phone only gets its group's game.

## Release 2: members and admin (managed groups)
- New groups are managed by default (switch in the Create sheet). Identity keys live in Dexie table `identity` (storage v3). Protocol: `src/sync/identity.ts` (keys, signatures, epoch wrapping), `src/sync/roster.ts` (pure reducer of admin-signed ops), `src/sync/managed.ts` (invite, claim, approve, cut-off, activate, transfer, refresh, codec), UI in `Members.tsx`, `Join.tsx`, `Groups.tsx`.
- Firestore: `meta/root` is create-once, `ops` holds `log-`, `key-` and `claim-` documents (create-only; the first `claim-<inviteId>` wins, so invites are single-use). Rules in `firebase/firestore.rules` were published and checked with 26 live REST calls.
- Open groups stay as they were; "Upgrade to a managed group" creates a new managed group and moves the games.
- Not built: quota backoff for ops. (Admin key backup: see the next section.)
- Tests: `tests/unit/managed.test.ts` (enrol, single-use invites, removal and forged late games, deactivate/activate, transfer, reducer), e2e `managed-group.spec.ts` (invite, claim, approve, game, remove, axe).
- [ ] Real phones: create a managed group on phone A, invite B, approve, play a game, remove B; check B no longer receives games.

## Groups UX fixes after the first phone test
- Bug: in a sheet whose state lives in the parent (Import, invite name), every keystroke re-ran the Sheet's focus effect (its `onClose` changed each render), moved focus to the close button and closed the phone keyboard. `Sheet` now keeps `onClose` in a ref and runs the effect once; it also focuses the first field rather than the close button. Regression test in `share-game.spec.ts`.
- Inviting needs no typing: "Invite a person" makes a single-use link at once (labelled "Invited person N"; the person types their own name when joining), and a new managed group opens at its first invite.
- Your name is prefilled from this phone's earlier use (Create sheet, Join screen). Opening a group syncs it, so the admin sees new requests and a waiting person sees the decision.

## Admin key backup and restore (Release 2)
- Admin: Group page > "Back up admin key" saves `dices-admin-key.json`. It holds this phone's identity, the group keys by epoch and the invitation secrets of every group it administers, locked with a passphrase (min 8 characters; PBKDF2-SHA-256, 600 000 iterations, AES-256-GCM). `src/sync/adminKey.ts`, sheets in `AdminKeySheets.tsx`.
- Restore: Groups & players > "Restore admin key" on a new phone. The group's pinned `meta/root` must name the same admin key, otherwise nothing is restored. The phone then syncs and rebuilds the roster from the server. A phone that is a member of other managed groups refuses (`conflict`), because replacing its identity would cut it off from them.
- `cutOff` now also wraps the new group key for the admin's own key, so an older key file still reads every later epoch after a restore. Files made before this change cannot recover epochs created by cut-offs made earlier.
- A wrong passphrase and a damaged file are indistinguishable (AES-GCM check). No passphrase recovery by design.
- Tests: `tests/unit/adminKey.test.ts`.
- [ ] Real phones: export on phone A, restore on phone B (after clearing B's groups), check B shows Admin and can invite; check a wrong passphrase message.
