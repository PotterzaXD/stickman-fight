import type { Game } from './game';
import { BABY_ELE, BOOGER, Body, CHICKEN, Cat, DRONE, Fighter, PENGUIN, PILLOW, SB_ALLY, Snowman, ZOMBIES, isZombie } from './entities';
import { zombieBoom } from './outbreak';
import { inZone } from './hill';
import { frogHop, oct22Reach, oct22Speed, updateGhost, wallDetour } from './oct22';
import { ICE_SPIKE, PIE, oct23Helper, oct23Reach, oct23Speed } from './oct23';
import { nov05BotSkill } from './nov05';
import { jayBotSkill } from './jay';
import { nov12BotSkill } from './nov12';
import { miniPilotShoot, updateGreenAir, updateMiniAir, updateRedAir } from './nov28';
import { updateSkyJet } from './dec04';
import { gunSoldierShoot, nov21BotSkill, pilotShoot, updateAircraft } from './nov21';
import { oct30BotSkill, oct30Helper, oct30Reach, oct30Speed } from './oct30';
import type { Difficulty, Intent, Platform } from './types';

const rand = Math.random;
const sign = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0);

/** Closest living enemy. Snowmen count as a bit farther so bots go for stickmen first. */
export function nearestEnemy(g: Game, me: Body, maxD = Infinity): Body | null {
  let best: Body | null = null;
  let bestD = maxD;
  for (const b of g.bodies()) {
    if (!b.alive || b.team === me.team) continue;
    const d = Math.hypot(b.x - me.x, b.cy - me.cy) * (b.kind !== 'fighter' ? 1.3 : 1);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

/** Ground that is safe to stand on: not lava, not spikes, not broken glass. */
function safe(g: Game, i: number) {
  return g.solid(i) && g.map.platforms[i].kind !== 'lava' && g.map.platforms[i].kind !== 'spikes';
}

/** First platform under (x, y), within `depth` pixels. */
export function platformBelow(g: Game, x: number, y: number, depth: number): Platform | null {
  let best: Platform | null = null;
  // A plain loop: this runs for every bot every frame, and the final PHYLISHIEUS map has hundreds of platforms.
  const list = g.map.platforms;
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (x < p.x || x > p.x + p.w) continue;
    if (!safe(g, i)) continue;
    if (p.y < y - 4 || p.y > y + depth) continue;
    if (!best || p.y < best.y) best = p;
  }
  return best;
}

export function nearestPlatform(g: Game, x: number, y: number): Platform | null {
  let best: Platform | null = null;
  let bestD = Infinity;
  for (const [i, p] of g.map.platforms.entries()) {
    if (!safe(g, i)) continue;
    const px = Math.max(p.x + 10, Math.min(p.x + p.w - 10, x));
    const d = Math.abs(px - x) + Math.max(0, p.y - y) * 0.3 + Math.max(0, y - p.y) * 0.6;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** Screen-space angle to throw at speed v (gravity g) so it lands on (dx, dy). Low arc when possible. */
export function ballisticAngle(dx: number, dy: number, v: number, g: number): number {
  const X = Math.abs(dx);
  const Y = -dy;
  const v2 = v * v;
  const disc = v2 * v2 - g * (g * X * X + 2 * Y * v2);
  const up = disc < 0 || X < 1 ? Math.PI / 4 : Math.atan((v2 - Math.sqrt(disc)) / (g * X));
  const dir = dx >= 0 ? 1 : -1;
  return Math.atan2(-Math.sin(up), dir * Math.cos(up));
}

interface Params {
  react: number;
  aimErr: number;
  swing: number;
  shieldP: number;
  skillP: number;
  edge: number;
  recover: number;
}

const PARAMS: Record<Difficulty | 'boss', Params> = {
  easy: { react: 0.55, aimErr: 0.4, swing: 4, shieldP: 0.12, skillP: 0.25, edge: 0.55, recover: 0.5 },
  medium: { react: 0.3, aimErr: 0.18, swing: 6, shieldP: 0.3, skillP: 0.5, edge: 0.9, recover: 0.85 },
  hard: { react: 0.12, aimErr: 0.05, swing: 8, shieldP: 0.55, skillP: 0.85, edge: 1, recover: 1 },
  boss: { react: 0.2, aimErr: 0.08, swing: 5, shieldP: 0, skillP: 0.6, edge: 1, recover: 1 },
};

export class BotBrain {
  private p: Params;
  private thinkT = 0;
  private time = rand() * 10;
  private target: Body | null = null;
  private shieldT = 0;
  private careEdge = true;
  private wander = 0;
  /** The Mini Aircraft's harmless shots: go after it instead for a while. */
  private lure: Body | null = null;
  private lureT = 0;

  constructor(diff: Difficulty | 'boss') {
    this.p = PARAMS[diff];
  }

  /** Somebody distracted this bot: it goes after them for `s` seconds. */
  distract(b: Body, s: number) {
    this.lure = b;
    this.lureT = s;
    this.thinkT = 0;
  }

  think(dt: number, f: Fighter, g: Game): Intent {
    const p = this.p;
    this.time += dt;
    this.thinkT -= dt;
    this.shieldT -= dt;
    this.lureT -= dt;
    const it: Intent = { moveX: 0, aim: null, shield: false, jump: false, skill: null, skillSlot: 0 };
    const fresh = this.thinkT <= 0;
    if (fresh) {
      this.thinkT = p.react * (0.7 + rand() * 0.6);
      this.target = this.lureT > 0 && this.lure?.alive && this.lure.team !== f.team ? this.lure : nearestEnemy(g, f);
      this.careEdge = rand() < p.edge;
      if (!f.boss && !f.shieldBroken && this.underThreat(f, g) && rand() < p.shieldP) this.shieldT = 0.3 + rand() * 0.4;
    }

    const t = this.target && this.target.alive ? this.target : null;
    if (!t) {
      // Nobody to fight: stroll around.
      if (fresh && rand() < 0.3) this.wander = rand() < 0.5 ? -1 : 1;
      it.moveX = this.wander * 0.5;
    } else {
      const sh = f.shoulder();
      const dx = t.x - f.x;
      const dy = t.cy - sh.y;
      const dist = Math.hypot(dx, dy);
      const w0 = f.weapons[0];
      const reach = f.reach(0) + 16 * f.scale + t.w / 2;

      if (f.boss) it.moveX = Math.abs(dx) > reach * 0.5 ? sign(dx) : 0;
      else if (w0.ranged) it.moveX = Math.abs(dx) > 520 ? sign(dx) : Math.abs(dx) < 240 ? -sign(dx) : 0;
      else it.moveX = Math.abs(dx) > reach * 0.7 ? sign(dx) : Math.abs(dx) < reach * 0.25 ? -sign(dx) * 0.5 : 0;
      // Stickman Infection: humans run from zombies unless one is right on them (then they hit back).
      if (g.inf && !f.zombie && t instanceof Fighter && t.zombie && dist > reach * 1.3) it.moveX = Math.abs(dx) < 900 ? -sign(dx) : 0;

      // Target is up on another platform: jump to it.
      if (dy < -110 * f.scale && f.onGround && rand() < dt * 3) it.jump = true;
      // Near the top of the jump and still too low: use the air jump.
      if (dy < -60 * f.scale && !f.onGround && f.airJumps > 0 && f.vy > -150 && f.vy < 200) it.jump = true;

      const base = Math.atan2(dy, dx) + (rand() - 0.5) * p.aimErr;
      it.aim = !w0.ranged && dist < reach * 1.6 ? base + Math.sin(this.time * p.swing) * 1.25 : base;

      if (fresh) this.pickSkill(f, g, dx, dy, dist, it);
    }

    // King of the Hill: head for the zone, and stay in it.
    if (g.hill && !f.boss && !f.cloneOf) {
      const h = g.hill;
      const hx = h.x - f.x;
      if (inZone(h, f)) {
        if (Math.abs(hx + it.moveX * 40) > h.w / 2 - 20) it.moveX = 0;
      } else if (!t || Math.abs(t.x - f.x) > 160 || rand() < 0.02) {
        it.moveX = Math.abs(hx) > 20 ? sign(hx) : 0;
        if (h.y < f.y - 60 && f.onGround && Math.abs(hx) < 360 && rand() < dt * 4) it.jump = true;
        if (h.y < f.y - 40 && !f.onGround && f.airJumps > 0 && f.vy > -150) it.jump = true;
      }
    }

    // Walls: find a way over (a bounce pad) or wait by the wall.
    if (!f.boss) it.moveX = wallDetour(g, f, it.moveX);

    // Don't walk off edges (easy bots sometimes do).
    if (f.onGround && it.moveX !== 0 && this.careEdge) {
      const probe = f.x + sign(it.moveX) * (f.w / 2 + 34);
      if (!platformBelow(g, probe, f.y, 700)) {
        const across = t && Math.abs(t.x - f.x) > 160 && t.y < f.y + 120;
        if (across && rand() < 0.6) it.jump = true;
        else it.moveX = 0;
      }
    }

    // Falling with nothing below: steer back and use the air jump.
    if (!f.onGround && !platformBelow(g, f.x, f.y, 2000)) {
      const np = nearestPlatform(g, f.x, f.y);
      if (np && rand() < p.recover + 0.1) {
        const cx = Math.max(np.x + 30, Math.min(np.x + np.w - 30, f.x));
        it.moveX = sign(cx - f.x);
        if (f.vy > 100 && f.y > np.y - 60 && f.airJumps > 0) it.jump = true;
      }
    }

    if (this.shieldT > 0 && !f.shieldBroken) {
      it.shield = true;
      it.moveX = 0;
    }
    return it;
  }

  private underThreat(f: Fighter, g: Game): boolean {
    for (const pr of g.projectiles) {
      if (pr.team === f.team) continue;
      const dx = f.x - pr.x;
      const dy = f.cy - pr.y;
      if (Math.hypot(dx, dy) < 240 && dx * pr.vx + dy * pr.vy > 0) return true;
    }
    for (const e of g.fighters) {
      if (!e.alive || e.team === f.team) continue;
      const d = Math.hypot(e.x - f.x, e.y - f.y);
      if (d < e.reach(0) + 40 && Math.abs(e.angVel[0]) > 4) return true;
    }
    return false;
  }

  private pickSkill(f: Fighter, g: Game, dx: number, dy: number, dist: number, it: Intent) {
    const p = this.p;
    for (let i = 0; i < f.weapons.length; i++) {
      if (f.cds[i] > 0 || (f.boomerangOut[i] ?? false)) continue;
      if (rand() > p.skillP) continue;
      const s = f.scale;
      const err = (rand() - 0.5) * p.aimErr;
      let angle: number | null = null;
      switch (f.weapons[i].id) {
        case 'sword':
        case 'ghostsword':
        case 'bricksword':
          if (Math.abs(dx) < 380 * s && Math.abs(dy) < 80 * s) angle = dx > 0 ? 0 : Math.PI;
          break;
        case 'prosword':
          // Slash reaches whoever is right in front.
          if (Math.abs(dx) < 230 * s && Math.abs(dy) < 120 * s) angle = dx > 0 ? 0 : Math.PI;
          break;
        case 'amidst':
          // The spike wave runs along the ground: use it when they're in front, on about the same level.
          if (Math.abs(dx) < 430 * s && Math.abs(dy) < 90 * s) angle = dx > 0 ? 0 : Math.PI;
          break;
        case 'spear':
          if (dist < f.weapons[i].length * s * 2.4) angle = Math.atan2(dy, dx);
          break;
        case 'hammer':
          if (dist < 230 * s) angle = Math.PI / 2;
          break;
        case 'bow':
          if (dist < 1100) angle = ballisticAngle(dx, dy, 1500, 350);
          break;
        case 'boomerang':
          if (dist < 520) angle = Math.atan2(dy, dx);
          break;
        case 'bomb':
          if (dist < 700) angle = ballisticAngle(dx, dy, 850, 1400);
          break;
        case 'katana':
          if (dist < 700 * s) angle = Math.atan2(dy, dx);
          break;
        case 'snowball': {
          // Build snowmen: throw at your own snowball on the ground.
          const mine = g.snowmen.filter((m) => m.alive && m.owner === f).length;
          const ball = mine < g.maxSnowmen ? g.groundBalls.find((b) => b.owner === f) : undefined;
          if (ball && rand() < p.skillP * 0.8) {
            const sh = f.shoulder();
            angle = ballisticAngle(ball.x - sh.x, ball.y - 8 - sh.y, 950, 1500);
          } else if (dist < 850) angle = ballisticAngle(dx, dy, 950, 1500);
          break;
        }
        case 'axe':
          if (dist < 480 * s) angle = Math.atan2(dy, dx);
          break;
        case 'shuriken':
          if (dist < 900) angle = ballisticAngle(dx, dy, 1300, 300);
          break;
        case 'laser':
          if (dist < 1500) angle = Math.atan2(dy, dx);
          break;
        case 'staff':
          if (dist < 900) angle = ballisticAngle(dx, dy, 900, 300);
          break;
        case 'six7':
          if (dist < 480 * s) angle = Math.atan2(dy, dx);
          break;
        case 'poop':
          if (dist < 700) angle = ballisticAngle(dx, dy, 850, 1400);
          break;
        case 'soup':
          if (dist < 750 * s) angle = ballisticAngle(dx, dy, 850, 1400);
          break;
        case 'catcall':
          angle = -Math.PI / 2;
          break;
        case 'treasure':
          if (f.nextCats || dist < 750) angle = ballisticAngle(dx, dy, 850, 1400);
          break;
        case 'ice':
          if (dist < 1000) angle = ballisticAngle(dx, dy, 1200, 200);
          break;
        case 'thunder':
          if (dist < 700 * s) angle = Math.atan2(dy, dx);
          break;
        case 'banana':
          if (dist < 700) angle = ballisticAngle(dx, dy, 850, 1400);
          break;
        case 'stick':
          if (dist < 420 * s * 0.5 + 200 && f.onGround) angle = Math.PI / 2;
          break;
        case 'mascotstick':
          if (dist < 230 && f.onGround) angle = Math.PI / 2;
          break;
        case 'firesword':
          if (dist < 750) angle = Math.atan2(dy, dx);
          break;
        case 'recall':
          // Call the boss ally whenever it's ready; otherwise Strike when close.
          if (f.summonCd <= 0) angle = -Math.PI / 2;
          else if (dist < 450) angle = Math.atan2(dy, dx);
          break;
        case 'dart':
          if (dist < 1000) angle = ballisticAngle(dx, dy, 1500, 300);
          break;
        case 'glove':
          if (dist < f.weapons[i].length * s * 3.2 + 30) angle = Math.atan2(dy, dx);
          break;
        case 'magnet':
          if (dist < 460 * s && dist > 120) angle = Math.atan2(dy, dx);
          break;
        case 'rocket':
          if (dist < 1200) angle = Math.atan2(dy, dx);
          break;
        case 'horns':
          if (Math.abs(dy) < 140 && Math.abs(dx) < 900 && f.onGround) angle = dx > 0 ? 0 : Math.PI;
          break;
        case 'headbutt':
          if (Math.abs(dx) < f.w / 2 + 120 && Math.abs(dy) < 160) angle = dx > 0 ? 0 : Math.PI;
          break;
        case 'trident':
          // Call Fish any time; the waves and the strike when someone is close.
          if (f.fishNext === 1 || dist < 600) angle = Math.atan2(dy, dx);
          break;
        case 'sniper':
          if (dist < 1800) angle = Math.atan2(dy, dx);
          break;
        case 'shotgun':
          // Best up close, but it still hits from far away.
          if (dist < 680) angle = Math.atan2(dy, dx);
          break;
        case 'pistol':
          if (dist < 900) angle = ballisticAngle(dx, dy, 1500, 250);
          break;
        case 'gun67':
          if (dist < 1400) angle = Math.atan2(dy, dx);
          break;
        case 'chainsaw':
          if (Math.abs(dx) < 400 * s && Math.abs(dy) < 80 * s) angle = dx > 0 ? 0 : Math.PI;
          break;
        case 'yoyo':
          if (dist < 500 * s) angle = Math.atan2(dy, dx);
          break;
        case 'crossbow':
          if (dist < 1500) angle = Math.atan2(dy, dx);
          break;
        case 'whip':
          if (dist < 460 * s) angle = Math.atan2(dy, dx);
          break;
        case 'fryfish':
          if (dist < 700) angle = ballisticAngle(dx, dy, 850, 1400);
          break;
        case 'egg':
          if (dist < 800) angle = ballisticAngle(dx, dy, 1000, 900);
          break;
        case 'gum':
          if (dist < 800) angle = ballisticAngle(dx, dy, 1100, 300);
          break;
        case 'drumstick':
          if (f.hp < f.maxHp * 0.7) angle = -Math.PI / 2;
          break;
        case 'summoner':
        case 'bravery':
        case 'chicklord':
        case 'lilpigeon':
        case 'bone':
          if (dist < 1000) angle = -Math.PI / 2;
          break;
        case 'pan':
        case 'bat':
          if (dist < f.reach(i) + 60) angle = Math.atan2(dy, dx);
          break;
        case 'guitar':
          if (dist < 240 * s) angle = Math.atan2(dy, dx);
          break;
        case 'slingshot':
          if (dist < 900) angle = ballisticAngle(dx, dy, 1300, 600);
          break;
        case 'flamethrower':
          if (dist < 420) angle = Math.atan2(dy, dx);
          break;
        case 'booger':
          if (dist < 800) angle = ballisticAngle(dx, dy, BOOGER.speed, BOOGER.g);
          break;
        case 'racket':
          if (dist < 900) angle = Math.atan2(dy, dx);
          break;
        case 'pie':
          if (dist < 800) angle = ballisticAngle(dx, dy, PIE.speed, PIE.g);
          break;
        case 'icecream':
          if (dist < ICE_SPIKE.range * 0.9) angle = Math.atan2(dy, dx);
          break;
        case 'rollingpin':
        case 'spatula':
          if (dist < f.reach(i) + 60) angle = Math.atan2(dy, dx);
          break;
        case 'ketchup':
          if (dist < 600) angle = ballisticAngle(dx, dy, 1000, 900);
          break;
        case 'popcorn':
          if (dist < 650) angle = ballisticAngle(dx, dy, 850, 1300);
          break;
        case 'lollipop':
          if (f.hp < f.maxHp * 0.8 || dist > 500) angle = -Math.PI / 2;
          break;
        case 'scythe':
          if (dist < f.reach(i) + 70) angle = Math.atan2(dy, dx);
          break;
        case 'pillow':
          if (dist < PILLOW.R * s) angle = Math.atan2(dy, dx);
          break;
        case 'watergun':
          if (dist < 520) angle = ballisticAngle(dx, dy, 1250, 700);
          break;
        case 'bubble':
          if (dist < 650) angle = Math.atan2(dy, dx);
          break;
        case 'scepter':
          // Blizzard any time; Ice Shard at range.
          if (f.fishNext !== 0 || dist < 1100) angle = Math.atan2(dy, dx);
          break;
        case 'kingtrident':
          // Summon Fish any time; Wave Crash and Water Jet when someone is in reach.
          if (f.fishNext === 2 || (f.fishNext === 0 && Math.abs(dy) < 260 && dist < 1100) || (f.fishNext === 1 && dist < 900)) angle = Math.atan2(dy, dx);
          break;
        case 'vinestaff':
          // Vine Whip at range, Root Trap when someone is near, Leaf Storm when they are close.
          if ((f.fishNext === 0 && dist < 820) || (f.fishNext === 1 && dist < 950) || (f.fishNext === 2 && dist < 420)) angle = Math.atan2(dy, dx);
          break;
      }
      if (angle === null) angle = oct30BotSkill(f, i, dx, dy, dist) ?? nov05BotSkill(f, i, dx, dy, dist) ?? nov12BotSkill(f, i, dx, dy, dist) ?? nov21BotSkill(f, i, dist) ?? jayBotSkill(f, i, dx, dy, dist) ?? null;
      if (angle !== null) {
        it.skill = angle + err;
        it.skillSlot = i;
        return;
      }
    }
  }
}

/** Snowmen walk around on their own and lob little snowballs at enemies. */
export function updateSnowman(s: Snowman, dt: number, g: Game) {
  s.thinkT -= dt;
  if (s.thinkT <= 0) {
    s.thinkT = 0.35 + rand() * 0.2;
    s.target = nearestEnemy(g, s);
    const t = s.target;
    s.moveX = 0;
    if (t) {
      const dx = t.x - s.x;
      if (Math.abs(dx) > 330) s.moveX = sign(dx);
      else if (Math.abs(dx) < 150) s.moveX = -sign(dx);
    } else if (rand() < 0.4) s.moveX = rand() < 0.5 ? -0.5 : 0.5;
    if (s.onGround && s.moveX !== 0 && !platformBelow(g, s.x + sign(s.moveX) * 40, s.y, 700)) s.moveX = 0;
  }
  if (!s.onGround && !platformBelow(g, s.x, s.y, 2000)) {
    const np = nearestPlatform(g, s.x, s.y);
    if (np) s.moveX = sign(np.x + np.w / 2 - s.x);
  }
  if (s.stun > 0) s.vx *= Math.max(0, 1 - 2 * dt);
  else s.vx += (s.moveX * 210 - s.vx) * Math.min(1, (s.onGround ? 10 : 4) * dt);
  if (s.moveX) s.facing = sign(s.moveX);

  const t = s.target && s.target.alive ? s.target : null;
  if (t && s.onGround && t.cy < s.cy - 120 && rand() < dt * 1.5) {
    s.vy = -860;
    s.onGround = false;
  }
  s.throwT -= dt;
  if (t && s.throwT <= 0) {
    const dx = t.x - s.x;
    const dy = t.cy - (s.y - s.h + 10);
    if (Math.hypot(dx, dy) < 760) {
      s.throwT = 1.4 + rand() * 0.9;
      s.facing = sign(dx) || s.facing;
      const a = ballisticAngle(dx, dy, 760, 1500) + (rand() - 0.5) * 0.12;
      g.spawnProj('minisnow', s, s.x + s.facing * 14, s.y - s.h + 18, a, 760, 1500, 12, 0);
    }
  }
}

/** AI cats run at the nearest enemy, jump up to reach it, and bite on touch. */
export function updateCat(c: Cat, dt: number, g: Game) {
  if (c.variant === 'redguy') return updateRedGuy(c, dt, g);
  if (c.variant === 'bee') return updateBee(c, dt, g);
  if (c.variant === 'drone') return updateDrone(c, dt, g);
  if (c.variant === 'aircraft') return updateAircraft(c, dt, g);
  if (c.variant === 'miniair') return updateMiniAir(c, dt, g);
  if (c.variant === 'redair') return updateRedAir(c, dt, g);
  if (c.variant === 'greenair') return updateGreenAir(c, dt, g);
  if (c.variant === 'skyjet') return updateSkyJet(c, dt, g);
  if (c.variant === 'ghost') return updateGhost(c, dt, g);
  // Ninjas blink next to whoever they are after.
  if (c.variant === 'ninja') ninjaBlink(c, dt, g);
  // The Chicken calls 3 more chicks every 3 seconds.
  if (c.variant === 'chicken') {
    c.callT -= dt;
    if (c.callT <= 0) {
      c.callT = CHICKEN.every;
      g.chickenCall(c);
    }
  }
  if (c.chargeDir) return updateCharge(c, dt, g);
  c.thinkT -= dt;
  c.attackT -= dt;
  if (c.thinkT <= 0) {
    c.thinkT = 0.25 + rand() * 0.2;
    c.target = c.variant === 'chicken' ? chickenTarget(g, c) : nearestEnemy(g, c);
    const t = c.target;
    c.moveX = t ? (Math.abs(t.x - c.x) > 12 ? sign(t.x - c.x) : 0) : rand() < 0.4 ? (rand() < 0.5 ? -0.5 : 0.5) : 0;
    // The Chicken with nobody close to its chicks goes back to them.
    if (!t && c.variant === 'chicken') {
      const home = chicksCenter(g, c);
      if (home && Math.abs(home.x - c.x) > 70) c.moveX = sign(home.x - c.x);
    }
    // The Fire Ally keeps its distance and throws fireballs.
    if (t && (c.variant === 'fireally' || c.variant === 'zshooter' || c.variant === 'gunsoldier' || c.variant === 'pilot' || c.variant === 'pilotmini' || c.variant === 'pilotgreen')) {
      const d = Math.abs(t.x - c.x);
      c.moveX = d < 260 ? -sign(t.x - c.x) : d > 480 ? sign(t.x - c.x) : 0;
    }
    // Don't run off an edge unless the target is across a small gap.
    if (c.onGround && c.moveX !== 0 && !platformBelow(g, c.x + sign(c.moveX) * 30, c.y, 700)) {
      // The Fire Ally backing away just stops at the edge.
      if (c.variant === 'fireally' || c.variant === 'zshooter' || c.variant === 'gunsoldier' || c.variant === 'pilot' || c.variant === 'pilotmini' || c.variant === 'pilotgreen') c.moveX = 0;
      else if (t && t.y < c.y + 80 && Math.abs(t.x - c.x) > 120 && rand() < 0.5) {
        c.vy = -900;
        c.onGround = false;
      } else c.moveX = 0;
    }
  }
  if (!c.onGround && !platformBelow(g, c.x, c.y, 2000)) {
    const np = nearestPlatform(g, c.x, c.y);
    if (np) {
      c.moveX = sign(np.x + np.w / 2 - c.x);
      // The little pigeon flies back up instead of falling.
      if (c.variant === 'lilpigeon' && c.vy > -100 && c.y > np.y - 60) c.vy = -520;
    }
  }
  // The boss ally walks a bit slower; fish flop about quickly.
  const speed = oct22Speed(c) ?? oct23Speed(c) ?? oct30Speed(c) ?? (isZombie(c.variant) ? ZOMBIES[c.variant].speed : c.variant === 'zombie' ? 300 : c.variant === 'babyele' ? 240 : c.variant === 'penguin' ? 190 : c.variant === 'ninja' ? 380 : c.variant === 'pilotmini' ? 460 : c.variant === 'retro' ? 290 :
    c.variant === 'memory' ? 280 : c.variant === 'fish' || c.variant === 'betta' ? 360 : c.variant === 'soldier' || c.variant === 'gunsoldier' || c.variant === 'sbsnow' || c.variant === 'fireally' || c.variant === 'skeleton' ? 300 : c.variant === 'dog' ? 380 : c.variant === 'chick' ? 300 : 330);
  if (c.stun > 0) c.vx *= Math.max(0, 1 - 2 * dt);
  else c.vx += (c.moveX * speed - c.vx) * Math.min(1, (c.onGround ? 10 : 4) * dt);
  if (c.moveX) c.facing = sign(c.moveX);
  frogHop(c, g);
  const t = c.target && c.target.alive ? c.target : null;
  oct23Helper(c, dt, g, t);
  oct30Helper(c, dt, g, t);
  const tall = c.variant === 'memory' || c.variant === 'soldier' || c.variant === 'sbsnow' || c.variant === 'fireally' || c.variant === 'skeleton' || c.h >= 60;
  if (t && c.onGround && t.cy < c.y - 90 && rand() < dt * 2.5) {
    c.vy = tall ? -1000 : -900;
    c.onGround = false;
  }
  // Pistol soldiers keep their distance and shoot (nov21.ts).
  if (c.variant === 'gunsoldier') return gunSoldierShoot(c, dt, g, t);
  if (c.variant === 'pilot' || c.variant === 'pilotgreen') return pilotShoot(c, dt, g, t);
  if (c.variant === 'pilotmini') return miniPilotShoot(c, dt, g, t);
  if (c.variant === 'fireally') {
    if (t) c.facing = sign(t.x - c.x) || c.facing;
    c.shootT -= dt;
    if (t && c.shootT <= 0 && c.stun <= 0) {
      const hx = c.x + c.facing * 22;
      const hy = c.y - 50;
      const dx = t.x - hx;
      const dy = t.cy - hy;
      if (Math.hypot(dx, dy) < 900) {
        c.shootT = SB_ALLY.fireEvery;
        c.attackT = 0.3;
        g.spawnProj('allyfire', c, hx, hy, ballisticAngle(dx, dy, 900, 300) + (rand() - 0.5) * 0.08, 900, 300, c.touchDmg, 0);
      }
    }
    return;
  }
  // The Baby Elephant sprays water at enemies a little way off (and still slaps with its trunk up close).
  if (c.variant === 'babyele') {
    c.shootT -= dt;
    if (t && c.shootT <= 0 && c.stun <= 0) {
      const hx = c.x + c.facing * 30;
      const hy = c.y - 34;
      const dx = t.x - hx;
      const dy = t.cy - hy;
      if (Math.abs(dx) > 90 && Math.hypot(dx, dy) < 520) {
        c.shootT = BABY_ELE.every;
        c.attackT = 0.5;
        c.facing = sign(dx) || c.facing;
        const a = Math.atan2(dy, dx);
        for (let k = 0; k < BABY_ELE.drops; k++) g.spawnProj('water', c, hx, hy, a + (k / (BABY_ELE.drops - 1) - 0.5) * 0.3, 1000 + rand() * 200, 600, BABY_ELE.spray, 0);
        g.play('splash');
      }
    }
  }
  // The Penguin: when an enemy is on the same level, it flops on its belly and slides into them.
  if (c.variant === 'penguin') {
    c.skillCd -= dt;
    if (t && c.onGround && c.skillCd <= 0 && c.stun <= 0 && Math.abs(t.x - c.x) < 460 && Math.abs(t.y - c.y) < 40) {
      c.skillCd = PENGUIN.slideEvery;
      c.chargeDir = sign(t.x - c.x) || c.facing;
      c.chargeT = PENGUIN.slideS;
      c.bumpCd.clear();
      g.text(c.x, c.y - c.h - 14, '🐧💨', '#ffffff', 20);
      return;
    }
  }
  // Shooter zombies keep away and throw goo that slows you down.
  if (c.variant === 'zshooter') {
    if (t) c.facing = sign(t.x - c.x) || c.facing;
    c.shootT -= dt;
    if (t && c.shootT <= 0 && c.stun <= 0) {
      const hx = c.x + c.facing * 22;
      const hy = c.y - 54;
      const dx = t.x - hx;
      const dy = t.cy - hy;
      if (Math.hypot(dx, dy) < 850) {
        c.shootT = 2.2 + rand() * 0.8;
        c.attackT = 0.6;
        g.spawnProj('goo', c, hx, hy, ballisticAngle(dx, dy, 850, 500) + (rand() - 0.5) * 0.1, 850, 500, c.touchDmg, 0);
      }
    }
    return;
  }
  // Exploder zombies blow up when they reach you.
  if (c.variant === 'zexploder' && c.stun <= 0) {
    for (const e of g.bodies()) {
      if (!e.alive || e.team === c.team || !e.contains(c.x, c.cy, c.w / 2 + 10)) continue;
      c.alive = false;
      c.hp = 0;
      zombieBoom(g, c);
      return;
    }
    return;
  }
  // Spear soldiers: the spear's thrust skill, a quick lunge with a long poke.
  if (c.variant === 'soldier') {
    c.skillCd -= dt;
    if (c.thrustT > 0) {
      c.thrustT -= dt;
      c.vx = c.facing * SOLDIER_THRUST.speed;
    } else if (t && c.skillCd <= 0 && c.stun <= 0 && c.attackT <= 0 && Math.abs(t.x - c.x) < SOLDIER_THRUST.range && Math.abs(t.cy - c.cy) < 90) {
      c.facing = sign(t.x - c.x) || c.facing;
      c.thrustT = SOLDIER_THRUST.s;
      c.skillCd = SOLDIER_THRUST.cd;
      c.vx = c.facing * SOLDIER_THRUST.speed;
    }
  }
  const thrust = c.thrustT > 0;
  if (c.attackT > 0 && !thrust) return;
  for (const e of g.bodies()) {
    // Spear soldiers poke from a spear's length away (twice as far in a thrust).
    // The Stick Brawl Snowman punches from an arm's length.
    // Skeletons swing a bone, the Chicken and the little pigeon peck, the dog bites.
    const reach =
      oct22Reach(c) ??
      oct23Reach(c) ??
      oct30Reach(c) ??
      (c.variant === 'soldier' ? c.w / 2 + (thrust ? SOLDIER_THRUST.reach : 55) : c.variant === 'sbsnow' || c.variant === 'skeleton' ? c.w / 2 + 24 : c.variant === 'chicken' || c.variant === 'lilpigeon' || c.variant === 'dog' ? c.w / 2 + 8 : c.w / 2);
    if (!e.alive || e.team === c.team || !e.contains(c.x, c.cy, reach)) continue;
    if (thrust) {
      c.thrustT = 0;
      g.catBite(c, e, c.touchDmg * SOLDIER_THRUST.mult);
    } else g.catBite(c, e);
    break;
  }
}

/** Bees fly straight at the closest enemy and sting. */
function updateBee(c: Cat, dt: number, g: Game) {
  c.thinkT -= dt;
  c.attackT -= dt;
  if (c.thinkT <= 0 || !c.target?.alive) {
    c.thinkT = 0.3 + rand() * 0.2;
    c.target = nearestEnemy(g, c);
  }
  const t = c.target && c.target.alive ? c.target : null;
  // No gravity for bees.
  c.vy -= g.gravity * dt;
  const wob = Math.sin(g.time * 7 + c.id) * 60;
  const tx = t ? t.x : c.owner.x + Math.sin(g.time + c.id) * 80;
  const ty = t ? t.cy : c.owner.y - 120;
  const dx = tx - c.x;
  const dy = ty - c.cy;
  const d = Math.hypot(dx, dy) || 1;
  const sp = t ? 380 : 220;
  c.vx += ((dx / d) * sp - c.vx) * Math.min(1, 5 * dt);
  c.vy += ((dy / d) * sp + wob - c.vy) * Math.min(1, 5 * dt);
  if (Math.abs(c.vx) > 20) c.facing = sign(c.vx);
  if (c.attackT > 0 || c.stun > 0) return;
  for (const e of g.bodies()) {
    if (!e.alive || e.team === c.team || !e.contains(c.x, c.cy, 10)) continue;
    g.catBite(c, e);
    c.vy = -260;
    c.vx = -c.facing * 200;
    break;
  }
}

/** The Robo Drone flies above its target and zaps it with a little laser. */
function updateDrone(c: Cat, dt: number, g: Game) {
  c.thinkT -= dt;
  c.shootT -= dt;
  if (c.thinkT <= 0 || !c.target?.alive) {
    c.thinkT = 0.3 + rand() * 0.2;
    c.target = nearestEnemy(g, c);
  }
  const t = c.target && c.target.alive ? c.target : null;
  // It hovers (no gravity).
  c.vy -= g.gravity * dt;
  const side = c.id % 2 ? 1 : -1;
  const tx = t ? t.x + side * 140 : c.owner.x + side * 70;
  const ty = (t ? t.y - t.h : c.owner.y - c.owner.h) - 120 + Math.sin(g.time * 3 + c.id) * 20;
  const dx = tx - c.x;
  const dy = ty - c.cy;
  const d = Math.hypot(dx, dy) || 1;
  const sp = Math.min(320, d * 3);
  c.vx += ((dx / d) * sp - c.vx) * Math.min(1, 4 * dt);
  c.vy += ((dy / d) * sp - c.vy) * Math.min(1, 4 * dt);
  if (t) c.facing = sign(t.x - c.x) || c.facing;
  else if (Math.abs(c.vx) > 20) c.facing = sign(c.vx);
  if (!t || c.shootT > 0 || c.stun > 0) return;
  const ex = t.x - c.x;
  const ey = t.cy - c.cy;
  if (Math.hypot(ex, ey) > 700) return;
  c.shootT = DRONE.every;
  c.attackT = 0.3;
  g.spawnProj('laser', c, c.x + c.facing * 12, c.cy + 6, Math.atan2(ey, ex), 1600, 0, c.touchDmg, 0);
}

/** A ninja far from its target disappears in smoke and shows up right next to it. */
function ninjaBlink(c: Cat, dt: number, g: Game) {
  c.skillCd -= dt;
  const t = c.target && c.target.alive ? c.target : null;
  if (!t || c.skillCd > 0 || c.stun > 0 || Math.hypot(t.x - c.x, t.cy - c.cy) < 220) return;
  if (!platformBelow(g, t.x, t.y - 10, 60)) return;
  c.skillCd = 4 + rand() * 2;
  g.burst(c.x, c.cy, '#424242', 12, 260);
  const side = rand() < 0.5 ? -1 : 1;
  c.x = Math.max(10, Math.min(g.map.w - 10, t.x + side * 40));
  c.y = t.y - 2;
  c.vx = 0;
  c.vy = 0;
  c.facing = -side;
  c.attackT = 0;
  g.burst(c.x, c.cy, '#424242', 12, 260);
  g.text(c.x, c.y - c.h - 16, '💨', '#ffffff', 20);
}

/** Where a Chicken's chicks are (the middle of them), or null if it has none. */
function chicksCenter(g: Game, c: Cat): { x: number; y: number } | null {
  let n = 0;
  let x = 0;
  let y = 0;
  for (const k of g.cats) {
    if (!k.alive || k.variant !== 'chick' || k.owner !== c.owner || k.team !== c.team) continue;
    n++;
    x += k.x;
    y += k.y;
  }
  return n ? { x: x / n, y: y / n } : null;
}

/** The Chicken protects its chicks: it goes for the enemy closest to them (or to itself when it has no chicks). */
function chickenTarget(g: Game, c: Cat): Body | null {
  const home = chicksCenter(g, c);
  if (!home) return nearestEnemy(g, c);
  let best: Body | null = null;
  let bestD = CHICKEN.guard;
  for (const b of g.bodies()) {
    if (!b.alive || b.team === c.team) continue;
    const d = Math.hypot(b.x - home.x, b.cy - home.y);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  // Nobody near the chicks: still fight anyone who comes close to the Chicken.
  return best ?? nearestEnemy(g, c, 260);
}

/** Lord of the Chicks: run one way as fast as you can, flattening everyone in the way, until the edge of the platform. */
function updateCharge(c: Cat, dt: number, g: Game) {
  c.attackT -= dt;
  c.chargeT -= dt;
  const dir = c.chargeDir;
  c.facing = dir;
  if (c.chargeT <= 0) {
    c.chargeDir = 0;
    return;
  }
  if (c.onGround) {
    c.vx = dir * (c.variant === 'chicken' ? 640 : 600);
    // At the edge of the platform (or a wall of the map): the charge is over, now stay and fight.
    if (!platformBelow(g, c.x + dir * (c.w / 2 + 6), c.y, 30) || c.x < 20 || c.x > g.map.w - 20) {
      c.chargeDir = 0;
      c.vx = 0;
    }
  } else if (!platformBelow(g, c.x, c.y, 2000)) {
    c.chargeDir = 0;
    return;
  }
  for (const e of g.bodies()) {
    if (!e.alive || e.team === c.team || !e.contains(c.x, c.cy, c.w / 2 + 6)) continue;
    if ((c.bumpCd.get(e.id) ?? 0) > g.time) continue;
    g.chargeHit(c, e);
  }
}

/** Spear soldiers' thrust: lunge speed, seconds, cooldown, how close it starts, reach, and damage (times a normal poke). */
export const SOLDIER_THRUST = { speed: 760, s: 0.3, cd: 3, range: 230, reach: 120, mult: 3.5 };

/**
 * The red guy from WORST Stickman Fighter: it just walks and jumps around (toward enemies, a bit randomly)
 * and hurts whoever it bumps into. Its arms and legs never move.
 */
function updateRedGuy(c: Cat, dt: number, g: Game) {
  c.thinkT -= dt;
  if (c.thinkT <= 0) {
    c.thinkT = 0.2 + rand() * 0.3;
    c.target = nearestEnemy(g, c);
    const t = c.target;
    c.moveX = t && rand() < 0.75 ? sign(t.x - c.x) : rand() < 0.5 ? -1 : 1;
  }
  // At an edge: hop over a gap toward the target, otherwise turn around.
  if (c.onGround && c.moveX !== 0 && !platformBelow(g, c.x + c.moveX * 20, c.y, 700)) {
    const t = c.target && c.target.alive ? c.target : null;
    if (t && sign(t.x - c.x) === c.moveX && Math.abs(t.x - c.x) > 100 && t.y < c.y + 80 && platformBelow(g, c.x + c.moveX * 200, c.y - 220, 620)) {
      c.vy = -950;
      c.vx = c.moveX * 300;
      c.onGround = false;
    } else {
      c.moveX = -c.moveX;
      c.vx = 0;
    }
  }
  // Falling with nothing below: steer hard back toward the nearest platform.
  let rescue = false;
  if (!c.onGround && !platformBelow(g, c.x, c.y, 2000)) {
    const np = nearestPlatform(g, c.x, c.y);
    if (np) {
      c.moveX = sign(np.x + np.w / 2 - c.x);
      rescue = true;
    }
  }
  if (c.stun > 0 && !rescue) c.vx *= Math.max(0, 1 - 2 * dt);
  else c.vx += (c.moveX * (rescue ? 340 : 260) - c.vx) * Math.min(1, (c.onGround || rescue ? 8 : 3) * dt);
  if (c.moveX) c.facing = sign(c.moveX);
  // Hops around all the time, like in WORST Stickman Fighter (but not off the edge of the map).
  if (c.onGround && rand() < dt * 2.2 && platformBelow(g, c.x + c.moveX * 150, c.y - 220, 620)) {
    c.vy = -700 - rand() * 250;
    c.onGround = false;
  }
  for (const e of g.bodies()) {
    if (!e.alive || e.team === c.team || !e.contains(c.x, c.cy, c.w / 2 + 6)) continue;
    if ((c.bumpCd.get(e.id) ?? 0) > g.time) continue;
    g.redBump(c, e);
    break;
  }
}
