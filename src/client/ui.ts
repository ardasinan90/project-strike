/**
 * Interface hors partie : accueil (lobby 3D), arsenal, profil, paramètres, pause.
 *
 * Règle : aucun bouton factice. Les rubriques qui n'existent pas encore
 * (Agents, Boutique, Classement, Battle Pass, modes multijoueur) sont
 * visibles mais désactivées, avec la phase où elles arrivent.
 */
import type { Game, GameState } from './game';
import { WEAPONS, WEAPON_LIST, CATEGORIES, displayStats } from '../shared/weapons';
import { MODES, ModeInfo, modeArt } from './modes';
import { cleanName } from '../shared/net';
import { GunPreview } from './render/thumbnails';
import { ensureGunThumbs, gunCard, statBars, catLabel } from './weaponUi';
import { REWARDS } from '../shared/progression';
import { Settings, defaultSettings } from './settings';
import { SKINS, RARITY, skinPrice, findSkin } from '../shared/cosmetics';
import { lookFor } from './skins';
import { renderThumbnails } from './render/thumbnails';

const LOGO = `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 8h30l-8 10H18l-4 6h12l-10 16H6l8-14H8z" fill="#e8251a"/><path d="M30 24h12l-6 8h-8z" fill="#fff"/></svg>`;
const ICON = {
  credit: '<svg viewBox="0 0 20 20" class="ic cr"><circle cx="10" cy="10" r="8"/><path d="M12.5 7.2A3.6 3.6 0 1 0 12.5 12.8" fill="none" stroke="#3a2a00" stroke-width="2"/></svg>',
  crystal: '<svg viewBox="0 0 20 20" class="ic cy"><path d="M10 1l6 6-6 12L4 7z"/><path d="M4 7h12M10 1v18" stroke="rgba(255,255,255,.45)" stroke-width="1" fill="none"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z M10 21h4" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
  gear: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" stroke="currentColor" stroke-width="2"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z" fill="currentColor"/></svg>',
  lock: '<svg viewBox="0 0 24 24" class="lk"><rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
};

type Tab = 'play' | 'modes' | 'room' | 'skins' | 'arsenal' | 'profile';
const NAV: Array<{ id: Tab | null; label: string; phase?: string }> = [
  { id: 'play', label: 'Jouer' },
  { id: 'skins', label: 'Skins' },
  { id: null, label: 'Agents', phase: 'Phase 3' },
  { id: 'arsenal', label: 'Arsenal' },
  { id: null, label: 'Boutique', phase: 'Phase 7' },
  { id: null, label: 'Classement', phase: 'Multijoueur' },
  { id: null, label: 'Battle Pass', phase: 'Phase 7' },
  { id: 'profile', label: 'Profil' },
];

type SetTab = 'general' | 'graphics' | 'audio' | 'controls' | 'sens' | 'access';
const SET_TABS: Array<[SetTab, string]> = [
  ['general', 'Général'], ['graphics', 'Graphismes'], ['audio', 'Audio'],
  ['controls', 'Commandes'], ['sens', 'Sensibilité'], ['access', 'Accessibilité'],
];

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const fmtInt = (n: number) => Math.floor(n).toLocaleString('fr-FR');

export function mountUi(root: HTMLElement, game: Game) {
  const menu = document.createElement('div');
  menu.id = 'menu';
  menu.innerHTML = `
    <header class="top">
      <div class="brand">${LOGO}<b>PROJECT<br>STRIKE</b></div>
      <nav class="tabs">${NAV.map((n) => n.id
        ? `<button class="tab" data-t="${n.id}">${n.label}</button>`
        : `<button class="tab" disabled title="Disponible : ${n.phase}">${n.label}${ICON.lock}</button>`).join('')}
      </nav>
      <div class="me">
        <div class="lvl" title="Niveau et expérience"><b id="u-lvl">1</b><div><small id="u-xp">0 / 1000 XP</small><i><em id="u-xpbar"></em></i></div></div>
        <span class="cur" title="Crédits">${ICON.credit}<b id="u-cr">0</b></span>
        <span class="cur" title="Cristaux">${ICON.crystal}<b id="u-cy">0</b></span>
        <button class="ib" id="u-bell" aria-label="Notifications">${ICON.bell}<span class="dot" id="u-dot"></span></button>
        <button class="ib" id="u-gear" aria-label="Paramètres">${ICON.gear}</button>
      </div>
      <div class="notif" id="u-notif" hidden></div>
    </header>

    <section class="pane" data-p="play">
      <div class="play-col">
        <button class="big-play" id="b-modes">${ICON.play}<span><b>Jouer</b><small>Choisir un mode de jeu</small></span></button>
        <button class="quick" id="b-quick"><small>Relancer</small><b>Entraînement · Forge-7</b></button>
      </div>
      <p class="spin-hint">Glissez sur le personnage pour le faire pivoter</p>
    </section>

    <section class="pane" data-p="modes">
      <div class="modes-wrap">
        <div class="mw-head"><button class="ghost back" id="m-back">← Retour</button><h1>Modes de jeu</h1></div>
        <div class="mode-cards">${MODES.map((m) => `
          <button class="mode-card${m.available ? '' : ' locked'}" data-m="${m.id}" style="--mc:${m.color}">
            <span class="mc-art">${modeArt(m.id, m.color)}</span>
            <span class="mc-txt"><b>${m.name}</b><span>${m.tagline}</span>
              <small>${m.players} · ${m.duration}</small>
              ${m.available ? '<em class="go">Sélectionner</em>' : `<em class="lock">${ICON.lock} Bientôt</em>`}</span>
          </button>`).join('')}
        </div>
        <div class="mode-panel" id="mode-panel"></div>
      </div>
    </section>

    <section class="pane" data-p="room">
      <div class="room-wrap" id="room-wrap"></div>
    </section>

    <section class="pane" data-p="skins">
      <div class="sk-list">
        <div class="sk-head"><h1>Skins de personnage <span>(${SKINS.length})</span></h1>
          <div class="chips"><button class="chip on" data-f="all">Tous</button><button class="chip" data-f="owned">Possédés <b id="sk-count">0</b></button></div></div>
        <div class="sk-grid" id="sk-grid"></div>
      </div>
      <aside class="sk-info" id="sk-info"></aside>
    </section>

    <section class="pane" data-p="arsenal">
      <div class="ars">
        <div class="ars-main">
          <div class="ars-head"><h1>Arsenal <span>(${WEAPON_LIST.length})</span></h1>
            <input type="search" id="a-search" placeholder="Rechercher une arme…" aria-label="Rechercher une arme">
            <select id="a-sort" aria-label="Trier"><option value="price">Prix croissant</option><option value="-price">Prix décroissant</option><option value="power">Puissance (dégâts/s)</option><option value="tier">Rareté</option></select>
          </div>
          <div class="chips" id="a-cats"><button class="chip on" data-c="all">Toutes</button>${CATEGORIES.map((c) => `<button class="chip" data-c="${c.id}">${c.label}</button>`).join('')}</div>
          <div class="ars-grid" id="a-grid"></div>
        </div>
        <aside class="ars-side">
          <div class="b-prev" id="a-prev"></div>
          <div id="a-detail"></div>
        </aside>
      </div>
    </section>

    <section class="pane" data-p="profile"><div class="sheet" id="profile"></div></section>

    <div class="settings" id="settings-wrap" hidden>
      <div class="set-card">
        <aside>${SET_TABS.map(([id, l]) => `<button data-st="${id}">${l}</button>`).join('')}</aside>
        <div class="set-body"><div class="set-head"><h2 id="set-title">Paramètres</h2><button class="ib" id="set-close" aria-label="Fermer">✕</button></div><form id="settings"></form></div>
      </div>
    </div>`;
  root.appendChild(menu);

  const pause = document.createElement('div');
  pause.id = 'pause';
  pause.innerHTML = `<div class="p-card"><h2>Pause</h2>
    <button id="p-resume" class="cta">Reprendre</button>
    <button id="p-settings">Paramètres</button>
    <button id="p-quit">Quitter au menu</button>
    <p class="hint">Tab affiche le tableau des scores.</p></div>`;
  root.appendChild(pause);

  const q = <T extends HTMLElement>(s: string) => root.querySelector(s) as T;
  const profile = game.profile;

  // ---------------------------------------------------------------- Barre du haut
  const refreshTop = () => {
    const L = profile.level;
    q('#u-lvl').textContent = String(L.level);
    q('#u-xp').textContent = `${fmtInt(L.intoLevel)} / ${fmtInt(L.needed)} XP`;
    q('#u-xpbar').style.width = `${(L.intoLevel / L.needed) * 100}%`;
    q('#u-cr').textContent = fmtInt(profile.data.credits);
    q('#u-cy').textContent = fmtInt(profile.data.crystals);
    q('#u-dot').hidden = profile.unread() === 0;
    if (tab === 'profile') renderProfile();
    if (tab === 'skins') renderSkins();
  };
  profile.onChange = refreshTop;

  const notif = q('#u-notif');
  q('#u-bell').onclick = () => {
    notif.hidden = !notif.hidden;
    if (!notif.hidden) {
      const list = profile.data.notices;
      notif.innerHTML = `<h4>Notifications</h4>${list.length ? list.map((n) =>
        `<p class="${n.read ? '' : 'new'}"><span></span><small>${new Date(n.at).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })}</small></p>`).join('') : '<p>Aucune notification.</p>'}`;
      notif.querySelectorAll('p span').forEach((el, i) => (el.textContent = list[i].text));
      profile.markRead();
    }
  };

  // ---------------------------------------------------------------- Onglets
  let tab: Tab = 'play';
  const show = (t: Tab) => {
    tab = t;
    notif.hidden = true;
    menu.querySelectorAll<HTMLButtonElement>('.tab[data-t]').forEach((b) => b.classList.toggle('on', b.dataset.t === (t === 'modes' || t === 'room' ? 'play' : t)));
    menu.querySelectorAll<HTMLElement>('.pane').forEach((el) => el.classList.toggle('on', el.dataset.p === t));
    menu.classList.toggle('sheet-open', t === 'arsenal' || t === 'profile' || t === 'modes' || t === 'room');
    menu.classList.toggle('skins-open', t === 'skins');
    if (t === 'profile') renderProfile();
    if (t === 'arsenal') openArsenal();
    if (t === 'room') renderRoom();
    menu.classList.toggle('modes-open', t === 'modes');
    if (t === 'skins') openSkins();
    else game.lobby.setLook(lookFor(profile.data.equipped));
  };
  menu.querySelectorAll<HTMLButtonElement>('.tab[data-t]').forEach((b) => {
    b.onclick = () => {
      game.sfx.unlock();
      game.sfx.ui();
      show(b.dataset.t as Tab);
    };
  });

  // ---------------------------------------------------------------- Modes
  let budget: number | null = null;
  let modeSel: ModeInfo['id'] = 'training';
  const launch = (primary?: string) => game.start({ budget, primary });
  q('#b-modes').onclick = () => {
    game.sfx.unlock();
    game.sfx.ui();
    show('modes');
  };
  q('#b-quick').onclick = () => launch();
  q('#m-back').onclick = () => show('play');
  menu.querySelectorAll<HTMLButtonElement>('.mode-card').forEach((c) => {
    c.onclick = () => {
      modeSel = c.dataset.m as ModeInfo['id'];
      game.sfx.ui();
      renderModePanel();
    };
  });

  function renderModePanel() {
    menu.querySelectorAll<HTMLElement>('.mode-card').forEach((c) => c.classList.toggle('sel', c.dataset.m === modeSel));
    const m = MODES.find((x) => x.id === modeSel)!;
    const el = q('#mode-panel');
    if (m.id === 'deathmatch' || m.id === 'custom') return renderOnlinePanel(m, el);
    if (!m.available) {
      el.innerHTML = `<h2>${m.name}</h2><p class="mp-lock">${ICON.lock} ${m.lockReason}</p><p class="mp-note">${m.players} · ${m.duration}</p>`;
      return;
    }
    const s = game.settings;
    el.innerHTML = `
      <h2>${m.name}</h2>
      <div class="mp-grid">
        <div class="mp-map"><div class="map-thumb"></div><div><small>Carte</small><b>Forge-7</b><span>Zone industrielle · sites A et B</span></div></div>
        <label>Mannequin<select id="o-dummy"><option value="duel">Riposte (il tire)</option><option value="strafe">Mobile</option><option value="static">Statique</option></select></label>
        <label>Armes<select id="o-budget"><option value="free">Accès libre (test des armes)</option><option value="800">Manche simulée · 800 crédits</option><option value="2900">Manche simulée · 2 900 crédits</option><option value="4500">Manche simulée · 4 500 crédits</option><option value="9000">Manche simulée · 9 000 crédits</option></select></label>
        <label>Caméra<select id="o-cam"><option value="fps">Première personne</option><option value="tps">Troisième personne</option></select></label>
      </div>
      <p class="mp-note">Les autres cartes (Desert Vale, Frostpoint, Neon City, Harbor, Sanctuary) arrivent en phase 5.</p>
      <button class="cta" id="b-start">${ICON.play} Lancer l’entraînement</button>`;
    const dummySel = q<HTMLSelectElement>('#o-dummy');
    const camSel = q<HTMLSelectElement>('#o-cam');
    const budSel = q<HTMLSelectElement>('#o-budget');
    dummySel.value = s.dummyMode;
    camSel.value = s.camera;
    budSel.value = budget === null ? 'free' : String(budget);
    dummySel.onchange = () => {
      s.dummyMode = dummySel.value as Settings['dummyMode'];
      game.applySettings();
    };
    camSel.onchange = () => {
      s.camera = camSel.value as Settings['camera'];
      game.applySettings();
    };
    budSel.onchange = () => (budget = budSel.value === 'free' ? null : Number(budSel.value));
    q('#b-start').onclick = () => launch();
  }
  renderModePanel();

  // ---------------------------------------------------------------- En ligne
  const net = game.net;
  let netMsg = '';
  const statusText = () => {
    const st = net.status;
    if (!game.settings.serverUrl) return 'Aucun serveur configuré.';
    if (st === 'online') return `Connecté · ${Math.round(net.rtt * 1000)} ms`;
    if (st === 'connecting') return 'Connexion au serveur…';
    if (st === 'reconnecting') return 'Connexion perdue, nouvelle tentative…';
    if (st === 'error') return 'Serveur injoignable. Il peut mettre jusqu’à une minute à se réveiller : réessayez.';
    return 'Pas encore connecté.';
  };
  const connect = () => {
    game.sfx.unlock();
    net.connect(game.settings.serverUrl, profile.data.name, profile.data.equipped);
  };

  function renderOnlinePanel(m: ModeInfo, el: HTMLElement) {
    const hasUrl = !!game.settings.serverUrl;
    const common = `
      <h2>${m.name}</h2>
      <p class="net-st ${net.status}" id="net-st">${statusText()}</p>
      ${netMsg ? `<p class="net-msg" id="net-msg"></p>` : ''}
      <div class="mp-grid">
        <label>Nom affiché<input id="o-name" maxlength="16" value="${esc(profile.data.name)}"></label>
        <label>Adresse du serveur<input id="o-url" placeholder="wss://…" value="${esc(game.settings.serverUrl)}" spellcheck="false" autocapitalize="off"></label>
      </div>`;
    const body = m.id === 'deathmatch'
      ? `<p class="mp-note">Chacun pour soi sur Forge-7, armes en libre accès, réapparition en 3 s. Tirs, dégâts et scores validés par le serveur.</p>
         <button class="cta" id="b-quickdm" ${hasUrl ? '' : 'disabled'}>${ICON.play} Trouver une partie</button>`
      : `<div class="mp-grid">
           <label>Objectif<select id="o-kills"><option value="10">10 éliminations</option><option value="20">20 éliminations</option><option value="30" selected>30 éliminations</option><option value="50">50 éliminations</option></select></label>
           <label>Durée<select id="o-min"><option value="5">5 min</option><option value="10" selected>10 min</option><option value="15">15 min</option></select></label>
         </div>
         <div class="mp-row"><button class="cta" id="b-create" ${hasUrl ? '' : 'disabled'}>Créer une salle</button>
           <span class="or">ou</span>
           <input id="o-code" maxlength="5" placeholder="CODE" autocapitalize="characters" spellcheck="false" aria-label="Code de la salle">
           <button class="ghost" id="b-join" ${hasUrl ? '' : 'disabled'}>Rejoindre</button></div>`;
    el.innerHTML = common + body;
    if (netMsg) q('#net-msg').textContent = netMsg;
    const name = q<HTMLInputElement>('#o-name');
    name.onchange = () => {
      profile.data.name = cleanName(name.value);
      name.value = profile.data.name;
      profile.save();
    };
    const url = q<HTMLInputElement>('#o-url');
    url.onchange = () => {
      const v = url.value.trim();
      game.settings.serverUrl = /^wss?:\/\//i.test(v) || !v ? v : `wss://${v.replace(/^https?:\/\//i, '')}`;
      game.applySettings();
      net.close();
      renderModePanel();
    };
    const go = (msg: Parameters<typeof net.send>[0]) => {
      netMsg = '';
      connect();
      net.send(msg);
      renderModePanel();
    };
    const qb = root.querySelector('#b-quickdm') as HTMLButtonElement | null;
    if (qb) qb.onclick = () => go({ t: 'quick' });
    const cb = root.querySelector('#b-create') as HTMLButtonElement | null;
    if (cb) cb.onclick = () => go({ t: 'create', rules: { mode: 'deathmatch', killTarget: Number(q<HTMLSelectElement>('#o-kills').value), minutes: Number(q<HTMLSelectElement>('#o-min').value) } });
    const jb = root.querySelector('#b-join') as HTMLButtonElement | null;
    if (jb) jb.onclick = () => {
      const code = q<HTMLInputElement>('#o-code').value.trim().toUpperCase();
      if (!/^[A-HJ-NP-Z2-9]{5}$/.test(code)) {
        netMsg = 'Code invalide : 5 caractères (lettres et chiffres).';
        return renderModePanel();
      }
      go({ t: 'join', code });
    };
  }

  function renderRoom() {
    const room = net.room;
    const el = q('#room-wrap');
    if (!room) return;
    const me = net.id;
    const host = room.host === me;
    el.innerHTML = `
      <div class="mw-head"><button class="ghost back" id="r-leave">← Quitter la salle</button><h1>Salon privé</h1></div>
      <div class="room-card">
        <div class="room-code"><small>Code à partager</small><b>${room.code}</b><button class="ghost" id="r-copy">Copier</button></div>
        <p class="mp-note">Deathmatch · Forge-7 · premier à ${room.rules.killTarget} éliminations · ${room.rules.minutes} min</p>
        <ul class="room-list">${room.players.map((p) => `<li class="${p.id === me ? 'mine' : ''}"><span></span>${p.id === room.host ? '<em>Hôte</em>' : ''}${p.connected ? '' : '<em class="off">déconnecté</em>'}</li>`).join('')}</ul>
        <p class="mp-note">${room.players.length} / 10 joueurs${room.players.length < 2 ? ' · en attente d’autres joueurs' : ''}</p>
        ${host ? `<button class="cta" id="r-start">${ICON.play} Lancer la partie</button>` : '<p class="mp-note">En attente du lancement par l’hôte…</p>'}
        <p class="net-st ${net.status}">${statusText()}</p>
      </div>`;
    el.querySelectorAll('.room-list li span').forEach((sp, i) => (sp.textContent = room.players[i].name));
    q('#r-leave').onclick = () => {
      net.send({ t: 'leave' });
      show('modes');
    };
    q('#r-copy').onclick = () => {
      navigator.clipboard?.writeText(room.code).then(() => (q('#r-copy').textContent = 'Copié'), () => (q('#r-copy').textContent = room.code));
    };
    const st = root.querySelector('#r-start') as HTMLButtonElement | null;
    if (st) st.onclick = () => net.send({ t: 'start' });
  }

  net.on((m) => {
    if (m.t === 'error') {
      netMsg = m.msg;
      if (tab === 'modes') renderModePanel();
      else game.hud.showToast(m.msg, 3);
    } else if (m.t === 'room') {
      const room = m.room;
      if (!room) {
        if (game.online) game.quitToMenu();
        if (tab === 'room') show('modes');
        return;
      }
      if (room.state === 'playing' || room.state === 'ended') {
        if (!game.online && game.state === 'menu') {
          menu.style.display = 'none';
          game.enterOnline();
        }
      } else if (room.state === 'lobby') {
        if (game.online) game.backToRoom();
        if (game.state === 'menu') show('room');
      }
      if (tab === 'room') renderRoom();
    }
  });
  net.onStatusChange((st, detail) => {
    if (detail) netMsg = detail;
    if (st === 'error' && game.online) {
      game.quitToMenu();
      game.hud.showToast('Connexion au serveur perdue.', 3);
    }
    const el = root.querySelector('#net-st');
    if (el) {
      el.textContent = statusText();
      el.className = `net-st ${st}`;
    }
    if (tab === 'modes' && detail) renderModePanel();
  });
  game.onRoomMenu = () => show('room');

    // ---------------------------------------------------------------- Arsenal
  let aCat: string = 'all';
  let aSel = 'vk7';
  let aCompare: string | null = null;
  let arsPreview: GunPreview | null = null;
  const tierRank: Record<string, number> = { common: 0, rare: 1, epic: 2, legendary: 3, mythic: 4 };
  menu.querySelectorAll<HTMLButtonElement>('#a-cats .chip').forEach((c) => {
    c.onclick = () => {
      aCat = c.dataset.c!;
      menu.querySelectorAll('#a-cats .chip').forEach((x) => x.classList.toggle('on', x === c));
      renderArsenal();
    };
  });
  q<HTMLInputElement>('#a-search').oninput = () => renderArsenal();
  q<HTMLSelectElement>('#a-sort').onchange = () => renderArsenal();

  function openArsenal() {
    if (!arsPreview) arsPreview = new GunPreview(q('#a-prev'));
    renderArsenal();
    requestAnimationFrame(() => arsPreview!.show(aSel));
  }

  function renderArsenal() {
    const term = q<HTMLInputElement>('#a-search').value.trim().toLowerCase();
    const sort = q<HTMLSelectElement>('#a-sort').value;
    const list = WEAPON_LIST.filter((w) => (aCat === 'all' || w.category === aCat) && (!term || w.name.toLowerCase().includes(term)))
      .sort((a, b) => sort === 'price' ? a.price - b.price : sort === '-price' ? b.price - a.price
        : sort === 'power' ? displayStats(b).power - displayStats(a).power : tierRank[b.tier] - tierRank[a.tier] || a.price - b.price);
    const grid = q('#a-grid');
    grid.innerHTML = list.length ? list.map((w) => gunCard(w, aCompare === w.id ? '<span class="g-tag">Référence</span>' : '', w.id === aSel)).join('') : '<p class="empty">Aucune arme ne correspond.</p>';
    grid.querySelectorAll<HTMLButtonElement>('.gun-card').forEach((b) => {
      b.onclick = () => {
        aSel = b.dataset.w!;
        game.sfx.ui();
        renderArsenal();
        arsPreview?.show(aSel);
      };
    });
    ensureGunThumbs(grid);
    const w = WEAPONS[aSel];
    const other = aCompare && aCompare !== aSel ? WEAPONS[aCompare] : undefined;
    const r = RARITY[w.tier];
    q('#a-detail').innerHTML = `
      <div class="b-name"><span class="rar" style="--rc:${r.color}">${r.label}</span><h3>${w.name}</h3><small>${catLabel(w)} · ${fmtInt(w.price)} crédits de manche</small></div>
      <p class="b-desc">${w.description}</p>
      ${other ? `<p class="cmp-note">Écarts par rapport à la référence <b>${other.name}</b></p>` : aCompare === aSel ? '<p class="cmp-note">Référence de comparaison : sélectionnez une autre arme pour voir les écarts.</p>' : ''}
      ${statBars(w, other)}
      <div class="ars-actions">
        <button class="cta" id="a-try">Essayer en entraînement</button>
        <button class="ghost" id="a-cmp">${aCompare === aSel ? 'Retirer la référence' : aCompare ? 'Prendre comme référence' : 'Comparer avec une autre arme'}</button>
      </div>`;
    q('#a-try').onclick = () => {
      budget = null;
      launch(aSel);
    };
    q('#a-cmp').onclick = () => {
      // L'arme choisie devient la référence ; les autres affichent leur écart avec elle.
      aCompare = aCompare === aSel ? null : aSel;
      renderArsenal();
    };
  }
  q('#p-resume').onclick = () => game.resume();
  q('#p-quit').onclick = () => game.quitToMenu();
  game.onStateChangeExtra = (st) => {
    if (st === 'paused') q('#p-quit').textContent = game.online ? 'Quitter la partie' : 'Quitter au menu';
  };

  // ---------------------------------------------------------------- Skins
  const thumbs = new Map<string, string>();
  let thumbsStarted = false;
  let selected: string = profile.data.equipped ?? SKINS[0].id;
  let filter: 'all' | 'owned' = 'all';
  let confirmUntil = 0;

  function openSkins() {
    game.lobby.setLook(lookFor(selected));
    renderSkins();
    if (!thumbsStarted) {
      thumbsStarted = true;
      renderThumbnails(
        SKINS.map((k) => ({ id: k.id, look: lookFor(k.id), tint: RARITY[k.rarity].color })),
        (id, url) => {
          thumbs.set(id, url);
          const img = q<HTMLImageElement>(`#sk-grid [data-k="${id}"] img`);
          if (img) {
            img.src = url;
            img.hidden = false;
          }
        },
      );
    }
  }

  menu.querySelectorAll<HTMLButtonElement>('.sk-head .chip').forEach((c) => {
    c.onclick = () => {
      filter = c.dataset.f as 'all' | 'owned';
      menu.querySelectorAll('.sk-head .chip').forEach((x) => x.classList.toggle('on', x === c));
      renderSkins();
    };
  });

  function renderSkins() {
    const d = profile.data;
    q('#sk-count').textContent = String(d.owned.length);
    const list = SKINS.filter((k) => filter === 'all' || d.owned.includes(k.id));
    q('#sk-grid').innerHTML = list.length
      ? list.map((k) => {
        const r = RARITY[k.rarity];
        const owned = d.owned.includes(k.id);
        const eq = d.equipped === k.id;
        const url = thumbs.get(k.id);
        return `<button class="sk-card${k.id === selected ? ' sel' : ''}" data-k="${k.id}" style="--rc:${r.color}">
          <span class="sk-img"><img alt="" ${url ? `src="${url}"` : 'hidden'}></span>
          <b>${k.name}</b><em>${r.label}</em>
          <span class="sk-price">${eq ? 'Équipé' : owned ? 'Possédé' : `${ICON.credit}${fmtInt(skinPrice(k))}`}</span></button>`;
      }).join('')
      : '<p class="empty">Aucun skin possédé pour l’instant. Gagnez des crédits en duel d’entraînement.</p>';
    q('#sk-grid').querySelectorAll<HTMLButtonElement>('.sk-card').forEach((b) => {
      b.onclick = () => {
        selected = b.dataset.k!;
        confirmUntil = 0;
        game.sfx.ui();
        game.lobby.setLook(lookFor(selected));
        renderSkins();
      };
    });
    renderSkinInfo();
  }

  function renderSkinInfo() {
    const d = profile.data;
    const k = findSkin(selected)!;
    const r = RARITY[k.rarity];
    const price = skinPrice(k);
    const owned = d.owned.includes(k.id);
    const eq = d.equipped === k.id;
    const missing = price - d.credits;
    const confirming = Date.now() < confirmUntil;
    let actions: string;
    if (eq) actions = `<button class="cta" disabled>Équipé ✓</button>`;
    else if (owned) actions = `<button class="cta" id="sk-equip">Équiper</button>`;
    else if (missing > 0) actions = `<button class="cta" disabled>${ICON.credit} ${fmtInt(price)}</button><p class="sk-miss">Il vous manque ${fmtInt(missing)} crédits. Chaque élimination en duel en rapporte ${REWARDS.killCredits}.</p>`;
    else actions = `<button class="cta${confirming ? ' warn' : ''}" id="sk-buy">${confirming ? `Confirmer l’achat · ${fmtInt(price)}` : `Acheter · ${fmtInt(price)}`}</button>${confirming ? '<p class="sk-miss">Cliquez à nouveau pour confirmer.</p>' : ''}`;
    q('#sk-info').innerHTML = `
      <span class="rar" style="--rc:${r.color}">${r.label}</span>
      <h2>${k.name}</h2>
      <p>${k.description}</p>
      <h4>Inclus</h4>
      <ul><li>Apparence complète du personnage</li><li>Visible dans le lobby et en vue troisième personne</li><li>Aucun avantage en jeu</li></ul>
      <div class="sk-cost">${owned ? 'Dans votre inventaire' : `${ICON.credit}<b>${fmtInt(price)}</b><small>Solde : ${fmtInt(d.credits)}</small>`}</div>
      ${actions}
      ${d.equipped ? '<button class="ghost" id="sk-base">Revenir à la tenue standard</button>' : ''}`;
    const buy = root.querySelector('#sk-buy') as HTMLButtonElement | null;
    if (buy) buy.onclick = () => {
      if (Date.now() >= confirmUntil) {
        confirmUntil = Date.now() + 4000;
        renderSkinInfo();
        setTimeout(() => tab === 'skins' && renderSkinInfo(), 4100);
        return;
      }
      confirmUntil = 0;
      const res = profile.buy(k.id);
      if (res === 'ok') {
        game.sfx.kill();
        profile.equip(k.id);
        game.applyEquippedSkin();
        game.lobby.setLook(lookFor(selected));
      }
      renderSkins();
    };
    const equip = root.querySelector('#sk-equip') as HTMLButtonElement | null;
    if (equip) equip.onclick = () => {
      profile.equip(k.id);
      game.applyEquippedSkin();
      game.sfx.ui();
      renderSkins();
    };
    const baseBtn = root.querySelector('#sk-base') as HTMLButtonElement | null;
    if (baseBtn) baseBtn.onclick = () => {
      profile.equip(null);
      game.applyEquippedSkin();
      game.lobby.setLook(lookFor(selected));
      renderSkins();
    };
  }

  // ---------------------------------------------------------------- Profil (réel, local)
  function renderProfile() {
    const d = profile.data;
    const t = d.totals;
    const L = profile.level;
    const acc = t.shots ? Math.round((t.hits / t.shots) * 100) : 0;
    const hs = t.hits ? Math.round((t.headshots / t.hits) * 100) : 0;
    const kd = t.deaths ? (t.kills / t.deaths).toFixed(2) : t.kills.toFixed(2);
    const h = Math.floor(t.seconds / 3600);
    const m = Math.floor((t.seconds % 3600) / 60);
    const el = q('#profile');
    el.innerHTML = `
      <h1>Profil</h1>
      <p class="lead">Progression enregistrée sur cet appareil. Les comptes en ligne et l’historique des matchs arriveront avec le multijoueur.</p>
      <div class="prof-head">
        <div class="badge"><b>${L.level}</b><small>Niveau</small></div>
        <div class="prof-id">
          <label>Nom de joueur<input id="p-name" maxlength="16" value="${esc(d.name)}"></label>
          <div class="xpline"><i><em style="width:${(L.intoLevel / L.needed) * 100}%"></em></i><small>${fmtInt(L.intoLevel)} / ${fmtInt(L.needed)} XP vers le niveau ${L.level + 1}</small></div>
        </div>
      </div>
      <div class="kpis">${[
        ['Éliminations', fmtInt(t.kills)], ['Ratio É/M', kd], ['Précision', `${acc} %`], ['Tirs à la tête', `${hs} %`],
        ['Dégâts', fmtInt(t.damage)], ['Temps de jeu', `${h} h ${m} min`], ['Sessions', fmtInt(t.sessions)], ['Morts', fmtInt(t.deaths)],
      ].map(([k, v]) => `<div><small>${k}</small><b>${v}</b></div>`).join('')}</div>
      <h3>Gains</h3>
      <p class="rules">Élimination : +${REWARDS.killXp} XP et +${REWARDS.killCredits} crédits · tir à la tête : +${REWARDS.headshotBonusXp} XP et +${REWARDS.headshotBonusCredits} crédits · +${REWARDS.xpPerMinute} XP par minute de jeu · +${REWARDS.crystalsPerLevel} cristaux par niveau. Les monnaies serviront à la boutique cosmétique (Phase 7).</p>
      <button type="button" id="p-reset" class="ghost">Réinitialiser la progression</button>
      <p class="confirm" id="p-confirm" hidden>Tout effacer ? <button type="button" id="p-yes" class="ghost danger">Oui, effacer</button> <button type="button" id="p-no" class="ghost">Annuler</button></p>`;
    const name = q<HTMLInputElement>('#p-name');
    name.onchange = () => {
      d.name = name.value.trim().slice(0, 16) || 'Recrue';
      profile.save();
    };
    q('#p-reset').onclick = () => (q('#p-confirm').hidden = false);
    q('#p-no').onclick = () => (q('#p-confirm').hidden = true);
    q('#p-yes').onclick = () => {
      profile.reset();
      renderProfile();
    };
  }

  // ---------------------------------------------------------------- Paramètres
  const wrap = q('#settings-wrap');
  let setTab: SetTab = 'general';
  let fromPause = false;
  const openSettings = (pauseMode: boolean) => {
    fromPause = pauseMode;
    wrap.hidden = false;
    if (pauseMode) {
      menu.style.display = 'block';
      menu.classList.add('over');
      pause.style.display = 'none';
    }
    renderSettings();
  };
  const closeSettings = () => {
    wrap.hidden = true;
    if (fromPause) {
      fromPause = false;
      menu.style.display = 'none';
      menu.classList.remove('over');
      game.resume();
    }
  };
  q('#u-gear').onclick = () => openSettings(false);
  q('#p-settings').onclick = () => openSettings(true);
  q('#set-close').onclick = closeSettings;
  wrap.addEventListener('click', (e) => e.target === wrap && closeSettings());
  wrap.querySelectorAll<HTMLButtonElement>('[data-st]').forEach((b) => {
    b.onclick = () => {
      setTab = b.dataset.st as SetTab;
      renderSettings();
    };
  });

  function renderSettings() {
    const s = game.settings;
    wrap.querySelectorAll<HTMLButtonElement>('[data-st]').forEach((b) => b.classList.toggle('on', b.dataset.st === setTab));
    q('#set-title').textContent = SET_TABS.find(([id]) => id === setTab)![1];
    const form = q<HTMLFormElement>('#settings');
    const touch = game.touchMode;
    const body: Record<SetTab, string> = {
      general: `
        ${select('camera', 'Caméra par défaut', s.camera, [['fps', 'Première personne'], ['tps', 'Troisième personne']])}
        ${check('showFps', 'Afficher les images par seconde', s.showFps)}
        <div class="actions"><button type="button" id="s-reset" class="ghost">Rétablir tous les paramètres par défaut</button></div>`,
      graphics: `
        ${select('quality', 'Qualité graphique', s.quality, [['low', 'Faible'], ['medium', 'Moyenne'], ['high', 'Élevée'], ['ultra', 'Ultra']])}
        <p class="note">Faible : sans ombres, résolution réduite (recommandé sur téléphone). Ultra : ombres 4K et résolution maximale.</p>
        ${range('fov', 'Champ de vision', s.fov, 70, 110, 1)}`,
      audio: range('volume', 'Volume général', s.volume, 0, 1, 0.05),
      controls: touch
        ? `${range('touchScale', 'Taille des boutons', s.touchScale, 0.7, 1.4, 0.05)}
           ${range('touchOpacity', 'Opacité des boutons', s.touchOpacity, 0.3, 1, 0.05)}
           ${check('leftHanded', 'Disposition gaucher (inversée)', s.leftHanded)}
           ${check('leftFire', 'Second bouton de tir à gauche', s.leftFire)}
           ${keys([['Joystick gauche', 'Se déplacer · à fond vers l’avant : sprint'], ['Glisser à droite', 'Viser'], ['Bouton de tir', 'Tirer (glissez dessus pour viser)']])}`
        : `${keys([['ZQSD / WASD', 'Se déplacer'], ['Souris', 'Viser · clic gauche : tir · clic droit : visée'], ['Maj', 'Sprint'], ['Espace', 'Saut'], ['C / Ctrl', 'Accroupi'], ['R', 'Recharger'], ['1 · 2 · molette', 'Changer d’arme'], ['V', 'Caméra FPS / TPS'], ['Tab', 'Scores'], ['Échap', 'Pause']])}
           <p class="note">La réaffectation des touches arrive avec la refonte des interfaces (Phase 6).</p>`,
      sens: `
        ${range('mouseSens', 'Sensibilité souris', s.mouseSens, 0.2, 6, 0.05)}
        ${range('touchSens', 'Sensibilité tactile', s.touchSens, 0.2, 3, 0.05)}
        ${check('invertY', 'Inverser l’axe vertical', s.invertY)}`,
      access: `
        ${select('crosshairColor', 'Couleur du réticule', s.crosshairColor, [['#7dfc6a', 'Vert'], ['#ffffff', 'Blanc'], ['#00e5ff', 'Cyan'], ['#ffe14d', 'Jaune'], ['#ff4fd8', 'Magenta']])}
        ${check('reduceMotion', 'Réduire les mouvements (balancement d’arme, animations)', s.reduceMotion)}`,
    };
    form.innerHTML = body[setTab];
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
    const reset = form.querySelector('#s-reset') as HTMLButtonElement | null;
    if (reset) reset.onclick = () => {
      const keep = { camera: game.settings.camera, dummyMode: game.settings.dummyMode };
      Object.assign(game.settings, defaultSettings(), keep);
      game.applySettings();
      renderSettings();
    };
  }

  // ---------------------------------------------------------------- États
  const sync = (s: GameState) => {
    menu.style.display = s === 'menu' ? 'block' : 'none';
    menu.classList.remove('over');
    pause.style.display = s === 'paused' ? 'grid' : 'none';
    if (s === 'menu') {
      wrap.hidden = true;
      fromPause = false;
      refreshTop();
    }
  };
  game.onStateChange = sync;
  show('play');
  refreshTop();
  sync(game.state);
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

function select(name: string, label: string, v: string, opts: Array<[string, string]>) {
  return `<label class="row sel"><span>${label}</span><select name="${name}" id="s-${name}">${opts.map(([k, l]) => `<option value="${k}"${k === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
}

function keys(list: Array<[string, string]>) {
  return `<dl class="keys">${list.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
}
