import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BUILT_IN_PRESETS } from '../../src/engine/presets';
import { scoreSelection } from '../../src/engine/score';
import { addStep, initTurn, turnTotal, undoTurn } from '../../src/engine/turn';
import type { TurnState } from '../../src/engine/turn';
import { applyTurn, currentPlayer, isFinished, newGame } from '../../src/engine/game';
import { quickPicks } from '../../src/engine/quickPicks';
import { countsOf } from '../../src/engine/types';
import type { Face } from '../../src/engine/types';

// Property tests: thousands of random throws, steps and games per run, on every built-in preset.
const preset = fc.constantFrom(...BUILT_IN_PRESETS);
/** A selection of 1 to 6 dice. */
const selection = fc.array(fc.integer({ min: 1, max: 6 }), { minLength: 1, maxLength: 6 }).map((faces) => {
  const c: Partial<Record<Face, number>> = {};
  for (const f of faces as Face[]) c[f] = (c[f] ?? 0) + 1;
  return countsOf(c);
});

describe('scoring properties', () => {
  it('a valid selection scores a positive multiple of 50 and uses exactly the dice selected', () => {
    fc.assert(
      fc.property(preset, selection, (r, counts) => {
        const s = scoreSelection(counts, r);
        if (!s.valid) return;
        const dice = Object.values(counts).reduce((a, b) => a + b, 0);
        expect(s.points).toBeGreaterThan(0);
        expect(s.points % 50).toBe(0);
        expect(s.diceUsed).toBe(dice);
      }),
      { numRuns: 2000 }
    );
  });

  it('adding a scoring die never lowers the score (more dice of a kind are worth at least as much)', () => {
    fc.assert(
      fc.property(preset, fc.constantFrom<Face>(1, 5), fc.integer({ min: 1, max: 5 }), (r, f, n) => {
        const a = scoreSelection(countsOf({ [f]: n }), r);
        const b = scoreSelection(countsOf({ [f]: n + 1 }), r);
        if (a.valid && b.valid) expect(b.points).toBeGreaterThanOrEqual(a.points);
      })
    );
  });

  it('every quick pick matches the scoring function', () => {
    for (const r of BUILT_IN_PRESETS)
      for (const q of quickPicks(r)) {
        const s = scoreSelection(q.counts, r);
        expect(s.valid && s.points).toBe(q.points);
      }
  });
});

describe('turn properties', () => {
  const steps = fc.array(
    fc.record({
      points: fc.integer({ min: 1, max: 40 }).map((x) => x * 50),
      dice: fc.option(fc.integer({ min: 1, max: 6 }), { nil: undefined })
    }),
    { maxLength: 12 }
  );

  it('the turn total is the sum of the accepted steps, and undo walks it back step by step', () => {
    fc.assert(
      fc.property(preset, steps, (r, list) => {
        let s: TurnState = initTurn();
        const totals = [0];
        list.forEach((x, i) => {
          const res = addStep(s, { id: String(i), points: x.points, source: 'manual', diceUsed: x.dice, at: i }, r);
          if (res.ok) {
            s = res.value;
            totals.push(turnTotal(s));
          }
        });
        expect(turnTotal(s)).toBe(s.steps.reduce((a, st) => a + st.points, 0));
        while (s.history.length) {
          expect(turnTotal(s)).toBe(totals.pop());
          s = undoTurn(s);
        }
        expect(turnTotal(s)).toBe(0);
        expect(s.diceRemaining).toBe(6);
      })
    );
  });
});

describe('game properties', () => {
  it('scores always equal the banked totals minus penalties, and never go negative', () => {
    const turns = fc.array(fc.record({ bank: fc.boolean(), total: fc.integer({ min: 0, max: 30 }).map((x) => x * 50) }), {
      maxLength: 60
    });
    fc.assert(
      fc.property(preset, fc.integer({ min: 2, max: 6 }), turns, (r, n, list) => {
        let g = newGame(
          Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'P' + i })),
          r,
          { type: 'target', targetScore: 5000 }
        );
        const expected: Record<string, number> = {};
        for (const t of list) {
          if (isFinished(g)) break;
          const id = currentPlayer(g).id;
          const res = applyTurn(g, { playerId: id, kind: t.bank ? 'banked' : 'bust', total: t.total });
          expected[id] = (expected[id] ?? 0) + (t.bank ? t.total : 0) - res.outcome.penalty;
          g = res.core;
        }
        for (const [id, score] of Object.entries(g.scores)) {
          expect(score).toBe(expected[id] ?? 0);
          expect(score).toBeGreaterThanOrEqual(0);
        }
      }),
      { numRuns: 500 }
    );
  });
});
