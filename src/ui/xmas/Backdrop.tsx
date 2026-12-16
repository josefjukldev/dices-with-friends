import { Illustration } from './index';
import { DiceFace } from '../DiceFace';
import type { Face } from '../../engine/types';
import { useSettings } from '../../state/settingsStore';
import { resolveTheme } from '../theme';
import type { IllustrationName } from './index';

// Fixed, hand-placed so the layout is stable between renders. x/y are percentages of the screen.
const FLAKES = [4, 11, 18, 26, 33, 41, 48, 55, 62, 69, 76, 83, 90, 96].map((x, i) => ({
  x,
  y: (i * 37) % 90,
  size: 3 + ((i * 5) % 5),
  dur: 9 + ((i * 7) % 6),
  delay: -((i * 3.1) % 12),
  drift: (i % 2 ? 1 : -1) * (14 + ((i * 11) % 22))
}));

const SYMBOLS: { name: IllustrationName; x: number; y: number; size: number; delay: number }[] = [
  { name: 'star', x: 84, y: 50, size: 56, delay: 0 },
  { name: 'snowflake', x: 6, y: 66, size: 70, delay: -2 },
  { name: 'fir', x: 70, y: 82, size: 74, delay: -4 },
  { name: 'mistletoe', x: 14, y: 84, size: 66, delay: -1 }
];

/** Soft Christmas scenery behind every screen but the turn entry: falling snow, floating symbols and a passing comet. */
// Outside the Christmas look, a few loose dice float instead of the winter symbols.
const DICE: { face: Face; x: number; y: number; size: number; delay: number }[] = [
  { face: 5, x: 84, y: 50, size: 44, delay: 0 },
  { face: 3, x: 6, y: 66, size: 52, delay: -2 },
  { face: 6, x: 72, y: 84, size: 48, delay: -4 },
  { face: 1, x: 14, y: 86, size: 40, delay: -1 }
];

export function Backdrop() {
  const christmas = useSettings((s) => resolveTheme(s.settings.theme) === 'christmas');
  if (!christmas)
    return (
      <div className="backdrop" aria-hidden="true">
        {DICE.map((d, i) => (
          <span key={i} className="drift drift-die" style={{ left: `${d.x}%`, top: `${d.y}%`, animationDelay: `${d.delay}s` }}>
            <DiceFace face={d.face} size={d.size} />
          </span>
        ))}
      </div>
    );
  return (
    <div className="backdrop" aria-hidden="true">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          className="flake"
          style={
            {
              left: `${f.x}%`,
              '--y': `${f.y}%`,
              width: f.size,
              height: f.size,
              animationDuration: `${f.dur}s`,
              animationDelay: `${f.delay}s`,
              '--drift': `${f.drift}px`
            } as React.CSSProperties
          }
        />
      ))}
      {SYMBOLS.map((s, i) => (
        <span key={i} className="drift" style={{ left: `${s.x}%`, top: `${s.y}%`, animationDelay: `${s.delay}s` }}>
          <Illustration name={s.name} size={s.size} animated />
        </span>
      ))}
      <span className="comet-pass">
        <Illustration name="comet" size={110} />
      </span>
    </div>
  );
}
