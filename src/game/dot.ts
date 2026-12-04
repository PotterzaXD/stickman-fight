import { nearestEnemy } from './ai';
import { Fighter, type Body } from './entities';
import type { Game } from './game';
import type { Intent } from './types';
import { weapon, type WeaponId } from './weapons';

/*
 * The "." boss: every boss in one. It has 10 hearts instead of HP and the fight goes in turns.
 * Since December 4 it's a giant black stickman that walks and jumps on the ground (it doesn't fly any more),
 * and it's harder: longer chains of attacks, less time between them (even less as it loses hearts),
 * a shorter turn for you, and it swings at you up close between attacks.
 * Its turn: a chain of attacks from the other bosses, one after another. Your turn: it stops, tired,
 * and the first hit takes one heart. Then it attacks again. The tenth hit beats it.
 */

export const DOT = {
  hearts: 10,
  /** Attacks in each of its turns (it picks a number in between). */
  chainMin: 6,
  chainMax: 9,
  /** Seconds between its attacks (with all its hearts; it gets faster as it loses them, down to gapMin). */
  gap: 1.15,
  gapMin: 0.7,
  /** Seconds of your turn before it gets back up. */
  yourT: 5,
  speed: 360,
  /** The Pigeon move on the ground: a charge. */
  dive: 90,
  slam: 140,
  slamR: 230,
  zoneWarn: 1.0,
  shock: 80,
  shockR: 300,
  rain: 55,
};

/** Its attacks, each one from another boss. `w`: the boss weapon whose skill it borrows (none = its own move, below). */
export const DOT_MOVES: { icon: string; name: string; w?: WeaponId; color: string }[] = [
  { icon: '👹', name: 'Boss', w: 'thunder', color: '#ffeb3b' },
  { icon: '🐱', name: 'Grandfather Cat', w: 'soup', color: '#ff9800' },
  { icon: '⚪', name: 'Mascot', color: '#ffffff' },
  { icon: '🐃', name: 'Buffalo', w: 'horns', color: '#8d6e63' },
  { icon: '🐟', name: 'Fishy', w: 'trident', color: '#29b6f6' },
  { icon: '🐦', name: 'The Pigeon', color: '#90a4ae' },
  { icon: '❄️', name: 'Snow Queen', w: 'scepter', color: '#81d4fa' },
  { icon: '🌊', name: 'Tide King', w: 'kingtrident', color: '#0288d1' },
  { icon: '🌲', name: 'Ancient Guardian', w: 'vinestaff', color: '#7cb342' },
  { icon: '🐘', name: 'Magical Elephant', color: '#b0bec5' },
  { icon: '🌾', name: 'Giant Scarecrow', w: 'pitchfork', color: '#c49a5a' },
  { icon: '🤖', name: 'Robo Stick', w: 'robocannon', color: '#78909c' },
  { icon: '🍝', name: 'Jay mhuay', w: 'macaroni', color: '#ec407a' },
  { icon: '🦀', name: 'Jay mhuay', w: 'friedrice', color: '#ff7043' },
  { icon: '📖', name: 'PHYLISHIEUS', color: '#7e57c2' },
  { icon: '🐙', name: 'The Kraken', color: '#ad1457' },
];
const MASCOT = 2;
const PIGEON = 5;
const ELEPHANT = 9;
const PHYL = 14;
const KRAKEN = 15;

const sign = (v: number) => (v > 0 ? 1 : v < 0 ? -1 : 0);
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const rand = Math.random;

/** Make a boss fighter into the "." (a big round dot with eyes). */
export function initDot(f: Fighter) {
  // A giant stickman, like the other bosses (scale 2.6), all in black.
  f.speed = DOT.speed;
  f.hp = f.maxHp = DOT.hearts;
  f.weapons = [weapon('dotcore')];
  f.cds = [0];
  f.angles = [0.9];
  f.angVel = [0];
  f.boomerangOut = [false];
  f.dot = { turn: 'boss', t: 0, left: chain(), move: -1, moveT: 1.4, dive: 0, zoneT: 0, zoneX: 0, zoneY: 0, bob: rand() * 6 };
}

const chain = () => DOT.chainMin + Math.floor(rand() * (DOT.chainMax - DOT.chainMin + 1));

/** Its turn starts (it always goes first). */
function bossTurn(f: Fighter) {
  const d = f.dot!;
  d.turn = 'boss';
  d.left = chain();
  d.moveT = 1.2;
  d.dive = 0;
}

function yourTurn(g: Game, f: Fighter) {
  const d = f.dot!;
  d.turn = 'you';
  d.t = DOT.yourT;
  d.dive = 0;
  f.weapons = [weapon('dotcore')];
  f.cds = [0];
  g.say('dotYourTurn', g.fighters.indexOf(f), 2.5);
  g.text(f.x, f.y - f.h - 40, '😮‍💨', '#ffffff', 34);
  g.play('snowman');
}

/** Every frame, after the bot's brain: walk, jump and take its turns. */
export function dotThink(g: Game, f: Fighter, it: Intent, dt: number) {
  const d = f.dot!;
  // Nothing slows it down or knocks it over.
  f.stun = f.frozenT = f.bubbleT = f.sleepT = f.downT = f.burnT = f.poisonT = f.mattT = f.slowT = 0;
  it.shield = false;
  it.skill = null;
  d.bob += dt;
  const t = nearestEnemy(g, f);
  if (d.turn === 'you') {
    // Tired: it stands still, catching its breath, where anyone can reach it.
    it.moveX = 0;
    it.jump = false;
    it.aim = null;
    d.t -= dt;
    if (d.t <= 0) {
      g.say('dotTooSlow', g.fighters.indexOf(f), 2);
      bossTurn(f);
    }
    return;
  }
  if (d.dive > 0) {
    charge(g, f, dt, it);
    return;
  }
  if (d.zoneT > 0) {
    d.zoneT -= dt;
    if (d.zoneT <= 0) krakenSlam(g, f);
  }
  d.moveT -= dt;
  if (d.moveT <= 0) {
    if (d.left > 0 && t) {
      d.left--;
      // Faster as it loses hearts.
      const lost = clamp((DOT.hearts - f.hp) / Math.max(1, DOT.hearts - 1), 0, 1);
      d.moveT = DOT.gap - (DOT.gap - DOT.gapMin) * lost;
      attack(g, f, t);
    } else if (d.zoneT <= 0) yourTurn(g, f);
  }
  if (!t) {
    it.moveX = 0;
    it.aim = null;
    return;
  }
  // Walk after them (not too close), jump up to them, and swing when they're in reach.
  f.facing = sign(t.x - f.x) || f.facing;
  const dx = t.x - f.x;
  const want = Math.abs(dx) > 180 ? dx - sign(dx) * 150 : 0;
  it.moveX = Math.abs(want) > 20 ? clamp(want / 160, -1, 1) : 0;
  it.jump = f.onGround && t.y < f.y - 140 && Math.abs(dx) < 500 && rand() < dt * 3;
  const near = Math.hypot(dx, t.cy - f.cy) < f.reach(0) + 60;
  it.aim = near ? Math.atan2(t.cy - f.cy, dx) + Math.sin(d.bob * 9) * 0.9 : null;
}

/** One attack, borrowed from a random boss (never the same one twice in a row). */
function attack(g: Game, f: Fighter, t: Body) {
  const d = f.dot!;
  let k = Math.floor(rand() * DOT_MOVES.length);
  if (k === d.move) k = (k + 1) % DOT_MOVES.length;
  d.move = k;
  const mv = DOT_MOVES[k];
  g.text(f.x, f.y - f.h - 50, `${mv.icon} ${mv.name}!`, mv.color, 26);
  g.burst(f.x, f.cy, mv.color, 14, 300);
  const angle = Math.atan2(t.cy - f.cy, t.x - f.x);
  if (mv.w) {
    f.weapons = [weapon(mv.w)];
    f.cds = [0];
    f.boomerangOut = [false];
    f.angles = [angle];
    f.angVel = [0];
    g.useSkill(f, 0, angle);
    return;
  }
  switch (k) {
    case MASCOT:
      shock(g, f);
      break;
    case PIGEON:
      d.dive = 0.75;
      f.facing = sign(t.x - f.x) || f.facing;
      f.hitCd.clear();
      g.play('jump');
      break;
    case ELEPHANT:
      for (let i = 0; i < 8; i++) g.spawnProj('water', f, f.x, f.cy, angle + (rand() - 0.5) * 0.35, 1000 + rand() * 300, 500, 14, 0);
      g.play('splash');
      break;
    case PHYL:
      // Burning books fall from the sky around you.
      for (let i = 0; i < 6; i++) {
        const x = t.x + (i - 2.5) * 110 + (rand() - 0.5) * 40;
        g.spawnProj('fireball', f, x, t.y - 700 - rand() * 150, Math.PI / 2, 650, 300, DOT.rain, 0);
      }
      g.play('boom');
      break;
    case KRAKEN:
      d.zoneT = DOT.zoneWarn;
      d.zoneX = t.x;
      d.zoneY = t.y;
      g.play('splash');
      break;
  }
}

/** The Pigeon move, on foot: a charge along the ground that hits everyone on the way. */
function charge(g: Game, f: Fighter, dt: number, it: Intent) {
  const d = f.dot!;
  d.dive -= dt;
  it.moveX = 0;
  it.jump = false;
  it.aim = null;
  f.vx = f.facing * 1250;
  for (const e of g.bodies()) {
    if (!e.alive || e.team === f.team || (f.hitCd.get(e.id) ?? 0) > g.time) continue;
    if (Math.abs(e.x - f.x) > f.w / 2 + e.w / 2 + 10 || Math.abs(e.cy - f.cy) > f.h / 2 + e.h / 2) continue;
    f.hitCd.set(e.id, g.time + 1);
    g.damage(e, DOT.dive, f, (sign(e.x - f.x) || 1) * 700, -600, 'fling');
  }
  if (rand() < dt * 30) g.burst(f.x - f.facing * f.w * 0.5, f.y - 6, '#9e9e9e', 2, 160, false);
  if (d.dive <= 0 || f.x < 40 || f.x > g.map.w - 40) {
    d.dive = 0;
    f.vx *= 0.3;
  }
}

/** The Mascot's smash: a shockwave all around it. */
function shock(g: Game, f: Fighter) {
  g.ring(f.x, f.cy, DOT.shockR, 0.45, '#ffffff');
  g.burst(f.x, f.cy, '#ffffff', 20, 420);
  g.shake = Math.min(18, g.shake + 8);
  g.play('boom');
  for (const e of g.bodies()) {
    if (!e.alive || e.team === f.team) continue;
    const dx = e.x - f.x;
    if (Math.hypot(dx, e.cy - f.cy) > DOT.shockR + e.w / 2) continue;
    g.damage(e, DOT.shock, f, (sign(dx) || 1) * 650, -650, 'fling');
  }
}

/** The Kraken's slam: tentacles come down over the marked zone. */
function krakenSlam(g: Game, f: Fighter) {
  const d = f.dot!;
  d.zoneT = 0;
  g.ring(d.zoneX, d.zoneY - 30, DOT.slamR, 0.4, '#ad1457');
  g.burst(d.zoneX, d.zoneY - 20, '#ad1457', 24, 460);
  g.burst(d.zoneX, d.zoneY - 20, '#4fc3f7', 14, 360);
  g.text(d.zoneX, d.zoneY - 140, '🐙 SLAM!', '#f48fb1', 30);
  g.shake = Math.min(18, g.shake + 12);
  g.play('boom');
  for (const e of g.bodies()) {
    if (!e.alive || e.team === f.team) continue;
    if (Math.abs(e.x - d.zoneX) > DOT.slamR + e.w / 2 || Math.abs(e.y - d.zoneY) > 260) continue;
    g.damage(e, DOT.slam, f, (sign(e.x - d.zoneX) || 1) * 500, -900, 'fling');
  }
}

/**
 * A hit about to land on the ".". Returns null for anyone else. On its turn nothing gets through (false);
 * on your turn the first hit takes a heart (true) and its turn starts again.
 */
export function dotGuard(g: Game, target: Body, src: Body | null): boolean | null {
  if (!(target instanceof Fighter) || !target.dot || !target.alive) return null;
  const d = target.dot;
  if (d.turn !== 'you' || !src) {
    if (src && rand() < 0.3) g.text(target.x, target.y - target.h - 20, '🛡️', '#ffffff', 22);
    return false;
  }
  target.hp -= 1;
  target.hurtFlash = 0.3;
  g.shake = Math.min(18, g.shake + 10);
  g.burst(target.x, target.cy, '#ff1744', 20, 420);
  g.text(target.x, target.y - target.h - 40, '💔', '#ff1744', 40);
  g.play('heavy');
  const by = src instanceof Fighter ? src : null;
  if (by && by !== target) {
    target.lastHitBy = by;
    target.lastHitT = g.time;
  }
  if (target.hp <= 0) {
    g.kill(target, src, 'pop');
    return true;
  }
  g.say(target.hp === 1 ? 'dotLastHeart' : 'dotHit', g.fighters.indexOf(target), 2.2);
  bossTurn(target);
  target.vy = -600;
  return true;
}
