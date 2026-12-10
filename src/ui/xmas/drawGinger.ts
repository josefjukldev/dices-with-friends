import { POSES } from './gingerPoses';
import { BLUE, CHEEK, DOUGH, DOUGH_LIGHT, EDGE, GREEN, ICING, INK, MOUTH, RED, TONGUE } from './gingerStyle';

const SPARKLE = 'M0 -7Q1 -1 7 0Q1 1 0 7Q-1 1 -7 0Q-1 -1 0 -7Z';

/**
 * Draws the Ta-da gingerbread (arms up, jumping, laughing) on a canvas, for the share image. `x`, `y` is the top left of
 * a box `size` tall; the figure is drawn on the same 132x150 grid as the SVG mascot. Same silhouette, same colours.
 */
export function drawTaDa(ctx: CanvasRenderingContext2D, x: number, y: number, size: number): void {
  const pose = POSES.tada;
  const s = size / 150;
  const stroke = (d: string, color: string, w: number, alpha = 1) => {
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = w;
    ctx.stroke(new Path2D(d));
    ctx.globalAlpha = 1;
  };
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.translate(6, 10);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const body = new Path2D(pose.body);
  ctx.fillStyle = DOUGH;
  ctx.fill(body, 'evenodd');
  stroke(pose.body, EDGE, 2.6);
  stroke(pose.inner, DOUGH_LIGHT, 2, 0.6);
  stroke(pose.icing, ICING, 2.6);
  for (const [by, fill] of [
    [72, RED],
    [82, GREEN],
    [92, BLUE]
  ] as const) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(60, by, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.beginPath();
    ctx.arc(58.6, by - 1.4, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }
  // face: laughing, eyes shut, rosy cheeks
  ctx.fillStyle = CHEEK;
  ctx.globalAlpha = 0.5;
  for (const cx of [39, 81]) {
    ctx.beginPath();
    ctx.arc(cx, 47, 5.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  stroke('M43 36Q49 28 55 36M65 36Q71 28 77 36', INK, 2.6);
  const mouth = 'M44 44Q60 54 76 44Q75 62 60 62Q45 62 44 44Z';
  ctx.fillStyle = MOUTH;
  ctx.fill(new Path2D(mouth));
  stroke(mouth, INK, 1.8);
  ctx.fillStyle = TONGUE;
  ctx.fill(new Path2D('M51 56Q60 49 69 56Q60 61 51 56Z'));
  // sparkles
  for (const [sx, sy, k] of [
    [8, 12, 1.2],
    [113, 8, 1.4],
    [112, 74, 1],
    [6, 76, 0.9]
  ] as const) {
    ctx.save();
    ctx.translate(sx, sy);
    ctx.scale(k, k);
    ctx.fillStyle = '#F2C14E';
    ctx.fill(new Path2D(SPARKLE));
    stroke(SPARKLE, '#FFFFFF', 1);
    ctx.restore();
  }
  ctx.restore();
}
