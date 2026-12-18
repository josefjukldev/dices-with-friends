import { useState } from 'react';
import { Sheet } from '../components';
import type { Group } from '../../storage/types';
import { inviteLink } from '../../sync/invite';
import { downloadBlob } from '../../platform/share';
import { useT } from '../../i18n';

/** Share sheet for an invite link. Open groups use the group's own link; managed groups pass a one-person link. */
export function InviteSheet({ group, link: given, onClose }: { group: Group; link?: string; onClose: () => void }) {
  const t = useT();
  const [msg, setMsg] = useState('');
  const link = given ?? inviteLink(group);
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
