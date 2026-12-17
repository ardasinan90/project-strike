/**
 * Serveur WebSocket minimal (RFC 6455) sur le module http de Node.
 * Aucune dépendance externe : poignée de main, trames texte, ping/pong,
 * fermeture, fragmentation, limite de taille des messages.
 */
import { createHash } from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const MAX_MESSAGE = 64 * 1024;

export class WsConnection {
  private buf = Buffer.alloc(0);
  private frags: Buffer[] = [];
  private fragOp = 0;
  open = true;
  onMessage: (text: string) => void = () => {};
  onClose: () => void = () => {};
  lastSeen = Date.now();

  constructor(private socket: Duplex, public ip: string) {
    socket.on('data', (d: Buffer) => this.onData(d));
    socket.on('close', () => this.finish());
    socket.on('error', () => this.finish());
  }

  send(text: string) {
    if (!this.open) return;
    const payload = Buffer.from(text, 'utf8');
    const len = payload.length;
    let head: Buffer;
    if (len < 126) head = Buffer.from([0x81, len]);
    else if (len < 65536) {
      head = Buffer.alloc(4);
      head[0] = 0x81;
      head[1] = 126;
      head.writeUInt16BE(len, 2);
    } else {
      head = Buffer.alloc(10);
      head[0] = 0x81;
      head[1] = 127;
      head.writeBigUInt64BE(BigInt(len), 2);
    }
    this.socket.write(Buffer.concat([head, payload]));
  }

  close(code = 1000) {
    if (!this.open) return;
    const b = Buffer.alloc(4);
    b[0] = 0x88;
    b[1] = 2;
    b.writeUInt16BE(code, 2);
    try {
      this.socket.write(b);
    } catch {
      /* ignoré */
    }
    this.socket.end();
    this.finish();
  }

  private finish() {
    if (!this.open) return;
    this.open = false;
    this.socket.destroy();
    this.onClose();
  }

  private onData(d: Buffer) {
    this.lastSeen = Date.now();
    this.buf = Buffer.concat([this.buf, d]);
    if (this.buf.length > MAX_MESSAGE * 2) return this.close(1009);
    for (;;) {
      if (this.buf.length < 2) return;
      const b0 = this.buf[0];
      const b1 = this.buf[1];
      const fin = (b0 & 0x80) !== 0;
      const op = b0 & 0x0f;
      const masked = (b1 & 0x80) !== 0;
      let len = b1 & 0x7f;
      let off = 2;
      if (len === 126) {
        if (this.buf.length < 4) return;
        len = this.buf.readUInt16BE(2);
        off = 4;
      } else if (len === 127) {
        if (this.buf.length < 10) return;
        const big = this.buf.readBigUInt64BE(2);
        if (big > BigInt(MAX_MESSAGE)) return this.close(1009);
        len = Number(big);
        off = 10;
      }
      if (len > MAX_MESSAGE) return this.close(1009);
      if (!masked) return this.close(1002); // les clients doivent masquer
      if (this.buf.length < off + 4 + len) return;
      const mask = this.buf.subarray(off, off + 4);
      const data = Buffer.from(this.buf.subarray(off + 4, off + 4 + len));
      for (let i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
      this.buf = this.buf.subarray(off + 4 + len);

      if (op === 0x8) return this.close();
      if (op === 0x9) {
        // ping → pong
        const head = Buffer.from([0x8a, data.length]);
        if (data.length < 126) this.socket.write(Buffer.concat([head, data]));
        continue;
      }
      if (op === 0xa) continue;
      if (op === 0x1 || op === 0x2) {
        if (fin) this.deliver(op, data);
        else {
          this.fragOp = op;
          this.frags = [data];
        }
      } else if (op === 0x0) {
        this.frags.push(data);
        if (this.frags.reduce((a, f) => a + f.length, 0) > MAX_MESSAGE) return this.close(1009);
        if (fin) {
          this.deliver(this.fragOp, Buffer.concat(this.frags));
          this.frags = [];
        }
      }
    }
  }

  private deliver(op: number, data: Buffer) {
    if (op !== 0x1) return; // seuls les messages texte (JSON) sont acceptés
    this.onMessage(data.toString('utf8'));
  }
}

/** Termine la poignée de main HTTP « Upgrade: websocket ». */
export function acceptUpgrade(req: IncomingMessage, socket: Duplex): WsConnection | null {
  const key = req.headers['sec-websocket-key'];
  if (typeof key !== 'string' || (req.headers.upgrade ?? '').toLowerCase() !== 'websocket') {
    socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
    socket.destroy();
    return null;
  }
  const accept = createHash('sha1').update(key + GUID).digest('base64');
  socket.write(
    'HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
      `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
  );
  const ip = (String(req.headers['x-forwarded-for'] ?? '').split(',')[0] || req.socket.remoteAddress || '').trim();
  (socket as any).setNoDelay?.(true);
  return new WsConnection(socket, ip);
}
