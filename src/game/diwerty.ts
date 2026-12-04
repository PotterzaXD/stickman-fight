import { BotBrain } from './ai';
import { Fighter, type Body } from './entities';
import type { Game } from './game';
import type { Platform } from './types';
import { weapon } from './weapons';

/*
 * DIWERTY DIVERTY (December 4): the blue boss of the sky. He opens once the three secret bosses (the Snow Queen,
 * the Tide King and the Ancient Guardian) are beaten, and you fight him on the Sky Fortress.
 * Like PHYLISHIEUS, he floats high over the fortress and can't be hurt up there. He drops crystal spikes from the sky,
 * fires plasma beams, sends homing plasma orbs and cracks crystal waves along the deck. When he gets tired he comes
 * down for 10 seconds, and that's the only time you can hit him. 40,000 HP. At half HP he gets angry and adds a
 * plasma beam that sweeps the whole deck. Beat him: the Sky Fortress is a normal map for good, and the Skyblade Jet is yours.
 */

export const DW = {
  hp: 40000,
  intro: 3,
  /** Seconds up top attacking (less once he's angry), and seconds tired on the deck (the only time he can be hurt). */
  attack: 18,
  attackAngry: 15,
  tired: 10,
  dying: 3.6,
  crystal: 70,
  crystalR: 120,
  beam: 110,
  orb: 35,
  wave: 60,
  sweep: 120,
  coins: 15000,
};

/** Append only. */
export type DwHazKind = 'crystal' | 'beam' | 'orb' | 'wave' | 'sweep';
const HAZ: DwHazKind[] = ['crystal', 'beam', 'orb', 'wave', 'sweep'];

export interface DwHazard {
  k: DwHazKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Seconds since it was made (crystals and beams warn first). */
  t: number;
  /** Crystals: the ground they land on. Beams: where the beam points. Sweeps: the angle now. */
  tx: number;
  ty: number;
  hit?: Set<Body>;
  dead?: boolean;
}

export type DwStateId = 'intro' | 'attack' | 'fall' | 'tired' | 'rise' | 'dying';

export interface DwState {
  boss: Fighter;
  st: DwStateId;
  t: number;
  hz: DwHazard[];
  clocks: Record<DwHazKind, number>;
  angry: boolean;
  peak: { x: number; y: number };
  floor: Platform | null;
  final: boolean;
  /** The sweep has gone this round. */
  swept: boolean;
}

export const CRYSTAL_WARN = 0.85;
export const BEAM_WARN = 1.0;
export const BEAM_FIRE = 0.5;
export const SWEEP_WARN = 1.2;
export const SWEEP_T = 2.4;

const rand = Math.random;
const sign = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

const states = new WeakMap<Game, DwState>();
export const dwOf = (g: Game) => states.get(g) ?? null;

/** Put him in the match (only one runs the show). */
export function makeDiwerty(g: Game, name: string, team: number, hp = DW.hp): Fighter {
  const f = new Fighter({ name, color: '#1565c0', team, human: false, weapons: [weapon('scepter')], x: g.map.w / 2, y: -500, boss: true, hp });
  f.diwerty = true;
  f.w = 120;
  f.h = 280;
  f.brain = new BotBrain('boss');
  g.fighters.push(f);
  if (!states.has(g)) {
    const top = Math.min(...g.map.platforms.filter((p) => p.kind !== 'lava').map((p) => p.y), g.map.h * 0.5);
    const floor = [...g.map.platforms].filter((p) => p.kind !== 'lava' && p.kind !== 'spikes' && p.kind !== 'wall' && !p.move).sort((a, b) => b.w - a.w)[0] ?? null;
    states.set(g, {
      boss: f,
      st: 'intro',
      t: DW.intro,
      hz: [],
      clocks: { crystal: 1.5, beam: 3, orb: 4, wave: 5, sweep: 6 },
      angry: false,
      peak: { x: g.map.w / 2, y: Math.max(330, top - 60) },
      floor,
      final: false,
      swept: false,
    });
    f.x = g.map.w / 2;
    f.y = Math.max(330, top - 60) - 900;
    g.say('dwIntro', g.fighters.indexOf(f), DW.intro);
  }
  return f;
}

function foes(g: Game, p: DwState): Body[] {
  return g.bodies().filter((b) => b.alive && b.team !== p.boss.team);
}

function pickTarget(g: Game, p: DwState): Body | null {
  const list = foes(g, p).filter((b) => b.kind === 'fighter');
  const pool = list.length ? list : foes(g, p);
  return pool.length ? pool[Math.floor(rand() * pool.length)] : null;
}

function go(p: DwState, st: DwStateId, t: number) {
  p.st = st;
  p.t = t;
}

function restSpot(g: Game, p: DwState) {
  const fl = p.floor;
  return fl ? { x: clamp(p.peak.x, fl.x + 160, fl.x + fl.w - 160), y: fl.y } : { x: g.map.w / 2, y: g.map.h - 100 };
}

/** The host, every frame. */
export function updateDiwerty(g: Game, dt: number) {
  const p = states.get(g);
  if (!p) return;
  const f = p.boss;
  updateHazards(g, p, dt);
  if (!f.alive) return;
  f.stun = f.frozenT = f.bubbleT = f.burnT = f.poisonT = f.slowT = f.sleepT = f.downT = f.mattT = 0;
  f.vx = 0;
  f.vy = 0;
  f.walkPhase += dt * 3;
  p.t -= dt;
  // Half HP: he gets angry (faster attacks, and the sweeping beam).
  if (!p.angry && f.hp <= f.maxHp / 2) {
    p.angry = true;
    g.say('dwAngry', g.fighters.indexOf(f), 3);
    g.ring(f.x, f.cy, 600, 0.8, '#40c4ff');
    g.shake = Math.min(18, g.shake + 10);
    g.play('boom');
  }
  const hover = () => {
    f.x += (p.peak.x + Math.sin(g.time * 0.8) * 320 - f.x) * Math.min(1, dt * 2);
    f.y += (p.peak.y + Math.sin(g.time * 1.6) * 30 - f.y) * Math.min(1, dt * 2);
    f.onGround = false;
  };
  // How he looks (shared with PHYLISHIEUS's poses): floating, tired on the deck, or going down.
  f.phyPose = p.st === 'tired' ? 1 : p.st === 'dying' ? 3 : 0;
  switch (p.st) {
    case 'intro':
      f.y += (p.peak.y - f.y) * Math.min(1, dt * 2.2);
      f.x = p.peak.x;
      if (p.t <= 0) startAttack(p);
      break;
    case 'attack':
      hover();
      spawnHazards(g, p, dt);
      if (p.t <= 0) go(p, 'fall', 3);
      break;
    case 'fall': {
      const to = restSpot(g, p);
      f.x += (to.x - f.x) * Math.min(1, dt * 4);
      f.y = Math.min(to.y, f.y + 1700 * dt);
      if (f.y >= to.y || p.t <= 0) {
        f.y = to.y;
        f.onGround = true;
        landing(g, p, to.x, to.y);
        go(p, 'tired', DW.tired);
        g.text(f.x, f.y - f.h - 40, '😮‍💨 TIRED!', '#80d8ff', 40);
        g.say('dwTired', -1, 2.5);
      }
      break;
    }
    case 'tired':
      f.onGround = true;
      f.y = restSpot(g, p).y;
      if (f.hp <= 1) {
        go(p, 'dying', DW.dying);
        p.hz = [];
        g.say('dwEnd', g.fighters.indexOf(f), DW.dying);
        g.play('ko');
      } else if (p.t <= 0) {
        go(p, 'rise', 2);
        g.text(f.x, f.y - f.h - 40, '⬆️', '#80d8ff', 40);
      }
      break;
    case 'rise':
      f.y += (p.peak.y - f.y) * Math.min(1, dt * 2.5);
      f.x += (p.peak.x - f.x) * Math.min(1, dt * 2.5);
      f.onGround = false;
      if (p.t <= 0 || Math.abs(f.y - p.peak.y) < 20) startAttack(p);
      break;
    case 'dying':
      f.x += (rand() - 0.5) * 8;
      if (rand() < dt * 20) g.burst(f.x + (rand() - 0.5) * f.w, f.y - rand() * f.h, rand() < 0.5 ? '#40c4ff' : '#ffffff', 4, 300);
      g.shake = Math.min(10, g.shake + dt * 20);
      if (p.t <= 0) {
        p.final = true;
        f.hp = 0;
        g.ring(f.x, f.cy, 900, 1, '#40c4ff');
        for (const c of ['#40c4ff', '#1565c0', '#ffffff', '#b3e5fc']) g.burst(f.x, f.cy, c, 24, 900);
        g.shake = 18;
        g.play('boom');
        g.kill(f, null, 'pop');
      }
      break;
  }
}

function startAttack(p: DwState) {
  go(p, 'attack', p.angry ? DW.attackAngry : DW.attack);
  p.swept = false;
}

/** He can only be hurt while he's tired on the deck. Returns the damage that lands. */
export function dwGuard(g: Game, f: Fighter, amount: number): number {
  const p = states.get(g);
  if (!p || p.boss !== f) return amount;
  if (p.st !== 'tired') {
    if (rand() < 0.15) g.text(f.x + (rand() - 0.5) * 60, f.y - f.h - 20, '🛡️ IMMUNE', '#80d8ff', 20);
    return 0;
  }
  // The last hit leaves him on 1 HP: then he goes down for real (with his last words).
  return Math.max(0, Math.min(amount, f.hp - 1));
}

/** He only really goes down at the very end. */
export function dwCanDie(g: Game, b: Body): boolean {
  const p = states.get(g);
  return !p || p.boss !== b || p.final;
}

function spawnHazards(g: Game, p: DwState, dt: number) {
  const k0 = p.angry ? 0.7 : 1;
  const every: Record<DwHazKind, number> = { crystal: 0.55 * k0, beam: 2.6 * k0, orb: 3.2 * k0, wave: 4.5 * k0, sweep: 0 };
  const f = p.boss;
  // The sweeping beam: once a round when he's angry, halfway through.
  if (p.angry && !p.swept && p.t < (p.angry ? DW.attackAngry : DW.attack) / 2) {
    p.swept = true;
    const dir = rand() < 0.5 ? 1 : -1;
    p.hz.push({ k: 'sweep', x: f.x, y: f.y - f.h * 0.7, vx: dir, vy: 0, t: 0, tx: Math.PI / 2 - dir * 1.15, ty: 0 });
    g.text(f.x, f.y - f.h - 50, '⚡ PLASMA SWEEP!', '#40c4ff', 32);
    g.play('boom');
  }
  for (const k of HAZ) {
    if (!every[k]) continue;
    p.clocks[k] -= dt;
    if (p.clocks[k] > 0) continue;
    p.clocks[k] = every[k] * (0.7 + rand() * 0.6);
    const tg = pickTarget(g, p);
    if (!tg) return;
    switch (k) {
      case 'crystal': {
        // A crystal spike falls from the sky (its shadow warns first).
        const x = clamp(tg.x + (rand() - 0.5) * 420, 40, g.map.w - 40);
        p.hz.push({ k, x, y: -200, vx: 0, vy: 0, t: 0, tx: x, ty: groundBelow(g, x, tg.y - 200) });
        break;
      }
      case 'beam': {
        const sx = f.x;
        const sy = f.y - f.h * 0.7;
        const a = Math.atan2(tg.cy - sy, tg.x - sx);
        const len = Math.hypot(g.map.w, g.map.h) * 1.5;
        p.hz.push({ k, x: sx, y: sy, vx: 0, vy: 0, t: 0, tx: sx + Math.cos(a) * len, ty: sy + Math.sin(a) * len });
        break;
      }
      case 'orb':
        for (const s of [-1, 1]) p.hz.push({ k, x: f.x + s * 80, y: f.y - f.h * 0.6, vx: s * 320, vy: -160, t: 0, tx: 0, ty: 0 });
        g.text(f.x, f.y - f.h - 30, '🔵', '#ffffff', 30);
        break;
      case 'wave': {
        const fl = p.floor;
        if (!fl) break;
        const x = clamp(tg.x + (rand() - 0.5) * 300, fl.x + 40, fl.x + fl.w - 40);
        for (const s of [-1, 1]) p.hz.push({ k, x, y: fl.y, vx: s * 850, vy: 0, t: 0, tx: 0, ty: 0 });
        g.burst(x, fl.y, '#80d8ff', 14, 360);
        g.play('block');
        break;
      }
    }
  }
}

/** The top of the first platform under (x, y), or the bottom of the map. */
function groundBelow(g: Game, x: number, y: number): number {
  let best = g.map.h + 200;
  for (const [i, q] of g.map.platforms.entries()) if (g.solid(i) && x > q.x && x < q.x + q.w && q.y >= y && q.y < best) best = q.y;
  return best;
}

function segDist(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const k = clamp(((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return Math.hypot(px - (x1 + dx * k), py - (y1 + dy * k));
}

function shatter(g: Game, p: DwState, x: number, y: number) {
  for (const b of foes(g, p)) {
    const d = Math.hypot(b.x - x, b.cy - y);
    if (d > DW.crystalR + b.w / 2) continue;
    g.damage(b, DW.crystal * (1 - d / (DW.crystalR * 2.4)), p.boss, (sign(b.x - x) || 1) * 600, -700, 'shatter');
  }
  g.breakGlassAt(x, y, 60, p.boss);
  g.ring(x, y, DW.crystalR, 0.4, '#80d8ff');
  g.burst(x, y, '#b3e5fc', 14, 460);
  g.burst(x, y, '#2979ff', 10, 360);
  g.shake = Math.min(18, g.shake + 4);
  g.play('block');
}

/** He lands on the deck: a ring of crystal shards. */
function landing(g: Game, p: DwState, x: number, y: number) {
  g.ring(x, y, 300, 0.5, '#40c4ff');
  g.burst(x, y, '#80d8ff', 30, 600);
  g.shake = Math.min(18, g.shake + 12);
  g.play('boom');
  for (const b of foes(g, p)) {
    if (Math.abs(b.x - x) > 260 || Math.abs(b.y - y) > 120) continue;
    g.damage(b, 40, p.boss, (sign(b.x - x) || 1) * 800, -800, 'fling');
  }
}

function updateHazards(g: Game, p: DwState, dt: number) {
  const list = foes(g, p);
  for (const h of p.hz) {
    h.t += dt;
    switch (h.k) {
      case 'crystal': {
        if (h.t < CRYSTAL_WARN) break;
        h.vy = Math.min(3200, h.vy + 7000 * dt);
        const y0 = h.y;
        h.y = Math.min(h.ty, h.y + h.vy * dt);
        h.hit ??= new Set();
        for (const b of list) {
          if (h.hit.has(b) || Math.abs(b.x - h.x) > b.w / 2 + 20 || b.y < y0 - 20 || b.y - b.h > h.y) continue;
          h.hit.add(b);
          g.damage(b, DW.crystal, p.boss, (sign(b.x - h.x) || 1) * 400, -600, 'shatter');
        }
        if (h.y >= h.ty) {
          h.dead = true;
          if (h.ty < g.map.h + 100) shatter(g, p, h.x, h.ty);
        }
        break;
      }
      case 'beam':
        if (h.t >= BEAM_WARN && h.t < BEAM_WARN + BEAM_FIRE) {
          if (!h.hit) {
            h.hit = new Set();
            g.shake = Math.min(18, g.shake + 7);
            g.play('boom');
          }
          for (const b of list) {
            if (h.hit.has(b)) continue;
            if (segDist(b.x, b.cy, h.x, h.y, h.tx, h.ty) > b.w / 2 + 34) continue;
            h.hit.add(b);
            g.damage(b, DW.beam, p.boss, sign(h.tx - h.x) * 500, -600, 'pieces');
          }
        }
        if (h.t >= BEAM_WARN + BEAM_FIRE) h.dead = true;
        break;
      case 'sweep': {
        // Follows him, and turns from one side of the deck to the other.
        h.x = p.boss.x;
        h.y = p.boss.y - p.boss.h * 0.7;
        const k = clamp((h.t - SWEEP_WARN) / SWEEP_T, 0, 1);
        h.ty = Math.PI / 2 - h.vx * 1.15 + h.vx * 2.3 * k;
        h.tx = h.ty;
        if (h.t >= SWEEP_WARN) {
          h.hit ??= new Set();
          const len = Math.hypot(g.map.w, g.map.h) * 1.5;
          const ex = h.x + Math.cos(h.ty) * len;
          const ey = h.y + Math.sin(h.ty) * len;
          for (const b of list) {
            if (h.hit.has(b) || segDist(b.x, b.cy, h.x, h.y, ex, ey) > b.w / 2 + 40) continue;
            h.hit.add(b);
            g.damage(b, DW.sweep, p.boss, sign(Math.cos(h.ty) * -h.vx) * 700, -700, 'pieces');
          }
          if (rand() < dt * 30) g.shake = Math.min(12, g.shake + 2);
        }
        if (h.t >= SWEEP_WARN + SWEEP_T) h.dead = true;
        break;
      }
      case 'orb': {
        let best: Body | null = null;
        let bd = Infinity;
        for (const b of list) {
          const d = Math.hypot(b.x - h.x, b.cy - h.y);
          if (d < bd) {
            bd = d;
            best = b;
          }
        }
        if (best) {
          const a = Math.atan2(best.cy - h.y, best.x - h.x);
          h.vx += (Math.cos(a) * 470 - h.vx) * Math.min(1, dt * 1.7);
          h.vy += (Math.sin(a) * 470 - h.vy) * Math.min(1, dt * 1.7);
        }
        h.x += h.vx * dt;
        h.y += h.vy * dt;
        if (best && best.contains(h.x, h.y, 20)) {
          h.dead = true;
          g.damage(best, DW.orb, p.boss, sign(h.vx) * 400, -350, 'ashes');
          g.burst(h.x, h.y, '#40c4ff', 12, 300);
        }
        if (h.t > 7) {
          h.dead = true;
          g.burst(h.x, h.y, '#40c4ff', 8, 200);
        }
        break;
      }
      case 'wave': {
        h.x += h.vx * dt;
        h.hit ??= new Set();
        for (const b of list) {
          if (h.hit.has(b) || !b.onGround || Math.abs(b.x - h.x) > b.w / 2 + 30 || Math.abs(b.y - h.y) > 12) continue;
          h.hit.add(b);
          g.damage(b, DW.wave, p.boss, sign(h.vx) * 600, -900, 'fling');
        }
        const fl = p.floor;
        if (!fl || h.x < fl.x - 30 || h.x > fl.x + fl.w + 30) h.dead = true;
        break;
      }
    }
  }
  p.hz = p.hz.filter((h) => !h.dead);
}
