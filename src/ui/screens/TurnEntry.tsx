import { useEffect, useMemo, useState } from 'react';
import { ConfirmDialog, PlayerBadge, Segmented, Sheet } from '../components';
import { Illustration } from '../xmas';
import { Gingerbread } from '../xmas/Mascot';
import type { Mood } from '../xmas/Mascot';
import { CELEBRATION_SCORE } from '../../engine/presets';
import { quickPicks } from '../../engine/quickPicks';
import { scoreSelection } from '../../engine/score';
import { countsOf } from '../../engine/types';
import type { Face } from '../../engine/types';
import { bankStatus, turnTotal } from '../../engine/turn';
import { validateManualStep } from '../../engine/validate';
import { useGame } from '../../state/gameStore';
import { haptic } from '../../platform/haptics';
import { useT } from '../../i18n';
import { useFmt } from '../format';
import { leadStatus } from '../../engine/ranking';
import { navigate } from '../router';
import { useRemaining } from '../hooks';
import { Timer, currentOf, toTarget } from './shared';
import { DiceFace, DiceRow } from '../DiceFace';

type Mode = 'quick' | 'dice' | 'manual';
/** Quick picks is the default; the last choice is remembered until the app is closed. */
let lastMode: Mode = 'quick';

export function TurnEntry() {
  const t = useT();
  const f = useFmt();
  const game = useGame((s) => s.game);
  const addStep = useGame((s) => s.addStep);
  const undoStep = useGame((s) => s.undoStep);
  const hotDice = useGame((s) => s.hotDice);
  const endGameNow = useGame((s) => s.endGameNow);
  const quickBank = useGame((s) => s.quickBank);
  const [banking, setBanking] = useState(false);
  const rem = useRemaining(game);
  const [mode, setModeState] = useState<Mode>(lastMode);
  const [sheet, setSheet] = useState<'menu' | 'end' | 'rules' | null>(null);
  const [text, setText] = useState('');
  const [count, setCount] = useState<number | null>(null); // two-step entry: how many dice, then which value
  const [dice, setDice] = useState<number | undefined>(undefined);
  const picks = useMemo(() => (game ? quickPicks(game.rules) : []), [game?.rules]); // eslint-disable-line react-hooks/exhaustive-deps
  const setMode = (m: Mode) => {
    lastMode = m;
    setModeState(m);
    setCount(null);
  };

  useEffect(() => {
    if (!game) navigate('', true);
    else if (game.status === 'finishedPending') navigate('final', true);
    else if (!game.activeTurn?.started) navigate('handover', true);
  }, [game]);
  if (!game?.activeTurn || game.status === 'finishedPending' || !game.activeTurn.started) return null;

  const p = currentOf(game);
  const turn = game.activeTurn.turn;
  const score = game.scores[p.playerId] ?? 0;
  const total = turnTotal(turn);
  const bank = bankStatus(turn, game.rules, score);
  const left = toTarget(game, score);
  const inFinal = game.status === 'finalRound';
  const leaderScore = Math.max(...Object.values(game.scores));
  const timeUp = rem !== null && rem <= 0;
  // the gingerbread reacts to the turn: wondering at the start, a tip while it cannot bank yet, cheering as it grows
  const mood: Mood = timeUp
    ? 'shocked'
    : turn.hotDicePending
      ? 'jump'
      : total >= CELEBRATION_SCORE
        ? 'celebrate'
        : total > 0
          ? bank.canBank
            ? 'thumbsup'
            : 'wise'
          : (game.consecutiveBusts[p.playerId] ?? 0) > 0
            ? 'angry'
            : inFinal
              ? 'hope'
              : 'wonder';

  const add = async (s: Parameters<typeof addStep>[0]) => {
    const ok = await addStep(s);
    if (ok) haptic('tick');
    return ok;
  };

  const value = Number(text || 0);
  const manualOk = validateManualStep(value, game.rules);
  const manualBad = text !== '' && !manualOk;
  const key = (k: string) => setText((x) => (k === '⌫' ? x.slice(0, -1) : (x + k).replace(/^0+(?=\d)/, '').slice(0, 5)));
  const addManual = async () => {
    if (!manualOk) return;
    if (await add({ points: value, source: 'manual', diceUsed: dice })) {
      setText('');
      setDice(undefined);
    }
  };

  const reason = !bank.canBank
    ? turn.steps.length === 0
      ? t('turn.bankEmpty')
      : !bank.minOk
        ? t('turn.bankMissing', { n: bank.missing })
        : t('turn.bankNeeds', { rule: t('turn.chipDice.' + game.rules.bankRestriction) })
    : turn.hotDicePending
      ? t('turn.bankHot')
      : '';
  // where banking now would leave the player: new score and the gap to the best of the others
  const after = score + total;
  const others = game.players.filter((x) => x.playerId !== p.playerId);
  const leader = others.reduce<(typeof others)[number] | undefined>(
    (a, b) => (!a || (game.scores[b.playerId] ?? 0) > (game.scores[a.playerId] ?? 0) ? b : a),
    undefined
  );
  const now = leadStatus(game.scores, p.playerId);
  const then = leadStatus({ ...game.scores, [p.playerId]: after }, p.playerId);
  const standing =
    then.kind === 'behind'
      ? t('turn.bankBehind', { n: f.n(then.points), name: leader?.name ?? '' })
      : then.kind === 'tied'
        ? t('turn.bankTie')
        : now.kind === 'ahead'
          ? t('turn.bankAhead', { n: f.n(then.points) })
          : t('turn.bankLead');
  const projection = bank.canBank && total > 0 ? `→ ${f.n(after)} · ${standing}` : '';
  const shown = turn.steps.slice(-3);
  const hidden = turn.steps.length - shown.length;

  return (
    <div className="screen turn">
      <header className="turn-bar">
        <PlayerBadge name={p.name} seat={p.seat} colour={p.colour} size={40} />
        <span className="who">
          <h1 className="sr-only">{t('turn.title', { name: p.name })}</h1>
          <strong aria-hidden="true">{p.name}</strong>
          <small>
            {t('turn.round', { n: game.round })}
            {left !== null ? ` · ${t('turn.toTarget', { n: f.n(left) })}` : ''}
          </small>
        </span>
        <div className="turn-guide" aria-hidden="true">
          <Gingerbread mood={mood} />
        </div>
        {left === null && <Timer game={game} controls={false} />}
        <span className="score-box">
          <small>{t('turn.score')}</small>
          <strong>{f.n(score)}</strong>
        </span>
        <button type="button" className="icon-btn" aria-label={t('turn.menu')} onClick={() => setSheet('menu')}>
          ≡
        </button>
      </header>

      {(inFinal || timeUp) && (
        <div className="banner banner-warn" role="status">
          {timeUp ? t('turn.timeUp') : t('turn.finalBanner', { n: f.n(leaderScore) })}
        </div>
      )}

      <section className="turn-mid" aria-label={t('turn.total')}>
        <div className="col">
          <span className="eyebrow">{t('turn.total')}</span>
          <strong
            key={total}
            className="turn-total"
            aria-live="polite"
            aria-label={t('turn.aria', { name: p.name, total: f.n(total), dice: turn.diceKnown ? turn.diceRemaining : '?' })}
          >
            {f.n(total)}
          </strong>
        </div>
        <div className="dice-box">
          {turn.hotDicePending ? (
            <span className="hot-pill" role="status">
              <Illustration name="comet" size={30} /> {t('turn.hot')}
            </span>
          ) : (
            <strong>{t('turn.diceLeft', { n: turn.diceKnown ? turn.diceRemaining : '?' })}</strong>
          )}
          <span className="dice-dots" aria-hidden="true">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <i key={i} className={turn.diceKnown && i < turn.diceRemaining ? 'on' : ''} />
            ))}
          </span>
          {!turn.diceKnown && game.rules.hotDice && (
            <button type="button" className="chip hot-btn" onClick={hotDice}>
              <Illustration name="comet" size={26} /> {t('turn.forceHot')}
            </button>
          )}
        </div>
      </section>

      <div className="steps-row">
        <div className="chips" aria-label={t('turn.steps')}>
          {turn.steps.length === 0 && <span className="muted small">{t('turn.noSteps')}</span>}
          {hidden > 0 && <span className="step-chip muted">+{hidden}</span>}
          {shown.map((s) => (
            <span key={s.id} className="step-chip">
              {s.label ? (
                <>
                  {s.label} <small className="muted">+{f.n(s.points)}</small>
                </>
              ) : (
                <>+{f.n(s.points)}</>
              )}
            </span>
          ))}
        </div>
        <button type="button" className="btn btn-outline undo-btn" disabled={turn.history.length === 0} onClick={undoStep}>
          ↶ {t('turn.undo')}
        </button>
      </div>

      <div className="mode-row">
        <Segmented
          value={mode}
          label={t('turn.modeLabel')}
          options={[
            { value: 'quick', label: t('turn.modeQuick') },
            { value: 'dice', label: t('turn.modeDice') },
            { value: 'manual', label: t('turn.modeManual') }
          ]}
          onChange={setMode}
        />
      </div>

      <main className="input-area">
        {mode === 'dice' ? (
          <div className="dice-entry">
            <h3 className="eyebrow">{count === null ? t('turn.diceHow') : t('turn.diceWhich', { n: count })}</h3>
            <div className="dice-grid">
              {count === null
                ? [1, 2, 3, 4, 5, 6].map((n) => (
                    <button
                      key={n}
                      type="button"
                      className="pick"
                      disabled={turn.diceKnown && n > turn.diceRemaining}
                      onClick={() => setCount(n)}
                    >
                      <strong>{n}</strong>
                    </button>
                  ))
                : ([1, 2, 3, 4, 5, 6] as Face[]).map((face) => {
                    const r = scoreSelection(countsOf({ [face]: count }), game.rules);
                    return (
                      <button
                        key={face}
                        type="button"
                        className="pick"
                        disabled={!r.valid}
                        aria-label={`${count}×${face} ${r.valid ? `+${f.n(r.points)}` : t('turn.diceNone')}`}
                        onClick={async () => {
                          if (!r.valid) return;
                          if (
                            await add({
                              points: r.points,
                              source: 'quick',
                              counts: countsOf({ [face]: count }),
                              diceUsed: r.diceUsed,
                              label: `${count}×${face}`
                            })
                          )
                            setCount(null);
                        }}
                      >
                        <DiceFace face={face} size={34} />
                        <small>{r.valid ? `+${f.n(r.points)}` : t('turn.diceNone')}</small>
                      </button>
                    );
                  })}
            </div>
            {count !== null && (
              <button type="button" className="btn btn-outline" onClick={() => setCount(null)}>
                ← {t('turn.diceBack')}
              </button>
            )}
          </div>
        ) : mode === 'manual' ? (
          <>
            <div className="manual-top">
              <div className={'manual-display' + (manualBad ? ' bad' : '')}>
                <output aria-live="polite" aria-label={t('manual.value')}>
                  {value ? f.n(value) : '0'}
                </output>
                <small role={manualBad ? 'alert' : undefined}>{t('manual.multipleOf', { m: game.rules.allowManualMultiplesOf })}</small>
              </div>
              <button type="button" className="btn btn-primary" disabled={!manualOk} onClick={addManual}>
                {t('manual.add')}
              </button>
            </div>
            <div className="dice-used" role="group" aria-label={t('manual.dice')}>
              <span>{t('manual.diceShort')}</span>
              <button
                type="button"
                className={'chip' + (dice === undefined ? ' on' : '')}
                aria-pressed={dice === undefined}
                aria-label={t('manual.unknown')}
                onClick={() => setDice(undefined)}
              >
                ?
              </button>
              {[1, 2, 3, 4, 5, 6].map((n) => {
                const off = turn.diceKnown && n > turn.diceRemaining;
                return (
                  <button
                    key={n}
                    type="button"
                    disabled={off}
                    className={'chip' + (dice === n ? ' on' : '')}
                    aria-pressed={dice === n}
                    onClick={() => setDice(n)}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
            <div className="keypad4">
              {['1', '2', '3', '⌫', '4', '5', '6', '00', '7', '8', '9', '0'].map((k) => (
                <button
                  key={k}
                  type="button"
                  className={'key' + (k === '⌫' || k === '00' ? ' fn' : '')}
                  aria-label={k === '⌫' ? t('manual.delete') : k}
                  onClick={() => key(k)}
                >
                  {k}
                </button>
              ))}
            </div>
          </>
        ) : (
          <div className="picks4">
            {picks.map((q) => {
              const off = turn.diceKnown && q.diceUsed > turn.diceRemaining;
              const label = q.key === 'straight' ? t('turn.straight') : q.label;
              return (
                <button
                  key={q.key}
                  type="button"
                  className="pick"
                  disabled={off}
                  aria-label={`${label} +${f.n(q.points)}`}
                  onClick={() => add({ points: q.points, source: 'quick', counts: q.counts, diceUsed: q.diceUsed, label })}
                >
                  {q.key === 'straight' ? <strong>{label}</strong> : <DiceRow counts={q.counts} />}
                  <small>+{f.n(q.points)}</small>
                </button>
              );
            })}
          </div>
        )}
      </main>

      <div className="action-bar two">
        <button type="button" className="btn btn-danger" onClick={() => navigate('confirm/bust')}>
          {t('turn.bust')}
        </button>
        <button
          type="button"
          className="btn btn-primary bank-btn"
          disabled={!bank.canBank || banking}
          onClick={async () => {
            // a normal bank passes straight to the hand-over, which offers Undo for a few seconds
            setBanking(true);
            const r = await quickBank();
            setBanking(false);
            if (r === 'confirm') return navigate('confirm/bank');
            haptic('bank');
            navigate(r === 'final' ? 'final' : 'handover');
          }}
        >
          <span>{t('turn.bank', { n: f.n(total) })}</span>
          {reason ? <small>{reason}</small> : projection ? <small className="bank-to">{projection}</small> : null}
        </button>
      </div>

      {sheet === 'menu' && (
        <Sheet title={t('turn.menu')} onClose={() => setSheet(null)}>
          <div className="stack">
            <a className="btn btn-outline" href="#/board">
              {t('board.title')}
            </a>
            <a className="btn btn-outline" href="#/table">
              {t('table.open')}
            </a>
            <button type="button" className="btn btn-outline" onClick={() => setSheet('rules')}>
              {t('turn.rules')}
            </button>
            <a className="btn btn-outline" href="#/">
              {t('turn.exit')}
            </a>
            <button type="button" className="btn btn-danger" onClick={() => setSheet('end')}>
              {t('turn.endNow')}
            </button>
          </div>
        </Sheet>
      )}
      {sheet === 'rules' && (
        <Sheet title={t('turn.rules')} onClose={() => setSheet(null)}>
          <p className="body-text">
            {t('new.rulesSummary', { min: game.rules.minBank, dice: t('new.dice.' + game.rules.bankRestriction) })}
          </p>
          <p className="muted">{game.rules.name}</p>
        </Sheet>
      )}
      {sheet === 'end' && (
        <ConfirmDialog
          title={t('turn.endTitle')}
          body={t('turn.endBody')}
          confirmLabel={t('turn.endNow')}
          danger
          onCancel={() => setSheet(null)}
          onConfirm={async () => {
            setSheet(null);
            await endGameNow();
            navigate('final');
          }}
        />
      )}
    </div>
  );
}
