let enabled = true;
export const setHaptics = (on: boolean) => {
  enabled = on;
};

type Kind = 'tick' | 'bust' | 'bank' | 'alarm';
const PATTERNS: Record<Kind, number | number[]> = { tick: 12, bust: [60, 40, 60], bank: [20, 30, 40], alarm: [300, 120, 300, 120, 500] };

export function haptic(kind: Kind): void {
  if (!enabled || typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
  try {
    navigator.vibrate(PATTERNS[kind]);
  } catch {
    /* ignored */
  }
}

let soundOn = false;
export const setSound = (on: boolean) => {
  soundOn = on;
};

let ctx: AudioContext | undefined;
const audio = (): AudioContext | undefined => {
  if (typeof AudioContext === 'undefined') return undefined;
  return (ctx ??= new AudioContext());
};

/** Call from a tap: iPhones only let a page make sound after the person has touched it, so the one shared context is made and woken here. */
export function unlockAudio(): void {
  if (!soundOn) return;
  try {
    const c = audio();
    if (c && c.state === 'suspended') void c.resume();
  } catch {
    /* ignored */
  }
}

export function beep(): void {
  if (!soundOn) return;
  try {
    const c = audio();
    if (!c) return;
    if (c.state === 'suspended') void c.resume();
    const osc = c.createOscillator();
    osc.frequency.value = 880;
    osc.connect(c.destination);
    osc.start();
    osc.stop(c.currentTime + 0.4);
  } catch {
    /* ignored */
  }
}
