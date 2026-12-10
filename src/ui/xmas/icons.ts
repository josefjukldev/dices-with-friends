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
    at: [14, 15.1],
    parts: [
      {
        f: 'c',
        d: 'M7.8 17.6L8.2 17.2L8.7 17.0L9.2 17.2L9.6 17.7L9.6 18.0L8.9 25.0L9.2 25.8L9.5 26.3L10.1 26.7L10.8 27.0L11.5 27.0L12.3 26.7L12.8 26.2L13.4 25.3L13.9 25.0L14.3 25.1L14.6 25.3L15.4 26.4L15.9 26.7L16.3 26.9L16.9 27.0L17.6 26.9L18.2 26.6L18.6 26.2L18.9 25.6L19.1 24.8L18.4 17.9L18.5 17.5L18.9 17.1L19.5 17.0L20.0 17.4L21.0 19.8L21.4 20.2L21.9 20.6L22.5 20.7L23.2 20.7L23.9 20.3L24.4 19.8L24.6 19.1L24.6 18.3L23.3 14.8L23.0 14.3L22.4 13.8L18.5 11.5L18.1 11.1L18.0 10.5L18.0 10.1L18.8 8.8L19.3 7.4L19.4 6.4L19.3 5.5L19.0 4.3L18.4 3.3L17.6 2.3L16.5 1.6L15.6 1.2L14.5 1.0L13.5 1.0L12.4 1.2L11.5 1.6L10.6 2.2L9.8 3.0L9.3 3.8L8.7 5.3L8.6 6.9L9.0 8.4L10.0 10.1L10.0 10.5L9.9 11.1L9.5 11.5L5.6 13.8L5.0 14.3L4.7 14.8L3.4 18.3L3.4 18.9L3.5 19.6L4.0 20.2L4.6 20.6L5.4 20.7L6.1 20.6L6.6 20.2L7.0 19.8Z'
      },
      { f: 'w', d: circle(5.3, 18.8, 1.3) },
      { f: 'w', d: circle(22.7, 18.8, 1.3) },
      { f: 'w', d: circle(11.1, 24.0, 1.3) },
      { f: 'w', d: circle(16.9, 24.0, 1.3) },
      { f: 'k', d: circle(12.1, 6.4, 1.0) },
      { f: 'k', d: circle(15.9, 6.4, 1.0) }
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
