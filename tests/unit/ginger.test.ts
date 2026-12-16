import { existsSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ICONS } from '../../src/ui/xmas/icons';
import { POSES } from '../../src/ui/xmas/poses';
import { SPRITE_RATIO } from '../../src/ui/xmas/spriteRatio';

// The gingerbread is the 40 poses of the character sheet, one WebP each (scripts/make-ginger-sprites.py).
describe('gingerbread sprites', () => {
  it('has a sprite and a proportion for every pose, and no other file', () => {
    expect(POSES).toHaveLength(40);
    expect(new Set(POSES).size).toBe(40);
    expect(SPRITE_RATIO).toHaveLength(40);
    const files = readdirSync('public/ginger').sort();
    expect(files).toEqual(POSES.map((_, i) => `${String(i).padStart(2, '0')}.webp`));
  });
  it('keeps every sprite small enough to load on demand', () => {
    for (const f of readdirSync('public/ginger')) expect(statSync(`public/ginger/${f}`).size).toBeLessThan(20 * 1024);
    expect(existsSync('public/ginger/00.webp')).toBe(true);
  });
  it('uses the sheet face as the seat 1 player icon', () => {
    expect(ICONS.gingerbread.image).toMatch(/^data:image\/webp;base64,/);
    expect(ICONS.gingerbread.image!.length).toBeLessThan(6000);
  });
});

describe('Christmas-only icons', () => {
  it('gives every Christmas icon a plain shape for the other looks', async () => {
    const { ICONS, iconFor } = await import('../../src/ui/xmas/icons');
    for (const icon of Object.values(ICONS)) {
      const plain = iconFor(icon, false);
      expect(plain.image).toBeUndefined();
      expect(plain.parts.length).toBeGreaterThan(0);
      expect(iconFor(icon, true)).toBe(icon);
    }
    expect(new Set(Object.values(ICONS).map((i) => iconFor(i, false).key)).size).toBe(8);
  });
});
