import type { MarkerShape } from './xmas';

/**
 * Eight player colours, each paired with a shape (Farkle Christmas design system), so colour is never the only signal.
 * `shape` is the same outline as a CSS clip-path, used by the share image canvas.
 */
export const PALETTE: readonly { colour: string; mark: MarkerShape; shape: string; ink: string }[] = [
  { colour: '#E5343F', mark: 'circle', shape: 'circle(50% at 50% 50%)', ink: '#FFFFFF' },
  {
    colour: '#F2C14E',
    mark: 'star',
    shape: 'polygon(50% 4%, 62% 38%, 96% 40%, 70% 60%, 78% 92%, 50% 74%, 22% 92%, 30% 60%, 4% 40%, 38% 38%)',
    ink: '#0B2E22'
  },
  { colour: '#46C686', mark: 'triangle', shape: 'polygon(50% 8%, 96% 90%, 4% 90%)', ink: '#0B2E22' },
  { colour: '#FFFFFF', mark: 'square', shape: 'inset(14% round 12%)', ink: '#0B2E22' },
  { colour: '#C98B3E', mark: 'diamond', shape: 'polygon(50% 4%, 96% 50%, 50% 96%, 4% 50%)', ink: '#0B2E22' },
  {
    colour: '#F4A3B1',
    mark: 'hexagon',
    shape: 'polygon(50% 4%, 90% 28%, 90% 72%, 50% 96%, 10% 72%, 10% 28%)',
    ink: '#0B2E22'
  },
  {
    colour: '#8EC9F2',
    mark: 'heart',
    shape: 'polygon(50% 92%, 12% 60%, 4% 36%, 14% 18%, 32% 14%, 50% 30%, 68% 14%, 86% 18%, 96% 36%, 88% 60%)',
    ink: '#0B2E22'
  },
  {
    colour: '#F59E4B',
    mark: 'cross',
    shape: 'polygon(39% 11%, 61% 11%, 61% 39%, 89% 39%, 89% 61%, 61% 61%, 61% 89%, 39% 89%, 39% 61%, 11% 61%, 11% 39%, 39% 39%)',
    ink: '#0B2E22'
  }
];

export const paletteFor = (seat: number) => PALETTE[seat % PALETTE.length];
