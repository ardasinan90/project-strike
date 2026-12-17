/**
 * Connexion au serveur multijoueur : WebSocket, synchronisation d'horloge
 * (ping), reconnexion automatique avec le même jeton (on retrouve sa place).
 */
import { ClientMsg, ServerMsg, RoomInfo, PROTOCOL } from '../../shared/net';

export type NetStatus = 'off' | 'connecting' | 'online' | 'reconnecting' | 'error';

const TOKEN_KEY = 'project-strike.token';

function token(): string {
  try {
    let t = localStorage.getItem(TOKEN_KEY);
    if (!t) {
      t = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(TOKEN_KEY, t);
    }
    return t;
  } catch {
    return Math.random().toString(36).slice(2) + Date.now().toString(36);
  }
}

export class NetClient {
  private ws: WebSocket | null = null;
  status: NetStatus = 'off';
  id = 0;
  room: RoomInfo | null = null;
  rtt = 0;
  private offset = 0;
  private synced = false;
  private url = '';
  private hello: { name: string; skin: string | null } = { name: 'Joueur', skin: null };
  private pingTimer = 0;
  private retries = 0;
  private wantOpen = false;
  private queue: ClientMsg[] = [];
  private listeners = new Set<(m: ServerMsg) => void>();
  private statusListeners = new Set<(s: NetStatus, detail?: string) => void>();

  /** Abonnement aux messages du serveur ; renvoie la fonction de désabonnement. */
  on(fn: (m: ServerMsg) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onStatusChange(fn: (s: NetStatus, detail?: string) => void) {
    this.statusListeners.add(fn);
    return () => this.statusListeners.delete(fn);
  }

  /** Temps serveur estimé (s). */
  serverNow(): number {
    return performance.now() / 1000 + this.offset;
  }

  connect(url: string, name: string, skin: string | null) {
    this.hello = { name, skin };
    if (this.ws && this.url === url && (this.status === 'online' || this.status === 'connecting')) return;
    this.url = url;
    this.wantOpen = true;
    this.retries = 0;
    this.open();
  }

  private open() {
    this.close(false);
    this.setStatus(this.retries ? 'reconnecting' : 'connecting');
    let ws: WebSocket;
    try {
      ws = new WebSocket(this.url);
    } catch {
      this.setStatus('error', 'Adresse de serveur invalide.');
      return;
    }
    this.ws = ws;
    ws.onopen = () => {
      ws.send(JSON.stringify({ t: 'hello', v: PROTOCOL, name: this.hello.name, skin: this.hello.skin, token: token() } satisfies ClientMsg));
      this.ping();
      clearInterval(this.pingTimer);
      this.pingTimer = window.setInterval(() => this.ping(), 2000);
    };
    ws.onmessage = (e) => {
      let m: ServerMsg;
      try {
        m = JSON.parse(String(e.data));
      } catch {
        return;
      }
      if (m.t === 'welcome') {
        this.id = m.id;
        this.retries = 0;
        this.setStatus('online');
        for (const q of this.queue.splice(0)) this.send(q);
      } else if (m.t === 'pong') {
        const nowL = performance.now() / 1000;
        this.rtt = Math.max(0, nowL - m.c);
        const est = m.s + this.rtt / 2 - nowL;
        this.offset = this.synced ? this.offset * 0.8 + est * 0.2 : est;
        this.synced = true;
      } else if (m.t === 'room') {
        this.room = m.room;
      } else if (m.t === 'end') {
        this.room = m.room;
      } else if (m.t === 'snap' && !this.synced) {
        this.offset = m.time - performance.now() / 1000;
      }
      for (const fn of this.listeners) fn(m);
    };
    ws.onclose = () => {
      clearInterval(this.pingTimer);
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.wantOpen && this.retries < 6) {
        this.retries++;
        this.setStatus('reconnecting');
        setTimeout(() => this.wantOpen && this.open(), 1500);
      } else if (this.wantOpen) {
        this.setStatus('error', 'Serveur injoignable.');
      }
    };
  }

  private ping() {
    this.send({ t: 'ping', c: performance.now() / 1000, r: Math.round(this.rtt * 1000) });
  }

  send(m: ClientMsg) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && (this.status === 'online' || m.t === 'hello' || m.t === 'ping')) {
      this.ws.send(JSON.stringify(m));
    } else if (m.t !== 'in' && m.t !== 'ping') {
      this.queue.push(m); // envoyé dès la connexion
    }
  }

  close(stop = true) {
    if (stop) {
      this.wantOpen = false;
      this.room = null;
      this.queue = [];
      this.setStatus('off');
    }
    clearInterval(this.pingTimer);
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onclose = null;
      try {
        ws.close();
      } catch {
        /* ignoré */
      }
    }
  }

  private setStatus(s: NetStatus, detail?: string) {
    this.status = s;
    for (const fn of this.statusListeners) fn(s, detail);
  }
}
