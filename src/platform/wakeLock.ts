interface Sentinel {
  release: () => Promise<void>;
  addEventListener?: (type: 'release', cb: () => void) => void;
}
type WakeLockApi = { request: (t: 'screen') => Promise<Sentinel> };

let sentinel: Sentinel | null = null;
let wanted = false;
let listening = false;

const api = (): WakeLockApi | undefined =>
  typeof navigator === 'undefined' ? undefined : (navigator as unknown as { wakeLock?: WakeLockApi }).wakeLock;

async function acquire(): Promise<void> {
  const wl = api();
  if (!wl || sentinel || !wanted) return;
  try {
    const s = await wl.request('screen');
    // the browser takes the lock away whenever the page is hidden: forget it so it can be asked for again
    s.addEventListener?.('release', () => {
      if (sentinel === s) sentinel = null;
    });
    if (!wanted) {
      await s.release();
      return;
    }
    sentinel = s;
  } catch {
    sentinel = null;
  }
}

/** Keeps the screen on while `on`. Asks again when the app comes back to the foreground. */
export async function keepAwake(on: boolean): Promise<void> {
  wanted = on;
  if (!listening && typeof document !== 'undefined') {
    listening = true;
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void acquire();
    });
  }
  if (!on) {
    const s = sentinel;
    sentinel = null;
    try {
      await s?.release();
    } catch {
      /* already released */
    }
    return;
  }
  await acquire();
}
