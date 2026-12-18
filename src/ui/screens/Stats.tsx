import { useEffect, useState } from 'react';
import { MascotNote } from '../xmas/Mascot';
import { BackButton, PlayerBadge } from '../components';
import { aggregatePlayers } from '../../review/crossGame';
import type { PlayerTotals } from '../../review/crossGame';
import { listArchive } from '../../storage/repo';
import { useT } from '../../i18n';
import { useSettings } from '../../state/settingsStore';
import { useFmt } from '../format';
import { GroupFilter, matchesGroup } from './GroupFilter';
import { useSync } from '../../state/syncStore';

export function Stats() {
  const t = useT();
  const f = useFmt();
  const aliases = useSettings((s) => s.settings.nameAliases);
  const [rows, setRows] = useState<PlayerTotals[] | null>(null);
  const [grp, setGrp] = useState('');
  const groups = useSync((s) => s.groups);

  useEffect(() => {
    let alive = true;
    listArchive().then(
      (g) =>
        alive &&
        setRows(
          aggregatePlayers(
            g.filter((x) => matchesGroup(x, grp, groups)),
            aliases ?? {}
          )
        )
    );
    return () => {
      alive = false;
    };
  }, [aliases, grp, groups]);

  return (
    <div className="screen">
      <header className="app-head">
        <BackButton href="#/archive" label={t('common.back')} />
        <h1>{t('stats.title')}</h1>
      </header>
      <main className="content" tabIndex={0}>
        <GroupFilter value={grp} onChange={setGrp} />
        {rows && rows.length === 0 && (
          <>
            <MascotNote mood="lounge" />
            <p className="muted center-text">{t('stats.empty')}</p>
          </>
        )}
        <div className="list">
          {(rows ?? []).map((r, i) => (
            <div key={r.name} className="card col">
              <div className="row gap">
                <PlayerBadge name={r.name} seat={i} size={40} />
                <span className="grow col">
                  <strong>{r.name}</strong>
                  <small className="muted">{t('stats.line', { g: r.games, w: r.wins })}</small>
                </span>
                <strong className="score-sm">{Math.round(r.winRate * 100)}%</strong>
              </div>
              <div className="grid3 stats">
                <div>
                  <small className="muted">{t('stats.avgTurn')}</small>
                  <strong>{f.n(Math.round(r.avgTurn))}</strong>
                </div>
                <div>
                  <small className="muted">{t('detail.bustRate')}</small>
                  <strong>{Math.round(r.bustRate * 100)}%</strong>
                </div>
                <div>
                  <small className="muted">{t('detail.bestTurn')}</small>
                  <strong>{f.n(r.bestTurn)}</strong>
                </div>
              </div>
              <div className="grid3 stats">
                <div>
                  <small className="muted">{t('stats.streak')}</small>
                  <strong>{r.bestStreak}</strong>
                </div>
                <div>
                  <small className="muted">{t('stats.comeback')}</small>
                  <strong>{r.bestComeback > 0 ? f.n(r.bestComeback) : '–'}</strong>
                </div>
                <div>
                  <small className="muted">{r.rival ? t('stats.vs', { name: r.rival.name }) : t('stats.rival')}</small>
                  <strong>{r.rival ? `${r.rival.ahead}–${r.rival.behind}` : '–'}</strong>
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
