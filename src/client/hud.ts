/**
 * Interface en jeu (DOM) : réticule dynamique, santé, munitions, score,
 * minuteur, mini-carte, marqueurs de touche, chiffres de dégâts, fil d'éliminations
 * et tableau des scores (Tab).
 */
import { MAP_BOXES, SITES, MAP_BOUNDS } from '../shared/mapData';
import type { V3 } from '../shared/math';
import type { RoomInfo } from '../shared/net';

export interface Stats {
  kills: number;
  deaths: number;
  shots: number;
  hits: number;
  headshots: number;
  damage: number;
}

export const emptyStats = (): Stats => ({ kills: 0, deaths: 0, shots: 0, hits: 0, headshots: 0, damage: 0 });

const $ = <T extends HTMLElement>(root: ParentNode, sel: string) => root.querySelector(sel) as T;

export class Hud {
  root: HTMLDivElement;
  private ch: HTMLDivElement;
  private hp: HTMLElement;
  private hpBar: HTMLElement;
  private ammo: HTMLElement;
  private reserve: HTMLElement;
  private wname: HTMLElement;
  private reloadBar: HTMLElement;
  private timer: HTMLElement;
  private scoreL: HTMLElement;
  private scoreR: HTMLElement;
  private hitm: HTMLElement;
  private vignette: HTMLElement;
  private feed: HTMLElement;
  private dmgLayer: HTMLElement;
  private board: HTMLElement;
  private toast: HTMLElement;
  private fps: HTMLElement;
  private camTag: HTMLElement;
  private mini: HTMLCanvasElement;
  private miniBase: HTMLCanvasElement;
  private hitT = 0;
  private hurtT = 0;
  private toastT = 0;

  constructor(parent: HTMLElement) {
    this.root = document.createElement('div');
    this.root.id = 'hud';
    this.root.innerHTML = `
      <div class="h-top">
        <div class="h-team you"><span class="lbl">Vous</span><b class="sl">0</b></div>
        <div class="h-timer"><span class="t">00:00</span><span class="m">Duel d'entraînement</span></div>
        <div class="h-team foe"><b class="sr">0</b><span class="lbl">Mannequin</span></div>
      </div>
      <canvas class="h-mini" width="180" height="180" aria-label="Mini-carte"></canvas>
      <div class="h-feed"></div>
      <div class="h-cam"></div>
      <div class="h-fps"></div>
      <div class="h-scope"><i></i></div>
      <div class="h-charge"><i></i></div>
      <div class="h-ch"><i class="l"></i><i class="r"></i><i class="u"></i><i class="d"></i><i class="dot"></i></div>
      <div class="h-hit"><i></i><i></i><i></i><i></i></div>
      <div class="h-dmg"></div>
      <div class="h-vig"></div>
      <div class="h-hp"><span class="ico">+</span><b>100</b><div class="bar"><i></i></div></div>
      <div class="h-ammo"><div class="w">VK-7 Faucon</div><div class="n"><b>30</b><span>/ 90</span></div><div class="rl"><i></i></div></div>
      <div class="h-toast"></div>
      <div class="h-reward"></div>
      <div class="h-level"></div>
      <div class="h-board" hidden></div>
      <div class="h-end" hidden></div>`;
    parent.appendChild(this.root);
    this.ch = $(this.root, '.h-ch');
    this.hp = $(this.root, '.h-hp b');
    this.hpBar = $(this.root, '.h-hp .bar i');
    this.ammo = $(this.root, '.h-ammo .n b');
    this.reserve = $(this.root, '.h-ammo .n span');
    this.wname = $(this.root, '.h-ammo .w');
    this.reloadBar = $(this.root, '.h-ammo .rl');
    this.timer = $(this.root, '.h-timer .t');
    this.scoreL = $(this.root, '.sl');
    this.scoreR = $(this.root, '.sr');
    this.hitm = $(this.root, '.h-hit');
    this.vignette = $(this.root, '.h-vig');
    this.feed = $(this.root, '.h-feed');
    this.dmgLayer = $(this.root, '.h-dmg');
    this.board = $(this.root, '.h-board');
    this.toast = $(this.root, '.h-toast');
    this.fps = $(this.root, '.h-fps');
    this.camTag = $(this.root, '.h-cam');
    this.mini = $(this.root, '.h-mini');
    this.miniBase = this.drawMiniBase();
  }

  show(on: boolean) {
    this.root.style.display = on ? 'block' : 'none';
  }

  /** Écart du réticule en pixels à partir de la dispersion (radians) et du champ de vision. */
  setCrosshair(spreadRad: number, fovDeg: number, viewH: number, visible: boolean) {
    const px = (Math.tan(spreadRad) / Math.tan((fovDeg * Math.PI) / 360)) * (viewH / 2);
    this.ch.style.setProperty('--gap', `${Math.min(80, 4 + px).toFixed(1)}px`);
    this.ch.style.opacity = visible ? '1' : '0';
  }

  setHealth(hp: number) {
    this.hp.textContent = String(Math.ceil(hp));
    this.hpBar.style.width = `${hp}%`;
    this.hp.parentElement!.classList.toggle('low', hp <= 30);
  }

  setAmmo(name: string, mag: number, magSize: number, reserve: number, reload: number | null) {
    this.wname.textContent = name;
    this.ammo.textContent = String(mag);
    this.reserve.textContent = `/ ${reserve}`;
    this.ammo.classList.toggle('low', mag <= Math.ceil(magSize * 0.25));
    this.reloadBar.style.setProperty('--p', reload === null ? '0' : String(reload));
    this.reloadBar.classList.toggle('on', reload !== null);
  }

  setScore(you: number, foe: number, seconds: number) {
    this.scoreL.textContent = String(you);
    this.scoreR.textContent = String(foe);
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    this.timer.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  setCameraTag(text: string) {
    this.camTag.textContent = text;
  }

  setFps(text: string | null) {
    this.fps.textContent = text ?? '';
    this.fps.style.display = text ? 'block' : 'none';
  }

  hitMarker(head: boolean, kill: boolean) {
    this.hitT = kill ? 0.35 : 0.18;
    this.hitm.className = `h-hit on${head ? ' head' : ''}${kill ? ' kill' : ''}`;
  }

  hurt(fromScreenAngle: number) {
    this.hurtT = 0.6;
    this.vignette.style.setProperty('--a', `${fromScreenAngle}rad`);
  }

  damageNumber(x: number, y: number, amount: number, head: boolean) {
    const el = document.createElement('div');
    el.className = `dn${head ? ' head' : ''}`;
    el.textContent = String(amount);
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    this.dmgLayer.appendChild(el);
    setTimeout(() => el.remove(), 800);
  }

  killFeed(text: string, mine: boolean) {
    const el = document.createElement('div');
    el.className = `kf${mine ? ' me' : ''}`;
    el.textContent = text;
    this.feed.prepend(el);
    while (this.feed.children.length > 4) this.feed.lastElementChild!.remove();
    setTimeout(() => el.remove(), 4000);
  }

  /** Jauge de charge / mise en rotation sous le réticule (null = masquée). */
  setCharge(p: number | null) {
    const el = this.root.querySelector('.h-charge') as HTMLElement;
    el.classList.toggle('on', p !== null);
    if (p !== null) el.style.setProperty('--p', String(p));
  }

  /** Vue à travers la lunette (snipers) quand la visée est complète. */
  setScope(on: boolean) {
    this.root.classList.toggle('scoped', on);
  }

  setCrosshairColor(c: string) {
    this.ch.style.setProperty('--chc', c);
  }

  /** Gains affichés sous le réticule après une élimination. */
  reward(text: string, head: boolean) {
    const el = this.root.querySelector('.h-reward') as HTMLElement;
    const item = document.createElement('div');
    item.className = `rw${head ? ' head' : ''}`;
    item.innerHTML = `<b>${head ? 'Tir à la tête' : 'Élimination'}</b><span></span>`;
    (item.querySelector('span') as HTMLElement).textContent = text;
    el.prepend(item);
    setTimeout(() => item.remove(), 2200);
  }

  levelUp(level: number) {
    const el = this.root.querySelector('.h-level') as HTMLElement;
    el.innerHTML = `<small>Niveau supérieur</small><b>${level}</b>`;
    el.classList.remove('on');
    void el.offsetWidth;
    el.classList.add('on');
  }

  showToast(text: string, seconds = 2) {
    this.toast.textContent = text;
    this.toastT = seconds;
    this.toast.classList.add('on');
  }

  showBoard(on: boolean, stats: Stats, elapsed: number) {
    this.board.hidden = !on;
    if (!on) return;
    const acc = stats.shots ? Math.round((stats.hits / stats.shots) * 100) : 0;
    const hs = stats.hits ? Math.round((stats.headshots / stats.hits) * 100) : 0;
    const kd = stats.deaths ? (stats.kills / stats.deaths).toFixed(2) : stats.kills.toFixed(2);
    const rows: Array<[string, string]> = [
      ['Éliminations', String(stats.kills)],
      ['Morts', String(stats.deaths)],
      ['Ratio É/M', kd],
      ['Précision', `${acc} %`],
      ['Tirs à la tête', `${hs} %`],
      ['Dégâts infligés', String(stats.damage)],
      ['Durée', `${Math.floor(elapsed / 60)} min ${Math.floor(elapsed % 60)} s`],
    ];
    this.board.innerHTML = `<h3>Tableau des scores</h3><p class="sub">Statistiques locales de cette session (non sauvegardées en ligne).</p>
      <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl>`;
  }

  /** Bandeau du haut en ligne : nom du meneur adverse et objectif ; null = hors ligne. */
  setOnline(info: { leader: string; target: number } | null) {
    const foe = this.root.querySelector('.h-team.foe .lbl') as HTMLElement;
    const mode = this.root.querySelector('.h-timer .m') as HTMLElement;
    if (!info) {
      foe.textContent = 'Mannequin';
      mode.textContent = 'Duel d’entraînement';
      this.root.classList.remove('online');
      return;
    }
    this.root.classList.add('online');
    if (foe.textContent !== info.leader) foe.textContent = info.leader;
    const m = `Deathmatch · premier à ${info.target}`;
    if (mode.textContent !== m) mode.textContent = m;
  }

  /** Tableau des scores en ligne (Tab). */
  showRoomBoard(on: boolean, room: RoomInfo, me: number) {
    this.board.hidden = !on;
    if (!on) return;
    const rows = [...room.players].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
    this.board.innerHTML = `<h3>Deathmatch</h3><p class="sub">Salle ${room.code} · premier à ${room.rules.killTarget} éliminations · scores validés par le serveur</p>
      <table class="rb"><thead><tr><th>Joueur</th><th>É</th><th>M</th><th>Ping</th></tr></thead><tbody>${rows.map((r) =>
        `<tr class="${r.id === me ? 'mine' : ''}${r.connected ? '' : ' off'}"><td></td><td>${r.kills}</td><td>${r.deaths}</td><td>${r.connected ? r.ping : '—'}</td></tr>`).join('')}</tbody></table>`;
    this.board.querySelectorAll('tbody td:first-child').forEach((td, i) => (td.textContent = rows[i].name + (rows[i].connected ? '' : ' (déconnecté)')));
  }

  /** Écran de fin de partie (quelques secondes). */
  showEnd(title: string, sub: string, room: RoomInfo, me: number, foot: string) {
    const el = this.root.querySelector('.h-end') as HTMLElement;
    const rows = [...room.players].sort((a, b) => b.kills - a.kills);
    el.innerHTML = `<h2></h2><p class="sub"></p><table class="rb"><thead><tr><th>#</th><th>Joueur</th><th>É</th><th>M</th></tr></thead><tbody>${rows.map((r, i) =>
      `<tr class="${r.id === me ? 'mine' : ''}"><td>${i + 1}</td><td></td><td>${r.kills}</td><td>${r.deaths}</td></tr>`).join('')}</tbody></table><p class="foot"></p>`;
    (el.querySelector('h2') as HTMLElement).textContent = title;
    (el.querySelector('.sub') as HTMLElement).textContent = sub;
    (el.querySelector('.foot') as HTMLElement).textContent = foot;
    el.querySelectorAll('tbody td:nth-child(2)').forEach((td, i) => (td.textContent = rows[i].name));
    el.hidden = false;
    setTimeout(() => (el.hidden = true), 11000);
  }

  /** Mise à jour par image : animations temporisées et mini-carte. */
  tick(dt: number, player: { pos: V3; yaw: number }, foe: { pos: V3; alive: boolean } | null) {
    this.hitT = Math.max(0, this.hitT - dt);
    if (this.hitT === 0) this.hitm.classList.remove('on');
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.vignette.style.opacity = String(Math.min(1, this.hurtT * 1.6));
    if (this.toastT > 0) {
      this.toastT -= dt;
      if (this.toastT <= 0) this.toast.classList.remove('on');
    }
    this.drawMini(player, foe);
  }

  private drawMiniBase(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = c.height = 360;
    const g = c.getContext('2d')!;
    const sx = 360 / (MAP_BOUNDS.maxX - MAP_BOUNDS.minX + 4);
    const tx = (x: number) => (x - MAP_BOUNDS.minX + 2) * sx;
    const tz = (z: number) => (z - MAP_BOUNDS.minZ + 2 + 3) * sx;
    g.fillStyle = 'rgba(20,24,28,0.85)';
    g.fillRect(0, 0, 360, 360);
    g.fillStyle = 'rgba(80,90,100,0.6)';
    g.fillRect(tx(MAP_BOUNDS.minX), tz(MAP_BOUNDS.minZ), tx(MAP_BOUNDS.maxX) - tx(MAP_BOUNDS.minX), tz(MAP_BOUNDS.maxZ) - tz(MAP_BOUNDS.minZ));
    for (const s of SITES) {
      g.fillStyle = 'rgba(242,195,24,0.16)';
      g.fillRect(tx(s.min[0]), tz(s.min[1]), tx(s.max[0]) - tx(s.min[0]), tz(s.max[1]) - tz(s.min[1]));
    }
    for (const b of MAP_BOXES) {
      if (b.deco || b.mat === 'floor') continue;
      const h = b.max[1] - b.min[1];
      g.fillStyle = h > 2.5 ? '#c9ced3' : '#7f8a94';
      g.fillRect(tx(b.min[0]), tz(b.min[2]), Math.max(1, tx(b.max[0]) - tx(b.min[0])), Math.max(1, tz(b.max[2]) - tz(b.min[2])));
    }
    g.fillStyle = '#f2c318';
    g.font = '900 34px Rajdhani, Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const s of SITES) g.fillText(s.id, tx((s.min[0] + s.max[0]) / 2), tz((s.min[1] + s.max[1]) / 2));
    (c as any).toMap = (x: number, z: number) => [tx(x), tz(z)];
    return c;
  }

  private drawMini(player: { pos: V3; yaw: number }, foe: { pos: V3; alive: boolean } | null) {
    const g = this.mini.getContext('2d')!;
    const W = this.mini.width;
    const toMap = (this.miniBase as any).toMap as (x: number, z: number) => [number, number];
    g.clearRect(0, 0, W, W);
    g.save();
    g.beginPath();
    g.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2);
    g.clip();
    // Carte centrée sur le joueur, orientée nord en haut, zoom ×2.
    const [px, pz] = toMap(player.pos[0], player.pos[2]);
    g.translate(W / 2, W / 2);
    g.drawImage(this.miniBase, -px, -pz);
    if (foe && foe.alive) {
      const [fx, fz] = toMap(foe.pos[0], foe.pos[2]);
      g.fillStyle = '#ff4a3d';
      g.beginPath();
      g.arc(fx - px, fz - pz, 6, 0, Math.PI * 2);
      g.fill();
    }
    g.rotate(-player.yaw);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(0, -11);
    g.lineTo(7, 7);
    g.lineTo(0, 3);
    g.lineTo(-7, 7);
    g.closePath();
    g.fill();
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.35)';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2);
    g.stroke();
  }
}
