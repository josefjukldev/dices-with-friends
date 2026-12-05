import { compressionSupported, compressText, decompressToText, fromBase64Url, toBase64Url } from '../storage/bundle';

const enc = new TextEncoder();
const FORMAT_VERSION = 1;

const random = (n: number): Uint8Array => crypto.getRandomValues(new Uint8Array(n));

/** A new group: 128-bit id (22 characters) and 256-bit key (43 characters), both base64url. */
export function newGroupCredentials(): { id: string; key: string } {
  return { id: toBase64Url(random(16)), key: toBase64Url(random(32)) };
}

/** Binds a document to its group and game id, so it cannot be moved without failing to decrypt. */
const aad = (groupId: string, gameId: string): BufferSource => enc.encode(`${FORMAT_VERSION}|${groupId}|${gameId}`) as BufferSource;

const importKey = (key: string, usage: 'encrypt' | 'decrypt') =>
  crypto.subtle.importKey('raw', fromBase64Url(key) as BufferSource, 'AES-GCM', false, [usage]);

/** Text -> bytes: a format byte (1 = deflate, 0 = plain UTF-8) followed by the data. */
export async function packText(text: string): Promise<Uint8Array> {
  const useDeflate = compressionSupported();
  const body = useDeflate ? await compressText(text) : enc.encode(text);
  const out = new Uint8Array(body.length + 1);
  out[0] = useDeflate ? 1 : 0;
  out.set(body, 1);
  return out;
}

export async function unpackText(bytes: Uint8Array): Promise<string> {
  const body = bytes.subarray(1);
  if (bytes[0] === 0) return new TextDecoder().decode(body);
  if (bytes[0] !== 1) throw new Error('unknown-format');
  const r = await decompressToText(body);
  if (!r.ok) throw new Error(r.error);
  return r.text;
}

/** AES-256-GCM with a fresh 96-bit IV (16 base64url characters). */
export async function encryptGame(
  group: { id: string; key: string },
  gameId: string,
  plain: Uint8Array
): Promise<{ iv: string; ct: string }> {
  const iv = random(12);
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: iv as BufferSource, additionalData: aad(group.id, gameId) },
    await importKey(group.key, 'encrypt'),
    plain as BufferSource
  );
  return { iv: toBase64Url(iv), ct: toBase64Url(new Uint8Array(ct)) };
}

/** Throws when the key, the group, the game id or the data does not match. */
export async function decryptGame(group: { id: string; key: string }, gameId: string, iv: string, ct: string): Promise<Uint8Array> {
  const plain = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64Url(iv) as BufferSource, additionalData: aad(group.id, gameId) },
    await importKey(group.key, 'decrypt'),
    fromBase64Url(ct) as BufferSource
  );
  return new Uint8Array(plain);
}
