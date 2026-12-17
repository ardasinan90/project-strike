/**
 * Serveur multijoueur PROJECT STRIKE.
 *   npm run server            (port 8080 par défaut, variable PORT sinon)
 * Points d'accès : GET /health (surveillance), WebSocket sur la même adresse.
 */
import { createServer, IncomingMessage, ServerResponse } from 'node:http';
import type { Duplex } from 'node:stream';
import { randomInt } from 'node:crypto';
import { acceptUpgrade, WsConnection } from './ws';
import { Room, ServerPlayer, Conn } from './room';
import {
  ClientMsg, ServerMsg, PROTOCOL, TICK_RATE, SNAPSHOT_RATE, DEFAULT_RULES, RoomRules, CODE_ALPHABET, isRoomCode, cleanName,
} from '../src/shared/net';
import { SKINS } from '../src/shared/cosmetics';

const PORT = Number(process.env.PORT) || 8080;
const ALLOWED = (process.env.ALLOWED_ORIGINS ?? '').split(',').map((s: string) => s.trim()).filter(Boolean);
const RECONNECT_GRACE = 60; // s
const t0 = performance.now();
const now = () => (performance.now() - t0) / 1000;

const rooms = new Map<string, Room>();
const byToken = new Map<string, { room: Room; player: ServerPlayer }>();
let nextId = 1;

function newCode(): string {
  for (;;) {
    let c = '';
    for (let i = 0; i < 5; i++) c += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    if (!rooms.has(c)) return c;
  }
}

function validRules(r: Partial<RoomRules> | undefined): RoomRules {
  const kills = [10, 20, 30, 50].includes(Number(r?.killTarget)) ? Number(r!.killTarget) : DEFAULT_RULES.killTarget;
  const minutes = [5, 10, 15].includes(Number(r?.minutes)) ? Number(r!.minutes) : DEFAULT_RULES.minutes;
  return { mode: 'deathmatch', killTarget: kills, minutes };
}

class Client implements Conn {
  id = 0;
  name = 'Joueur';
  skin: string | null = null;
  token = '';
  room: Room | null = null;
  player: ServerPlayer | null = null;
  private window = 0;
  private count = 0;

  constructor(public ws: WsConnection) {
    ws.onMessage = (text) => this.onMessage(text);
    ws.onClose = () => this.onClose();
  }

  send(msg: ServerMsg) {
    this.ws.send(JSON.stringify(msg));
  }

  private onMessage(text: string) {
    // Limite de débit : 150 messages par seconde au maximum.
    const sec = Math.floor(Date.now() / 1000);
    if (sec !== this.window) {
      this.window = sec;
      this.count = 0;
    }
    if (++this.count > 150) return;
    let m: ClientMsg;
    try {
      m = JSON.parse(text);
    } catch {
      return;
    }
    if (!m || typeof m !== 'object') return;
    if (m.t !== 'hello' && !this.id) return;
    switch (m.t) {
      case 'hello': return this.hello(m);
      case 'quick': return this.quick();
      case 'create': return this.create(m.rules);
      case 'join': return this.join(String(m.code ?? '').toUpperCase());
      case 'leave': return this.leave();
      case 'start':
        if (this.room && this.room.host === this.id && this.room.state === 'lobby') this.room.start(now());
        return;
      case 'loadout':
        if (this.room && this.player) this.room.setLoadout(this.player, m.primary, m.secondary, now());
        return;
      case 'in':
        if (this.player && Array.isArray(m.list)) {
          for (const n of m.list.slice(0, 16)) if (n && typeof n.seq === 'number' && n.seq > this.player.ack) this.player.queue.push(n);
          if (this.player.queue.length > 90) this.player.queue.splice(0, this.player.queue.length - 90);
        }
        return;
      case 'ping':
        if (this.player) this.player.ping = Math.max(0, Math.min(999, Number(m.r) || 0));
        return this.send({ t: 'pong', c: Number(m.c) || 0, s: now() });
    }
  }

  private hello(m: Extract<ClientMsg, { t: 'hello' }>) {
    if (m.v !== PROTOCOL) {
      this.send({ t: 'error', msg: 'Version du jeu différente du serveur : rechargez la page.' });
      return;
    }
    this.name = cleanName(m.name);
    this.skin = SKINS.some((s) => s.id === m.skin) ? m.skin : null;
    this.token = typeof m.token === 'string' ? m.token.slice(0, 64) : '';
    // Reconnexion : on reprend sa place (et son score) dans la salle.
    const prev = this.token ? byToken.get(this.token) : undefined;
    if (prev && rooms.get(prev.room.code) === prev.room && prev.room.players.get(prev.player.id) === prev.player) {
      this.id = prev.player.id;
      this.room = prev.room;
      this.player = prev.player;
      prev.player.conn = this;
      prev.player.disconnectedAt = 0;
      prev.player.name = this.name;
      this.send({ t: 'welcome', id: this.id, time: now() });
      prev.room.broadcastInfo();
      return;
    }
    this.id = nextId++;
    this.send({ t: 'welcome', id: this.id, time: now() });
    this.send({ t: 'room', room: null });
  }

  private enter(room: Room) {
    this.leave();
    const p = new ServerPlayer(this.id, this.token, this.name, this.skin, this);
    this.room = room;
    this.player = p;
    if (this.token) byToken.set(this.token, { room, player: p });
    room.add(p, now());
  }

  private quick() {
    if (this.room?.kind === 'public') return;
    let room = [...rooms.values()].find((r) => r.kind === 'public' && !r.full);
    if (!room) {
      room = new Room(newCode(), 'public', { ...DEFAULT_RULES });
      rooms.set(room.code, room);
      room.start(now());
    }
    this.enter(room);
  }

  private create(rules: Partial<RoomRules>) {
    const room = new Room(newCode(), 'private', validRules(rules));
    rooms.set(room.code, room);
    this.enter(room);
  }

  private join(code: string) {
    if (!isRoomCode(code)) return this.send({ t: 'error', msg: 'Code de salle invalide.' });
    const room = rooms.get(code);
    if (!room) return this.send({ t: 'error', msg: 'Aucune salle avec ce code.' });
    if (room.full) return this.send({ t: 'error', msg: 'Cette salle est complète.' });
    this.enter(room);
  }

  leave() {
    const room = this.room;
    if (!room || !this.player) return;
    room.remove(this.player.id);
    if (this.token) byToken.delete(this.token);
    if (room.count === 0) rooms.delete(room.code);
    this.room = null;
    this.player = null;
    this.send({ t: 'room', room: null });
  }

  private onClose() {
    if (this.player && this.room) {
      // On garde la place un moment pour permettre la reconnexion.
      this.player.conn = null;
      this.player.disconnectedAt = now();
      this.player.alive = false;
      this.room.broadcastInfo();
    }
  }
}

// ------------------------------------------------------------------ Boucle de simulation
let snapAcc = 0;
let last = now();
setInterval(() => {
  const t = now();
  const dt = Math.min(0.1, t - last);
  last = t;
  snapAcc += dt;
  const sendSnap = snapAcc >= 1 / SNAPSHOT_RATE;
  if (sendSnap) snapAcc = 0;
  for (const room of rooms.values()) {
    // Joueurs déconnectés depuis trop longtemps : retirés.
    for (const p of [...room.players.values()]) {
      if (!p.conn && p.disconnectedAt && t - p.disconnectedAt > RECONNECT_GRACE) {
        room.remove(p.id);
        byToken.delete(p.token);
      }
    }
    if (room.count === 0) {
      rooms.delete(room.code);
      continue;
    }
    room.tick(dt, t);
    if (sendSnap && room.state !== 'lobby') {
      for (const p of room.players.values()) p.conn?.send(room.snapshot(p, t));
      room.events = [];
    }
  }
}, 1000 / TICK_RATE);

// ------------------------------------------------------------------ HTTP + WebSocket
const server = createServer((req: IncomingMessage, res: ServerResponse) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'text/plain' });
    res.end('ok');
    return;
  }
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*' });
  const players = [...rooms.values()].reduce((a, r) => a + r.count, 0);
  res.end(`Serveur PROJECT STRIKE · protocole ${PROTOCOL} · ${rooms.size} salle(s) · ${players} joueur(s)\n`);
});

server.on('upgrade', (req: IncomingMessage, socket: Duplex) => {
  const origin = String(req.headers.origin ?? '');
  if (ALLOWED.length && !ALLOWED.includes(origin)) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.destroy();
    return;
  }
  const ws = acceptUpgrade(req, socket);
  if (ws) new Client(ws);
});

server.listen(PORT, () => console.log(`Serveur PROJECT STRIKE prêt sur le port ${PORT}`));
