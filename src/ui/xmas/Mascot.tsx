export type Mood = 'happy' | 'cry' | 'dance' | 'wave';

const GINGER = '#C98B3E';
const INK = '#5A3A22';

/**
 * The gingerbread mascot. 'cry' on a bust, 'dance' on a big score or a win, 'wave' to say hello, 'happy' for a normal bank.
 * Moves with CSS (see .gb-* in styles.css); under reduced motion it holds still but the face still shows the mood.
 */
export function Gingerbread({ mood = 'happy', size = 120, label }: { mood?: Mood; size?: number; label?: string }) {
  const sad = mood === 'cry';
  const glad = mood === 'dance';
  return (
    <svg
      className={`gb gb-${mood}`}
      width={size}
      height={(size * 140) / 120}
      viewBox="0 0 120 140"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      style={{ overflow: 'visible' }}
    >
      <ellipse cx="60" cy="133" rx="30" ry="4" fill="#000" opacity=".18" className="gb-shadow" />
      <g className="gb-all">
        {/* legs */}
        <g className="gb-leg gb-leg-l">
          <rect x="39" y="96" width="16" height="32" rx="8" fill={GINGER} stroke="#fff" strokeWidth="3" />
          <path d="M40 120h14" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </g>
        <g className="gb-leg gb-leg-r">
          <rect x="65" y="96" width="16" height="32" rx="8" fill={GINGER} stroke="#fff" strokeWidth="3" />
          <path d="M66 120h14" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </g>
        {/* arms */}
        <g className="gb-arm gb-arm-l">
          <rect x="10" y="66" width="34" height="15" rx="7.5" fill={GINGER} stroke="#fff" strokeWidth="3" />
          <path d="M16 68v11" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </g>
        <g className="gb-arm gb-arm-r">
          <rect x="76" y="66" width="34" height="15" rx="7.5" fill={GINGER} stroke="#fff" strokeWidth="3" />
          <path d="M104 68v11" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        </g>
        {/* body */}
        <rect x="35" y="58" width="50" height="46" rx="20" fill={GINGER} stroke="#fff" strokeWidth="3" />
        <circle cx="60" cy="74" r="4.2" fill="#C8202F" stroke="#fff" strokeWidth="1.6" />
        <circle cx="60" cy="88" r="4.2" fill="#2F9E62" stroke="#fff" strokeWidth="1.6" />
        <path d="M44 98q16 8 32 0" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
        {/* head */}
        <g className="gb-head">
          <circle cx="60" cy="38" r="27" fill={GINGER} stroke="#fff" strokeWidth="3" />
          {sad ? (
            <>
              <path d="M44 36q6 -6 12 0M64 36q6 -6 12 0" fill="none" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
              <path d="M48 57q12 -14 24 0Z" fill={INK} stroke={INK} strokeWidth="2" strokeLinejoin="round" />
              <path className="gb-tear gb-tear-l" d="M46 40q-7 11 0 16q7 -5 0 -16Z" fill="#8EC9F2" stroke="#fff" strokeWidth="1.2" />
              <path className="gb-tear gb-tear-r" d="M74 40q-7 11 0 16q7 -5 0 -16Z" fill="#8EC9F2" stroke="#fff" strokeWidth="1.2" />
            </>
          ) : glad ? (
            <>
              <path d="M44 38q6 -8 12 0M64 38q6 -8 12 0" fill="none" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
              <path d="M47 46h26q-2 13 -13 13q-11 0 -13 -13Z" fill={INK} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
              <path d="M53 55q7 5 14 0" fill="#E5343F" stroke="none" />
            </>
          ) : (
            <>
              <circle cx="50" cy="37" r="3.6" fill={INK} />
              <circle cx="70" cy="37" r="3.6" fill={INK} />
              <path d="M49 47q11 10 22 0" fill="none" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
            </>
          )}
          <circle cx="42" cy="47" r="4.4" fill="#E5343F" opacity=".35" />
          <circle cx="78" cy="47" r="4.4" fill="#E5343F" opacity=".35" />
          {/* Santa hat */}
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
      </g>
    </svg>
  );
}
