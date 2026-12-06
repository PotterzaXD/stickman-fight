import type { Game } from './game';
import { PRO_SLASH_LIFE, proSlashesOf } from './dec06';

type Ctx = CanvasRenderingContext2D;

/** The Pro Sword: a long silver blade with a gold edge, a gold guard with a blue gem, and a dark grip. */
export function drawProSword(ctx: Ctx, len: number, s: number, ready: boolean, time: number) {
  const OUT = 'rgba(0,0,0,0.85)';
  // Grip and pommel
  ctx.fillStyle = '#263238';
  ctx.fillRect(-12 * s, -2.6 * s, 20 * s, 5.2 * s);
  ctx.fillStyle = '#ffca28';
  ctx.beginPath();
  ctx.arc(-14 * s, 0, 3.6 * s, 0, Math.PI * 2);
  ctx.fill();
  // Guard
  ctx.fillStyle = '#ffb300';
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(8 * s, -12 * s);
  ctx.lineTo(13 * s, -12 * s);
  ctx.lineTo(13 * s, 12 * s);
  ctx.lineTo(8 * s, 12 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.fillStyle = '#40c4ff';
  ctx.shadowColor = '#40c4ff';
  ctx.shadowBlur = (ready ? 10 : 4) * s;
  ctx.beginPath();
  ctx.arc(10.5 * s, 0, 2.6 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Blade
  const L = len;
  ctx.save();
  if (ready) {
    ctx.shadowColor = '#ffe082';
    ctx.shadowBlur = 10 * s;
  }
  const g = ctx.createLinearGradient(0, -5 * s, 0, 5 * s);
  g.addColorStop(0, '#ffd54f');
  g.addColorStop(0.3, '#eceff1');
  g.addColorStop(0.7, '#b0bec5');
  g.addColorStop(1, '#ffd54f');
  ctx.fillStyle = g;
  ctx.strokeStyle = '#37474f';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(13 * s, -5 * s);
  ctx.lineTo(L - 12 * s, -5 * s);
  ctx.lineTo(L, 0);
  ctx.lineTo(L - 12 * s, 5 * s);
  ctx.lineTo(13 * s, 5 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(16 * s, -1 * s);
  ctx.lineTo(L - 14 * s, -1 * s);
  ctx.stroke();
  // A shine running along the blade.
  if (ready) {
    const q = (time * 0.7) % 1;
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillRect(13 * s + q * (L - 30 * s), -4 * s, 6 * s, 8 * s);
  }
}

/** Slash marks: a bright gold crescent cutting through the air. */
export function drawProSlashes(ctx: Ctx, g: Game) {
  for (const sl of proSlashesOf(g)) {
    const k = sl.t / PRO_SLASH_LIFE;
    const r = 70 * sl.s * (0.8 + k * 0.4);
    ctx.save();
    ctx.globalAlpha = 1 - k;
    ctx.translate(sl.x, sl.y);
    ctx.scale(sl.dir, 1);
    ctx.shadowColor = '#ffd54f';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#fff8e1';
    ctx.beginPath();
    ctx.arc(-r * 0.4, 0, r, -1.1, 1.1);
    ctx.arc(-r * 0.6, 0, r * 0.9, 1.0, -1.0, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffb300';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  }
}
