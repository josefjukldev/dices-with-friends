import { useEffect, useState } from 'react';
import { MascotNote } from '../xmas/Mascot';
import { BackButton, ConfirmDialog, Sheet, Switch } from '../components';
import { useSync } from '../../state/syncStore';
import type { GroupOptions } from '../../state/syncStore';
import type { Group } from '../../storage/types';
import { listArchive } from '../../storage/repo';
import { MAX_GROUPS } from '../../sync/config';
import { inviteLink, parseInvite } from '../../sync/invite';
import { downloadBlob } from '../../platform/share';
import { useT } from '../../i18n';
import { useFmt } from '../format';
import { navigate } from '../router';

function useArchiveCount(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    let alive = true;
    listArchive().then((g) => alive && setN(g.length));
    return () => {
      alive = false;
    };
  }, []);
  return n;
}

export function Groups() {
  const t = useT();
  const f = useFmt();
  const { groups, busy, syncNow, updateGroup, leaveGroup, load, loaded } = useSync();
  const [sheet, setSheet] = useState<'create' | 'join' | null>(null);
  const [invite, setInvite] = useState<Group | null>(null);
  const [leaving, setLeaving] = useState<Group | null>(null);
  const [prefill, setPrefill] = useState('');

  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);

  const status = (g: Group): string => {
    if (busy[g.id]) return t('groups.syncing');
    if (g.lastError) return t('groups.error.' + g.lastError);
    return g.lastSyncAt ? t('groups.lastSync', { time: `${f.date(g.lastSyncAt)} ${f.time(g.lastSyncAt)}` }) : t('groups.never');
  };

  return (
    <div className="screen">
      <header className="app-head">
        <BackButton href="#/settings" label={t('common.back')} />
        <h1>{t('groups.title')}</h1>
      </header>
      <main className="content" tabIndex={0}>
        <p className="muted body-text">{t('groups.intro')}</p>
        {loaded && groups.length === 0 && (
          <>
            <MascotNote mood="hugheart" />
            <div className="banner">{t('groups.empty')}</div>
          </>
        )}
        {groups.some((g) => g.lastError) && <MascotNote mood="sick" size={84} />}
        <div className="list">
          {groups.map((g) => (
            <section key={g.id} className="card col" aria-label={g.name}>
              <div className="row between">
                <strong className="big">{g.name}</strong>
                <small className="muted">{t('groups.received', { n: g.received })}</small>
              </div>
              <small className={g.lastError ? 'err' : 'muted'} role="status">
                {status(g)}
              </small>
              <div className="card flush">
                <Switch
                  checked={g.autoShare}
                  onChange={(v) => updateGroup(g.id, { autoShare: v })}
                  label={t('groups.autoShare')}
                  note={t('groups.autoShareNote')}
                />
                <Switch
                  checked={g.includePlace}
                  onChange={(v) => updateGroup(g.id, { includePlace: v })}
                  label={t('groups.includePlace')}
                />
              </div>
              <div className="grid2">
                <button type="button" className="btn btn-primary" disabled={!!busy[g.id]} onClick={() => syncNow(g.id, true)}>
                  {t('groups.syncNow')}
                </button>
                <button type="button" className="btn btn-outline" onClick={() => setInvite(g)}>
                  {t('groups.invite')}
                </button>
              </div>
              <div className="grid2">
                <button
                  type="button"
                  className="btn btn-quiet"
                  onClick={() => {
                    setPrefill(g.name);
                    setSheet('create');
                  }}
                >
                  {t('groups.newInstead')}
                </button>
                <button type="button" className="btn btn-danger" onClick={() => setLeaving(g)}>
                  {t('groups.leave')}
                </button>
              </div>
            </section>
          ))}
        </div>
        <div className="grid2">
          <button
            type="button"
            className="btn btn-primary"
            disabled={groups.length >= MAX_GROUPS}
            onClick={() => {
              setPrefill('');
              setSheet('create');
            }}
          >
            {t('groups.create')}
          </button>
          <button type="button" className="btn btn-outline" disabled={groups.length >= MAX_GROUPS} onClick={() => setSheet('join')}>
            {t('groups.join')}
          </button>
        </div>
        {groups.length >= MAX_GROUPS && <p className="muted small">{t('groups.max', { n: MAX_GROUPS })}</p>}
        <p className="muted small">{t('groups.privacy')}</p>
      </main>
      {sheet === 'create' && (
        <CreateSheet
          initialName={prefill}
          onClose={() => setSheet(null)}
          onCreated={(g) => {
            setSheet(null);
            setInvite(g);
          }}
        />
      )}
      {sheet === 'join' && <JoinPasteSheet onClose={() => setSheet(null)} />}
      {invite && <InviteSheet group={invite} onClose={() => setInvite(null)} />}
      {leaving && (
        <ConfirmDialog
          title={t('groups.leaveTitle', { name: leaving.name })}
          body={t('groups.leaveBody')}
          confirmLabel={t('groups.leave')}
          danger
          onCancel={() => setLeaving(null)}
          onConfirm={async () => {
            await leaveGroup(leaving.id);
            setLeaving(null);
          }}
        />
      )}
    </div>
  );
}

function CreateSheet({ initialName, onClose, onCreated }: { initialName: string; onClose: () => void; onCreated: (g: Group) => void }) {
  const t = useT();
  const create = useSync((s) => s.createGroup);
  const count = useArchiveCount();
  const [name, setName] = useState(initialName);
  const [opts, setOpts] = useState<GroupOptions>({ autoShare: true, includePlace: false, shareExisting: false });
  return (
    <Sheet title={t('groups.create')} onClose={onClose}>
      <label className="field">
        <span className="eyebrow">{t('groups.name')}</span>
        <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
      </label>
      <OptionSwitches opts={opts} setOpts={setOpts} count={count} />
      <button
        type="button"
        className="btn btn-primary"
        disabled={name.trim().length < 1}
        onClick={async () => {
          const g = await create(name, opts);
          if (g !== 'limit') onCreated(g);
        }}
      >
        {t('groups.createConfirm')}
      </button>
    </Sheet>
  );
}

export function OptionSwitches({ opts, setOpts, count }: { opts: GroupOptions; setOpts: (o: GroupOptions) => void; count: number }) {
  const t = useT();
  return (
    <div className="card flush">
      <Switch
        checked={opts.autoShare}
        onChange={(v) => setOpts({ ...opts, autoShare: v })}
        label={t('groups.autoShare')}
        note={t('groups.autoShareNote')}
      />
      <Switch checked={opts.includePlace} onChange={(v) => setOpts({ ...opts, includePlace: v })} label={t('groups.includePlace')} />
      {count > 0 && (
        <Switch
          checked={opts.shareExisting}
          onChange={(v) => setOpts({ ...opts, shareExisting: v })}
          label={t('groups.shareExisting', { n: count })}
          note={t('groups.shareExistingNote')}
        />
      )}
    </div>
  );
}

function InviteSheet({ group, onClose }: { group: Group; onClose: () => void }) {
  const t = useT();
  const [msg, setMsg] = useState('');
  const link = inviteLink(group);
  const share = async () => {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({
          title: t('groups.inviteTitle', { name: group.name }),
          text: t('groups.inviteText', { name: group.name }),
          url: link
        });
      } catch {
        /* cancelled */
      }
      return;
    }
    await copy();
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setMsg(t('send.copied'));
    } catch {
      setMsg(t('send.copyFailed'));
    }
  };
  return (
    <Sheet title={t('groups.inviteTitle', { name: group.name })} onClose={onClose}>
      <p className="muted body-text">{t('groups.inviteIntro')}</p>
      <label className="field">
        <span className="eyebrow">{t('groups.inviteLink')}</span>
        <input readOnly value={link} aria-label={t('groups.inviteLink')} onFocus={(e) => e.currentTarget.select()} />
      </label>
      <div className="stack">
        <button type="button" className="btn btn-primary" onClick={share}>
          {t('send.shareLink')}
        </button>
        <button type="button" className="btn btn-outline" onClick={copy}>
          {t('send.copy')}
        </button>
        <button
          type="button"
          className="btn btn-quiet"
          onClick={() => downloadBlob(new Blob([link], { type: 'text/plain' }), `${group.name.replace(/\W+/g, '_') || 'group'}-invite.txt`)}
        >
          {t('groups.inviteFile')}
        </button>
        <p className="muted small" role="status">
          {msg || t('groups.inviteWarning')}
        </p>
      </div>
    </Sheet>
  );
}

function JoinPasteSheet({ onClose }: { onClose: () => void }) {
  const t = useT();
  const [text, setText] = useState('');
  const [error, setError] = useState(false);
  return (
    <Sheet title={t('groups.join')} onClose={onClose}>
      <p className="muted body-text">{t('groups.joinIntro')}</p>
      <label className="field">
        <span className="eyebrow">{t('groups.inviteLink')}</span>
        <input
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setError(false);
          }}
          aria-invalid={error}
          placeholder="https://…/#/join/…"
        />
      </label>
      {error && (
        <p className="err" role="alert">
          {t('groups.joinInvalid')}
        </p>
      )}
      <button
        type="button"
        className="btn btn-primary"
        disabled={text.trim().length < 3}
        onClick={() => {
          const inv = parseInvite(text);
          if (!inv) return setError(true);
          onClose();
          navigate(`join/${inv.id}.${inv.key}?n=${encodeURIComponent(inv.name)}`);
        }}
      >
        {t('groups.joinCheck')}
      </button>
    </Sheet>
  );
}
