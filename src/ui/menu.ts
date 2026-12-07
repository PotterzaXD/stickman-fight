import { outfitIcon } from './icons';
import { profileName } from './profile';
import { onUserChange } from '../cloud';
import { BOT_COLORS, Game, type FighterSpec } from '../game/game';
import { BUILTIN_MAPS } from '../game/maps';
import type { Difficulty } from '../game/types';
import { SHOP_WEAPONS } from '../game/weapons';
import { t } from '../i18n';
import { save } from '../save';
import { checkKey, grant, hasKey } from '../achievements';
import { h, shareLink, toast } from './dom';
import { startLoop } from './loop';
import { go, register } from './router';

function demoGame(): Game {
  const map = BUILTIN_MAPS[Math.floor(Math.random() * BUILTIN_MAPS.length)];
  const diffs: Difficulty[] = ['medium', 'hard'];
  const specs: FighterSpec[] = Array.from({ length: 5 }, (_, i) => ({
    name: '',
    color: BOT_COLORS[i],
    team: i,
    human: false,
    weapon: SHOP_WEAPONS[Math.floor(Math.random() * SHOP_WEAPONS.length)].id,
    difficulty: diffs[i % 2],
    playerIndex: -1,
  }));
  return new Game(map, specs, { mode: 'ffa', fallMode: 'bounce', demo: true });
}

export function coinChip() {
  const el = h('div', { class: 'chip coin' }, `🪙 ${save.data.coins}`);
  return el;
}

/** The goodbye letter from Taratorn (top left of the main menu). Shown word for word, in English in both languages. */
const LETTER = `To All Players,

I am truly grateful to everyone who has played and supported this game.

I have decided that I will no longer continue developing this game, as I am moving on to a new project called "Stick Adventure." This means there will be no more updates for this game.

However, you are still welcome to continue playing it. The game will remain available, but please do not expect any new content or features in the future.

Thank you all for being part of this journey. Your support means a lot to me.

Sincerely,
Taratorn`;

export function showLetter() {
  const wrap = h(
    'div',
    { class: 'modal-wrap' },
    h('div', { class: 'modal letter' }, h('h2', {}, '✉️ Letter'), h('p', { class: 'letter-text' }, LETTER), h('button', { class: 'btn primary', onclick: () => wrap.remove() }, t('close'))),
  );
  document.body.append(wrap);
}

/** Who made the game. */
export function showCredits() {
  const row = (role: string, name: string) => h('div', { class: 'credit-row' }, h('small', { class: 'muted' }, role), h('b', {}, name));
  const wrap = h(
    'div',
    { class: 'modal-wrap' },
    h(
      'div',
      { class: 'modal credits' },
      h('h2', {}, `⭐ ${t('credits')}`),
      row(t('creditCreator'), 'Taratorn'),
      row(t('creditHelper'), 'PotterzaXD'),
      h('button', { class: 'btn primary', onclick: () => wrap.remove() }, t('close')),
    ),
  );
  document.body.append(wrap);
}

export function shareGame() {
  void shareLink(location.origin + location.pathname, t('title'), t('shareText'), t('linkCopied'));
}

register('menu', (root) => {
  // Catch up on Collector for weapons owned before achievements existed.
  grant([]);
  // Everything done (achievements can also come from the shop): the Tome Key.
  if (checkKey()) setTimeout(() => toast(`🗝️ ${t('keyGot')}`), 300);
  // Beat wave 10 of The Outbreak and came back to the menu: the zombie ally is unlocked.
  if (save.data.pendingZombie) {
    save.update((d) => {
      d.pendingZombie = false;
      d.zombieAlly = true;
    });
    setTimeout(() => toast(t('obZombieUnlocked')), 300);
  }
  const canvas = h('canvas', { class: 'bg-canvas' });
  let game = demoGame();
  let restartAt = 0;
  game.onOver = () => (restartAt = performance.now() + 1500);
  const loop = startLoop(canvas, () => {
    if (restartAt && performance.now() > restartAt) {
      restartAt = 0;
      game = demoGame();
      game.onOver = () => (restartAt = performance.now() + 1500);
    }
    return game;
  });

  // Your name at the top right opens your profile.
  const account = h('button', { class: 'chip profile-chip', onclick: () => go('profile') });
  const paintAccount = () => {
    account.replaceChildren(outfitIcon(save.data.outfit, 22, 30), h('span', {}, profileName()));
  };
  paintAccount();
  onUserChange(paintAccount);

  root.append(
    canvas,
    h(
      'div',
      { class: 'menu' },
      h('div', { class: 'topbar' }, h('button', { class: 'chip letter-btn', onclick: showLetter }, '✉️ Letter'), coinChip(), h('div', { class: 'spacer' }), account, h('button', { class: 'chip', onclick: shareGame }, `🔗 ${t('share')}`)),
      h(
        'div',
        { class: 'menu-center' },
        h('h1', { class: 'logo' }, t('title')),
        h('p', { class: 'tagline' }, t('tagline')),
        h(
          'div',
          { class: 'menu-buttons' },
          h('button', { class: 'btn big primary', onclick: () => go('lobby') }, `⚔️ ${t('play')}`),
          h('button', { class: 'btn big online', onclick: () => go('online') }, `🌐 ${t('online')}`),
          h('button', { class: 'btn big friends', onclick: () => go('friends') }, `👥 ${t('friends')}`),
          // The Outbreak and Tower Defense live in Other fun modes.
          h('button', { class: 'btn big outbreak fun', onclick: () => go('funModes') }, `🎉 ${t('funModes')}`),
          // Stick Brawl, WORST Stickman Fighter (v.1 and v.2) and Stick Arena all live in Other Versions.
          h('button', { class: 'btn big versions', onclick: () => go('versions') }, `🕹️ ${t('otherVersions')}`),
        ),
        // The smaller buttons in one tidy row.
        h(
          'div',
          { class: 'menu-tools' },
          h('button', { class: 'btn', onclick: () => go('shop') }, `🛒 ${t('shop')}`),
          h('button', { class: 'btn', onclick: () => go('sandbox') }, `🧪 ${t('sandbox')}`),
          h('button', { class: 'btn', onclick: () => go('achievements') }, `🏆 ${t('achievements')}`),
          h('button', { class: 'btn', onclick: () => go('maps') }, `🗺️ ${t('editor')}`),
          h('button', { class: 'btn', onclick: () => go('settings') }, `⚙️ ${t('settings')}`),
          // The small 1D tab: only with the Tome Key.
          hasKey() ? h('button', { class: 'btn one-d-tab', onclick: () => go('oneD') }, `🗝️ ${t('oneD')}`) : null,
          // 3D mode: also opened by the Tome Key.
          hasKey() ? h('button', { class: 'btn three-d-tab', onclick: () => go('threeD') }, `🧊 ${t('threeD')}`) : null,
        ),
        h(
          'div',
          { class: 'menu-foot' },
          h('details', { class: 'howto' }, h('summary', {}, t('howTo')), h('p', {}, t('howToText'))),
          h('button', { class: 'chip credits-btn', onclick: showCredits }, `⭐ ${t('credits')}`),
        ),
      ),
    ),
  );
  return () => loop.stop();
});
