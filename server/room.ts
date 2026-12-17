/**
 * Une salle de jeu et sa simulation autoritaire.
 * Le serveur rejoue les commandes de chaque joueur avec la simulation
 * partagée (src/shared/player.ts), décide des tirs (avec compensation de
 * latence), des dégâts, des éliminations, des réapparitions et du score.
 */
import { Player } from '../src/shared/player';
import { createInput, InputState } from '../src/shared/input';
import { SOLIDS, DM_SPAWNS, Spot } from '../src/shared/mapData';
import { V3, rayAABB, jitter, clamp, DEG } from '../src/shared/math';
import { bodyHitboxes } from '../src/shared/hitboxes';
import { computeDamage, applyDamage } from '../src/shared/damage';
import { tryFire, startReload, FireResult } from '../src/shared/weaponState';
import { WEAPONS, HitZone } from '../src/shared/weapons';
import {
  BTN, GameEvent, MAX_PLAYERS, MAX_REWIND, NetInput, NetPlayer, NetSelf, RoomInfo, RoomKind, RoomRules, ServerMsg,
} from '../src/shared/net';

const RESPAWN_DELAY = 3;
const SPAWN_PROTECTION = 1.5;
const END_SCREEN = 12;
const MAX_RANGE = 200;

export interface Conn {
  send(msg: ServerMsg): void;
}

interface Hist {
  t: number;
  p: V3;
  c: number;
}

export class ServerPlayer {
  sim = new Player(SOLIDS);
  conn: Conn | null;
  queue: NetInput[] = [];
  ack = 0;
  clock = 0;
  budget = 0;
  alive = false;
  respawnAt = 0;
  protectedUntil = 0;
  kills = 0;
  deaths = 0;
  ping = 0;
  history: Hist[] = [];
  loadout: { primary: string | null; secondary: string } = { primary: 'vk7', secondary: 'p9' };
  disconnectedAt = 0;
  spawnedAt = 0;
  firedSinceSpawn = false;
  private inState: InputState = createInput();

  constructor(public id: number, public token: string, public name: string, public skin: string | null, conn: Conn) {
    this.conn = conn;
  }

  /** Construit l'état d'entrée à partir d'une commande réseau validée. */
  input(n: NetInput): InputState {
    const s = this.inState;
    s.moveX = clamp(Number(n.mx) || 0, -1, 1);
    s.moveY = clamp(Number(n.my) || 0, -1, 1);
    s.lookYaw = 0;
    s.lookPitch = 0;
    s.fire = (n.b & BTN.fire) !== 0;
    s.ads = (n.b & BTN.ads) !== 0;
    s.crouch = (n.b & BTN.crouch) !== 0;
    s.sprint = (n.b & BTN.sprint) !== 0;
    s.jump = (n.b & BTN.jump) !== 0;
    s.reload = (n.b & BTN.reload) !== 0;
    return s;
  }

  /** Position (et accroupi) du joueur à un instant passé, pour la compensation de latence. */
  at(t: number): Hist {
    const h = this.history;
    if (!h.length) return { t, p: [...this.sim.body.pos] as V3, c: this.sim.crouch };
    if (t >= h[h.length - 1].t) return h[h.length - 1];
    for (let i = h.length - 1; i > 0; i--) {
      const a = h[i - 1];
      const b = h[i];
      if (t >= a.t && t <= b.t) {
        const k = (t - a.t) / Math.max(1e-6, b.t - a.t);
        return { t, p: [a.p[0] + (b.p[0] - a.p[0]) * k, a.p[1] + (b.p[1] - a.p[1]) * k, a.p[2] + (b.p[2] - a.p[2]) * k], c: a.c + (b.c - a.c) * k };
      }
    }
    return h[0];
  }
}

export class Room {
  players = new Map<number, ServerPlayer>();
  state: RoomInfo['state'] = 'lobby';
  host = 0;
  endsAt = 0;
  endedAt = 0;
  events: GameEvent[] = [];

  constructor(public code: string, public kind: RoomKind, public rules: RoomRules) {}

  get count() {
    return this.players.size;
  }

  get full() {
    return this.players.size >= MAX_PLAYERS;
  }

  info(): RoomInfo {
    return {
      code: this.code,
      kind: this.kind,
      rules: this.rules,
      host: this.host,
      state: this.state,
      endsAt: this.endsAt,
      players: [...this.players.values()].map((p) => ({
        id: p.id, name: p.name, skin: p.skin, kills: p.kills, deaths: p.deaths, ping: p.ping, connected: !!p.conn,
      })),
    };
  }

  broadcast(msg: ServerMsg) {
    for (const p of this.players.values()) p.conn?.send(msg);
  }

  broadcastInfo() {
    this.broadcast({ t: 'room', room: this.info() });
  }

  add(p: ServerPlayer, now: number) {
    this.players.set(p.id, p);
    if (!this.host || !this.players.has(this.host)) this.host = p.id;
    if (this.state === 'playing') this.spawn(p, now);
    this.broadcastInfo();
  }

  remove(id: number) {
    this.players.delete(id);
    if (this.host === id) this.host = this.players.keys().next().value ?? 0;
    this.broadcastInfo();
  }

  start(now: number) {
    this.state = 'playing';
    this.endsAt = now + this.rules.minutes * 60;
    for (const p of this.players.values()) {
      p.kills = 0;
      p.deaths = 0;
      this.spawn(p, now);
    }
    this.broadcastInfo();
  }

  private pickSpawn(p: ServerPlayer): Spot {
    // Tests automatisés uniquement : deux joueurs face à face dans le mid.
    if (process.env.STRIKE_TEST_SPAWNS === '1') {
      const i = [...this.players.keys()].indexOf(p.id) % 2;
      return i === 0 ? { pos: [0, 0, 18], yaw: 0, name: 'test A' } : { pos: [0, 0, 6], yaw: Math.PI, name: 'test B' };
    }
    let best = DM_SPAWNS[0];
    let bestD = -1;
    for (const s of DM_SPAWNS) {
      let d = 1e9;
      for (const o of this.players.values()) {
        if (o === p || !o.alive) continue;
        const b = o.sim.body.pos;
        d = Math.min(d, Math.hypot(b[0] - s.pos[0], b[2] - s.pos[2]));
      }
      // Un peu de hasard pour ne pas toujours réapparaître au même endroit.
      d += Math.random() * 6;
      if (d > bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  spawn(p: ServerPlayer, now: number) {
    const s = this.pickSpawn(p);
    const l = p.loadout;
    p.sim.setLoadout(l.primary, l.secondary, p.clock);
    p.sim.spawn(s, p.clock);
    p.alive = true;
    p.spawnedAt = now;
    p.firedSinceSpawn = false;
    p.protectedUntil = now + SPAWN_PROTECTION;
    p.history = [];
    this.events.push({ e: 'spawn', id: p.id, p: [...p.sim.body.pos] as V3, y: s.yaw });
  }

  /** Armement demandé par le client : validé (arme existante, bon emplacement). */
  setLoadout(p: ServerPlayer, primary: unknown, secondary: unknown, now: number) {
    const pr = typeof primary === 'string' && WEAPONS[primary]?.slot === 1 ? primary : null;
    const se = typeof secondary === 'string' && WEAPONS[secondary]?.slot === 2 ? secondary : 'p9';
    p.loadout = { primary: pr, secondary: se };
    // Juste après l'apparition (sans avoir tiré), l'équipement s'applique tout de suite.
    if (p.alive && !p.firedSinceSpawn && now - p.spawnedAt < 8) p.sim.setLoadout(pr, se, p.clock);
  }

  /** Avance la simulation de dt secondes (temps réel). */
  tick(dt: number, now: number) {
    if (this.state === 'ended') {
      if (now - this.endedAt >= END_SCREEN) {
        if (this.kind === 'public') this.start(now);
        else {
          this.state = 'lobby';
          for (const p of this.players.values()) p.alive = false;
          this.broadcastInfo();
        }
      }
      return;
    }
    if (this.state !== 'playing') return;

    for (const p of this.players.values()) {
      // Budget de temps : un client ne peut pas simuler plus vite que le temps réel.
      p.budget = Math.min(p.budget + dt, 0.5);
      while (p.queue.length && p.budget > 0) {
        const n = p.queue.shift()!;
        const step = clamp(Number(n.dt) || 0, 0, 0.05);
        p.budget -= step;
        p.clock += step;
        p.ack = n.seq;
        if (!p.alive) continue;
        if (Number.isFinite(n.yaw)) p.sim.yaw = n.yaw;
        if (Number.isFinite(n.pitch)) p.sim.pitch = clamp(n.pitch, -88 * DEG, 88 * DEG);
        const inp = p.input(n);
        if (n.w !== p.sim.current) p.sim.switchWeapon(n.w | 0, p.clock);
        p.sim.update(step, p.clock, inp);
        if (inp.reload) startReload(p.sim.weapon, p.clock);
        let res: FireResult = tryFire(p.sim.weapon, p.clock, inp.fire && !p.sim.sprinting);
        for (let k = 0; res === 'fired' && k < 4; k++) {
          this.shoot(p, Number(n.vt) || now, now);
          res = tryFire(p.sim.weapon, p.clock, inp.fire && !p.sim.sprinting);
        }
        // Même règle que le client : chargeur vide → rechargement automatique.
        if (res === 'empty') startReload(p.sim.weapon, p.clock);
      }
      if (p.alive) {
        p.history.push({ t: now, p: [...p.sim.body.pos] as V3, c: p.sim.crouch });
        while (p.history.length && now - p.history[0].t > 1) p.history.shift();
        // Chute hors de la carte (ne devrait pas arriver) : réapparition.
        if (p.sim.body.pos[1] < -20) this.spawn(p, now);
      } else if (now >= p.respawnAt && p.conn) {
        this.spawn(p, now);
      }
    }
    if (now >= this.endsAt) this.end(now);
  }

  /** Résout un tir : rayons contre la carte et les joueurs « rembobinés ». */
  private shoot(p: ServerPlayer, viewTime: number, now: number) {
    const def = p.sim.def;
    const aim = p.sim.shotDirection();
    const eye = p.sim.eye();
    const pellets = def.pellets ?? 1;
    const dirs: V3[] = pellets === 1 ? [aim] : Array.from({ length: pellets }, () => jitter(aim, def.pelletSpread ?? 0.06));
    const rewind = clamp(viewTime, now - MAX_REWIND, now);
    p.protectedUntil = 0; // tirer met fin à la protection d'apparition
    p.firedSinceSpawn = true;
    const targets = [...this.players.values()]
      .filter((o) => o !== p && o.alive)
      .map((o) => ({ o, boxes: bodyHitboxes(o.at(rewind).p, o.at(rewind).c) }));
    const dmg = new Map<ServerPlayer, { total: number; head: boolean; at: V3 }>();
    const ends: V3[] = [];
    for (const d of dirs) {
      let best = MAX_RANGE;
      let normal: V3 = [0, 1, 0];
      let victim: ServerPlayer | null = null;
      let zone: HitZone | null = null;
      for (const s of SOLIDS) {
        const h = rayAABB(eye, d, s, 0, best);
        if (h && h.t < best) {
          best = h.t;
          normal = h.normal;
        }
      }
      for (const t of targets) {
        for (const hb of t.boxes) {
          const h = rayAABB(eye, d, hb.box, 0, best);
          if (h && h.t < best) {
            best = h.t;
            victim = t.o;
            zone = hb.zone;
          }
        }
      }
      const end: V3 = [eye[0] + d[0] * best, eye[1] + d[1] * best, eye[2] + d[2] * best];
      ends.push(end);
      if (victim && zone) {
        const cur = dmg.get(victim) ?? { total: 0, head: false, at: end };
        cur.total += computeDamage(def, zone, best);
        cur.head ||= zone === 'head';
        cur.at = end;
        dmg.set(victim, cur);
      } else if (best < MAX_RANGE && pellets === 1) {
        this.events.push({ e: 'impact', at: end, n: normal });
      }
    }
    this.events.push({ e: 'shot', by: p.id, from: eye, to: ends, w: def.id });
    for (const [v, r] of dmg) {
      if (now < v.protectedUntil) continue;
      const killed = applyDamage(v.sim.health, r.total);
      this.events.push({ e: 'hit', by: p.id, target: v.id, dmg: r.total, head: r.head, at: r.at });
      if (killed) {
        v.alive = false;
        v.deaths++;
        v.respawnAt = now + RESPAWN_DELAY;
        p.kills++;
        // Règle du Deathmatch : chaque élimination recharge les réserves de munitions.
        for (const w of p.sim.weapons) w.reserve = w.def.reserve;
        this.events.push({ e: 'kill', by: p.id, target: v.id, w: def.id, head: r.head });
        this.broadcastInfo();
        if (p.kills >= this.rules.killTarget) this.end(now);
      }
    }
  }

  private end(now: number) {
    if (this.state !== 'playing') return;
    this.state = 'ended';
    this.endedAt = now;
    let winner: ServerPlayer | null = null;
    for (const p of this.players.values()) if (!winner || p.kills > winner.kills) winner = p;
    this.broadcast({ t: 'end', winner: winner?.id ?? null, room: this.info() });
  }

  /** Instantané destiné à un joueur (son état propre + celui des autres). */
  snapshot(to: ServerPlayer, now: number): ServerMsg {
    const r2 = (v: number) => Math.round(v * 100) / 100;
    const players: NetPlayer[] = [];
    for (const p of this.players.values()) {
      const b = p.sim.body;
      players.push({
        id: p.id, p: [r2(b.pos[0]), r2(b.pos[1]), r2(b.pos[2])], y: r2(p.sim.yaw), x: r2(p.sim.pitch),
        c: r2(p.sim.crouch), a: p.alive, w: p.sim.def.id, s: r2(p.sim.hSpeed), g: b.onGround,
      });
    }
    const s = to.sim;
    const self: NetSelf = {
      ack: to.ack, p: [...s.body.pos] as V3, v: [...s.body.vel] as V3, g: s.body.onGround, c: s.crouch,
      hp: s.health.hp, mag: s.weapon.mag, res: s.weapon.reserve, cur: s.current, load: s.weapons.map((w) => w.def.id),
    };
    return { t: 'snap', time: now, players, self: to.alive || this.state === 'playing' ? self : null, ev: this.events };
  }
}
