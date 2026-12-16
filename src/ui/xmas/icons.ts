/**
 * Eight Christmas characters used as player icons. Each is a few filled paths on a 28x28 grid:
 * 'c' is the player's colour, 'w' white, 'k' dark ink for small details. The outline is drawn
 * around the union of all parts, so overlapping parts never show seams. Used by the DOM badge and the share canvas.
 */
import { GINGER_HEAD } from './gingerHead';

export interface IconPart {
  d: string;
  f: 'c' | 'w' | 'k';
}
export interface IconDef {
  key: string;
  parts: IconPart[];
  /** Where the player's initial goes. */
  at: [number, number];
  /** A picture (data URI) that fills the 28x28 icon, instead of the coloured parts. */
  image?: string;
}

const circle = (cx: number, cy: number, r: number) => `M${cx + r} ${cy}A${r} ${r} 0 1 1 ${cx - r} ${cy}A${r} ${r} 0 1 1 ${cx + r} ${cy}Z`;

export const ICONS: Record<string, IconDef> = {
  // the gingerbread is the character sheet's own face; its initial sits on an icing badge in the corner
  gingerbread: { key: 'gingerbread', at: [21.4, 21.4], parts: [], image: GINGER_HEAD },
  star: {
    key: 'star',
    at: [14, 15],
    parts: [{ f: 'c', d: 'M14 1.5L17.6 10L26.5 10.7L19.7 16.5L21.9 25.3L14 20.5L6.1 25.3L8.3 16.5L1.5 10.7L10.4 10Z' }]
  },
  tree: {
    key: 'tree',
    at: [14, 17],
    parts: [
      { f: 'c', d: 'M14 1.5L20.5 10H17L23.5 18H17.8V25H10.2V18H4.5L11 10H7.5Z' },
      { f: 'w', d: circle(14, 2.8, 1.2) }
    ]
  },
  snowman: {
    key: 'snowman',
    at: [14, 19.5],
    parts: [
      { f: 'c', d: circle(14, 19.5, 7.5) },
      { f: 'c', d: circle(14, 8, 5.3) },
      { f: 'k', d: 'M9.5 4.2H18.5V3H16.5V1.2H11.5V3H9.5Z' },
      { f: 'k', d: circle(12.2, 8, 0.8) },
      { f: 'k', d: circle(15.8, 8, 0.8) }
    ]
  },
  bauble: {
    key: 'bauble',
    at: [14, 16.5],
    parts: [
      { f: 'c', d: circle(14, 16.5, 9.6) },
      { f: 'w', d: 'M11 2.2H17V6.4H11Z' },
      { f: 'k', d: 'M12.5 3.4H15.5V5.6H12.5Z' }
    ]
  },
  gift: {
    key: 'gift',
    at: [14, 19],
    parts: [
      { f: 'c', d: 'M3.5 12H24.5V25.5H3.5Z' },
      { f: 'c', d: 'M2 8.5H26V13H2Z' },
      { f: 'w', d: 'M14 8.5C10 1.5 4.5 3.5 7.5 8.5ZM14 8.5C18 1.5 23.5 3.5 20.5 8.5Z' },
      { f: 'k', d: 'M12.6 8.5H15.4V12H12.6Z' }
    ]
  },
  bell: {
    key: 'bell',
    at: [14, 13.5],
    parts: [
      { f: 'c', d: 'M14 2C9.6 2 7.4 5.6 7.4 10.5C7.4 15.8 6 18 3.2 20.6V22.6H24.8V20.6C22 18 20.6 15.8 20.6 10.5C20.6 5.6 18.4 2 14 2Z' },
      { f: 'c', d: circle(14, 24.2, 3) },
      { f: 'w', d: circle(14, 1.8, 1.4) }
    ]
  },
  stocking: {
    key: 'stocking',
    at: [13, 14],
    parts: [
      { f: 'c', d: 'M7.5 4H18V14.5H24C26 14.5 27 16.2 27 18.2V22.5C27 24.8 25.2 26.5 22.8 26.5H11.2C8.9 26.5 7.5 24.8 7.5 22.5Z' },
      { f: 'w', d: 'M6.5 2.5H19V7.2H6.5Z' }
    ]
  }
};

const poly = (pts: string) => 'M' + pts.trim().split(/\s+/).join('L') + 'Z';

/**
 * The same eight icon keys for every look but Christmas: plain game shapes, no Christmas characters. A player is stored
 * by colour, so the icon follows the look: the gingerbread in Christmas is a circle everywhere else, and so on.
 */
const PLAIN: Record<string, IconDef> = {
  gingerbread: { key: 'circle', at: [14, 14.4], parts: [{ f: 'c', d: circle(14, 14, 11.5) }] },
  star: {
    key: 'star',
    at: [14, 15],
    parts: [{ f: 'c', d: poly('14,1.5 17.6,10 26.5,10.7 19.7,16.5 21.9,25.3 14,20.5 6.1,25.3 8.3,16.5 1.5,10.7 10.4,10') }]
  },
  tree: { key: 'triangle', at: [14, 17.5], parts: [{ f: 'c', d: poly('14,2.5 26,25 2,25') }] },
  snowman: { key: 'hexagon', at: [14, 14.4], parts: [{ f: 'c', d: poly('14,1.8 25.2,8 25.2,20 14,26.2 2.8,20 2.8,8') }] },
  bauble: {
    key: 'heart',
    at: [14, 14],
    parts: [{ f: 'c', d: 'M14 26C2.5 17.5 2.5 6.5 9 4.5C12 3.6 14 6.5 14 7.8C14 6.5 16 3.6 19 4.5C25.5 6.5 25.5 17.5 14 26Z' }]
  },
  gift: {
    key: 'square',
    at: [14, 14.4],
    parts: [{ f: 'c', d: 'M6.5 2.5H21.5A4 4 0 0 1 25.5 6.5V21.5A4 4 0 0 1 21.5 25.5H6.5A4 4 0 0 1 2.5 21.5V6.5A4 4 0 0 1 6.5 2.5Z' }]
  },
  bell: { key: 'diamond', at: [14, 14.4], parts: [{ f: 'c', d: poly('14,1.5 26.5,14 14,26.5 1.5,14') }] },
  stocking: {
    key: 'cross',
    at: [14, 14.4],
    parts: [{ f: 'c', d: poly('10,2 18,2 18,10 26,10 26,18 18,18 18,26 10,26 10,18 2,18 2,10 10,10') }]
  }
};

/** The icon to draw for a palette icon: the Christmas character in the Christmas look, a plain shape otherwise. */
export const iconFor = (icon: IconDef, christmas: boolean): IconDef => (christmas ? icon : (PLAIN[icon.key] ?? icon));
