import { POSES } from './poses';
import { spriteUrl } from './Mascot';
import type { Mood } from './Mascot';

let warmed = false;

/** Fetches every sprite once so the service worker has them for offline play in the Christmas look. */
export function warmSprites(): void {
  if (warmed || typeof navigator === 'undefined' || navigator.onLine === false) return;
  warmed = true;
  for (const mood of POSES) void fetch(spriteUrl(mood as Mood)).catch(() => undefined);
}
