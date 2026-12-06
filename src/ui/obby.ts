import { achName, grant } from '../achievements';
import { t } from '../i18n';
import { jingle, playMusic } from '../music';
import { save } from '../save';
import { sfx } from '../sfx';
import { h, toast } from './dom';
import { go, register } from './router';
import type { ObbyGame, ObbyInput } from '../obby/game3d';

/*
 * Parkour Obby (Other fun modes, December 6): 50 stages in 3D. Joystick on the left, Jump on the right, drag to look
 * around, 1st or 3rd person. Leave with the stickman logo (top left, it asks first) or Esc.
 * Clear all 50: the Obby Pro achievement and the Pro Sword, free.
 */

/** The stickman logo for the top-left button. */
function logo() {
  const c = h('canvas', { width: 88, height: 88, class: 'obby-logo-c' }) as HTMLCanvasElement;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(4, 4, 80, 80, 18);
  ctx.fill();
  ctx.strokeStyle = '#111';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.fillStyle = '#111';
  ctx.beginPath();
  ctx.arc(44, 24, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(44, 34);
  ctx.lineTo(44, 56);
  ctx.moveTo(44, 40);
  ctx.lineTo(28, 50);
  ctx.moveTo(44, 40);
  ctx.lineTo(60, 32);
  ctx.moveTo(44, 56);
  ctx.lineTo(32, 74);
  ctx.moveTo(44, 56);
  ctx.lineTo(58, 74);
  ctx.stroke();
  return c;
}

register('obby', (root) => {
  playMusic('obby');
  const input: ObbyInput = { move: { x: 0, y: 0 }, jump: false };
  const keys = new Set<string>();
  let game: ObbyGame | null = null;
  let dead = false;
  let raf = 0;
  let falls = 0;
  let asking = false;

  const gl = h('canvas', { class: 'obby-gl' }) as HTMLCanvasElement;
  const stageEl = h('div', { class: 'obby-stage' }, t('obbyStage', { n: save.data.obby.stage }));
  const fallsEl = h('div', { class: 'obby-falls' }, t('obbyDeaths', { n: 0 }));
  const viewBtn = h('button', { class: 'obby-btn obby-view', title: 'V' }, `👁 ${t('obbyFirst')}`);
  const logoBtn = h('button', { class: 'obby-logo', title: t('leave') }, logo());
  const knob = h('div', { class: 'obby-knob' });
  const stick = h('div', { class: 'obby-joy' }, knob);
  const jumpBtn = h('button', { class: 'obby-jump' }, t('obbyJump'));
  const hint = h('div', { class: 'obby-hint' }, t('obbyHint'));
  const loading = h('div', { class: 'obby-loading' }, t('obbyLoading'));
  const modal = h('div', { class: 'obby-modal hidden' });
  const wrap = h('div', { class: 'obby-wrap' }, gl, h('div', { class: 'obby-top' }, logoBtn, h('div', { class: 'obby-info' }, stageEl, fallsEl), viewBtn), stick, jumpBtn, hint, loading, modal);
  root.append(wrap);
  setTimeout(() => hint.classList.add('fade'), 9000);

  const leave = () => {
    if (!dead) go('menu');
  };
  const closeModal = () => {
    modal.classList.add('hidden');
    modal.replaceChildren();
    asking = false;
    if (game) game.paused = false;
  };
  const ask = () => {
    if (asking) return;
    asking = true;
    if (game) game.paused = true;
    modal.replaceChildren(
      h(
        'div',
        { class: 'obby-box' },
        h('p', {}, t('obbyLeaveQ')),
        h('div', { class: 'row gap' }, h('button', { class: 'btn ghost', onclick: closeModal }, t('no')), h('button', { class: 'btn primary', onclick: leave }, t('yes'))),
      ),
    );
    modal.classList.remove('hidden');
  };
  logoBtn.addEventListener('click', ask);

  const setView = () => {
    if (!game) return;
    game.dist = game.firstPerson ? 12 : 0;
    viewBtn.textContent = `👁 ${game.firstPerson ? t('obbyThird') : t('obbyFirst')}`;
  };
  viewBtn.addEventListener('click', setView);

  // Keyboard
  const syncKeys = () => {
    const k = (...c: string[]) => c.some((x) => keys.has(x));
    if (joyId === null) {
      input.move.x = (k('KeyD', 'ArrowRight') ? 1 : 0) - (k('KeyA', 'ArrowLeft') ? 1 : 0);
      input.move.y = (k('KeyW', 'ArrowUp') ? 1 : 0) - (k('KeyS', 'ArrowDown') ? 1 : 0);
    }
    input.jump = k('Space') || jumpDown;
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.code === 'Escape' && e.type === 'keydown') {
      e.preventDefault();
      return leave();
    }
    if (e.type === 'keydown' && e.code === 'KeyV' && !e.repeat) setView();
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (e.type === 'keydown') keys.add(e.code);
    else keys.delete(e.code);
    syncKeys();
  };
  window.addEventListener('keydown', onKey);
  window.addEventListener('keyup', onKey);
  const onBlur = () => {
    keys.clear();
    syncKeys();
  };
  window.addEventListener('blur', onBlur);

  // Joystick (left)
  let joyId: number | null = null;
  const joyMove = (e: PointerEvent) => {
    const r = stick.getBoundingClientRect();
    const R = r.width / 2;
    let dx = e.clientX - (r.left + R);
    let dy = e.clientY - (r.top + R);
    const d = Math.hypot(dx, dy);
    if (d > R) {
      dx = (dx / d) * R;
      dy = (dy / d) * R;
    }
    knob.style.transform = `translate(${dx}px, ${dy}px)`;
    input.move.x = dx / R;
    input.move.y = -dy / R;
  };
  stick.addEventListener('pointerdown', (e) => {
    joyId = e.pointerId;
    stick.setPointerCapture(e.pointerId);
    joyMove(e);
  });
  stick.addEventListener('pointermove', (e) => e.pointerId === joyId && joyMove(e));
  const joyUp = (e: PointerEvent) => {
    if (e.pointerId !== joyId) return;
    joyId = null;
    knob.style.transform = '';
    input.move.x = 0;
    input.move.y = 0;
    syncKeys();
  };
  stick.addEventListener('pointerup', joyUp);
  stick.addEventListener('pointercancel', joyUp);

  // Jump (right)
  let jumpDown = false;
  jumpBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    jumpDown = true;
    jumpBtn.setPointerCapture(e.pointerId);
    syncKeys();
  });
  const jumpUp = () => {
    jumpDown = false;
    syncKeys();
  };
  jumpBtn.addEventListener('pointerup', jumpUp);
  jumpBtn.addEventListener('pointercancel', jumpUp);

  // Drag anywhere else to look around; the mouse wheel zooms (all the way in = 1st person).
  const looks = new Map<number, { x: number; y: number }>();
  gl.addEventListener('pointerdown', (e) => {
    gl.setPointerCapture(e.pointerId);
    looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  gl.addEventListener('pointermove', (e) => {
    const p = looks.get(e.pointerId);
    if (!p || !game) return;
    game.yaw -= (e.clientX - p.x) * 0.006;
    game.pitch = Math.max(-1.2, Math.min(1.35, game.pitch + (e.clientY - p.y) * 0.005));
    looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  const lookUp = (e: PointerEvent) => looks.delete(e.pointerId);
  gl.addEventListener('pointerup', lookUp);
  gl.addEventListener('pointercancel', lookUp);
  gl.addEventListener(
    'wheel',
    (e) => {
      if (!game) return;
      e.preventDefault();
      let d = game.dist + e.deltaY * 0.01;
      if (d < 2) d = e.deltaY < 0 ? 0 : 2;
      game.dist = Math.max(0, Math.min(25, d));
      viewBtn.textContent = `👁 ${game.firstPerson ? t('obbyThird') : t('obbyFirst')}`;
    },
    { passive: false },
  );

  const win = () => {
    jingle('victory');
    const first = !save.data.obby.done;
    save.update((d) => {
      d.obby.done = true;
      d.obby.stage = 50;
      if (!d.owned.includes('prosword')) d.owned.push('prosword');
    });
    if (first) for (const id of grant(['obbyDone'])) setTimeout(() => toast(t('achNew', { name: achName(id) })), 600);
    asking = true;
    if (game) game.paused = true;
    modal.replaceChildren(
      h(
        'div',
        { class: 'obby-box obby-win' },
        h('h2', {}, `🏆 ${t('obbyWin')}`),
        h('p', {}, t('obbyReward')),
        h(
          'div',
          { class: 'row gap' },
          h(
            'button',
            {
              class: 'btn',
              onclick: () => {
                save.update((d) => (d.obby.stage = 1));
                game?.restart();
                stageEl.textContent = t('obbyStage', { n: 1 });
                closeModal();
              },
            },
            t('obbyAgain'),
          ),
          h('button', { class: 'btn primary', onclick: leave }, t('leave')),
        ),
      ),
    );
    modal.classList.remove('hidden');
  };

  void import('../obby/game3d').then(({ ObbyGame }) => {
    if (dead) return;
    loading.remove();
    const g = new ObbyGame(gl, save.data.obby.stage, input, {
      checkpoint(n) {
        sfx.coin();
        toast(t('obbyCheckpoint', { n }));
        stageEl.textContent = t('obbyStage', { n });
        save.update((d) => (d.obby.stage = Math.max(d.obby.stage, n)));
      },
      fell() {
        falls++;
        fallsEl.textContent = t('obbyDeaths', { n: falls });
        sfx.hit();
      },
      finish: win,
    });
    game = g;
    const resize = () => g.resize(wrap.clientWidth || innerWidth, wrap.clientHeight || innerHeight);
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    let last = performance.now();
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      g.frame((now - last) / 1000);
      last = now;
    };
    raf = requestAnimationFrame(frame);
    cleanups.push(() => {
      ro.disconnect();
      g.dispose();
    });
  });

  const cleanups: (() => void)[] = [];
  return () => {
    dead = true;
    cancelAnimationFrame(raf);
    window.removeEventListener('keydown', onKey);
    window.removeEventListener('keyup', onKey);
    window.removeEventListener('blur', onBlur);
    cleanups.forEach((f) => f());
  };
});
