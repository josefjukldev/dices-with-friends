import { useEffect } from 'react';
import { BackButton, PlayerBadge } from '../components';
import { useGame } from '../../state/gameStore';
import { turnTotal } from '../../engine/turn';
import { useT } from '../../i18n';
import { useFmt } from '../format';
import { navigate } from '../router';
import { Timer, playerOf } from './shared';

/**
 * Table view: big standings to read from across the table, for a tablet or a phone laid in the middle.
 * Read-only; it follows the game live (current player, their turn total, the last turn).
 */
export function TableView() {
  const t = useT();
  const f = useFmt();
  const game = useGame((s) => s.game);
  const turns = useGame((s) => s.turns);

  useEffect(() => {
    if (!game) navigate('', true);
  }, [game]);
  if (!game) return null;

  const target = game.endCondition.type === 'target' ? game.endCondition.targetScore : 0;
  const current = game.activeTurn?.playerId;
  const running = game.activeTurn?.started ? turnTotal(game.activeTurn.turn) : 0;
  const rows = game.players.map((p) => ({ p, score: game.scores[p.playerId] ?? 0 })).sort((a, b) => b.score - a.score);
  const last = turns[turns.length - 1];
  const lastP = last ? playerOf(game, last.playerId) : undefined;
  const back = game.status === 'finishedPending' ? '#/final' : game.activeTurn?.started ? '#/turn' : '#/handover';

  return (
    <div className="screen table-view">
      <header className="app-head">
        <BackButton href={back} label={t('common.back')} />
        <span className="grow col">
          <h1>{t('table.title')}</h1>
          <small className="muted">
            {t('turn.round', { n: game.round })}
            {target ? ` · ${t('board.first', { n: f.n(target) })}` : ''}
          </small>
        </span>
        <Timer game={game} />
      </header>
      <main className="content">
        <ol className="table-rows">
          {rows.map(({ p, score }, i) => {
            const rank = rows.findIndex((r) => r.score === score) + 1;
            const now = p.playerId === current;
            return (
              <li key={p.playerId} className={now ? 'current' : undefined} aria-current={now ? 'true' : undefined}>
                <span className="tv-rank">{rank}</span>
                <PlayerBadge name={p.name} seat={p.seat} colour={p.colour} size={48} />
                <span className="tv-name">
                  <strong>{p.name}</strong>
                  {now && <small>{running > 0 ? t('table.playing', { n: f.n(running) }) : t('table.next')}</small>}
                </span>
                <strong className="tv-score">{f.n(score)}</strong>
                {target > 0 && (
                  <span className="tv-bar" aria-hidden="true">
                    <i style={{ width: `${Math.min(100, (score / target) * 100)}%` }} />
                  </span>
                )}
                {i === 0 && rows.length > 1 && rows[1].score < score && <span className="sr-only">{t('table.leader')}</span>}
              </li>
            );
          })}
        </ol>
        {last && lastP && (
          <p className="tv-last muted">
            {last.result === 'banked'
              ? t('hand.banked', { name: lastP.name, n: f.n(last.turnTotal) })
              : last.result === 'bust'
                ? t('hand.busted', { name: lastP.name })
                : t('hand.discarded', { name: lastP.name })}
          </p>
        )}
      </main>
    </div>
  );
}
