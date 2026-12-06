import type { Body, Fighter } from './entities';
import type { Game } from './game';

/*
 * The December 6 update: the Pro Sword, the reward for clearing all 50 stages of Parkour Obby.
 * 50 a hit. Its skill, Slash, cuts whoever is right in front of you for 70.
 */

export const PRO_SWORD = { hit: 50, slash: 70, reach: 230, high: 140 };

/** A slash mark left in the air (drawn for a moment). */
export interface ProSlash {
  x: number;
  y: number;
  dir: number;
  s: number;
  t: number;
}
export const PRO_SLASH_LIFE = 0.35;
const slashes = new WeakMap<Game, ProSlash[]>();
export const proSlashesOf = (g: Game) => slashes.get(g) ?? [];

/** Slash: whoever is closest in front of you (within reach) takes 70. */
export function proSlash(g: Game, f: Fighter, angle: number, dmg: number) {
  const dir = Math.abs(Math.cos(angle)) < 0.15 ? f.facing || 1 : Math.cos(angle) > 0 ? 1 : -1;
  f.facing = dir;
  const s = f.scale;
  let best: Body | null = null;
  let bestD = Infinity;
  for (const b of g.bodies()) {
    if (!b.alive || b.team === f.team) continue;
    const ahead = (b.x - f.x) * dir;
    if (ahead < -b.w / 2 || ahead > PRO_SWORD.reach * s + b.w / 2) continue;
    if (Math.abs(b.cy - f.cy) > PRO_SWORD.high * s + b.h / 2) continue;
    if (ahead < bestD) {
      bestD = ahead;
      best = b;
    }
  }
  const list = proSlashesOf(g);
  const x = best ? best.x : f.x + dir * 120 * s;
  const y = best ? best.cy : f.cy;
  list.push({ x, y, dir, s, t: 0 });
  slashes.set(g, list);
  if (best) {
    f.hitCd.set(best.id, g.time + 0.5);
    g.damage(best, dmg, f, dir * 900, -520, 'ragdoll');
    g.burst(x, y, '#ffd54f', 14, 380);
  }
  g.text(f.x, f.y - f.h - 40, '⚔️ SLASH!', '#ffd54f', 24);
  g.play('throw');
}

export function ageDec06(g: Game, dt: number) {
  const list = slashes.get(g);
  if (!list?.length) return;
  for (const sl of list) sl.t += dt;
  slashes.set(g, list.filter((sl) => sl.t < PRO_SLASH_LIFE));
}
