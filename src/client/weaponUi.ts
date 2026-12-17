/**
 * Éléments d'interface partagés par l'arsenal et le menu d'achat :
 * images des armes (générées une fois), cartes, barres de statistiques.
 */
import { WEAPON_LIST, WeaponDef, displayStats, CATEGORIES } from '../shared/weapons';
import { RARITY } from '../shared/cosmetics';
import { renderGunThumbs } from './render/thumbnails';

const thumbs = new Map<string, string>();
let started = false;

/** Lance le rendu des images (une fois) et les insère dans le DOM au fur et à mesure. */
export function ensureGunThumbs(root: ParentNode) {
  const apply = (id: string, url: string) => {
    root.querySelectorAll<HTMLImageElement>(`img[data-gun="${id}"]`).forEach((img) => {
      img.src = url;
      img.hidden = false;
    });
  };
  for (const [id, url] of thumbs) apply(id, url);
  if (started) return;
  started = true;
  renderGunThumbs(WEAPON_LIST.map((w) => w.id), (id, url) => {
    thumbs.set(id, url);
    document.querySelectorAll<HTMLImageElement>(`img[data-gun="${id}"]`).forEach((img) => {
      img.src = url;
      img.hidden = false;
    });
  });
}

export const catLabel = (w: WeaponDef) => CATEGORIES.find((c) => c.id === w.category)!.label;
export const fmt = (n: number) => Math.round(n).toLocaleString('fr-FR');

export function gunImg(id: string) {
  const url = thumbs.get(id);
  return `<img data-gun="${id}" alt="" ${url ? `src="${url}"` : 'hidden'}>`;
}

export function gunCard(w: WeaponDef, extra = '', selected = false) {
  const r = RARITY[w.tier];
  return `<button class="gun-card${selected ? ' sel' : ''}" data-w="${w.id}" style="--rc:${r.color}">
    <span class="g-img">${gunImg(w.id)}</span>
    <span class="g-row"><b>${w.name}</b><em>${r.label}</em></span>
    <span class="g-row"><small>${catLabel(w)}</small><span class="g-price">${fmt(w.price)}</span></span>${extra}</button>`;
}

const BARS: Array<[keyof ReturnType<typeof displayStats>, string, number, (v: number) => string]> = [
  ['damage', 'Dégâts', 160, (v) => String(v)],
  ['fireRate', 'Cadence', 1500, (v) => `${v} cpm`],
  ['accuracy', 'Précision', 100, (v) => String(v)],
  ['recoil', 'Recul', 100, (v) => String(v)],
  ['range', 'Portée', 70, (v) => (v >= 999 ? 'illimitée' : `${v} m`)],
  ['mobility', 'Mobilité', 100, (v) => `${v} %`],
];

/** Barres de statistiques ; avec `other`, affiche l'écart (comparaison). */
export function statBars(w: WeaponDef, other?: WeaponDef) {
  const s = displayStats(w);
  const o = other ? displayStats(other) : null;
  return `<div class="g-stats">${BARS.map(([k, label, max, f]) => {
    const v = s[k] as number;
    const pct = Math.max(3, Math.min(100, (Math.min(v, max) / max) * 100));
    let diff = '';
    if (o) {
      const d = v - (o[k] as number);
      const better = k === 'recoil' ? d < 0 : d > 0;
      if (d !== 0) diff = `<i class="${better ? 'up' : 'down'}">${d > 0 ? '+' : ''}${k === 'range' && (v >= 999 || (o[k] as number) >= 999) ? '' : fmt(d)}</i>`;
    }
    return `<div class="gs"><span>${label}</span><b><u style="width:${pct}%"></u></b><em>${f(v)}${diff}</em></div>`;
  }).join('')}
  <div class="gs-mini"><span>Chargeur <b>${w.magSize}</b>${w.pellets ? ` · ${w.pellets} plombs` : ''}</span><span>Rechargement <b>${w.reloadTime.toLocaleString('fr-FR')} s</b></span><span>Tête <b>×${w.zoneMultiplier.head}</b></span></div></div>`;
}
