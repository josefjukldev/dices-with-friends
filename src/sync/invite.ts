const INVITE_RE = /(?:#\/join\/)?([A-Za-z0-9_-]{22})\.([A-Za-z0-9_-]{43})(?:\?n=([^&\s#]*))?/;

export interface Invite {
  id: string;
  key: string;
  name: string;
}

/** `<app>/#/join/<groupId>.<key>?n=<name>`; everything after `#` stays on the device. */
export function inviteLink(g: Invite, base = location.origin + location.pathname): string {
  return `${base}#/join/${g.id}.${g.key}?n=${encodeURIComponent(g.name.slice(0, 40))}`;
}

/** Accepts a full invite link, the `#/join/...` part, or the bare `id.key`. */
export function parseInvite(input: string): Invite | null {
  const m = input.trim().match(INVITE_RE);
  if (!m) return null;
  let name = '';
  try {
    name = decodeURIComponent(m[3] ?? '');
  } catch {
    name = '';
  }
  return { id: m[1], key: m[2], name: name.slice(0, 40) };
}
