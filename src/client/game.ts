/**
 * Boucle de jeu du duel d'entraînement local.
 * Orchestration : entrées → joueur → tirs → mannequin → caméra → rendu → HUD.
 *
 * Phase 3 : la résolution des tirs (resolveShot) et des dégâts sera déplacée
 * sur le serveur autoritaire ; le client n'enverra que ses entrées horodatées.
 */
import * as THREE from 'three';
import { SOLIDS, SPAWN_ATTACK, DUEL_SPOTS } from '../shared/mapData';
import { V3, rayAABB, DEG, dirFromAngles, jitter } from '../shared/math';
import { computeDamage, applyDamage } from '../shared/damage';
import { tryFire, startReload, isReloading, chargeProgress } from '../shared/weaponState';
import { HitZone } from '../shared/weapons';
import { buildWorld, WorldScene } from './render/world';
import { Viewmodel } from './render/viewmodel';
import { Effects } from './render/effects';
import { createCharacter, Character, DUMMY_LOOK } from './render/character';
import { Lobby } from './render/lobby';
import { ProfileStore } from './profile';
import { BuyMenu } from './buyMenu';
import { NetClient } from './net/client';
import { OnlineSession } from './net/online';
import type { RoomInfo } from '../shared/net';
import { BuyState, newBuyState, buyWeapon, ECONOMY } from '../shared/economy';
import { lookFor } from './skins';
import { Player } from './player';
import { Dummy } from './dummy';
import { Hud, Stats, emptyStats } from './hud';
import { InputState, createInput, consumeImpulses, DesktopInput } from './input';
import { TouchControls } from './touch';
import { Sfx } from './audio';
import { Settings, saveSettings, isTouchDevice } from './settings';

export type GameState = 'menu' | 'playing' | 'paused' | 'dead' | 'buy';

/** Options du mode Entraînement. */
export interface TrainingOptions {
  /** Budget de la phase d'achat ; null = armes en libre accès. */
  budget: number | null;
  /** Arme à pré-équiper (bouton « Essayer » de l'arsenal). */
  primary?: string;
}

const MAX_RANGE = 200;

/** Convertit un champ de vision horizontal (référence 16:9) en vertical. */
const vfovFromH = (h: number) => (2 * Math.atan(Math.tan((h * DEG) / 2) / (16 / 9))) / DEG;

export class Game {
  renderer: THREE.WebGLRenderer;
  camera: THREE.PerspectiveCamera;
  world: WorldScene;
  viewmodel = new Viewmodel();
  effects: Effects;
  player = new Player(SOLIDS);
  dummy = new Dummy(SOLIDS);
  playerChar: Character;
  dummyChar: Character;
  hud: Hud;
  input: InputState = createInput();
  desktop: DesktopInput;
  touch: TouchControls;
  sfx = new Sfx();
  profile = new ProfileStore();
  lobby: Lobby;
  private dragX: number | null = null;
  stats: Stats = emptyStats();
  state: GameState = 'menu';
  touchMode = isTouchDevice();
  elapsed = 0;
  private now = 0;
  private last = performance.now();
  private respawnAt = 0;
  private inSession = false;
  private lastCharge: number | null = null;
  private scoped = false;
  buyMenu: BuyMenu;
  private training: TrainingOptions = { budget: null };
  private buyState: BuyState | null = null;
  private dummyRespawnAt = 0;
  /** Invulnérabilité brève après la réapparition (anti « spawn kill »). */
  private protectedUntil = 0;
  private fpsAcc = 0;
  private fpsFrames = 0;
  private fpsText = '';
  private tmpV = new THREE.Vector3();
  private camPos = new THREE.Vector3();
  onStateChange: ((s: GameState) => void) | null = null;
  /** Connexion au serveur et partie en ligne en cours (null = hors ligne). */
  net = new NetClient();
  online: OnlineSession | null = null;
  private onlineLoadout: { primary: string | null; secondary: string } = { primary: 'vk7', secondary: 'p9' };
  onRoomMenu: (() => void) | null = null;
  onStateChangeExtra: ((s: GameState) => void) | null = null;

  /** Horloge du jeu (s). */
  get time() {
    return this.now;
  }

  constructor(private container: HTMLElement, public settings: Settings) {
    this.renderer = new THREE.WebGLRenderer({
      antialias: settings.quality !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.autoClear = false;
    this.renderer.domElement.id = 'view';
    container.appendChild(this.renderer.domElement);

    this.camera = new THREE.PerspectiveCamera(60, 1, 0.05, 400);
    this.camera.rotation.order = 'YXZ';
    this.world = buildWorld(this.renderer, settings.quality);
    this.effects = new Effects(this.world.scene);

    this.playerChar = createCharacter(lookFor(this.profile.data.equipped));
    this.dummyChar = createCharacter(DUMMY_LOOK);
    this.lobby = new Lobby(lookFor(this.profile.data.equipped));
    this.viewmodel.setColors(lookFor(this.profile.data.equipped).suit, lookFor(this.profile.data.equipped).accent);
    this.bindLobbyDrag();
    this.world.scene.add(this.playerChar.root, this.dummyChar.root);

    this.hud = new Hud(container);
    this.buyMenu = new BuyMenu(container);
    this.hud.show(false);
    this.desktop = new DesktopInput(this.renderer.domElement, this.input, () => this.settings);
    this.desktop.onUnlock = () => this.pause();
    this.desktop.onPauseRequest = () => this.pause();
    this.touch = new TouchControls(container, this.input, () => this.settings);
    this.touch.onPause = () => this.pause();
    this.touch.show(false);

    document.body.classList.toggle('touch', this.touchMode);
    window.addEventListener('resize', () => this.resize());
    this.applySettings();
    this.resize();
    this.dummy.placeAt(DUEL_SPOTS[0]);
    requestAnimationFrame(this.frame);
  }

  // ------------------------------------------------------------------ Réglages
  applySettings() {
    const s = this.settings;
    const dpr = window.devicePixelRatio || 1;
    const pr = s.quality === 'low' ? Math.min(dpr, 1) * 0.85 : s.quality === 'medium' ? Math.min(dpr, 1.5) : s.quality === 'high' ? Math.min(dpr, 2) : Math.min(dpr, 2.5);
    this.renderer.setPixelRatio(pr);
    this.world.setQuality(s.quality);
    this.lobby.setQuality(s.quality);
    this.hud.setCrosshairColor(s.crosshairColor);
    document.body.classList.toggle('calm', s.reduceMotion);
    this.touch.applySettings();
    this.sfx.setVolume(s.volume);
    this.hud.setCameraTag(s.camera === 'fps' ? 'FPS' : 'TPS');
    saveSettings(s);
    this.resize();
  }

  resize() {
    const w = this.container.clientWidth || window.innerWidth;
    const h = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.viewmodel.setAspect(w / h);
    this.lobby.resize(w, h);
  }

  /** Applique le skin équipé au personnage du joueur (vue TPS) et au lobby. */
  applyEquippedSkin() {
    const look = lookFor(this.profile.data.equipped);
    this.world.scene.remove(this.playerChar.root);
    this.playerChar = createCharacter(look);
    this.world.scene.add(this.playerChar.root);
    this.lobby.setLook(look);
    this.viewmodel.setColors(look.suit, look.accent);
  }

  /** Glisser sur le lobby fait pivoter le personnage (souris ou doigt). */
  private bindLobbyDrag() {
    const el = this.renderer.domElement;
    el.addEventListener('pointerdown', (e: PointerEvent) => {
      if (this.state === 'menu') this.dragX = e.clientX;
    });
    window.addEventListener('pointermove', (e) => {
      if (this.dragX === null || this.state !== 'menu') return;
      this.lobby.drag(e.clientX - this.dragX);
      this.dragX = e.clientX;
    });
    window.addEventListener('pointerup', () => (this.dragX = null));
    this.profile.onLevelUp = (lvl) => {
      if (this.state !== 'menu') this.hud.levelUp(lvl);
    };
  }

  // ------------------------------------------------------------------ États
  setState(s: GameState) {
    this.state = s;
    const inGame = s === 'playing' || s === 'dead';
    this.hud.show(s !== 'menu');
    this.touch.show(this.touchMode && inGame);
    this.onStateChange?.(s);
    this.onStateChangeExtra?.(s);
  }

  /** Démarre un nouveau duel (depuis un geste utilisateur). */
  start(opts: TrainingOptions = this.training) {
    this.training = opts;
    this.sfx.unlock();
    this.endSession();
    this.profile.startSession();
    this.inSession = true;
    this.stats = emptyStats();
    this.elapsed = 0;
    this.effects.clearDecals();
    this.player.spawn(SPAWN_ATTACK, this.now);
    this.protectedUntil = this.now + 2;
    this.dummy.spotIndex = 0;
    this.dummy.placeAt(DUEL_SPOTS[0]);
    // Phase d'achat : budget simulé, ou libre accès pour tester les armes.
    const st = newBuyState(opts.budget ?? 0, opts.budget === null);
    if (opts.primary) buyWeapon(st, opts.primary);
    else if (opts.budget === null) buyWeapon(st, 'vk7');
    this.openBuy(st);
  }

  /** Ouvre le menu d'achat (début de session, ou touche B en accès libre). */
  openBuy(st: BuyState) {
    this.buyState = st;
    st.open = true;
    this.desktop.unlock();
    this.touch.reset();
    this.setState('buy');
    const timed = !st.unlimited;
    this.buyMenu.open({
      state: st,
      seconds: timed ? ECONOMY.buyPhaseSeconds : null,
      title: this.online ? 'Armurerie · Deathmatch' : timed ? 'Phase d’achat · manche simulée' : 'Armurerie · test des armes',
      onSound: (k) => (k === 'buy' ? this.sfx.reload(0.4) : k === 'error' ? this.sfx.empty() : this.sfx.ui()),
      onDone: (done, timedOut) => {
        this.player.setLoadout(done.primary?.id ?? null, done.secondary.id, this.now);
        this.viewmodel.setWeapon(this.player.def.id);
        if (this.online) {
          this.onlineLoadout = { primary: done.primary?.id ?? null, secondary: done.secondary.id };
          this.online.sendLoadout(this.onlineLoadout.primary, this.onlineLoadout.secondary);
        }
        if (timedOut) {
          this.setState('paused');
          this.hud.showToast('Fin de la phase d’achat', 2);
        } else {
          this.resume();
          this.hud.showToast(this.online ? 'Nouvel équipement : à la prochaine apparition s’il ne s’applique pas tout de suite' : st.unlimited ? 'B : rouvrir l’armurerie' : 'Éliminez le mannequin.', 2.5);
        }
      },
    });
  }

  resume() {
    this.sfx.unlock();
    this.setState(this.player.health.dead ? 'dead' : 'playing');
    if (!this.touchMode) void this.desktop.lock();
    else this.desktop.active = false;
    this.last = performance.now();
  }

  pause() {
    if (this.state !== 'playing' && this.state !== 'dead') return;
    this.desktop.unlock();
    this.touch.reset();
    this.input.fire = false;
    this.input.ads = false;
    this.setState('paused');
  }

  /** Enregistre les statistiques de la session en cours dans le profil. */
  endSession() {
    if (!this.inSession) return;
    this.inSession = false;
    this.profile.commitStats(this.stats);
  }

  quitToMenu() {
    if (this.online) {
      this.net.send({ t: 'leave' });
      this.online.dispose();
      this.online = null;
      this.hud.setOnline(null);
    }
    this.endSession();
    this.desktop.unlock();
    this.setState('menu');
  }

  // ------------------------------------------------------------------ En ligne
  /** Entre dans la partie en ligne de la salle courante (appelé depuis un geste utilisateur). */
  enterOnline() {
    if (this.online) return;
    this.sfx.unlock();
    this.endSession();
    this.profile.startSession();
    this.inSession = true;
    this.stats = emptyStats();
    this.elapsed = 0;
    this.effects.clearDecals();
    this.online = new OnlineSession(this, this.net);
    this.player.health.dead = true; // en attente de l'apparition décidée par le serveur
    this.player.setLoadout(this.onlineLoadout.primary, this.onlineLoadout.secondary, this.now);
    const st = newBuyState(0, true);
    if (this.onlineLoadout.primary) buyWeapon(st, this.onlineLoadout.primary);
    if (this.onlineLoadout.secondary !== 'p9') buyWeapon(st, this.onlineLoadout.secondary);
    this.openBuy(st);
  }

  onLocalDeath(killer?: string) {
    const p = this.player;
    if (p.health.dead) return;
    p.health.dead = true;
    p.health.hp = 0;
    this.effects.laser(null, null, 0);
    this.hud.showToast(killer ? `Éliminé par ${killer} · réapparition dans 3 s` : 'Éliminé · réapparition dans 3 s', 2.5);
    if (this.state === 'playing') this.setState('dead');
  }

  onLocalSpawn(pos: V3, yaw: number) {
    this.player.spawn({ pos: [pos[0], pos[1] - 0.05, pos[2]], yaw, name: '' }, this.now);
    this.viewmodel.setWeapon(this.player.def.id);
    if (this.state === 'dead') this.setState('playing');
  }

  onMatchEnd(winner: number | null, room: RoomInfo) {
    const rows = [...room.players].sort((a, b) => b.kills - a.kills);
    const w = rows.find((r) => r.id === winner);
    const mine = winner === this.net.id;
    this.hud.showEnd(mine ? 'Victoire' : 'Fin de la partie', w ? `${mine ? 'Vous gagnez' : `${w.name} gagne`} avec ${w.kills} éliminations` : '', room, this.net.id,
      room.kind === 'public' ? 'Nouvelle partie dans quelques secondes…' : 'Retour au salon dans quelques secondes…');
  }

  /** La salle privée est revenue au salon : on quitte la partie sans quitter la salle. */
  backToRoom() {
    if (!this.online) return;
    this.online.dispose();
    this.online = null;
    this.hud.setOnline(null);
    this.endSession();
    this.desktop.unlock();
    this.setState('menu');
    this.onRoomMenu?.();
  }

  showDamageNumber(at: V3, dmg: number, head: boolean) {
    const sp = this.tmpV.set(at[0], at[1], at[2]).project(this.camera);
    if (sp.z < 1) {
      const r = this.renderer.domElement.getBoundingClientRect();
      this.hud.damageNumber((sp.x * 0.5 + 0.5) * r.width, (-sp.y * 0.5 + 0.5) * r.height, dmg, head);
    }
  }

  // ------------------------------------------------------------------ Boucle
  private frame = (t: number) => {
    requestAnimationFrame(this.frame);
    const dt = Math.min(0.05, Math.max(0, (t - this.last) / 1000));
    this.last = t;
    this.now += dt;

    this.fpsAcc += dt;
    this.fpsFrames++;
    if (this.fpsAcc > 0.5) {
      this.fpsText = `${Math.round(this.fpsFrames / this.fpsAcc)} i/s`;
      this.fpsAcc = 0;
      this.fpsFrames = 0;
    }

    if (this.state === 'playing' || this.state === 'dead') this.updateGame(dt);
    else if (this.state === 'menu') this.lobby.update(dt);
    consumeImpulses(this.input);
    this.effects.update(dt);
    this.render();
  };

  private updateGame(dt: number) {
    const p = this.player;
    const inp = this.input;
    this.elapsed += dt;
    this.profile.tickPlay(dt);

    // Sensibilité réduite en visée, proportionnelle au zoom (même ressenti PC/mobile).
    const fovRatio = this.currentHFov() / this.settings.fov;
    inp.lookYaw *= fovRatio;
    inp.lookPitch *= fovRatio;

    if (inp.toggleCam) {
      this.settings.camera = this.settings.camera === 'fps' ? 'tps' : 'fps';
      this.hud.setCameraTag(this.settings.camera === 'fps' ? 'FPS' : 'TPS');
      this.hud.showToast(this.settings.camera === 'fps' ? 'Vue première personne' : 'Vue troisième personne', 1.2);
      saveSettings(this.settings);
    }

    if (this.state === 'dead') {
      if (!this.online && this.now >= this.respawnAt) {
        p.spawn(SPAWN_ATTACK, this.now);
        this.viewmodel.setWeapon(p.def.id);
        this.protectedUntil = this.now + 2;
        this.dummy.placeAt(DUEL_SPOTS[this.dummy.spotIndex]);
        this.setState('playing');
      }
    } else {
      // Armes
      if (inp.switchTo !== null && p.switchWeapon(inp.switchTo - 1, this.now)) this.viewmodel.setWeapon(p.def.id);
      if (inp.cycleWeapon && p.switchWeapon((p.current + 1) % p.weapons.length, this.now)) this.viewmodel.setWeapon(p.def.id);
      if (inp.reload && startReload(p.weapon, this.now)) this.sfx.reload(p.def.reloadTime);
      if (inp.buy) {
        if (this.buyState?.unlimited) this.openBuy(this.buyState);
        else this.hud.showToast('Achats fermés pour cette manche', 1.5);
      }

      p.update(dt, this.now, inp);
      this.online?.record(dt, inp);
      if (p.landed) this.sfx.land();
      if (p.stepped) this.sfx.step();

      // Plusieurs tirs possibles par image pour les cadences très élevées.
      let res = tryFire(p.weapon, this.now, inp.fire && !p.sprinting);
      for (let n = 0; res === 'fired' && n < 4; n++) {
        this.firePlayer();
        res = tryFire(p.weapon, this.now, inp.fire && !p.sprinting);
      }
      if (res === 'empty') {
        this.sfx.empty();
        if (startReload(p.weapon, this.now)) this.sfx.reload(p.def.reloadTime);
      }
      // Charge / mise en rotation : son et rayon d'avertissement visibles par l'adversaire.
      const charge = chargeProgress(p.weapon, this.now);
      if (charge !== null && this.lastCharge === null) this.sfx.charge(p.def.chargeTime ?? p.def.spinUp ?? 0.5, !!p.def.chargeTime);
      if (charge === null && this.lastCharge !== null) this.sfx.stopCharge();
      this.lastCharge = charge;
      if (charge !== null && p.def.chargeTime) {
        const eye = p.eye();
        const d = dirFromAngles(p.aimYaw(), p.aimPitch());
        const hit = this.resolveShot(eye, d, 0);
        const m = this.muzzleWorld();
        this.effects.laser([m.x, m.y, m.z], [eye[0] + d[0] * hit.t, eye[1] + d[1] * hit.t, eye[2] + d[2] * hit.t], charge);
      } else this.effects.laser(null, null, 0);
      this.hud.setCharge(charge);
    }

    if (this.online) {
      this.online.update(dt);
      this.updateCamera(dt);
      this.dummyChar.setVisible(false);
      this.updateHud(dt);
      return;
    }

    // Mannequin
    if (this.dummy.health.dead && this.now >= this.dummyRespawnAt) {
      const s = this.dummy.nextSpot();
      this.hud.showToast(`Mannequin repositionné : ${s.name}`, 2);
    }
    const shot = this.dummy.update(dt, this.now, this.settings.dummyMode, p.eye(), p.hSpeed, !p.health.dead);
    if (shot) this.handleDummyShot(shot.from, shot.to, shot.hit, shot.damage);

    this.updateCamera(dt);
    this.syncDummyModel(dt);
    this.updateHud(dt);
  }

  private currentHFov() {
    const p = this.player;
    return this.settings.fov + (p.def.adsFov - this.settings.fov) * p.adsBlend;
  }

  // ------------------------------------------------------------------ Tir du joueur
  private firePlayer() {
    const p = this.player;
    const def = p.def;
    const aim = p.shotDirection();
    this.stats.shots++;
    this.sfx.shot(def.id, def.category);
    this.viewmodel.fire();
    this.playerChar.flash();

    // Origine : l'œil en FPS ; la caméra en TPS (la visée suit le réticule),
    // en démarrant au niveau du joueur pour ne pas toucher un mur derrière lui.
    const eye = p.eye();
    let origin: V3 = eye;
    let tStart = 0;
    if (this.settings.camera === 'tps') {
      origin = [this.camPos.x, this.camPos.y, this.camPos.z];
      tStart = Math.max(0, (eye[0] - origin[0]) * aim[0] + (eye[1] - origin[1]) * aim[1] + (eye[2] - origin[2]) * aim[2]);
    }
    // Fusils à pompe : plusieurs plombs dans un cône autour de la direction visée.
    const pellets = def.pellets ?? 1;
    const dirs: V3[] = pellets === 1 ? [aim] : Array.from({ length: pellets }, () => jitter(aim, def.pelletSpread ?? 0.06));
    const muzzle = this.muzzleWorld();
    if (this.online) {
      // En ligne : affichage immédiat du tir ; touches et dégâts décidés par le serveur.
      const boxes = this.online.remoteBoxes();
      for (const dir of dirs) {
        let t = this.resolveShot(origin, dir, tStart).t;
        for (const hb of boxes) {
          const h = rayAABB(origin, dir, hb.box, tStart, t);
          if (h && h.t < t) t = h.t;
        }
        if (pellets === 1 || Math.random() < 0.5) this.effects.tracer(muzzle, [origin[0] + dir[0] * t, origin[1] + dir[1] * t, origin[2] + dir[2] * t]);
      }
      return;
    }
    let total = 0;
    let anyHead = false;
    let lastEnd: V3 | null = null;
    let landed = false;
    for (const dir of dirs) {
      const hit = this.resolveShot(origin, dir, tStart);
      const end: V3 = [origin[0] + dir[0] * hit.t, origin[1] + dir[1] * hit.t, origin[2] + dir[2] * hit.t];
      if (pellets === 1 || Math.random() < 0.5) this.effects.tracer(muzzle, end);
      if (hit.zone && !this.dummy.health.dead) {
        const dist = Math.hypot(end[0] - eye[0], end[1] - eye[1], end[2] - eye[2]);
        total += computeDamage(def, hit.zone, dist);
        anyHead ||= hit.zone === 'head';
        lastEnd = end;
        landed = true;
        this.effects.burst(end, [-dir[0], -dir[1], -dir[2]], hit.zone === 'head' ? 10 : 5, hit.zone === 'head' ? [1, 0.85, 0.3] : [1, 0.45, 0.2], 2.5);
      } else if (hit.t < MAX_RANGE) {
        this.effects.impact(end, hit.normal);
      }
    }
    if (!landed || !lastEnd) return;
    const killed = applyDamage(this.dummy.health, total);
    this.dummy.takeHit(this.now);
    this.stats.hits++;
    this.stats.damage += total;
    if (anyHead) this.stats.headshots++;
    this.hud.hitMarker(anyHead, killed);
    this.sfx.hit(anyHead);
    const sp = this.tmpV.set(...lastEnd).project(this.camera);
    if (sp.z < 1) {
      const r = this.renderer.domElement.getBoundingClientRect();
      this.hud.damageNumber((sp.x * 0.5 + 0.5) * r.width, (-sp.y * 0.5 + 0.5) * r.height, total, anyHead);
    }
    if (killed) {
      this.stats.kills++;
      this.sfx.kill();
      this.hud.killFeed(`Vous ▸ Mannequin${anyHead ? ' (tête)' : ''} · ${def.name}`, true);
      const r = this.profile.rewardKill(anyHead);
      this.hud.reward(`+${r.xp} XP · +${r.credits} crédits`, anyHead);
      this.dummyRespawnAt = this.now + 1.6;
    }
  }

  /** Lancer de rayon contre la carte et les zones de touche du mannequin. */
  resolveShot(origin: V3, dir: V3, tStart: number): { t: number; normal: V3; zone: HitZone | null } {
    let best = MAX_RANGE;
    let normal: V3 = [0, 1, 0];
    for (const s of SOLIDS) {
      const h = rayAABB(origin, dir, s, tStart, best);
      if (h && h.t < best) {
        best = h.t;
        normal = h.normal;
      }
    }
    let zone: HitZone | null = null;
    if (!this.dummy.health.dead) {
      for (const hb of this.dummy.hitboxes()) {
        const h = rayAABB(origin, dir, hb.box, tStart, best);
        if (h && h.t < best) {
          best = h.t;
          normal = h.normal;
          zone = hb.zone;
        }
      }
    }
    return { t: best, normal, zone };
  }

  private muzzleWorld(): THREE.Vector3 {
    if (this.settings.camera === 'tps') return this.playerChar.muzzleWorld(new THREE.Vector3());
    // Position approximative du canon dans le monde, à droite et sous la caméra.
    const m = new THREE.Vector3(0.16, -0.12, -0.7);
    return m.applyQuaternion(this.camera.quaternion).add(this.camera.position);
  }

  // ------------------------------------------------------------------ Tir du mannequin
  private handleDummyShot(from: V3, to: V3, hit: boolean, damage: number) {
    const p = this.player;
    this.dummyChar.flash();
    const muzzle = this.dummyChar.muzzleWorld(new THREE.Vector3());
    // Le tir continue au-delà de la cible s'il la manque.
    const d = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
    const len = d.length();
    d.normalize();
    let end: V3 = to;
    if (!hit) {
      let best = MAX_RANGE;
      let n: V3 = [0, 1, 0];
      for (const s of SOLIDS) {
        const h = rayAABB(from, [d.x, d.y, d.z], s, 0, best);
        if (h && h.t < best) {
          best = h.t;
          n = h.normal;
        }
      }
      end = [from[0] + d.x * best, from[1] + d.y * best, from[2] + d.z * best];
      if (best < MAX_RANGE && best > len) this.effects.impact(end, n);
    }
    this.effects.tracer(muzzle, end, true);

    // Son spatialisé : à gauche ou à droite selon l'orientation du joueur.
    const dx = from[0] - p.body.pos[0];
    const dz = from[2] - p.body.pos[2];
    const srcYaw = Math.atan2(-dx, -dz);
    let rel = srcYaw - p.yaw;
    rel = Math.atan2(Math.sin(rel), Math.cos(rel));
    this.sfx.enemyShot(-Math.sin(rel), Math.hypot(dx, dz));

    if (hit && !p.health.dead && this.now >= this.protectedUntil) {
      const killed = applyDamage(p.health, damage);
      this.sfx.hurt();
      this.hud.hurt(-rel);
      if (killed) {
        this.stats.deaths++;
        this.hud.killFeed('Mannequin ▸ Vous', false);
        this.hud.showToast('Éliminé. Réapparition dans 2 s…', 2);
        this.respawnAt = this.now + 2.2;
        this.setState('dead');
      }
    }
  }

  // ------------------------------------------------------------------ Caméra
  private updateCamera(dt: number) {
    const p = this.player;
    const cam = this.camera;
    const hfov = this.currentHFov();
    cam.fov = vfovFromH(hfov);
    cam.updateProjectionMatrix();
    const eye = p.eye();
    if (this.online) {
      // Lissage visuel des corrections de position envoyées par le serveur.
      eye[0] += this.online.corr.x;
      eye[1] += this.online.corr.y;
      eye[2] += this.online.corr.z;
    }
    const yaw = p.aimYaw();
    const pitch = p.aimPitch();
    cam.rotation.set(pitch, yaw, 0);

    const tps = this.settings.camera === 'tps' || p.health.dead;
    if (!tps) {
      cam.position.set(eye[0], eye[1], eye[2]);
      this.playerChar.setVisible(false);
    } else {
      // Caméra au-dessus de l'épaule droite, rapprochée en visée, repoussée par les murs.
      const ads = p.adsBlend;
      const back = p.health.dead ? 4 : 2.5 - ads * 1.2;
      const local = new THREE.Vector3(0.62 - ads * 0.12, 0.22, back).applyQuaternion(cam.quaternion);
      const len = local.length();
      const dir: V3 = [local.x / len, local.y / len, local.z / len];
      let t = len;
      for (const s of SOLIDS) {
        const h = rayAABB(eye, dir, s, 0, t);
        if (h && h.t < t) t = h.t;
      }
      t = Math.max(0.2, t - 0.25);
      cam.position.set(eye[0] + dir[0] * t, eye[1] + dir[1] * t, eye[2] + dir[2] * t);
      this.playerChar.setVisible(t > 0.6);
    }
    this.camPos.copy(cam.position);

    // Modèle du joueur (visible en TPS)
    const pc = this.playerChar;
    pc.root.position.set(p.body.pos[0], p.body.pos[1], p.body.pos[2]);
    pc.root.rotation.y = p.yaw;
    pc.update(dt, p.hSpeed, p.crouch, pitch, p.body.onGround);

    // Arme en vue FPS
    const w = p.weapon;
    const reload = isReloading(w) ? 1 - (w.reloadEndsAt! - this.now) / w.def.reloadTime : null;
    const draw = this.now < w.drawEndsAt ? 1 - (w.drawEndsAt - this.now) / w.def.drawTime : null;
    this.viewmodel.update({
      dt,
      ads: p.adsBlend,
      moveSpeed: this.settings.reduceMotion ? p.hSpeed * 0.25 : p.hSpeed,
      sprint: p.sprinting,
      onGround: p.body.onGround,
      crouch: p.crouch,
      lookDX: this.input.lookYaw,
      lookDY: this.input.lookPitch,
      reload,
      draw,
      spinning: this.lastCharge !== null && !!p.def.spinUp,
    });
  }

  private syncDummyModel(dt: number) {
    const d = this.dummy;
    const ch = this.dummyChar;
    ch.setVisible(!d.health.dead);
    ch.root.position.set(d.body.pos[0], d.body.pos[1], d.body.pos[2]);
    ch.root.rotation.y = d.yaw;
    ch.update(dt, d.speed, 0, 0, d.body.onGround);
  }

  // ------------------------------------------------------------------ HUD
  private updateHud(dt: number) {
    const p = this.player;
    const w = p.weapon;
    const h = this.renderer.domElement.clientHeight;
    const reload = isReloading(w) ? 1 - (w.reloadEndsAt! - this.now) / w.def.reloadTime : null;
    const scoped = !!p.def.scoped && p.adsBlend > 0.85 && !p.health.dead;
    this.hud.setScope(scoped);
    this.scoped = scoped;
    this.hud.setCrosshair(p.spread(), this.camera.fov, h, !p.sprinting && p.adsBlend < 0.6 && !p.health.dead);
    this.hud.setHealth(p.health.hp);
    this.hud.setAmmo(w.def.name, w.mag, w.def.magSize, w.reserve, reload);
    if (this.online && this.net.room) {
      const room = this.net.room;
      const others = room.players.filter((x) => x.id !== this.net.id).sort((a, b) => b.kills - a.kills);
      const left = Math.max(0, room.endsAt - this.net.serverNow());
      this.hud.setOnline({ leader: others[0]?.name ?? 'En attente de joueurs', target: room.rules.killTarget });
      this.hud.setScore(room.players.find((x) => x.id === this.net.id)?.kills ?? 0, others[0]?.kills ?? 0, left);
    } else this.hud.setScore(this.stats.kills, this.stats.deaths, this.elapsed);
    this.hud.setFps(this.settings.showFps ? this.fpsText : null);
    if (this.online && this.net.room) this.hud.showRoomBoard(this.input.scoreboard, this.net.room, this.net.id);
    else this.hud.showBoard(this.input.scoreboard, this.stats, this.elapsed);
    this.hud.tick(dt, { pos: p.body.pos, yaw: p.yaw }, { pos: this.dummy.body.pos, alive: !this.dummy.health.dead });
  }

  // ------------------------------------------------------------------ Rendu
  private render() {
    const r = this.renderer;
    r.clear();
    if (this.state === 'menu') {
      r.render(this.lobby.scene, this.lobby.camera);
      return;
    }
    r.render(this.world.scene, this.camera);
    const fps = this.settings.camera === 'fps' && !this.player.health.dead && !this.scoped;
    if (fps && (this.state === 'playing' || this.state === 'paused')) {
      r.clearDepth();
      r.render(this.viewmodel.scene, this.viewmodel.camera);
    }
  }
}
