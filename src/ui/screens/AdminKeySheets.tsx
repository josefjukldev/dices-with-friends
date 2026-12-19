import { useRef, useState } from 'react';
import { Sheet } from '../components';
import { downloadBlob } from '../../platform/share';
import { useSync } from '../../state/syncStore';
import { MIN_PASSPHRASE } from '../../sync/adminKey';
import { useT } from '../../i18n';

/** Admin: saves the admin key and the group keys in a file locked with a passphrase. */
export function ExportAdminKeySheet({ onClose }: { onClose: () => void }) {
  const t = useT();
  const exportKey = useSync((s) => s.exportAdminKey);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [msg, setMsg] = useState<{ kind: 'err' | 'ok'; text: string } | null>(null);
  const weak = a.length < MIN_PASSPHRASE;
  return (
    <Sheet title={t('adminKey.export')} onClose={onClose}>
      <p className="muted body-text">{t('adminKey.exportIntro')}</p>
      <label className="field">
        <span className="eyebrow">{t('adminKey.passphrase')}</span>
        <input type="password" autoComplete="new-password" value={a} onChange={(e) => setA(e.target.value)} />
      </label>
      <label className="field">
        <span className="eyebrow">{t('adminKey.passphrase2')}</span>
        <input type="password" autoComplete="new-password" value={b} onChange={(e) => setB(e.target.value)} />
      </label>
      {msg && (
        <p className={msg.kind === 'err' ? 'err' : 'muted'} role={msg.kind === 'err' ? 'alert' : 'status'}>
          {msg.text}
        </p>
      )}
      <button
        type="button"
        className="btn btn-primary"
        onClick={async () => {
          if (weak) return setMsg({ kind: 'err', text: t('adminKey.weak') });
          if (a !== b) return setMsg({ kind: 'err', text: t('adminKey.mismatch') });
          const r = await exportKey(a);
          if (r === 'weak' || r === 'none') return setMsg({ kind: 'err', text: t('adminKey.' + r) });
          downloadBlob(new Blob([r], { type: 'application/json' }), 'dices-admin-key.json');
          setA('');
          setB('');
          setMsg({ kind: 'ok', text: t('adminKey.saved') });
        }}
      >
        {t('adminKey.save')}
      </button>
    </Sheet>
  );
}

/** New phone: reads the key file and makes this phone the admin of its groups again. */
export function RestoreAdminKeySheet({ onClose }: { onClose: () => void }) {
  const t = useT();
  const restore = useSync((s) => s.restoreAdminKey);
  const [text, setText] = useState('');
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: 'err' | 'ok'; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  return (
    <Sheet title={t('adminKey.restore')} onClose={onClose}>
      <p className="muted body-text">{t('adminKey.restoreIntro')}</p>
      <label className="field">
        <span className="eyebrow">{t('adminKey.file')}</span>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          onChange={async (e) => setText((await e.target.files?.[0]?.text()) ?? '')}
        />
      </label>
      <label className="field">
        <span className="eyebrow">{t('adminKey.passphraseAsk')}</span>
        <input type="password" autoComplete="current-password" value={pass} onChange={(e) => setPass(e.target.value)} />
      </label>
      {msg && (
        <p className={msg.kind === 'err' ? 'err' : 'muted'} role={msg.kind === 'err' ? 'alert' : 'status'}>
          {msg.text}
        </p>
      )}
      <button
        type="button"
        className="btn btn-primary"
        disabled={busy || !text || !pass}
        onClick={async () => {
          setBusy(true);
          const r = await restore(text, pass);
          setBusy(false);
          if (typeof r === 'number') {
            setPass('');
            return setMsg({ kind: 'ok', text: t('adminKey.done', { n: r }) });
          }
          setMsg({ kind: 'err', text: t('adminKey.error.' + r) });
        }}
      >
        {t('adminKey.restoreConfirm')}
      </button>
    </Sheet>
  );
}
