import { paletteOf } from '../palette';
import { ICONS, iconFor } from '../xmas/icons';
import type { Game } from '../../storage/types';
import { spriteUrl } from '../xmas/Mascot';
import { SPRITE_RATIO } from '../xmas/spriteRatio';
import { POSES } from '../xmas/poses';

export interface ShareLabels {
  title: string;
  dateLine: string;
  place?: string;
  footer: string;
  ranking: { rank: string; name: string; seat: number; colour?: string; score: string; style: string }[];
  awards: { title: string; who: string; detail: string }[];
  headline: string;
}

export type ShareTheme = 'gamenight' | 'christmas' | 'light' | 'dark' | 'colourful';

const THEMES = {
  gamenight: {
    rowText: '#FFFFFF',
    rowMuted: '#D3D7F2',
    accent: '#FFC857',
    bg: '#1D2145',
    surface: '#151838',
    text: '#FFFFFF',
    muted: '#D3D7F2',
    border: '#4A5190',
    primary: '#FFB627',
    onPrimary: '#171A3A',
    gray: '#3B4280'
  },
  christmas: {
    rowText: '#FFFFFF',
    rowMuted: '#D7E6DE',
    accent: '#F2C14E',
    bg: '#0F3D2E',
    surface: '#0B2E22',
    text: '#FFFFFF',
    muted: '#D7E6DE',
    border: '#3D6B5A',
    primary: '#D4A64A',
    onPrimary: '#0B2E22',
    gray: '#2F6B55'
  },
  light: {
    rowText: '#111418',
    rowMuted: '#5B636E',
    accent: '#1D5FD6',
    bg: '#F2F4F7',
    surface: '#FFFFFF',
    text: '#111418',
    muted: '#5B636E',
    border: '#D8DDE4',
    primary: '#1D5FD6',
    onPrimary: '#FFFFFF',
    gray: '#6B7480'
  },
  dark: {
    rowText: '#FFFFFF',
    rowMuted: '#A8B0BB',
    accent: '#5B9BFF',
    bg: '#14171C',
    surface: '#1E232B',
    text: '#FFFFFF',
    muted: '#A8B0BB',
    border: '#333A44',
    primary: '#5B9BFF',
    onPrimary: '#0B0E12',
    gray: '#3A414C'
  },
  colourful: {
    rowText: '#111418',
    rowMuted: '#4A525D',
    accent: '#1D5FD6',
    bg: '#0F3D99',
    surface: '#FFFFFF',
    text: '#111418',
    muted: '#4A525D',
    border: '#C9D6F2',
    primary: '#F2C94C',
    onPrimary: '#111418',
    gray: '#7FB6F5'
  }
} as const;

function badge(
  ctx: CanvasRenderingContext2D,
  name: string,
  seat: number,
  colour: string | undefined,
  x: number,
  y: number,
  s: number,
  outline = '#FFFFFF',
  christmas = false
) {
  const p = { ...paletteOf(seat, colour) };
  p.icon = iconFor(p.icon, christmas);
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s / 28, s / 28);
  const paths = p.icon.parts.map((q) => ({ path: new Path2D(q.d), fill: q.f === 'c' ? p.colour : q.f === 'w' ? '#FFFFFF' : '#0B2E22' }));
  ctx.strokeStyle = outline;
  ctx.lineWidth = 3.4;
  ctx.lineJoin = 'round';
  for (const q of paths) ctx.stroke(q.path);
  for (const q of paths) {
    ctx.fillStyle = q.fill;
    ctx.fill(q.path);
  }
  if (p.icon.image) {
    if (headImage?.complete) ctx.drawImage(headImage, 0, 0, 28, 28);
    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#C98B45';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(p.icon.at[0], p.icon.at[1], 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = p.ink;
  ctx.font = `900 ${p.icon.image ? 10 : 11}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.trim().charAt(0).toUpperCase(), p.icon.at[0], p.icon.at[1] + 0.4);
  ctx.restore();
}

function fit(ctx: CanvasRenderingContext2D, text: string, max: number): string {
  if (ctx.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + '…').width > max) t = t.slice(0, -1);
  return t + '…';
}

// the gingerbread player icon (a data URI, so it is there at once once decoded)
const headImage: HTMLImageElement | null = typeof Image === 'undefined' ? null : new Image();
if (headImage) headImage.src = ICONS.gingerbread.image!;

/** Loads the party gingerbread (the final screen's pose) and the player icon for the picture; null when the pose cannot be fetched. */
export async function loadMascot(): Promise<HTMLImageElement | null> {
  await headImage?.decode().catch(() => undefined);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = spriteUrl('party');
  });
}

export const SHARE_SIZE = { w: 1080, h: 1350 };

/** Draws the 1080x1350 dashboard. Never includes coordinates; the place label only when passed in. */
export function drawShare(
  canvas: HTMLCanvasElement,
  game: Game,
  L: ShareLabels,
  themeKey: ShareTheme,
  mascot: HTMLImageElement | null = null
): void {
  const { w, h } = SHARE_SIZE;
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const T = THEMES[themeKey];
  const font = (weight: number, px: number) => `${weight} ${px}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.fillStyle = T.bg;
  ctx.fillRect(0, 0, w, h);

  // brand band
  const bandBg =
    themeKey === 'colourful' ? '#0A2C73' : themeKey === 'christmas' ? '#0B2E22' : themeKey === 'gamenight' ? '#151838' : T.primary;
  const bandFg = themeKey === 'colourful' || themeKey === 'christmas' || themeKey === 'gamenight' ? '#FFFFFF' : T.onPrimary;
  ctx.fillStyle = bandBg;
  ctx.fillRect(0, 0, w, 290);
  ctx.strokeStyle = bandFg;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(66, 48, 44, 44, 10);
  ctx.stroke();
  ctx.fillStyle = bandFg;
  for (const [cx, cy] of [
    [78, 60],
    [98, 60],
    [88, 70],
    [78, 80],
    [98, 80]
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.font = font(800, 30);
  ctx.fillText('Dices with Friends', 126, 82);
  ctx.font = font(800, 68);
  ctx.fillText(fit(ctx, L.title, w - 128), 64, 174);
  ctx.font = font(600, 26);
  ctx.globalAlpha = 0.92;
  ctx.fillText(fit(ctx, L.dateLine + (L.place ? ` · ${L.place}` : ''), w - 128), 64, 226);
  ctx.globalAlpha = 1;
  ctx.font = font(700, 26);
  ctx.fillText(fit(ctx, L.headline, w - 128), 64, 266);

  // podium
  const top = L.ranking.filter((r) => r.rank === L.ranking[0].rank || true).slice(0, 3);
  const order = [top[1], top[0], top[2]].filter(Boolean);
  const colW = (w - 128 - 40) / 3;
  const baseY = 650;
  // with fewer than three players the podium is centred instead of leaving an empty slot on the right
  const podiumShift = ((3 - order.length) * (colW + 20)) / 2;
  order.forEach((r, i) => {
    const cx = 64 + podiumShift + i * (colW + 20) + colW / 2;
    const place = r === top[0] ? 1 : r === top[1] ? 2 : 3;
    const barH = place === 1 ? 160 : place === 2 ? 120 : 90;
    badge(
      ctx,
      r.name,
      r.seat,
      r.colour,
      cx - 44,
      baseY - barH - 150,
      88,
      themeKey === 'light' ? '#111418' : '#FFFFFF',
      themeKey === 'christmas'
    );
    ctx.fillStyle = themeKey === 'colourful' ? '#FFFFFF' : T.text;
    ctx.textAlign = 'center';
    ctx.font = font(800, 32);
    ctx.fillText(fit(ctx, r.name, colW - 10), cx, baseY - barH - 28);
    ctx.fillStyle = themeKey === 'colourful' ? '#C9D6F2' : T.muted;
    ctx.font = font(700, 28);
    ctx.fillText(r.score, cx, baseY - barH + 4);
    ctx.fillStyle = place === 1 ? T.primary : T.gray;
    ctx.beginPath();
    ctx.roundRect(cx - colW / 2, baseY - barH + 16, colW, barH - 16, [18, 18, 0, 0]);
    ctx.fill();
    ctx.fillStyle = place === 1 ? T.onPrimary : '#FFFFFF';
    ctx.font = font(800, 52);
    ctx.fillText(r.rank, cx, baseY - barH + 80);
  });

  // ranking list
  const rows = L.ranking.slice(0, 8);
  const rowH = rows.length > 5 ? 60 : 90;
  const listTop = baseY;
  ctx.fillStyle = T.surface;
  ctx.fillRect(64, listTop, w - 128, rows.length * rowH);
  ctx.fillStyle = T.primary;
  ctx.fillRect(64, listTop - 6, w - 128, 6);
  rows.forEach((r, i) => {
    const y = listTop + i * rowH;
    ctx.strokeStyle = T.border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(64, y + rowH);
    ctx.lineTo(w - 64, y + rowH);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = T.rowMuted;
    ctx.font = font(800, 32);
    ctx.fillText(r.rank, 92, y + rowH / 2 + 11);
    const bs = Math.min(56, rowH - 10);
    badge(ctx, r.name, r.seat, r.colour, 150, y + (rowH - bs) / 2, bs, T.rowText, themeKey === 'christmas');
    ctx.textAlign = 'left';
    ctx.fillStyle = T.rowText;
    ctx.font = font(800, 32);
    ctx.fillText(fit(ctx, r.name, 440), 232, y + rowH / 2 - 2);
    ctx.fillStyle = T.rowMuted;
    ctx.font = font(600, 22);
    ctx.fillText(fit(ctx, r.style, 440), 232, y + rowH / 2 + 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = T.rowText;
    ctx.font = font(800, 38);
    ctx.fillText(r.score, w - 92, y + rowH / 2 + 13);
  });

  // awards
  const aTop = listTop + rows.length * rowH + 30;
  const aw = (w - 128 - 40) / 3;
  const awardsH = L.awards.length > 0 ? (rows.length > 5 ? 120 : 140) : 0;
  L.awards.slice(0, 3).forEach((a, i) => {
    const x = 64 + i * (aw + 20);
    ctx.fillStyle = T.surface;
    const ah = rows.length > 5 ? 120 : 140;
    ctx.beginPath();
    ctx.roundRect(x, aTop, aw, ah, 18);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.fillStyle = T.rowMuted;
    ctx.font = font(700, 18);
    ctx.fillText(fit(ctx, a.title.toUpperCase(), aw - 36), x + 20, aTop + ah * 0.26);
    ctx.fillStyle = T.rowText;
    ctx.font = font(800, 30);
    ctx.fillText(fit(ctx, a.who, aw - 36), x + 20, aTop + ah * 0.57);
    ctx.fillStyle = T.accent;
    ctx.font = font(600, 22);
    ctx.fillText(fit(ctx, a.detail, aw - 36), x + 20, aTop + ah * 0.84);
  });

  // the party gingerbread (Christmas share look only) fills the blank space above the footer, bottom right, when there is room for it
  if (mascot && themeKey === 'christmas') {
    const freeTop = aTop + awardsH + 24;
    const freeH = h - 70 - freeTop;
    if (freeH >= 190) {
      const size = Math.min(freeH, 380);
      const width = size * SPRITE_RATIO[POSES.indexOf('party')]!;
      ctx.drawImage(mascot, w - 64 - width, h - 60 - size, width, size);
    }
  }

  // footer
  ctx.fillStyle = themeKey === 'colourful' ? '#C9D6F2' : T.muted;
  ctx.font = font(600, 22);
  ctx.textAlign = 'left';
  ctx.fillText(L.footer, 64, h - 40);
  void game;
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('png'))), 'image/png'));
}
