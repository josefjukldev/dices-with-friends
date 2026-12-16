import { POSES } from './poses';
import type { Pose } from './poses';
import { SPRITE_RATIO } from './spriteRatio';
import { useChristmas } from './useChristmas';

const RED = '#D8262F';

/** A pose of the gingerbread character sheet: 'hello', 'cry', 'flat', 'party' ... (see poses.ts for all 40). */
export type Mood = Pose;

// The gingerbread hero is the character sheet itself: each pose is a transparent WebP cut from it (public/ginger), so
// the dough, icing, buttons and faces are exactly the artist's. A sprite is fetched only when a screen shows it, and the
// service worker keeps them all for offline play. The motion is CSS on the whole picture and stops under reduced motion.

const BASE = import.meta.env.BASE_URL;
export const spriteUrl = (mood: Mood): string => `${BASE}ginger/${String(POSES.indexOf(mood)).padStart(2, '0')}.webp`;

type Motion = 'bob' | 'hop' | 'run' | 'shake' | 'sway' | 'breathe' | 'still';
const MOTION: Record<Mood, Motion> = {
  hello: 'bob',
  run: 'run',
  jump: 'hop',
  shocked: 'shake',
  proud: 'bob',
  cheer: 'hop',
  thumbsup: 'bob',
  peace: 'bob',
  celebrate: 'hop',
  hugheart: 'sway',
  love: 'sway',
  laugh: 'shake',
  calm: 'breathe',
  lounge: 'breathe',
  whistle: 'sway',
  dance: 'hop',
  wonder: 'sway',
  idea: 'bob',
  shrug: 'sway',
  angry: 'shake',
  scribe: 'bob',
  daydream: 'breathe',
  wise: 'bob',
  hope: 'sway',
  sad: 'breathe',
  cry: 'shake',
  furious: 'shake',
  scared: 'shake',
  silly: 'sway',
  sick: 'breathe',
  yawn: 'breathe',
  flat: 'still',
  cookie: 'sway',
  candycane: 'sway',
  cocoa: 'breathe',
  gift: 'bob',
  party: 'hop',
  hero: 'bob',
  santa: 'bob',
  snowman: 'breathe'
};

/**
 * The gingerbread hero, a guide through every step of a game: the pose follows the moment (see the screens). Decorative:
 * the screen text says what happened. The picture fills the height of its box and keeps its own proportions.
 */
export function Gingerbread({ mood = 'hello', size = 120 }: { mood?: Mood; size?: number }) {
  // the gingerbread belongs to the Christmas look only; the other looks show no character
  const christmas = useChristmas();
  if (!christmas) return null;
  const ratio = SPRITE_RATIO[POSES.indexOf(mood)] ?? 0.7;
  const h = Math.round(size * 1.25);
  return (
    <img
      className={`gb gb-all gb-${MOTION[mood]}`}
      src={spriteUrl(mood)}
      width={Math.round(h * ratio)}
      height={h}
      alt=""
      aria-hidden="true"
      decoding="async"
      draggable={false}
      style={{ aspectRatio: String(ratio) }}
    />
  );
}

/** Fills the blank space left on a screen with the mascot; it steps aside when there is little room. */
export function MascotFill({ mood }: { mood: Mood }) {
  const christmas = useChristmas();
  if (!christmas) return null;
  return (
    <div className="mfill" aria-hidden="true">
      <Gingerbread mood={mood} />
    </div>
  );
}

/** A small mascot for an empty state or a notice, inside the flow of the page. */
export function MascotNote({ mood, size = 96 }: { mood: Mood; size?: number }) {
  const christmas = useChristmas();
  if (!christmas) return null;
  return (
    <div className="mascot-note" aria-hidden="true">
      <Gingerbread mood={mood} size={size} />
    </div>
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[20, 20]],
  2: [
    [11, 11],
    [29, 29]
  ],
  3: [
    [11, 11],
    [20, 20],
    [29, 29]
  ],
  4: [
    [11, 11],
    [29, 11],
    [11, 29],
    [29, 29]
  ],
  5: [
    [11, 11],
    [29, 11],
    [20, 20],
    [11, 29],
    [29, 29]
  ],
  6: [
    [11, 10],
    [29, 10],
    [11, 20],
    [29, 20],
    [11, 30],
    [29, 30]
  ]
};

/** One die face, white with red ones like a classic die. */
export function Die({ n, className, style }: { n: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg viewBox="0 0 40 40" className={className} style={style} aria-hidden="true">
      <rect x="2" y="2" width="36" height="36" rx="8" fill="#FFFFFF" stroke="#C9D3CE" strokeWidth="1.6" />
      {PIPS[n].map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="3.3" fill={n === 1 || n === 4 ? RED : '#1B2A24'} />
      ))}
    </svg>
  );
}

const dieStyle = (r: number, dl: number) => ({ '--r': `${r}deg`, '--dl': `${dl}s` }) as React.CSSProperties;

/** The Home hero: the gingerbread with the six dice of the game, three on each side. */
export function DiceHero({ mood = 'hello' }: { mood?: Mood }) {
  const christmas = useChristmas();
  return (
    <div className="mfill dice" aria-hidden="true">
      <div className={'dice-hero' + (christmas ? '' : ' dice-only')}>
        <div className="dice-col">
          <Die n={6} className="die6" style={dieStyle(-14, 0)} />
          <Die n={3} className="die6" style={dieStyle(9, -0.9)} />
          <Die n={1} className="die6" style={dieStyle(-6, -1.8)} />
        </div>
        <Gingerbread mood={christmas ? 'santa' : mood} size={120} />
        <div className="dice-col">
          <Die n={4} className="die6" style={dieStyle(12, -0.5)} />
          <Die n={5} className="die6" style={dieStyle(-8, -1.4)} />
          <Die n={2} className="die6" style={dieStyle(15, -2.3)} />
        </div>
      </div>
    </div>
  );
}

/** New game, step 1: several gingerbreads side by side, because the game is between two or more people. */
export function GingerCrew() {
  const christmas = useChristmas();
  if (!christmas) return null;
  return (
    <div className="mfill" aria-hidden="true">
      <div className="new-crew">
        <Gingerbread mood="wonder" size={110} />
        <Gingerbread mood="thumbsup" size={110} />
        <Gingerbread mood="hello" size={110} />
      </div>
    </div>
  );
}
