import { useEffect, useState } from 'react';
import { MascotNote } from '../xmas/Mascot';
import { BackButton, ConfirmDialog, Segmented, Sheet, Switch } from '../components';
import { PeopleTab, PersonSheet } from './People';
import { InviteSheet } from './InviteSheet';
import { RestoreAdminKeySheet } from './AdminKeySheets';
import { MembersSection, RoleBanner } from './Members';
import { getIdentity } from '../../storage/repo';
import { inviteOnOpen } from './Members';
import { isManaged, parseManagedInvite } from '../../sync/managed';
import { buildPeople, inGroup } from '../../review/people';
import { groupOf } from '../../sync/share';
import { useSettings } from '../../state/settingsStore';
import { useSync } from '../../state/syncStore';
import type { GroupOptions } from '../../state/syncStore';
import type { Game, Group } from '../../storage/types';
import { listArchive } from '../../storage/repo';
import { MAX_GROUPS } from '../../sync/config';
import { parseInvite } from '../../sync/invite';
import { useT } from '../../i18n';
import { useFmt } from '../format';
import { navigate, useRoute } from '../router';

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

/** The archive, read again whenever `refresh` changes (a sync finished, games arrived). */
export function useArchive(refresh = ''): Game[] | null {
  const [games, setGames] = useState<Game[] | null>(null);
  useEffect(() => {
    let alive = true;
    listArchive().then((g) => alive && setGames(g));
    return () => {
      alive = false;
    };
  }, [refresh]);
  return games;
}

export function Groups() {
  const route = useRoute();
  const { groups, load, loaded } = useSync();
  useEffect(() => {
    if (!loaded) void load();
  }, [loaded, load]);
  const group = route.arg ? groups.find((g) => g.id === route.arg) : undefined;
  useEffect(() => {
    if (loaded && route.arg && !group) navigate('groups', true);
  }, [loaded, route.arg, group]);
  if (group) return <GroupDetail group={group} />;
  return <GroupsHome />;
}

function GroupsHome() {
  const t = useT();
  const f = useFmt();
  const { groups, busy, loaded } = useSync();
  const games = useArchive(groups.map((g) => `${g.lastSyncAt}${g.received}`).join());
  const aliases = useSettings((s) => s.settings.nameAliases) ?? {};
  const [tab, setTab] = useState<'groups' | 'players'>('groups');
  const [sheet, setSheet] = useState<'create' | 'join' | 'restore' | null>(null);
  const [invite, setInvite] = useState<Group | null>(null);
  const [assigning, setAssigning] = useState(false);
  const privateCount = games ? games.filter((g) => !groupOf(g, groups)).length : 0;

  const status = (g: Group): string => {
    if (busy[g.id]) return t('groups.syncing');
    if (g.role === 'pending') return t('members.waitingShort');
    if (g.role === 'deactivated' || g.role === 'removed') return t('members.' + g.role + 'Short');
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
        <Segmented
          value={tab}
          label={t('groups.title')}
          options={[
            { value: 'groups', label: t('groups.tabGroups') },
            { value: 'players', label: t('groups.tabPlayers') }
          ]}
          onChange={setTab}
        />
        {tab === 'players' && <PeopleTab games={games} groups={groups} aliases={aliases} />}
        {tab === 'groups' && (
          <>
            <p className="muted body-text">{t('groups.intro')}</p>
            {loaded && groups.length === 0 && (
              <>
                <MascotNote mood="hugheart" />
                <div className="banner">{t('groups.empty')}</div>
              </>
            )}
            {groups.some((g) => g.lastError) && <MascotNote mood="sick" size={84} />}
            {groups.length > 0 && privateCount > 0 && (
              <div className="card col">
                <small className="muted">{t('groups.privateGames', { n: privateCount })}</small>
                <button type="button" className="btn btn-outline" onClick={() => setAssigning(true)}>
                  {t('groups.assign')}
                </button>
              </div>
            )}
            <div className="list">
              {groups.map((g) => {
                const people = games ? buildPeople(games, aliases, groups, g.id) : [];
                const count = games ? games.filter((x) => inGroup(x, g)).length : 0;
                return (
                  <a key={g.id} className="card col group-card" href={`#/groups/${g.id}`}>
                    <div className="row between">
                      <strong className="big">{g.name}</strong>
                      <span aria-hidden="true">›</span>
                    </div>
                    <small className={g.lastError ? 'err' : 'muted'} role="status">
                      {status(g)}
                    </small>
                    {Object.keys(g.claims ?? {}).length > 0 && (
                      <strong className="warn">{t('members.claimsWaiting', { n: Object.keys(g.claims ?? {}).length })}</strong>
                    )}
                    <small className="muted">
                      {t('groups.counts', { p: people.length, g: count })} · {t(g.autoShare ? 'groups.sharingOn' : 'groups.sharingOff')}
                    </small>
                  </a>
                );
              })}
            </div>
            <div className="grid2">
              <button type="button" className="btn btn-primary" disabled={groups.length >= MAX_GROUPS} onClick={() => setSheet('create')}>
                {t('groups.create')}
              </button>
              <button type="button" className="btn btn-outline" disabled={groups.length >= MAX_GROUPS} onClick={() => setSheet('join')}>
                {t('groups.join')}
              </button>
            </div>
            <button type="button" className="btn btn-quiet" onClick={() => setSheet('restore')}>
              {t('adminKey.restore')}
            </button>
            {groups.length >= MAX_GROUPS && <p className="muted small">{t('groups.max', { n: MAX_GROUPS })}</p>}
            <p className="muted small">{t('groups.privacy')}</p>
          </>
        )}
      </main>
      {sheet === 'create' && (
        <CreateSheet
          initialName=""
          onClose={() => setSheet(null)}
          onCreated={(g) => {
            setSheet(null);
            setInvite(g);
          }}
        />
      )}
      {sheet === 'join' && <JoinPasteSheet onClose={() => setSheet(null)} />}
      {sheet === 'restore' && <RestoreAdminKeySheet onClose={() => setSheet(null)} />}
      {invite && <InviteSheet group={invite} onClose={() => setInvite(null)} />}
      {assigning && <AssignSheet groups={groups} count={privateCount} onClose={() => setAssigning(false)} />}
    </div>
  );
}

function AssignSheet({ groups, count, onClose }: { groups: Group[]; count: number; onClose: () => void }) {
  const t = useT();
  const assign = useSync((s) => s.assignGames);
  const [id, setId] = useState(groups[0]?.id ?? '');
  const [done, setDone] = useState<number | null>(null);
  return (
    <Sheet title={t('groups.assign')} onClose={onClose}>
      <p className="muted body-text">{t('groups.assignBody', { n: count })}</p>
      <label className="field">
        <span className="eyebrow">{t('new.group')}</span>
        <select className="select" value={id} onChange={(e) => setId(e.target.value)}>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
      </label>
      {done !== null && (
        <p role="status" className="muted">
          {t('groups.assigned', { n: done })}
        </p>
      )}
      <button
        type="button"
        className="btn btn-primary"
        disabled={!id || done !== null}
        onClick={async () => {
          setDone(await assign(id));
        }}
      >
        {t('groups.assignConfirm')}
      </button>
    </Sheet>
  );
}

/** The name this phone used in groups before, so it is not typed again. */
export function useMyName(): [string, (v: string) => void] {
  const [name, setName] = useState('');
  useEffect(() => {
    let alive = true;
    void getIdentity().then((i) => alive && i?.name && setName((cur) => cur || i.name));
    return () => {
      alive = false;
    };
  }, []);
  return [name, setName];
}

function GroupDetail({ group }: { group: Group }) {
  const t = useT();
  const f = useFmt();
  const { groups, busy, syncNow, updateGroup, leaveGroup } = useSync();
  const games = useArchive(`${group.lastSyncAt}${group.received}`);
  const aliases = useSettings((s) => s.settings.nameAliases) ?? {};
  const [sheet, setSheet] = useState<'invite' | 'rename' | 'rotate' | 'upgrade' | null>(null);
  const managed = isManaged(group);
  const joined = !managed || group.role === 'admin' || group.role === 'member';
  const [newInvite, setNewInvite] = useState<Group | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [person, setPerson] = useState<string | null>(null);
  // opening a group brings it up to date: the admin sees new requests, a waiting person sees the decision
  useEffect(() => {
    void syncNow(group.id, group.role === 'pending');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [group.id]);
  const people = games ? buildPeople(games, aliases, groups, group.id) : [];
  const status =
    group.role === 'pending'
      ? t('members.waitingShort')
      : busy[group.id]
        ? t('groups.syncing')
        : group.lastError
          ? t('groups.error.' + group.lastError)
          : group.lastSyncAt
            ? t('groups.lastSync', { time: `${f.date(group.lastSyncAt)} ${f.time(group.lastSyncAt)}` })
            : t('groups.never');
  const shown = people.find((p) => p.key === person);

  return (
    <div className="screen">
      <header className="app-head">
        <BackButton href="#/groups" label={t('common.back')} />
        <h1>{group.name}</h1>
      </header>
      <main className="content" tabIndex={0}>
        {group.lastError && <MascotNote mood="sick" size={84} />}
        {managed && <RoleBanner group={group} />}
        <div className="card col">
          <div className="row between">
            <small className={group.lastError ? 'err' : 'muted'} role="status">
              {status}
            </small>
            <small className="muted">{t('groups.received', { n: group.received })}</small>
          </div>
          <div className="grid2">
            <button type="button" className="btn btn-primary" disabled={!!busy[group.id]} onClick={() => syncNow(group.id, true)}>
              {t('groups.syncNow')}
            </button>
            {!managed && (
              <button type="button" className="btn btn-outline" onClick={() => setSheet('invite')}>
                {t('groups.invite')}
              </button>
            )}
          </div>
        </div>
        {managed && <MembersSection group={group} />}
        <section>
          <h2 className="eyebrow">{t('groups.playersHere')}</h2>
          <p className="muted small">{t('groups.playersHereNote')}</p>
          {games && people.length === 0 && <div className="banner">{t('groups.noPlayers')}</div>}
          <div className="list">
            {people.map((p) => (
              <button key={p.key} type="button" className="card row between tap" onClick={() => setPerson(p.key)}>
                <span className="col">
                  <strong>{p.name}</strong>
                  {p.spellings.length > 0 && <small className="muted">{t('people.also', { names: p.spellings.join(', ') })}</small>}
                </span>
                <small className="muted">{t('people.games', { n: p.games })}</small>
              </button>
            ))}
          </div>
        </section>
        {joined && (
          <section>
            <h2 className="eyebrow">{t('groups.sharing')}</h2>
            <div className="card flush">
              <Switch
                checked={group.autoShare}
                onChange={(v) => updateGroup(group.id, { autoShare: v })}
                label={t('groups.autoShare')}
                note={t('groups.autoShareNote')}
              />
              <Switch
                checked={group.includePlace}
                onChange={(v) => updateGroup(group.id, { includePlace: v })}
                label={t('groups.includePlace')}
              />
            </div>
          </section>
        )}
        <section>
          <h2 className="eyebrow">{t('groups.manage')}</h2>
          <div className="stack">
            <button type="button" className="btn btn-outline" onClick={() => setSheet('rename')}>
              {t('groups.rename')}
            </button>
            {!managed && (
              <>
                <button type="button" className="btn btn-quiet" onClick={() => setSheet('upgrade')}>
                  {t('groups.upgrade')}
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => setSheet('rotate')}>
                  {t('groups.rotate')}
                </button>
              </>
            )}
            <button type="button" className="btn btn-danger" onClick={() => setLeaving(true)}>
              {t('groups.leave')}
            </button>
          </div>
        </section>
      </main>
      {sheet === 'invite' && <InviteSheet group={group} onClose={() => setSheet(null)} />}
      {sheet === 'rename' && (
        <RenameSheet
          name={group.name}
          onClose={() => setSheet(null)}
          onSave={async (n) => {
            await updateGroup(group.id, { name: n });
            setSheet(null);
          }}
        />
      )}
      {sheet === 'upgrade' && <UpgradeSheet group={group} onClose={() => setSheet(null)} />}
      {sheet === 'rotate' && (
        <RotateSheet
          group={group}
          onClose={() => setSheet(null)}
          onDone={(g) => {
            setSheet(null);
            setNewInvite(g);
          }}
        />
      )}
      {newInvite && (
        <InviteSheet
          group={newInvite}
          onClose={() => {
            const id = newInvite.id;
            setNewInvite(null);
            navigate(`groups/${id}`);
          }}
        />
      )}
      {shown && games && <PersonSheet person={shown} groups={groups} aliases={aliases} onClose={() => setPerson(null)} />}
      {leaving && (
        <ConfirmDialog
          title={t('groups.leaveTitle', { name: group.name })}
          body={t('groups.leaveBody')}
          confirmLabel={t('groups.leave')}
          danger
          onCancel={() => setLeaving(false)}
          onConfirm={async () => {
            await leaveGroup(group.id);
            navigate('groups', true);
          }}
        />
      )}
    </div>
  );
}

function UpgradeSheet({ group, onClose }: { group: Group; onClose: () => void }) {
  const t = useT();
  const upgrade = useSync((s) => s.upgradeGroup);
  const [myName, setMyName] = useState('');
  const [failed, setFailed] = useState(false);
  return (
    <Sheet title={t('groups.upgrade')} onClose={onClose}>
      <p className="muted body-text">{t('groups.upgradeIntro')}</p>
      <label className="field">
        <span className="eyebrow">{t('groups.myName')}</span>
        <input value={myName} maxLength={24} onChange={(e) => setMyName(e.target.value)} />
      </label>
      {failed && (
        <p className="err" role="alert">
          {t('groups.upgradeFailed')}
        </p>
      )}
      <button
        type="button"
        className="btn btn-primary"
        disabled={myName.trim().length < 1}
        onClick={async () => {
          const g = await upgrade(group.id, myName);
          if (typeof g === 'string') return setFailed(true);
          navigate(`groups/${g.id}`);
        }}
      >
        {t('groups.upgradeConfirm', { name: group.name })}
      </button>
    </Sheet>
  );
}

function RenameSheet({ name, onClose, onSave }: { name: string; onClose: () => void; onSave: (n: string) => void }) {
  const t = useT();
  const [v, setV] = useState(name);
  return (
    <Sheet title={t('groups.rename')} onClose={onClose}>
      <label className="field">
        <span className="eyebrow">{t('groups.name')}</span>
        <input value={v} maxLength={40} onChange={(e) => setV(e.target.value)} />
      </label>
      <button type="button" className="btn btn-primary" disabled={v.trim().length < 1} onClick={() => onSave(v.trim())}>
        {t('common.save')}
      </button>
    </Sheet>
  );
}

/** Nobody can be removed from a group (everyone shares one key), so this starts a fresh one for the people who stay. */
function RotateSheet({ group, onClose, onDone }: { group: Group; onClose: () => void; onDone: (g: Group) => void }) {
  const t = useT();
  const { groups, createGroup, leaveGroup } = useSync();
  const count = useArchiveCount();
  const atLimit = groups.length >= MAX_GROUPS;
  const [opts, setOpts] = useState<GroupOptions>({ autoShare: group.autoShare, includePlace: group.includePlace, shareExisting: false });
  const [leaveOld, setLeaveOld] = useState(atLimit);
  const blocked = atLimit && !leaveOld;
  return (
    <Sheet title={t('groups.rotate')} onClose={onClose}>
      <p className="muted body-text">{t('groups.rotateIntro')}</p>
      <OptionSwitches opts={opts} setOpts={setOpts} count={count} />
      <div className="card flush">
        <Switch checked={leaveOld} onChange={setLeaveOld} label={t('groups.rotateLeave')} note={t('groups.rotateLeaveNote')} />
      </div>
      {blocked && <p className="muted small">{t('groups.max', { n: MAX_GROUPS })}</p>}
      <button
        type="button"
        className="btn btn-primary"
        disabled={blocked}
        onClick={async () => {
          if (atLimit) await leaveGroup(group.id);
          const g = await createGroup(group.name, opts);
          if (g === 'limit') return;
          if (leaveOld && !atLimit) await leaveGroup(group.id);
          onDone(g);
        }}
      >
        {t('groups.createConfirm')}
      </button>
    </Sheet>
  );
}

export function CreateSheet({
  initialName,
  onClose,
  onCreated
}: {
  initialName: string;
  onClose: () => void;
  onCreated: (g: Group) => void;
}) {
  const t = useT();
  const create = useSync((s) => s.createGroup);
  const count = useArchiveCount();
  const [name, setName] = useState(initialName);
  const createManaged = useSync((s) => s.createManaged);
  const [opts, setOpts] = useState<GroupOptions>({ autoShare: true, includePlace: false, shareExisting: false });
  const [managed, setManaged] = useState(true);
  const [myName, setMyName] = useMyName();
  return (
    <Sheet title={t('groups.create')} onClose={onClose}>
      <label className="field">
        <span className="eyebrow">{t('groups.name')}</span>
        <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} />
      </label>
      <div className="card flush">
        <Switch checked={managed} onChange={setManaged} label={t('groups.managed')} note={t('groups.managedNote')} />
      </div>
      {managed && (
        <label className="field">
          <span className="eyebrow">{t('groups.myName')}</span>
          <input value={myName} maxLength={24} onChange={(e) => setMyName(e.target.value)} />
        </label>
      )}
      <OptionSwitches opts={opts} setOpts={setOpts} count={count} />
      <button
        type="button"
        className="btn btn-primary"
        disabled={name.trim().length < 1 || (managed && myName.trim().length < 1)}
        onClick={async () => {
          const g = managed ? await createManaged(name, myName, opts) : await create(name, opts);
          if (g === 'limit') return;
          if (managed) {
            inviteOnOpen.add(g.id);
            navigate(`groups/${g.id}`);
          } else onCreated(g);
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
          const managedInv = parseManagedInvite(text);
          if (managedInv) {
            onClose();
            return navigate(
              `join/${managedInv.id}.${managedInv.inviteId}.${managedInv.secret}?n=${encodeURIComponent(managedInv.name)}&a=${managedInv.admin}`
            );
          }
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
