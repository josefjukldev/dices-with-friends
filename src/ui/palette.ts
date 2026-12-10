import type { IconDef } from './xmas/icons';
import { ICONS } from './xmas/icons';

/**
 * Eight player colours, each paired with a Christmas character (gingerbread, star, fir tree, snowman,
 * bauble, gift, bell, stocking), so colour is never the only signal. The initial sits inside the icon.
 */
export const PALETTE: readonly { colour: string; ink: string; icon: IconDef }[] = [
  { colour: '#D99A4E', ink: '#0B2E22', icon: ICONS.gingerbread },
  { colour: '#F2C14E', ink: '#0B2E22', icon: ICONS.star },
  { colour: '#46C686', ink: '#0B2E22', icon: ICONS.tree },
  { colour: '#FFFFFF', ink: '#0B2E22', icon: ICONS.snowman },
  { colour: '#E5343F', ink: '#FFFFFF', icon: ICONS.bauble },
  { colour: '#F4A3B1', ink: '#0B2E22', icon: ICONS.gift },
  { colour: '#8EC9F2', ink: '#0B2E22', icon: ICONS.bell },
  { colour: '#F59E4B', ink: '#0B2E22', icon: ICONS.stocking }
];

export const paletteFor = (seat: number) => PALETTE[seat % PALETTE.length];

/** A player's icon: the one picked when the game was made (stored as its colour), else the one for the seat. */
export const paletteOf = (seat: number, colour?: string) =>
  PALETTE.find((c) => c.colour.toLowerCase() === colour?.toLowerCase()) ?? paletteFor(seat);
