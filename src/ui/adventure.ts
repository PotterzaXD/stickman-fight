import { t, type Key } from '../i18n';
import { jingle, playMusic } from '../music';
import { save } from '../save';
import { sfx } from '../sfx';
import { confirmBox, h } from './dom';
import { go, register } from './router';

/*
 * Stick Adventure (Other fun modes, December 6): a turn-based paper adventure. The camera never moves (like a paper
 * theatre). You wake up in Tutorial Dave's room, he shouts at you to get out, shows you how to dash, gives you a
 * Wooden Stick and takes out a dummy. Then the first battle: Stick button (top left), pick the dummy, hold Space
 * (or hold the screen) and let go: 1 damage, or 2 if you let go on the green. The dummy has 2 HP. Then: W.I.P.
 */

const W = 1280;
const H = 720;
const FLOOR = 560;
/** The green part of the power bar. */
const GREEN = [0.7, 0.9];

type Ctx = CanvasRenderingContext2D;
type Scene =
  | { k: 'wake' }
  | { k: 'talk'; lines: Key[]; i: number; then: () => void }
  | { k: 'dash' }
  | { k: 'item' }
  | { k: 'flash'; t: number; then: () => void }
  | { k: 'menu' }
  | { k: 'target' }
  | { k: 'hold' }
  | { k: 'swing'; t: number; dmg: number }
  | { k: 'dummyTurn'; t: number }
  | { k: 'won'; t: number }
  | { k: 'wip' };

interface Paper {
  x: number;
  /** Which way it faces (1 right, -1 left) and the paper flip between them. */
  dir: number;
  flip: number;
}

register('adventure', (root) => {
  playMusic('adventure');
  const canvas = h('canvas', { class: 'adv-canvas' }) as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  const stickBtn = h('button', { class: 'adv-stick hidden' }, `🪵 ${t('adv.stick')}`);
  const backBtn = h('button', { class: 'adv-back', title: t('leave') }, '✕');
  const leftBtn = h('button', { class: 'adv-pad adv-left hidden' }, '◀');
  const rightBtn = h('button', { class: 'adv-pad adv-right hidden' }, '▶');
  const dashBtn = h('button', { class: 'adv-dash hidden' }, t('adv.dash'));
  const wipBtn = h('button', { class: 'btn primary big adv-wip-btn hidden', onclick: () => go('funModes') }, `← ${t('back')}`);
  const wrap = h('div', { class: 'adv-wrap' }, canvas, stickBtn, backBtn, leftBtn, rightBtn, dashBtn, wipBtn);
  root.append(wrap);

  let dead = false;
  let raf = 0;
  let time = 0;
  let fade = 1;
  let scene: Scene = { k: 'wake' };
  let standUp = 0;
  const you: Paper & { vx: number; dashT: number; stick: boolean } = { x: 290, dir: 1, flip: 1, vx: 0, dashT: 0, stick: false };
  const dave: Paper & { shake: number } = { x: 900, dir: -1, flip: -1, shake: 0 };
  let dummyOut = 0;
  let dummyHp = 2;
  let dummyWobble = 0;
  let power = 0;
  let powerDir = 1;
  let holding = false;
  let pops: { x: number; y: number; text: string; color: string; t: number }[] = [];
  let help: Key | null = null;
  let flashA = 0;
  let inBattle = false;
  const keys = new Set<string>();
  let moveL = false;
  let moveR = false;

  const show = (el: HTMLElement, on: boolean) => el.classList.toggle('hidden', !on);
  const talk = (lines: Key[], then: () => void) => (scene = { k: 'talk', lines, i: 0, then });
  const flashTo = (then: () => void) => {
    scene = { k: 'flash', t: 0, then };
    sfx.transition();
  };

  const startBattle = () => {
    inBattle = true;
    you.x = 330;
    you.dir = 1;
    you.flip = 1;
    you.stick = true;
    show(leftBtn, false);
    show(rightBtn, false);
    show(dashBtn, false);
    toMenu();
  };
  const toMenu = () => {
    scene = { k: 'menu' };
    help = 'adv.pickStick';
    show(stickBtn, true);
    stickBtn.classList.add('pulse');
  };
  const pickStick = () => {
    if (scene.k !== 'menu') return;
    sfx.click();
    stickBtn.classList.remove('pulse');
    show(stickBtn, false);
    scene = { k: 'target' };
    help = 'adv.choose';
  };
  stickBtn.addEventListener('click', pickStick);
  const pickTarget = () => {
    if (scene.k !== 'target') return;
    sfx.click();
    scene = { k: 'hold' };
    help = 'adv.hold';
    power = 0;
    powerDir = 1;
    holding = false;
  };
  const release = () => {
    if (scene.k !== 'hold' || !holding) return;
    holding = false;
    const dmg = power >= GREEN[0] && power <= GREEN[1] ? 2 : 1;
    scene = { k: 'swing', t: 0, dmg };
    help = null;
  };

  const advance = () => {
    if (scene.k === 'wake') {
      if (fade > 0.3) return;
      talk(['adv.d1', 'adv.d2', 'adv.d3'], () => {
        scene = { k: 'dash' };
        help = 'adv.dashNow';
        show(leftBtn, true);
        show(rightBtn, true);
        show(dashBtn, true);
      });
      sfx.click();
    } else if (scene.k === 'talk') {
      sfx.click();
      if (++scene.i >= scene.lines.length) scene.then();
    } else if (scene.k === 'item') {
      sfx.click();
      talk(['adv.d5'], () => {
        dummyOut = 0.001;
        flashTo(startBattle);
      });
    } else if (scene.k === 'target') pickTarget();
  };

  const dash = () => {
    if (scene.k !== 'dash' || you.dashT > 0) return;
    you.dashT = 0.28;
    sfx.slash();
    setTimeout(() => {
      if (dead || scene.k !== 'dash') return;
      help = null;
      show(leftBtn, false);
      show(rightBtn, false);
      show(dashBtn, false);
      dave.shake = 0;
      talk(['adv.d4'], () => {
        you.stick = true;
        scene = { k: 'item' };
        sfx.achievement();
      });
    }, 700);
  };
  dashBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    dash();
  });
  const pad = (btn: HTMLElement, set: (v: boolean) => void) => {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      set(true);
    });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) btn.addEventListener(ev, () => set(false));
  };
  pad(leftBtn, (v) => (moveL = v));
  pad(rightBtn, (v) => (moveR = v));

  const leave = async () => {
    if (scene.k === 'wip') return go('funModes');
    if (await confirmBox(t('adv.leaveQ'), t('yes'), t('no'))) go('funModes');
  };
  backBtn.addEventListener('click', () => void leave());

  // Where a click lands on the 1280 x 720 stage.
  const toStage = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const s = Math.min(r.width / W, r.height / H);
    return { x: (e.clientX - r.left - (r.width - W * s) / 2) / s, y: (e.clientY - r.top - (r.height - H * s) / 2) / s };
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (scene.k === 'hold') {
      holding = true;
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (scene.k === 'target') {
      const p = toStage(e);
      if (Math.abs(p.x - 900) < 140 && p.y > 250 && p.y < FLOOR + 30) pickTarget();
      return;
    }
    advance();
  });
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  const onKey = (e: KeyboardEvent) => {
    const down = e.type === 'keydown';
    if (down && e.code === 'Escape') {
      e.preventDefault();
      void leave();
      return;
    }
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    if (down) keys.add(e.code);
    else keys.delete(e.code);
    if (down && (e.code === 'ShiftLeft' || e.code === 'ShiftRight')) dash();
    if (e.code === 'Space' || e.code === 'Enter') {
      if (scene.k === 'hold') {
        if (down) holding = true;
        else release();
      } else if (down && !e.repeat) {
        if (scene.k === 'menu' && e.code === 'Enter') pickStick();
        else advance();
      }
    }
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);

  const update = (dt: number) => {
    time += dt;
    if (scene.k !== 'flash') fade = Math.max(0, fade - dt * 0.8);
    if (scene.k === 'wake' || standUp < 1) standUp = scene.k === 'wake' ? 0 : Math.min(1, standUp + dt * 2.5);
    if (scene.k === 'talk' && !inBattle) dave.shake = 1;
    // Walking and dashing in the room.
    if (scene.k === 'dash') {
      const l = moveL || keys.has('KeyA') || keys.has('ArrowLeft');
      const r = moveR || keys.has('KeyD') || keys.has('ArrowRight');
      const want = (r ? 1 : 0) - (l ? 1 : 0);
      you.vx = want * 260;
      if (want) you.dir = want;
    } else you.vx = 0;
    if (you.dashT > 0) {
      you.dashT -= dt;
      you.vx = you.dir * 1500;
    }
    you.x = Math.max(120, Math.min(dave.x - 110, you.x + you.vx * dt));
    for (const p of [you, dave]) p.flip += (p.dir - p.flip) * Math.min(1, dt * 12);
    if (dave.shake > 0 && scene.k !== 'talk') dave.shake = Math.max(0, dave.shake - dt * 2);
    if (dummyOut > 0) dummyOut = Math.min(1, dummyOut + dt * 3);
    dummyWobble *= Math.pow(0.02, dt);
    if (scene.k === 'flash') {
      scene.t += dt;
      flashA = scene.t < 0.4 ? scene.t / 0.4 : Math.max(0, 1 - (scene.t - 0.7) / 0.4);
      if (scene.t >= 0.55 && scene.t - dt < 0.55) scene.then();
    } else if (flashA > 0) flashA = Math.max(0, flashA - dt * 2.5);
    if (scene.k === 'hold' && holding) {
      power += powerDir * dt * 0.9;
      if (power >= 1) {
        power = 1;
        powerDir = -1;
      } else if (power <= 0) {
        power = 0;
        powerDir = 1;
      }
    }
    if (scene.k === 'swing') {
      const before = scene.t;
      scene.t += dt;
      // Step up to the dummy, swing, step back.
      you.x = scene.t < 0.35 ? 330 + (760 - 330) * (scene.t / 0.35) : scene.t < 0.9 ? 760 : Math.max(330, 760 - (scene.t - 0.9) * 1400);
      if (before < 0.5 && scene.t >= 0.5) {
        dummyHp = Math.max(0, dummyHp - scene.dmg);
        dummyWobble = 1;
        sfx.hit();
        pops.push({ x: 900, y: 300, text: scene.dmg === 2 ? `${t('adv.hit2')}!` : t('adv.hit1'), color: scene.dmg === 2 ? '#2e7d32' : '#c62828', t: 0 });
      }
      if (scene.t >= 1.3) {
        if (dummyHp <= 0) {
          scene = { k: 'won', t: 0 };
          jingle('victory');
          save.update((d) => (d.adventure.tutorial = true));
        } else scene = { k: 'dummyTurn', t: 0 };
      }
    } else if (scene.k === 'dummyTurn') {
      scene.t += dt;
      if (scene.t > 1.8) {
        toMenu();
        pops.push({ x: W / 2, y: 240, text: t('adv.yourTurn'), color: '#1565c0', t: 0 });
      }
    } else if (scene.k === 'won') {
      scene.t += dt;
      if (scene.t > 2.6 && scene.t - dt <= 2.6)
        flashTo(() => {
          scene = { k: 'wip' };
          show(wipBtn, true);
          playMusic('adventure');
        });
    }
    for (const p of pops) p.t += dt;
    pops = pops.filter((p) => p.t < 1.6);
  };

  // ---------- drawing ----------

  const draw = () => {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    if (canvas.width !== Math.round(r.width * dpr) || canvas.height !== Math.round(r.height * dpr)) {
      canvas.width = Math.round(r.width * dpr);
      canvas.height = Math.round(r.height * dpr);
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#1a1209';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const s = Math.min(canvas.width / W, canvas.height / H);
    ctx.setTransform(s, 0, 0, s, (canvas.width - W * s) / 2, (canvas.height - H * s) / 2);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.clip();
    if (scene.k === 'wip') drawWip(ctx, time);
    else if (inBattle) drawBattle();
    else drawRoom();
    for (const p of pops) {
      const k = p.t / 1.6;
      ctx.globalAlpha = Math.min(1, 2 - k * 2);
      paperText(ctx, p.text, p.x, p.y - k * 60, 40, p.color);
      ctx.globalAlpha = 1;
    }
    if (help && scene.k !== 'talk' && scene.k !== 'wip') paperText(ctx, t(help), W / 2, 110, 30, '#3e2723');
    if (scene.k === 'talk') {
      const who = scene.lines[scene.i] === 'adv.wake' ? null : t('adv.dave');
      dialog(ctx, who, t(scene.lines[scene.i]), time);
    }
    if (scene.k === 'wake' && fade < 0.3) dialog(ctx, null, t('adv.wake'), time);
    if (scene.k === 'item') itemBox(ctx, t('adv.gotStick'), time);
    if (scene.k === 'won') paperText(ctx, t('adv.win'), W / 2, 200, 56, '#f9a825');
    const black = Math.max(fade, flashA);
    if (black > 0) {
      ctx.fillStyle = `rgba(0,0,0,${black})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  };

  const drawRoom = () => {
    // Wallpaper and floor, cut from paper.
    ctx.fillStyle = '#ffe0b2';
    ctx.fillRect(0, 0, W, FLOOR);
    for (let x = 0; x < W; x += 80) {
      ctx.fillStyle = 'rgba(255,152,0,0.18)';
      ctx.fillRect(x, 0, 36, FLOOR);
    }
    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(0, FLOOR, W, H - FLOOR);
    ctx.strokeStyle = 'rgba(62,39,35,0.35)';
    ctx.lineWidth = 3;
    for (let x = -40; x < W; x += 120) {
      ctx.beginPath();
      ctx.moveTo(x, FLOOR);
      ctx.lineTo(x + 60, H);
      ctx.stroke();
    }
    paperRect(ctx, 0, FLOOR - 14, W, 18, '#6d4c41');
    // Window with the morning sky
    paperRect(ctx, 520, 130, 220, 170, '#81d4fa');
    ctx.fillStyle = '#fff59d';
    ctx.beginPath();
    ctx.arc(690, 175, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    for (const [cx, cy] of [[575, 210], [640, 250]]) {
      ctx.beginPath();
      ctx.arc(cx, cy, 18, 0, Math.PI * 2);
      ctx.arc(cx + 22, cy - 6, 22, 0, Math.PI * 2);
      ctx.arc(cx + 44, cy, 16, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#5d4037';
    ctx.lineWidth = 8;
    ctx.strokeRect(520, 130, 220, 170);
    ctx.beginPath();
    ctx.moveTo(630, 130);
    ctx.lineTo(630, 300);
    ctx.moveTo(520, 215);
    ctx.lineTo(740, 215);
    ctx.stroke();
    // Dave's poster: "DAVE'S ROOM. KEEP OUT"
    ctx.save();
    ctx.translate(880, 210);
    ctx.rotate(0.05);
    paperRect(ctx, -90, -70, 180, 130, '#ef5350');
    paperText(ctx, "DAVE'S", 0, -25, 30, '#ffffff', false);
    paperText(ctx, 'ROOM', 0, 10, 30, '#ffffff', false);
    paperText(ctx, 'KEEP OUT!', 0, 44, 18, '#ffeb3b', false);
    ctx.restore();
    // The door (on the right)
    paperRect(ctx, 1110, 250, 130, FLOOR - 250, '#a1887f');
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.arc(1130, 410, 9, 0, Math.PI * 2);
    ctx.fill();
    // The bed (on the left)
    paperRect(ctx, 60, 440, 330, 90, '#5c6bc0');
    paperRect(ctx, 60, 380, 40, 150, '#6d4c41');
    paperRect(ctx, 370, 420, 30, 110, '#6d4c41');
    paperRect(ctx, 100, 420, 90, 40, '#ffffff');
    // A little rug and a lamp
    ctx.fillStyle = '#ab47bc';
    ctx.beginPath();
    ctx.ellipse(700, FLOOR + 70, 170, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    paperRect(ctx, 1010, 420, 14, 140, '#424242');
    ctx.fillStyle = '#fff176';
    ctx.beginPath();
    ctx.moveTo(985, 425);
    ctx.lineTo(1049, 425);
    ctx.lineTo(1032, 380);
    ctx.lineTo(1002, 380);
    ctx.closePath();
    ctx.fill();
    // You: lying in bed at first, then you get up.
    if (scene.k === 'wake' || standUp < 1) {
      const k = scene.k === 'wake' ? 0 : standUp;
      ctx.save();
      ctx.translate(230 + k * 60, 440 + k * (FLOOR - 440));
      ctx.rotate((-Math.PI / 2) * (1 - k));
      stickman(ctx, 0, 0, 1, { flip: 1, color: '#212121', t: time, pose: 'stand', eyesClosed: scene.k === 'wake' && time % 3 < 2.6 });
      ctx.restore();
      if (scene.k === 'wake') paperText(ctx, 'Z z z', 150, 370 - (time * 20) % 30, 26, '#5c6bc0');
    } else stickman(ctx, you.x, FLOOR, 1, { flip: you.flip, color: '#212121', t: time, pose: you.vx ? 'walk' : 'stand', dash: you.dashT > 0, stick: you.stick });
    // Tutorial Dave
    const sh = dave.shake * Math.sin(time * 60) * 5;
    stickman(ctx, dave.x + sh, FLOOR, 1.05, { flip: dave.flip, color: '#212121', shirt: '#ff7043', cap: '#1e88e5', angry: dave.shake > 0.3, t: time, pose: scene.k === 'talk' ? 'shout' : 'stand' });
    if (dave.shake > 0.3) paperText(ctx, '!!', dave.x + 10, FLOOR - 205, 40, '#d50000');
    if (scene.k === 'flash' && dummyOut > 0) dummy(ctx, 1000, FLOOR, dummyOut, 0, 2, false, time);
  };

  const drawBattle = () => {
    // A paper theatre: curtains, a wooden stage, spotlights.
    const g = ctx.createLinearGradient(0, 0, 0, FLOOR);
    g.addColorStop(0, '#283593');
    g.addColorStop(1, '#5c6bc0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, FLOOR);
    for (let i = 0; i < 14; i++) {
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.beginPath();
      ctx.arc((i * 97) % W, 60 + ((i * 53) % 260), 2 + (i % 3), 0, Math.PI * 2);
      ctx.fill();
    }
    // Paper hills
    for (const [x, rr, c] of [[200, 260, '#43a047'], [700, 320, '#66bb6a'], [1150, 240, '#388e3c']] as [number, number, string][]) {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(x, FLOOR + 40, rr, Math.PI, 0);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.stroke();
    }
    paperRect(ctx, 0, FLOOR, W, H - FLOOR, '#a1887f');
    ctx.strokeStyle = 'rgba(62,39,35,0.4)';
    ctx.lineWidth = 3;
    for (let x = 0; x < W; x += 140) {
      ctx.beginPath();
      ctx.moveTo(x, FLOOR);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    // Curtains
    for (const side of [0, 1]) {
      ctx.fillStyle = '#b71c1c';
      ctx.beginPath();
      const x0 = side ? W : 0;
      const d = side ? -1 : 1;
      ctx.moveTo(x0, 0);
      ctx.lineTo(x0 + d * 150, 0);
      ctx.quadraticCurveTo(x0 + d * 70, 300, x0 + d * 110, H);
      ctx.lineTo(x0, H);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.25)';
      ctx.lineWidth = 4;
      for (let k = 1; k < 4; k++) {
        ctx.beginPath();
        ctx.moveTo(x0 + d * k * 35, 0);
        ctx.quadraticCurveTo(x0 + d * k * 20, 300, x0 + d * k * 28, H);
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#c62828';
    ctx.fillRect(0, 0, W, 40);
    for (let x = 0; x < W; x += 60) {
      ctx.beginPath();
      ctx.arc(x + 30, 40, 30, 0, Math.PI);
      ctx.fill();
    }
    // Spotlights
    ctx.fillStyle = 'rgba(255,255,200,0.12)';
    for (const x of [330, 900]) {
      ctx.beginPath();
      ctx.moveTo(x - 30, 0);
      ctx.lineTo(x + 30, 0);
      ctx.lineTo(x + 150, FLOOR + 30);
      ctx.lineTo(x - 150, FLOOR + 30);
      ctx.closePath();
      ctx.fill();
    }
    // Fighters
    const swing = scene.k === 'swing' ? scene.t : -1;
    const pose = swing >= 0 && swing < 0.35 ? 'walk' : swing >= 0.35 && swing < 0.9 ? 'swing' : 'stand';
    stickman(ctx, you.x, FLOOR, 1.1, { flip: 1, color: '#212121', t: time, pose, stick: true, swingK: swing >= 0.35 ? Math.min(1, (swing - 0.35) / 0.2) : 0, ready: scene.k === 'hold' });
    if (scene.k !== 'won' || Math.sin(time * 30) > -0.3 || scene.t < 0.8) dummy(ctx, 900, FLOOR, scene.k === 'won' ? Math.max(0, 1 - scene.t) : 1, dummyWobble, dummyHp, scene.k === 'target', time);
    // HP cards
    hpCard(ctx, 230, 600, t('adv.you'), 10, 10, '#1565c0');
    hpCard(ctx, 800, 600, t('adv.dummy'), dummyHp, 2, '#8d6e63');
    if (scene.k === 'target') {
      const bob = Math.sin(time * 6) * 10;
      ctx.fillStyle = '#ffeb3b';
      ctx.strokeStyle = '#3e2723';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(900, 230 + bob);
      ctx.lineTo(875, 190 + bob);
      ctx.lineTo(925, 190 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    if (scene.k === 'hold') powerBar(ctx, you.x, FLOOR - 330, power, holding, time);
    if (scene.k === 'dummyTurn') paperText(ctx, t('adv.dummyTurn'), W / 2, 200, 34, '#ffffff');
  };

  let last = performance.now();
  const frame = (now: number) => {
    if (dead) return;
    raf = requestAnimationFrame(frame);
    update(Math.min(0.05, (now - last) / 1000));
    last = now;
    draw();
  };
  raf = requestAnimationFrame(frame);

  return () => {
    dead = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
  };
});

// ---------- paper pieces ----------

/** A paper rectangle: a white cut edge and a soft shadow. */
function paperRect(ctx: Ctx, x: number, y: number, w: number, h: number, fill: string) {
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.fillRect(x + 5, y + 6, w, h);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 4, y - 4, w + 8, h + 8);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
}

function paperText(ctx: Ctx, text: string, x: number, y: number, size: number, color: string, outline = true) {
  ctx.font = `900 ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (outline) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.28;
    ctx.strokeStyle = '#ffffff';
    ctx.strokeText(text, x, y);
  }
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function wrapText(ctx: Ctx, text: string, maxW: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  // Thai has no spaces: cut long lines by characters.
  return lines.flatMap((l) => {
    if (ctx.measureText(l).width <= maxW) return [l];
    const out: string[] = [];
    let cur = '';
    for (const ch of Array.from(l)) {
      if (ctx.measureText(cur + ch).width > maxW && cur) {
        out.push(cur);
        cur = ch;
      } else cur += ch;
    }
    if (cur) out.push(cur);
    return out;
  });
}

/** The dialogue box at the bottom (a paper note with the speaker's name tag). */
function dialog(ctx: Ctx, who: string | null, text: string, time: number) {
  const x = 140;
  const y = 44;
  const w = W - 280;
  const hh = 190;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.roundRect(x + 6, y + 8, w, hh, 22);
  ctx.fill();
  ctx.fillStyle = '#fffdf5';
  ctx.strokeStyle = '#3e2723';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, hh, 22);
  ctx.fill();
  ctx.stroke();
  if (who) {
    ctx.fillStyle = '#ff7043';
    ctx.beginPath();
    ctx.roundRect(x + 30, y - 26, ctx.measureText(who).width + 80, 46, 14);
    ctx.fill();
    ctx.stroke();
    ctx.font = '900 26px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(who, x + 50, y - 3);
  }
  ctx.font = `800 ${who ? 34 : 30}px system-ui, sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#3e2723';
  wrapText(ctx, text, w - 80)
    .slice(0, 3)
    .forEach((l, i) => ctx.fillText(l, x + 40, y + 36 + i * 44));
  // The "next" arrow
  const bob = Math.sin(time * 6) * 4;
  ctx.fillStyle = '#ff7043';
  ctx.beginPath();
  ctx.moveTo(x + w - 50, y + hh - 40 + bob);
  ctx.lineTo(x + w - 30, y + hh - 40 + bob);
  ctx.lineTo(x + w - 40, y + hh - 26 + bob);
  ctx.closePath();
  ctx.fill();
  ctx.font = '600 16px system-ui, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = '#8d6e63';
  ctx.fillText(t('adv.tap'), x + w - 64, y + hh - 42);
}

function itemBox(ctx: Ctx, text: string, time: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(0, 0, W, H);
  const spin = time * 1.2;
  ctx.save();
  ctx.translate(W / 2, 290);
  for (let i = 0; i < 12; i++) {
    ctx.rotate(Math.PI / 6);
    ctx.fillStyle = i % 2 ? 'rgba(255,235,59,0.35)' : 'rgba(255,255,255,0.2)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(spin) * 260, -40);
    ctx.lineTo(Math.cos(spin) * 260, 40);
    ctx.closePath();
    ctx.fill();
  }
  ctx.rotate(-0.6 + Math.sin(time * 2) * 0.1);
  woodenStick(ctx, 2);
  ctx.restore();
  paperText(ctx, text, W / 2, 470, 48, '#f9a825');
  paperText(ctx, t('adv.tap'), W / 2, 540, 22, '#5d4037');
}

/** The Wooden Stick, drawn along +x from the hand. */
function woodenStick(ctx: Ctx, s: number) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 16 * s;
  ctx.beginPath();
  ctx.moveTo(-50 * s, 0);
  ctx.lineTo(50 * s, 0);
  ctx.stroke();
  ctx.strokeStyle = '#8d5524';
  ctx.lineWidth = 9 * s;
  ctx.stroke();
  ctx.strokeStyle = '#5d3a1a';
  ctx.lineWidth = 2 * s;
  ctx.beginPath();
  ctx.moveTo(-30 * s, -2 * s);
  ctx.lineTo(10 * s, -2 * s);
  ctx.moveTo(20 * s, 2 * s);
  ctx.lineTo(40 * s, 2 * s);
  ctx.stroke();
  // A little twig
  ctx.strokeStyle = '#8d5524';
  ctx.lineWidth = 4 * s;
  ctx.beginPath();
  ctx.moveTo(15 * s, -2 * s);
  ctx.lineTo(25 * s, -14 * s);
  ctx.stroke();
}

interface StickOpts {
  flip: number;
  color: string;
  t: number;
  pose: 'stand' | 'walk' | 'shout' | 'swing';
  shirt?: string;
  cap?: string;
  angry?: boolean;
  eyesClosed?: boolean;
  dash?: boolean;
  stick?: boolean;
  swingK?: number;
  ready?: boolean;
}

/** A paper stickman standing on (x, y). flip squashes it sideways when it turns, like a paper cut-out. */
function stickman(ctx: Ctx, x: number, y: number, sc: number, o: StickOpts) {
  ctx.save();
  ctx.translate(x, y);
  // Shadow on the floor
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 40 * sc, 8 * sc, 0, 0, Math.PI * 2);
  ctx.fill();
  const bob = o.pose === 'walk' ? Math.abs(Math.sin(o.t * 12)) * 4 : Math.sin(o.t * 2) * 1.5;
  ctx.translate(0, -bob);
  ctx.scale(sc * (Math.abs(o.flip) < 0.15 ? 0.15 * Math.sign(o.flip || 1) : o.flip), sc);
  if (o.dash) {
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 5;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-50 - i * 10, -40 - i * 25);
      ctx.lineTo(-130 - i * 20, -40 - i * 25);
      ctx.stroke();
    }
  }
  const sw = o.pose === 'walk' ? Math.sin(o.t * 12) * 0.6 : 0;
  const hip = { x: 0, y: -70 };
  const neck = { x: 0, y: -135 };
  const legs = [
    [hip.x + Math.sin(sw) * 40, 0],
    [hip.x - Math.sin(sw) * 40, 0],
  ];
  const shout = o.pose === 'shout';
  const swingA = o.pose === 'swing' ? -1.8 + (o.swingK ?? 0) * 2.6 : o.ready ? -2.2 : null;
  const hand = swingA !== null ? { x: Math.cos(swingA) * 55, y: neck.y + 10 + Math.sin(swingA) * 55 } : shout ? { x: 40, y: neck.y - 40 } : { x: 28 + sw * 10, y: neck.y + 55 };
  const hand2 = shout ? { x: -30, y: neck.y - 40 } : { x: -26 - sw * 10, y: neck.y + 55 };
  const line = (pts: { x: number; y: number }[] | number[][], w: number, c: string) => {
    ctx.strokeStyle = c;
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, i) => {
      const [px, py] = Array.isArray(p) ? p : [p.x, p.y];
      if (i) ctx.lineTo(px, py);
      else ctx.moveTo(px, py);
    });
    ctx.stroke();
  };
  // The paper cut: a white edge all around first, then the black stick figure.
  for (const [w, c] of [[22, '#ffffff'], [10, o.color]] as [number, string][]) {
    line([[legs[0][0], legs[0][1]], [hip.x, hip.y], [legs[1][0], legs[1][1]]], w, c);
    line([hip, neck], w, c);
    line([hand2, { x: 0, y: neck.y + 8 }, hand], w, c);
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(0, neck.y - 30, 30 + (w - 10) / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  if (o.shirt) {
    ctx.fillStyle = o.shirt;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(-18, neck.y + 2, 36, 64, 8);
    ctx.fill();
    ctx.stroke();
  }
  if (o.stick) {
    ctx.save();
    ctx.translate(hand.x, hand.y);
    ctx.rotate(swingA !== null ? swingA + 0.2 : -1.2);
    ctx.translate(40, 0);
    woodenStick(ctx, 0.8);
    ctx.restore();
  }
  // Face
  ctx.fillStyle = '#ffffff';
  const ey = neck.y - 34;
  if (o.eyesClosed) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    for (const ex of [6, 20]) {
      ctx.beginPath();
      ctx.moveTo(ex - 5, ey);
      ctx.lineTo(ex + 5, ey);
      ctx.stroke();
    }
  } else
    for (const ex of [6, 20]) {
      ctx.beginPath();
      ctx.ellipse(ex, ey, 4.5, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  if (o.angry) {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, ey - 14);
    ctx.lineTo(12, ey - 8);
    ctx.moveTo(26, ey - 14);
    ctx.lineTo(14, ey - 8);
    ctx.stroke();
  }
  if (shout) {
    ctx.fillStyle = '#ff8a80';
    ctx.beginPath();
    ctx.ellipse(14, ey + 20, 9, 6 + Math.abs(Math.sin(o.t * 18)) * 5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  if (o.cap) {
    ctx.fillStyle = o.cap;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, neck.y - 38, 31, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.roundRect(10, neck.y - 44, 40, 10, 4);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/** The training dummy: a burlap sack on a post with a stitched face. */
function dummy(ctx: Ctx, x: number, y: number, k: number, wobble: number, hp: number, picked: boolean, time: number) {
  if (k <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, k);
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(0, 4, 60, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(Math.sin(time * 18) * wobble * 0.25);
  if (picked) {
    ctx.shadowColor = '#ffeb3b';
    ctx.shadowBlur = 30;
  }
  paperRect(ctx, -50, -18, 100, 18, '#6d4c41');
  paperRect(ctx, -8, -150, 16, 140, '#8d6e63');
  // Body sack
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(-52, -200, 104, 120, 30);
  ctx.fill();
  ctx.fillStyle = '#d7b98e';
  ctx.beginPath();
  ctx.roundRect(-46, -194, 92, 108, 26);
  ctx.fill();
  ctx.shadowBlur = 0;
  // Target on the belly
  for (const [r, c] of [[30, '#e53935'], [20, '#ffffff'], [10, '#e53935']] as [number, string][]) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(0, -140, r, 0, Math.PI * 2);
    ctx.fill();
  }
  // Arms (a cross bar)
  paperRect(ctx, -85, -185, 170, 14, '#8d6e63');
  // Head
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, -238, 42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d7b98e';
  ctx.beginPath();
  ctx.arc(0, -238, 36, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#5d4037';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const ex of [-13, 13]) {
    ctx.beginPath();
    ctx.moveTo(ex - 6, -250);
    ctx.lineTo(ex + 6, -238);
    ctx.moveTo(ex + 6, -250);
    ctx.lineTo(ex - 6, -238);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(-14, -222);
  for (let i = 0; i <= 4; i++) ctx.lineTo(-14 + i * 7, -222 + (i % 2 ? 4 : 0));
  ctx.stroke();
  // Hurt: patches
  if (hp < 2) paperRect(ctx, 18, -120, 22, 18, '#a1887f');
  ctx.restore();
}

function hpCard(ctx: Ctx, x: number, y: number, name: string, hp: number, max: number, color: string) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.roundRect(x + 5, y + 6, 240, 74, 16);
  ctx.fill();
  ctx.fillStyle = '#fffdf5';
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(x, y, 240, 74, 16);
  ctx.fill();
  ctx.stroke();
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(name, x + 18, y + 24);
  ctx.fillStyle = '#3e2723';
  ctx.fillText(`❤️ ${hp}/${max}`, x + 18, y + 54);
}

/** Hold to fill, let go on the green for 2 damage. */
function powerBar(ctx: Ctx, x: number, y: number, p: number, holding: boolean, time: number) {
  const w = 300;
  const hh = 34;
  const x0 = x - w / 2 + 120;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(x0 - 6, y - 6, w + 12, hh + 12, 12);
  ctx.fill();
  ctx.fillStyle = '#3e2723';
  ctx.fillRect(x0, y, w, hh);
  ctx.fillStyle = '#ef5350';
  ctx.fillRect(x0, y, w * GREEN[0], hh);
  ctx.fillStyle = '#43a047';
  ctx.fillRect(x0 + w * GREEN[0], y, w * (GREEN[1] - GREEN[0]), hh);
  ctx.fillStyle = '#ef5350';
  ctx.fillRect(x0 + w * GREEN[1], y, w * (1 - GREEN[1]), hh);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.fillRect(x0, y, w * p, hh);
  ctx.fillStyle = '#ffeb3b';
  ctx.strokeStyle = '#3e2723';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.rect(x0 + w * p - 5, y - 8, 10, hh + 16);
  ctx.fill();
  ctx.stroke();
  if (!holding) paperText(ctx, '⏺ SPACE', x0 + w / 2, y - 30 + Math.sin(time * 5) * 3, 22, '#ffffff');
}

/** After the tutorial: Come back later! W.I.P */
function drawWip(ctx: Ctx, time: number) {
  ctx.fillStyle = '#fff3e0';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#ffe0b2';
  for (let i = 0; i < 16; i++) {
    ctx.save();
    ctx.translate(((i * 173) % W) + Math.sin(time + i) * 10, (i * 97) % H);
    ctx.rotate(i);
    ctx.fillRect(-30, -20, 60, 40);
    ctx.restore();
  }
  // Construction tape
  for (const yy of [120, 600]) {
    ctx.save();
    ctx.translate(W / 2, yy);
    ctx.rotate(yy < 300 ? -0.04 : 0.04);
    ctx.fillStyle = '#ffd600';
    ctx.fillRect(-W, -26, W * 2, 52);
    ctx.fillStyle = '#212121';
    for (let x = -W; x < W; x += 60) {
      ctx.beginPath();
      ctx.moveTo(x, -26);
      ctx.lineTo(x + 30, -26);
      ctx.lineTo(x + 10, 26);
      ctx.lineTo(x - 20, 26);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  paperText(ctx, '🚧', W / 2, 270, 110, '#000000', false);
  paperText(ctx, t('adv.wip'), W / 2, 400, 60, '#e65100');
}
