/**
 * Eight Christmas characters used as player icons. Each is a few filled paths on a 28x28 grid:
 * 'c' is the player's colour, 'w' white, 'k' dark ink for small details. The outline is drawn
 * around the union of all parts, so overlapping parts never show seams. Used by the DOM badge and the share canvas.
 */
export interface IconPart {
  d: string;
  f: 'c' | 'w' | 'k';
}
export interface IconDef {
  key: string;
  parts: IconPart[];
  /** Where the player's initial goes. */
  at: [number, number];
}

const circle = (cx: number, cy: number, r: number) => `M${cx + r} ${cy}A${r} ${r} 0 1 1 ${cx - r} ${cy}A${r} ${r} 0 1 1 ${cx + r} ${cy}Z`;

export const ICONS: Record<string, IconDef> = {
  gingerbread: {
    key: 'gingerbread',
    at: [14, 15],
    parts: [
      {
        f: 'c',
        d: 'M14 9.5L8.5 9.5C5.5 9.5 3 10.5 3 12.8C3 15 5.5 15.4 8.5 14.8L10 14.4L8.6 22.2C8.3 24.2 10.6 25.2 12 24.2L14 20.6L16 24.2C17.4 25.2 19.7 24.2 19.4 22.2L18 14.4L19.5 14.8C22.5 15.4 25 15 25 12.8C25 10.5 22.5 9.5 19.5 9.5Z'
      },
      { f: 'c', d: circle(14, 6, 4.6) },
      { f: 'k', d: circle(12.3, 5.4, 0.8) },
      { f: 'k', d: circle(15.7, 5.4, 0.8) }
    ]
  },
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
