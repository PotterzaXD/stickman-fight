import { WEAPONS } from '../game/weapons';

const GHOST_NEEDS = ['sword', 'firesword', 'bricksword'];
import { achName, grant } from '../achievements';
import { t, type Key } from '../i18n';
import { save } from '../save';
import { sfx } from '../sfx';
import { confirmBox, h, toast } from './dom';
import { hatIcon, outfitIcon, weaponIcon } from './icons';
import { CLOTHES, type ClothSlot } from '../game/clothes';
import { HATS } from '../game/hats';
import { coinChip } from './menu';
import { go, register } from './router';

register('shop', (root) => {
  const grid = h('div', { class: 'shop-grid' });
  const head = h('header', { class: 'page-head' });
  const tabs = h('div', { class: 'segs shop-tabs' });
  let tab: 'weapons' | 'hats' | ClothSlot = 'weapons';

  /** Shirts, pants and shoes: for your profile stickman (they don't show in matches). */
  const clothCards = (slot: ClothSlot) =>
    CLOTHES.filter((x) => x.slot === slot).map((x) => {
      const name = t(`cloth.${x.id}` as Key);
      const have = save.data.clothes.includes(x.id);
      const afford = save.data.coins >= x.price;
      const buy = async () => {
        if (!afford) return toast(t('notEnough'));
        if (!(await confirmBox(t('confirmBuy', { name, price: x.price }), t('buy'), t('back')))) return;
        if (save.data.coins < x.price) return toast(t('notEnough'));
        save.update((d) => {
          d.coins -= x.price;
          if (!d.clothes.includes(x.id)) d.clothes.push(x.id);
          // Wear it right away.
          d.outfit[slot] = x.id;
        });
        sfx.coin();
        toast(t('bought', { name }));
        render();
      };
      return h(
        'div',
        { class: `shop-card ${have ? 'have' : ''}` },
        h('div', { class: 'shop-icon' }, outfitIcon({ hat: 'none', shirt: 'none', pants: 'none', shoes: 'none', color: '#9e9e9e', [slot]: x.id }, 64, 84)),
        h('h3', {}, name),
        have ? h('span', { class: 'badge' }, `✔ ${t('owned')}`) : h('button', { class: `btn ${afford ? 'primary' : ''}`, onclick: buy }, `🪙 ${x.price}`),
      );
    });

  /** The hat shop: buy hats, then pick them for players and bots in Play. */
  const hatCards = () =>
    HATS.map((x) => {
      const name = t(`hat.${x.id}` as Key);
      const have = save.data.hats.includes(x.id);
      const afford = save.data.coins >= x.price;
      const buy = async () => {
        if (!afford) return toast(t('notEnough'));
        if (!(await confirmBox(t('confirmBuy', { name, price: x.price }), t('buy'), t('back')))) return;
        if (save.data.coins < x.price) return toast(t('notEnough'));
        save.update((d) => {
          d.coins -= x.price;
          if (!d.hats.includes(x.id)) d.hats.push(x.id);
        });
        sfx.coin();
        toast(t('bought', { name }));
        render();
      };
      return h(
        'div',
        { class: `shop-card ${have ? 'have' : ''}` },
        h('div', { class: 'shop-icon' }, hatIcon(x.id, 64)),
        h('h3', {}, name),
        have ? h('span', { class: 'badge' }, `✔ ${t('owned')}`) : h('button', { class: `btn ${afford ? 'primary' : ''}`, onclick: buy }, `🪙 ${x.price}`),
      );
    });

  const render = () => {
    head.replaceChildren(h('button', { class: 'btn ghost', onclick: () => go('menu') }, `← ${t('back')}`), h('h2', {}, t('shop')), coinChip());
    tabs.replaceChildren(
      ...(
        [
          ['weapons', `⚔️ ${t('weaponsTab')}`],
          ['hats', `🎩 ${t('hatsTab')}`],
          ['shirt', `👕 ${t('cloth.shirts')}`],
          ['pants', `👖 ${t('cloth.pantss')}`],
          ['shoes', `👟 ${t('cloth.shoess')}`],
        ] as const
      ).map(([id, label]) =>
        h(
          'button',
          {
            class: `seg ${tab === id ? 'on' : ''}`,
            onclick: () => {
              tab = id;
              render();
            },
          },
          label,
        ),
      ),
    );
    if (tab === 'shirt' || tab === 'pants' || tab === 'shoes') {
      grid.replaceChildren(h('p', { class: 'muted shop-note' }, t('clothesNote')), ...clothCards(tab));
      return;
    }
    if (tab === 'hats') {
      grid.replaceChildren(h('p', { class: 'muted shop-note' }, t('hatsNote')), ...hatCards());
      return;
    }
    grid.replaceChildren(
      // Boss-only weapons are never shown; the Treasure shows as a reward to win.
      ...WEAPONS.filter((w) => w.special !== 'boss').map((w) => {
        const name = t(`w.${w.id}` as Key);
        const have = save.data.owned.includes(w.id);
        // The Ghost Sword is free once you own the Sword, the Fire Sword and the Brick Sword (or 1,000 coins).
        const ghostFree = w.id === 'ghostsword' && GHOST_NEEDS.every((id) => save.data.owned.includes(id));
        const price = ghostFree ? 0 : w.price;
        const afford = save.data.coins >= price;
        const buy = async () => {
          if (!afford) return toast(t('notEnough'));
          if (price > 0 && !(await confirmBox(t('confirmBuy', { name, price }), t('buy'), t('back')))) return;
          if (save.data.coins < price) return toast(t('notEnough'));
          save.update((d) => {
            d.coins -= price;
            if (!d.owned.includes(w.id)) d.owned.push(w.id);
          });
          sfx.coin();
          toast(t('bought', { name }));
          // Owning every weapon earns Collector.
          for (const id of grant([])) setTimeout(() => toast(t('achNew', { name: achName(id) })), 1200);
          render();
        };
        return h(
          'div',
          { class: `shop-card ${have ? 'have' : ''}` },
          h('div', { class: 'shop-icon' }, weaponIcon(w.id, 64)),
          h('h3', {}, name),
          h('p', { class: 'muted small' }, t(`s.${w.id}` as Key)),
          w.special === 'reward'
            ? h('span', { class: 'badge' }, have ? `🏆 ${t('owned')}` : `🔒 ${t(w.id === 'mascotstick' ? 'rewardMascot' : w.id === 'trident' ? 'rewardFish' : w.id === 'jaylunch' ? 'rewardJay' : w.id === 'prosword' ? 'rewardObby' : 'rewardOnly')}`)
            : have
            ? h('span', { class: 'badge' }, w.price === 0 ? t('free') : `✔ ${t('owned')}`)
            : // The Zombie Card is for sale once you have beaten wave 10 of The Outbreak.
              w.id === 'sum_zombie' && !save.data.zombieAlly
            ? h('span', { class: 'badge' }, `🔒 ${t('zombieCardLocked')}`)
            : ghostFree
            ? h('button', { class: 'btn primary', onclick: buy }, `🎁 ${t('ghostSwordFree')}`)
            : h('div', { style: 'display:flex;flex-direction:column;gap:4px;align-items:center' }, h('button', { class: `btn ${afford ? 'primary' : ''}`, onclick: buy }, `🪙 ${w.price}`), w.id === 'ghostsword' ? h('small', { class: 'muted' }, t('ghostSwordHow')) : null),
        );
      }),
    );
  };
  render();
  root.append(h('div', { class: 'page' }, head, h('div', { class: 'page-body' }, tabs, grid)));
});
