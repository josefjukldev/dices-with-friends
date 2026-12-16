import { CHAIN, DEFS as RAW_DEFS, ILL, MARK } from './art';
import { useChristmas } from './useChristmas';

// The design system ships its shared shapes as plain elements; inside <defs> they are only referenced, never drawn.
const DEFS = `<defs>${RAW_DEFS}</defs>`;

export type MarkerShape = 'circle' | 'star' | 'triangle' | 'square' | 'diamond' | 'hexagon' | 'heart' | 'cross';
export type IllustrationName = 'snowflake' | 'star' | 'shootingstar' | 'apple' | 'gingerbread' | 'mistletoe' | 'fir';

/** Player shape in the player's colour with a white chalk outline (Farkle Christmas design system). */
export function PlayerMarker({ shape, color, size = 28 }: { shape: MarkerShape; color: string; size?: number }) {
  const inner = (MARK[shape] ?? MARK.circle).split('@F').join(color);
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      aria-hidden="true"
      className="fx-marker"
      dangerouslySetInnerHTML={{ __html: inner }}
    />
  );
}

/** Hand-drawn winter illustration. Decorative unless a label is given. */
export function Illustration({
  name,
  size = 120,
  animated = false,
  label
}: {
  name: IllustrationName;
  size?: number;
  animated?: boolean;
  label?: string;
}) {
  return (
    <svg
      width={size}
      height={(size * 140) / 160}
      viewBox="0 0 160 140"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      className={'fx-ill' + (animated ? ' fx-animated' : '')}
      dangerouslySetInnerHTML={{ __html: DEFS + (ILL[name] ?? ILL.star) }}
    />
  );
}

/** The "hot dice" icon: a small shooting star in the Christmas look, a plain gold spark in every other look. */
export function HotIcon({ size = 28 }: { size?: number }) {
  const christmas = useChristmas();
  if (christmas) return <Illustration name="shootingstar" size={size} />;
  return (
    <svg width={size} height={size} viewBox="-12 -12 24 24" aria-hidden="true" className="hot-spark">
      <path
        d="M0-10Q1.6-1.6 10 0Q1.6 1.6 0 10Q-1.6 1.6-10 0Q-1.6-1.6 0-10Z"
        fill="#FFD166"
        stroke="#FFFFFF"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** A swag of six twinkling star lights; purely decorative. */
export function StarLights({ className }: { className?: string }) {
  const christmas = useChristmas();
  if (!christmas) return null;
  return (
    <svg
      viewBox="-8 -10 396 84"
      preserveAspectRatio="xMidYMin meet"
      aria-hidden="true"
      className={'fx-lights' + (className ? ' ' + className : '')}
      dangerouslySetInnerHTML={{ __html: DEFS + CHAIN }}
    />
  );
}
