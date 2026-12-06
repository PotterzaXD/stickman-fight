import { Body, Cat, Fighter, SKY_JET, type Projectile } from './entities';
import type { Game } from './game';
import { bigBoom } from './nov21';
import type { MapDef, Platform } from './types';

/*
 * The December 4 update:
 * - The Skyblade Jet: a helper jet with no pilot (it flies itself). 800 HP, the fastest aircraft in the game,
 *   Quick Boost (a dash straight through enemies) and Air Strike (3 missiles from above).
 *   It comes with the Summoner and the Golden Pistol, and it's a Sandbox helper, once you have 20 achievements
 *   or have beaten Diwerty Diverty.
 * - The Amidst Sword (free): its skill sends a wave of 5 green crystal spikes along the ground, 55 a spike.
 * - The Sky Fortress: a floating fortress above the clouds. Diwerty Diverty is fought there, and beating him
 *   makes it a normal map for good.
 */

const sign = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0);
const rand = Math.random;

// ---------- the Skyblade Jet ----------

interface JetState {
  /** Seconds left of a Quick Boost (0 = not boosting), and seconds to the next one. */
  boost: number;
  boostCd: number;
  /** Seconds to the next Air Strike. */
  strikeCd: number;
  /** Boost direction. */
  bx: number;
  by: number;
}
const jets = new WeakMap<Cat, JetState>();
const jetOf = (c: Cat): JetState => {
  let s = jets.get(c);
  if (!s) {
    s = { boost: 0, boostCd: 1.5 + rand(), strikeCd: 2 + rand(), bx: 1, by: 0 };
    jets.set(c, s);
  }
  return s;
};
/** Boosting right now (for the long blue trail). */
export const jetBoosting = (c: Cat) => (jets.get(c)?.boost ?? 0) > 0;

/** The Summoner and the Golden Pistol: the Skyblade Jet flies in (one at a time), once it's unlocked. */
export function callSkyJet(g: Game, f: Fighter) {
  if (!f.skyjetAlly) return;
  if (g.cats.some((c) => c.alive && c.owner === f && c.variant === 'skyjet')) return;
  const c = new Cat(f, f.x - f.facing * 300, f.y - 320, SKY_JET.hp, SKY_JET.dmg, 'skyjet');
  c.vx = f.facing * 900;
  c.facing = f.facing || 1;
  g.cats.push(c);
  g.ring(c.x, c.cy, 120, 0.4, '#40c4ff');
  g.burst(c.x, c.cy, '#40c4ff', 14, 320);
  g.text(f.x, f.y - f.h - 140, '🛩️ SKYBLADE JET!', '#80d8ff', 26);
}

function nearestFoe(g: Game, c: Cat, range: number): Body | null {
  let best: Body | null = null;
  let bd = range;
  for (const b of g.bodies()) {
    if (!b.alive || b.team === c.team) continue;
    const d = Math.hypot(b.x - c.x, b.cy - c.cy);
    if (d < bd) {
      bd = d;
      best = b;
    }
  }
  return best;
}

function fly(g: Game, c: Cat, dt: number, tx: number, ty: number, sp: number, grip: number) {
  c.vy -= g.gravity * dt;
  const dx = Math.max(60, Math.min(g.map.w - 60, tx)) - c.x;
  const dy = Math.max(-260, ty) - c.cy;
  const d = Math.hypot(dx, dy) || 1;
  const v = Math.min(sp, d * 3);
  c.vx += ((dx / d) * v - c.vx) * Math.min(1, grip * dt);
  c.vy += ((dy / d) * v - c.vy) * Math.min(1, grip * dt);
}

/** Flies on its own: swoops over its target, boosts through enemies and calls in air strikes. */
export function updateSkyJet(c: Cat, dt: number, g: Game) {
  const s = jetOf(c);
  c.thinkT -= dt;
  if (c.thinkT <= 0 || !c.target?.alive) {
    c.thinkT = 0.3 + rand() * 0.2;
    c.target = nearestFoe(g, c, 2800);
  }
  const t = c.target?.alive ? c.target : null;
  s.boostCd -= dt;
  s.strikeCd -= dt;
  if (s.boost > 0) {
    // Quick Boost: straight on at full speed, hitting everyone on the way.
    s.boost -= dt;
    c.vy -= g.gravity * dt;
    c.vx = s.bx * SKY_JET.boost;
    c.vy = s.by * SKY_JET.boost;
    c.facing = sign(s.bx) || c.facing;
    for (const e of g.bodies()) {
      if (!e.alive || e.team === c.team) continue;
      if (Math.abs(e.x - c.x) > (c.w + e.w) / 2 || Math.abs(e.cy - c.cy) > (c.h + e.h) / 2) continue;
      if ((c.bumpCd.get(e.id) ?? 0) > g.time) continue;
      c.bumpCd.set(e.id, g.time + 1);
      g.damage(e, SKY_JET.dmg, c, (sign(s.bx) || 1) * 700, -420, 'fling');
      g.burst(e.x, e.cy, '#80d8ff', 10, 320);
    }
    if (c.x < 70 || c.x > g.map.w - 70) s.boost = 0;
    return;
  }
  if (!t) {
    // Nobody to fight: circle above the owner.
    const a = g.time * 1.3 + c.id;
    fly(g, c, dt, c.owner.x + Math.cos(a) * 260, c.owner.y - c.owner.h - 230 + Math.sin(a) * 50, SKY_JET.speed * 0.5, 2.5);
    if (Math.abs(c.vx) > 40) c.facing = sign(c.vx);
    return;
  }
  // Swoop back and forth over the target, high up.
  const side = Math.sin(g.time * 0.9 + c.id) >= 0 ? 1 : -1;
  fly(g, c, dt, t.x + side * 280, t.cy - 300, SKY_JET.speed, 3.5);
  if (Math.abs(c.vx) > 40) c.facing = sign(c.vx);
  if (c.stun > 0) return;
  const dx = t.x - c.x;
  const dy = t.cy - c.cy;
  const dist = Math.hypot(dx, dy);
  // Air Strike: 3 missiles come down on them.
  if (s.strikeCd <= 0 && Math.abs(dx) < 420 && dy > 60) {
    s.strikeCd = SKY_JET.strikeEvery;
    c.attackT = 0.4;
    for (let k = 0; k < SKY_JET.missiles; k++) {
      const ox = (k - 1) * 22;
      const a = Math.atan2(dy, dx + (k - 1) * 70) + (rand() - 0.5) * 0.08;
      g.spawnProj('skymissile', c, c.x + ox, c.cy + 12, a, 1000 + k * 80, 500, SKY_JET.missile, 0);
    }
    g.text(c.x, c.y - 60, '🚀 AIR STRIKE!', '#80d8ff', 24);
    g.play('throw');
    return;
  }
  // Quick Boost: a dash right through them.
  if (s.boostCd <= 0 && dist < 900) {
    s.boostCd = SKY_JET.boostEvery;
    s.boost = SKY_JET.boostT;
    s.bx = dx / (dist || 1);
    s.by = dy / (dist || 1);
    c.bumpCd.clear();
    g.text(c.x, c.y - 60, '💨 BOOST!', '#e1f5fe', 22);
    g.ring(c.x, c.cy, 90, 0.3, '#40c4ff');
    g.play('jump');
  }
}

/** It has no pilot: it just blows up like the other aircraft (40 to enemies close by). */
export function skyJetDown(g: Game, c: Cat) {
  bigBoom(g, c, SKY_JET.boom);
}

/** An Air Strike missile went off: a small blue blast. */
function missileBlast(g: Game, p: Projectile, x: number, y: number) {
  p.dead = true;
  g.blastN++;
  for (const e of g.bodies()) {
    if (!e.alive || e.team === p.team) continue;
    const d = Math.hypot(e.x - x, e.cy - y);
    if (d > SKY_JET.blastR + e.w / 2) continue;
    g.damage(e, p.dmg, p.owner, (sign(e.x - x) || 1) * 520, -560, 'ashes');
  }
  g.blastN--;
  g.ring(x, y, SKY_JET.blastR, 0.3, '#40c4ff');
  g.burst(x, y, '#80d8ff', 12, 360);
  g.burst(x, y, '#ffffff', 6, 260);
  g.shake = Math.min(18, g.shake + 3);
  g.play('boom');
}

export function dec04Hit(g: Game, p: Projectile, _e: Body): boolean {
  if (p.kind !== 'skymissile') return false;
  missileBlast(g, p, p.x, p.y);
  return true;
}

export function dec04Splat(g: Game, p: Projectile, pl: Platform): boolean {
  if (p.kind !== 'skymissile') return false;
  missileBlast(g, p, p.x, Math.min(p.y, pl.y));
  return true;
}

// ---------- the Amidst Sword ----------

/** 5 crystal spikes, one after another along the ground, 55 a spike. */
export const AMIDST = { spikes: 5, dmg: 55, gap: 78, first: 70, every: 0.1, up: 0.14, stay: 0.55, down: 0.2, h: 110, w: 46 };

export interface Spike {
  x: number;
  y: number;
  /** Seconds since it was made (negative = still waiting its turn in the wave). */
  t: number;
  team: number;
  /** Size (the fighter's scale). */
  s: number;
}
interface SpikeHost {
  owner: Body;
  dmg: number;
  hit: Set<number>;
}
const spikes = new WeakMap<Game, Spike[]>();
const spikeHost = new WeakMap<Spike, SpikeHost>();
export const spikesOf = (g: Game) => spikes.get(g) ?? [];
export const setSpikes = (g: Game, list: Spike[]) => spikes.set(g, list);
const spikeLife = AMIDST.up + AMIDST.stay + AMIDST.down;

/** The top of the first solid ground under (x, y) within `reach` below, or null (a gap: the wave stops there). */
function groundAt(g: Game, x: number, y: number, reach: number): number | null {
  let best: number | null = null;
  for (const [i, p] of g.map.platforms.entries()) {
    if (p.kind === 'lava' || p.temp || !g.solid(i)) continue;
    if (x < p.x || x > p.x + p.w || p.y < y - 60 || p.y > y + reach) continue;
    if (best === null || p.y < best) best = p.y;
  }
  return best;
}

/** The skill: a wave of crystal spikes runs along the ground the way you aim. */
export function amidstSkill(g: Game, f: Fighter, angle: number, dmg: number) {
  const dir = Math.abs(Math.cos(angle)) < 0.15 ? f.facing || 1 : sign(Math.cos(angle));
  f.facing = dir;
  const list = spikesOf(g);
  let y = f.onGround ? f.y : groundAt(g, f.x, f.y, 600) ?? f.y;
  const s = Math.max(1, f.scale * 0.7);
  for (let k = 0; k < AMIDST.spikes; k++) {
    const x = f.x + dir * (AMIDST.first + k * AMIDST.gap) * s;
    const gy = groundAt(g, x, y, 140);
    if (gy === null) break;
    y = gy;
    const sp: Spike = { x, y, t: -k * AMIDST.every, team: f.team, s };
    spikeHost.set(sp, { owner: f, dmg, hit: new Set() });
    list.push(sp);
  }
  setSpikes(g, list);
  g.burst(f.x + dir * 40, f.y - 6, '#76ff03', 10, 260);
  g.text(f.x, f.y - f.h - 40, '💚 SPIKE WAVE!', '#b2ff59', 24);
  g.play('throw');
}

/** The host: a spike that is up hits each enemy over it once. */
export function updateDec04(g: Game) {
  for (const sp of spikesOf(g)) {
    if (sp.t < 0 || sp.t > AMIDST.up + AMIDST.stay) continue;
    const host = spikeHost.get(sp);
    if (!host) continue;
    const w = (AMIDST.w * sp.s) / 2;
    const top = sp.y - AMIDST.h * sp.s * Math.min(1, sp.t / AMIDST.up);
    for (const e of g.bodies()) {
      if (!e.alive || e.team === sp.team || host.hit.has(e.id)) continue;
      if (Math.abs(e.x - sp.x) > w + e.w / 2 || e.y < top || e.y - e.h > sp.y + 6) continue;
      host.hit.add(e.id);
      g.damage(e, host.dmg, host.owner, (sign(e.x - sp.x) || 1) * 260, -900, 'ragdoll');
      g.burst(e.x, e.cy, '#b2ff59', 8, 300);
    }
  }
}

/** Every device: spikes come up (with a crack of green light), stay, and sink back down. */
export function ageDec04(g: Game, dt: number) {
  const list = spikesOf(g);
  if (!list.length) return;
  for (const sp of list) {
    const was = sp.t;
    sp.t += dt;
    if (was < 0 && sp.t >= 0) {
      g.burst(sp.x, sp.y - 10, '#76ff03', 6, 260, false);
      g.burst(sp.x, sp.y - 4, '#33691e', 4, 200, false);
    }
  }
  setSpikes(g, list.filter((sp) => sp.t < spikeLife));
}

/** How tall a spike is right now (0 to 1). */
export function spikeRise(sp: Spike): number {
  if (sp.t < 0) return 0;
  if (sp.t < AMIDST.up) return sp.t / AMIDST.up;
  if (sp.t < AMIDST.up + AMIDST.stay) return 1;
  return Math.max(0, 1 - (sp.t - AMIDST.up - AMIDST.stay) / AMIDST.down);
}

// ---------- the Sky Fortress ----------

const P = (x: number, y: number, w: number, h = 24): Platform => ({ x, y, w, h });
const B = (kind: Platform['kind'], x: number, y: number, w: number, h = 24): Platform => ({ x, y, w, h, kind });

/** Diwerty Diverty's home: a Giant (4400 x 2400) floating fortress above the clouds (see the picture). Fall off and you're out. */
export const SKY_FORTRESS: MapDef = {
  id: 'skyfortress',
  name: 'm.skyfortress',
  w: 4400,
  h: 2400,
  theme: 'skyfort',
  builtin: true,
  platforms: [
    // The great deck.
    P(400, 1800, 3600, 90),
    // The banner towers at both ends of the deck.
    B('concrete', 420, 1560, 90, 30),
    B('concrete', 3890, 1560, 90, 30),
    // Hover platforms, low and high.
    P(640, 1480, 340, 26),
    P(3420, 1480, 340, 26),
    P(1220, 1300, 320, 26),
    P(2860, 1300, 320, 26),
    P(820, 1080, 280, 26),
    P(3300, 1080, 280, 26),
    P(1500, 900, 260, 26),
    P(2640, 900, 260, 26),
    // The keep's balcony and its roof.
    P(2030, 1560, 340, 26),
    B('concrete', 2110, 1340, 180, 30),
    // Little floating islands off both ends.
    P(60, 1620, 220, 30),
    P(4120, 1620, 220, 30),
  ],
  spawns: [700, 1000, 1400, 1800, 2600, 3000, 3400, 3700].map((x) => ({ x, y: 1800 })),
};
