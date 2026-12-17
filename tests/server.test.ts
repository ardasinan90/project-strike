/**
 * Tests du serveur multijoueur :
 * - simulation de salle (tirs validés, dégâts, élimination, protection, anti-accélération) ;
 * - bout en bout : vrai serveur + deux clients WebSocket distincts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { Room, ServerPlayer } from '../server/room';
import { BTN, NetInput, ServerMsg, DEFAULT_RULES } from '../src/shared/net';
import { V3 } from '../src/shared/math';

const sink = () => {
  const msgs: ServerMsg[] = [];
  return { msgs, send: (m: ServerMsg) => msgs.push(m) };
};

/** Lacet pour regarder de a vers b (repère du jeu : avant = -Z). */
const yawTo = (a: V3, b: V3) => Math.atan2(-(b[0] - a[0]), -(b[2] - a[2]));

function duel() {
  const room = new Room('TEST2', 'private', { ...DEFAULT_RULES, killTarget: 2 });
  const a = new ServerPlayer(1, 'ta', 'Alpha', null, sink());
  const b = new ServerPlayer(2, 'tb', 'Bravo', null, sink());
  room.add(a, 0);
  room.add(b, 0);
  room.start(0);
  // Placement contrôlé : face à face dans le mid, 12 m d'écart, sans obstacle.
  a.sim.body.pos = [0, 0.02, 18];
  b.sim.body.pos = [0, 0.02, 6];
  a.protectedUntil = b.protectedUntil = 0;
  return { room, a, b };
}

let seq = 0;
function input(p: ServerPlayer, target: V3 | null, buttons: number, dt = 1 / 30, t = 0): NetInput {
  const eye = p.sim.eye();
  const yaw = target ? yawTo(eye, target) : p.sim.yaw;
  const pitch = target ? Math.atan2(target[1] - eye[1], Math.hypot(target[0] - eye[0], target[2] - eye[2])) : 0;
  return { seq: ++seq, dt, mx: 0, my: 0, yaw, pitch, b: buttons, w: 0, vt: t };
}

test('le serveur valide les tirs et élimine en 3 balles au corps (VK-7)', () => {
  const { room, a, b } = duel();
  let t = 0;
  for (let i = 0; i < 90 && b.alive; i++) {
    t += 1 / 30;
    // Tir coup par coup (appui/relâche) pour annuler le recul : visée au torse.
    const chest: V3 = [b.sim.body.pos[0], 1.2, b.sim.body.pos[2]];
    a.queue.push(input(a, chest, i % 6 === 0 ? BTN.fire : 0, 1 / 30, t));
    room.tick(1 / 30, t);
  }
  assert.equal(b.alive, false, `PV restants : ${b.sim.health.hp}`);
  assert.equal(a.kills, 1);
  assert.equal(a.sim.weapon.reserve, a.sim.def.reserve, 'réserve rechargée après l’élimination');
  assert.equal(b.deaths, 1);
  const kinds = room.events.map((e) => e.e);
  assert.ok(kinds.includes('shot') && kinds.includes('hit') && kinds.includes('kill'));
});

test('le client ne peut pas tirer plus vite que la cadence de l’arme', () => {
  const { room, a } = duel();
  // 60 commandes « tir » envoyées d'un coup pour 0,1 s de temps réel.
  for (let i = 0; i < 60; i++) a.queue.push(input(a, null, BTN.fire, 0.05, 0));
  room.tick(0.1, 0.1);
  const shots = room.events.filter((e) => e.e === 'shot').length;
  assert.ok(shots <= 3, `${shots} tirs acceptés`);
});

test('protection d’apparition : pas de dégâts pendant 1,5 s', () => {
  const { room, a, b } = duel();
  b.protectedUntil = 10;
  let t = 0;
  for (let i = 0; i < 30; i++) {
    t += 1 / 30;
    a.queue.push(input(a, [0, 1.2, 6], i % 6 === 0 ? BTN.fire : 0, 1 / 30, t));
    room.tick(1 / 30, t);
  }
  assert.equal(b.sim.health.hp, 100);
});

test('compensation de latence : le tir vise la position vue par le tireur', () => {
  const { room, a, b } = duel();
  // B se trouvait à x=0 il y a 0,15 s, puis s'est déplacé à x=3.
  b.history = [{ t: 0.85, p: [0, 0.02, 6], c: 0 }, { t: 1.0, p: [3, 0.02, 6], c: 0 }];
  b.sim.body.pos = [3, 0.02, 6];
  a.clock = 1;
  a.queue.push({ ...input(a, [0, 1.2, 6], BTN.fire, 1 / 30), vt: 0.85 });
  room.tick(1 / 30, 1.0);
  assert.ok(room.events.some((e) => e.e === 'hit' && e.target === 2), 'touché à l’ancienne position');
});

test('chargeur vide : le serveur recharge automatiquement, comme le client', () => {
  const { room, a } = duel();
  let t = 0;
  for (let i = 0; i < 10; i++) {
    // on attend la fin de la sortie d'arme (0,2 s après l'apparition)
    a.queue.push(input(a, null, 0, 1 / 30, t));
    room.tick(1 / 30, (t += 1 / 30));
  }
  a.sim.weapon.mag = 0;
  a.queue.push(input(a, null, BTN.fire, 1 / 30, t));
  room.tick(1 / 30, (t += 1 / 30));
  assert.notEqual(a.sim.weapon.reloadEndsAt, null);
  for (let i = 0; i < 80; i++) {
    a.queue.push(input(a, null, 0, 1 / 30, t));
    room.tick(1 / 30, (t += 1 / 30));
  }
  assert.equal(a.sim.weapon.mag, 30);
});

// ------------------------------------------------------------------ Bout en bout
test('deux clients WebSocket distincts jouent dans la même salle privée', async () => {
  const port = 18000 + Math.floor(Math.random() * 1000);
  const srv = spawn(process.execPath, ['--import', 'tsx', 'server/index.ts'], { env: { ...process.env, PORT: String(port) }, stdio: 'pipe' });
  try {
    await new Promise<void>((res, rej) => {
      const to = setTimeout(() => rej(new Error('serveur non démarré')), 15000);
      srv.stdout.on('data', (d: unknown) => String(d).includes('prêt') && (clearTimeout(to), res()));
    });
    const open = (name: string) =>
      new Promise<{ ws: WebSocket; msgs: ServerMsg[] }>((res) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}`);
        const msgs: ServerMsg[] = [];
        ws.onmessage = (e) => msgs.push(JSON.parse(String(e.data)));
        ws.onopen = () => {
          ws.send(JSON.stringify({ t: 'hello', v: 1, name, skin: 'ghost', token: name + Math.random() }));
          res({ ws, msgs });
        };
      });
    const wait = async (fn: () => boolean, ms = 4000) => {
      const end = Date.now() + ms;
      while (!fn()) {
        if (Date.now() > end) throw new Error('délai dépassé');
        await new Promise((r) => setTimeout(r, 20));
      }
    };
    const A = await open('Alpha');
    const B = await open('Bravo');
    await wait(() => A.msgs.some((m) => m.t === 'welcome') && B.msgs.some((m) => m.t === 'welcome'));
    A.ws.send(JSON.stringify({ t: 'create', rules: { killTarget: 10, minutes: 5 } }));
    await wait(() => A.msgs.some((m) => m.t === 'room' && m.room));
    const room = (A.msgs.filter((m) => m.t === 'room' && m.room).pop() as any).room;
    assert.match(room.code, /^[A-Z2-9]{5}$/);
    B.ws.send(JSON.stringify({ t: 'join', code: room.code }));
    await wait(() => B.msgs.some((m) => m.t === 'room' && (m as any).room?.players.length === 2));
    // Seul l'hôte peut lancer la partie
    B.ws.send(JSON.stringify({ t: 'start' }));
    await new Promise((r) => setTimeout(r, 200));
    assert.ok(!B.msgs.some((m) => m.t === 'snap'), 'un invité ne peut pas lancer');
    A.ws.send(JSON.stringify({ t: 'start' }));
    await wait(() => A.msgs.some((m) => m.t === 'snap') && B.msgs.some((m) => m.t === 'snap'));
    const snapB = B.msgs.filter((m) => m.t === 'snap').pop() as Extract<ServerMsg, { t: 'snap' }>;
    assert.equal(snapB.players.length, 2, 'chaque client voit les deux joueurs');
    // A se déplace : B doit voir la position de A changer.
    const idA = (A.msgs.find((m) => m.t === 'welcome') as any).id;
    const before = snapB.players.find((p) => p.id === idA)!.p;
    let s = 0;
    const iv = setInterval(() => {
      const list = Array.from({ length: 3 }, () => ({ seq: ++s, dt: 1 / 60, mx: 0, my: 1, yaw: 0, pitch: 0, b: 0, w: 0, vt: 0 }));
      A.ws.send(JSON.stringify({ t: 'in', list }));
    }, 50);
    await new Promise((r) => setTimeout(r, 800));
    clearInterval(iv);
    await new Promise((r) => setTimeout(r, 200));
    const after = (B.msgs.filter((m) => m.t === 'snap').pop() as any).players.find((p: any) => p.id === idA).p;
    const moved = Math.hypot(after[0] - before[0], after[2] - before[2]);
    assert.ok(moved > 1 && moved < 6, `A s'est déplacé de ${moved.toFixed(2)} m vu par B`);
    A.ws.close();
    B.ws.close();
  } finally {
    srv.kill();
  }
});
