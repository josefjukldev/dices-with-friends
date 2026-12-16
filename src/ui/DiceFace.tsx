import type { Counts, Face } from '../engine/types';

// pip positions on a 3x3 grid (0 = left/top, 1 = middle, 2 = right/bottom)
const PIPS: Record<Face, [number, number][]> = {
  1: [[1, 1]],
  2: [
    [0, 0],
    [2, 2]
  ],
  3: [
    [0, 0],
    [1, 1],
    [2, 2]
  ],
  4: [
    [0, 0],
    [2, 0],
    [0, 2],
    [2, 2]
  ],
  5: [
    [0, 0],
    [2, 0],
    [1, 1],
    [0, 2],
    [2, 2]
  ],
  6: [
    [0, 0],
    [2, 0],
    [0, 1],
    [2, 1],
    [0, 2],
    [2, 2]
  ]
};

/** One die showing a face, drawn as pips. Decorative: the button or text around it carries the name. */
export function DiceFace({ face, size }: { face: Face; size?: number }) {
  const r = face === 1 ? 2.6 : 2;
  return (
    <svg className={'die die-' + face} viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false">
      <rect x="1" y="1" width="22" height="22" rx="5" className="die-body" />
      {PIPS[face].map(([x, y], i) => (
        <circle key={i} cx={6 + x * 6} cy={6 + y * 6} r={r} className="die-pip" />
      ))}
    </svg>
  );
}

/** The faces of a scoring set-aside, in order: {1: 1, 5: 1} becomes 1, 5. */
export function facesOf(counts: Counts): Face[] {
  const out: Face[] = [];
  for (const f of [1, 2, 3, 4, 5, 6] as Face[]) for (let i = 0; i < (counts[f] ?? 0); i++) out.push(f);
  return out;
}

/** A row of dice for a set-aside, e.g. three 4s. */
export function DiceRow({ counts }: { counts: Counts }) {
  const faces = facesOf(counts);
  return (
    <span className={'dice-row n' + faces.length} aria-hidden="true">
      {faces.map((f, i) => (
        <DiceFace key={i} face={f} />
      ))}
    </span>
  );
}
