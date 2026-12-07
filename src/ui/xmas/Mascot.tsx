export type Mood = 'happy' | 'wave' | 'cry' | 'dance' | 'cheer' | 'think' | 'wow' | 'sleep';

// Glossy cookie look: brown dough with a dark edge, pale-blue icing brows and buttons, red icing mouth, white icing zigzags.
const DOUGH = '#B8692C';
const EDGE = '#6F3716';
const BLUE = '#69C4E6';
const RED = '#D8262F';
const ICING = '#FFFFFF';

const brow = (d: string) => <path d={d} fill="none" stroke={BLUE} strokeWidth="4.4" strokeLinecap="round" />;
const lip = (d: string, fill = 'none') => (
  <path d={d} fill={fill} stroke={RED} strokeWidth="3.8" strokeLinecap="round" strokeLinejoin="round" />
);
const eye = (cx: number, cy: number, r = 2.8) => (
  <>
    <circle cx={cx} cy={cy} r={r} fill="#fff" stroke={EDGE} strokeWidth="1.2" />
    <circle cx={cx} cy={cy + 0.4} r={r * 0.45} fill={EDGE} />
  </>
);
const closed = (d: string) => <path d={d} fill="none" stroke={BLUE} strokeWidth="3.6" strokeLinecap="round" />;

function Face({ mood }: { mood: Mood }) {
  switch (mood) {
    case 'cry':
      return (
        <>
          {brow('M41 28q7 -2 14 -9M79 28q-7 -2 -14 -9')}
          {closed('M44 37q6 -5 12 0M64 37q6 -5 12 0')}
          {lip('M49 58q11 -11 22 0')}
          <path className="gb-tear gb-tear-l" d="M46 40q-7 11 0 16q7 -5 0 -16Z" fill={BLUE} stroke="#fff" strokeWidth="1.2" />
          <path className="gb-tear gb-tear-r" d="M74 40q-7 11 0 16q7 -5 0 -16Z" fill={BLUE} stroke="#fff" strokeWidth="1.2" />
        </>
      );
    case 'dance':
    case 'cheer':
      return (
        <>
          {brow('M42 27q7 -6 14 0M64 27q7 -6 14 0')}
          {closed('M44 39q6 -7 12 0M64 39q6 -7 12 0')}
          {lip('M46 47q14 4 28 0q-3 13 -14 13q-11 0 -14 -13Z', RED)}
          <path d="M52 54q8 4 16 0" fill="none" stroke="#FFB4B8" strokeWidth="2.2" strokeLinecap="round" />
        </>
      );
    case 'wow':
      return (
        <>
          {brow('M41 24q7 -6 14 -1M65 23q7 -5 14 1')}
          {eye(50, 36, 5.2)}
          {eye(70, 36, 5.2)}
          <ellipse cx="60" cy="53" rx="5.6" ry="7" fill="#7A1218" stroke={RED} strokeWidth="3.4" />
        </>
      );
    case 'think':
      return (
        <>
          {brow('M41 27q7 -5 14 -1M65 22q7 -5 14 1')}
          {eye(52, 35)}
          {eye(72, 35)}
          {lip('M51 54q4 -3 8 0t8 0')}
        </>
      );
    case 'sleep':
      return (
        <>
          {brow('M41 27q7 -3 14 0M65 27q7 -3 14 0')}
          {closed('M44 37q6 6 12 0M64 37q6 6 12 0')}
          {lip('M55 52q5 3 10 0')}
        </>
      );
    default:
      return (
        <>
          {brow('M41 28q7 -7 14 -1M65 27q7 -6 14 1')}
          {eye(50, 37)}
          {eye(70, 37)}
          {lip('M47 47q13 12 26 0')}
        </>
      );
  }
}

const dough = { fill: DOUGH, stroke: EDGE, strokeWidth: 2.6, strokeLinejoin: 'round' as const };
const icing = { fill: 'none', stroke: ICING, strokeWidth: 2.6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const crumbs = (
  <path d="M44 66h1M52 72h1M70 66h1M74 78h1M46 82h1M64 94h1M54 100h1" stroke={EDGE} strokeWidth="2" strokeLinecap="round" opacity=".35" />
);

/**
 * The gingerbread mascot, the guide through every step of a game. Mood is shown with the face and pose; it moves with
 * CSS (.gb-* in styles.css) and holds still under reduced motion. Decorative: the screen text says what happened.
 * `peek` shows only head and shoulders, for tight places.
 */
export function Gingerbread({ mood = 'happy', size = 120, peek = false }: { mood?: Mood; size?: number; peek?: boolean }) {
  const vb = peek ? '0 -10 120 84' : '0 -10 120 150';
  return (
    <svg
      className={`gb gb-${mood}${peek ? ' gb-peek' : ''}`}
      width={size}
      height={peek ? (size * 84) / 120 : (size * 150) / 120}
      viewBox={vb}
      aria-hidden="true"
      style={{ overflow: peek ? 'hidden' : 'visible' }}
    >
      {!peek && <ellipse cx="60" cy="133" rx="30" ry="4" fill="#000" opacity=".18" className="gb-shadow" />}
      <g className="gb-all">
        <g className="gb-leg gb-leg-l">
          <rect x="38" y="96" width="17" height="32" rx="8.5" {...dough} />
          <path d="M39.5 119q3.5 -3 7 0t7 0" {...icing} />
        </g>
        <g className="gb-leg gb-leg-r">
          <rect x="65" y="96" width="17" height="32" rx="8.5" {...dough} />
          <path d="M66.5 119q3.5 -3 7 0t7 0" {...icing} />
        </g>
        <g className="gb-arm gb-arm-l">
          <rect x="9" y="65" width="35" height="16" rx="8" {...dough} />
          <path d="M16 67.5q3 2.6 0 5.2t0 5.2" {...icing} />
        </g>
        <g className="gb-arm gb-arm-r">
          <rect x="76" y="65" width="35" height="16" rx="8" {...dough} />
          <path d="M104 67.5q3 2.6 0 5.2t0 5.2" {...icing} />
        </g>
        <rect x="34" y="57" width="52" height="47" rx="21" {...dough} />
        {crumbs}
        <path d="M44 63q4 -3.2 8 0t8 0t8 0t8 0" {...icing} />
        {[71, 80, 89].map((y) => (
          <g key={y}>
            <circle cx="60" cy={y} r="3.7" fill={BLUE} stroke="#3E8FB0" strokeWidth="1.2" />
            <circle cx="58.8" cy={y - 1.2} r="1" fill="#fff" opacity=".85" />
          </g>
        ))}
        <path d="M43 99q4.5 -3 9 0t9 0t9 0t4 0" {...icing} />
        <g className="gb-head">
          <circle cx="60" cy="38" r="28" {...dough} />
          <path d="M40 24q6 -9 17 -10" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".2" />
          <Face mood={mood} />
          <circle cx="40" cy="48" r="4.6" fill={RED} opacity=".18" />
          <circle cx="80" cy="48" r="4.6" fill={RED} opacity=".18" />
          <g className="gb-hat">
            <g transform="translate(0 -5)">
              <path
                d="M36 22C38 6 56 -2 76 6C82 9 84 16 84 22C70 17 52 17 36 22Z"
                fill="#C8202F"
                stroke="#7E1620"
                strokeWidth="2.6"
                strokeLinejoin="round"
              />
              <path d="M33 22q27 -9 54 0" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
              <circle cx="80" cy="5" r="6" fill="#fff" stroke="#B8C4CC" strokeWidth="2" />
            </g>
          </g>
        </g>
        {mood === 'think' && (
          <g className="gb-bubble" fill="#fff" stroke="#B8C4CC" strokeWidth="1.4">
            <circle cx="92" cy="22" r="2.4" />
            <circle cx="99" cy="13" r="3.6" />
            <ellipse cx="108" cy="-1" rx="10" ry="7" />
          </g>
        )}
        {mood === 'sleep' && (
          <g className="gb-zzz" fill="#fff" fontWeight="900" fontFamily="inherit">
            <text x="86" y="14" fontSize="16" className="z1">
              z
            </text>
            <text x="98" y="2" fontSize="12" className="z2">
              z
            </text>
          </g>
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
