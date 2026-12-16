import { useEffect, useState } from 'react';
import { BottomNav, ConfirmDialog, PlayerBadge } from '../components';
import { StarLights } from '../xmas';
import { DiceHero } from '../xmas/Mascot';
import { useGame } from '../../state/gameStore';
import { listArchive } from '../../storage/repo';
import { seasonSummary } from '../../review/crossGame';
import { shouldRemindBackup, SNOOZE_DAYS } from '../../storage/backupReminder';
import { exportBackupFile } from '../../app/exportBackup';
import { useSettings } from '../../state/settingsStore';
import type { Game } from '../../storage/types';
import { useT } from '../../i18n';
import { useFmt } from '../format';
import { navigate } from '../router';

export function Home() {
  const t = useT();
  const f = useFmt();
  const game = useGame((s) => s.game);
  const forget = useGame((s) => s.forget);
  const [all, setAll] = useState<Game[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const recent = showAll ? all : all.slice(0, 3);
  const [confirmNew, setConfirmNew] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    listArchive().then((games) => {
      setAll(games);
      setLoaded(true);
    });
  }, [game]);

  const finished = game?.status === 'finishedPending';
  const resume = () => navigate(finished ? 'final' : game?.activeTurn?.started ? 'turn' : 'handover');
  const startNew = () => (game ? setConfirmNew(true) : navigate('new'));
  // first visit: nothing played yet, so explain the app in three lines and lead with the first game
  const firstRun = loaded && !game && all.length === 0;
  const aliases = useSettings((st) => st.settings.nameAliases);
  const settings = useSettings((st) => st.settings);
  const [openedAt] = useState(() => Date.now());
  const remind = loaded && shouldRemindBackup(all, settings, openedAt);
  const season = seasonSummary(all, new Date().getFullYear(), aliases ?? {});

  return (
    <div className="screen">
      <StarLights />
      <header className="app-head">
        <svg width="36" height="36" viewBox="0 0 48 48" aria-hidden="true" className="logo">
          <rect x="4" y="4" width="40" height="40" rx="10" fill="none" stroke="currentColor" strokeWidth="4" />
          <circle cx="16" cy="16" r="3.5" fill="currentColor" />
          <circle cx="32" cy="16" r="3.5" fill="currentColor" />
          <circle cx="24" cy="24" r="3.5" fill="currentColor" />
          <circle cx="16" cy="32" r="3.5" fill="currentColor" />
          <circle cx="32" cy="32" r="3.5" fill="currentColor" />
        </svg>
        <h1>Dices with Friends</h1>
      </header>
      <main className="content">
        {remind && (
          <section className="card" aria-label={t('home.backupTitle')}>
            <strong>{t('home.backupTitle')}</strong>
            <p className="muted small">{t('home.backupBody')}</p>
            <div className="row gap">
              <button type="button" className="btn btn-primary small-btn" onClick={() => exportBackupFile(false)}>
                {t('home.backupNow')}
              </button>
              <button
                type="button"
                className="btn btn-outline small-btn"
                onClick={() => useSettings.getState().update({ backupSnoozeUntil: Date.now() + SNOOZE_DAYS * 86_400_000 })}
              >
                {t('home.backupLater')}
              </button>
            </div>
          </section>
        )}
        {game && (
          <section className="card resume" aria-label={t('home.inProgress')}>
            <div className="row between">
              <span className="eyebrow primary">{finished ? t('home.finishedPending') : t('home.inProgress')}</span>
              <span className="muted small">{f.time(game.lastActivityAt)}</span>
            </div>
            <strong className="big">{game.name}</strong>
            <div className="row gap">
              <span className="badge-stack">
                {game.players.map((p) => (
                  <PlayerBadge key={p.playerId} name={p.name} seat={p.seat} colour={p.colour} size={30} />
                ))}
              </span>
              <span className="muted small">{t('home.playersRound', { n: game.players.length, r: game.round })}</span>
            </div>
            <button type="button" className="btn btn-primary" onClick={resume}>
              {finished ? t('home.seeResults') : t('home.resume')}
            </button>
            <button type="button" className="btn btn-quiet" onClick={() => setConfirmDiscard(true)}>
              {t('home.discard')}
            </button>
          </section>
        )}
        {firstRun && (
          <section className="card first-run" aria-labelledby="first-run-title">
            <h2 id="first-run-title">{t('home.firstTitle')}</h2>
            <ul>
              <li>{t('home.first1')}</li>
              <li>{t('home.first2')}</li>
              <li>{t('home.first3')}</li>
            </ul>
          </section>
        )}
        <button type="button" className={'btn big-btn ' + (firstRun ? 'btn-primary' : 'btn-outline')} onClick={startNew}>
          ＋ {firstRun ? t('home.firstGame') : t('home.newGame')}
        </button>
        {season.games > 0 && !game && (
          <a href="#/stats" className="card season-card" aria-label={t('home.seasonAria', { y: season.year })}>
            <span className="eyebrow">{t('home.season', { y: season.year })}</span>
            <span className="season-line">
              <span>{t('home.seasonGames', { n: season.games })}</span>
              {season.topWinner && <span>{t('home.seasonWins', { name: season.topWinner.name, n: season.topWinner.wins })}</span>}
              {season.bestTurn && <span>{t('home.seasonBest', { name: season.bestTurn.name, n: f.n(season.bestTurn.points) })}</span>}
            </span>
          </a>
        )}
        {!firstRun && (
          <section>
            <div className="row between">
              <h2 className="eyebrow">{t('home.recent')}</h2>
              {all.length > 3 && (
                <button type="button" className="link-btn" aria-expanded={showAll} onClick={() => setShowAll((v) => !v)}>
                  {showAll ? t('home.showLess') : t('home.showAll', { n: all.length })}
                </button>
              )}
            </div>
            {recent.length === 0 && <p className="muted hide-mid">{t('archive.empty')}</p>}
            <div className="list recent">
              {recent.map((g) => {
                const w = g.players.find((p) => p.playerId === g.result?.winnerIds[0]);
                return (
                  <a key={g.id} href={`#/game/${g.id}`} className="card row gap link-card">
                    {w && <PlayerBadge name={w.name} seat={w.seat} colour={w.colour} size={40} />}
                    <span className="grow col">
                      <strong>{g.name}</strong>
                      <small className="muted">
                        {f.date(g.createdAt)} · {t('home.nPlayers', { n: g.players.length })}
                      </small>
                    </span>
                    {w && (
                      <span className="col right">
                        <small className="muted">{t('home.winner')}</small>
                        <strong>{w.name}</strong>
                      </span>
                    )}
                  </a>
                );
              })}
            </div>
          </section>
        )}
        <DiceHero mood={game ? 'whistle' : all.length > 0 ? 'dance' : 'hello'} />
      </main>
      <BottomNav active="home" />
      {confirmNew && (
        <ConfirmDialog
          title={t('home.replaceTitle')}
          body={t('home.replaceBody')}
          confirmLabel={t('home.replaceConfirm')}
          danger
          onCancel={() => setConfirmNew(false)}
          onConfirm={() => {
            setConfirmNew(false);
            navigate('new');
          }}
        />
      )}
      {confirmDiscard && (
        <ConfirmDialog
          title={t('home.discardTitle')}
          body={t('home.discardBody')}
          confirmLabel={t('home.discardConfirm')}
          danger
          onCancel={() => setConfirmDiscard(false)}
          onConfirm={async () => {
            setConfirmDiscard(false);
            await forget();
          }}
        />
      )}
    </div>
  );
}
