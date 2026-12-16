import { useState } from 'react';
import { MascotNote } from '../xmas/Mascot';
import { BackButton } from '../components';
import { OptionSwitches } from './Groups';
import { useSync } from '../../state/syncStore';
import type { GroupOptions } from '../../state/syncStore';
import { listArchive } from '../../storage/repo';
import { parseInvite } from '../../sync/invite';
import { MAX_GROUPS } from '../../sync/config';
import { useT } from '../../i18n';
import { navigate } from '../router';
import { useEffect } from 'react';

/** Opens an invite link: `#/join/<groupId>.<key>?n=<name>`. */
export function Join({ arg }: { arg?: string }) {
  const t = useT();
  const { groups, loaded, load, joinGroup } = useSync();
  const invite = arg ? parseInvite(arg) : null;
  const [opts, setOpts] = useState<GroupOptions>({ autoShare: true, includePlace: false, shareExisting: false });
  const [count, setCount] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loaded) void load();
    let alive = true;
    listArchive().then((g) => alive && setCount(g.length));
    return () => {
      alive = false;
    };
  }, [loaded, load]);

  const already = !!invite && groups.some((g) => g.id === invite.id);
  const full = groups.length >= MAX_GROUPS;

  return (
    <div className="screen">
      <header className="app-head">
        <BackButton href="#/groups" label={t('common.back')} />
        <h1>{t('join.title')}</h1>
      </header>
      <main className="content" tabIndex={0}>
        {!invite && (
          <div className="banner banner-bad" role="alert">
            {t('groups.joinInvalid')}
          </div>
        )}
        {invite && (
          <>
            <MascotNote mood="love" />
            <div className="card col">
              <strong className="big">{invite.name || t('join.unnamed')}</strong>
              <p className="muted body-text">{t('join.explain')}</p>
            </div>
            {already && (
              <div className="banner banner-ok" role="status">
                {t('join.already')}
              </div>
            )}
            {!already && full && (
              <div className="banner banner-warn" role="status">
                {t('groups.max', { n: MAX_GROUPS })}
              </div>
            )}
            {!already && !full && (
              <>
                <OptionSwitches opts={opts} setOpts={setOpts} count={count} />
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    await joinGroup({ ...invite, name: invite.name || t('join.unnamed') }, opts);
                    setBusy(false);
                    navigate('groups', true);
                  }}
                >
                  {t('join.confirm')}
                </button>
              </>
            )}
            <a className="btn btn-quiet" href="#/groups">
              {already ? t('join.open') : t('common.cancel')}
            </a>
          </>
        )}
      </main>
    </div>
  );
}
