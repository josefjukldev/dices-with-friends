import { POSES } from './gingerPoses';
import type { Pose } from './gingerPoses';
import { BLUE, CHEEK, DOUGH, DOUGH_LIGHT, EDGE, GREEN, ICING, INK, MOUTH, RED, TONGUE } from './gingerStyle';

export type Mood = 'happy' | 'wave' | 'run' | 'cry' | 'cheer' | 'dance' | 'think' | 'sleep' | 'yum';

// The gingerbread hero follows the character moodboard: one piece of warm golden dough with a soft darker edge, white
// icing waves at wrists and ankles, red, green and blue buttons, rosy cheeks and big friendly eyes. A mood picks one
// of the moodboard poses (a different single outline), the face and the extras; it never splits the figure into parts.
//   wave = Hello!   run = Running!   cry = Uh-oh!   cheer = Proud!   dance = Ta-da!   think = Thinking
//   sleep = Sleepy   yum = Yum!   happy = a neutral stand

const POSE_OF: Record<Mood, Pose> = {
  happy: 'stand',
  wave: 'hello',
  run: 'run',
  cry: 'uhoh',
  cheer: 'proud',
  dance: 'tada',
  think: 'think',
  sleep: 'sleepy',
  yum: 'yum'
};

const line = (d: string, w = 2.6, c = INK) => (
  <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
);
const eye = (cx: number, cy: number, r = 5.2, px = 0, py = 0, pr = 2.5) => (
  <>
    <circle cx={cx} cy={cy} r={r} fill="#fff" stroke={INK} strokeWidth="1.5" />
    <circle cx={cx + px} cy={cy + py} r={pr} fill={INK} />
    <circle cx={cx + px - 0.8} cy={cy + py - 0.9} r={0.8} fill="#fff" />
  </>
);
const openMouth = (d: string) => <path d={d} fill={MOUTH} stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />;

// face drawn for a head centred on (60, 34)
function Face({ mood }: { mood: Mood }) {
  switch (mood) {
    case 'cry': // Uh-oh! worried brows, round eyes, wobbly open mouth
      return (
        <>
          {line('M40 26L54 20M80 26L66 20', 2.4)}
          {eye(49, 34, 6, 0, 0.6, 1.9)}
          {eye(71, 34, 6, 0, 0.6, 1.9)}
          {openMouth('M51 50Q60 43 69 50Q70 61 60 61Q50 61 51 50Z')}
        </>
      );
    case 'cheer': // Proud! wide toothy grin
      return (
        <>
          {eye(49, 34, 5.2, 0.6, 0, 2.4)}
          {eye(71, 34, 5.2, 0.6, 0, 2.4)}
          <path d="M43 45Q60 56 77 45Q77 59 60 59Q43 59 43 45Z" fill="#fff" stroke={INK} strokeWidth="1.8" strokeLinejoin="round" />
          {line('M45 49Q60 54 75 49M60 50L60 58', 1.2)}
        </>
      );
    case 'dance': // Ta-da! laughing, eyes shut
      return (
        <>
          {line('M43 36Q49 28 55 36M65 36Q71 28 77 36')}
          {openMouth('M44 44Q60 54 76 44Q75 62 60 62Q45 62 44 44Z')}
          <path d="M51 56Q60 49 69 56Q60 61 51 56Z" fill={TONGUE} />
        </>
      );
    case 'think': // Thinking: eyes up and to the side, small crooked mouth
      return (
        <>
          {line('M42 24Q48 19 55 24', 2.2)}
          {eye(49, 35, 5.2, 1.6, -2.2, 2.4)}
          {eye(71, 35, 5.2, 1.6, -2.2, 2.4)}
          {line('M53 50Q58 47 64 51', 2.4)}
        </>
      );
    case 'sleep': // Sleepy: heavy lids and a big yawn; the right eye is behind the rubbing hand
      return (
        <>
          {line('M43 36Q49 41 55 36', 2.8)}
          {line('M65 36Q71 41 77 36', 2.8)}
          {openMouth('M54 46Q60 43 66 46Q68 60 60 61Q52 60 54 46Z')}
        </>
      );
    case 'yum': // Yum! eyes shut, smile, tongue out
      return (
        <>
          {line('M43 36Q49 29 55 36M65 36Q71 29 77 36')}
          {line('M46 46Q60 58 74 46', 2.6)}
          <path d="M62 51Q71 52 70 58Q66 62 62 56Z" fill={TONGUE} stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
        </>
      );
    case 'run':
      return (
        <>
          {eye(50, 34, 5.2, 1.4, 0, 2.4)}
          {eye(71, 34, 5.2, 1.4, 0, 2.4)}
          {openMouth('M45 44Q61 56 77 44Q76 60 61 60Q46 60 45 44Z')}
          <path d="M52 55Q61 49 70 55Q61 60 52 55Z" fill={TONGUE} />
        </>
      );
    default: // Hello! big eyes, open smile
      return (
        <>
          {eye(49, 34, 5.2, 0.8, -0.6, 2.4)}
          {eye(71, 34, 5.2, 0.8, -0.6, 2.4)}
          {openMouth('M45 44Q60 56 75 44Q74 60 60 60Q46 60 45 44Z')}
          <path d="M51 55Q60 49 69 55Q60 60 51 55Z" fill={TONGUE} />
        </>
      );
  }
}

const Sparkle = ({ x, y, d, s = 1 }: { x: number; y: number; d: number; s?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path
      className="gb-spark"
      style={{ animationDelay: `${d}s` }}
      d="M0 -7Q1 -1 7 0Q1 1 0 7Q-1 1 -7 0Q-1 -1 0 -7Z"
      fill="#F2C14E"
      stroke="#fff"
      strokeWidth="1"
    />
  </g>
);

/** Moodboard extras that belong to a pose: candy cane, cloth, question mark, zzz, speed lines, shake marks. */
function Extras({ mood }: { mood: Mood }) {
  switch (mood) {
    case 'yum':
      return (
        <g>
          <path d="M100 66V28Q100 14 112 14Q124 14 122 28" fill="none" stroke="#B8C4CC" strokeWidth="9.5" strokeLinecap="round" />
          <path d="M100 66V28Q100 14 112 14Q124 14 122 28" fill="none" stroke="#fff" strokeWidth="7.5" strokeLinecap="round" />
          <path
            d="M100 66V28Q100 14 112 14Q124 14 122 28"
            fill="none"
            stroke={RED}
            strokeWidth="7.5"
            strokeLinecap="butt"
            strokeDasharray="5 6.6"
          />
        </g>
      );
    case 'sleep':
      return (
        <g>
          <g transform="translate(6 100) rotate(6)">
            <path d="M0 0H24L27 30L2 33Z" fill="#F5EFE0" stroke="#B9A67E" strokeWidth="1.6" strokeLinejoin="round" />
            <path d="M8 1V32M16 1V31M1 11L26 10M2 21L27 20" stroke="#C9B17F" strokeWidth="1.6" />
          </g>
          <g className="gb-zzz" fill="#fff" stroke="#6B7A99" strokeWidth=".8" fontWeight="900" fontFamily="inherit">
            <text x="86" y="6" fontSize="17" className="z1">
              z
            </text>
            <text x="100" y="-8" fontSize="13" className="z2">
              z
            </text>
          </g>
        </g>
      );
    case 'think':
      return (
        <text
          x="88"
          y="12"
          fontSize="30"
          fontWeight="900"
          fill="#F2C14E"
          stroke="#8A5A12"
          strokeWidth="1.2"
          fontFamily="inherit"
          className="gb-q"
        >
          ?
        </text>
      );
    case 'run':
      return (
        <g stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".8">
          <path className="gb-speed" d="M4 72H-8M6 84H-10M10 98H-4" />
          <circle cx="12" cy="124" r="3.6" fill="#fff" stroke="none" opacity=".7" />
          <circle cx="2" cy="128" r="2.4" fill="#fff" stroke="none" opacity=".6" />
        </g>
      );
    case 'cry':
      return (
        <g stroke="#fff" strokeWidth="2.4" strokeLinecap="round" fill="none" opacity=".85" className="gb-shake">
          <path d="M15 24Q9 30 15 38M7 20Q-1 30 7 42" />
          <path d="M105 24Q111 30 105 38M113 20Q121 30 113 42" />
        </g>
      );
    case 'dance':
      return (
        <>
          <Sparkle x={8} y={12} d={0} s={1.2} />
          <Sparkle x={113} y={8} d={0.5} s={1.4} />
          <Sparkle x={112} y={74} d={1} />
          <Sparkle x={6} y={76} d={0.3} s={0.9} />
        </>
      );
    case 'cheer':
      return (
        <>
          <Sparkle x={14} y={8} d={0} />
          <Sparkle x={108} y={14} d={0.6} s={0.9} />
          <g fill="none" strokeWidth="2.6" strokeLinecap="round">
            <path d="M104 6l4 4" stroke={RED} />
            <path d="M12 26l5 -3" stroke={GREEN} />
            <path d="M112 36l5 2" stroke={BLUE} />
          </g>
        </>
      );
    default:
      return null;
  }
}

const buttons = [
  [72, RED, '#9E1A22'],
  [82, GREEN, '#2B7A37'],
  [92, BLUE, '#2A6AA8']
] as const;

/**
 * The gingerbread hero, a guide through every step of a game. One single piece of dough: a mood picks the pose (a
 * different outline), the face and the extras. It moves as a whole with CSS (.gb-* in styles.css) and holds still under
 * reduced motion. Decorative: the screen text says what happened.
 */
export function Gingerbread({ mood = 'happy', size = 120 }: { mood?: Mood; size?: number }) {
  const pose = POSES[POSE_OF[mood]];
  const fronts = pose.front ? pose.front.split('|') : [];
  return (
    <svg
      className={`gb gb-${mood}`}
      width={size}
      height={(size * 150) / 120}
      viewBox="-6 -10 132 150"
      aria-hidden="true"
      style={{ overflow: 'visible' }}
    >
      <ellipse cx="60" cy="133" rx="32" ry="4.4" fill="#000" opacity=".2" className="gb-shadow" />
      <g className="gb-all">
        <path d={pose.body} fill={DOUGH} stroke={EDGE} strokeWidth="2.6" strokeLinejoin="round" fillRule="evenodd" />
        <path d={pose.inner} fill="none" stroke={DOUGH_LIGHT} strokeWidth="2" opacity=".6" strokeLinejoin="round" fillRule="evenodd" />
        <path d={pose.icing} fill="none" stroke={ICING} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        {buttons.map(([y, fill, edge]) => (
          <g key={y}>
            <circle cx="60" cy={y} r="4.2" fill={fill} stroke={edge} strokeWidth="1.2" />
            <circle cx="58.6" cy={y - 1.4} r="1.2" fill="#fff" opacity=".8" />
          </g>
        ))}
        <g transform="translate(0 0)">
          <Face mood={mood} />
          <circle cx="39" cy="47" r="5.6" fill={CHEEK} opacity=".5" />
          <circle cx="81" cy="47" r="5.6" fill={CHEEK} opacity=".5" />
        </g>
        {fronts.map((d, i) => (
          <g key={i}>
            <path d={d} fill={DOUGH} stroke={EDGE} strokeWidth="2.6" strokeLinejoin="round" />
          </g>
        ))}
        <Extras mood={mood} />
      </g>
    </svg>
  );
}

/** Fills the blank space left on a screen with the mascot; it steps aside when there is little room. */
export function MascotFill({ mood }: { mood: Mood }) {
  return (
    <div className="mfill" aria-hidden="true">
      <Gingerbread mood={mood} />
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
export function DiceHero() {
  return (
    <div className="mfill dice" aria-hidden="true">
      <div className="dice-hero">
        <div className="dice-col">
          <Die n={6} className="die6" style={dieStyle(-14, 0)} />
          <Die n={3} className="die6" style={dieStyle(9, -0.9)} />
          <Die n={1} className="die6" style={dieStyle(-6, -1.8)} />
        </div>
        <Gingerbread mood="wave" size={120} />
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
  return (
    <div className="mfill" aria-hidden="true">
      <div className="new-crew">
        <Gingerbread mood="think" size={110} />
        <Gingerbread mood="cheer" size={110} />
        <Gingerbread mood="wave" size={110} />
      </div>
    </div>
  );
}
