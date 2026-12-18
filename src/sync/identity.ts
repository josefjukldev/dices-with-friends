import { fromBase64Url, toBase64Url } from '../storage/bundle';
import type { Identity } from '../storage/types';

/**
 * Keys and signatures for managed groups. Only standard WebCrypto primitives: ECDSA P-256 for signatures,
 * ECDH P-256 + HKDF-SHA-256 + AES-256-GCM to hand a group key to one member. No custom ciphers.
 */
const enc = new TextEncoder();
const SIGN = { name: 'ECDSA', namedCurve: 'P-256' } as const;
const DH = { name: 'ECDH', namedCurve: 'P-256' } as const;
const rand = (n: number): Uint8Array => crypto.getRandomValues(new Uint8Array(n));
const b64 = (b: ArrayBuffer | Uint8Array): string => toBase64Url(b instanceof Uint8Array ? b : new Uint8Array(b));
const buf = (b: Uint8Array): BufferSource => b as BufferSource;

export async function newIdentity(name: string): Promise<Identity> {
  const s = (await crypto.subtle.generateKey(SIGN, true, ['sign', 'verify'])) as CryptoKeyPair;
  const d = (await crypto.subtle.generateKey(DH, true, ['deriveBits'])) as CryptoKeyPair;
  return {
    id: 'me',
    name,
    signPub: b64(await crypto.subtle.exportKey('raw', s.publicKey)),
    signPriv: await crypto.subtle.exportKey('jwk', s.privateKey),
    dhPub: b64(await crypto.subtle.exportKey('raw', d.publicKey)),
    dhPriv: await crypto.subtle.exportKey('jwk', d.privateKey)
  };
}

/** Short stable id of a public key (22 characters): used as member id and in invite links. */
export async function fingerprint(pub: string): Promise<string> {
  return b64(await crypto.subtle.digest('SHA-256', buf(fromBase64Url(pub)))).slice(0, 22);
}

export async function sign(id: Identity, text: string): Promise<string> {
  const key = await crypto.subtle.importKey('jwk', id.signPriv, SIGN, false, ['sign']);
  return b64(await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, buf(enc.encode(text))));
}

export async function verify(pub: string, text: string, sig: string): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey('raw', buf(fromBase64Url(pub)), SIGN, false, ['verify']);
    return await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, buf(fromBase64Url(sig)), buf(enc.encode(text)));
  } catch {
    return false;
  }
}

/** A fresh 256-bit group key (one per epoch), base64url. */
export const newEpochKey = (): string => b64(rand(32));
/** A random id or secret of `bytes` bytes, base64url. */
export const randomToken = (bytes: number): string => b64(rand(bytes));

const aesKey = (raw: Uint8Array, usage: 'encrypt' | 'decrypt') => crypto.subtle.importKey('raw', buf(raw), 'AES-GCM', false, [usage]);

async function hkdf(secret: Uint8Array, label: string, usage: 'encrypt' | 'decrypt'): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey('raw', buf(secret), 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: buf(new Uint8Array(0)), info: buf(enc.encode(label)) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    [usage]
  );
}

async function seal(key: CryptoKey, aad: string, plain: Uint8Array): Promise<{ iv: string; ct: Uint8Array }> {
  const iv = rand(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: buf(iv), additionalData: buf(enc.encode(aad)) }, key, buf(plain));
  return { iv: b64(iv), ct: new Uint8Array(ct) };
}

async function open(key: CryptoKey, aad: string, iv: string, ct: Uint8Array): Promise<Uint8Array> {
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: buf(fromBase64Url(iv)), additionalData: buf(enc.encode(aad)) },
    key,
    buf(ct)
  );
  return new Uint8Array(plain);
}

/** Encrypts with an epoch key. `aad` binds the document (group, id, epoch). */
export async function sealWithEpoch(keyB64: string, aad: string, plain: Uint8Array): Promise<{ iv: string; ct: string }> {
  const r = await seal(await aesKey(fromBase64Url(keyB64), 'encrypt'), aad, plain);
  return { iv: r.iv, ct: b64(r.ct) };
}

export async function openWithEpoch(keyB64: string, aad: string, iv: string, ct: string): Promise<Uint8Array> {
  return open(await aesKey(fromBase64Url(keyB64), 'decrypt'), aad, iv, fromBase64Url(ct));
}

/** The claim of an invite is sealed with a key made from the invite's secret: only the link's holder can write it. */
export async function sealClaim(secret: string, aad: string, plain: Uint8Array): Promise<{ iv: string; ct: string }> {
  const r = await seal(await hkdf(fromBase64Url(secret), 'dwf-claim', 'encrypt'), aad, plain);
  return { iv: r.iv, ct: b64(r.ct) };
}

export async function openClaim(secret: string, aad: string, iv: string, ct: string): Promise<Uint8Array> {
  return open(await hkdf(fromBase64Url(secret), 'dwf-claim', 'decrypt'), aad, iv, fromBase64Url(ct));
}

/** Gives one epoch key to one member: a throwaway key pair, ECDH with the member's exchange key, HKDF, AES-GCM. */
export async function wrapKey(epochKeyB64: string, recipientDhPub: string, aad: string): Promise<{ iv: string; ct: string }> {
  const eph = (await crypto.subtle.generateKey(DH, true, ['deriveBits'])) as CryptoKeyPair;
  const recipient = await crypto.subtle.importKey('raw', buf(fromBase64Url(recipientDhPub)), DH, false, []);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: recipient }, eph.privateKey, 256));
  const r = await seal(await hkdf(bits, 'dwf-wrap', 'encrypt'), aad, fromBase64Url(epochKeyB64));
  const epk = new Uint8Array(await crypto.subtle.exportKey('raw', eph.publicKey));
  const out = new Uint8Array(epk.length + r.ct.length);
  out.set(epk);
  out.set(r.ct, epk.length);
  return { iv: r.iv, ct: b64(out) };
}

const EPK_LEN = 65;

export async function unwrapKey(id: Identity, aad: string, iv: string, ct: string): Promise<string> {
  const all = fromBase64Url(ct);
  const sender = await crypto.subtle.importKey('raw', buf(all.subarray(0, EPK_LEN)), DH, false, []);
  const mine = await crypto.subtle.importKey('jwk', id.dhPriv, DH, false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: sender }, mine, 256));
  return b64(await open(await hkdf(bits, 'dwf-wrap', 'decrypt'), aad, iv, all.subarray(EPK_LEN)));
}
