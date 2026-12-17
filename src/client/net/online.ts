/**
 * Partie en ligne côté client.
 * - Prédiction : le joueur local bouge immédiatement ; à chaque instantané,
 *   on repart de la position confirmée par le serveur et on rejoue les
 *   commandes non encore confirmées (réconciliation), avec un lissage visuel.
 * - Interpolation : les autres joueurs sont affichés 100 ms dans le passé,
 *   entre deux instantanés, pour un mouvement fluide.
 * - Les tirs, dégâts, éliminations et le score viennent du serveur.
 */
import * as THREE from 'three';
import type { Game } from '../game';
import { NetClient } from './client';
import { createCharacter, Character } from '../render/character';
import { lookFor } from '../skins';
import { createInput, InputState } from '../../shared/input';
import { BTN, INTERP_DELAY, NetInput, NetPlayer, NetSelf, ServerMsg, GameEvent, RoomInfo } from '../../shared/net';
import { WEAPONS } from '../../shared/weapons';
import { V3 } from '../../shared/math';
import { bodyHitboxes } from '../../shared/hitboxes';

interface Sample {
  t: number;
  p: V3;
  y: number;
  x: number;
  c: number;
  s: number;
  g: boolean;
  a: boolean;
}

interface Remote {
  id: number;
  char: Character;
  skin: string | null;
  buf: Sample[];
  pos: V3;
  alive: boolean;
}

interface Pending {
  n: NetInput;
  i: Pick<InputState, 'moveX' | 'moveY' | 'crouch' | 'ads' | 'sprint' | 'jump' | 'fire'>;
}

const lerpAngle = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

export class OnlineSession {
  remotes = new Map<number, Remote>();
  private pending: Pending[] = [];
  private outbox: NetInput[] = [];
  private seq = 0;
  private flushAcc = 0;
  /** Écart visuel de correction (lissé vers zéro). */
  corr = new THREE.Vector3();
  private replayInput = createInput();
  private off: () => void;
  ended: { winner: number | null; room: RoomInfo } | null = null;

  constructor(private game: Game, public net: NetClient) {
    this.off = net.on((m) => this.onMessage(m));
  }

  get me() {
    return this.net.id;
  }

  nameOf(id: number) {
    if (id === this.me) return 'Vous';
    return this.net.room?.players.find((p) => p.id === id)?.name ?? 'Joueur';
  }

  dispose() {
    this.off();
    for (const r of this.remotes.values()) this.game.world.scene.remove(r.char.root);
    this.remotes.clear();
    this.game.effects.laser(null, null, 0);
  }

  /** Enregistre la commande de cette image (après la simulation locale). */
  record(dt: number, inp: InputState) {
    const p = this.game.player;
    if (p.health.dead) return;
    const fire = inp.fire && !p.sprinting;
    const b = (fire ? BTN.fire : 0) | (inp.ads ? BTN.ads : 0) | (inp.crouch ? BTN.crouch : 0) | (inp.sprint ? BTN.sprint : 0)
      | (inp.jump ? BTN.jump : 0) | (inp.reload ? BTN.reload : 0);
    const n: NetInput = {
      seq: ++this.seq, dt, mx: inp.moveX, my: inp.moveY, yaw: p.yaw, pitch: p.pitch, b, w: p.current,
      vt: this.net.serverNow() - INTERP_DELAY,
    };
    this.pending.push({ n, i: { moveX: inp.moveX, moveY: inp.moveY, crouch: inp.crouch, ads: inp.ads, sprint: inp.sprint, jump: inp.jump, fire } });
    if (this.pending.length > 240) this.pending.shift();
    this.outbox.push(n);
  }

  /** Envoie l'équipement choisi dans l'armurerie. */
  sendLoadout(primary: string | null, secondary: string) {
    this.net.send({ t: 'loadout', primary, secondary });
  }

  update(dt: number) {
    // Envoi groupé des commandes, 30 fois par seconde.
    this.flushAcc += dt;
    if (this.flushAcc >= 1 / 30 && this.outbox.length) {
      this.flushAcc = 0;
      this.net.send({ t: 'in', list: this.outbox.splice(0, 16) });
    }
    this.corr.multiplyScalar(Math.exp(-dt * 14));

    // Interpolation des autres joueurs.
    const rt = this.net.serverNow() - INTERP_DELAY;
    for (const r of this.remotes.values()) {
      const b = r.buf;
      if (!b.length) continue;
      while (b.length > 2 && b[1].t <= rt) b.shift();
      let s: Sample;
      if (b.length >= 2 && rt >= b[0].t && rt <= b[1].t) {
        const k = (rt - b[0].t) / Math.max(1e-4, b[1].t - b[0].t);
        const a = b[0];
        const c = b[1];
        s = {
          t: rt, p: [a.p[0] + (c.p[0] - a.p[0]) * k, a.p[1] + (c.p[1] - a.p[1]) * k, a.p[2] + (c.p[2] - a.p[2]) * k],
          y: lerpAngle(a.y, c.y, k), x: a.x + (c.x - a.x) * k, c: a.c + (c.c - a.c) * k, s: c.s, g: c.g, a: c.a,
        };
      } else s = b[b.length - 1];
      r.pos = s.p;
      r.alive = s.a;
      r.char.setVisible(s.a);
      r.char.root.position.set(s.p[0], s.p[1], s.p[2]);
      r.char.root.rotation.y = s.y;
      r.char.update(dt, s.s, s.c, s.x, s.g);
    }
  }

  /** Zones de touche des autres joueurs (positions affichées), pour l'aspect visuel des tirs locaux. */
  remoteBoxes() {
    const out: ReturnType<typeof bodyHitboxes> = [];
    for (const r of this.remotes.values()) if (r.alive) out.push(...bodyHitboxes(r.pos));
    return out;
  }

  private onMessage(m: ServerMsg) {
    if (m.t === 'snap') this.onSnap(m.time, m.players, m.self, m.ev);
    else if (m.t === 'end') {
      this.ended = { winner: m.winner, room: m.room };
      this.game.onMatchEnd(m.winner, m.room);
    } else if (m.t === 'room' && m.room) {
      if (m.room.state === 'playing') this.ended = null;
      for (const p of m.room.players) {
        const r = this.remotes.get(p.id);
        if (r && r.skin !== p.skin) this.dropRemote(p.id);
      }
    }
  }

  private dropRemote(id: number) {
    const r = this.remotes.get(id);
    if (!r) return;
    this.game.world.scene.remove(r.char.root);
    this.remotes.delete(id);
  }

  private onSnap(time: number, players: NetPlayer[], self: NetSelf | null, events: GameEvent[]) {
    const g = this.game;
    const p = g.player;
    const seen = new Set<number>();
    for (const np of players) {
      if (np.id === this.me) {
        if (!np.a && !p.health.dead) g.onLocalDeath();
        else if (np.a && p.health.dead) g.onLocalSpawn(np.p, np.y);
        continue;
      }
      seen.add(np.id);
      let r = this.remotes.get(np.id);
      if (!r) {
        const skin = this.net.room?.players.find((x) => x.id === np.id)?.skin ?? null;
        const char = createCharacter(lookFor(skin));
        g.world.scene.add(char.root);
        r = { id: np.id, char, skin, buf: [], pos: np.p, alive: np.a };
        this.remotes.set(np.id, r);
      }
      r.buf.push({ t: time, p: np.p, y: np.y, x: np.x, c: np.c, s: np.s, g: np.g, a: np.a });
      if (r.buf.length > 30) r.buf.shift();
    }
    for (const id of [...this.remotes.keys()]) if (!seen.has(id)) this.dropRemote(id);

    for (const ev of events) this.onEvent(ev);

    // Réconciliation du joueur local.
    if (self && !p.health.dead) {
      this.pending = this.pending.filter((x) => x.n.seq > self.ack);
      const before: V3 = [...p.body.pos] as V3;
      p.body.pos = [...self.p] as V3;
      p.body.vel = [...self.v] as V3;
      p.body.onGround = self.g;
      p.crouch = self.c;
      const yaw = p.yaw;
      const ri = this.replayInput;
      for (const x of this.pending) {
        Object.assign(ri, x.i);
        p.yaw = x.n.yaw;
        p.simulateMove(x.n.dt, ri);
      }
      p.yaw = yaw;
      const err = new THREE.Vector3(before[0] - p.body.pos[0], before[1] - p.body.pos[1], before[2] - p.body.pos[2]);
      if (err.length() < 2) this.corr.add(err);
      else this.corr.set(0, 0, 0);
      p.health.hp = self.hp;
      // Armement confirmé par le serveur
      const ids = p.weapons.map((w) => w.def.id).join(',');
      if (self.load.join(',') !== ids) {
        const prim = self.load.find((id) => WEAPONS[id]?.slot === 1) ?? null;
        const sec = self.load.find((id) => WEAPONS[id]?.slot === 2) ?? 'p9';
        p.setLoadout(prim, sec, g.time);
        g.viewmodel.setWeapon(p.def.id);
      }
      if (!g.input.fire && self.cur === p.current && p.weapon.reloadEndsAt === null) {
        p.weapon.mag = self.mag;
        p.weapon.reserve = self.res;
      }
    }
  }

  private onEvent(ev: GameEvent) {
    const g = this.game;
    const me = this.me;
    switch (ev.e) {
      case 'shot': {
        if (ev.by === me) return; // nos propres tirs sont déjà affichés
        const r = this.remotes.get(ev.by);
        if (r) r.char.flash();
        const from = r ? r.char.muzzleWorld(new THREE.Vector3()) : new THREE.Vector3(...ev.from);
        ev.to.slice(0, 4).forEach((to) => g.effects.tracer(from, to, true));
        const pp = g.player.body.pos;
        const dx = ev.from[0] - pp[0];
        const dz = ev.from[2] - pp[2];
        const rel = Math.atan2(Math.sin(Math.atan2(-dx, -dz) - g.player.yaw), Math.cos(Math.atan2(-dx, -dz) - g.player.yaw));
        g.sfx.enemyShot(-Math.sin(rel), Math.hypot(dx, dz));
        return;
      }
      case 'impact':
        g.effects.impact(ev.at, ev.n);
        return;
      case 'hit':
        if (ev.by === me) {
          g.hud.hitMarker(ev.head, false);
          g.sfx.hit(ev.head);
          g.stats.hits++;
          g.stats.damage += ev.dmg;
          if (ev.head) g.stats.headshots++;
          g.showDamageNumber(ev.at, ev.dmg, ev.head);
          g.effects.burst(ev.at, [0, 1, 0], ev.head ? 10 : 5, ev.head ? [1, 0.85, 0.3] : [1, 0.45, 0.2], 2.5);
        }
        if (ev.target === me) {
          const r = this.remotes.get(ev.by);
          const pp = g.player.body.pos;
          const src = r ? r.pos : pp;
          const rel = Math.atan2(-(src[0] - pp[0]), -(src[2] - pp[2])) - g.player.yaw;
          g.sfx.hurt();
          g.hud.hurt(-Math.atan2(Math.sin(rel), Math.cos(rel)));
        }
        return;
      case 'kill': {
        const w = WEAPONS[ev.w]?.name ?? '';
        g.hud.killFeed(`${this.nameOf(ev.by)} ▸ ${this.nameOf(ev.target)}${ev.head ? ' (tête)' : ''} · ${w}`, ev.by === me || ev.target === me);
        if (ev.by === me) {
          g.stats.kills++;
          g.hud.hitMarker(ev.head, true);
          g.sfx.kill();
          const r = g.profile.rewardKill(ev.head);
          g.hud.reward(`+${r.xp} XP · +${r.credits} crédits`, ev.head);
        }
        if (ev.target === me) {
          g.stats.deaths++;
          g.onLocalDeath(this.nameOf(ev.by));
        }
        return;
      }
      case 'spawn':
        if (ev.id === me) {
          this.pending = [];
          this.corr.set(0, 0, 0);
          g.onLocalSpawn(ev.p, ev.y);
        }
        return;
    }
  }
}
