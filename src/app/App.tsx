import { useMedia } from '../ui/hooks';
import { Suspense, lazy, useEffect, useRef } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useGame } from '../state/gameStore';
import { useSettings } from '../state/settingsStore';
import { exportCurrentGame } from './exportCurrent';
import { beep, haptic, unlockAudio } from '../platform/haptics';
import { keepAwake } from '../platform/wakeLock';
import { useT } from '../i18n';
import { announceScreen, navigate, screenTitle, useRoute } from '../ui/router';
import { Home } from '../ui/screens/Home';
import { HandOver } from '../ui/screens/HandOver';
import { TurnEntry } from '../ui/screens/TurnEntry';
import { Confirm } from '../ui/screens/Confirm';
import { useSync } from '../state/syncStore';
import { SYNC_INTERVAL_MS } from '../sync/config';
import { LiveBoard } from '../ui/screens/LiveBoard';
import { Backdrop } from '../ui/xmas/Backdrop';
import { useChristmas } from '../ui/xmas/useChristmas';
import { warmSprites } from '../ui/xmas/warm';

// Screens that are not needed to open the app or play a turn load on first use (all are cached for offline use).
const NewGame = lazy(() => import('../ui/screens/NewGame').then((m) => ({ default: m.NewGame })));
const Board = lazy(() => import('../ui/screens/Board').then((m) => ({ default: m.Board })));
const Final = lazy(() => import('../ui/screens/Final').then((m) => ({ default: m.Final })));
const Archive = lazy(() => import('../ui/screens/Archive').then((m) => ({ default: m.Archive })));
const GameDetail = lazy(() => import('../ui/screens/GameDetail').then((m) => ({ default: m.GameDetail })));
const ImportScreen = lazy(() => import('../ui/screens/ImportScreen').then((m) => ({ default: m.ImportScreen })));
const Groups = lazy(() => import('../ui/screens/Groups').then((m) => ({ default: m.Groups })));
const Join = lazy(() => import('../ui/screens/Join').then((m) => ({ default: m.Join })));
const Settings = lazy(() => import('../ui/screens/Settings').then((m) => ({ default: m.Settings })));
const Stats = lazy(() => import('../ui/screens/Stats').then((m) => ({ default: m.Stats })));
const TableView = lazy(() => import('../ui/screens/TableView').then((m) => ({ default: m.TableView })));

export function App() {
  const t = useT();
  const wide = useMedia('(min-width: 900px)');
  const route = useRoute();
  const resumedRef = useRef(false);
  const mainRef = useRef<HTMLDivElement>(null);
  const ready = useGame((s) => s.ready);
  const game = useGame((s) => s.game);
  const error = useGame((s) => s.error);
  const init = useGame((s) => s.init);
  const checkTime = useGame((s) => s.checkTime);
  const clearError = useGame((s) => s.clearError);
  const lang = useSettings((s) => s.settings.language);
  const christmas = useChristmas();
  useEffect(() => {
    if (ready && christmas) warmSprites();
  }, [ready, christmas]);
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker
  } = useRegisterSW();

  useEffect(() => {
    void init();
  }, [init]);
  useEffect(() => {
    document.addEventListener('pointerdown', unlockAudio, { passive: true });
    return () => document.removeEventListener('pointerdown', unlockAudio);
  }, []);

  // resume an unfinished game when the app opens on the home route
  useEffect(() => {
    if (!ready || resumedRef.current) return;
    resumedRef.current = true;
    if (!game || route.name !== 'home') return;
    navigate(game.status === 'finishedPending' ? 'final' : game.activeTurn?.started ? 'turn' : 'handover', true);
  }, [ready, game, route.name]);

  // time-limited games: check the clock once a second
  useEffect(() => {
    if (game?.endCondition.type !== 'time') return;
    const id = setInterval(async () => {
      const ended = await checkTime(Date.now());
      if (ended) {
        beep();
        haptic('alarm');
        navigate('final');
      }
    }, 1000);
    return () => clearInterval(id);
  }, [game?.endCondition.type, game?.id, checkTime]);

  const active = !!game && game.status !== 'finishedPending' && game.status !== 'archived';
  useEffect(() => {
    void keepAwake(active);
  }, [active]);
  useEffect(() => {
    document.documentElement.lang = lang;
    const id = requestAnimationFrame(() => {
      document.title = screenTitle(mainRef.current?.querySelector('h1')?.textContent?.trim());
    });
    return () => cancelAnimationFrame(id);
  }, [lang]);

  // name each new screen and move focus to it (the first screen keeps the browser's own focus)
  const firstScreenRef = useRef(true);
  const routeKey = `${route.name}/${route.arg ?? ''}`;
  const headingRef = useRef<Element | null>(null);
  useEffect(() => {
    if (!ready) return;
    const previous = headingRef.current;
    let frames = 0;
    let id = 0;
    // screens load on first use: wait until the new screen's heading is there (at most about half a second)
    const tick = () => {
      const h = mainRef.current?.querySelector('h1') ?? null;
      if ((!h || h === previous) && frames++ < 30) {
        id = requestAnimationFrame(tick);
        return;
      }
      headingRef.current = h;
      if (firstScreenRef.current) {
        firstScreenRef.current = false;
        document.title = screenTitle(h?.textContent?.trim());
        return;
      }
      announceScreen(mainRef.current);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [ready, routeKey]);

  // group archive: sync on start, when the app comes back or goes online, and every few minutes while open.
  // Without a group nothing here touches the network.
  const notice = useSync((s) => s.notice);
  useEffect(() => {
    if (!ready) return;
    const run = () => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) void useSync.getState().syncAll();
    };
    run();
    const timer = setInterval(run, SYNC_INTERVAL_MS);
    document.addEventListener('visibilitychange', run);
    window.addEventListener('online', run);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', run);
      window.removeEventListener('online', run);
    };
  }, [ready]);

  if (!ready) return <div className="screen" aria-busy="true" />;
  const twoPane = wide && (route.name === 'archive' || (route.name === 'game' && !!route.arg));
  const withSide = !!game && active && ['turn', 'handover', 'confirm'].includes(route.name);
  let screen;
  switch (route.name) {
    case 'new':
      screen = <NewGame />;
      break;
    case 'handover':
      screen = <HandOver />;
      break;
    case 'turn':
      screen = <TurnEntry />;
      break;
    case 'confirm':
      screen = <Confirm route={route} />;
      break;
    case 'board':
      screen = <Board />;
      break;
    case 'final':
      screen = <Final />;
      break;
    case 'archive':
      screen = <Archive />;
      break;
    case 'game':
      screen = route.arg && !twoPane ? <GameDetail id={route.arg} fresh={route.sub === 'new'} /> : <Archive selectedId={route.arg} />;
      break;
    case 'groups':
      screen = <Groups />;
      break;
    case 'join':
      screen = <Join arg={route.arg} />;
      break;
    case 'import':
      screen = <ImportScreen payload={route.arg} />;
      break;
    case 'settings':
      screen = <Settings />;
      break;
    case 'stats':
      screen = <Stats />;
      break;
    case 'table':
      screen = <TableView />;
      break;
    case 'home':
      screen = <Home />;
      break;
    default: {
      const unknown: never = route.name;
      void unknown;
      screen = <Home />;
    }
  }
  return (
    <>
      {error && (
        <div className="banner banner-bad sticky" role="alert">
          <strong>{t('error.storage')}</strong>
          <span className="row gap">
            {error.retry && (
              <button type="button" className="btn btn-outline small-btn" onClick={() => error.retry?.().then(clearError)}>
                {t('error.retry')}
              </button>
            )}
            {game && (
              <button type="button" className="btn btn-outline small-btn" onClick={() => exportCurrentGame(game)}>
                {t('error.export')}
              </button>
            )}
          </span>
        </div>
      )}
      {notice && (
        <div className="banner banner-ok sticky" role="status">
          {t('sync.received', { n: notice.n, name: notice.name })}
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={() => useSync.getState().dismissNotice()}>
            ✕
          </button>
        </div>
      )}
      {needRefresh && !game?.activeTurn?.started && (
        <div className="banner sticky" role="status">
          {t('pwa.update')}
          <button type="button" className="btn btn-primary small-btn" onClick={() => updateServiceWorker(true)}>
            {t('pwa.reload')}
          </button>
          <button type="button" className="icon-btn" aria-label={t('common.close')} onClick={() => setNeedRefresh(false)}>
            ✕
          </button>
        </div>
      )}
      <div className={'frame' + (withSide ? ' has-side' : '') + (twoPane ? ' has-pane' : '')}>
        <div className="frame-main" ref={mainRef}>
          {route.name !== 'turn' && <Backdrop />}
          <Suspense fallback={<div className="screen" aria-busy="true" />}>{screen}</Suspense>
        </div>
        {withSide && <LiveBoard />}
        {twoPane && (
          <div className="detail-pane">
            <Suspense fallback={<div className="screen" aria-busy="true" />}>
              {route.name === 'game' && route.arg ? (
                <GameDetail key={route.arg} id={route.arg} fresh={route.sub === 'new'} />
              ) : (
                <p className="muted center-text pane-empty">{t('archive.pick')}</p>
              )}
            </Suspense>
          </div>
        )}
      </div>
    </>
  );
}
