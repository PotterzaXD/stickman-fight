import { t, type Key } from '../i18n';
import { jingle, playMusic } from '../music';
import { save } from '../save';
import { sfx } from '../sfx';
import { confirmBox, h } from './dom';
import { go, register } from './router';

/*
 * Stick Adventure (Other fun modes): a turn-based paper adventure. The camera never moves (like a paper theatre).
 * December 6: you wake up in Tutorial Dave's room, he shouts at you to get out, shows you how to dash, gives you a
 * Wooden Stick and takes out a dummy. First battle: Stick button (top left), pick the dummy, hold Space (or hold the
 * screen) and let go: 1 damage, or 2 on the green. The dummy has 2 HP.
 * Part 2: the win gives 1 XP. Dave gives you the Power Card (Yes/No: he teaches you the Menu > Cards if you say No).
 * HP 10/10 and SP 5/5; the card (or Power Stick in battle) costs 1 SP for +1 stick damage (3 on the green).
 * After a battle you get 1 HP and 1 SP back. Then out of the house, left to the tunnel, cut the blockage with the
 * Slash Stick (swipe), through the tunnel to the Headquarters, then W.I.P.
 */

const W = 1280;
const H = 720;
/** The floor in Dave's room, in battle and outside. */
const ROOM_FLOOR = 610;
const FLOOR = 560;
const OUT_FLOOR = 600;
const GREEN = [0.7, 0.9];
const HP_MAX = 10;
const SP_MAX = 5;
/** People in the room are small (the room is big). */
const ROOM_SC = 0.62;
/** In battle you and the dummy are the same height. */
const BATTLE_SC = 0.85;
const DUMMY_SC = 0.62;
const DUMMY_X = 900;

type Ctx = CanvasRenderingContext2D;
type Place = 'room' | 'battle' | 'outside' | 'hq' | 'wip';
type Scene =
  | { k: 'wake' }
  | { k: 'talk'; lines: Key[]; i: number; then: () => void; who?: 'dave' | null }
  | { k: 'choice'; line: Key; opts: { label: Key; go: () => void }[] }
  | { k: 'walk' }
  | { k: 'item'; card: boolean; then: () => void }
  | { k: 'flash'; t: number; then: () => void }
  | { k: 'menu' }
  | { k: 'target'; power: boolean }
  | { k: 'hold'; power: boolean }
  | { k: 'swing'; t: number; dmg: number }
  | { k: 'dummyTurn'; t: number }
  | { k: 'won'; t: number }
  | { k: 'teach' }
  | { k: 'swipe' }
  | { k: 'cut'; t: number }
  | { k: 'hqShow'; t: number }
  | { k: 'wip' };

/** What walking is for right now: the dash lesson, leaving the room, or the way to the town. */
type WalkGoal = 'dash' | 'door' | 'town';

interface Paper {
  x: number;
  dir: number;
  flip: number;
}

register('adventure', (root) => {
  playMusic('adventure');
  const canvas = h('canvas', { class: 'adv-canvas' }) as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  const stickBtn = h('button', { class: 'adv-stick hidden' }, `🪵 ${t('adv.stick')}`);
  const subStick = h('button', { class: 'adv-sub' }, `🪵 ${t('adv.stick')}`);
  const subPower = h('button', { class: 'adv-sub adv-sub-power' }, h('b', {}, `✨ ${t('adv.powerStick')}`), h('small', {}, '1 SP'));
  const subMenu = h('div', { class: 'adv-submenu hidden' }, subStick, subPower);
  const slashBtn = h('button', { class: 'adv-stick adv-slash hidden' }, `🪵 ${t('adv.slashStick')}`);
  const backBtn = h('button', { class: 'adv-back', title: t('leave') }, '✕');
  const menuBtn = h('button', { class: 'adv-menu-btn hidden', title: t('adv.menu') }, '☰');
  const panel = h('div', { class: 'adv-panel hidden' });
  const leftBtn = h('button', { class: 'adv-pad adv-left hidden' }, '◀');
  const rightBtn = h('button', { class: 'adv-pad adv-right hidden' }, '▶');
  const dashBtn = h('button', { class: 'adv-dash hidden' }, t('adv.dash'));
  const choices = h('div', { class: 'adv-choices hidden' });
  const wipBtn = h('button', { class: 'btn primary big adv-wip-btn hidden', onclick: () => go('funModes') }, `← ${t('back')}`);
  const wrap = h('div', { class: 'adv-wrap' }, canvas, stickBtn, subMenu, slashBtn, backBtn, menuBtn, panel, leftBtn, rightBtn, dashBtn, choices, wipBtn);
  root.append(wrap);

  let dead = false;
  let raf = 0;
  let time = 0;
  let fade = 1;
  let place: Place = 'room';
  let scene: Scene = { k: 'wake' };
  let walkGoal: WalkGoal = 'dash';
  let standUp = 0;
  const you: Paper & { vx: number; dashT: number; stick: boolean; swing: number } = { x: 250, dir: 1, flip: 1, vx: 0, dashT: 0, stick: false, swing: -1 };
  const dave: Paper & { shake: number; here: boolean } = { x: 820, dir: -1, flip: -1, shake: 0, here: true };
  let dummyOut = 0;
  let dummyHp = 2;
  let dummyWobble = 0;
  let power = 0;
  let powerDir = 1;
  let holding = false;
  let pops: { x: number; y: number; text: string; color: string; t: number }[] = [];
  let help: Key | null = null;
  let flashA = 0;
  // Your stats: you spawn in with 10/10 HP and 5/5 SP.
  let hp = HP_MAX;
  let sp = SP_MAX;
  let xp = 0;
  let hasCard = false;
  /** The card was used from the Menu: the next stick hit does +1. */
  let boost = 0;
  let cardLit = 0;
  let teaching: 'menu' | 'cards' | 'card' | null = null;
  let blocked = true;
  let breakT = 0;
  let swipeFrom: { x: number; y: number } | null = null;
  const keys = new Set<string>();
  let moveL = false;
  let moveR = false;

  const show = (el: HTMLElement, on: boolean) => el.classList.toggle('hidden', !on);
  const pop = (text: string, x: number, y: number, color: string) => pops.push({ x, y, text, color, t: 0 });
  const talk = (lines: Key[], then: () => void) => (scene = { k: 'talk', lines, i: 0, then, who: 'dave' });
  const flashTo = (then: () => void) => {
    scene = { k: 'flash', t: 0, then };
    sfx.transition();
  };
  const choose = (line: Key, opts: { label: Key; go: () => void }[]) => {
    scene = { k: 'choice', line, opts };
    choices.replaceChildren(
      ...opts.map((o) =>
        h(
          'button',
          {
            class: 'btn primary',
            onclick: () => {
              sfx.click();
              show(choices, false);
              o.go();
            },
          },
          t(o.label),
        ),
      ),
    );
    show(choices, true);
  };
  const walkPads = (on: boolean, dash = false) => {
    show(leftBtn, on);
    show(rightBtn, on);
    show(dashBtn, on && dash);
  };
  const startWalk = (goal: WalkGoal) => {
    walkGoal = goal;
    scene = { k: 'walk' };
    help = goal === 'dash' ? 'adv.dashNow' : goal === 'door' ? 'adv.toDoor' : 'adv.toTown';
    walkPads(true, true);
    dashBtn.classList.toggle('pulse', goal === 'dash');
  };

  // ---------- the battle ----------

  const startBattle = () => {
    place = 'battle';
    you.x = 330;
    you.dir = 1;
    you.flip = 1;
    you.stick = true;
    walkPads(false);
    toMenu();
  };
  const toMenu = () => {
    scene = { k: 'menu' };
    help = 'adv.pickStick';
    show(stickBtn, true);
    stickBtn.classList.add('pulse');
  };
  const openSub = () => {
    if (scene.k !== 'menu') return;
    sfx.click();
    stickBtn.classList.remove('pulse');
    subPower.toggleAttribute('disabled', !hasCard || sp < 1);
    subPower.title = hasCard ? '' : t('adv.needCard');
    show(subMenu, subMenu.classList.contains('hidden'));
  };
  stickBtn.addEventListener('click', openSub);
  const pickAttack = (pw: boolean) => {
    if (scene.k !== 'menu') return;
    if (pw && (!hasCard || sp < 1)) return;
    sfx.click();
    show(subMenu, false);
    show(stickBtn, false);
    scene = { k: 'target', power: pw };
    help = 'adv.choose';
  };
  subStick.addEventListener('click', () => pickAttack(false));
  subPower.addEventListener('click', () => pickAttack(true));
  const pickTarget = () => {
    if (scene.k !== 'target') return;
    sfx.click();
    if (scene.power) {
      sp -= 1;
      pop('-1 SP', you.x, FLOOR - 230, '#7e57c2');
    }
    scene = { k: 'hold', power: scene.power };
    help = 'adv.hold';
    power = 0;
    powerDir = 1;
    holding = false;
  };
  const release = () => {
    if (scene.k !== 'hold' || !holding) return;
    holding = false;
    // 1, or 2 on the green; the Power Stick or a used card adds 1 (3 on the green).
    const dmg = (power >= GREEN[0] && power <= GREEN[1] ? 2 : 1) + (scene.power ? 1 : 0) + boost;
    boost = 0;
    scene = { k: 'swing', t: 0, dmg };
    help = null;
  };

  // ---------- the story after the battle ----------

  const afterBattle = () => {
    place = 'room';
    dave.here = true;
    dummyOut = 0;
    you.x = 420;
    you.dir = 1;
    you.flip = 1;
    dave.x = 820;
    talk(['adv.e1'], () => {
      hasCard = true;
      show(menuBtn, true);
      scene = {
        k: 'item',
        card: true,
        then: () =>
          choose('adv.e2', [
            {
              label: 'yes',
              go: () =>
                choose('adv.sure', [
                  { label: 'adv.imSure', go: () => talk(['adv.okay'], spTalk) },
                  { label: 'no', go: teachCard },
                ]),
            },
            { label: 'no', go: teachCard },
          ]),
      };
      sfx.achievement();
    });
  };
  const teachCard = () =>
    talk(['adv.teach1'], () => {
      scene = { k: 'teach' };
      teaching = 'menu';
      help = 'adv.teachMenu';
      menuBtn.classList.add('pulse');
    });
  const spTalk = () => talk(['adv.sp1', 'adv.sp2', 'adv.sp3', 'adv.town'], () => startWalk('door'));

  // ---------- the Menu (top right): your stats and your cards ----------

  const paintPanel = (view: 'main' | 'cards') => {
    const close = h('button', { class: 'btn ghost', onclick: () => (show(panel, false), menuBtn.classList.toggle('pulse', teaching === 'menu')) }, `✕ ${t('adv.close')}`);
    if (view === 'main') {
      const cardsBtn = h('button', { class: `btn primary ${teaching === 'cards' ? 'pulse' : ''}`, onclick: () => (sfx.click(), teaching === 'cards' && ((teaching = 'card'), (help = 'adv.teachCard')), paintPanel('cards')) }, `🃏 ${t('adv.cards')}`);
      panel.replaceChildren(h('h3', {}, `☰ ${t('adv.menu')}`), h('p', {}, `❤️ ${hp}/${HP_MAX} HP · ✨ ${sp}/${SP_MAX} SP · ⭐ ${xp} XP`), cardsBtn, ...(teaching ? [] : [close]));
    } else {
      const card = h(
        'button',
        { class: `adv-card ${boost ? 'lit' : ''} ${teaching === 'card' ? 'pulse' : ''}` },
        h('span', { class: 'adv-card-art' }, '🪵✨'),
        h('b', {}, t('adv.powerCard')),
        h('small', {}, t('adv.powerCardDesc')),
        h('em', {}, '1 SP'),
      );
      const note = h('p', { class: 'adv-panel-note' }, boost ? t('adv.cardReady') : '');
      card.addEventListener('click', () => {
        if (boost) return;
        if (sp < 1) {
          note.textContent = t('adv.noSp');
          return;
        }
        sp -= 1;
        boost = 1;
        cardLit = 1.4;
        card.classList.add('lit');
        card.classList.remove('pulse');
        note.textContent = t('adv.cardUsed');
        sfx.achievement();
        if (teaching === 'card') {
          teaching = null;
          help = null;
          setTimeout(() => {
            if (dead) return;
            show(panel, false);
            talk(['adv.teach2'], spTalk);
          }, 1300);
        }
      });
      panel.replaceChildren(h('h3', {}, `🃏 ${t('adv.cards')}`), card, note, ...(teaching ? [] : [h('button', { class: 'btn ghost', onclick: () => paintPanel('main') }, `← ${t('back')}`), close]));
    }
  };
  menuBtn.addEventListener('click', () => {
    if (!hasCard) return;
    if (scene.k === 'teach' && teaching === 'menu') {
      teaching = 'cards';
      help = 'adv.teachCards';
      menuBtn.classList.remove('pulse');
    } else if (scene.k !== 'walk' && scene.k !== 'teach' && scene.k !== 'menu') return;
    sfx.click();
    if (!panel.classList.contains('hidden') && !teaching) return show(panel, false);
    paintPanel('main');
    show(panel, true);
  });

  // ---------- the field: the tunnel blockage ----------

  slashBtn.addEventListener('click', () => {
    if (scene.k !== 'walk' || walkGoal !== 'town' || !blocked) return;
    sfx.click();
    show(slashBtn, false);
    walkPads(false);
    scene = { k: 'swipe' };
    help = 'adv.swipe';
    you.dir = -1;
  });
  const cutBlockage = () => {
    if (scene.k !== 'swipe') return;
    scene = { k: 'cut', t: 0 };
    help = null;
    sfx.slash();
  };

  const advance = () => {
    if (scene.k === 'wake') {
      if (fade > 0.3) return;
      talk(['adv.d1', 'adv.d2', 'adv.d3'], () => startWalk('dash'));
      sfx.click();
    } else if (scene.k === 'talk') {
      sfx.click();
      if (++scene.i >= scene.lines.length) scene.then();
    } else if (scene.k === 'item') {
      sfx.click();
      scene.then();
    } else if (scene.k === 'target') pickTarget();
  };

  const dash = () => {
    if (scene.k !== 'walk' || you.dashT > 0) return;
    you.dashT = 0.28;
    sfx.slash();
    if (walkGoal !== 'dash') return;
    dashBtn.classList.remove('pulse');
    setTimeout(() => {
      if (dead || scene.k !== 'walk' || walkGoal !== 'dash') return;
      help = null;
      walkPads(false);
      dave.shake = 0;
      talk(['adv.d4'], () => {
        you.stick = true;
        sfx.achievement();
        scene = {
          k: 'item',
          card: false,
          then: () =>
            talk(['adv.d5'], () => {
              dummyOut = 0.001;
              flashTo(startBattle);
            }),
        };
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
    if (scene.k === 'swipe') {
      swipeFrom = toStage(e);
      canvas.setPointerCapture(e.pointerId);
      return;
    }
    if (scene.k === 'target') {
      const p = toStage(e);
      if (Math.abs(p.x - DUMMY_X) < 120 && p.y > FLOOR - 230 && p.y < FLOOR + 30) pickTarget();
      return;
    }
    advance();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (scene.k !== 'swipe' || !swipeFrom) return;
    const p = toStage(e);
    if (Math.hypot(p.x - swipeFrom.x, p.y - swipeFrom.y) > 140) {
      swipeFrom = null;
      cutBlockage();
    }
  });
  const up = () => {
    swipeFrom = null;
    release();
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);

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
        if (scene.k === 'swipe') cutBlockage();
        else if (scene.k === 'menu' && e.code === 'Enter') openSub();
        else advance();
      }
    }
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  const onBlur = () => keys.clear();
  window.addEventListener('blur', onBlur);

  const update = (dt: number) => {
    time += dt;
    if (scene.k !== 'flash') fade = Math.max(0, fade - dt * 0.8);
    standUp = scene.k === 'wake' ? 0 : Math.min(1, standUp + dt * 2.5);
    if (scene.k === 'talk' && place === 'room' && dave.here && walkGoal === 'dash') dave.shake = 1;
    cardLit = Math.max(0, cardLit - dt);
    // Walking (and dashing).
    if (scene.k === 'walk') {
      const l = moveL || keys.has('KeyA') || keys.has('ArrowLeft');
      const r = moveR || keys.has('KeyD') || keys.has('ArrowRight');
      const want = (r ? 1 : 0) - (l ? 1 : 0);
      you.vx = want * 230;
      if (want) you.dir = want;
    } else you.vx = 0;
    if (you.dashT > 0) {
      you.dashT -= dt;
      you.vx = you.dir * 1300;
    }
    const lo = place === 'outside' ? (blocked ? 350 : 40) : 100;
    const hi = place === 'outside' ? 1160 : walkGoal === 'door' ? 1240 : dave.x - 70;
    you.x = Math.max(lo, Math.min(hi, you.x + you.vx * dt));
    if (scene.k === 'walk') {
      if (walkGoal === 'door' && you.x > 1150) {
        walkPads(false);
        help = null;
        scene = { k: 'flash', t: 0, then: goOutside };
        sfx.transition();
      } else if (walkGoal === 'town') {
        show(slashBtn, blocked && you.x < 520);
        if (blocked && you.x < 520) help = 'adv.useSlash';
        else if (blocked) help = 'adv.toTown';
        else help = 'adv.through';
        if (!blocked && you.x < 70) {
          walkPads(false);
          help = null;
          flashTo(() => {
            place = 'hq';
            scene = { k: 'hqShow', t: 0 };
          });
        }
      }
    }
    for (const p of [you, dave]) p.flip += (p.dir - p.flip) * Math.min(1, dt * 12);
    if (dave.shake > 0 && scene.k !== 'talk') dave.shake = Math.max(0, dave.shake - dt * 2);
    if (dummyOut > 0 && dummyOut < 1) dummyOut = Math.min(1, dummyOut + dt * 3);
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
      const stop = DUMMY_X - 110;
      you.x = scene.t < 0.35 ? 330 + (stop - 330) * (scene.t / 0.35) : scene.t < 0.9 ? stop : Math.max(330, stop - (scene.t - 0.9) * 1400);
      if (before < 0.5 && scene.t >= 0.5) {
        dummyHp = Math.max(0, dummyHp - scene.dmg);
        dummyWobble = 1;
        sfx.hit();
        const great = scene.dmg >= 2;
        pop(great ? t('adv.hitN', { n: scene.dmg }) : t('adv.hit1'), DUMMY_X, FLOOR - 250, great ? '#2e7d32' : '#c62828');
      }
      if (scene.t >= 1.3) {
        if (dummyHp <= 0) {
          scene = { k: 'won', t: 0 };
          jingle('victory');
          // The win: 1 XP, and 1 HP and 1 SP back.
          xp += 1;
          hp = Math.min(HP_MAX, hp + 1);
          sp = Math.min(SP_MAX, sp + 1);
          save.update((d) => {
            d.adventure.tutorial = true;
            d.adventure.xp = Math.max(d.adventure.xp, xp);
          });
          pop('+1 XP', W / 2, 290, '#f9a825');
        } else scene = { k: 'dummyTurn', t: 0 };
      }
    } else if (scene.k === 'dummyTurn') {
      scene.t += dt;
      if (scene.t > 1.8) {
        toMenu();
        pop(t('adv.yourTurn'), W / 2, 240, '#1565c0');
      }
    } else if (scene.k === 'won') {
      scene.t += dt;
      if (scene.t > 2.6 && scene.t - dt <= 2.6)
        flashTo(() => {
          playMusic('adventure');
          afterBattle();
        });
    } else if (scene.k === 'cut') {
      scene.t += dt;
      you.swing = Math.min(1, scene.t / 0.25);
      if (scene.t > 0.2) {
        if (blocked) {
          blocked = false;
          sfx.hit();
          pop(t('adv.cleared'), 250, OUT_FLOOR - 250, '#2e7d32');
        }
        breakT = Math.min(1, breakT + dt * 1.5);
      }
      if (scene.t > 1) {
        you.swing = -1;
        startWalk('town');
      }
    } else if (scene.k === 'hqShow') {
      scene.t += dt;
      if (scene.t > 3.2 && scene.t - dt <= 3.2)
        flashTo(() => {
          place = 'wip';
          scene = { k: 'wip' };
          show(menuBtn, false);
          show(panel, false);
          show(wipBtn, true);
        });
    }
    for (const p of pops) p.t += dt;
    pops = pops.filter((p) => p.t < 1.6);
  };

  const goOutside = () => {
    place = 'outside';
    dave.here = false;
    you.x = 1035;
    you.dir = -1;
    you.flip = -1;
    startWalk('town');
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
    if (place === 'wip') drawWip(ctx, time);
    else if (place === 'battle') drawBattle();
    else if (place === 'outside') drawField();
    else if (place === 'hq') {
      drawHQ(ctx, time);
      stickman(ctx, 640, OUT_FLOOR, ROOM_SC, { flip: 1, color: '#212121', t: time, pose: 'stand', stick: true });
    } else drawRoom();
    for (const p of pops) {
      const k = p.t / 1.6;
      ctx.globalAlpha = Math.min(1, 2 - k * 2);
      paperText(ctx, p.text, p.x, p.y - k * 60, 40, p.color);
      ctx.globalAlpha = 1;
    }
    const talking = scene.k === 'talk' || scene.k === 'choice';
    if (help && !talking && place !== 'wip') paperText(ctx, t(help), W / 2, place === 'battle' ? 110 : 90, 30, '#3e2723');
    if (scene.k === 'talk') dialog(ctx, t('adv.dave'), t(scene.lines[scene.i]), time, true);
    if (scene.k === 'choice') dialog(ctx, t('adv.dave'), t(scene.line), time, false);
    if (scene.k === 'wake' && fade < 0.3) dialog(ctx, null, t('adv.wake'), time, true);
    if (scene.k === 'item') itemBox(ctx, t(scene.card ? 'adv.gotCard' : 'adv.gotStick'), time, scene.card);
    if (scene.k === 'won') paperText(ctx, t('adv.win'), W / 2, 200, 56, '#f9a825');
    // Your stats once you have the card (outside battle; in battle they're on your card).
    if (hasCard && place !== 'battle' && place !== 'wip' && scene.k !== 'item') {
      ctx.fillStyle = 'rgba(255,253,245,0.92)';
      ctx.beginPath();
      ctx.roundRect(W / 2 - 160, H - 58, 320, 44, 12);
      ctx.fill();
      ctx.font = '900 20px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#3e2723';
      ctx.fillText(`❤️ ${hp}/${HP_MAX}  ✨ ${sp}/${SP_MAX}  ⭐ ${xp} XP${boost ? '  🃏' : ''}`, W / 2, H - 36);
    }
    const black = Math.max(fade, flashA);
    if (black > 0) {
      ctx.fillStyle = `rgba(0,0,0,${black})`;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  };

  const drawRoom = () => {
    const F = ROOM_FLOOR;
    // Wallpaper (tall walls: it's a big room) and a wooden floor.
    ctx.fillStyle = '#ffe0b2';
    ctx.fillRect(0, 0, W, F);
    for (let x = 0; x < W; x += 60) {
      ctx.fillStyle = 'rgba(255,152,0,0.16)';
      ctx.fillRect(x, 0, 26, F);
    }
    paperRect(ctx, 0, 0, W, 26, '#bcaaa4');
    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(0, F, W, H - F);
    ctx.strokeStyle = 'rgba(62,39,35,0.35)';
    ctx.lineWidth = 3;
    for (let x = -40; x < W; x += 90) {
      ctx.beginPath();
      ctx.moveTo(x, F);
      ctx.lineTo(x + 40, H);
      ctx.stroke();
    }
    paperRect(ctx, 0, F - 12, W, 14, '#6d4c41');
    // Ceiling lamp
    ctx.strokeStyle = '#5d4037';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(640, 26);
    ctx.lineTo(640, 110);
    ctx.stroke();
    ctx.fillStyle = '#fff176';
    ctx.beginPath();
    ctx.moveTo(610, 140);
    ctx.lineTo(670, 140);
    ctx.lineTo(655, 110);
    ctx.lineTo(625, 110);
    ctx.closePath();
    ctx.fill();
    // Window
    paperRect(ctx, 470, 230, 160, 130, '#81d4fa');
    ctx.fillStyle = '#fff59d';
    ctx.beginPath();
    ctx.arc(600, 262, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#5d4037';
    ctx.lineWidth = 6;
    ctx.strokeRect(470, 230, 160, 130);
    ctx.beginPath();
    ctx.moveTo(550, 230);
    ctx.lineTo(550, 360);
    ctx.moveTo(470, 295);
    ctx.lineTo(630, 295);
    ctx.stroke();
    // Dave's poster
    ctx.save();
    ctx.translate(760, 280);
    ctx.rotate(0.05);
    paperRect(ctx, -60, -48, 120, 90, '#ef5350');
    paperText(ctx, "DAVE'S", 0, -18, 20, '#ffffff', false);
    paperText(ctx, 'ROOM', 0, 6, 20, '#ffffff', false);
    paperText(ctx, 'KEEP OUT!', 0, 30, 12, '#ffeb3b', false);
    ctx.restore();
    // Bookshelf
    paperRect(ctx, 880, F - 230, 120, 230, '#795548');
    for (let r = 0; r < 4; r++) {
      paperRect(ctx, 888, F - 222 + r * 56, 104, 6, '#5d4037');
      for (let b = 0; b < 5; b++) {
        ctx.fillStyle = ['#e53935', '#1e88e5', '#43a047', '#fdd835', '#8e24aa'][(b + r) % 5];
        ctx.fillRect(894 + b * 19, F - 210 + r * 56, 14, 38);
      }
    }
    // Desk with a computer
    paperRect(ctx, 330, F - 90, 170, 16, '#a1887f');
    paperRect(ctx, 340, F - 74, 12, 74, '#6d4c41');
    paperRect(ctx, 478, F - 74, 12, 74, '#6d4c41');
    paperRect(ctx, 380, F - 160, 90, 60, '#37474f');
    ctx.fillStyle = '#4fc3f7';
    ctx.fillRect(386, F - 154, 78, 46);
    paperRect(ctx, 418, F - 100, 14, 10, '#37474f');
    // The door (right)
    paperRect(ctx, 1120, F - 200, 100, 200, '#a1887f');
    ctx.fillStyle = '#ffd54f';
    ctx.beginPath();
    ctx.arc(1135, F - 95, 7, 0, Math.PI * 2);
    ctx.fill();
    if (walkGoal === 'door' && scene.k === 'walk') paperText(ctx, '🚪 →', 1170, F - 230 + Math.sin(time * 5) * 5, 26, '#e65100');
    // The bed (left)
    paperRect(ctx, 50, F - 72, 220, 56, '#5c6bc0');
    paperRect(ctx, 50, F - 110, 26, 110, '#6d4c41');
    paperRect(ctx, 250, F - 86, 20, 86, '#6d4c41');
    paperRect(ctx, 80, F - 88, 60, 24, '#ffffff');
    // Rug and a plant
    ctx.fillStyle = '#ab47bc';
    ctx.beginPath();
    ctx.ellipse(640, F + 60, 150, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    paperRect(ctx, 1040, F - 40, 40, 40, '#d84315');
    ctx.fillStyle = '#43a047';
    for (const a of [-0.6, 0, 0.6]) {
      ctx.beginPath();
      ctx.ellipse(1060 + Math.sin(a) * 18, F - 60, 9, 26, a, 0, Math.PI * 2);
      ctx.fill();
    }
    // You: lying in bed at first, then you get up.
    if (scene.k === 'wake' || standUp < 1) {
      const k = scene.k === 'wake' ? 0 : standUp;
      ctx.save();
      ctx.translate(160 + k * 90, F - 66 + k * 66);
      ctx.rotate((-Math.PI / 2) * (1 - k));
      stickman(ctx, 0, 0, ROOM_SC, { flip: 1, color: '#212121', t: time, pose: 'stand', eyesClosed: scene.k === 'wake' && time % 3 < 2.6 });
      ctx.restore();
      if (scene.k === 'wake') paperText(ctx, 'Z z z', 110, F - 140 - ((time * 20) % 30), 22, '#5c6bc0');
    } else stickman(ctx, you.x, F, ROOM_SC, { flip: you.flip, color: '#212121', t: time, pose: you.vx ? 'walk' : 'stand', dash: you.dashT > 0, stick: you.stick });
    // Tutorial Dave
    if (dave.here) {
      const sh = dave.shake * Math.sin(time * 60) * 4;
      stickman(ctx, dave.x + sh, F, ROOM_SC * 1.05, { flip: dave.flip, color: '#212121', shirt: '#ff7043', cap: '#1e88e5', angry: dave.shake > 0.3, t: time, pose: scene.k === 'talk' || scene.k === 'choice' ? 'shout' : 'stand' });
      if (dave.shake > 0.3) paperText(ctx, '!!', dave.x + 8, F - 140, 30, '#d50000');
    }
    if (scene.k === 'flash' && dummyOut > 0) dummy(ctx, 960, F, dummyOut, 0, 2, false, time, DUMMY_SC * 0.75);
  };

  const drawField = () => {
    drawOutside(ctx, time, blocked, breakT);
    const swingK = you.swing >= 0 ? you.swing : 0;
    stickman(ctx, you.x, OUT_FLOOR, ROOM_SC, { flip: you.flip, color: '#212121', t: time, pose: you.swing >= 0 ? 'swing' : you.vx ? 'walk' : 'stand', dash: you.dashT > 0, stick: true, swingK, ready: scene.k === 'swipe' });
    drawTunnelFront(ctx);
    if (scene.k === 'swipe') {
      // A swipe hint across the blockage.
      const k = (time * 1.2) % 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(380 - k * 220, OUT_FLOOR - 160 + k * 120);
      ctx.lineTo(380 - k * 220 + 40, OUT_FLOOR - 160 + k * 120 - 24);
      ctx.stroke();
      paperText(ctx, '👆', 380 - k * 220, OUT_FLOOR - 130 + k * 120, 40, '#000000', false);
    }
  };

  const drawBattle = () => {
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
    for (const [x, rr, c] of [[200, 220, '#43a047'], [700, 270, '#66bb6a'], [1150, 200, '#388e3c']] as [number, number, string][]) {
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
    ctx.fillStyle = 'rgba(255,255,200,0.12)';
    for (const x of [330, DUMMY_X]) {
      ctx.beginPath();
      ctx.moveTo(x - 30, 0);
      ctx.lineTo(x + 30, 0);
      ctx.lineTo(x + 120, FLOOR + 30);
      ctx.lineTo(x - 120, FLOOR + 30);
      ctx.closePath();
      ctx.fill();
    }
    const swing = scene.k === 'swing' ? scene.t : -1;
    const pose = swing >= 0 && swing < 0.35 ? 'walk' : swing >= 0.35 && swing < 0.9 ? 'swing' : 'stand';
    stickman(ctx, you.x, FLOOR, BATTLE_SC, { flip: 1, color: '#212121', t: time, pose, stick: true, swingK: swing >= 0.35 ? Math.min(1, (swing - 0.35) / 0.2) : 0, ready: scene.k === 'hold' });
    if (scene.k !== 'won' || Math.sin(time * 30) > -0.3 || scene.t < 0.8) dummy(ctx, DUMMY_X, FLOOR, scene.k === 'won' ? Math.max(0, 1 - scene.t) : 1, dummyWobble, dummyHp, scene.k === 'target', time, DUMMY_SC);
    hpCard(ctx, 190, 600, t('adv.you'), hp, HP_MAX, '#1565c0', sp);
    hpCard(ctx, 800, 600, t('adv.dummy'), dummyHp, 2, '#8d6e63');
    if (scene.k === 'target') {
      const bob = Math.sin(time * 6) * 10;
      ctx.fillStyle = '#ffeb3b';
      ctx.strokeStyle = '#3e2723';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(DUMMY_X, FLOOR - 205 + bob);
      ctx.lineTo(DUMMY_X - 25, FLOOR - 245 + bob);
      ctx.lineTo(DUMMY_X + 25, FLOOR - 245 + bob);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    if (scene.k === 'hold') powerBar(ctx, you.x, FLOOR - 270, power, holding, time);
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
    window.removeEventListener('blur', onBlur);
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
function dialog(ctx: Ctx, who: string | null, text: string, time: number, next = true) {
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
  if (!next) return;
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

function itemBox(ctx: Ctx, text: string, time: number, card = false) {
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
  if (card) {
    ctx.rotate(0.6);
    powerCard(ctx, 1.4, true, time);
  } else woodenStick(ctx, 2);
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
function dummy(ctx: Ctx, x: number, y: number, k: number, wobble: number, hp: number, picked: boolean, time: number, sc = 1) {
  if (k <= 0) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sc, k * sc);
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

function hpCard(ctx: Ctx, x: number, y: number, name: string, hp: number, max: number, color: string, sp?: number) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.roundRect(x + 5, y + 6, sp === undefined ? 240 : 330, 74, 16);
  ctx.fill();
  ctx.fillStyle = '#fffdf5';
  ctx.strokeStyle = color;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.roundRect(x, y, sp === undefined ? 240 : 330, 74, 16);
  ctx.fill();
  ctx.stroke();
  ctx.font = '900 24px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(name, x + 18, y + 24);
  ctx.fillStyle = '#3e2723';
  ctx.fillText(`❤️ ${hp}/${max}${sp === undefined ? '' : `   ✨ ${sp}/${SP_MAX} SP`}`, x + 18, y + 54);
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

/** The Power Card: a paper card with a glowing stick on it. */
function powerCard(ctx: Ctx, s: number, lit: boolean, time: number) {
  ctx.save();
  ctx.scale(s, s);
  if (lit) {
    ctx.shadowColor = '#ffeb3b';
    ctx.shadowBlur = 24 + Math.sin(time * 6) * 8;
  }
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(-50, -70, 100, 140, 12);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#7e57c2';
  ctx.beginPath();
  ctx.roundRect(-44, -64, 88, 128, 9);
  ctx.fill();
  ctx.fillStyle = '#ffd54f';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 ? 14 : 30;
    ctx.lineTo(Math.cos(a) * r, -12 + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.translate(0, -12);
  ctx.rotate(-0.8);
  woodenStick(ctx, 0.45);
  ctx.restore();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 16px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('+1', 0, 34);
  ctx.font = '700 11px system-ui, sans-serif';
  ctx.fillText('1 SP', 0, 52);
  ctx.restore();
}

/** Outside Dave's house: grass, trees, the path, and the hill with the tunnel to the town. */
function drawOutside(ctx: Ctx, time: number, blocked: boolean, breakT: number) {
  const g = ctx.createLinearGradient(0, 0, 0, OUT_FLOOR);
  g.addColorStop(0, '#81d4fa');
  g.addColorStop(1, '#e1f5fe');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, OUT_FLOOR);
  ctx.fillStyle = '#fff59d';
  ctx.beginPath();
  ctx.arc(1080, 110, 50, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  for (const [cx, cy] of [[300, 90], [620, 150], [880, 70]]) {
    const x = cx + ((time * 8) % 60);
    ctx.beginPath();
    ctx.arc(x, cy, 26, 0, Math.PI * 2);
    ctx.arc(x + 32, cy - 10, 32, 0, Math.PI * 2);
    ctx.arc(x + 64, cy, 24, 0, Math.PI * 2);
    ctx.fill();
  }
  // Far hills
  for (const [x, r, c] of [[520, 260, '#9ccc65'], [900, 200, '#8bc34a']] as [number, number, string][]) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.arc(x, OUT_FLOOR + 20, r, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  paperRect(ctx, 0, OUT_FLOOR, W, H - OUT_FLOOR, '#7cb342');
  // The dirt path
  ctx.fillStyle = '#d7b98e';
  ctx.fillRect(0, OUT_FLOOR + 8, W, 46);
  // Trees
  for (const x of [560, 700]) {
    paperRect(ctx, x - 10, OUT_FLOOR - 120, 20, 120, '#6d4c41');
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, OUT_FLOOR - 150, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#43a047';
    ctx.beginPath();
    ctx.arc(x, OUT_FLOOR - 150, 56, 0, Math.PI * 2);
    ctx.fill();
  }
  // Dave's house (right)
  paperRect(ctx, 900, OUT_FLOOR - 230, 300, 230, '#ffcc80');
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(870, OUT_FLOOR - 226);
  ctx.lineTo(1050, OUT_FLOOR - 360);
  ctx.lineTo(1230, OUT_FLOOR - 226);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e53935';
  ctx.beginPath();
  ctx.moveTo(880, OUT_FLOOR - 230);
  ctx.lineTo(1050, OUT_FLOOR - 352);
  ctx.lineTo(1220, OUT_FLOOR - 230);
  ctx.closePath();
  ctx.fill();
  paperRect(ctx, 1000, OUT_FLOOR - 130, 70, 130, '#8d6e63');
  paperRect(ctx, 1110, OUT_FLOOR - 170, 60, 50, '#81d4fa');
  paperText(ctx, "DAVE'S", 1050, OUT_FLOOR - 275, 22, '#ffffff', false);
  // The hill with the tunnel (left). Its arch is drawn in front later (drawTunnelFront).
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.ellipse(170, OUT_FLOOR + 10, 270, 300, 0, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = '#558b2f';
  ctx.beginPath();
  ctx.ellipse(170, OUT_FLOOR + 10, 262, 292, 0, Math.PI, 0);
  ctx.fill();
  // The dark tunnel inside
  ctx.fillStyle = '#263238';
  ctx.beginPath();
  ctx.moveTo(90, OUT_FLOOR);
  ctx.lineTo(90, OUT_FLOOR - 120);
  ctx.arc(190, OUT_FLOOR - 120, 100, Math.PI, 0);
  ctx.lineTo(290, OUT_FLOOR);
  ctx.closePath();
  ctx.fill();
  paperText(ctx, 'TOWN →', 190, OUT_FLOOR - 280, 24, '#3e2723');
  // The blockage: boards and rocks across the tunnel.
  if (blocked || breakT < 1) {
    const k = blocked ? 0 : breakT;
    ctx.save();
    ctx.globalAlpha = 1 - k;
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.translate(250 + k * (i - 1.5) * 120, OUT_FLOOR - 40 - i * 45 - k * k * -200 + k * 60);
      ctx.rotate((i % 2 ? 0.12 : -0.1) + k * (i - 1.5) * 2);
      paperRect(ctx, -70, -14, 140, 28, '#a1887f');
      ctx.restore();
    }
    for (const [x, y, r] of [[230, OUT_FLOOR - 22, 26], [275, OUT_FLOOR - 18, 20], [255, OUT_FLOOR - 52, 18]]) {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(x + k * (x - 250) * 4, y - k * 80, r + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9e9e9e';
      ctx.beginPath();
      ctx.arc(x + k * (x - 250) * 4, y - k * 80, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** The front edge of the tunnel arch (so you walk under it). */
function drawTunnelFront(ctx: Ctx) {
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.moveTo(84, OUT_FLOOR);
  ctx.lineTo(84, OUT_FLOOR - 120);
  ctx.arc(190, OUT_FLOOR - 120, 106, Math.PI, 0);
  ctx.lineTo(296, OUT_FLOOR);
  ctx.stroke();
  ctx.strokeStyle = '#8d6e63';
  ctx.lineWidth = 14;
  ctx.stroke();
}

/** The Headquarters: a big paper building with a flag. */
function drawHQ(ctx: Ctx, time: number) {
  const g = ctx.createLinearGradient(0, 0, 0, OUT_FLOOR);
  g.addColorStop(0, '#ffb74d');
  g.addColorStop(1, '#ffe0b2');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, OUT_FLOOR);
  paperRect(ctx, 0, OUT_FLOOR, W, H - OUT_FLOOR, '#9e9e9e');
  // Little town houses on the sides
  for (const [x, c] of [[60, '#4fc3f7'], [190, '#f06292'], [1020, '#aed581'], [1150, '#ba68c8']] as [number, string][]) {
    paperRect(ctx, x, OUT_FLOOR - 130, 100, 130, c);
    paperRect(ctx, x + 35, OUT_FLOOR - 60, 30, 60, '#6d4c41');
  }
  // The HQ
  paperRect(ctx, 380, OUT_FLOOR - 380, 520, 380, '#455a64');
  paperRect(ctx, 460, OUT_FLOOR - 470, 360, 100, '#37474f');
  for (let r = 0; r < 3; r++) for (let c = 0; c < 6; c++) paperRect(ctx, 410 + c * 80, OUT_FLOOR - 340 + r * 90, 50, 46, (r + c + Math.floor(time * 2)) % 7 === 0 ? '#fff176' : '#90caf9');
  paperRect(ctx, 590, OUT_FLOOR - 110, 100, 110, '#263238');
  paperText(ctx, 'HEADQUARTERS', 640, OUT_FLOOR - 420, 40, '#ffd54f');
  // Flag on the roof
  paperRect(ctx, 636, OUT_FLOOR - 600, 8, 130, '#eeeeee');
  ctx.fillStyle = '#e53935';
  ctx.beginPath();
  ctx.moveTo(644, OUT_FLOOR - 600);
  ctx.quadraticCurveTo(700, OUT_FLOOR - 590 + Math.sin(time * 4) * 8, 740, OUT_FLOOR - 580);
  ctx.lineTo(644, OUT_FLOOR - 555);
  ctx.closePath();
  ctx.fill();
}
