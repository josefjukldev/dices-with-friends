import { useEffect, useMemo, useState } from 'react';
import { ConfirmDialog, Sheet } from '../components';
import { ExportAdminKeySheet } from './AdminKeySheets';
import { InviteSheet } from './InviteSheet';
import { useSync } from '../../state/syncStore';
import type { Group } from '../../storage/types';
import { rosterOf } from '../../sync/managed';
import type { Member } from '../../sync/roster';
import { useT } from '../../i18n';

/** What this phone's role means, for the top of a managed group's page. */
export function RoleBanner({ group }: { group: Group }) {
  const t = useT();
  if (group.role === 'pending')
    return (
      <div className="banner" role="status">
        {t('members.waiting')}
      </div>
    );
  if (group.role === 'deactivated')
    return (
      <div className="banner banner-warn" role="status">
        {t('members.deactivated')}
      </div>
    );
  if (group.role === 'removed')
    return (
      <div className="banner banner-bad" role="status">
        {t('members.removed')}
      </div>
    );
  return null;
}

/** Groups created a moment ago: their detail page starts the first invite by itself. */
export const inviteOnOpen = new Set<string>();

/** Invited, pending and active people of a managed group. The admin gets the actions. */
export function MembersSection({ group }: { group: Group }) {
  const t = useT();
  const { approve, closeInvite, cutOff, activate, makeAdmin, invitePerson, busy } = useSync();
  const roster = useMemo(() => rosterOf(group), [group]);
  const admin = group.role === 'admin';
  const [link, setLink] = useState<string | null>(null);
  const [backup, setBackup] = useState(false);
  const [target, setTarget] = useState<Member | null>(null);
  const [confirm, setConfirm] = useState<{ m: Member; kind: 'deactivate' | 'remove' | 'admin' } | null>(null);
  const members = Object.values(roster.members)
    .filter((m) => admin || m.state === 'member' || m.state === 'deactivated')
    .sort((a, b) => Number(b.signPub === roster.admin) - Number(a.signPub === roster.admin) || a.name.localeCompare(b.name));
  const invited = Object.entries(roster.invites).filter(([, i]) => i.state === 'invited');
  const claims = Object.entries(group.claims ?? {});
  const working = !!busy[group.id];
  /** One tap makes a single-use link; the person types their own name when they join, so nothing is asked here. */
  const startInvite = async () => {
    const n = Object.keys(roster.invites).length + 1;
    const l = await invitePerson(group.id, t('members.defaultLabel', { n }));
    if (l) setLink(l);
  };
  // a group just created opens straight at its first invite
  useEffect(() => {
    if (admin && inviteOnOpen.delete(group.id))
      void invitePerson(group.id, t('members.defaultLabel', { n: 1 })).then((l) => l && setLink(l));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const badge = (m: Member) => (m.signPub === roster.admin ? t('members.admin') : t('members.state.' + m.state));

  return (
    <section>
      <h2 className="eyebrow">{t('members.title')}</h2>
      {group.lastError === 'quota' && (
        <p className="muted" role="status">
          {t('groups.error.quota')}
        </p>
      )}
      {admin && claims.length > 0 && (
        <div className="list">
          {claims.map(([id, c]) => (
            <div key={id} className="card col" role="group" aria-label={c.name}>
              <strong>{t('members.wants', { name: c.name })}</strong>
              <div className="grid2">
                <button type="button" className="btn btn-primary" disabled={working} onClick={() => approve(group.id, id)}>
                  {t('members.approve')}
                </button>
                <button type="button" className="btn btn-outline" disabled={working} onClick={() => closeInvite(group.id, id, 'decline')}>
                  {t('members.decline')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="list">
        {members.map((m) => {
          const row = (
            <>
              <span className="col">
                <strong>{m.name}</strong>
                <small className="muted">{badge(m)}</small>
              </span>
              {admin && m.signPub !== roster.admin && <span aria-hidden="true">›</span>}
            </>
          );
          return admin && m.signPub !== roster.admin ? (
            <button key={m.id} type="button" className="card row between tap" onClick={() => setTarget(m)}>
              {row}
            </button>
          ) : (
            <div key={m.id} className="card row between">
              {row}
            </div>
          );
        })}
        {invited.map(([id, i]) => (
          <div key={id} className="card row between">
            <span className="col">
              <strong>{i.label}</strong>
              <small className="muted">{t('members.state.invited')}</small>
            </span>
            {admin && (
              <button
                type="button"
                className="btn btn-quiet small-btn"
                disabled={working}
                aria-label={t('members.revokeAria', { name: i.label })}
                onClick={() => closeInvite(group.id, id, 'revoke')}
              >
                {t('members.revoke')}
              </button>
            )}
          </div>
        ))}
      </div>
      {admin && (
        <button type="button" className="btn btn-primary top" disabled={working} onClick={startInvite}>
          {t('members.invite')}
        </button>
      )}
      {admin && (
        <button type="button" className="btn btn-outline top" onClick={() => setBackup(true)}>
          {t('adminKey.export')}
        </button>
      )}
      {backup && <ExportAdminKeySheet onClose={() => setBackup(false)} />}
      <p className="muted small">{admin ? t('members.adminNote') : t('members.memberNote')}</p>
      {link && <InviteSheet group={group} link={link} onClose={() => setLink(null)} />}
      {target && (
        <Sheet title={target.name} onClose={() => setTarget(null)}>
          <p className="muted body-text">{t('members.state.' + target.state)}</p>
          <div className="stack">
            {target.state === 'deactivated' && (
              <button
                type="button"
                className="btn btn-primary"
                disabled={working}
                onClick={async () => {
                  await activate(group.id, target.id);
                  setTarget(null);
                }}
              >
                {t('members.activate')}
              </button>
            )}
            {target.state === 'member' && (
              <>
                <button type="button" className="btn btn-outline" onClick={() => setConfirm({ m: target, kind: 'deactivate' })}>
                  {t('members.deactivate')}
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => setConfirm({ m: target, kind: 'admin' })}>
                  {t('members.makeAdmin')}
                </button>
              </>
            )}
            {target.state !== 'removed' && (
              <button type="button" className="btn btn-danger" onClick={() => setConfirm({ m: target, kind: 'remove' })}>
                {t('members.remove')}
              </button>
            )}
          </div>
        </Sheet>
      )}
      {confirm && (
        <ConfirmDialog
          title={t('members.confirm.' + confirm.kind, { name: confirm.m.name })}
          body={t('members.confirm.' + confirm.kind + 'Body')}
          confirmLabel={t('members.' + (confirm.kind === 'admin' ? 'makeAdmin' : confirm.kind))}
          danger={confirm.kind !== 'admin'}
          onCancel={() => setConfirm(null)}
          onConfirm={async () => {
            const { m, kind } = confirm;
            setConfirm(null);
            setTarget(null);
            if (kind === 'admin') await makeAdmin(group.id, m.id);
            else await cutOff(group.id, m.id, kind);
          }}
        />
      )}
    </section>
  );
}
