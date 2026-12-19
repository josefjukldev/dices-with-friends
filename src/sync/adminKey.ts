import { fromBase64Url, toBase64Url } from '../storage/bundle';
import type { Group, Identity } from '../storage/types';
import { openWithEpoch, sealWithEpoch } from './identity';

/**
 * Admin key backup: this phone's identity plus what only the admin phone holds for the groups it manages
 * (group keys by epoch, invitation secrets), in one file locked with a passphrase.
 * PBKDF2-SHA-256 turns the passphrase into an AES-256-GCM key (standard WebCrypto, no custom ciphers).
 */
const enc = new TextEncoder();
const dec = new TextDecoder();
const buf = (b: Uint8Array): BufferSource => b as BufferSource;

export const ADMIN_KEY_ITERATIONS = 600_000;
export const MIN_PASSPHRASE = 8;
const AAD = 'dwf-admin-key|1';

export interface AdminGroupBackup {
  id: string;
  name: string;
  adminPub: string;
  createdAt: number;
  autoShare: boolean;
  includePlace: boolean;
  epoch: number;
  epochKeys: Record<string, string>;
  invites: NonNullable<Group['invites']>;
}

export interface AdminKeyPayload {
  identity: Identity;
  groups: AdminGroupBackup[];
  exportedAt: number;
}

interface AdminKeyFile {
  app: 'dices-with-friends';
  kind: 'admin-key';
  v: 1;
  kdf: { name: 'PBKDF2'; hash: 'SHA-256'; iter: number; salt: string };
  iv: string;
  ct: string;
}

export type AdminKeyError = 'format' | 'passphrase' | 'weak';

async function deriveKey(passphrase: string, salt: Uint8Array, iter: number): Promise<string> {
  const base = await crypto.subtle.importKey('raw', buf(enc.encode(passphrase.normalize('NFKC'))), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: buf(salt), iterations: iter }, base, 256);
  return toBase64Url(new Uint8Array(bits));
}

export const backupOf = (g: Group): AdminGroupBackup => ({
  id: g.id,
  name: g.name,
  adminPub: g.adminPub ?? '',
  createdAt: g.createdAt,
  autoShare: g.autoShare,
  includePlace: g.includePlace,
  epoch: g.epoch ?? 1,
  epochKeys: g.epochKeys ?? {},
  invites: g.invites ?? {}
});

/** Locks the admin key and the groups it manages. Returns the file text. */
export async function exportAdminKey(
  passphrase: string,
  identity: Identity,
  groups: Group[],
  now = Date.now(),
  iter = ADMIN_KEY_ITERATIONS
): Promise<string | { error: 'weak' }> {
  if (passphrase.length < MIN_PASSPHRASE) return { error: 'weak' };
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey(passphrase, salt, iter);
  const payload: AdminKeyPayload = { identity, groups: groups.map(backupOf), exportedAt: now };
  const { iv, ct } = await sealWithEpoch(key, AAD, enc.encode(JSON.stringify(payload)));
  const file: AdminKeyFile = {
    app: 'dices-with-friends',
    kind: 'admin-key',
    v: 1,
    kdf: { name: 'PBKDF2', hash: 'SHA-256', iter, salt: toBase64Url(salt) },
    iv,
    ct
  };
  return JSON.stringify(file);
}

const isStr = (v: unknown): v is string => typeof v === 'string';

/** Opens a file made by `exportAdminKey`. A wrong passphrase and a damaged file both fail the integrity check. */
export async function openAdminKey(text: string, passphrase: string): Promise<AdminKeyPayload | { error: AdminKeyError }> {
  let f: AdminKeyFile;
  try {
    f = JSON.parse(text) as AdminKeyFile;
  } catch {
    return { error: 'format' };
  }
  if (!f || f.app !== 'dices-with-friends' || f.kind !== 'admin-key' || f.v !== 1 || f.kdf?.name !== 'PBKDF2') return { error: 'format' };
  if (!isStr(f.iv) || !isStr(f.ct) || !isStr(f.kdf.salt) || !Number.isInteger(f.kdf.iter) || f.kdf.iter < 100_000 || f.kdf.iter > 5_000_000)
    return { error: 'format' };
  let plain: Uint8Array;
  try {
    plain = await openWithEpoch(await deriveKey(passphrase, fromBase64Url(f.kdf.salt), f.kdf.iter), AAD, f.iv, f.ct);
  } catch {
    return { error: 'passphrase' };
  }
  try {
    const p = JSON.parse(dec.decode(plain)) as AdminKeyPayload;
    if (!p.identity?.signPub || !p.identity.signPriv || !p.identity.dhPriv || !Array.isArray(p.groups)) return { error: 'format' };
    for (const g of p.groups)
      if (!isStr(g.id) || !isStr(g.adminPub) || typeof g.epochKeys !== 'object' || !g.epochKeys) return { error: 'format' };
    return p;
  } catch {
    return { error: 'format' };
  }
}
