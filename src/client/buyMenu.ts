/**
 * Menu de la phase d'achat.
 * - Solde, compte à rebours, catégories, cartes d'armes avec image.
 * - Aperçu 3D rotatif et statistiques de l'arme sélectionnée.
 * - Achat limité au solde, remplacement et annulation pendant la phase.
 * La validation est faite par `shared/economy` : localement en entraînement,
 * et par le serveur en mode compétitif (quand il existera).
 */
import { WEAPONS, WEAPON_LIST, CATEGORIES, Category } from '../shared/weapons';
import { RARITY } from '../shared/cosmetics';
import { BuyState, buyWeapon, sellBack, closeBuyPhase, BuyResult } from '../shared/economy';
import { GunPreview } from './render/thumbnails';
import { ensureGunThumbs, gunCard, statBars, fmt, catLabel } from './weaponUi';

export interface BuyMenuOptions {
  state: BuyState;
  /** Durée de la phase (s) ; null = sans limite (entraînement libre). */
  seconds: number | null;
  title: string;
  onDone: (state: BuyState, timedOut: boolean) => void;
  onSound?: (kind: 'buy' | 'error' | 'ui') => void;
}

export class BuyMenu {
  root: HTMLDivElement;
  private opts!: BuyMenuOptions;
  private cat: Category = 'rifle';
  private selected = 'vk7';
  private preview: GunPreview;
  private endsAt = 0;
  private timer = 0;
  private msg = '';

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.id = 'buy';
    this.root.hidden = true;
    this.root.innerHTML = `
      <div class="b-card">
        <header class="b-head">
          <h2 id="b-title">Phase d’achat</h2><span class="b-timer" id="b-timer"></span>
          <span class="b-funds">Crédits de manche <b id="b-funds">0</b></span>
        </header>
        <nav class="b-cats">${CATEGORIES.map((c) => `<button data-c="${c.id}">${c.label}</button>`).join('')}</nav>
        <div class="b-body">
          <div class="b-grid" id="b-grid"></div>
          <aside class="b-side">
            <div class="b-prev" id="b-prev"></div>
            <div id="b-detail"></div>
          </aside>
        </div>
        <footer class="b-foot">
          <div class="b-load" id="b-load"></div>
          <button class="cta" id="b-done">Prêt</button>
        </footer>
      </div>`;
    parent.appendChild(this.root);
    this.preview = new GunPreview(this.root.querySelector('#b-prev') as HTMLElement);
    this.root.querySelectorAll<HTMLButtonElement>('.b-cats button').forEach((b) => {
      b.onclick = () => {
        this.cat = b.dataset.c as Category;
        this.opts.onSound?.('ui');
        this.render();
      };
    });
    (this.root.querySelector('#b-done') as HTMLButtonElement).onclick = () => this.finish();
  }

  get isOpen() {
    return !this.root.hidden;
  }

  open(opts: BuyMenuOptions) {
    this.opts = opts;
    const p = opts.state.primary?.id;
    if (p) {
      this.selected = p;
      this.cat = WEAPONS[p].category;
    }
    this.msg = '';
    this.root.hidden = false;
    (this.root.querySelector('#b-title') as HTMLElement).textContent = opts.title;
    this.endsAt = opts.seconds ? performance.now() + opts.seconds * 1000 : 0;
    clearInterval(this.timer);
    if (opts.seconds) this.timer = window.setInterval(() => this.tick(), 250);
    this.tick();
    this.render();
    requestAnimationFrame(() => this.preview.show(this.selected));
  }

  private tick() {
    const el = this.root.querySelector('#b-timer') as HTMLElement;
    if (!this.endsAt) {
      el.textContent = 'Sans limite de temps';
      return;
    }
    const left = Math.max(0, Math.ceil((this.endsAt - performance.now()) / 1000));
    el.textContent = `0:${String(left).padStart(2, '0')}`;
    el.classList.toggle('low', left <= 5);
    if (left <= 0) this.finish(true);
  }

  private finish(timedOut = false) {
    if (this.root.hidden) return;
    clearInterval(this.timer);
    // En accès libre, la phase reste réouvrable (touche B) ; sinon elle se ferme.
    if (!this.opts.state.unlimited) closeBuyPhase(this.opts.state);
    this.root.hidden = true;
    this.opts.onDone(this.opts.state, timedOut);
  }

  private render() {
    const s = this.opts.state;
    (this.root.querySelector('#b-funds') as HTMLElement).textContent = s.unlimited ? 'illimités' : fmt(s.funds);
    this.root.querySelectorAll<HTMLButtonElement>('.b-cats button').forEach((b) => b.classList.toggle('on', b.dataset.c === this.cat));
    const list = WEAPON_LIST.filter((w) => w.category === this.cat).sort((a, b) => a.price - b.price);
    const grid = this.root.querySelector('#b-grid') as HTMLElement;
    grid.innerHTML = list.map((w) => {
      const equipped = s.primary?.id === w.id || s.secondary.id === w.id;
      const afford = s.unlimited || s.funds + this.refundFor(w.id) >= w.price;
      const tag = equipped ? '<span class="g-tag on">Équipée</span>' : afford ? '' : '<span class="g-tag">Trop cher</span>';
      return gunCard(w, tag, w.id === this.selected).replace('class="gun-card', `class="gun-card${afford || equipped ? '' : ' poor'}`);
    }).join('');
    grid.querySelectorAll<HTMLButtonElement>('.gun-card').forEach((b) => {
      b.onclick = () => {
        this.selected = b.dataset.w!;
        this.msg = '';
        this.opts.onSound?.('ui');
        this.render();
        this.preview.show(this.selected);
      };
      b.ondblclick = () => this.buy(b.dataset.w!);
    });
    ensureGunThumbs(this.root);
    this.renderDetail();
    this.renderLoadout();
  }

  private refundFor(id: string): number {
    const s = this.opts.state;
    const slot = WEAPONS[id].slot === 2 ? s.secondary : s.primary;
    return slot && slot.refundable ? slot.price : 0;
  }

  private renderDetail() {
    const s = this.opts.state;
    const w = WEAPONS[this.selected];
    const r = RARITY[w.tier];
    const equipped = s.primary?.id === w.id || s.secondary.id === w.id;
    const slotName = w.slot === 2 ? 'secondaire' : 'principale';
    const canAfford = s.unlimited || s.funds + this.refundFor(w.id) >= w.price;
    const btn = equipped
      ? `<button class="cta" disabled>Équipée</button>`
      : `<button class="cta" id="b-buy" ${canAfford ? '' : 'disabled'}>${s.unlimited ? 'Équiper' : `Acheter · ${fmt(w.price)}`}</button>`;
    (this.root.querySelector('#b-detail') as HTMLElement).innerHTML = `
      <div class="b-name"><span class="rar" style="--rc:${r.color}">${r.label}</span><h3>${w.name}</h3><small>${catLabel(w)} · arme ${slotName}</small></div>
      <p class="b-desc">${w.description}</p>
      ${statBars(w)}
      ${btn}
      ${this.msg ? `<p class="b-msg">${this.msg}</p>` : ''}`;
    const b = this.root.querySelector('#b-buy') as HTMLButtonElement | null;
    if (b) b.onclick = () => this.buy(w.id);
  }

  private renderLoadout() {
    const s = this.opts.state;
    const slot = (label: string, p: { id: string; refundable: boolean } | null, key: 'primary' | 'secondary') => `
      <div class="b-slot"><small>${label}</small><b>${p ? WEAPONS[p.id].name : 'Aucune'}</b>
      ${p && p.refundable && !s.unlimited ? `<button class="ghost" data-sell="${key}">Annuler</button>` : ''}</div>`;
    const el = this.root.querySelector('#b-load') as HTMLElement;
    el.innerHTML = slot('Principale', s.primary, 'primary') + slot('Secondaire', s.secondary, 'secondary');
    el.querySelectorAll<HTMLButtonElement>('[data-sell]').forEach((b) => {
      b.onclick = () => {
        sellBack(s, b.dataset.sell as 'primary' | 'secondary');
        this.opts.onSound?.('ui');
        this.render();
      };
    });
  }

  private buy(id: string) {
    const r: BuyResult = buyWeapon(this.opts.state, id);
    const msgs: Record<BuyResult, string> = {
      ok: '',
      funds: 'Solde insuffisant.',
      closed: 'La phase d’achat est terminée.',
      unknown: 'Arme inconnue.',
      owned: 'Déjà équipée.',
    };
    this.msg = msgs[r];
    this.opts.onSound?.(r === 'ok' ? 'buy' : 'error');
    this.render();
  }
}
