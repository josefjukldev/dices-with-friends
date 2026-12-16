import { useEffect, useState } from 'react';
import { PlayerBadge } from '../components';
import { StarLights } from '../xmas';
import { MascotFill } from '../xmas/Mascot';
import { useChristmas } from '../xmas/useChristmas';
import { DiceFace } from '../DiceFace';
import type { Face } from '../../engine/types';
import { leadStatus } from '../../engine/ranking';
import { useGame } from '../../state/gameStore';
import { useT } from '../../i18n';
import { useFmt } from '../format';
import { navigate } from '../router';
import { Timer, currentOf, playerOf, toTarget } from './shared';
import { useCountUp } from '../hooks';

export function HandOver() {
  const christmas = useChristmas();
  const t = useT();
  const f = useFmt();
  const game = useGame((s) => s.game);
  const turns = useGame((s) => s.turns);
  const startTurn = useGame((s) => s.startTurn);
  const undoLast = useGame((s) => s.undoLastTurn);
  const undoBank = useGame((s) => s.undoBank);
  const [now, setNow] = useState(() => Date.now());
  const undoOpen = !!undoBank && undoBank.until > now && turns[turns.length - 1]?.id === undoBank.turnId;
  // close the undo window when its time is up
  useEffect(() => {
    if (!undoBank) return;
    const ms = undoBank.until - Date.now();
    if (ms <= 0) return;
    const id = setTimeout(() => setNow(Date.now()), ms + 20);
    return () => clearTimeout(id);
  }, [undoBank]);

  useEffect(() => {
    if (!game) navigate('', true);
    else if (game.status === 'finishedPending') navigate('final', true);
  }, [game]);
  const lastTurn = turns[turns.length - 1];
  // the banked score counts up once, right after the bank
  const shownAfter = useCountUp(lastTurn?.scoreAfter ?? 0, lastTurn?.scoreBefore ?? 0);
  if (!game || game.status === 'finishedPending') return null;

  const p = currentOf(game);
  const score = game.scores[p.playerId] ?? 0;
  const last = turns[turns.length - 1];
  const lastP = last ? playerOf(game, last.playerId) : undefined;
  const left = toTarget(game, score);
  // the pill shows how far this player is from the lead, or how far ahead of the next player
  const ls = leadStatus(game.scores, p.playerId);
  const lead =
    ls.kind === 'behind'
      ? t('hand.needsLead', { n: f.n(ls.points) })
      : ls.kind === 'ahead'
        ? t('hand.ahead', { n: f.n(ls.points) })
        : t('hand.tied');
  const inFinal = game.status === 'finalRound';

  return (
    <div className="screen">
      <StarLights className="fx-lights-hide-short" />
      <header className="app-head between">
        <span className="eyebrow">
          {t('turn.round', { n: game.round })} · {game.name}
        </span>
      </header>
      <main className="content center">
        {last && lastP && (
          <div className="card row gap last-turn">
            <PlayerBadge name={lastP.name} seat={lastP.seat} colour={lastP.colour} size={36} />
            <span className="col grow">
              <strong>
                {last.result === 'banked'
                  ? t('hand.banked', { name: lastP.name, n: f.n(last.turnTotal) })
                  : last.result === 'bust'
                    ? t('hand.busted', { name: lastP.name })
                    : t('hand.discarded', { name: lastP.name })}
              </strong>
              <small className="muted">
                {f.n(last.scoreBefore)} → {f.n(shownAfter)}
              </small>
            </span>
            {undoOpen && (
              <button
                type="button"
                className="btn btn-outline undo-bank"
                style={{ '--undo-ms': `${Math.max(0, undoBank!.until - now)}ms` } as React.CSSProperties}
                onClick={async () => {
                  await undoLast();
                  navigate('turn');
                }}
              >
                ↶ {t('hand.undoBank')}
              </button>
            )}
          </div>
        )}
        {inFinal && (
          <div className="banner banner-warn" role="status">
            {t('turn.finalBanner', { n: f.n(Math.max(...Object.values(game.scores))) })}
          </div>
        )}
        <div className="handover">
          <span className="eyebrow">{t('hand.next')}</span>
          <PlayerBadge name={p.name} seat={p.seat} colour={p.colour} size={96} />
          <h1 className="huge">{p.name}</h1>
          <span className="score-line">
            <strong className="big">{f.n(score)}</strong>
            {left !== null && <span className="muted">{t('hand.toGo', { n: f.n(left) })}</span>}
          </span>
          <Timer game={game} />
          <span className="pill">{lead}</span>
        </div>
        <ol className="mini-board" aria-label={t('board.title')}>
          {[...game.players]
            .map((x) => ({ x, sc: game.scores[x.playerId] ?? 0 }))
            .sort((a, b) => b.sc - a.sc)
            .map(({ x, sc }, _i, all) => {
              const rank = all.findIndex((r) => r.sc === sc) + 1;
              return (
                <li
                  key={x.playerId}
                  className={
                    [
                      x.playerId === p.playerId ? 'current' : '',
                      last?.result === 'banked' && last.playerId === x.playerId ? 'just-banked' : ''
                    ]
                      .filter(Boolean)
                      .join(' ') || undefined
                  }
                >
                  <span className="mb-rank">{rank}</span>
                  <PlayerBadge name={x.name} seat={x.seat} colour={x.colour} size={22} />
                  <span className="mb-name">{x.name}</span>
                  <strong className="mb-score">{f.n(sc)}</strong>
                </li>
              );
            })}
        </ol>
        {!christmas && (
          <div className="dice-fill hide-short" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <span key={i} style={{ '--r': `${[-14, 8, -5][i]}deg` } as React.CSSProperties}>
                <DiceFace face={(((game.turnCount * 5 + i * 2) % 6) + 1) as Face} size={56} />
              </span>
            ))}
          </div>
        )}
        <MascotFill mood={inFinal ? 'hero' : ls.kind === 'behind' ? 'idea' : ls.kind === 'ahead' ? 'proud' : 'hello'} />
      </main>
      <div className="action-bar single col">
        <div className="action-pair">
          <a className="btn btn-outline huge-btn" href="#/board">
            {t('board.title')}
          </a>
          <button
            type="button"
            className="btn btn-primary huge-btn"
            onClick={async () => {
              await startTurn();
              navigate('turn');
            }}
          >
            {t('hand.start')}
          </button>
        </div>
        <small className="muted center-text">{t('hand.pass', { name: p.name })}</small>
        {last && (
          <button
            type="button"
            className="link-btn"
            onClick={async () => {
              await undoLast();
              navigate('turn');
            }}
          >
            {t('hand.undoLast')}
          </button>
        )}
      </div>
    </div>
  );
}
