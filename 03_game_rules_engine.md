# 03 — Game Rules and Scoring Engine

Authoritative description of the rules the engine implements. The engine is a pure TypeScript module (`src/engine`).

## 1. Equipment and objective
Six six-sided dice, thrown physically. The app records outcomes. Players take turns in a fixed order, collecting points by setting aside scoring dice. The winner is the player with the highest banked score when the game ends (target reached and final round played, or time over).

## 2. Scoring (default preset "House rules (note)")
Source: handwritten note, confirmed by the owner. N-of-a-kind is a linear multiplier of the triple: value = triple x (count − 2).

| Combination | Points |
|-------------|--------|
| Single 1 | 100 |
| Single 5 | 50 |
| Three 2s | 200 |
| Three 3s | 300 |
| Three 4s | 400 |
| Three 5s | 500 |
| Three 6s | 600 |
| Three 1s | 1000 |
| Four 1s | 2000 |
| Five 1s | 3000 (triple x 3) |
| Six 1s | 4000 (triple x 4) |
| Four / five / six of a kind, faces 2–6 | Triple value x 2 / x 3 / x 4 (e.g. 2s: 400 / 600 / 800) |
| Straight 1-2-3-4-5-6 (all six dice) | 2000 |
| Minimum to bank | 350 |

### Preset "Classic Farkle" (alternative)
Single 1 = 100, single 5 = 50, triples = face x 100 (triple 1 = 1000), four/five/six of a kind = triple x 2 / x 4 / x 8 (`nOfKindMode = 'doubling'`), straight = 1500, minimum to bank = 300 on every turn (`firstEntryMin = null`), `bankRestriction = 'anytime'`, hot dice on, final round `oneMoreTurnEach`. Users can edit any value.

### Preset "Custom"
Copy of the last used preset, fully editable.

## 3. RuleSet schema
```ts
export interface RuleSet {
  id: string;
  name: string;
  single1: number;                // 100
  single5: number;                // 50
  tripleBase: Record<1|2|3|4|5|6, number>; // {1:1000,2:200,3:300,4:400,5:500,6:600}
  nOfKindMode: 'multiplier' | 'doubling' | 'table' | 'off'; // for 4,5,6 of a kind; house default 'multiplier'
  nOfKindTable?: Record<1|2|3|4|5|6, { four: number; five: number; six: number }>; // used if 'table'
  straight: number | null;        // 2000 (house rules), null = disabled
  minBank: number;                // 350
  firstEntryMin: number | null;   // null = same as minBank
  hotDice: boolean;               // true
  bankRestriction: 'anytime' | 'exactlyTwoOrHot' | 'atMostTwoOrHot'; // house default 'atMostTwoOrHot'
  bustPenalty: { afterConsecutive: number; points: number } | null; // null
  endMode: 'target' | 'time';
  targetScore: number;            // used if target
  finalRound: 'equalTurns' | 'oneMoreTurnEach' | 'none'; // default 'oneMoreTurnEach'
  timeFinish: 'finishTurn' | 'immediate'; // default 'finishTurn'
  allowManualMultiplesOf: number; // 50
  manualMax: number;              // 20000, upper bound of one manual step
}
```
`endMode`, `targetScore` and time limit are set per game at creation but stored in the game's snapshot.

## 4. Scoring function
Input: a multiset of kept dice, as face counts `counts[1..6]`, and a RuleSet. Output: `{ points, diceUsed, valid, reason? }`.

A selection is **valid** only if every die in it contributes to points (no dead dice). Rules:
1. If `counts` is exactly one each of 1–6 and `straight != null`: points = `straight`, diceUsed = 6.
2. For each face f with count c:
   - c >= 3: triple value `tripleBase[f]`; for c = 4, 5, 6 apply `nOfKindMode`:
     - `multiplier`: value = triple x (c − 2), so 4 dice x2, 5 dice x3, 6 dice x4
     - `doubling`: value = triple x 2^(c − 3), so x2, x4, x8
     - `table`: value from `nOfKindTable`
     - `off`: only the triple counts; each extra die beyond three is scored as a single (`single1` / `single5`). For faces 2, 3, 4 and 6 any count above 3 is invalid (dead dice). Examples: `1:4` = 1000 + 100 = 1100; `5:4` = 500 + 50 = 550; `4:4` = invalid.
   - c < 3: only faces 1 and 5 score: `c x single1` or `c x single5`; other faces with c < 3 are invalid (dead dice).
3. points = sum over faces; diceUsed = total dice in the selection.
4. Each face is evaluated on its own count; there is no mixing across faces beyond summing (e.g. `1:4, 5:2` in `multiplier` mode = 2000 + 100 = 2100).
5. A step is one *set-aside*. Two triples of the same face in one throw are impossible; a selection is always a single throw's scoring dice.

### Pseudocode
```ts
export function scoreSelection(counts: Counts, r: RuleSet): ScoreResult {
  const total = sum(counts);
  if (total === 0 || total > 6) return invalid('empty-or-too-many');
  if (r.straight != null && counts.every(c => c === 1)) return ok(r.straight, 6);
  let points = 0;
  for (const f of [1,2,3,4,5,6]) {
    const c = counts[f];
    if (c === 0) continue;
    if (c >= 3) {
      points += nOfKind(f, c, r);   // returns null if mode 'off' and f not 1/5
      continue;
    }
    if (f === 1) points += c * r.single1;
    else if (f === 5) points += c * r.single5;
    else return invalid(`dead-die-${f}`);
  }
  return ok(points, total);
}
```

## 5. Turn state machine
```
          start
            │
        [AwaitingStep]  (diceRemaining = 6 initially)
          │        │
   add step      bust
          │        │
      [HasPoints]  └──► [TurnEnded: bust, total=0, penalty?]
        │   │   │
 rollAgain  bank  (auto) hotDice
        │     │      │
   [AwaitingStep]  [TurnEnded: banked]   diceRemaining := 6
```
State: `{ steps: Step[], turnTotal, diceRemaining, canBank, requiredMin, hotDicePending }`.

Events: `ADD_STEP(step)`, `ROLL_AGAIN`, `BANK`, `BUST`, `UNDO`, `FORCE_HOT_DICE`.

Rules:
- `ADD_STEP` with known dice: `diceRemaining -= diceUsed`. If it becomes 0 and `hotDice` is true → `diceRemaining = 6`, set `hotDicePending = true` (banner).
- Step with unknown dice (manual): diceRemaining unchanged and `diceKnown = false`; hot-dice tracking becomes manual for the rest of the turn.
- `bankWindowOpen`: `anytime` → always; `exactlyTwoOrHot` → `diceRemaining === 2` or `hotDicePending`; `atMostTwoOrHot` → `diceRemaining <= 2` or `hotDicePending`. With unknown-dice manual steps the window is treated as open and the UI asks the player to confirm the dice left.
- `canBank = turnTotal >= requiredMin && bankWindowOpen`.
- `requiredMin = firstEntryMin ?? minBank` if the player's banked score is 0 and `firstEntryMin` set, else `minBank`.
- `BANK` is rejected by the engine if `!canBank`.
- `BUST`: turn total = 0. Increment `consecutiveBusts`. If `bustPenalty` is set and `consecutiveBusts` equals `afterConsecutive`, subtract `points` from the banked score (not below 0) and reset the counter. A successful bank resets the counter.
- `bankRestriction` (note rule "2 kostky end"): a player cannot bank mid-turn with 3 or more dice left (2, 1 or hot dice is fine). Roll again is always allowed; a throw with no scoring dice is a bust. After hot dice (all six scored) the player chooses: bank, or throw all 6 again. `hotDicePending` clears when the next step is added.
- Hot dice and minimum: hot dice does not bypass the minimum; the player may keep rolling after hot dice. `consecutiveBusts` is tracked per player.
- `UNDO`: pops the last step and restores diceRemaining; engine stores the previous state in a stack.

## 6. Game state machine
```
[Setup] → [InProgress] → [FinalRound] (target mode, optional) → [Finished] → [Archived | Forgotten]
                  └───────────── time over / manual end ──────────────┘
```
Game state: `{ status, currentPlayerIndex, roundNumber, scores[playerId], turns[], finalRoundTriggeredBy?, finalRoundRemaining: playerId[] }`.

### Target mode
- When a BANK causes `score >= targetScore`:
  - `finalRound = 'none'` → game finishes immediately.
  - `'oneMoreTurnEach'` → every other player takes exactly one more turn after the triggering player, in order; then the game finishes.
  - `'equalTurns'` → players who have fewer turns than the triggering player take turns until everyone has equal turns (so every seat finishes the same round; if the trigger is the last seat, the game finishes immediately).
  - Difference: with `oneMoreTurnEach` every other player plays exactly one turn after the trigger, in seat order (seats after the trigger finish the current round; seats before it play one extra turn). With `equalTurns` only the seats after the trigger play, so everyone ends with the same number of turns.
  - Double trigger: if another player reaches the target during the final round, nothing changes (the final round list is not extended, no one gets additional turns). Only the first trigger is recorded in `finalRoundTriggeredBy`.
- During the final round, any player may exceed the leader; ranking uses final banked scores.
- Busting during the final round simply scores 0 for that turn.

### Time mode
- Timer is stored as `{ limitMs, elapsedMs, running, lastResumeAt }`; the remaining time is derived from timestamps so it is accurate after app reload.
- At zero: `timeFinish = 'finishTurn'` → the active turn completes (bank or bust) and then the game ends; the app shows "Time is up – finish this turn". `'immediate'` → the unbanked turn is discarded.
- Rounds need not be equal in time mode; ranking is by banked score.

### Ranking
Sort by score descending. Equal scores share a rank (1, 1, 3). Secondary info shown, not used for rank: fewer turns, fewer busts, best turn.

## 7. Validation
- Manual step: integer, multiple of `allowManualMultiplesOf`, between `allowManualMultiplesOf` and `manualMax` (defaults 50 and 20 000).
- Quick-pick step values are always derived from the active RuleSet and must pass `scoreSelection`.
- RuleSet validation: all values non-negative integers (multiples of 50), `minBank` between 0 and 2 000, `targetScore` ≥ 1 000 and ≥ `minBank`, `manualMax` ≥ `allowManualMultiplesOf`, `bustPenalty.afterConsecutive` ≥ 2, time limit 1–240 min.

## 8. Quick-pick catalogue (generated from RuleSet)
Order on screen (primary row first): `1`, `5`, `1+5`, `2×1`, `2×5`, `3×2`, `3×3`, `3×4`, `3×5`, `3×6`, `3×1`, `4×1`, `Straight`, `Other…` (opens picker or manual). Each quick pick carries its `counts` so diceUsed is known. A counter modifier "x2/x3" lets the user add the same quick pick repeatedly (for example two separate singles of 5 is handled by tapping `5` twice).

## 9. Worked examples (use as unit tests)
| # | Selection (face:count) | Expected points | Dice used | Valid |
|---|------------------------|-----------------|-----------|-------|
| 1 | 1:1 | 100 | 1 | yes |
| 2 | 5:2 | 100 | 2 | yes |
| 3 | 1:1, 5:1 | 150 | 2 | yes |
| 4 | 2:3 | 200 | 3 | yes |
| 5 | 6:3 | 600 | 3 | yes |
| 6 | 1:3 | 1000 | 3 | yes |
| 7 | 1:4 | 2000 | 4 | yes |
| 8 | 4:4 (mode multiplier) | 800 | 4 | yes |
| 9 | 3:3, 5:3 | 800 | 6 | yes |
| 10 | 1:1,2:1,3:1,4:1,5:1,6:1 | 1000 | 6 | yes |
| 11 | 2:2 | — | — | no (dead dice) |
| 12 | 1:1, 2:1 | — | — | no (dead die 2) |
| 13 | 5:3 (mode off, 3 fives) | 500 | 3 | yes |
| 14 | 1:6 (mode multiplier) | 4000 | 6 | yes |
| 14b | 1:6 (mode doubling) | 8000 | 6 | yes |
| 14c | 2:5 (mode multiplier) | 600 | 5 | yes |
| 15 | 0 dice | — | — | no |
| 16 | 1:4 (mode off) | 1100 | 4 | yes |
| 17 | 4:4 (mode off) | — | — | no (dead die 4) |
| 18 | 1:4, 5:2 (mode multiplier) | 2100 | 6 | yes |
| 19 | 2:6 (mode multiplier) | 800 | 6 | yes |
| 20 | 7 dice total | — | — | no (too many) |

Turn examples (House rules: min 350, `atMostTwoOrHot`):
- Steps 3×4 (400, 3 dice) → 1 (100, 1 die) = 500, 2 dice left → Bank allowed → score += 500.
- Steps 1 (100) → 5 (50) → 3×2 (200) = 350, 1 die left → Bank allowed.
- Steps 3×4 (400, 3 dice) = 400, 3 dice left → Bank blocked ("Bank needs 2 or fewer dice left, or hot dice"); Roll again allowed.
- Steps 3×2 (200) → 1 (100) = 300, 2 dice left → Bank blocked ("50 missing").
- Steps 3×1 (1000, 3 dice), 3×5 (500, 3 dice) → hot dice banner, dice remaining = 6, turn total 1500 → choose Bank or throw all 6 again.
- Bust after steps totalling 600 → turn total 0, score unchanged.
