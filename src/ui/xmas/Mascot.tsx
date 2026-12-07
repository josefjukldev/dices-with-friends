import { POSES } from './gingerPoses';
import type { Pose } from './gingerPoses';

export type Mood = 'happy' | 'wave' | 'cry' | 'dance' | 'cheer' | 'think' | 'wow' | 'sleep';

// Classic cookie look, close to the reference: one piece of brown dough with a dark edge, pale-blue icing brows and
// buttons, red icing mouth, white icing zigzags. A mood changes the pose (a different single outline), the face and the
// extras (hat, star, bite, bubble ...), never the figure's parts.
const DOUGH = '#B8692C';
const EDGE = '#6F3716';
const BLUE = '#69C4E6';
const RED = '#D8262F';
const ICING = '#FFFFFF';

const POSE_OF: Record<Mood, Pose> = {
  happy: 'stand',
  wave: 'wave',
  cry: 'bitten',
  dance: 'dance',
  cheer: 'up',
  think: 'think',
  wow: 'out',
  sleep: 'stand'
};

const brow = (d: string) => <path d={d} fill="none" stroke={BLUE} strokeWidth="4.2" strokeLinecap="round" />;
const lip = (d: string, fill = 'none') => (
  <path d={d} fill={fill} stroke={RED} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
);
const closed = (d: string) => <path d={d} fill="none" stroke={BLUE} strokeWidth="3.4" strokeLinecap="round" />;
const eye = (cx: number, cy: number, r = 2.8) => (
  <>
    <circle cx={cx} cy={cy} r={r} fill="#fff" stroke={EDGE} strokeWidth="1.2" />
    <circle cx={cx} cy={cy + 0.4} r={r * 0.45} fill={EDGE} />
  </>
);
const heart = (x: number, y: number) => (
  <path transform={`translate(${x} ${y}) scale(1.25)`} d="M0 4C-7 -1 -5 -7 0 -3C5 -7 7 -1 0 4Z" fill={RED} stroke="#fff" strokeWidth="1" />
);

// face drawn for a head centred on (60, 38); the group below moves it onto the head
function Face({ mood }: { mood: Mood }) {
  switch (mood) {
    case 'cry':
      return (
        <>
          {brow('M43 28q6 -1 12 -8M77 28q-6 -1 -12 -8')}
          {closed('M44 37q6 -5 12 0M64 37q6 -5 12 0')}
          {lip('M50 57q10 -10 20 0')}
          <path className="gb-tear gb-tear-l" d="M46 41q-6 10 0 14q6 -4 0 -14Z" fill={BLUE} stroke="#fff" strokeWidth="1.2" />
          <path className="gb-tear gb-tear-r" d="M74 41q-6 10 0 14q6 -4 0 -14Z" fill={BLUE} stroke="#fff" strokeWidth="1.2" />
        </>
      );
    case 'dance':
      return (
        <>
          {brow('M42 25q7 -6 14 0M64 25q7 -6 14 0')}
          {heart(50, 37)}
          {heart(70, 37)}
          {lip('M46 49q14 4 28 0q-3 12 -14 12q-11 0 -14 -12Z', RED)}
        </>
      );
    case 'cheer':
      return (
        <>
          {brow('M42 26q7 -6 14 0M64 26q7 -6 14 0')}
          {closed('M44 39q6 -7 12 0M64 39q6 -7 12 0')}
          {lip('M46 48q14 4 28 0q-3 12 -14 12q-11 0 -14 -12Z', RED)}
        </>
      );
    case 'wow':
      return (
        <>
          {brow('M42 25q7 -6 14 -1M64 24q7 -5 14 1')}
          {eye(50, 37, 5.2)}
          {eye(70, 37, 5.2)}
          <ellipse cx="60" cy="54" rx="5.4" ry="6.6" fill="#7A1218" stroke={RED} strokeWidth="3.2" />
        </>
      );
    case 'think':
      return (
        <>
          {brow('M42 27q7 -5 14 -1M64 22q7 -5 14 1')}
          {eye(52, 36)}
          {eye(72, 36)}
          {lip('M51 54q4 -3 8 0t8 0')}
        </>
      );
    case 'sleep':
      return (
        <>
          {brow('M42 28q7 -3 14 0M64 28q7 -3 14 0')}
          {closed('M44 38q6 6 12 0M64 38q6 6 12 0')}
          {lip('M55 52q5 3 10 0')}
        </>
      );
    default:
      return (
        <>
          {brow('M42 28q7 -7 14 -1M64 27q7 -6 14 1')}
          {eye(50, 38)}
          {eye(70, 38)}
          {lip('M47 48q13 11 26 0')}
        </>
      );
  }
}

const icing = { fill: 'none', stroke: ICING, strokeWidth: 2.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

function Hat({ mood }: { mood: Mood }) {
  if (mood === 'sleep') {
    return (
      <g transform="translate(4 -6)">
        <path
          d="M36 24C38 8 58 -2 80 8C88 12 90 22 90 26C74 20 54 20 36 24Z"
          fill="#4C8FD6"
          stroke="#2A5A94"
          strokeWidth="2.6"
          strokeLinejoin="round"
        />
        <path d="M33 25q29 -8 58 0" fill="none" stroke="#fff" strokeWidth="8" strokeLinecap="round" />
        <circle cx="92" cy="22" r="6" fill="#fff" stroke="#B8C4CC" strokeWidth="2" />
      </g>
    );
  }
  return (
    <g className="gb-hat" transform="translate(4.8 -7) scale(.92)">
      <path
        d="M36 22C38 6 56 -2 76 6C82 9 84 16 84 22C70 17 52 17 36 22Z"
        fill="#C8202F"
        stroke="#7E1620"
        strokeWidth="2.6"
        strokeLinejoin="round"
      />
      <path d="M33 22q27 -9 54 0" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
      <circle cx="80" cy="5" r="6" fill="#fff" stroke="#B8C4CC" strokeWidth="2" />
      {(mood === 'dance' || mood === 'cheer') && (
        <path
          className="gb-spark"
          d="M56 -12l2.6 6.4l6.8 .6l-5.2 4.4l1.7 6.6l-5.9 -3.7l-5.9 3.7l1.7 -6.6l-5.2 -4.4l6.8 -.6Z"
          fill="#F2C14E"
          stroke="#fff"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      )}
    </g>
  );
}

const Sparkle = ({ x, y, d }: { x: number; y: number; d: number }) => (
  <g transform={`translate(${x} ${y})`}>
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

/**
 * The gingerbread hero, a guide through every step of a game. One single piece of dough: a mood picks the pose (a
 * different outline), the face and the extras. It moves as a whole with CSS (.gb-* in styles.css) and holds still under
 * reduced motion. Decorative: the screen text says what happened. `peek` shows only head and shoulders.
 */
export function Gingerbread({ mood = 'happy', size = 120, peek = false }: { mood?: Mood; size?: number; peek?: boolean }) {
  const pose = POSES[POSE_OF[mood]];
  return (
    <svg
      className={`gb gb-${mood}${peek ? ' gb-peek' : ''}`}
      width={size}
      height={peek ? (size * 84) / 120 : (size * 150) / 120}
      viewBox={peek ? '0 -10 120 84' : '0 -10 120 150'}
      aria-hidden="true"
      style={{ overflow: peek ? 'hidden' : 'visible' }}
    >
      {!peek && <ellipse cx="60" cy="133" rx="30" ry="4" fill="#000" opacity=".18" className="gb-shadow" />}
      <g className="gb-all">
        <path d={pose.body} fill={DOUGH} stroke={EDGE} strokeWidth="2.8" strokeLinejoin="round" />
        <path d={pose.inner} fill="none" stroke="#E2A15F" strokeWidth="1.6" opacity=".45" strokeLinejoin="round" />
        <path d={pose.icing} {...icing} />
        <path
          d="M44 66h1M52 74h1M70 68h1M74 80h1M47 84h1M64 92h1M56 100h1M34 118h1M86 116h1"
          stroke={EDGE}
          strokeWidth="2"
          strokeLinecap="round"
          opacity=".32"
        />
        {/* collar and buttons */}
        <path d="M45 62q3.8 -3 7.6 0t7.6 0t7.6 0t7.6 0" {...icing} />
        {[72, 81, 90].map((y) => (
          <g key={y}>
            <circle cx="60" cy={y} r="3.6" fill={BLUE} stroke="#3E8FB0" strokeWidth="1.2" />
            <circle cx="58.8" cy={y - 1.2} r="1" fill="#fff" opacity=".85" />
          </g>
        ))}
        <g transform="translate(0 -3) translate(60 38) scale(.93) translate(-60 -38)">
          <Face mood={mood} />
          <circle cx="40" cy="49" r="4.6" fill={RED} opacity=".16" />
          <circle cx="80" cy="49" r="4.6" fill={RED} opacity=".16" />
        </g>
        <Hat mood={mood} />
        {mood === 'cry' && (
          <g fill={DOUGH} stroke={EDGE} strokeWidth="1.2">
            <circle className="gb-crumb" cx="100" cy="104" r="2.4" />
            <circle className="gb-crumb gb-crumb2" cx="94" cy="108" r="1.8" />
          </g>
        )}
        {mood === 'think' && (
          <g className="gb-bubble" fill="#fff" stroke="#B8C4CC" strokeWidth="1.4">
            <circle cx="90" cy="14" r="2.4" />
            <circle cx="98" cy="5" r="3.6" />
            <ellipse cx="108" cy="-5" rx="10" ry="7" />
          </g>
        )}
        {mood === 'sleep' && (
          <g className="gb-zzz" fill="#fff" fontWeight="900" fontFamily="inherit">
            <text x="92" y="16" fontSize="16" className="z1">
              z
            </text>
            <text x="104" y="2" fontSize="12" className="z2">
              z
            </text>
          </g>
        )}
        {(mood === 'dance' || mood === 'cheer') && (
          <>
            <Sparkle x={8} y={14} d={0} />
            <Sparkle x={112} y={10} d={0.5} />
            <Sparkle x={106} y={74} d={1} />
          </>
        )}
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
