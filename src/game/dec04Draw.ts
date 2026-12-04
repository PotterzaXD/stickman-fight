import type { Cat, Fighter, Projectile } from './entities';
import type { Game } from './game';
import { AMIDST, jetBoosting, spikeRise, spikesOf } from './dec04';
import { BEAM_FIRE, BEAM_WARN, CRYSTAL_WARN, SWEEP_T, SWEEP_WARN, dwOf } from './diwerty';
import { DOT, DOT_MOVES } from './dot';
import { hpBar } from './render';
import type { MapDef } from './types';

type Ctx = CanvasRenderingContext2D;

/*
 * The December 4 pictures: the Skyblade Jet (white and navy with glowing blue lines, from Potter's picture),
 * its missiles, the Amidst Sword and its green crystal spikes, the Sky Fortress, DIWERTY DIVERTY and his attacks,
 * and the "." boss as a giant black stickman.
 */

const OUT = 'rgba(0,0,0,0.85)';

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function poly(ctx: Ctx, pts: [number, number][], fill: string | CanvasGradient, stroke: string | null = OUT, w = 1.2) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = w;
    ctx.stroke();
  }
}

/** A glowing line (the jet's blue light strips, the fortress's neon). */
function glowLine(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, w: number, color = '#40c4ff') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = w * 3;
  ctx.lineWidth = w;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

/** A tiny running stickman emblem (on the jet's tail and the fortress banners). */
function runner(ctx: Ctx, x: number, y: number, s: number, color = '#80d8ff') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 6 * s;
  ctx.lineWidth = 1.6 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(x + 1.5 * s, y - 6 * s, 1.6 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 0.8 * s, y - 4 * s);
  ctx.lineTo(x - 0.8 * s, y + 1 * s);
  ctx.lineTo(x - 3.5 * s, y + 5 * s);
  ctx.moveTo(x - 0.8 * s, y + 1 * s);
  ctx.lineTo(x + 2.5 * s, y + 3 * s);
  ctx.lineTo(x + 2 * s, y + 6 * s);
  ctx.moveTo(x + 0.4 * s, y - 3 * s);
  ctx.lineTo(x + 4 * s, y - 1.5 * s);
  ctx.moveTo(x + 0.4 * s, y - 3 * s);
  ctx.lineTo(x - 3.2 * s, y - 2.6 * s);
  ctx.stroke();
  ctx.restore();
}

// ---------- the Skyblade Jet ----------

/**
 * The Skyblade Jet in profile, nose toward `d`, centred on (0, 0): a pointed white nose, a dark blue bubble canopy,
 * navy and white panels with glowing blue strips, twin tail fins (the stickman emblem on them) and a blue afterburner.
 */
export function skyJetBody(ctx: Ctx, d: number, time: number, wreck: boolean, flash: boolean, boost = false) {
  const C = (c: string) => (flash ? '#ffffff' : wreck ? '#3a3f4a' : c);
  ctx.save();
  ctx.scale(d, 1);
  // Afterburner: long and blue (longer while boosting).
  if (!wreck) {
    const len = (boost ? 70 : 26) + Math.sin(time * 40) * 4 + Math.random() * 4;
    const g = ctx.createLinearGradient(-44, 0, -44 - len, 0);
    g.addColorStop(0, 'rgba(225,245,254,0.95)');
    g.addColorStop(0.3, 'rgba(64,196,255,0.85)');
    g.addColorStop(1, 'rgba(41,121,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-44, -5);
    ctx.lineTo(-44 - len, 0);
    ctx.lineTo(-44, 6);
    ctx.closePath();
    ctx.fill();
  }
  // Far wing and far tail fin (darker, behind).
  poly(ctx, [[-6, 2], [14, 2], [-16, 16], [-30, 16]], C('#1c2541'));
  poly(ctx, [[-30, -4], [-40, -4], [-48, -24], [-40, -24]], C('#1c2541'));
  // Fuselage: navy belly, white top, pointed nose.
  poly(ctx, [[-46, -4], [-30, -9], [10, -10], [36, -6], [58, 1], [36, 6], [-20, 8], [-46, 6]], C('#eef2f8'));
  poly(ctx, [[-46, 2], [-20, 4], [36, 3], [58, 1], [36, 6], [-20, 8], [-46, 6]], C('#1c2541'), null);
  // Panel lines
  ctx.strokeStyle = wreck ? 'rgba(0,0,0,0.4)' : 'rgba(28,37,65,0.55)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-8, -9);
  ctx.lineTo(-12, 4);
  ctx.moveTo(18, -8);
  ctx.lineTo(16, 4);
  ctx.stroke();
  // Intake
  poly(ctx, [[-4, -2], [16, -3], [16, 3], [-4, 3]], C('#2b3557'));
  // Canopy: a dark blue bubble with a shine.
  const cg = ctx.createLinearGradient(14, -18, 34, -6);
  cg.addColorStop(0, flash ? '#ffffff' : wreck ? '#20242c' : '#1a237e');
  cg.addColorStop(1, flash ? '#ffffff' : wreck ? '#2a2f38' : '#2979ff');
  ctx.fillStyle = cg;
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(10, -9);
  ctx.quadraticCurveTo(22, -20, 38, -6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (!wreck) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(17, -13);
    ctx.quadraticCurveTo(22, -16, 27, -13);
    ctx.stroke();
  }
  // Near tail fin with the stickman emblem.
  poly(ctx, [[-28, -8], [-40, -8], [-50, -32], [-38, -32]], C('#eef2f8'));
  poly(ctx, [[-38, -32], [-50, -32], [-47, -26], [-36, -26]], C('#1c2541'), null);
  if (!wreck) runner(ctx, -40, -17, 0.9);
  // Near wing: swept back, white with a navy edge.
  poly(ctx, [[-4, 3], [18, 3], [-14, 22], [-32, 22]], C('#eef2f8'));
  poly(ctx, [[-32, 22], [-14, 22], [-12, 19], [-29, 19]], C('#1c2541'), null);
  // The glowing blue strips.
  if (!wreck) {
    const pulse = 1.6 + Math.sin(time * 6) * 0.4;
    glowLine(ctx, -36, 0, -10, 1, pulse);
    glowLine(ctx, 20, 1, 50, 1.5, pulse);
    glowLine(ctx, -28, 20, -12, 20, pulse);
    glowLine(ctx, 54, 1, 58, 1, 2.2);
  }
  ctx.restore();
}

export function drawDec04Helper(ctx: Ctx, c: Cat, time: number): boolean {
  if (c.variant !== 'skyjet') return false;
  if (!c.alive) return true;
  const d = c.facing || 1;
  const boost = jetBoosting(c);
  const tilt = Math.max(-0.4, Math.min(0.4, (c.vy / 900) * 0.4)) * d;
  // A speed trail behind it.
  ctx.save();
  ctx.globalAlpha = boost ? 0.55 : 0.25;
  const tg = ctx.createLinearGradient(c.x, 0, c.x - d * (boost ? 260 : 120), 0);
  tg.addColorStop(0, 'rgba(64,196,255,0.9)');
  tg.addColorStop(1, 'rgba(64,196,255,0)');
  ctx.fillStyle = tg;
  ctx.fillRect(Math.min(c.x, c.x - d * (boost ? 260 : 120)), c.cy - 4, boost ? 260 : 120, 8);
  ctx.restore();
  ctx.save();
  ctx.translate(c.x, c.cy + Math.sin(time * 5 + c.id) * 1.5);
  ctx.rotate(tilt);
  ctx.scale(1.25, 1.25);
  skyJetBody(ctx, d, time, false, c.hurtFlash > 0, boost);
  ctx.restore();
  hpBar(ctx, c.x, c.y - c.h - 26, 60, c.hp / c.maxHp, c.owner.color);
  return true;
}

export function drawDec04Projectile(ctx: Ctx, p: Projectile): boolean {
  if (p.kind !== 'skymissile') return false;
  const a = Math.atan2(p.vy, p.vx);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(a);
  // Blue exhaust trail
  const g = ctx.createLinearGradient(-40, 0, -8, 0);
  g.addColorStop(0, 'rgba(64,196,255,0)');
  g.addColorStop(1, 'rgba(179,229,252,0.95)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-8, -3);
  ctx.lineTo(-40, 0);
  ctx.lineTo(-8, 3);
  ctx.closePath();
  ctx.fill();
  // The missile: white with a blue tip and fins.
  poly(ctx, [[-10, -3], [8, -3], [14, 0], [8, 3], [-10, 3]], '#eceff1', OUT, 1);
  poly(ctx, [[8, -3], [14, 0], [8, 3]], '#2979ff', null);
  poly(ctx, [[-10, -3], [-14, -7], [-6, -3]], '#1c2541', null);
  poly(ctx, [[-10, 3], [-14, 7], [-6, 3]], '#1c2541', null);
  ctx.restore();
  return true;
}

// ---------- the Amidst Sword ----------

/** A jagged glowing green crystal blade on a black spiked hilt with a green gem (hand at 0, 0, along +x). */
export function drawAmidst(ctx: Ctx, len: number, s: number, ready: boolean, time: number) {
  // Handle and pommel
  poly(ctx, [[-10 * s, -2.5 * s], [8 * s, -2.5 * s], [8 * s, 2.5 * s], [-10 * s, 2.5 * s]], '#212121', OUT, 1);
  poly(ctx, [[-10 * s, 0], [-15 * s, -4 * s], [-20 * s, 0], [-15 * s, 4 * s]], '#263238', OUT, 1);
  ctx.fillStyle = '#76ff03';
  ctx.beginPath();
  ctx.arc(-15 * s, 0, 1.4 * s, 0, Math.PI * 2);
  ctx.fill();
  // The spiky guard with its glowing gem.
  poly(ctx, [[8 * s, -3 * s], [6 * s, -12 * s], [12 * s, -6 * s], [16 * s, -11 * s], [15 * s, 0], [16 * s, 11 * s], [12 * s, 6 * s], [6 * s, 12 * s], [8 * s, 3 * s]], '#263238', OUT, 1);
  ctx.save();
  ctx.fillStyle = '#b2ff59';
  ctx.shadowColor = '#76ff03';
  ctx.shadowBlur = (ready ? 12 : 5) * s;
  ctx.beginPath();
  ctx.arc(12 * s, 0, 2.8 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // The blade: jagged crystal, bright green, glowing.
  const L = len;
  ctx.save();
  ctx.shadowColor = '#76ff03';
  ctx.shadowBlur = (ready ? 14 : 6) * s;
  const g = ctx.createLinearGradient(16 * s, 0, L, 0);
  g.addColorStop(0, '#64dd17');
  g.addColorStop(0.6, '#b2ff59');
  g.addColorStop(1, '#ccff90');
  poly(
    ctx,
    [[16 * s, -4.5 * s], [L * 0.35, -6 * s], [L * 0.45, -4 * s], [L * 0.62, -6.5 * s], [L * 0.8, -3.5 * s], [L, 0], [L * 0.78, 4 * s], [L * 0.6, 5.5 * s], [L * 0.42, 3.5 * s], [L * 0.3, 6 * s], [16 * s, 4.5 * s]],
    g,
    '#33691e',
    1.1,
  );
  ctx.restore();
  // Cracks of light along the crystal.
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(20 * s, 0);
  ctx.lineTo(L * 0.5, -1.5 * s);
  ctx.lineTo(L * 0.85, 0.5 * s);
  ctx.stroke();
  // Little sparks drifting off it.
  if (ready) {
    ctx.fillStyle = 'rgba(178,255,89,0.8)';
    for (let k = 0; k < 3; k++) {
      const q = (time * 0.8 + k / 3) % 1;
      ctx.beginPath();
      ctx.arc(L * (0.3 + q * 0.6), -6 * s - q * 8 * s, 1.2 * s, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** The Amidst Sword's spikes: green crystals bursting up out of the ground. */
export function drawAmidstSpikes(ctx: Ctx, g: Game) {
  for (const sp of spikesOf(g)) {
    const k = spikeRise(sp);
    if (k <= 0) continue;
    const H = AMIDST.h * sp.s * k;
    const W = (AMIDST.w * sp.s) / 2;
    ctx.save();
    ctx.shadowColor = '#76ff03';
    ctx.shadowBlur = 16;
    const gr = ctx.createLinearGradient(0, sp.y, 0, sp.y - H);
    gr.addColorStop(0, '#33691e');
    gr.addColorStop(0.5, '#76ff03');
    gr.addColorStop(1, '#ccff90');
    // A big middle crystal and two small ones.
    poly(ctx, [[sp.x - W, sp.y], [sp.x - W * 0.2, sp.y - H], [sp.x + W * 0.15, sp.y - H * 0.92], [sp.x + W, sp.y]], gr, '#1b5e20', 1.2);
    poly(ctx, [[sp.x - W * 1.3, sp.y], [sp.x - W * 0.95, sp.y - H * 0.5], [sp.x - W * 0.5, sp.y]], gr, '#1b5e20', 1);
    poly(ctx, [[sp.x + W * 0.5, sp.y], [sp.x + W * 1.05, sp.y - H * 0.42], [sp.x + W * 1.35, sp.y]], gr, '#1b5e20', 1);
    ctx.restore();
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(sp.x - W * 0.5, sp.y - 4);
    ctx.lineTo(sp.x - W * 0.15, sp.y - H * 0.85);
    ctx.stroke();
  }
}

// ---------- the "." boss ----------

/** The "." boss's own weapon: a black staff topped with a big black dot. */
export function drawDotCore(ctx: Ctx, len: number, s: number) {
  ctx.strokeStyle = '#212121';
  ctx.lineWidth = 3 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-6 * s, 0);
  ctx.lineTo(len - 8 * s, 0);
  ctx.stroke();
  const gr = ctx.createRadialGradient(len - 3 * s, -3 * s, 1, len, 0, 9 * s);
  gr.addColorStop(0, '#5a5a5a');
  gr.addColorStop(1, '#000000');
  ctx.fillStyle = gr;
  ctx.beginPath();
  ctx.arc(len, 0, 9 * s, 0, Math.PI * 2);
  ctx.fill();
}

/** Over the "." stickman: its aura (the colour of the boss it's copying, gold when you can hit it), the boss icon and its hearts. */
export function drawDotOver(ctx: Ctx, f: Fighter, time: number) {
  const d = f.dot;
  if (!d) return;
  const tired = d.turn === 'you';
  const mv = d.move >= 0 ? DOT_MOVES[d.move] : null;
  const cx = f.x;
  const cy = f.y - f.h * 0.55;
  const R = f.h * 0.62;
  ctx.save();
  const aura = ctx.createRadialGradient(cx, cy, 10, cx, cy, R);
  const col = tired ? '255,215,64' : mv ? '124,77,255' : '124,77,255';
  aura.addColorStop(0, `rgba(${col},0.28)`);
  aura.addColorStop(1, `rgba(${col},0)`);
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(cx, cy, R, 0, Math.PI * 2);
  ctx.fill();
  if (tired) {
    // A gold ring: hit it now!
    ctx.strokeStyle = '#ffd740';
    ctx.lineWidth = 4;
    ctx.setLineDash([12, 10]);
    ctx.lineDashOffset = -time * 40;
    ctx.beginPath();
    ctx.ellipse(cx, cy, f.w * 0.9 + 14, f.h * 0.6, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.font = '30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('😮‍💨', cx + f.w * 0.6, f.y - f.h - 10 + Math.sin(time * 3) * 4);
  } else if (mv) {
    // The boss it is copying, over its head.
    ctx.font = '30px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(mv.icon, cx, f.y - f.h - 18);
  }
  ctx.restore();
  // Hearts (two rows of 5 when it has 10).
  const hearts = Math.max(0, Math.round(f.hp));
  const total = Math.max(DOT.hearts, Math.round(f.maxHp));
  const row = 5;
  ctx.font = '18px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (let r = 0; r * row < total; r++) {
    let s = '';
    for (let k = r * row; k < Math.min(total, (r + 1) * row); k++) s += k < hearts ? '❤️' : '🖤';
    ctx.fillText(s, cx, f.y - f.h - 92 + r * 20);
  }
}

// ---------- the Sky Fortress ----------

/** The sky behind the Sky Fortress: stars, a big full moon, far floating islands with blue waterfalls, and clouds. */
export function drawSkyFortDeco(ctx: Ctx, deco: string, vw: number, vh: number, par: number, time: number): boolean {
  if (deco !== 'skyfort') return false;
  // Stars
  for (let i = 0; i < 70; i++) {
    const x = ((hash(i) * vw * 1.3 - par * 0.05) % vw + vw) % vw;
    const y = hash(i + 99) * vh * 0.6;
    ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.5 * Math.abs(Math.sin(time * 1.5 + i))})`;
    ctx.fillRect(x, y, 2, 2);
  }
  // The moon
  const mx = vw * 0.72 - par * 0.1;
  const my = vh * 0.2;
  const mr = Math.min(vw, vh) * 0.09;
  const glow = ctx.createRadialGradient(mx, my, mr * 0.8, mx, my, mr * 2.6);
  glow.addColorStop(0, 'rgba(179,229,252,0.45)');
  glow.addColorStop(1, 'rgba(179,229,252,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(mx, my, mr * 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#eef6ff';
  ctx.beginPath();
  ctx.arc(mx, my, mr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(144,164,200,0.45)';
  for (const [dx, dy, r] of [[-0.3, -0.2, 0.22], [0.25, 0.15, 0.16], [-0.05, 0.4, 0.12], [0.35, -0.35, 0.1]]) {
    ctx.beginPath();
    ctx.arc(mx + dx * mr, my + dy * mr, r * mr, 0, Math.PI * 2);
    ctx.fill();
  }
  // Far floating islands with little towers and waterfalls.
  for (const [k, side] of [[0, -1], [1, 1]] as [number, number][]) {
    const ix = (side < 0 ? vw * 0.1 : vw * 0.9) - par * (0.15 + k * 0.05);
    const iy = vh * 0.42;
    const iw = vw * 0.07;
    ctx.fillStyle = '#16204a';
    ctx.beginPath();
    ctx.moveTo(ix - iw, iy);
    ctx.lineTo(ix + iw, iy);
    ctx.lineTo(ix + iw * 0.4, iy + iw * 0.6);
    ctx.lineTo(ix - iw * 0.3, iy + iw * 0.5);
    ctx.closePath();
    ctx.fill();
    for (let b = 0; b < 4; b++) {
      const bw = iw * 0.22;
      const bh = iw * (0.3 + hash(b + k * 7) * 0.5);
      const bx = ix - iw * 0.8 + b * iw * 0.42;
      ctx.fillStyle = '#1c2a5e';
      ctx.fillRect(bx, iy - bh, bw, bh);
      ctx.fillStyle = 'rgba(64,196,255,0.7)';
      for (let w = 0; w < 3; w++) ctx.fillRect(bx + bw * 0.3, iy - bh + 6 + w * 10, bw * 0.4, 3);
    }
    // Waterfall
    const wx = ix + side * iw * 0.6;
    const wg = ctx.createLinearGradient(0, iy, 0, iy + vh * 0.35);
    wg.addColorStop(0, 'rgba(129,212,250,0.9)');
    wg.addColorStop(1, 'rgba(129,212,250,0)');
    ctx.fillStyle = wg;
    ctx.fillRect(wx - 7, iy, 14, vh * 0.35);
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    for (let r = 0; r < 4; r++) ctx.fillRect(wx - 4 + r * 2, iy + ((time * 120 + r * 40) % (vh * 0.3)), 2, 16);
  }
  // Rolling clouds at the bottom.
  for (let layer = 0; layer < 2; layer++) {
    const y = vh * (layer ? 0.86 : 0.74);
    const sp = layer ? 0.4 : 0.22;
    ctx.fillStyle = layer ? 'rgba(122,146,214,0.85)' : 'rgba(76,102,182,0.7)';
    for (let i = -1; i < 9; i++) {
      const x = ((i * 220 - par * sp + time * (layer ? 14 : 8)) % (vw + 440) + vw + 440) % (vw + 440) - 220;
      ctx.beginPath();
      ctx.arc(x, y, 70, 0, Math.PI * 2);
      ctx.arc(x + 70, y - 24, 60, 0, Math.PI * 2);
      ctx.arc(x + 140, y, 75, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillRect(0, y + 20, vw, vh - y);
  }
  return true;
}

/** The fortress itself (behind everyone): the keep with its beam of light, the banner towers and the glowing underside. */
export function drawSkyFortBack(ctx: Ctx, map: MapDef, time: number) {
  if (map.theme !== 'skyfort') return;
  const deck = map.platforms.reduce((a, p) => (p.w > a.w ? p : a), map.platforms[0]);
  if (!deck) return;
  const cx = deck.x + deck.w / 2;
  const top = deck.y;
  // The beam of light shooting up from the keep.
  const bw = 44 + Math.sin(time * 3) * 4;
  const bg = ctx.createLinearGradient(0, top - 560, 0, -600);
  bg.addColorStop(0, 'rgba(64,196,255,0.75)');
  bg.addColorStop(1, 'rgba(64,196,255,0)');
  ctx.fillStyle = bg;
  ctx.fillRect(cx - bw / 2, -600, bw, top - 560 + 600);
  // The keep: stepped dark blocks.
  ctx.fillStyle = '#121a3a';
  ctx.fillRect(cx - 420, top - 260, 840, 260);
  ctx.fillStyle = '#16204a';
  ctx.fillRect(cx - 300, top - 380, 600, 380);
  ctx.fillStyle = '#1a2554';
  ctx.fillRect(cx - 170, top - 560, 340, 560);
  // Spires
  for (const sx of [-380, -260, 260, 380]) {
    ctx.fillStyle = '#121a3a';
    poly(ctx, [[cx + sx - 14, top - (Math.abs(sx) > 300 ? 260 : 380)], [cx + sx, top - (Math.abs(sx) > 300 ? 330 : 460)], [cx + sx + 14, top - (Math.abs(sx) > 300 ? 260 : 380)]], '#121a3a', null);
  }
  // Neon trim
  glowLine(ctx, cx - 420, top - 260, cx + 420, top - 260, 3);
  glowLine(ctx, cx - 300, top - 380, cx + 300, top - 380, 3);
  glowLine(ctx, cx - 170, top - 560, cx + 170, top - 560, 3);
  // The big emblem panel with the running stickman.
  ctx.fillStyle = '#0d1430';
  ctx.fillRect(cx - 90, top - 500, 180, 170);
  ctx.strokeStyle = '#40c4ff';
  ctx.lineWidth = 3;
  ctx.strokeRect(cx - 90, top - 500, 180, 170);
  runner(ctx, cx, top - 412, 9, '#80d8ff');
  // The doorway (glowing)
  const dg = ctx.createLinearGradient(0, top - 140, 0, top);
  dg.addColorStop(0, 'rgba(129,212,250,0.9)');
  dg.addColorStop(1, 'rgba(41,121,255,0.6)');
  ctx.fillStyle = dg;
  ctx.fillRect(cx - 34, top - 140, 68, 140);
  // Windows
  ctx.fillStyle = 'rgba(64,196,255,0.8)';
  for (let r = 0; r < 3; r++) for (const sx of [-250, -200, 200, 250]) ctx.fillRect(cx + sx - 10, top - 230 + r * 60, 20, 8);
  // Bridges out to the banner towers.
  for (const s of [-1, 1]) {
    ctx.strokeStyle = '#2b3770';
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.moveTo(cx + s * 420, top - 140);
    ctx.lineTo(cx + s * (deck.w / 2 - 50), top - 140);
    ctx.stroke();
    ctx.lineWidth = 3;
    for (let k = 0; k < 6; k++) {
      const x0 = cx + s * (420 + k * ((deck.w / 2 - 470) / 6));
      ctx.beginPath();
      ctx.moveTo(x0, top - 140);
      ctx.lineTo(x0 + s * 30, top - 40);
      ctx.stroke();
    }
  }
  // The banner towers (their tops are the concrete blocks at both ends).
  for (const p of map.platforms) {
    if (p.kind !== 'concrete' || p.y < deck.y - 300 || p.w > 120) continue;
    ctx.fillStyle = '#121a3a';
    ctx.fillRect(p.x + 8, p.y + p.h, p.w - 16, deck.y - p.y - p.h);
    ctx.fillStyle = '#0d1430';
    ctx.fillRect(p.x + 18, p.y + 40, p.w - 36, 120);
    ctx.strokeStyle = '#40c4ff';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x + 18, p.y + 40, p.w - 36, 120);
    runner(ctx, p.x + p.w / 2, p.y + 100, 3.2);
    // Spikes on top
    for (const k of [0.2, 0.8]) poly(ctx, [[p.x + p.w * k - 6, p.y], [p.x + p.w * k, p.y - 26], [p.x + p.w * k + 6, p.y]], '#121a3a', null);
  }
  // The floating hull under the deck: it tapers down, with lights and a beam pointing down into the clouds.
  const hb = deck.y + deck.h;
  poly(ctx, [[deck.x - 20, hb], [deck.x + deck.w + 20, hb], [deck.x + deck.w - 160, hb + 120], [cx + 160, hb + 220], [cx - 160, hb + 220], [deck.x + 160, hb + 120]], '#141c3e', 'rgba(0,0,0,0.6)', 2);
  const dn = ctx.createLinearGradient(0, hb + 220, 0, hb + 700);
  dn.addColorStop(0, 'rgba(64,196,255,0.7)');
  dn.addColorStop(1, 'rgba(64,196,255,0)');
  ctx.fillStyle = dn;
  ctx.fillRect(cx - 26, hb + 220, 52, 480);
  for (let k = 0; k < 8; k++) {
    const x = deck.x + 120 + k * ((deck.w - 240) / 7);
    glowLine(ctx, x - 22, hb + 40 + Math.abs(k - 3.5) * -6 + 30, x + 22, hb + 40 + Math.abs(k - 3.5) * -6 + 30, 4);
  }
  for (const s of [-1, 1]) glowLine(ctx, cx + s * 200, hb + 150, cx + s * 120, hb + 200, 4);
}

/** The deck's glowing edge lights (in front of the platforms). */
export function drawSkyFortFront(ctx: Ctx, map: MapDef, time: number) {
  if (map.theme !== 'skyfort') return;
  for (const p of map.platforms) {
    if (p.kind || p.w < 200) continue;
    const pulse = 2 + Math.sin(time * 4 + p.x) * 0.6;
    for (let x = p.x + 40; x < p.x + p.w - 40; x += 160) glowLine(ctx, x, p.y + p.h * 0.6, x + 70, p.y + p.h * 0.6, pulse);
  }
}

// ---------- DIWERTY DIVERTY ----------

/**
 * DIWERTY DIVERTY: a tall crystal sorcerer in a deep blue robe with glowing cyan trim, a crown of ice-blue crystal spikes,
 * a dark face with two bright eyes, crystal shards circling him and a crystal staff. Tired: he slumps on the deck.
 */
export function drawDiwerty(ctx: Ctx, f: Fighter, time: number) {
  const tired = f.phyPose === 1;
  const dying = f.phyPose === 3;
  if (dying && Math.sin(time * 40) > 0.4) return;
  const x = f.x;
  const sink = tired ? 60 : 0;
  const bob = tired ? 0 : Math.sin(time * 2.2) * 8;
  const foot = f.y + bob;
  const H = f.h - sink;
  const top = foot - H;
  ctx.save();
  if (f.hurtFlash > 0) ctx.filter = 'brightness(2)';
  // Aura
  const aura = ctx.createRadialGradient(x, top + H * 0.45, 20, x, top + H * 0.45, H * 0.95);
  aura.addColorStop(0, tired ? 'rgba(255,215,64,0.3)' : 'rgba(41,121,255,0.42)');
  aura.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(x, top + H * 0.45, H * 0.95, 0, Math.PI * 2);
  ctx.fill();
  // Cape behind
  ctx.fillStyle = '#0d1b4f';
  ctx.beginPath();
  ctx.moveTo(x - 40, top + H * 0.2);
  ctx.lineTo(x + 40, top + H * 0.2);
  ctx.quadraticCurveTo(x + 120, top + H * 0.6, x + 100 + Math.sin(time * 3) * 10, foot - 10);
  ctx.lineTo(x - 100 + Math.sin(time * 3 + 1) * 10, foot - 10);
  ctx.quadraticCurveTo(x - 120, top + H * 0.6, x - 40, top + H * 0.2);
  ctx.fill();
  // Robe
  const rg = ctx.createLinearGradient(x - 80, 0, x + 80, 0);
  rg.addColorStop(0, '#0d47a1');
  rg.addColorStop(0.5, '#1565c0');
  rg.addColorStop(1, '#0d47a1');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(x - 32, top + H * 0.22);
  ctx.lineTo(x + 32, top + H * 0.22);
  ctx.lineTo(x + 82, foot);
  for (let i = 6; i >= 0; i--) ctx.lineTo(x - 82 + (i * 164) / 6, foot - (i % 2 ? 18 : 0) + Math.sin(time * 4 + i) * 4);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.strokeStyle = '#40c4ff';
  ctx.shadowColor = '#40c4ff';
  ctx.shadowBlur = 10;
  ctx.lineWidth = 3;
  ctx.stroke();
  // Glowing chevrons down the front.
  for (let k = 0; k < 4; k++) {
    const y = top + H * (0.34 + k * 0.14);
    ctx.beginPath();
    ctx.moveTo(x - 16, y);
    ctx.lineTo(x, y + 10);
    ctx.lineTo(x + 16, y);
    ctx.stroke();
  }
  ctx.restore();
  // Shoulder plates (crystal)
  for (const s of [-1, 1]) poly(ctx, [[x + s * 20, top + H * 0.2], [x + s * 58, top + H * 0.16], [x + s * 66, top + H * 0.28], [x + s * 30, top + H * 0.3]], '#90caf9', '#0d47a1', 2);
  // Head: dark face in a hood, two bright eyes.
  ctx.fillStyle = '#0d1b4f';
  ctx.beginPath();
  ctx.ellipse(x, top + H * 0.13, 38, 44, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#050a1f';
  ctx.beginPath();
  ctx.ellipse(x, top + H * 0.15 + 4, 26, 30, 0, 0, Math.PI * 2);
  ctx.fill();
  const eye = tired ? 'rgba(255,255,255,0.35)' : '#80d8ff';
  ctx.fillStyle = eye;
  ctx.shadowColor = eye;
  ctx.shadowBlur = tired ? 0 : 18;
  const ey = top + H * 0.15 + 2;
  if (tired) {
    ctx.fillRect(x - 15, ey, 10, 3);
    ctx.fillRect(x + 5, ey, 10, 3);
  } else {
    ctx.beginPath();
    ctx.ellipse(x - 10, ey, 6, 3.5, -0.35, 0, Math.PI * 2);
    ctx.ellipse(x + 10, ey, 6, 3.5, 0.35, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;
  // Crown of crystal spikes.
  const cy = top + H * 0.13 - 40;
  for (let k = -3; k <= 3; k++) {
    const h = 22 + (3 - Math.abs(k)) * 9;
    const g = ctx.createLinearGradient(0, cy, 0, cy - h);
    g.addColorStop(0, '#2979ff');
    g.addColorStop(1, '#e1f5fe');
    poly(ctx, [[x + k * 11 - 6, cy + 6], [x + k * 13, cy - h], [x + k * 11 + 6, cy + 6]], g, '#0d47a1', 1);
  }
  // The staff: a crystal on a long rod (pointed down at the deck when tired).
  const d = f.facing || 1;
  const sx = x + d * 70;
  ctx.strokeStyle = '#263238';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(sx, top + H * 0.2);
  ctx.lineTo(sx + (tired ? d * 30 : 0), foot - 4);
  ctx.stroke();
  ctx.save();
  ctx.shadowColor = '#40c4ff';
  ctx.shadowBlur = tired ? 4 : 22;
  const sg = ctx.createLinearGradient(sx, top + H * 0.2 - 50, sx, top + H * 0.2);
  sg.addColorStop(0, '#e1f5fe');
  sg.addColorStop(1, '#2979ff');
  poly(ctx, [[sx, top + H * 0.2 - 56], [sx + 14, top + H * 0.2 - 24], [sx, top + H * 0.2 + 4], [sx - 14, top + H * 0.2 - 24]], sg, '#0d47a1', 1.5);
  ctx.restore();
  // Crystal shards circling him.
  if (!tired) {
    for (let k = 0; k < 6; k++) {
      const a = time * 1.6 + (k * Math.PI * 2) / 6;
      const px = x + Math.cos(a) * 110;
      const py = top + H * 0.45 + Math.sin(a) * 40;
      poly(ctx, [[px, py - 12], [px + 5, py], [px, py + 12], [px - 5, py]], Math.sin(a) > 0 ? '#b3e5fc' : '#64b5f6', '#0d47a1', 1);
    }
  }
  ctx.restore();
  if (tired) {
    // Gold ring: hit him now!
    ctx.strokeStyle = '#ffd740';
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 10]);
    ctx.lineDashOffset = -time * 40;
    ctx.beginPath();
    ctx.ellipse(x, top + H * 0.5, 110, H * 0.62, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

/** His attacks, drawn over the map: crystal spikes with their shadows, beams and their warnings, orbs and crystal waves. */
export function drawDiwertyWorld(ctx: Ctx, g: Game, time: number) {
  const p = dwOf(g);
  if (!p) return;
  for (const h of p.hz) {
    switch (h.k) {
      case 'crystal': {
        // The warning: a blue glow where it will land.
        const a = Math.min(1, h.t / CRYSTAL_WARN);
        if (h.ty < g.map.h + 100) {
          ctx.fillStyle = `rgba(64,196,255,${0.2 + 0.35 * a})`;
          ctx.beginPath();
          ctx.ellipse(h.x, h.ty, 30 + 40 * a, 8, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        if (h.t < CRYSTAL_WARN) {
          ctx.strokeStyle = `rgba(128,216,255,${0.3 + 0.3 * Math.abs(Math.sin(time * 16))})`;
          ctx.lineWidth = 2;
          ctx.setLineDash([10, 10]);
          ctx.beginPath();
          ctx.moveTo(h.x, -200);
          ctx.lineTo(h.x, h.ty);
          ctx.stroke();
          ctx.setLineDash([]);
          break;
        }
        ctx.save();
        ctx.shadowColor = '#40c4ff';
        ctx.shadowBlur = 16;
        const gr = ctx.createLinearGradient(0, h.y - 90, 0, h.y);
        gr.addColorStop(0, '#e1f5fe');
        gr.addColorStop(1, '#2979ff');
        poly(ctx, [[h.x - 16, h.y - 90], [h.x + 16, h.y - 90], [h.x + 8, h.y - 30], [h.x, h.y], [h.x - 8, h.y - 30]], gr, '#0d47a1', 1.5);
        ctx.restore();
        break;
      }
      case 'beam':
      case 'sweep': {
        const sweep = h.k === 'sweep';
        const warn = sweep ? SWEEP_WARN : BEAM_WARN;
        const len = Math.hypot(g.map.w, g.map.h) * 1.5;
        const ex = sweep ? h.x + Math.cos(h.ty) * len : h.tx;
        const ey = sweep ? h.y + Math.sin(h.ty) * len : h.ty;
        if (h.t < warn) {
          ctx.strokeStyle = `rgba(128,216,255,${0.25 + 0.4 * Math.abs(Math.sin(time * 18))})`;
          ctx.lineWidth = sweep ? 6 : 3;
          ctx.setLineDash([16, 12]);
          ctx.beginPath();
          ctx.moveTo(h.x, h.y);
          ctx.lineTo(ex, ey);
          ctx.stroke();
          ctx.setLineDash([]);
          if (sweep) {
            ctx.font = '900 30px "Baloo 2", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#ffffff';
            ctx.fillText('⚠️ ⚡', h.x, h.y - 120);
          }
          break;
        }
        const k = sweep ? Math.min(1, (h.t - warn) / 0.15) * Math.min(1, (warn + SWEEP_T - h.t) / 0.2) : 1 - (h.t - warn) / BEAM_FIRE;
        const W = (sweep ? 64 : 44) * Math.max(0.2, k);
        ctx.save();
        ctx.lineCap = 'round';
        ctx.shadowColor = '#40c4ff';
        ctx.shadowBlur = 30;
        ctx.strokeStyle = `rgba(41,121,255,${0.55 * k + 0.2})`;
        ctx.lineWidth = W;
        ctx.beginPath();
        ctx.moveTo(h.x, h.y);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.strokeStyle = `rgba(225,245,254,${0.9 * k + 0.1})`;
        ctx.lineWidth = W * 0.4;
        ctx.beginPath();
        ctx.moveTo(h.x, h.y);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.restore();
        break;
      }
      case 'orb': {
        ctx.save();
        ctx.shadowColor = '#40c4ff';
        ctx.shadowBlur = 20;
        const gr = ctx.createRadialGradient(h.x - 4, h.y - 4, 2, h.x, h.y, 18);
        gr.addColorStop(0, '#ffffff');
        gr.addColorStop(0.4, '#80d8ff');
        gr.addColorStop(1, 'rgba(41,121,255,0.2)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(h.x, h.y, 18 + Math.sin(time * 12 + h.x) * 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        // Little crackles
        ctx.strokeStyle = 'rgba(225,245,254,0.8)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const a = time * 9 + k * 2.1;
          ctx.moveTo(h.x + Math.cos(a) * 10, h.y + Math.sin(a) * 10);
          ctx.lineTo(h.x + Math.cos(a + 0.4) * 24, h.y + Math.sin(a + 0.4) * 24);
        }
        ctx.stroke();
        break;
      }
      case 'wave': {
        ctx.save();
        ctx.shadowColor = '#40c4ff';
        ctx.shadowBlur = 12;
        const d = Math.sign(h.vx) || 1;
        for (let k = 0; k < 4; k++) {
          const x = h.x - d * k * 22;
          const hh = 56 - k * 12;
          poly(ctx, [[x - 10, h.y], [x - d * 2, h.y - hh], [x + 10, h.y]], k ? '#64b5f6' : '#b3e5fc', '#0d47a1', 1);
        }
        ctx.restore();
        break;
      }
    }
  }
  // Tired: how long you have left.
  if (p.st === 'tired' && p.boss.alive) {
    ctx.font = '900 26px "Baloo 2", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    const s = `⏱️ ${Math.ceil(p.t)}`;
    ctx.strokeText(s, p.boss.x, p.boss.y - p.boss.h - 30);
    ctx.fillStyle = '#ffd740';
    ctx.fillText(s, p.boss.x, p.boss.y - p.boss.h - 30);
  }
}
