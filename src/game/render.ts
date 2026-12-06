import type { Body, Cat, Fighter, Snowman, Projectile } from './entities';
import { BOSS_TEAM, FEED_LIFE, type Game } from './game';
import { FEED_STYLE, feedParts, helperName } from './killfeed';
import { drawExtraDeco, drawExtraProjectile, drawExtraWeapon, drawRedGuy, drawSbAlly } from './extras';
import { drawGadget, drawGadgetDeco, drawGadgetProjectile, drawGadgetProp, drawGadgetWeapon, drawHill, drawModeBoard } from './gadgets';
import { HILL, RACE_WEAPONS } from './hill';
import { drawCritter, drawCritterDeco, drawCritterProjectile, drawCritterProp, drawCritterWeapon } from './critters';
import { t } from '../i18n';
import { drawCorpse, type Corpse } from './finish';
import { THEMES, purplePortals } from './maps';
import { drawPhyl, drawPhylBack, drawPhylDeco, drawPhylHelper, drawPhylHud, drawPhylWorld } from './phylDraw';
import type { MapDef, Platform } from './types';
import { GUNS, type WeaponId } from './weapons';
import { drawBravery, drawBubble, drawBubbleWand, drawGun67, drawPan, drawPistol, drawShotgun, drawSniper, drawSummoner, drawWaterGun } from './guns';
import { drawHat } from './hats';
import { drawElephant, drawMonster, drawMonsterProp, drawMonsterBlock, drawMonsterDeco, drawMonsterProjectile, drawMonsterWeapon, drawOutbreakSky, drawPirateShip, drawXBossHead } from './monsters';
import { save } from '../save';
import { STOCK_LIVES } from './oct22';
import { drawIceSpike, drawPortal, drawTreatDeco, drawTreat, drawTreatProjectile, drawTreatWeapon } from './treats';
import { drawBlackout, drawEventsHud, drawEventsWorld, drawFunDeco, drawInfectionHud, drawProps } from './funDraw';
import { evOn } from './events';
import { SURV_TEAM } from './survival';
import { drawCrashGround, drawCrashSky, drawNov05Deco, drawNov05Hud, drawSurvivalHud, drawSurvivalWorld, drawNov05MapBack, drawNov05MapFront } from './nov05MapsDraw';
import { drawNov05Over, drawNov05Projectile, drawNov05Weapon } from './nov05Draw';
import { drawKrakenBack, drawKrakenFront } from './krakenDraw';
import { drawJayDress, drawJayHead, drawJayProjectile, drawJayWeapon } from './jayDraw';
import { drawDotWorld } from './dotDraw';
import { drawGoldPistol, drawNov21Helper, drawNov21Projectile, drawWrecks } from './nov21Draw';
import { drawBrickSword, drawBrickWalls, drawLegoProp, drawNov28Helper, drawNov28Projectile } from './nov28Draw';
import { drawAmidst, drawAmidstSpikes, drawDec04Helper, drawDec04Projectile, drawDiwerty, drawDiwertyWorld, drawDotCore, drawDotOver, drawSkyFortBack, drawSkyFortDeco, drawSkyFortFront } from './dec04Draw';
import { drawProSlashes, drawProSword } from './dec06Draw';
import { drawNov12Over, drawNov12Projectile, drawNov12Weapon } from './nov12Draw';
import { drawOct30Helper, drawOct30Over, drawOct30Projectile, drawOct30Weapon, drawWarps } from './oct30Draw';
import { clipAboveGround, drawCastle, drawToy, drawToyProjectile, drawToyWeapon, drawWall, swingArm, walkLegs } from './toys';

type Ctx = CanvasRenderingContext2D;

function hash(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Sky, far-away decoration and platforms. Also used by the map editor and map thumbnails. */
export function drawBackground(ctx: Ctx, map: MapDef, vw: number, vh: number, camX: number, time: number) {
  const th = THEMES[map.theme];
  const g = ctx.createLinearGradient(0, 0, 0, vh);
  g.addColorStop(0, th.sky[0]);
  g.addColorStop(1, th.sky[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, vw, vh);
  const par = camX * 0.08;
  if (th.deco === 'clouds') {
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (let i = 0; i < 7; i++) {
      const x = ((hash(i) * (vw + 300) - par - time * 8 * (0.5 + hash(i + 9))) % (vw + 300) + vw + 300) % (vw + 300) - 150;
      const y = vh * (0.08 + hash(i + 3) * 0.4);
      const r = 18 + hash(i + 5) * 26;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.arc(x + r, y + 6, r * 0.8, 0, Math.PI * 2);
      ctx.arc(x - r, y + 8, r * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (th.deco === 'stars') {
    for (let i = 0; i < 60; i++) {
      const tw = 0.5 + 0.5 * Math.sin(time * 2 + i);
      ctx.fillStyle = `rgba(255,255,255,${0.3 + tw * 0.6})`;
      const x = ((hash(i) * vw - par * 0.5) % vw + vw) % vw;
      ctx.fillRect(x, hash(i + 40) * vh * 0.7, 2, 2);
    }
  } else if (th.deco === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 70; i++) {
      const x = ((hash(i) * vw + Math.sin(time + i) * 20 - par) % vw + vw) % vw;
      const y = ((hash(i + 7) * vh + time * (30 + hash(i) * 40)) % vh + vh) % vh;
      ctx.beginPath();
      ctx.arc(x, y, 1.5 + hash(i + 2) * 2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (th.deco === 'space') {
    // Nebula, a ringed planet and twinkling stars
    const neb = ctx.createRadialGradient(vw * 0.25, vh * 0.3, 0, vw * 0.25, vh * 0.3, vw * 0.5);
    neb.addColorStop(0, 'rgba(156,39,176,0.28)');
    neb.addColorStop(1, 'rgba(156,39,176,0)');
    ctx.fillStyle = neb;
    ctx.fillRect(0, 0, vw, vh);
    for (let i = 0; i < 110; i++) {
      const tw = 0.5 + 0.5 * Math.sin(time * 2.5 + i * 1.7);
      ctx.fillStyle = `rgba(255,255,255,${0.25 + tw * 0.7})`;
      const x = ((hash(i) * vw - par * (0.3 + hash(i + 5))) % vw + vw) % vw;
      const sz = hash(i + 9) > 0.9 ? 3 : 2;
      ctx.fillRect(x, hash(i + 40) * vh, sz, sz);
    }
    const px = ((vw * 0.78 - par * 0.4) % (vw + 200) + vw + 200) % (vw + 200) - 100;
    const py = vh * 0.24;
    const pr = Math.min(vw, vh) * 0.09;
    ctx.fillStyle = '#ff8a65';
    ctx.beginPath();
    ctx.arc(px, py, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.arc(px + pr * 0.3, py + pr * 0.2, pr * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,224,178,0.8)';
    ctx.lineWidth = Math.max(2, pr * 0.12);
    ctx.beginPath();
    ctx.ellipse(px, py, pr * 1.7, pr * 0.45, -0.3, 0, Math.PI * 2);
    ctx.stroke();
  } else if (th.deco === 'beach') {
    // Sun, the sea on the horizon and a few clouds
    const sx = vw * 0.8 - par * 0.2;
    const sy = vh * 0.18;
    const sr = Math.min(vw, vh) * 0.07;
    ctx.fillStyle = 'rgba(255,241,118,0.35)';
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 1.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffee58';
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 4; i++) {
      const x = ((hash(i + 20) * (vw + 300) - par - time * 6) % (vw + 300) + vw + 300) % (vw + 300) - 150;
      const y = vh * (0.08 + hash(i + 23) * 0.2);
      const r = 16 + hash(i + 25) * 20;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.arc(x + r, y + 5, r * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    const sea = vh * 0.55;
    const sg = ctx.createLinearGradient(0, sea, 0, vh);
    sg.addColorStop(0, '#0288d1');
    sg.addColorStop(1, '#4fc3f7');
    ctx.fillStyle = sg;
    ctx.fillRect(0, sea, vw, vh - sea);
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 14; i++) {
      const x = ((hash(i + 60) * vw - par * 0.6 + Math.sin(time + i) * 10) % vw + vw) % vw;
      const y = sea + 12 + hash(i + 61) * (vh - sea - 20);
      line(ctx, x, y, x + 18 + hash(i) * 20, y);
    }
  } else if (th.deco === 'war') {
    // Dusty battlefield: ruined buildings far away, smoke columns and flak puffs.
    ctx.fillStyle = 'rgba(70,62,50,0.45)';
    for (let i = 0; i < 9; i++) {
      const bw = 50 + hash(i + 70) * 90;
      const bh = vh * (0.12 + hash(i + 71) * 0.18);
      const x = ((hash(i + 72) * (vw + 200) - par * 0.4) % (vw + 200) + vw + 200) % (vw + 200) - 100;
      const y = vh * 0.72 - bh;
      ctx.fillRect(x, y, bw, bh + vh);
      // Broken top
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + bw * 0.3, y - 14 - hash(i) * 18);
      ctx.lineTo(x + bw * 0.55, y - 4);
      ctx.lineTo(x + bw * 0.8, y - 20 - hash(i + 3) * 10);
      ctx.lineTo(x + bw, y);
      ctx.fill();
    }
    for (let i = 0; i < 3; i++) {
      const sx = ((hash(i + 80) * vw - par * 0.5) % vw + vw) % vw;
      for (let k = 0; k < 7; k++) {
        const rise = (time * 0.12 + k / 7) % 1;
        ctx.fillStyle = `rgba(90,85,80,${0.32 * (1 - rise)})`;
        ctx.beginPath();
        ctx.arc(sx + Math.sin(time + k) * 10 + rise * 40, vh * 0.7 - rise * vh * 0.55, 14 + rise * 40, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    for (let i = 0; i < 4; i++) {
      const ph = (time * 0.35 + hash(i + 90)) % 1;
      if (ph > 0.25) continue;
      const fx = hash(i + 91 + Math.floor(time * 0.35 + hash(i + 90))) * vw;
      const fy = vh * (0.1 + hash(i + 92) * 0.25);
      ctx.fillStyle = `rgba(50,45,40,${0.5 * (1 - ph * 4)})`;
      ctx.beginPath();
      ctx.arc(fx, fy, 8 + ph * 60, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (!drawExtraDeco(ctx, th.deco, vw, vh, par, time) && !drawCritterDeco(ctx, th.deco, vw, vh, par, time) && !drawMonsterDeco(ctx, th.deco, vw, vh, par, time) && !drawGadgetDeco(ctx, th.deco, vw, vh, par, time) && !drawTreatDeco(ctx, th.deco, vw, vh, par, time) && !drawFunDeco(ctx, th.deco, vw, vh, par, time) && !drawPhylDeco(ctx, th.deco, vw, vh, par, time) && !drawNov05Deco(ctx, th.deco, vw, vh, par, time) && !drawSkyFortDeco(ctx, th.deco, vw, vh, par, time)) {
    for (let i = 0; i < 40; i++) {
      const x = ((hash(i) * vw - par) % vw + vw) % vw;
      const y = vh - (((hash(i + 7) * vh + time * (40 + hash(i) * 60)) % vh) + vh) % vh;
      ctx.fillStyle = `rgba(255,${120 + Math.floor(hash(i) * 100)},40,${0.4 + hash(i + 1) * 0.5})`;
      ctx.fillRect(x, y, 3, 3);
    }
  }
}

/** Concrete, lava, glass and sandbag blocks from the map editor. */
function drawBlock(ctx: Ctx, p: Platform, time: number, gone: number) {
  if (drawMonsterBlock(ctx, p, time)) return;
  if (p.kind === 'wall') return drawWall(ctx, p);
  const r = Math.min(8, p.h / 2);
  if (p.kind === 'sandbag') {
    // Rows of stacked sandbags, each row shifted by half a bag.
    const rowH = Math.min(18, Math.max(10, p.h / Math.max(1, Math.round(p.h / 16))));
    const bagW = 30;
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x - 2, p.y - 2, p.w + 4, p.h + 4);
    ctx.clip();
    let row = 0;
    for (let y = p.y + p.h - rowH; y > p.y - rowH + 1; y -= rowH, row++) {
      for (let x = p.x - (row % 2 ? bagW / 2 : 0); x < p.x + p.w; x += bagW) {
        const bx = Math.max(p.x, x);
        const bw = Math.min(p.x + p.w, x + bagW) - bx;
        if (bw < 6) continue;
        ctx.fillStyle = (row + Math.round(x / bagW)) % 3 ? '#c8a165' : '#b8925a';
        ctx.strokeStyle = '#6d5530';
        ctx.lineWidth = 1.5;
        roundRect(ctx, bx + 1, Math.max(p.y, y) + 1, bw - 2, rowH - 1, Math.min(7, rowH / 2));
        ctx.fill();
        ctx.stroke();
        // Tied ends
        ctx.strokeStyle = 'rgba(80,60,30,0.5)';
        ctx.beginPath();
        ctx.moveTo(bx + bw / 2, Math.max(p.y, y) + 3);
        ctx.lineTo(bx + bw / 2, Math.max(p.y, y) + rowH - 3);
        ctx.stroke();
      }
    }
    ctx.restore();
    return;
  }
  if (p.kind === 'concrete') {
    ctx.fillStyle = '#9e9e9e';
    roundRect(ctx, p.x, p.y, p.w, p.h, r * 0.5);
    ctx.fill();
    ctx.fillStyle = '#bdbdbd';
    ctx.fillRect(p.x, p.y, p.w, Math.min(8, p.h * 0.35));
    // Block seams
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 2;
    for (let y = p.y + 30; y < p.y + p.h; y += 30) {
      ctx.beginPath();
      ctx.moveTo(p.x, y);
      ctx.lineTo(p.x + p.w, y);
      ctx.stroke();
    }
    for (let x = p.x + 60; x < p.x + p.w - 10; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, p.y + Math.min(8, p.h * 0.35));
      ctx.lineTo(x, p.y + Math.min(p.h, 30));
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.4)';
    roundRect(ctx, p.x, p.y, p.w, p.h, r * 0.5);
    ctx.stroke();
  } else if (p.kind === 'lava') {
    const g = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
    g.addColorStop(0, '#ffab00');
    g.addColorStop(0.4, '#ff6d00');
    g.addColorStop(1, '#b71c1c');
    ctx.fillStyle = g;
    roundRect(ctx, p.x, p.y, p.w, p.h, r);
    ctx.fill();
    // Bubbles popping on top
    ctx.fillStyle = '#ffd54f';
    const n = Math.max(2, Math.floor(p.w / 50));
    for (let i = 0; i < n; i++) {
      const ph = (time * (0.8 + hash(i + p.x) * 0.8) + hash(i * 3 + p.y)) % 1;
      const bx = p.x + ((i + 0.5) * p.w) / n + Math.sin(time * 2 + i) * 6;
      ctx.globalAlpha = 1 - ph;
      ctx.beginPath();
      ctx.arc(bx, p.y + 4 - ph * 14, 2 + ph * 4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(120,20,0,0.6)';
    ctx.lineWidth = 2;
    roundRect(ctx, p.x, p.y, p.w, p.h, r);
    ctx.stroke();
  } else if (p.kind === 'glass') {
    if (gone > 0) {
      // Broken: a faint outline that fills in just before it comes back.
      ctx.setLineDash([8, 8]);
      ctx.strokeStyle = `rgba(225,245,254,${gone < 2 ? 0.7 : 0.3})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(p.x, p.y, p.w, p.h);
      ctx.setLineDash([]);
      return;
    }
    ctx.fillStyle = 'rgba(179,229,252,0.45)';
    ctx.fillRect(p.x, p.y, p.w, p.h);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(p.x, p.y, p.w, p.h);
    // Shine
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 3;
    for (let x = p.x + 20; x < p.x + p.w - 10; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, p.y + p.h - 3);
      ctx.lineTo(Math.min(p.x + p.w - 3, x + p.h * 0.8), p.y + 3);
      ctx.stroke();
    }
  }
}

/** The big spaceship in the middle of the Space map (decks are the platforms on top of it). */
function drawSpaceship(ctx: Ctx, cx: number, deck: number, time: number) {
  const L = cx - 360;
  const R = cx + 360;
  // Engine flame
  const fl = 40 + Math.sin(time * 30) * 10;
  ctx.fillStyle = '#ff9800';
  ctx.beginPath();
  ctx.moveTo(L - 30, deck + 50);
  ctx.lineTo(L - 30 - fl * 2, deck + 80);
  ctx.lineTo(L - 30, deck + 110);
  ctx.fill();
  ctx.fillStyle = '#ffeb3b';
  ctx.beginPath();
  ctx.moveTo(L - 30, deck + 64);
  ctx.lineTo(L - 30 - fl, deck + 80);
  ctx.lineTo(L - 30, deck + 96);
  ctx.fill();
  // Cockpit dome
  ctx.fillStyle = 'rgba(129,212,250,0.25)';
  ctx.strokeStyle = 'rgba(179,229,252,0.7)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, deck, 175, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Hull
  const g = ctx.createLinearGradient(0, deck, 0, deck + 150);
  g.addColorStop(0, '#eceff1');
  g.addColorStop(1, '#78909c');
  ctx.fillStyle = g;
  ctx.strokeStyle = '#37474f';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(L - 30, deck + 20);
  ctx.lineTo(R, deck);
  ctx.quadraticCurveTo(R + 170, deck + 40, R + 190, deck + 75);
  ctx.quadraticCurveTo(R + 150, deck + 130, R - 20, deck + 150);
  ctx.lineTo(L, deck + 150);
  ctx.lineTo(L - 30, deck + 130);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Wings and tail fin
  ctx.fillStyle = '#e53935';
  for (const [x0, dir] of [
    [L + 40, 1],
    [R - 160, 1],
  ] as [number, number][]) {
    ctx.beginPath();
    ctx.moveTo(x0, deck + 150);
    ctx.lineTo(x0 + 120 * dir, deck + 150);
    ctx.lineTo(x0 - 40 * dir, deck + 220);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(L - 20, deck + 20);
  ctx.lineTo(L + 60, deck + 10);
  ctx.lineTo(L - 10, deck - 80);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Windows and a stripe
  ctx.fillStyle = '#1565c0';
  ctx.fillRect(L, deck + 108, R - L + 120, 10);
  for (let x = L + 60; x < R + 60; x += 90) {
    ctx.fillStyle = '#263238';
    ctx.beginPath();
    ctx.arc(x, deck + 70, 17, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(129,212,250,${0.6 + 0.3 * Math.sin(time * 2 + x)})`;
    ctx.beginPath();
    ctx.arc(x, deck + 70, 12, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawPlatforms(ctx: Ctx, map: MapDef, time = 0, glassT?: number[], behindHull?: () => void) {
  const th = THEMES[map.theme];
  if (map.deco === 'spaceship') drawSpaceship(ctx, map.w / 2, 640, time);
  if (map.deco === 'ship' && map.platforms[0]) drawPirateShip(ctx, map.platforms[0], map.w, map.h, time, behindHull);
  if (map.theme === 'beach') {
    // The sea under the map
    const g = ctx.createLinearGradient(0, map.h + 60, 0, map.h + 500);
    g.addColorStop(0, '#29b6f6');
    g.addColorStop(1, '#01579b');
    ctx.fillStyle = g;
    ctx.fillRect(-3000, map.h + 80, map.w + 6000, 3000);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    for (let x = -3000; x < map.w + 3000; x += 40) ctx.lineTo(x, map.h + 80 + Math.sin(x * 0.05 + time * 2) * 8);
    ctx.stroke();
  }
  if (map.deco === 'palms') {
    const sand = map.platforms[0];
    if (sand) for (const [px, lean] of [[sand.x + 70, -1], [sand.x + sand.w - 90, 1]] as [number, number][]) drawPalm(ctx, px, sand.y, lean, time);
  }
  if (map.theme === 'lava') {
    const g = ctx.createLinearGradient(0, map.h + 120, 0, map.h + 400);
    g.addColorStop(0, '#ff6d00');
    g.addColorStop(1, '#b71c1c');
    ctx.fillStyle = g;
    ctx.fillRect(-3000, map.h + 160, map.w + 6000, 3000);
  }
  // Tower of Doom's wall and the Plane's body.
  drawNov05MapBack(ctx, map, time);
  // The Sky Fortress's keep, towers and floating hull.
  drawSkyFortBack(ctx, map, time);
  // The Portal map's portal, behind everyone.
  for (const p of purplePortals(map)) drawPortal(ctx, p, time);
  for (const [i, p] of map.platforms.entries()) {
    // Ice Cream's ice spikes are drawn on their own (see renderGame).
    if (p.temp || p.hidden) continue;
    if (p.kind) {
      drawBlock(ctx, p, time, glassT?.[i] ?? 0);
      continue;
    }
    // Tower of Doom: a crumbled floor is gone for a while.
    if (p.crumble && (glassT?.[i] ?? 0) > 0) continue;
    ctx.fillStyle = th.plat;
    roundRect(ctx, p.x, p.y, p.w, p.h, Math.min(10, p.h / 2));
    ctx.fill();
    ctx.fillStyle = th.top;
    roundRect(ctx, p.x, p.y, p.w, Math.min(10, p.h * 0.45), Math.min(6, p.h / 3));
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 2;
    roundRect(ctx, p.x, p.y, p.w, p.h, Math.min(10, p.h / 2));
    ctx.stroke();
    if (p.move) drawMover(ctx, p, time);
    if (p.crumble) {
      ctx.strokeStyle = 'rgba(0,0,0,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let x = p.x + 30; x < p.x + p.w - 20; x += 60) {
        ctx.moveTo(x, p.y + 2);
        ctx.lineTo(x + 10, p.y + p.h * 0.5);
        ctx.lineTo(x + 2, p.y + p.h - 2);
      }
      ctx.stroke();
    }
  }
  drawSkyFortFront(ctx, map, time);
  // The Castle Gate: the players' castle on top of its big wall.
  if (map.deco === 'castle') {
    const keep = map.platforms.find((p) => p.kind === 'wall' && p.w > 200);
    if (keep) drawCastle(ctx, keep, time);
  }
}

/** Moving platforms: hazard stripes underneath and blinking arrows showing which way they go. */
function drawMover(ctx: Ctx, p: Platform, time: number) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(p.x + 4, p.y + p.h * 0.5, p.w - 8, p.h * 0.5 - 2);
  ctx.clip();
  for (let x = p.x - 20; x < p.x + p.w + 20; x += 20) {
    ctx.fillStyle = Math.round((x - p.x) / 20) % 2 ? '#212121' : '#fdd835';
    ctx.beginPath();
    ctx.moveTo(x, p.y + p.h);
    ctx.lineTo(x + 10, p.y + p.h * 0.5);
    ctx.lineTo(x + 20, p.y + p.h * 0.5);
    ctx.lineTo(x + 10, p.y + p.h);
    ctx.fill();
  }
  ctx.restore();
  const m = p.move!;
  const blink = 0.45 + 0.45 * Math.sin(time * 6);
  ctx.fillStyle = `rgba(255,235,59,${blink})`;
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const arrow = m.dy ? '⇕' : '⇔';
  ctx.fillText(arrow, p.x + 14, p.y + p.h - 4);
  ctx.fillText(arrow, p.x + p.w - 14, p.y + p.h - 4);
}

/** A palm tree on the Beach. */
function drawPalm(ctx: Ctx, x: number, y: number, lean: number, time: number) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#8d6e63';
  ctx.lineWidth = 16;
  const tx = x + lean * 50;
  const ty = y - 240;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + lean * 6, y - 140, tx, ty);
  ctx.stroke();
  ctx.strokeStyle = '#6d4c41';
  ctx.lineWidth = 3;
  for (let k = 1; k < 8; k++) {
    const q = k / 8;
    const bx = x + (tx - x) * q * q;
    const by = y + (ty - y) * q;
    line(ctx, bx - 8, by, bx + 8, by - 3);
  }
  ctx.fillStyle = '#43a047';
  ctx.strokeStyle = '#1b5e20';
  ctx.lineWidth = 2;
  for (let k = 0; k < 6; k++) {
    const a = -Math.PI / 2 + (k - 2.5) * 0.55 + Math.sin(time * 1.5 + k) * 0.05;
    const ex = tx + Math.cos(a) * 110;
    const ey = ty + Math.sin(a) * 60 + 40;
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.quadraticCurveTo((tx + ex) / 2 + Math.cos(a - 1) * 30, (ty + ey) / 2 - 40, ex, ey);
    ctx.quadraticCurveTo((tx + ex) / 2, (ty + ey) / 2 - 5, tx, ty);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#795548';
  for (const d of [-10, 8, -2]) {
    ctx.beginPath();
    ctx.arc(tx + d, ty + 12 + Math.abs(d) * 0.4, 9, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.max(0, r));
}

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number) {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

/** Draw a weapon in local space: hand at (0,0), pointing along +x. */
export function drawWeaponShape(ctx: Ctx, id: WeaponId, len: number, s: number, ready: boolean, out = false) {
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (id) {
    case 'sword':
      ctx.fillStyle = '#6d4c41';
      ctx.fillRect(-2 * s, -3 * s, 12 * s, 6 * s);
      ctx.strokeStyle = '#fbc02d';
      ctx.lineWidth = 4 * s;
      line(ctx, 10 * s, -9 * s, 10 * s, 9 * s);
      ctx.fillStyle = '#e0e6ea';
      ctx.strokeStyle = '#455a64';
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.moveTo(12 * s, -4 * s);
      ctx.lineTo(len - 10 * s, -4 * s);
      ctx.lineTo(len, 0);
      ctx.lineTo(len - 10 * s, 4 * s);
      ctx.lineTo(12 * s, 4 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'spear':
      ctx.strokeStyle = '#8d6e63';
      ctx.lineWidth = 4 * s;
      line(ctx, -8 * s, 0, len - 14 * s, 0);
      ctx.fillStyle = '#cfd8dc';
      ctx.strokeStyle = '#455a64';
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.moveTo(len - 18 * s, -6 * s);
      ctx.lineTo(len, 0);
      ctx.lineTo(len - 18 * s, 6 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'hammer':
      ctx.strokeStyle = '#8d6e63';
      ctx.lineWidth = 5 * s;
      line(ctx, -4 * s, 0, len - 10 * s, 0);
      ctx.fillStyle = '#616161';
      ctx.strokeStyle = '#212121';
      ctx.lineWidth = 2 * s;
      roundRect(ctx, len - 16 * s, -16 * s, 22 * s, 32 * s, 4 * s);
      ctx.fill();
      ctx.stroke();
      break;
    case 'bow':
      ctx.strokeStyle = '#6d4c41';
      ctx.lineWidth = 4 * s;
      ctx.beginPath();
      ctx.arc(-6 * s, 0, 24 * s, -1.15, 1.15);
      ctx.stroke();
      ctx.strokeStyle = '#eeeeee';
      ctx.lineWidth = 1.2 * s;
      line(ctx, -6 * s + Math.cos(-1.15) * 24 * s, Math.sin(-1.15) * 24 * s, -6 * s + Math.cos(1.15) * 24 * s, Math.sin(1.15) * 24 * s);
      if (ready) {
        ctx.strokeStyle = '#5d4037';
        ctx.lineWidth = 2.5 * s;
        line(ctx, 4 * s, 0, len, 0);
        ctx.fillStyle = '#90a4ae';
        ctx.beginPath();
        ctx.moveTo(len + 6 * s, 0);
        ctx.lineTo(len - 2 * s, -4 * s);
        ctx.lineTo(len - 2 * s, 4 * s);
        ctx.fill();
      }
      break;
    case 'boomerang':
      if (ready) drawBoomerang(ctx, 14 * s, 0, s, 0);
      break;
    case 'bomb':
      if (ready) drawBomb(ctx, 12 * s, 0, 10 * s, 0);
      break;
    case 'katana':
      ctx.strokeStyle = '#212121';
      ctx.lineWidth = 5 * s;
      line(ctx, -4 * s, 0, 14 * s, 0);
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 3 * s;
      line(ctx, 14 * s, -7 * s, 14 * s, 7 * s);
      ctx.strokeStyle = '#eceff1';
      ctx.lineWidth = 4 * s;
      ctx.beginPath();
      ctx.moveTo(16 * s, 0);
      ctx.quadraticCurveTo(len * 0.6, -4 * s, len, -9 * s);
      ctx.stroke();
      ctx.strokeStyle = '#78909c';
      ctx.lineWidth = 1 * s;
      ctx.beginPath();
      ctx.moveTo(16 * s, 2 * s);
      ctx.quadraticCurveTo(len * 0.6, -2 * s, len, -9 * s);
      ctx.stroke();
      break;
    case 'snowball':
      if (ready) drawSnowball(ctx, 10 * s, 0, 9 * s);
      break;
    case 'axe':
      if (!out) drawAxe(ctx, len, s);
      break;
    case 'shuriken':
      if (ready) drawShuriken(ctx, 12 * s, 0, 10 * s, 0);
      break;
    case 'laser':
      ctx.fillStyle = '#37474f';
      ctx.strokeStyle = '#102027';
      ctx.lineWidth = 1.5 * s;
      roundRect(ctx, -4 * s, -5 * s, len * 0.75, 10 * s, 3 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#263238';
      ctx.fillRect(-2 * s, 3 * s, 7 * s, 10 * s);
      ctx.fillStyle = '#90a4ae';
      ctx.fillRect(len * 0.75 - 4 * s, -3 * s, len * 0.25, 6 * s);
      ctx.fillStyle = ready ? '#ff1744' : '#5d4037';
      ctx.beginPath();
      ctx.arc(len, 0, 3.5 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'staff':
      ctx.strokeStyle = '#6d4c41';
      ctx.lineWidth = 4.5 * s;
      line(ctx, -10 * s, 0, len - 10 * s, 0);
      ctx.strokeStyle = '#ffca28';
      ctx.lineWidth = 2 * s;
      line(ctx, len - 18 * s, -6 * s, len - 12 * s, 0);
      line(ctx, len - 18 * s, 6 * s, len - 12 * s, 0);
      ctx.fillStyle = ready ? '#ff6d00' : '#8d6e63';
      ctx.strokeStyle = ready ? '#ffd54f' : '#5d4037';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      ctx.arc(len - 4 * s, 0, 7 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'six7':
      if (!out) draw67(ctx, len, s);
      break;
    case 'poop':
      if (ready) drawPoop(ctx, 12 * s, 0, 10 * s);
      break;
    case 'treasure':
    case 'soup':
      drawSoupPot(ctx, 14 * s, 0, s, id === 'treasure', ready);
      break;
    case 'stick':
    case 'mascotstick':
      // The Mascot's plain yellow stick (no outline, like the game icon)
      ctx.strokeStyle = '#fdd835';
      ctx.lineWidth = 5 * s;
      line(ctx, -6 * s, 0, len, 0);
      break;
    case 'ice':
      ctx.strokeStyle = '#90caf9';
      ctx.lineWidth = 4 * s;
      line(ctx, -8 * s, 0, len - 12 * s, 0);
      ctx.fillStyle = ready ? '#e1f5fe' : '#90a4ae';
      ctx.strokeStyle = '#0277bd';
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.moveTo(len - 16 * s, 0);
      ctx.lineTo(len - 8 * s, -8 * s);
      ctx.lineTo(len + 4 * s, 0);
      ctx.lineTo(len - 8 * s, 8 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      break;
    case 'thunder':
      ctx.strokeStyle = '#5d4037';
      ctx.lineWidth = 5 * s;
      line(ctx, -4 * s, 0, len - 10 * s, 0);
      ctx.fillStyle = '#3949ab';
      ctx.strokeStyle = '#1a237e';
      ctx.lineWidth = 2 * s;
      roundRect(ctx, len - 16 * s, -17 * s, 24 * s, 34 * s, 4 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = ready ? '#ffeb3b' : '#9fa8da';
      ctx.beginPath();
      ctx.moveTo(len - 2 * s, -12 * s);
      ctx.lineTo(len - 9 * s, 1 * s);
      ctx.lineTo(len - 3 * s, 1 * s);
      ctx.lineTo(len - 7 * s, 12 * s);
      ctx.lineTo(len + 2 * s, -2 * s);
      ctx.lineTo(len - 4 * s, -2 * s);
      ctx.closePath();
      ctx.fill();
      break;
    case 'banana':
      if (ready) drawBanana(ctx, 12 * s, 0, 11 * s, 0);
      break;
    case 'firesword':
      ctx.fillStyle = '#4e342e';
      ctx.fillRect(-2 * s, -3 * s, 12 * s, 6 * s);
      ctx.strokeStyle = '#ff6d00';
      ctx.lineWidth = 4 * s;
      line(ctx, 10 * s, -9 * s, 10 * s, 9 * s);
      ctx.fillStyle = ready ? '#ff7043' : '#a1887f';
      ctx.strokeStyle = '#bf360c';
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.moveTo(12 * s, -5 * s);
      ctx.lineTo(len - 12 * s, -5 * s);
      ctx.lineTo(len, 0);
      ctx.lineTo(len - 12 * s, 5 * s);
      ctx.lineTo(12 * s, 5 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Flames along the blade
      ctx.fillStyle = ready ? '#ffeb3b' : '#ffcc80';
      for (let k = 0; k < 4; k++) {
        const fx = 18 * s + ((len - 30 * s) * k) / 3;
        ctx.beginPath();
        ctx.moveTo(fx - 4 * s, -5 * s);
        ctx.quadraticCurveTo(fx, -14 * s, fx + 3 * s, -5 * s);
        ctx.fill();
      }
      break;
    case 'recall':
      // Just a tiny box
      ctx.fillStyle = ready ? '#9575cd' : '#7e57c2';
      ctx.strokeStyle = '#311b92';
      ctx.lineWidth = 1.5 * s;
      roundRect(ctx, 4 * s, -7 * s, 14 * s, 14 * s, 2 * s);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.6)';
      line(ctx, 4 * s, -2 * s, 18 * s, -2 * s);
      if (ready) {
        ctx.fillStyle = 'rgba(179,136,255,0.35)';
        ctx.beginPath();
        ctx.arc(11 * s, 0, 12 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    case 'dart':
      ctx.strokeStyle = '#6d4c41';
      ctx.lineWidth = 2.5 * s;
      line(ctx, 0, 0, len - 6 * s, 0);
      ctx.fillStyle = '#e53935';
      ctx.beginPath();
      ctx.moveTo(-2 * s, 0);
      ctx.lineTo(6 * s, -6 * s);
      ctx.lineTo(8 * s, 0);
      ctx.lineTo(6 * s, 6 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = ready ? '#76ff03' : '#9e9e9e';
      ctx.beginPath();
      ctx.moveTo(len - 8 * s, -3 * s);
      ctx.lineTo(len + 2 * s, 0);
      ctx.lineTo(len - 8 * s, 3 * s);
      ctx.closePath();
      ctx.fill();
      break;
    case 'glove': {
      // A spring arm with a big red glove on the end
      ctx.strokeStyle = '#9e9e9e';
      ctx.lineWidth = 2 * s;
      ctx.beginPath();
      const n = 8;
      for (let k = 0; k <= n; k++) ctx.lineTo(((len - 14 * s) * k) / n, k % 2 ? -4 * s : 4 * s);
      ctx.stroke();
      ctx.fillStyle = '#e53935';
      ctx.strokeStyle = '#7f0000';
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.ellipse(len - 4 * s, 0, 12 * s, 10 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(len - 8 * s, -9 * s, 5 * s, 4 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fafafa';
      ctx.fillRect(len - 18 * s, -6 * s, 4 * s, 12 * s);
      break;
    }
    case 'magnet':
      ctx.strokeStyle = '#5d4037';
      ctx.lineWidth = 4 * s;
      line(ctx, -4 * s, 0, len - 22 * s, 0);
      ctx.strokeStyle = '#e53935';
      ctx.lineWidth = 8 * s;
      ctx.beginPath();
      ctx.arc(len - 14 * s, 0, 11 * s, Math.PI / 2, Math.PI * 1.5);
      ctx.moveTo(len - 14 * s, -11 * s);
      ctx.lineTo(len - 2 * s, -11 * s);
      ctx.moveTo(len - 14 * s, 11 * s);
      ctx.lineTo(len - 2 * s, 11 * s);
      ctx.stroke();
      ctx.strokeStyle = ready ? '#eceff1' : '#9e9e9e';
      line(ctx, len - 4 * s, -11 * s, len + 3 * s, -11 * s);
      line(ctx, len - 4 * s, 11 * s, len + 3 * s, 11 * s);
      break;
    case 'rocket':
      ctx.fillStyle = '#558b2f';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = 1.5 * s;
      roundRect(ctx, -10 * s, -7 * s, len, 14 * s, 4 * s);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#33691e';
      ctx.fillRect(2 * s, 6 * s, 6 * s, 10 * s);
      if (ready) {
        ctx.fillStyle = '#e53935';
        ctx.beginPath();
        ctx.moveTo(len - 10 * s, -6 * s);
        ctx.lineTo(len + 6 * s, 0);
        ctx.lineTo(len - 10 * s, 6 * s);
        ctx.closePath();
        ctx.fill();
      }
      break;
    case 'trident':
      ctx.strokeStyle = '#ffb300';
      ctx.lineWidth = 4 * s;
      line(ctx, -14 * s, 0, len - 14 * s, 0);
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.moveTo(len - 4 * s, -10 * s);
      ctx.lineTo(len - 16 * s, -10 * s);
      ctx.lineTo(len - 16 * s, 10 * s);
      ctx.lineTo(len - 4 * s, 10 * s);
      ctx.moveTo(len - 16 * s, 0);
      ctx.lineTo(len + 2 * s, 0);
      ctx.stroke();
      ctx.fillStyle = ready ? '#fff176' : '#ffca28';
      for (const py of [-10, 0, 10]) {
        const tipx = py === 0 ? len + 2 * s : len - 4 * s;
        ctx.beginPath();
        ctx.moveTo(tipx, (py - 3) * s);
        ctx.lineTo(tipx + 7 * s, py * s);
        ctx.lineTo(tipx, (py + 3) * s);
        ctx.fill();
      }
      break;
    case 'scepter': {
      // The Snow Queen's ice scepter: a silver rod with a glowing crystal
      ctx.strokeStyle = '#cfd8dc';
      ctx.lineWidth = 4 * s;
      line(ctx, -10 * s, 0, len - 16 * s, 0);
      ctx.fillStyle = ready ? '#e1f5fe' : '#90caf9';
      ctx.strokeStyle = '#4fc3f7';
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.moveTo(len - 18 * s, 0);
      ctx.lineTo(len - 8 * s, -9 * s);
      ctx.lineTo(len + 6 * s, 0);
      ctx.lineTo(len - 8 * s, 9 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (ready) {
        ctx.fillStyle = 'rgba(179,229,252,0.35)';
        ctx.beginPath();
        ctx.arc(len - 6 * s, 0, 14 * s, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'kingtrident':
      // The Tide King's big golden trident with a pearl
      ctx.strokeStyle = '#ffd54f';
      ctx.lineWidth = 5 * s;
      line(ctx, -16 * s, 0, len - 16 * s, 0);
      ctx.lineWidth = 3.5 * s;
      ctx.beginPath();
      ctx.moveTo(len - 2 * s, -13 * s);
      ctx.quadraticCurveTo(len - 18 * s, -13 * s, len - 18 * s, 0);
      ctx.quadraticCurveTo(len - 18 * s, 13 * s, len - 2 * s, 13 * s);
      ctx.moveTo(len - 18 * s, 0);
      ctx.lineTo(len + 6 * s, 0);
      ctx.stroke();
      ctx.fillStyle = ready ? '#ffffff' : '#b0bec5';
      ctx.beginPath();
      ctx.arc(len - 20 * s, 0, 4 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'vinestaff':
      // The Ancient Guardian's gnarled staff with leaves
      ctx.strokeStyle = '#5d4037';
      ctx.lineWidth = 5 * s;
      ctx.beginPath();
      ctx.moveTo(-10 * s, 0);
      ctx.quadraticCurveTo(len * 0.4, -5 * s, len * 0.7, 3 * s);
      ctx.quadraticCurveTo(len * 0.85, 6 * s, len, -2 * s);
      ctx.stroke();
      ctx.fillStyle = ready ? '#9ccc65' : '#689f38';
      for (const [lx, ly, rot] of [[len * 0.5, -6, -0.6], [len * 0.75, 7, 0.7], [len, -6, -0.3], [len + 4, 4, 0.5]] as [number, number, number][]) {
        ctx.save();
        ctx.translate(lx, ly * s);
        ctx.rotate(rot);
        ctx.beginPath();
        ctx.ellipse(0, 0, 7 * s, 3.2 * s, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    case 'sniper':
      drawSniper(ctx, len, s, ready);
      break;
    case 'shotgun':
      drawShotgun(ctx, len, s);
      break;
    case 'pistol':
      drawPistol(ctx, len, s);
      break;
    case 'bricksword':
      drawBrickSword(ctx, len, s, ready);
      break;
    case 'prosword':
      drawProSword(ctx, len, s, ready, performance.now() / 1000);
      break;
    case 'amidst':
      drawAmidst(ctx, len, s, ready, performance.now() / 1000);
      break;
    case 'dotcore':
      drawDotCore(ctx, len, s);
      break;
    case 'goldpistol':
      drawGoldPistol(ctx, len, s, ready, performance.now() / 1000);
      break;
    case 'gun67':
      drawGun67(ctx, len, s, ready);
      break;
    case 'watergun':
      drawWaterGun(ctx, len, s);
      break;
    case 'summoner':
      drawSummoner(ctx, len, s, ready, performance.now() / 1000);
      break;
    case 'bravery':
      drawBravery(ctx, len, s, performance.now() / 1000);
      break;
    case 'pan':
      drawPan(ctx, len, s);
      break;
    case 'bubble':
      drawBubbleWand(ctx, len, s, ready);
      break;
    case 'catcall':
      // A golden bell to call the cats
      ctx.strokeStyle = '#8d6e63';
      ctx.lineWidth = 2 * s;
      line(ctx, 0, 0, 10 * s, 0);
      ctx.fillStyle = ready ? '#ffca28' : '#a1887f';
      ctx.strokeStyle = '#6d4c00';
      ctx.lineWidth = 1.5 * s;
      ctx.beginPath();
      ctx.moveTo(10 * s, -8 * s);
      ctx.quadraticCurveTo(24 * s, -8 * s, 26 * s, 0);
      ctx.quadraticCurveTo(24 * s, 8 * s, 10 * s, 8 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#6d4c00';
      ctx.beginPath();
      ctx.arc(27 * s, 0, 2.5 * s, 0, Math.PI * 2);
      ctx.fill();
      break;
    default:
      if (!drawNov12Weapon(ctx, id, len, s, ready, performance.now() / 1000) && !drawExtraWeapon(ctx, id, len, s, ready, performance.now() / 1000) && !drawCritterWeapon(ctx, id, len, s, ready, performance.now() / 1000) && !drawMonsterWeapon(ctx, id, len, s, ready, performance.now() / 1000) && !drawGadgetWeapon(ctx, id, len, s, ready, performance.now() / 1000) && !drawToyWeapon(ctx, id, len, s, ready, performance.now() / 1000) && !drawTreatWeapon(ctx, id, len, s, ready, performance.now() / 1000) && !drawNov05Weapon(ctx, id, len, s, ready) && !drawJayWeapon(ctx, id, len, s, ready)) drawOct30Weapon(ctx, id, len, s, ready, performance.now() / 1000);
  }
}

function drawBanana(ctx: Ctx, x: number, y: number, r: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = '#fdd835';
  ctx.strokeStyle = '#8d6e00';
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.beginPath();
  ctx.arc(0, -r * 0.4, r, 0.25 * Math.PI, 0.85 * Math.PI);
  ctx.arc(0, -r * 1.1, r * 1.35, 0.78 * Math.PI, 0.3 * Math.PI, true);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#5d4037';
  ctx.fillRect(r * 0.55, -r * 0.05, r * 0.25, r * 0.25);
  ctx.restore();
}

function drawPotion(ctx: Ctx, x: number, y: number, time: number) {
  const bob = Math.sin(time * 4 + x) * 3;
  const by = y - 14 + bob;
  ctx.fillStyle = 'rgba(105,240,174,0.35)';
  ctx.beginPath();
  ctx.arc(x, by, 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e53935';
  ctx.strokeStyle = '#4e0d0d';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, by + 2, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#eceff1';
  ctx.fillRect(x - 3.5, by - 13, 7, 7);
  ctx.strokeRect(x - 3.5, by - 13, 7, 7);
  ctx.fillStyle = '#8d6e63';
  ctx.fillRect(x - 4.5, by - 16, 9, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.beginPath();
  ctx.arc(x - 3, by - 1, 2.5, 0, Math.PI * 2);
  ctx.fill();
}

/** A jagged lightning bolt (same shape on every device). */
export function drawBolt(ctx: Ctx, b: { x1: number; y1: number; x2: number; y2: number; life: number }) {
  const n = 9;
  ctx.globalAlpha = Math.min(1, b.life / 0.15);
  for (const [w, c] of [
    [10, 'rgba(255,241,118,0.5)'],
    [4, '#ffffff'],
  ] as [number, string][]) {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      const off = i === 0 || i === n ? 0 : (hash(i + b.x2) - 0.5) * 50;
      ctx.lineTo(b.x1 + (b.x2 - b.x1) * k + off, b.y1 + (b.y2 - b.y1) * k);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** The 67 weapon: a stick with a big "67" sign. */
function draw67(ctx: Ctx, len: number, s: number) {
  ctx.strokeStyle = '#5d4037';
  ctx.lineWidth = 5 * s;
  line(ctx, -6 * s, 0, len - 22 * s, 0);
  ctx.fillStyle = '#ffeb3b';
  ctx.strokeStyle = '#212121';
  ctx.lineWidth = 2 * s;
  roundRect(ctx, len - 26 * s, -14 * s, 30 * s, 28 * s, 5 * s);
  ctx.fill();
  ctx.stroke();
  ctx.save();
  ctx.translate(len - 11 * s, 0);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#d50000';
  ctx.font = `900 ${Math.round(17 * s)}px "Baloo 2", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('67', 0, 1 * s);
  ctx.textBaseline = 'alphabetic';
  ctx.restore();
}

function drawPoop(ctx: Ctx, x: number, y: number, r: number) {
  ctx.fillStyle = '#6d4c41';
  ctx.strokeStyle = '#3e2723';
  ctx.lineWidth = Math.max(1, r * 0.12);
  for (const [dy, k] of [
    [0.35, 1],
    [-0.15, 0.75],
    [-0.6, 0.5],
  ]) {
    ctx.beginPath();
    ctx.ellipse(x, y + dy * r, r * k, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x - r * 0.3, y, r * 0.15, 0, Math.PI * 2);
  ctx.arc(x + r * 0.3, y, r * 0.15, 0, Math.PI * 2);
  ctx.fill();
}

/** A bowl of yellow gang som soup (gold rim for the Treasure). */
function drawSoupPot(ctx: Ctx, x: number, y: number, s: number, gold: boolean, ready: boolean) {
  ctx.fillStyle = gold ? '#ffd54f' : '#90a4ae';
  ctx.strokeStyle = gold ? '#8d6e00' : '#37474f';
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.moveTo(x - 13 * s, y - 4 * s);
  ctx.lineTo(x + 13 * s, y - 4 * s);
  ctx.quadraticCurveTo(x + 12 * s, y + 12 * s, x, y + 12 * s);
  ctx.quadraticCurveTo(x - 12 * s, y + 12 * s, x - 13 * s, y - 4 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ready ? '#fbc02d' : '#c8a415';
  ctx.beginPath();
  ctx.ellipse(x, y - 4 * s, 12 * s, 3.5 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  if (ready) {
    ctx.fillStyle = '#e65100';
    ctx.beginPath();
    ctx.arc(x - 4 * s, y - 5 * s, 1.6 * s, 0, Math.PI * 2);
    ctx.arc(x + 5 * s, y - 4 * s, 1.3 * s, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A fish called by the Fishy boss: it flops about and bites. */
function drawFishMinion(ctx: Ctx, c: Cat, time: number) {
  if (c.variant === 'betta') return drawBetta(ctx, c, time);
  const { x, y } = c;
  const f = c.facing;
  const flop = Math.sin(time * 14 + c.id) * 0.15;
  ctx.save();
  ctx.translate(x, y - 14);
  ctx.rotate(flop);
  ctx.fillStyle = c.hurtFlash > 0 ? '#ffffff' : '#29b6f6';
  ctx.strokeStyle = '#01579b';
  ctx.lineWidth = 2;
  // Tail
  ctx.beginPath();
  ctx.moveTo(-f * 12, 0);
  ctx.lineTo(-f * 24, -9);
  ctx.lineTo(-f * 24, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Body
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Fin, eye and a biting mouth
  ctx.fillStyle = '#0288d1';
  ctx.beginPath();
  ctx.moveTo(-f * 4, -9);
  ctx.lineTo(f * 2, -16);
  ctx.lineTo(f * 6, -8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(f * 8, -3, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(f * 9, -3, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#01579b';
  ctx.beginPath();
  const open = c.attackT > 0.5 ? 5 : 1.5;
  ctx.moveTo(f * 16, 2 - open);
  ctx.lineTo(f * 10, 3);
  ctx.lineTo(f * 16, 3 + open);
  ctx.stroke();
  ctx.restore();
  hpBar(ctx, x, y - 44, 26, c.hp / c.maxHp, c.color);
}

/** The Summoner's betta fish: a bright red-violet fish with long flowing fins. */
const BETTA_COLORS = ['#e53935', '#8e24aa', '#1e88e5', '#d81b60', '#00acc1'];
function drawBetta(ctx: Ctx, c: Cat, time: number) {
  const { x, y } = c;
  const f = c.facing;
  const col = BETTA_COLORS[c.id % BETTA_COLORS.length];
  const wave = Math.sin(time * 9 + c.id);
  ctx.save();
  ctx.translate(x, y - 14);
  ctx.rotate(Math.sin(time * 14 + c.id) * 0.12);
  ctx.globalAlpha = 0.85;
  ctx.fillStyle = c.hurtFlash > 0 ? '#ffffff' : col;
  // Long flowing tail and fins (they wave).
  ctx.beginPath();
  ctx.moveTo(-f * 8, -2);
  ctx.quadraticCurveTo(-f * 26, -22 + wave * 5, -f * 34, -6 + wave * 4);
  ctx.quadraticCurveTo(-f * 30, 4, -f * 34, 14 - wave * 4);
  ctx.quadraticCurveTo(-f * 24, 20 - wave * 5, -f * 8, 4);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-f * 6, -7);
  ctx.quadraticCurveTo(f * 0, -24 + wave * 3, f * 8, -8);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-f * 4, 7);
  ctx.quadraticCurveTo(f * 2, 22 - wave * 3, f * 8, 7);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  // Body
  ctx.fillStyle = c.hurtFlash > 0 ? '#ffffff' : col;
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Shiny scales
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.ellipse(f * 2, -3, 7, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(f * 8, -2, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(f * 9, -2, 1.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.beginPath();
  const open = c.attackT > 0.5 ? 4 : 1.2;
  ctx.moveTo(f * 15, 2 - open);
  ctx.lineTo(f * 10, 3);
  ctx.lineTo(f * 15, 3 + open);
  ctx.stroke();
  ctx.restore();
  hpBar(ctx, x, y - 44, 26, c.hp / c.maxHp, c.color);
}

/** The purple boss ally from Recall Memory: purple lines, a black head, no weapon. */
function drawMemoryAlly(ctx: Ctx, c: Cat, bar = true) {
  const { x, y } = c;
  const f = c.facing;
  const k = c.h / 128;
  const P = (dx: number, dy: number): [number, number] => [x + f * dx * k, y - dy * k];
  ctx.globalAlpha = c.life < 1.5 ? Math.max(0, c.life / 1.5) : 1;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const purple = c.hurtFlash > 0 ? '#e1bee7' : '#a64dff';
  ctx.strokeStyle = purple;
  ctx.lineWidth = 6 * k;
  const sw = c.onGround && Math.abs(c.vx) > 20 ? Math.sin(c.walkPhase) * 10 : 0;
  const hip = P(0, 52);
  const neck = P(0, 96);
  const sh = P(0, 88);
  ctx.beginPath();
  // Legs with little feet turned out
  ctx.moveTo(...P(-14 - sw, 0));
  ctx.lineTo(...P(-7 - sw, 3));
  ctx.lineTo(...hip);
  ctx.lineTo(...P(7 + sw, 3));
  ctx.lineTo(...P(15 + sw, 0));
  // Body
  ctx.moveTo(...hip);
  ctx.lineTo(...neck);
  // Short arm down to one side, and a bent arm on the other (it punches when it hits)
  ctx.moveTo(...sh);
  ctx.lineTo(...P(-22, 74));
  ctx.moveTo(...sh);
  if (c.attackT > 0.5) ctx.lineTo(...P(34, 84));
  else {
    ctx.lineTo(...P(12, 76));
    ctx.lineTo(...P(18, 64));
  }
  ctx.stroke();
  // Head: black inside, thick purple ring
  const [hx, hy] = P(0, 112);
  ctx.fillStyle = '#0b0b14';
  ctx.lineWidth = 5 * k;
  ctx.beginPath();
  ctx.arc(hx, hy, 15 * k, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (bar) hpBar(ctx, x, y - c.h - 18, 44, c.hp / c.maxHp, c.owner.color);
}

/** What a helper (or the Pigeon) leaves behind: a cat's grave, a cooked fish, the fried Pigeon, or the Recall Memory boss fading away. */
export function drawProp(ctx: Ctx, c: Corpse, time: number) {
  const d = c.facing ?? 1;
  const { x, y } = c;
  if (c.prop === 'fade') {
    // The same pose, fading out while it floats up.
    const ghost = { x, y, facing: d, h: 128, hurtFlash: 0, onGround: true, vx: 0, walkPhase: 0, attackT: 0, life: Math.max(0, 1 - c.t / c.life) * 1.5 } as Cat;
    drawMemoryAlly(ctx, ghost, false);
    return;
  }
  ctx.globalAlpha = Math.max(0, Math.min(1, (c.life - c.t) / 0.8));
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // A little steam over the cooked ones.
  const steam = (sx: number, sy: number, n: number, h: number) => {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 2.5;
    for (let k = 0; k < n; k++) {
      const bx = sx + (k - (n - 1) / 2) * 14;
      const up = ((time * 30 + k * 11) % h) * 0.6;
      ctx.beginPath();
      ctx.moveTo(bx, sy - up);
      ctx.quadraticCurveTo(bx + 6, sy - up - 8, bx, sy - up - 16);
      ctx.quadraticCurveTo(bx - 6, sy - up - 24, bx, sy - up - 32);
      ctx.stroke();
    }
  };
  if (c.prop === 'grave') {
    // A small gravestone with cat ears, RIP on it, and a paw print.
    ctx.fillStyle = '#9e9e9e';
    ctx.strokeStyle = '#424242';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x - 14, y - 34);
    ctx.lineTo(x - 18, y - 46);
    ctx.lineTo(x - 7, y - 40);
    ctx.lineTo(x + 7, y - 40);
    ctx.lineTo(x + 18, y - 46);
    ctx.lineTo(x + 14, y - 34);
    ctx.lineTo(x + 15, y);
    ctx.lineTo(x - 15, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#424242';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('RIP', x, y - 22);
    for (const [px, py, r] of [[0, -9, 3.2], [-4, -14, 1.6], [0, -15.5, 1.6], [4, -14, 1.6]] as const) {
      ctx.beginPath();
      ctx.arc(x + px, y + py, r, 0, Math.PI * 2);
      ctx.fill();
    }
    // A bit of dirt in front.
    ctx.fillStyle = '#6d4c41';
    ctx.beginPath();
    ctx.ellipse(x, y, 22, 4, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (c.prop === 'cooked') {
    // A cooked fish on a plate, with grill marks.
    ctx.fillStyle = '#fafafa';
    ctx.strokeStyle = '#bdbdbd';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y - 3, 30, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.translate(x, y - 12);
    ctx.fillStyle = '#d68a3c';
    ctx.strokeStyle = '#6d3b12';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-d * 12, 0);
    ctx.lineTo(-d * 24, -8);
    ctx.lineTo(-d * 24, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 9, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#4e2a0c';
    ctx.lineWidth = 2.2;
    for (const gx of [-8, -1, 6]) {
      ctx.beginPath();
      ctx.moveTo(gx - 3, -7);
      ctx.lineTo(gx + 3, 7);
      ctx.stroke();
    }
    // A cooked eye: an X.
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(d * 8 - 2.5, -5.5);
    ctx.lineTo(d * 8 + 2.5, -0.5);
    ctx.moveTo(d * 8 + 2.5, -5.5);
    ctx.lineTo(d * 8 - 2.5, -0.5);
    ctx.stroke();
    ctx.restore();
    steam(x, y - 26, 2, 30);
  } else if (c.prop === 'fried') {
    // The Pigeon, fried crispy: a big golden-brown roast with black burnt spots, legs up (the little pigeon is smaller).
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(c.s, c.s);
    ctx.strokeStyle = '#1b0f08';
    ctx.lineWidth = 5;
    // Drumsticks up in the air: crispy meat with a bone sticking out.
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#efebe9';
      ctx.lineWidth = 6;
      line(ctx, side * 40, -84, side * 52, -112);
      ctx.fillStyle = '#efebe9';
      for (const k of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(side * 52 + k * 5, -114, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = '#7a4214';
      ctx.strokeStyle = '#1b0f08';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(side * 34, -70, 13, 22, side * -0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.strokeStyle = '#1b0f08';
    ctx.lineWidth = 5;
    // Body
    const grad = ctx.createRadialGradient(-20, -60, 10, 0, -40, 100);
    grad.addColorStop(0, '#c77a2c');
    grad.addColorStop(0.55, '#8a4b17');
    grad.addColorStop(1, '#3e2108');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, -42, 92, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Burnt black spots and crispy cracks
    ctx.fillStyle = '#120a05';
    for (const [sx, sy, r] of [[-50, -54, 11], [30, -66, 9], [56, -34, 13], [-14, -26, 8], [-70, -30, 7], [8, -52, 6]] as const) {
      ctx.beginPath();
      ctx.ellipse(sx, sy, r, r * 0.7, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#2b1606';
    ctx.lineWidth = 2.5;
    for (const [sx, sy] of [[-30, -70], [40, -48], [-60, -44], [10, -36]] as const) {
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + 9, sy + 6);
      ctx.lineTo(sx + 4, sy + 13);
      ctx.stroke();
    }
    // Shine
    ctx.strokeStyle = 'rgba(255,224,178,0.5)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(-24, -56, 40, Math.PI * 1.1, Math.PI * 1.45);
    ctx.stroke();
    ctx.restore();
    steam(x, y - 92 * c.s, c.s < 1 ? 2 : 4, 50 * c.s);
  } else if (c.prop === 'pixels' || c.prop === 'beefall') drawMonsterProp(ctx, c.prop, x, y, d, c.t / c.life);
  else if (c.prop === 'scrap') drawGadgetProp(ctx, x, y, c.t / c.life);
  else if (c.prop === 'lego') drawLegoProp(ctx, c);
  else if (c.prop) drawCritterProp(ctx, c.prop, x, y, d, time);
  ctx.globalAlpha = 1;
}

/** An AI cat called by Grandfather Cat. */
function drawCat(ctx: Ctx, c: Cat) {
  const { x, y } = c;
  const f = c.facing;
  const fur = c.hurtFlash > 0 ? '#ffffff' : '#ffb74d';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#5d4037';
  ctx.lineWidth = 4;
  const sw = c.onGround && Math.abs(c.vx) > 20 ? Math.sin(c.walkPhase) * 6 : 0;
  for (const lx of [-9, 9]) line(ctx, x + lx, y - 10, x + lx + (lx < 0 ? sw : -sw), y);
  // Tail
  ctx.strokeStyle = '#ef6c00';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - f * 14, y - 16);
  ctx.quadraticCurveTo(x - f * 26, y - 22, x - f * 22, y - 34);
  ctx.stroke();
  // Body
  ctx.fillStyle = fur;
  ctx.strokeStyle = '#5d4037';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y - 16, 16, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Head and ears
  const hx = x + f * 14;
  const hy = y - 26;
  ctx.beginPath();
  ctx.moveTo(hx - 8, hy - 5);
  ctx.lineTo(hx - 6, hy - 15);
  ctx.lineTo(hx - 1, hy - 8);
  ctx.moveTo(hx + 8, hy - 5);
  ctx.lineTo(hx + 6, hy - 15);
  ctx.lineTo(hx + 1, hy - 8);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(hx, hy, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#212121';
  ctx.beginPath();
  ctx.arc(hx + f * 3, hy - 2, 1.6, 0, Math.PI * 2);
  ctx.arc(hx + f * 7, hy - 2, 1.4, 0, Math.PI * 2);
  ctx.fill();
  // Collar in the owner's colour
  ctx.strokeStyle = c.color;
  ctx.lineWidth = 3;
  line(ctx, hx - 6, hy + 7, hx + 6, hy + 7);
  hpBar(ctx, x, y - 52, 28, c.hp / c.maxHp, c.color);
}

function drawAxe(ctx: Ctx, len: number, s: number) {
  ctx.strokeStyle = '#795548';
  ctx.lineWidth = 5 * s;
  line(ctx, -6 * s, 0, len, 0);
  ctx.fillStyle = '#b0bec5';
  ctx.strokeStyle = '#37474f';
  ctx.lineWidth = 1.5 * s;
  ctx.beginPath();
  ctx.moveTo(len - 20 * s, -3 * s);
  ctx.lineTo(len - 26 * s, -20 * s);
  ctx.quadraticCurveTo(len - 8 * s, -16 * s, len - 2 * s, -24 * s);
  ctx.lineTo(len - 4 * s, -3 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawShuriken(ctx: Ctx, x: number, y: number, r: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = '#90a4ae';
  ctx.strokeStyle = '#263238';
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    const d = i % 2 ? r * 0.35 : r;
    ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#263238';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** Little flames on someone hit by a fireball. */
function drawFlames(ctx: Ctx, b: Body, time: number) {
  for (let i = 0; i < 4; i++) {
    const ph = (time * 3 + i / 4) % 1;
    const x = b.x + Math.sin(i * 2.1 + time * 4) * b.w * 0.4;
    const y = b.y - b.h * (0.2 + 0.2 * i) - ph * 18;
    ctx.globalAlpha = 1 - ph;
    ctx.fillStyle = i % 2 ? '#ff9800' : '#ffeb3b';
    ctx.beginPath();
    ctx.arc(x, y, 5 * (1 - ph * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawBoomerang(ctx: Ctx, x: number, y: number, s: number, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = '#3e2723';
  ctx.lineWidth = 9 * s;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-14 * s, -12 * s);
  ctx.lineTo(0, 0);
  ctx.lineTo(-14 * s, 12 * s);
  ctx.stroke();
  ctx.strokeStyle = '#ff9800';
  ctx.lineWidth = 6 * s;
  ctx.stroke();
  ctx.restore();
}

function drawBomb(ctx: Ctx, x: number, y: number, r: number, time: number) {
  ctx.fillStyle = '#212121';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath();
  ctx.arc(x - r * 0.35, y - r * 0.35, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8d6e63';
  ctx.lineWidth = r * 0.25;
  line(ctx, x, y - r, x + r * 0.4, y - r * 1.5);
  ctx.fillStyle = Math.floor(time * 20) % 2 ? '#ffeb3b' : '#ff5722';
  ctx.beginPath();
  ctx.arc(x + r * 0.45, y - r * 1.55, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawSnowball(ctx: Ctx, x: number, y: number, r: number, edge = '#90a4ae') {
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = edge;
  ctx.lineWidth = Math.max(1.5, r * 0.18);
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

export function hpBar(ctx: Ctx, x: number, y: number, w: number, frac: number, color: string) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x - w / 2 - 2, y - 2, w + 4, 9, 4);
  ctx.fill();
  ctx.fillStyle = frac > 0.5 ? '#66bb6a' : frac > 0.25 ? '#ffca28' : '#ef5350';
  roundRect(ctx, x - w / 2, y, w * Math.max(0, frac), 5, 2.5);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.fillRect(x - w / 2 - 2, y - 2, 3, 9);
}

/** Buffalo walks on four legs, with big horns. */
function drawBuffalo(ctx: Ctx, f: Fighter) {
  const { x, y } = f;
  const d = f.facing;
  const col = f.frozenT > 0 ? '#b3e5fc' : f.hurtFlash > 0 ? '#ffffff' : '#4e342e';
  const dark = '#1b0f0a';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Legs (back pair, then front pair)
  const sw = f.onGround && Math.abs(f.vx) > 20 ? Math.sin(f.walkPhase * 0.7) * 16 : f.onGround ? 0 : 10;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 16;
  for (const [lx, ph] of [
    [-55, 1],
    [-30, -1],
    [35, -1],
    [60, 1],
  ] as [number, number][]) {
    line(ctx, x + d * lx, y - 60, x + d * (lx + sw * ph), y - 6);
  }
  ctx.strokeStyle = col;
  ctx.lineWidth = 11;
  for (const [lx, ph] of [
    [-55, 1],
    [-30, -1],
    [35, -1],
    [60, 1],
  ] as [number, number][]) {
    line(ctx, x + d * lx, y - 60, x + d * (lx + sw * ph), y - 6);
  }
  // Hooves
  ctx.fillStyle = dark;
  for (const [lx, ph] of [
    [-55, 1],
    [-30, -1],
    [35, -1],
    [60, 1],
  ] as [number, number][]) {
    ctx.fillRect(x + d * (lx + sw * ph) - 8, y - 8, 16, 8);
  }
  // Tail
  ctx.strokeStyle = dark;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(x - d * 88, y - 100);
  ctx.quadraticCurveTo(x - d * 108, y - 80, x - d * 100, y - 58);
  ctx.stroke();
  // Body and shoulder hump
  ctx.fillStyle = col;
  ctx.strokeStyle = dark;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(x - d * 8, y - 88, 92, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.ellipse(x + d * 40, y - 112, 44, 34, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Head: lowered when charging or butting
  const down = f.buttAnim > 0 || f.dashT > 0;
  const hx = x + d * (down ? 104 : 92);
  const hy = y - (down ? 62 : 92);
  ctx.beginPath();
  ctx.ellipse(hx, hy, 32, 27, d * (down ? 0.5 : 0.15), 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Muzzle and nostrils
  ctx.fillStyle = '#8d6e63';
  ctx.beginPath();
  ctx.ellipse(hx + d * 22, hy + 10, 14, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.arc(hx + d * 26, hy + 8, 2.5, 0, Math.PI * 2);
  ctx.arc(hx + d * 20, hy + 12, 2.5, 0, Math.PI * 2);
  ctx.fill();
  // Big curved horns
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#3e2723';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.moveTo(hx - d * 6 + side * 4, hy - 18);
    ctx.quadraticCurveTo(hx - d * (side > 0 ? 50 : 20), hy - 44, hx + d * (side > 0 ? -34 : 26), hy - 64);
    ctx.stroke();
    ctx.strokeStyle = '#eeeeee';
    ctx.lineWidth = 7;
    ctx.stroke();
  }
  // Angry red eye
  ctx.fillStyle = '#ff1744';
  ctx.beginPath();
  ctx.arc(hx + d * 8, hy - 8, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(hx + d * 9, hy - 8, 2.4, 0, Math.PI * 2);
  ctx.fill();
}

/** The Fishy boss's head: a big blue fish face. */
function drawFishHead(ctx: Ctx, hx: number, hy: number, s: number, d: number, col: string, outline: string) {
  ctx.fillStyle = col;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 3 * s;
  // Top fin
  ctx.beginPath();
  ctx.moveTo(hx - d * 10 * s, hy - 9 * s);
  ctx.lineTo(hx - d * 2 * s, hy - 24 * s);
  ctx.lineTo(hx + d * 8 * s, hy - 10 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Head
  ctx.beginPath();
  ctx.ellipse(hx + d * 3 * s, hy, 16 * s, 12 * s, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Gills
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.5 * s;
  for (const k of [0, 4]) {
    ctx.beginPath();
    ctx.arc(hx - d * (6 - k) * s, hy + 1 * s, 7 * s, -0.9, 0.9);
    ctx.stroke();
  }
  // Big eye and fish lips
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(hx + d * 8 * s, hy - 3 * s, 4.5 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff1744';
  ctx.beginPath();
  ctx.arc(hx + d * 9 * s, hy - 3 * s, 2.2 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f48fb1';
  ctx.beginPath();
  ctx.ellipse(hx + d * 18 * s, hy + 5 * s, 3 * s, 4 * s, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Green bubbles over someone poisoned. */
function drawPoison(ctx: Ctx, b: Body, time: number) {
  for (let i = 0; i < 3; i++) {
    const ph = (time * 1.5 + i / 3) % 1;
    const x = b.x + Math.sin(i * 2.7 + time * 3) * b.w * 0.3;
    const y = b.y - b.h - 4 - ph * 22;
    ctx.globalAlpha = 1 - ph;
    ctx.strokeStyle = '#76ff03';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 3 + ph * 3, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function drawFighter(ctx: Ctx, f: Fighter, time: number) {
  // Ghost Sword: the ghost life and ghost clones are see-through and float a little.
  if (f.ghost) {
    ctx.save();
    ctx.globalAlpha = 0.5 + Math.sin(time * 4 + f.id) * 0.08;
    ctx.shadowColor = '#b3e5fc';
    ctx.shadowBlur = 16;
    ctx.translate(0, Math.sin(time * 3 + f.id) * 3);
    drawFighterBody(ctx, f, time);
    ctx.restore();
    return;
  }
  drawFighterBody(ctx, f, time);
}

function drawFighterBody(ctx: Ctx, f: Fighter, time: number) {
  if (f.phyl) return drawPhyl(ctx, f, time);
  if (f.diwerty) return drawDiwerty(ctx, f, time);
  // The "." boss: a giant black stickman, with its aura and hearts on top.
  if (f.dot) {
    drawStanding(ctx, f, time);
    drawDotOver(ctx, f, time);
    return;
  }
  // The Kraken is drawn with the map (krakenDraw.ts).
  if (f.kraken) return;
  // Knocked flat by a pie (or the Rolling Pin): the whole stickman lies on the ground, head first.
  if (f.downT > 0 && !f.boss) {
    ctx.save();
    ctx.translate(f.x, f.y - 4 * f.scale);
    ctx.rotate(-(f.facing || 1) * Math.PI / 2);
    ctx.translate(-f.x, -f.y);
    drawStanding(ctx, f, time, false);
    ctx.restore();
    // The name stays upright, just above the body lying on the ground.
    drawLabel(ctx, f, f.y - 50 * f.scale);
    return;
  }
  drawStanding(ctx, f, time);
}

function drawStanding(ctx: Ctx, f: Fighter, time: number, label = true) {
  if (f.buffalo) return drawBuffalo(ctx, f);
  if (f.pigeon) return drawPigeon(ctx, f, time);
  if (f.xboss === 'elephant') return drawElephant(ctx, f, time);
  const s = f.scale;
  const { x, y } = f;
  // The Mascot has no outlines at all (like the game icon).
  const outline = f.mascot ? 'rgba(0,0,0,0)' : f.boss ? '#ff1744' : 'rgba(0,0,0,0.8)';
  const col = f.frozenT > 0 ? '#b3e5fc' : f.hurtFlash > 0 ? (f.mascot ? '#ffcdd2' : '#ffffff') : f.color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Legs: walking like a person (knees bend, feet lift, hips bob), standing, or tucked in the air.
  const d = f.facing || 1;
  const pace = f.onGround && Math.abs(f.vx) > 20 ? Math.abs(f.vx) / f.speed : 0;
  const walk = walkLegs(x, y, s, f.walkPhase * d, pace, d);
  let legs: { foot: { x: number; y: number }; knee: { x: number; y: number } }[];
  if (f.onGround) legs = walk.legs;
  else
    legs = [
      { foot: { x: x - d * 10 * s, y: y - 4 * s }, knee: { x: x - d * 2 * s, y: y - 16 * s } },
      { foot: { x: x + d * 6 * s, y: y - 12 * s }, knee: { x: x + d * 12 * s, y: y - 24 * s } },
    ];
  const hip = f.onGround ? [walk.hip.x, walk.hip.y] : [x, y - 34 * s];
  const neck = [x, y - 62 * s];
  const head = [x, y - 73 * s];
  const sh = f.shoulder();
  const hands = f.weapons.map((_, i) => f.hand(i));
  // The free arm swings with the walk (and hangs straight down when standing).
  const arm = swingArm(sh, s, f.walkPhase * d, pace, d);
  const back: [number, number] = f.weapons.length > 1 ? [hands[1].x, hands[1].y] : pace > 0 ? [arm.x, arm.y] : [x - f.facing * 3 * s, y - 36 * s];

  const strokes = (w: number, c: string) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = w * s;
    ctx.beginPath();
    for (const l of legs) {
      ctx.moveTo(l.foot.x, l.foot.y);
      ctx.lineTo(l.knee.x, l.knee.y);
      ctx.lineTo(hip[0], hip[1]);
    }
    ctx.moveTo(hip[0], hip[1]);
    ctx.lineTo(neck[0], neck[1]);
    ctx.moveTo(sh.x, sh.y);
    ctx.lineTo(back[0], back[1]);
    ctx.moveTo(sh.x, sh.y);
    ctx.lineTo(hands[0].x, hands[0].y);
    ctx.stroke();
  };
  strokes(8, outline);
  strokes(5, col);
  if (f.xboss === 'jay') drawJayDress(ctx, f, neck, hip, s);

  // Weapons (behind head)
  for (let i = 0; i < f.weapons.length; i++) {
    ctx.save();
    ctx.translate(hands[i].x, hands[i].y);
    ctx.rotate(f.angles[i]);
    // Guns stay the right way up when you aim left.
    if (GUNS.includes(f.weapons[i].id) && Math.cos(f.angles[i]) < 0) ctx.scale(1, -1);
    drawWeaponShape(ctx, f.weapons[i].id, f.reach(i), s, f.cds[i] <= 0 && !f.boomerangOut[i], f.boomerangOut[i]);
    ctx.restore();
  }

  // Head (Grandfather Cat gets cat ears)
  ctx.fillStyle = col;
  ctx.strokeStyle = outline;
  ctx.lineWidth = 3 * s;
  if (f.cat) {
    ctx.beginPath();
    for (const d of [-1, 1]) {
      ctx.moveTo(head[0] + d * 10 * s, head[1] - 4 * s);
      ctx.lineTo(head[0] + d * 9 * s, head[1] - 19 * s);
      ctx.lineTo(head[0] + d * 2 * s, head[1] - 10 * s);
    }
    ctx.fill();
    ctx.stroke();
  }
  if (f.fish) drawFishHead(ctx, head[0], head[1], s, f.facing, col, outline);
  else {
    ctx.beginPath();
    ctx.arc(head[0], head[1], 11 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (f.cat) {
    // White grandpa beard, whiskers and a pink nose
    ctx.fillStyle = '#fafafa';
    ctx.beginPath();
    ctx.moveTo(head[0] - 7 * s, head[1] + 5 * s);
    ctx.quadraticCurveTo(head[0] + f.facing * 2 * s, head[1] + 22 * s, head[0] + 7 * s, head[1] + 5 * s);
    ctx.fill();
    ctx.strokeStyle = '#212121';
    ctx.lineWidth = 0.8 * s;
    for (const k of [-1, 0, 1]) {
      line(ctx, head[0] + f.facing * 6 * s, head[1] + 2 * s, head[0] + f.facing * 16 * s, head[1] + (1 + k * 3) * s);
    }
    ctx.fillStyle = '#f06292';
    ctx.beginPath();
    ctx.arc(head[0] + f.facing * 8 * s, head[1] + 1 * s, 1.6 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  // The Mascot has no eyes (and the Fishy boss has fish eyes).
  if (!f.mascot && !f.fish && !f.xboss) {
    ctx.fillStyle = f.boss ? '#ff1744' : '#ffffff';
    ctx.beginPath();
    ctx.arc(head[0] + f.facing * 4 * s, head[1] - 2 * s, 3.2 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(head[0] + f.facing * 5 * s, head[1] - 2 * s, 1.6 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  if (f.secret) drawSecretHead(ctx, f, head[0], head[1], s, time);
  if (f.xboss) drawXBossHead(ctx, f, head[0], head[1], s, time);
  if (f.xboss === 'jay') drawJayHead(ctx, f, head[0], head[1], s, time);
  drawHat(ctx, f.hat, head[0], head[1], s, f.facing, time);
  if (f.stun > 0.25 && !f.boss) {
    ctx.fillStyle = '#ffeb3b';
    for (let i = 0; i < 3; i++) {
      const a = time * 6 + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.arc(head[0] + Math.cos(a) * 14, head[1] - 16 + Math.sin(a) * 4, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Shield bubble
  if (f.shielding) {
    const a = 0.35 + 0.5 * (f.shieldHp / 200);
    ctx.fillStyle = `rgba(79,195,247,${a * 0.35})`;
    ctx.strokeStyle = `rgba(129,212,250,${a})`;
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.arc(x, f.cy - 4 * s, f.h * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Leaf Storm: sharp leaves spinning around
  if (f.leafT > 0) {
    for (let k = 0; k < 22; k++) {
      const a = time * (2.6 + (k % 3) * 0.5) + (k * Math.PI * 2) / 22;
      const rr = 120 + (k % 4) * 55 + Math.sin(time * 3 + k) * 20;
      const lx = x + Math.cos(a) * rr;
      const ly = f.cy + Math.sin(a) * rr * 0.6;
      ctx.fillStyle = k % 3 ? '#7cb342' : '#c5e1a5';
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(a * 2);
      ctx.beginPath();
      ctx.ellipse(0, 0, 11, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  // Slowed: frost and roots around the feet
  if (f.slowT > 0) {
    ctx.strokeStyle = 'rgba(129,212,250,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(x, y - 4, 22 * s, 7 * s, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#6d4c41';
    ctx.lineWidth = 2.5;
    for (const d of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(x + d * 14 * s, y);
      ctx.quadraticCurveTo(x + d * 4 * s, y - 14 * s, x + d * 10 * s, y - 24 * s + Math.sin(time * 5) * 2);
      ctx.stroke();
    }
  }

  if (!f.boss && label) drawLabel(ctx, f, y - f.h - 22);
}

/** A stickman's name, HP bar and skill-ready dot above its head. */
export function drawLabel(ctx: Ctx, f: Fighter, top: number) {
  const x = f.x;
  {
    hpBar(ctx, x, top, 52, f.hp / f.maxHp, f.color);
    ctx.font = 'bold 13px "Baloo 2", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.7)';
    ctx.strokeText(f.name, x, top - 5);
    ctx.fillStyle = f.color;
    ctx.fillText(f.name, x, top - 5);
    // Skill ready dot
    const ready = f.cds[0] <= 0 && !f.boomerangOut[0];
    ctx.fillStyle = ready ? '#ffeb3b' : 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.arc(x + 33, top + 2.5, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** The giant Pigeon: grey body, shiny green and purple neck, orange eye, flapping wings. */
function drawPigeon(ctx: Ctx, f: Fighter, time: number) {
  const d = f.facing;
  const cx = f.x;
  const cy = f.y - f.h * 0.5;
  const flap = Math.sin(f.walkPhase);
  const body = f.hurtFlash > 0 ? '#eceff1' : '#90a4ae';
  const o = '#37474f';
  ctx.save();
  ctx.translate(cx, cy);
  // Drawn at 120 px tall, scaled up to the Pigeon's size.
  const k = f.h / 120;
  ctx.scale(d * k, k);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Feet dangling (pink)
  ctx.strokeStyle = '#f48fb1';
  ctx.lineWidth = 5;
  for (const fx of [-12, 10]) {
    line(ctx, fx, 30, fx - 4, 58);
    line(ctx, fx - 4, 58, fx - 14, 62);
    line(ctx, fx - 4, 58, fx + 6, 62);
  }
  // Tail
  ctx.fillStyle = '#607d8b';
  ctx.strokeStyle = o;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-50, -2);
  ctx.lineTo(-92, -16);
  ctx.lineTo(-90, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Back wing
  ctx.fillStyle = '#78909c';
  ctx.beginPath();
  ctx.moveTo(-10, -18);
  ctx.quadraticCurveTo(-40, -50 - flap * 40, -78, -40 - flap * 55);
  ctx.quadraticCurveTo(-50, -12, -20, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Body
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.ellipse(-4, 4, 58, 38, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Neck: shiny green and purple
  const neck = ctx.createLinearGradient(20, -40, 50, 10);
  neck.addColorStop(0, '#7e57c2');
  neck.addColorStop(0.5, '#26a69a');
  neck.addColorStop(1, '#8bc34a');
  ctx.fillStyle = neck;
  ctx.beginPath();
  ctx.ellipse(36, -14, 22, 28, 0.4, 0, Math.PI * 2);
  ctx.fill();
  // Wing stripes
  ctx.strokeStyle = '#455a64';
  ctx.lineWidth = 4;
  line(ctx, -26, 2, -6, 8);
  line(ctx, -30, 14, -10, 20);
  // Front wing
  ctx.fillStyle = '#b0bec5';
  ctx.strokeStyle = o;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(-4, -6);
  ctx.quadraticCurveTo(-30, -36 + flap * 44, -70, -30 + flap * 60);
  ctx.quadraticCurveTo(-36, 6, -6, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Head
  ctx.fillStyle = '#78909c';
  ctx.beginPath();
  ctx.arc(52, -40, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Beak (open when diving)
  const open = f.pigeonState === 'dive' ? 6 + Math.sin(time * 30) * 3 : 0;
  ctx.fillStyle = '#424242';
  ctx.beginPath();
  ctx.moveTo(68, -44);
  ctx.lineTo(90, -40 - open);
  ctx.lineTo(70, -36);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(70, -36);
  ctx.lineTo(88, -34 + open);
  ctx.lineTo(68, -32);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#eceff1';
  ctx.beginPath();
  ctx.ellipse(70, -46, 5, 3, 0, 0, Math.PI * 2);
  ctx.fill();
  // Orange eye with a tiny angry pupil
  ctx.fillStyle = '#ff9800';
  ctx.beginPath();
  ctx.arc(56, -46, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(58, -46, 3.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#263238';
  ctx.lineWidth = 3;
  line(ctx, 47, -56, 64, -52);
  ctx.restore();
}

/** A spear soldier (Spear of Bravery, Summoner): a stickman in an army helmet with a spear. */
function drawSoldier(ctx: Ctx, c: Cat) {
  const { x, y } = c;
  const d = c.facing;
  const col = c.hurtFlash > 0 ? '#ffffff' : c.color;
  const o = 'rgba(0,0,0,0.8)';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const walk = walkLegs(x, y, 1, c.walkPhase * d, c.onGround && Math.abs(c.vx) > 20 ? Math.abs(c.vx) / 300 : 0, d);
  const thrust = c.thrustT > 0;
  const stab = c.attackT > 0.5 || thrust;
  const hand: [number, number] = stab ? [x + d * 20, y - 58] : [x + d * 12, y - 50];
  const stroke = (w: number, cc: string) => {
    ctx.strokeStyle = cc;
    ctx.lineWidth = w;
    ctx.beginPath();
    for (const l of walk.legs) {
      ctx.moveTo(l.foot.x, l.foot.y);
      ctx.lineTo(l.knee.x, l.knee.y);
      ctx.lineTo(walk.hip.x, walk.hip.y);
    }
    ctx.moveTo(walk.hip.x, walk.hip.y);
    ctx.lineTo(x, y - 62);
    ctx.moveTo(x, y - 58);
    ctx.lineTo(...hand);
    ctx.moveTo(x, y - 58);
    ctx.lineTo(x - d * 10, y - 42);
    ctx.stroke();
  };
  stroke(8, o);
  stroke(5, col);
  // Spear
  const len = thrust ? 130 : stab ? 96 : 72;
  ctx.strokeStyle = '#8d6e63';
  ctx.lineWidth = 3.5;
  line(ctx, hand[0] - d * 14, hand[1] + 2, hand[0] + d * (len - 14), hand[1] - 2);
  ctx.fillStyle = '#cfd8dc';
  ctx.beginPath();
  ctx.moveTo(hand[0] + d * (len - 14), hand[1] - 7);
  ctx.lineTo(hand[0] + d * len, hand[1] - 2);
  ctx.lineTo(hand[0] + d * (len - 14), hand[1] + 3);
  ctx.closePath();
  ctx.fill();
  // Head and helmet
  ctx.fillStyle = col;
  ctx.strokeStyle = o;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y - 73, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(x + d * 4, y - 74, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(x + d * 5, y - 74, 1.4, 0, Math.PI * 2);
  ctx.fill();
  drawHat(ctx, 'helmet', x, y - 73, 1, d);
  hpBar(ctx, x, y - c.h - 26, 34, c.hp / c.maxHp, c.owner.color === c.color ? c.color : c.color);
}

function drawSnowman(ctx: Ctx, m: Snowman) {
  const { x, y } = m;
  const f = m.facing;
  ctx.strokeStyle = '#5d4037';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  line(ctx, x - 8, y - 38, x - 22, y - 48);
  line(ctx, x + 8, y - 38, x + 22, y - 48);
  const edge = m.hurtFlash > 0 ? '#ef5350' : '#90a4ae';
  drawSnowball(ctx, x, y - 16, 16, edge);
  drawSnowball(ctx, x, y - 38, 11, edge);
  drawSnowball(ctx, x, y - 54, 8.5, edge);
  ctx.strokeStyle = m.color;
  ctx.lineWidth = 4;
  line(ctx, x - 8, y - 46, x + 8, y - 46);
  line(ctx, x - f * 5, y - 46, x - f * 9, y - 38);
  ctx.fillStyle = '#212121';
  ctx.beginPath();
  ctx.arc(x + f * 2, y - 56, 1.6, 0, Math.PI * 2);
  ctx.arc(x + f * 6, y - 56, 1.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ff9800';
  ctx.beginPath();
  ctx.moveTo(x + f * 4, y - 53);
  ctx.lineTo(x + f * 13, y - 52);
  ctx.lineTo(x + f * 4, y - 50);
  ctx.fill();
  hpBar(ctx, x, y - m.h - 14, 32, m.hp / m.maxHp, m.color);
}

function drawProjectile(ctx: Ctx, p: Projectile, time: number) {
  if (drawExtraProjectile(ctx, p, time) || drawCritterProjectile(ctx, p, time) || drawMonsterProjectile(ctx, p, time) || drawGadgetProjectile(ctx, p, time) || drawToyProjectile(ctx, p, time) || drawTreatProjectile(ctx, p) || drawOct30Projectile(ctx, p, time) || drawNov05Projectile(ctx, p) || drawJayProjectile(ctx, p) || drawNov12Projectile(ctx, p, time) || drawNov21Projectile(ctx, p) || drawNov28Projectile(ctx, p) || drawDec04Projectile(ctx, p)) return;
  switch (p.kind) {
    case 'nerf': {
      // Foam dart: blue body, orange tip
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.fillStyle = '#1e88e5';
      roundRect(ctx, -14, -3, 12, 6, 2);
      ctx.fill();
      ctx.fillStyle = '#ff9800';
      roundRect(ctx, -3, -3.5, 6, 7, 3);
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'bullet67': {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.strokeStyle = 'rgba(255,235,59,0.5)';
      ctx.lineWidth = 4;
      line(ctx, -40, 0, -8, 0);
      ctx.fillStyle = '#fbc02d';
      roundRect(ctx, -9, -4, 14, 8, 4);
      ctx.fill();
      ctx.restore();
      ctx.font = '900 13px "Baloo 2", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffeb3b';
      ctx.strokeStyle = 'rgba(0,0,0,0.8)';
      ctx.lineWidth = 3;
      ctx.strokeText('67', p.x, p.y - 10);
      ctx.fillText('67', p.x, p.y - 10);
      break;
    }
    case 'water':
      ctx.fillStyle = 'rgba(41,182,246,0.85)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.arc(p.x - 2, p.y - 2, 2, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'bubble':
      drawBubble(ctx, p.x, p.y + Math.sin(time * 8) * 2, p.r);
      break;
    case 'arrow': {
      const a = Math.atan2(p.vy, p.vx);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(a);
      ctx.strokeStyle = '#5d4037';
      ctx.lineWidth = 3;
      line(ctx, -26, 0, 0, 0);
      ctx.fillStyle = '#90a4ae';
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-3, -5);
      ctx.lineTo(-3, 5);
      ctx.fill();
      ctx.fillStyle = p.owner.color;
      ctx.fillRect(-28, -4, 6, 8);
      ctx.restore();
      break;
    }
    case 'snowball':
      drawSnowball(ctx, p.x, p.y, p.r, p.owner.color);
      break;
    case 'minisnow':
      drawSnowball(ctx, p.x, p.y, p.r);
      break;
    case 'boomerang':
      drawBoomerang(ctx, p.x, p.y, p.scale, time * 18);
      break;
    case 'bomb':
      drawBomb(ctx, p.x, p.y, p.r, time);
      break;
    case 'axe':
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(time * 16);
      ctx.translate(-30 * p.scale, 0);
      drawAxe(ctx, 50 * p.scale, p.scale);
      ctx.restore();
      break;
    case 'shuriken':
      drawShuriken(ctx, p.x, p.y, p.r, time * 20);
      break;
    case 'laser': {
      const d = Math.hypot(p.vx, p.vy) || 1;
      const tx = p.x - (p.vx / d) * 70;
      const ty = p.y - (p.vy / d) * 70;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,23,68,0.45)';
      ctx.lineWidth = 12;
      line(ctx, tx, ty, p.x, p.y);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      line(ctx, tx, ty, p.x, p.y);
      break;
    }
    case 'six7':
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(time * 14);
      ctx.translate(-34 * p.scale, 0);
      draw67(ctx, 60 * p.scale, p.scale);
      ctx.restore();
      break;
    case 'poop':
      drawPoop(ctx, p.x, p.y, p.r);
      break;
    case 'icebolt': {
      const a = Math.atan2(p.vy, p.vx);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(a);
      ctx.fillStyle = '#e1f5fe';
      ctx.strokeStyle = '#0288d1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(12, 0);
      ctx.lineTo(-4, -6);
      ctx.lineTo(-14, 0);
      ctx.lineTo(-4, 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'banana':
      drawBanana(ctx, p.x, p.y, p.r, time * 14);
      break;
    case 'soup':
      ctx.fillStyle = 'rgba(251,192,45,0.5)';
      ctx.beginPath();
      ctx.arc(p.x - p.vx * 0.02, p.y - p.vy * 0.02, p.r * 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fdd835';
      ctx.strokeStyle = '#f57f17';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      break;
    case 'fireslash': {
      // A curved air slash of fire
      const a = Math.atan2(p.vy, p.vx);
      const R = p.r * 1.6;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(a);
      for (const [w, c] of [
        [1, 'rgba(255,87,34,0.55)'],
        [0.65, '#ff9800'],
        [0.35, '#ffeb3b'],
      ] as [number, string][]) {
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(-R * 0.6, 0, R, -1.15, 1.15);
        ctx.arc(-R * 0.6 - R * 0.45 * w, 0, R * (1 - 0.25 * w), 1.05, -1.05, true);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
      break;
    }
    case 'dart': {
      const a = Math.atan2(p.vy, p.vx);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(a);
      ctx.strokeStyle = '#6d4c41';
      ctx.lineWidth = 2.5;
      line(ctx, -20, 0, 0, 0);
      ctx.fillStyle = '#76ff03';
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.lineTo(-2, -3.5);
      ctx.lineTo(-2, 3.5);
      ctx.fill();
      ctx.fillStyle = '#e53935';
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(-24, -6);
      ctx.lineTo(-22, 0);
      ctx.lineTo(-24, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'memorybox':
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(time * 18);
      ctx.fillStyle = 'rgba(179,136,255,0.4)';
      ctx.fillRect(-p.r * 1.5, -p.r * 1.5, p.r * 3, p.r * 3);
      ctx.fillStyle = '#9575cd';
      ctx.strokeStyle = '#311b92';
      ctx.lineWidth = 2;
      ctx.fillRect(-p.r, -p.r, p.r * 2, p.r * 2);
      ctx.strokeRect(-p.r, -p.r, p.r * 2, p.r * 2);
      ctx.restore();
      break;
    case 'rocket': {
      const a = Math.atan2(p.vy, p.vx);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(a);
      ctx.fillStyle = Math.floor(time * 30) % 2 ? '#ffeb3b' : '#ff6d00';
      ctx.beginPath();
      ctx.moveTo(-14, -5);
      ctx.lineTo(-30 - Math.random() * 10, 0);
      ctx.lineTo(-14, 5);
      ctx.fill();
      ctx.fillStyle = '#eceff1';
      ctx.strokeStyle = '#37474f';
      ctx.lineWidth = 1.5;
      roundRect(ctx, -16, -6, 24, 12, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#e53935';
      ctx.beginPath();
      ctx.moveTo(8, -6);
      ctx.lineTo(18, 0);
      ctx.lineTo(8, 6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      break;
    }
    case 'shard': {
      const a = Math.atan2(p.vy, p.vx);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(a);
      ctx.fillStyle = 'rgba(179,229,252,0.35)';
      ctx.beginPath();
      ctx.ellipse(-10, 0, 22, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#e1f5fe';
      ctx.strokeStyle = '#4fc3f7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-6, -7);
      ctx.lineTo(-14, 0);
      ctx.lineTo(-6, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'crash': {
      // Wave Crash: a huge dark wave with white foam
      const d = Math.sign(p.vx) || 1;
      const R = p.r;
      const H = R * 2.2;
      ctx.save();
      ctx.translate(p.x, p.y + 60);
      ctx.scale(d, 1);
      ctx.fillStyle = 'rgba(2,119,189,0.82)';
      ctx.beginPath();
      ctx.moveTo(-R * 2, 0);
      ctx.quadraticCurveTo(-R * 0.6, -H * 0.4, 0, -H);
      ctx.quadraticCurveTo(R * 0.8, -H * 1.08, R, -H * 0.6);
      ctx.quadraticCurveTo(R * 0.35, -H * 0.72, R * 0.6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(-R * 0.3, -H * 0.88);
      ctx.quadraticCurveTo(R * 0.6, -H * 1.15, R, -H * 0.6);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      for (let i = 0; i < 5; i++) {
        ctx.beginPath();
        ctx.arc(R * 0.9 - i * 10 + Math.sin(time * 20 + i) * 4, -H * 0.62 + i * 6, 5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      break;
    }
    case 'vine': {
      // Vine Whip: a wavy green vine from the Guardian's hand to the tip
      const o = p.owner as Fighter;
      const hx = o.alive ? o.hand(0).x : p.x - p.vx * 0.2;
      const hy = o.alive ? o.hand(0).y : p.y - p.vy * 0.2;
      const dx = p.x - hx;
      const dy = p.y - hy;
      const len = Math.hypot(dx, dy) || 1;
      const nx = -dy / len;
      const ny = dx / len;
      ctx.strokeStyle = '#33691e';
      ctx.lineWidth = 9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hx, hy);
      for (let k = 1; k <= 12; k++) {
        const u = k / 12;
        const wob = Math.sin(u * 9 + time * 18) * 12 * (1 - u * 0.5);
        ctx.lineTo(hx + dx * u + nx * wob, hy + dy * u + ny * wob);
      }
      ctx.stroke();
      ctx.strokeStyle = '#8bc34a';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fillStyle = '#9ccc65';
      for (let k = 2; k <= 11; k += 3) {
        const u = k / 12;
        ctx.beginPath();
        ctx.ellipse(hx + dx * u + nx * 10, hy + dy * u + ny * 10, 8, 3.5, Math.atan2(dy, dx) + 0.6, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'wave': {
      // A rolling wave of water
      const d = Math.sign(p.vx) || 1;
      const H = p.r * 1.6;
      ctx.save();
      ctx.translate(p.x, p.y + 45);
      ctx.scale(d, 1);
      ctx.fillStyle = 'rgba(41,182,246,0.75)';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-p.r * 1.8, 0);
      ctx.quadraticCurveTo(-p.r * 0.6, -H * 0.4, 0, -H);
      ctx.quadraticCurveTo(p.r * 0.7, -H * 1.05, p.r * 0.8, -H * 0.6);
      ctx.quadraticCurveTo(p.r * 0.3, -H * 0.7, p.r * 0.5, 0);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-p.r * 0.2, -H * 0.85);
      ctx.quadraticCurveTo(p.r * 0.5, -H * 1.1, p.r * 0.8, -H * 0.6);
      ctx.stroke();
      ctx.restore();
      break;
    }
    case 'fireball': {
      const flick = 1 + Math.sin(time * 40) * 0.12;
      ctx.fillStyle = 'rgba(255,87,34,0.45)';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 1.5 * flick, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff6d00';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffeb3b';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r * 0.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
  }
}

/** Shockwave rings, particles and floating numbers (`particles` = false: the 3D mode draws its own). */
export function drawWorldFx(ctx: Ctx, g: Game, particles = true) {
  for (const r of g.rings) {
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = Math.max(0, r.life / r.max);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(r.x, r.y, r.r, r.r * 0.45, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  if (particles) for (const p of g.particles) {
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center';
  for (const t of g.texts) {
    ctx.globalAlpha = Math.min(1, t.life * 2);
    ctx.font = `900 ${t.size}px "Baloo 2", system-ui, sans-serif`;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.8)';
    ctx.strokeText(t.text, t.x, t.y);
    ctx.fillStyle = t.color;
    ctx.fillText(t.text, t.x, t.y);
  }
  ctx.globalAlpha = 1;
}

export function renderGame(g: Game, ctx: Ctx, vw: number, vh: number, dpr: number) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawBackground(ctx, g.map, vw, vh, g.cam.x, g.time);
  drawCrashSky(ctx, g, vw, vh);

  // Screen juice: the camera kicks in a little on a KO.
  const z = g.cam.zoom * (1 + g.juice.kick);
  const sx = (Math.random() - 0.5) * g.shake;
  const sy = (Math.random() - 0.5) * g.shake;
  ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (vw / 2 - g.cam.x * z + sx), dpr * (vh / 2 - g.cam.y * z + sy));

  // Very long maps (PHYLISHIEUS's final phase): only draw who is near the screen.
  const vx0 = g.cam.x - vw / 2 / z - 400;
  const vx1 = g.cam.x + vw / 2 / z + 400;
  const cull = g.map.w > 8000;
  const seen = (x: number) => !cull || (x > vx0 && x < vx1);
  if (g.map.props) drawProps(ctx, g.map.props, g.time);
  drawCrashGround(ctx, g);
  drawPlatforms(ctx, g.map, g.time, g.glassT, g.kr ? () => drawKrakenBack(ctx, g, g.time) : undefined);
  if (g.map.warps?.length) drawWarps(ctx, g.map.warps, g.time);
  for (const s of g.iceSpikes) drawIceSpike(ctx, s);
  drawBrickWalls(ctx, g);
  drawAmidstSpikes(ctx, g);
  drawProSlashes(ctx, g);
  // King of the Hill: the zone, in the colour of whoever holds it alone.
  if (g.hill) drawHill(ctx, g.hill.x, g.hill.y, g.hill.w, g.hill.holder === null ? null : g.fighters.find((f) => f.team === g.hill!.holder)?.color ?? null, g.time);

  for (const gb of g.groundBalls) {
    if (gb.life < 1.5 && Math.floor(gb.life * 8) % 2 === 0) continue;
    drawSnowball(ctx, gb.x, gb.y - 11, 12, gb.owner.color);
  }
  for (const m of g.snowmen) if (m.alive) drawSnowman(ctx, m);
  // The Castle Gate: zombies climbing out of the ground stay hidden below it.
  const castle = g.map.deco === 'castle';
  if (castle) clipAboveGround(ctx, g.map.platforms[0].y);
  for (const c of g.cats) {
    if (!seen(c.x)) continue;
    // A frozen red guy stays on screen where it went down.
    if (c.variant === 'redguy') {
      if (c.alive || c.frozen) drawRedGuy(ctx, c);
      continue;
    }
    // Chicks, the Chicken, the little pigeon, skeletons (a pile of bones when beaten) and the dog (asleep).
    if (drawCritter(ctx, c, g.time) || drawMonster(ctx, c, g.time) || drawGadget(ctx, c, g.time) || drawToy(ctx, c, g.time) || drawTreat(ctx, c, g.time) || drawOct30Helper(ctx, c, g.time) || drawPhylHelper(ctx, c, g.time) || drawNov21Helper(ctx, c, g.time) || drawNov28Helper(ctx, c, g.time) || drawDec04Helper(ctx, c, g.time)) continue;
    if (!c.alive) continue;
    if (c.variant === 'sbsnow' || c.variant === 'fireally') {
      drawSbAlly(ctx, c, g.time);
      hpBar(ctx, c.x, c.y - c.h - 36, 34, c.hp / c.maxHp, c.owner.color);
    } else if (c.variant === 'fish' || c.variant === 'betta') drawFishMinion(ctx, c, g.time);
    else if (c.variant === 'memory') drawMemoryAlly(ctx, c);
    else if (c.variant === 'soldier') drawSoldier(ctx, c);
    else drawCat(ctx, c);
  }
  if (castle) ctx.restore();
  for (const pe of g.peels) {
    if (pe.life < 1.5 && Math.floor(pe.life * 8) % 2 === 0) continue;
    drawBanana(ctx, pe.x, pe.y - 4, 9, 0.3);
  }
  for (const po of g.potions) drawPotion(ctx, po.x, po.y, g.time);
  for (const c of g.corpses) {
    if (!seen(c.x)) continue;
    if (c.prop) drawProp(ctx, c, g.time);
    else drawCorpse(ctx, c, g.time);
  }

  // Weapon swing trails
  for (const f of g.fighters) {
    if (!f.alive || f.trail.length < 2) continue;
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 6 * f.scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(f.trail[0].x, f.trail[0].y);
    for (const p of f.trail) ctx.lineTo(p.x, p.y);
    ctx.stroke();
  }
  if (g.phy) drawPhylBack(ctx, g, g.time);
  // Humans drawn last so they stay on top.
  const order = g.fighters.filter((f) => f.alive && seen(f.x)).sort((a, b) => Number(a.human) - Number(b.human) || Number(b.boss) - Number(a.boss));
  for (const f of order) drawFighter(ctx, f, g.time);
  for (const b of g.bodies()) if (b.alive && b.burnT > 0) drawFlames(ctx, b, g.time);
  for (const b of g.bodies()) if (b.alive && b.poisonT > 0) drawPoison(ctx, b, g.time);
  drawOct30Over(ctx, g.bodies(), g.fighters, g.time);
  drawNov05Over(ctx, g.bodies(), g.time);
  drawNov12Over(ctx, g.bodies(), g.time);
  drawNov05MapFront(ctx, g, g.time);
  if (g.kr) drawKrakenFront(ctx, g, g.time);
  if (g.surv) drawSurvivalWorld(ctx, g.surv, g.time);
  if (g.ev) drawEventsWorld(ctx, g, g.time);
  if (g.phy) drawPhylWorld(ctx, g, g.time);
  drawDotWorld(ctx, g, g.time);
  drawDiwertyWorld(ctx, g, g.time);
  for (const p of g.projectiles) drawProjectile(ctx, p, g.time);
  drawWrecks(ctx, g, g.time);
  for (const f of g.fighters) if (f.alive && f.jetT > 0) drawJet(ctx, f, g.time);
  for (const b of g.bolts) drawBolt(ctx, b);
  for (const tr of g.tracers) {
    ctx.globalAlpha = Math.min(1, tr.life / 0.12);
    ctx.strokeStyle = tr.color;
    ctx.lineWidth = tr.w;
    ctx.lineCap = 'round';
    line(ctx, tr.x1, tr.y1, tr.x2, tr.y2);
  }
  ctx.globalAlpha = 1;
  // Trapped in a bubble
  for (const b of g.bodies()) if (b.alive && b.bubbleT > 0) drawBubble(ctx, b.x, b.cy, Math.max(b.w, b.h) * 0.62 + Math.sin(g.time * 6) * 2);

  drawWorldFx(ctx, g);

  // Boss health bars across the top (one per boss)
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawHud(g, ctx, vw, vh);
}

/** Everything drawn over the world on the screen: boss bars, mode boards, the kill feed, big captions and flashes. */
export function drawHud(g: Game, ctx: Ctx, vw: number, vh: number) {
  if (g.blizzard) drawBlizzard(ctx, g.blizzard, vw, vh, g.time);
  if (evOn(g.ev, 'blackout')) drawBlackout(ctx, g, vw, vh);
  if (g.ev) drawEventsHud(ctx, g.ev, vw);
  if (g.surv) {
    const s = g.surv;
    const left = s.toSpawn + g.fighters.filter((f) => f.alive && f.team === SURV_TEAM).length;
    drawSurvivalHud(ctx, s, left, vw, { wave: t('svWave', { n: s.wave }), brk: t('svBreak'), best: t('svBest', { n: Math.max(save.data.survival.best, s.cleared) }) });
  }
  if (g.inf) drawInfectionHud(ctx, g, vw);
  if (g.phy) drawPhylHud(ctx, g, vw, vh);
  drawNov05Hud(ctx, g, vw, vh);
  // Settings: Don't show bosses' health bar.
  const hideBars = !g.demo && save.data.settings.hideBossBars === true;
  if (g.ob) drawOutbreakSky(ctx, g.ob, vw, vh, hideBars ? null : g.cats.find((c) => c.alive && c.variant === 'zboss') ?? null);
  if (g.hill) {
    const h = g.hill;
    const rows = g.fighters.filter((f) => !f.cloneOf && !f.boss).map((f) => ({ name: f.name, color: f.color, s: h.score.get(f.team) ?? 0 }));
    rows.sort((a, b) => b.s - a.s);
    drawModeBoard(ctx, `👑 ${HILL.win}s`, rows.map((r) => ({ name: r.name, color: r.color, text: `${Math.floor(r.s)}`, frac: r.s / HILL.win })));
  }
  if (g.mode === 'stock') {
    const rows = g.fighters.filter((f) => !f.cloneOf && !f.boss).map((f) => ({ name: f.name, color: f.color, lives: f.lives }));
    rows.sort((a, b) => b.lives - a.lives);
    drawModeBoard(ctx, `❤️ ${STOCK_LIVES}`, rows.map((r) => ({ name: r.name, color: r.color, text: r.lives > 0 ? '❤️'.repeat(r.lives) : '💀', frac: r.lives / STOCK_LIVES })));
  }
  if (g.race) {
    const rows = [...g.race].map(([f, lvl]) => ({ name: f.name, color: f.color, lvl }));
    rows.sort((a, b) => b.lvl - a.lvl);
    drawModeBoard(ctx, `🔫 ${RACE_WEAPONS.length}`, rows.map((r) => ({ name: r.name, color: r.color, text: `${Math.min(r.lvl + 1, RACE_WEAPONS.length)}/${RACE_WEAPONS.length}`, frac: r.lvl / RACE_WEAPONS.length })));
  }
  // (On the Beach, bosses on your side that went down in the cutscene drop off the list.)
  // The Pigeon has no bar: nobody gets to see how much of its 500,000 HP is left.
  // Boss Rush only shows the boss that is up.
  // The Kraken's bar only shows once it comes up (nobody is told it is there).
  // The bosses it dragged into the sea are gone for good (no empty bar left behind).
  const hiddenKraken = (b: Fighter) => !!g.kr && (b.kraken ? g.kr.stage === 'wait' || g.kr.stage === 'drag' : g.kr.bossMode && !b.alive);
  const bars = hideBars ? [] : g.bosses.filter((b) => (b.alive || (b.team === BOSS_TEAM && !g.rush)) && !b.pigeon && !hiddenKraken(b));
  for (const [k, boss] of bars.entries()) {
    const w = Math.min(520, vw * 0.5);
    const x = vw / 2 - w / 2;
    const y = 54 + k * 26;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    roundRect(ctx, x - 4, y - 4, w + 8, 22, 8);
    ctx.fill();
    ctx.fillStyle = '#d50000';
    roundRect(ctx, x, y, w * Math.max(0, boss.hp / boss.maxHp), 14, 6);
    ctx.fill();
    ctx.font = '800 13px "Baloo 2", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    // The "." boss has hearts, not HP.
    ctx.fillText(boss.dot ? `${boss.name}  ${'❤️'.repeat(Math.max(0, Math.round(boss.hp)))}${'🖤'.repeat(Math.max(0, Math.round(boss.maxHp - boss.hp)))}` : `${boss.name}  ${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`, vw / 2, y + 12);
  }

  // The kill feed can be turned off in Settings.
  if (save.data.settings.killFeed !== false) drawFeed(g, ctx, vw, 58 + bars.length * 26 + (g.ob && !hideBars && g.cats.some((c) => c.alive && c.variant === 'zboss') ? 26 : 0));

  // Big words across the screen (the Beach and its cutscene)
  if (g.caption) {
    const c = g.caption;
    const text = t(c.key, { name: g.fighters[c.who]?.name ?? '' });
    const size = Math.round(Math.min(40, Math.max(22, vw / 22)));
    ctx.globalAlpha = Math.min(1, c.t * 3);
    ctx.font = `900 ${size}px "Baloo 2", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    const ty = 70 + bars.length * 26 + size;
    ctx.strokeText(text, vw / 2, ty, vw - 32);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(text, vw / 2, ty, vw - 32);
    ctx.globalAlpha = 1;
  }

  // Screen juice: a quick flash (white on a KO, red when a player takes a big hit), brightest at the edges.
  if (g.juice.flash > 0) {
    const grad = ctx.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.25, vw / 2, vh / 2, Math.max(vw, vh) * 0.7);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(1, g.juice.flashColor);
    ctx.globalAlpha = Math.min(0.6, g.juice.flash);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vw, vh);
    ctx.globalAlpha = 1;
  }
}

/** The kill feed down the right side: newest at the bottom, each line slides in and fades out. */
function drawFeed(g: Game, ctx: Ctx, vw: number, top: number) {
  if (!g.feed.length) return;
  const maxW = Math.max(220, vw * 0.46);
  const base = Math.round(Math.min(17, Math.max(12, vw / 55)));
  let y = top;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (const item of g.feed) {
    const victim = g.fighters[item.victim];
    if (!victim) continue;
    const killer = g.fighters[item.killer];
    // A zombie's line just says which zombie (they all belong to the hidden horde).
    const kName = killer ? (item.kh ? helperName(item.kh, killer.horde ? '' : killer.name) : killer.name) : '';
    const parts = feedParts(item.kind, !!killer, item.n, kName, item.vh ? helperName(item.vh, victim.name) : victim.name);
    const style = FEED_STYLE[item.kind];
    const age = FEED_LIFE - item.t;
    // Shrink long lines to fit.
    let size = base;
    const font = (w: number) => `${w} ${size}px "Baloo 2", system-ui, sans-serif`;
    const widthOf = () =>
      parts.reduce((sum, p) => {
        ctx.font = font(p.who ? 900 : 700);
        return sum + ctx.measureText(p.text).width;
      }, 0);
    let tw = widthOf();
    while (tw > maxW - 24 && size > 9) {
      size--;
      tw = widthOf();
    }
    const lh = size + 12;
    const slide = Math.max(0, 1 - age / 0.18);
    const x = vw - 12 - tw - 20 + slide * (tw + 40);
    ctx.globalAlpha = Math.min(1, item.t / 0.6);
    // A cat's line is pink and cute; chicks, the Chicken, fish, the dog... have their own colours.
    ctx.fillStyle = style ? style.bg : 'rgba(0,0,0,0.62)';
    roundRect(ctx, x, y, tw + 20, lh, lh / 2);
    ctx.fill();
    if (style?.border) {
      ctx.strokeStyle = style.border;
      ctx.lineWidth = 2;
      roundRect(ctx, x, y, tw + 20, lh, lh / 2);
      ctx.stroke();
    }
    // A little pop when it arrives.
    if (age < 0.3) {
      ctx.strokeStyle = `rgba(255,235,59,${1 - age / 0.3})`;
      ctx.lineWidth = 3;
      roundRect(ctx, x, y, tw + 20, lh, lh / 2);
      ctx.stroke();
    }
    let px = x + 10;
    for (const p of parts) {
      ctx.font = font(p.who ? 900 : 700);
      const who = p.who === 'k' ? killer : p.who === 'v' ? victim : null;
      if (who) {
        ctx.lineWidth = 3;
        // Dark colours (the Boss, Buffalo) get a light outline so the name still shows.
        ctx.strokeStyle = isDark(who.color) ? 'rgba(255,255,255,0.9)' : 'rgba(0,0,0,0.9)';
        ctx.strokeText(p.text, px, y + lh / 2 + 1);
      }
      ctx.fillStyle = who ? who.color : style ? style.text : '#ffffff';
      ctx.fillText(p.text, px, y + lh / 2 + 1);
      px += ctx.measureText(p.text).width;
    }
    y += lh + 5;
  }
  ctx.globalAlpha = 1;
  ctx.textBaseline = 'alphabetic';
}

function isDark(hex: string): boolean {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return false;
  const n = parseInt(m[1], 16);
  return ((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 < 90;
}

/** The secret bosses' heads: an ice crown, a gold crown with a seaweed beard, antlers and leaves. */
function drawSecretHead(ctx: Ctx, f: Fighter, hx: number, hy: number, s: number, time: number) {
  const d = f.facing;
  if (f.secret === 'queen') {
    ctx.fillStyle = '#e1f5fe';
    ctx.strokeStyle = '#4fc3f7';
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(hx - 10 * s, hy - 8 * s);
    for (let k = 0; k <= 4; k++) {
      const px = hx - 10 * s + k * 5 * s;
      ctx.lineTo(px, hy - (k % 2 ? 16 : 22) * s);
      ctx.lineTo(px + 2.5 * s, hy - 10 * s);
    }
    ctx.lineTo(hx + 10 * s, hy - 8 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Long icy hair down the back
    ctx.strokeStyle = 'rgba(225,245,254,0.9)';
    ctx.lineWidth = 3 * s;
    for (const k of [0, 1, 2]) {
      ctx.beginPath();
      ctx.moveTo(hx - d * 8 * s, hy - 6 * s + k * 3 * s);
      ctx.quadraticCurveTo(hx - d * 16 * s, hy + 10 * s, hx - d * (12 + k * 3) * s, hy + (24 + Math.sin(time * 3 + k) * 2) * s);
      ctx.stroke();
    }
    // Sparkles
    ctx.fillStyle = `rgba(255,255,255,${0.5 + 0.5 * Math.sin(time * 6)})`;
    ctx.fillRect(hx + 12 * s, hy - 26 * s, 2 * s, 2 * s);
    ctx.fillRect(hx - 15 * s, hy - 20 * s, 2 * s, 2 * s);
  } else if (f.secret === 'tide') {
    ctx.fillStyle = '#ffca28';
    ctx.strokeStyle = '#ff8f00';
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.moveTo(hx - 10 * s, hy - 9 * s);
    ctx.lineTo(hx - 11 * s, hy - 20 * s);
    ctx.lineTo(hx - 5 * s, hy - 14 * s);
    ctx.lineTo(hx, hy - 23 * s);
    ctx.lineTo(hx + 5 * s, hy - 14 * s);
    ctx.lineTo(hx + 11 * s, hy - 20 * s);
    ctx.lineTo(hx + 10 * s, hy - 9 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Seaweed beard
    ctx.strokeStyle = '#2e7d32';
    ctx.lineWidth = 2.2 * s;
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.moveTo(hx + k * 3 * s, hy + 6 * s);
      ctx.quadraticCurveTo(hx + k * 3 * s + Math.sin(time * 4 + k) * 4 * s, hy + 14 * s, hx + k * 2 * s, hy + (22 + Math.abs(k)) * s);
      ctx.stroke();
    }
  } else if (f.secret === 'guardian') {
    // Wooden antlers and a crown of leaves, glowing green eyes
    ctx.strokeStyle = '#5d4037';
    ctx.lineWidth = 2.5 * s;
    for (const k of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(hx + k * 6 * s, hy - 9 * s);
      ctx.lineTo(hx + k * 12 * s, hy - 24 * s);
      ctx.moveTo(hx + k * 9 * s, hy - 16 * s);
      ctx.lineTo(hx + k * 17 * s, hy - 19 * s);
      ctx.moveTo(hx + k * 11 * s, hy - 21 * s);
      ctx.lineTo(hx + k * 8 * s, hy - 29 * s);
      ctx.stroke();
    }
    ctx.fillStyle = '#8bc34a';
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      ctx.ellipse(hx + k * 4.5 * s, hy - 10 * s, 4 * s, 2 * s, k * 0.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ccff90';
    ctx.shadowColor = '#76ff03';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(hx + d * 4 * s, hy - 2 * s, 2.6 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

/** The Tide King's Water Jet: a wobbly beam of water. */
function drawJet(ctx: Ctx, f: Fighter, time: number) {
  const sh = f.shoulder();
  const a = f.angles[0];
  const len = 950;
  ctx.save();
  ctx.translate(sh.x, sh.y);
  ctx.rotate(a);
  const w = 22 + Math.sin(time * 40) * 4;
  const g = ctx.createLinearGradient(0, 0, len, 0);
  g.addColorStop(0, 'rgba(129,212,250,0.95)');
  g.addColorStop(1, 'rgba(129,212,250,0.1)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(40, -w / 2);
  ctx.lineTo(len, -w);
  ctx.lineTo(len, w);
  ctx.lineTo(40, w / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 3;
  for (let k = 0; k < 6; k++) {
    const x0 = ((time * 1400 + k * 170) % (len - 60)) + 60;
    line(ctx, x0, Math.sin(k + time * 30) * 6, x0 + 50, Math.sin(k + time * 30) * 6);
  }
  ctx.restore();
}

/** The Blizzard: a flashing warning first, then snow blowing across the whole screen. */
function drawBlizzard(ctx: Ctx, bz: { warn: number; t: number }, vw: number, vh: number, time: number) {
  if (bz.warn > 0) {
    ctx.fillStyle = `rgba(179,229,252,${0.12 + 0.12 * Math.sin(time * 18)})`;
    ctx.fillRect(0, 0, vw, vh);
    return;
  }
  const fade = Math.min(1, bz.t * 2);
  ctx.fillStyle = `rgba(225,245,254,${0.28 * fade})`;
  ctx.fillRect(0, 0, vw, vh);
  ctx.strokeStyle = `rgba(255,255,255,${0.8 * fade})`;
  ctx.lineWidth = 2;
  for (let i = 0; i < 90; i++) {
    const x = ((hash(i) * vw - time * (700 + hash(i + 3) * 500)) % vw + vw) % vw;
    const y = ((hash(i + 11) * vh + time * (160 + hash(i + 5) * 120)) % vh + vh) % vh;
    line(ctx, x, y, x + 26, y - 7);
  }
}
