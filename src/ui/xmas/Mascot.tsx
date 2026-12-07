export type Mood = 'happy' | 'wave' | 'cry' | 'dance' | 'cheer' | 'think' | 'wow' | 'sleep';

const GINGER = '#C98B3E';
const INK = '#5A3A22';

function Face({ mood }: { mood: Mood }) {
  switch (mood) {
    case 'cry':
      return (
        <>
          <path d="M44 36q6 -6 12 0M64 36q6 -6 12 0" fill="none" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
          <path d="M48 57q12 -14 24 0Z" fill={INK} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
          <path className="gb-tear gb-tear-l" d="M46 40q-7 11 0 16q7 -5 0 -16Z" fill="#8EC9F2" stroke="#fff" strokeWidth="1.2" />
          <path className="gb-tear gb-tear-r" d="M74 40q-7 11 0 16q7 -5 0 -16Z" fill="#8EC9F2" stroke="#fff" strokeWidth="1.2" />
        </>
      );
    case 'dance':
    case 'cheer':
      return (
        <>
          <path d="M44 38q6 -8 12 0M64 38q6 -8 12 0" fill="none" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
          <path d="M47 46h26q-2 13 -13 13q-11 0 -13 -13Z" fill={INK} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
          <path d="M53 55q7 5 14 0" fill="#E5343F" />
        </>
      );
    case 'wow':
      return (
        <>
          <circle cx="50" cy="36" r="6.4" fill="#fff" stroke={INK} strokeWidth="2.4" />
          <circle cx="70" cy="36" r="6.4" fill="#fff" stroke={INK} strokeWidth="2.4" />
          <circle cx="50" cy="36" r="2.6" fill={INK} />
          <circle cx="70" cy="36" r="2.6" fill={INK} />
          <path d="M60 47a5.4 7 0 1 1 -0.01 0Z" fill={INK} />
        </>
      );
    case 'think':
      return (
        <>
          <circle cx="53" cy="34" r="3.6" fill={INK} />
          <circle cx="73" cy="34" r="3.6" fill={INK} />
          <path d="M44 27l11 -3M67 24l11 3" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />
          <path d="M52 52q9 -4 18 0" fill="none" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
        </>
      );
    case 'sleep':
      return (
        <>
          <path d="M44 37q6 6 12 0M64 37q6 6 12 0" fill="none" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
          <path d="M55 51q5 4 10 0" fill="none" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
        </>
      );
    default:
      return (
        <>
          <circle cx="50" cy="37" r="3.6" fill={INK} />
          <circle cx="70" cy="37" r="3.6" fill={INK} />
          <path d="M49 47q11 10 22 0" fill="none" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
        </>
      );
  }
}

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
          <rect x="39" y="96" width="16" height="32" rx="8" fill={GINGER} stroke="#fff" strokeWidth="3" />
          <path d="M40 120h14" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </g>
        <g className="gb-leg gb-leg-r">
          <rect x="65" y="96" width="16" height="32" rx="8" fill={GINGER} stroke="#fff" strokeWidth="3" />
          <path d="M66 120h14" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </g>
        <g className="gb-arm gb-arm-l">
          <rect x="10" y="66" width="34" height="15" rx="7.5" fill={GINGER} stroke="#fff" strokeWidth="3" />
          <path d="M16 68v11" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </g>
        <g className="gb-arm gb-arm-r">
          <rect x="76" y="66" width="34" height="15" rx="7.5" fill={GINGER} stroke="#fff" strokeWidth="3" />
          <path d="M104 68v11" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </g>
        <rect x="35" y="58" width="50" height="46" rx="20" fill={GINGER} stroke="#fff" strokeWidth="3" />
        <circle cx="60" cy="74" r="4.2" fill="#C8202F" stroke="#fff" strokeWidth="1.6" />
        <circle cx="60" cy="88" r="4.2" fill="#2F9E62" stroke="#fff" strokeWidth="1.6" />
        <path d="M44 98q16 8 32 0" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        <g className="gb-head">
          <circle cx="60" cy="38" r="27" fill={GINGER} stroke="#fff" strokeWidth="3" />
          <Face mood={mood} />
          <circle cx="42" cy="47" r="4.4" fill="#E5343F" opacity=".35" />
          <circle cx="78" cy="47" r="4.4" fill="#E5343F" opacity=".35" />
          <g className="gb-hat">
            <path
              d="M36 22C38 6 56 -2 76 6C82 9 84 16 84 22C70 17 52 17 36 22Z"
              fill="#C8202F"
              stroke="#fff"
              strokeWidth="3"
              strokeLinejoin="round"
            />
            <path d="M33 22q27 -9 54 0" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" />
            <circle cx="80" cy="5" r="6" fill="#F2C14E" stroke="#fff" strokeWidth="2.4" />
          </g>
        </g>
        {mood === 'think' && (
          <g className="gb-bubble" fill="#fff" stroke="#fff">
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
