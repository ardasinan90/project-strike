/**
 * Menus : écran principal, sélection du mode, arsenal, paramètres, pause.
 * Les rubriques non développées sont affichées comme verrouillées, avec la
 * phase prévue : rien n'est présenté comme terminé s'il ne l'est pas.
 */
import type { Game, GameState } from './game';
import { WEAPONS } from '../shared/weapons';
import { Settings, defaultSettings } from './settings';

const LOGO = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 8h30l-8 10H18l-4 6h12l-10 16H6l8-14H8z" fill="#e8251a"/><path d="M30 24h12l-6 8h-8z" fill="#fff"/></svg>`;

type Section = 'play' | 'arsenal' | 'settings';

const NAV: Array<{ id: Section | null; label: string; phase?: string }> = [
  { id: 'play', label: 'Jouer' },
  { id: null, label: 'Agents', phase: 'Phase 5' },
  { id: 'arsenal', label: 'Arsenal' },
  { id: null, label: 'Boutique', phase: 'Phase 5' },
  { id: null, label: 'Battle Pass', phase: 'Phase 5' },
  { id: null, label: 'Amis', phase: 'Phase 4' },
  { id: null, label: 'Profil', phase: 'Phase 4' },
  { id: 'settings', label: 'Paramètres' },
];

export function mountUi(root: HTMLElement, game: Game) {
  const menu = document.createElement('div');
  menu.id = 'menu';
  menu.innerHTML = `
    <aside class="m-side">
      <div class="m-logo">${LOGO}<div><b>PROJECT</b><b>STRIKE</b></div></div>
      <nav>${NAV.map((n, i) =>
        `<button class="m-nav${i === 0 ? ' on' : ''}" ${n.id ? `data-s="${n.id}"` : 'disabled'}>${n.label}${n.phase ? `<em>${n.phase}</em>` : ''}</button>`).join('')}
      </nav>
      <p class="m-ver">Prototype · Phase 1 — duel local</p>
    </aside>
    <main class="m-main">
      <section data-p="play" class="on">
        <h1>Duel d'entraînement</h1>
        <p class="lead">Carte industrielle Forge-7, deux sites. Un mannequin vous attend : statique, mobile ou en riposte.</p>
        <div class="m-opts">
          <label>Mannequin
            <select id="o-dummy">
              <option value="duel">Riposte (il tire)</option>
              <option value="strafe">Mobile</option>
              <option value="static">Statique</option>
            </select></label>
          <label>Caméra
            <select id="o-cam"><option value="fps">Première personne</option><option value="tps">Troisième personne</option></select></label>
        </div>
        <button id="b-start" class="cta">Lancer le duel</button>
        <div class="m-modes">
          ${[['Classé 5v5', 'Attaque / défense', 'Phase 4'], ['Non classé 5v5', 'Sans enjeu de rang', 'Phase 3'],
            ['Match à mort par équipe', 'Échauffement', 'Phase 3'], ['Partie privée', 'Avec code d’accès', 'Phase 4']]
            .map(([t, d, ph]) => `<div class="mode locked"><b>${t}</b><span>${d}</span><em>${ph} · multijoueur</em></div>`).join('')}
        </div>
        <div class="m-keys" id="keys"></div>
      </section>
      <section data-p="arsenal">
        <h1>Arsenal</h1>
        <p class="lead">Armes jouables dans ce prototype. SMG et fusil de précision arrivent en Phase 2.</p>
        <div class="m-guns">${Object.values(WEAPONS).map((w) => `
          <article><h3>${w.name}</h3><p>${w.mode === 'auto' ? 'Automatique' : 'Semi-automatique'} · emplacement ${w.slot}</p>
          ${bar('Dégâts', w.damage, 40)}${bar('Cadence', w.rpm, 900, `${w.rpm} cpm`)}
          ${bar('Chargeur', w.magSize, 40)}${bar('Précision', Math.round((1 - w.spread.base / 0.01) * 100), 100, '')}
          <p class="mult">Tête ×${w.zoneMultiplier.head} · Corps ×1 · Jambes ×${w.zoneMultiplier.legs} · Recharge ${w.reloadTime} s</p></article>`).join('')}
        </div>
      </section>
      <section data-p="settings"><h1>Paramètres</h1><form id="settings" class="m-set"></form></section>
    </main>`;
  root.appendChild(menu);

  const pause = document.createElement('div');
  pause.id = 'pause';
  pause.innerHTML = `<div class="p-card"><h2>Pause</h2>
    <button id="p-resume" class="cta">Reprendre</button>
    <button id="p-settings">Paramètres</button>
    <button id="p-quit">Quitter au menu</button>
    <p class="hint">Astuce : Tab affiche le tableau des scores.</p></div>`;
  root.appendChild(pause);

  const q = <T extends HTMLElement>(s: string) => root.querySelector(s) as T;
  const dummySel = q<HTMLSelectElement>('#o-dummy');
  const camSel = q<HTMLSelectElement>('#o-cam');
  dummySel.value = game.settings.dummyMode;
  camSel.value = game.settings.camera;
  dummySel.onchange = () => {
    game.settings.dummyMode = dummySel.value as Settings['dummyMode'];
    game.applySettings();
  };
  camSel.onchange = () => {
    game.settings.camera = camSel.value as Settings['camera'];
    game.applySettings();
  };

  q('#keys').innerHTML = game.touchMode
    ? keys([['Joystick gauche', 'Se déplacer (poussez à fond vers l’avant : sprint)'], ['Glisser à droite', 'Viser'], ['Bouton tir', 'Tirer (glissez dessus pour viser en même temps)'], ['Viseur', 'Visée épaulée'], ['Silhouette', 'Caméra FPS / TPS']])
    : keys([['ZQSD / WASD', 'Se déplacer'], ['Souris', 'Viser · clic gauche : tir · clic droit : visée'], ['Maj', 'Sprint'], ['Espace', 'Saut'], ['C / Ctrl', 'Accroupi'], ['R', 'Recharger'], ['1 · 2 · molette', 'Changer d’arme'], ['V', 'Caméra FPS / TPS'], ['Tab', 'Scores'], ['Échap', 'Pause']]);

  let section: Section = 'play';
  let settingsFromPause = false;
  const show = (s: Section) => {
    section = s;
    menu.querySelectorAll('.m-nav').forEach((b) => b.classList.toggle('on', (b as HTMLElement).dataset.s === s));
    menu.querySelectorAll('section').forEach((el) => el.classList.toggle('on', (el as HTMLElement).dataset.p === s));
    if (s === 'settings') renderSettings();
  };
  menu.querySelectorAll<HTMLButtonElement>('.m-nav[data-s]').forEach((b) => {
    b.onclick = () => {
      game.sfx.unlock();
      game.sfx.ui();
      show(b.dataset.s as Section);
    };
  });

  q('#b-start').onclick = () => game.start();
  q('#p-resume').onclick = () => game.resume();
  q('#p-quit').onclick = () => game.quitToMenu();
  q('#p-settings').onclick = () => {
    settingsFromPause = true;
    menu.classList.add('over');
    menu.style.display = 'grid';
    pause.style.display = 'none';
    show('settings');
  };

  const syncVisibility = (s: GameState) => {
    menu.style.display = s === 'menu' ? 'grid' : 'none';
    menu.classList.remove('over');
    pause.style.display = s === 'paused' ? 'grid' : 'none';
    if (s === 'menu') {
      settingsFromPause = false;
      show(section === 'settings' ? 'play' : section);
    }
  };
  game.onStateChange = syncVisibility;
  syncVisibility(game.state);

  // ---------------------------------------------------------------- Paramètres
  function renderSettings() {
    const s = game.settings;
    const form = q<HTMLFormElement>('#settings');
    form.innerHTML = `
      <fieldset><legend>Commandes</legend>
        ${range('mouseSens', 'Sensibilité souris', s.mouseSens, 0.2, 6, 0.05)}
        ${range('touchSens', 'Sensibilité tactile', s.touchSens, 0.2, 3, 0.05)}
        ${check('invertY', 'Inverser l’axe vertical', s.invertY)}
      </fieldset>
      <fieldset><legend>Affichage</legend>
        ${range('fov', 'Champ de vision', s.fov, 70, 110, 1)}
        <label class="row"><span>Qualité graphique</span><select name="quality">
          ${(['low', 'medium', 'high'] as const).map((v) => `<option value="${v}"${s.quality === v ? ' selected' : ''}>${{ low: 'Basse (mobile)', medium: 'Moyenne', high: 'Haute' }[v]}</option>`).join('')}
        </select></label>
        ${check('showFps', 'Afficher les images/seconde', s.showFps)}
        ${range('volume', 'Volume', s.volume, 0, 1, 0.05)}
      </fieldset>
      <fieldset><legend>Tactile</legend>
        ${range('touchScale', 'Taille des boutons', s.touchScale, 0.7, 1.4, 0.05)}
        ${range('touchOpacity', 'Opacité des boutons', s.touchOpacity, 0.3, 1, 0.05)}
        ${check('leftHanded', 'Disposition gaucher (inversée)', s.leftHanded)}
        ${check('leftFire', 'Second bouton de tir à gauche', s.leftFire)}
      </fieldset>
      <div class="set-actions">
        <button type="button" id="s-reset">Valeurs par défaut</button>
        ${settingsFromPause ? '<button type="button" class="cta" id="s-back">Retour à la partie</button>' : ''}
      </div>`;
    form.oninput = (e) => {
      const el = e.target as HTMLInputElement | HTMLSelectElement;
      const key = el.name as keyof Settings;
      if (!key) return;
      const val = el instanceof HTMLInputElement && el.type === 'checkbox' ? el.checked : el instanceof HTMLInputElement && el.type === 'range' ? Number(el.value) : el.value;
      (game.settings as any)[key] = val;
      const out = form.querySelector(`output[for="${key}"]`);
      if (out) out.textContent = fmt(key, Number(val));
      game.applySettings();
    };
    form.onsubmit = (e) => e.preventDefault();
    (form.querySelector('#s-reset') as HTMLButtonElement).onclick = () => {
      const keep = { camera: game.settings.camera, dummyMode: game.settings.dummyMode };
      Object.assign(game.settings, defaultSettings(), keep);
      game.applySettings();
      renderSettings();
    };
    const back = form.querySelector('#s-back') as HTMLButtonElement | null;
    if (back) back.onclick = () => {
      settingsFromPause = false;
      menu.style.display = 'none';
      menu.classList.remove('over');
      game.resume();
    };
  }
}

function fmt(key: string, v: number) {
  if (key === 'fov') return `${v}°`;
  if (key === 'volume' || key === 'touchOpacity') return `${Math.round(v * 100)} %`;
  if (key === 'touchScale') return `×${v.toFixed(2)}`;
  return v.toFixed(2);
}

function range(name: string, label: string, v: number, min: number, max: number, step: number) {
  return `<label class="row"><span>${label}</span><input type="range" name="${name}" id="s-${name}" min="${min}" max="${max}" step="${step}" value="${v}"><output for="${name}">${fmt(name, v)}</output></label>`;
}

function check(name: string, label: string, v: boolean) {
  return `<label class="row chk"><span>${label}</span><input type="checkbox" name="${name}" id="s-${name}"${v ? ' checked' : ''}></label>`;
}

function bar(label: string, v: number, max: number, text?: string) {
  const pct = Math.max(4, Math.min(100, (v / max) * 100));
  return `<div class="stat"><span>${label}</span><i><b style="width:${pct}%"></b></i><em>${text ?? v}</em></div>`;
}

function keys(list: Array<[string, string]>) {
  return `<h3>Commandes</h3><dl>${list.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}
