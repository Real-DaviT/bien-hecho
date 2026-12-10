// Prueba del protocolo de salas con almacén en memoria: anfitrión + invitados + bots,
// privacidad de manos, reanudación del anfitrión y chat.
import assert from 'node:assert/strict';
import { MemoryDB } from '../public/js/net/memoryStore.js';
import { buildRtdbStore } from '../public/js/net/rtdbStore.js';
import { FakeRTDB } from './fakeRtdb.mjs';
import { OnlineSession } from '../public/js/net/session.js';
import { config } from '../public/js/net/runner.js';

config.botDelay = [0, 0];

// STORE=rtdb ejecuta las mismas pruebas contra el almacén de Realtime Database (con un RTDB falso que imita sus rarezas).
const BACKEND = process.env.STORE === 'rtdb' ? 'rtdb' : 'memoria';
class RtdbTestDB {
  constructor() { this.fake = new FakeRTDB(); }
  client(uid) { return buildRtdbStore(this.fake.sdkFor(uid), uid); }
}
const makeDB = () => (BACKEND === 'rtdb' ? new RtdbTestDB() : new MemoryDB());
const sleep = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 4000) => { const t0 = Date.now(); while (!fn()) { if (Date.now() - t0 > ms) throw new Error('timeout esperando condición'); await sleep(2); } };

const topOf = (pile) => pile.cards[pile.cards.length - 1];
function actionMC(s) {
  const { pub, priv } = s.state;
  for (const c of priv.hand) for (let i = 0; i < pub.piles.length; i++) {
    const t = topOf(pub.piles[i]);
    if (t.c === c.c || t.n === c.n) return { type: 'play', cardId: c.id, pile: i };
  }
  return null;
}
function actionMS(s) {
  const { pub, priv } = s.state;
  const card = priv.hand[0];
  const open = pub.parts.filter((p) => !p.built && p.placed < p.size);
  if (card.icon === 'x') {
    // La X no va al robot: bloquear a otro jugador (si se puede) o descartarla.
    const target = pub.order.find((id) => id !== s.state.me.id && !(pub.blocked && pub.blocked[id]) && pub.handCounts[id] > 0);
    if (target && Math.random() < 0.5) return { type: 'block', cardId: card.id, target };
    return { type: 'discard', cardId: card.id };
  }
  if (open.length && Math.random() < 0.7) return { type: 'place', cardId: card.id, part: open[Math.floor(Math.random() * open.length)].key };
  return { type: 'discard', cardId: card.id };
}

async function playOut(sessions, chooser, maxSteps = 3000) {
  for (let step = 0; step < maxSteps; step++) {
    await sleep(1);
    const anyPub = sessions[0].state.pub;
    if (anyPub && anyPub.status !== 'playing') return anyPub;
    for (const s of sessions) {
      const p = s.state.pub;
      if (p && p.status === 'playing' && p.turnPid === s.state.me.id && s.state.priv) {
        const a = chooser(s);
        if (a) { const turnBefore = p.seq; s.send(a); await until(() => s.state.pub && s.state.pub.seq !== turnBefore, 3000); }
      }
    }
  }
  throw new Error('la partida no terminó');
}

let passed = 0;
const t = async (name, fn) => { await fn(); passed++; console.log(`  ok  [${BACKEND}] ` + name); };

await t('MC online: sala con anfitrión, 2 invitados y 1 bot; privacidad y fin de partida', async () => {
  const db = makeDB();
  const mk = (id, name) => ({ store: db.client(id), me: { id, name } });
  const H = mk('u-host', 'Ana'), G1 = mk('u-g1', 'Beto'), G2 = mk('u-g2', 'Cami');
  const host = await OnlineSession.create({ store: H.store, game: 'mc', me: H.me, settings: { difficulty: 'beginner', mode: 'remoto' } });
  const code = host.state.code;
  assert.match(code, /^[A-Z2-9]{4}$/);
  const g1 = await OnlineSession.join({ store: G1.store, code, me: G1.me });
  const g2 = await OnlineSession.join({ store: G2.store, code: code.toLowerCase(), me: G2.me });
  await host.addBot();
  await until(() => host.state.members.length === 4 && g1.state.members.length === 4);
  assert.deepEqual(host.state.members.map((m) => m.name).slice(0, 3), ['Ana', 'Beto', 'Cami']);
  await assert.rejects(OnlineSession.join({ store: db.client('u-g3'), code, me: { id: 'u-g3', name: 'Dani' } }), /llena/);
  await host.start();
  await until(() => g1.state.pub && g1.state.priv && g2.state.pub && g2.state.priv);

  // Privacidad: lo que recibe un invitado nunca contiene las manos de otros
  const g1Seen = JSON.stringify({ pub: g1.state.pub, priv: g1.state.priv, room: g1.state.room });
  for (const c of host.state.priv.hand) {
    assert.ok(!g1Seen.includes(`"id":"${c.id}"`), 'el invitado ve una carta del anfitrión');
  }
  assert.equal(g1.state.priv.hand.length, 4);
  assert.equal(host.state.pub.total, 12); // 4 jugadores, principiante

  // Un invitado no puede leer privados ajenos (el almacén en memoria no aplica reglas; comprobamos que la sesión nunca pide otros)
  const final = await playOut([host, g1, g2], (s) => actionMC(s));
  assert.ok(['won', 'lost'].includes(final.status));
  await until(() => g1.state.pub.status !== 'playing' && g2.state.pub.status !== 'playing');
  host.destroy(); g1.destroy(); g2.destroy();
});

await t('MC online: el anfitrión recarga la página en plena partida y continúa', async () => {
  const db = makeDB();
  const hs = db.client('u-host');
  const me = { id: 'u-host', name: 'Ana' };
  let host = await OnlineSession.create({ store: hs, game: 'mc', me, settings: { difficulty: 'beginner' } });
  const code = host.state.code;
  const g = await OnlineSession.join({ store: db.client('u-g'), code, me: { id: 'u-g', name: 'Beto' } });
  await host.start();
  await until(() => g.state.pub && g.state.priv);
  // jugar unas cuantas jugadas
  for (let i = 0; i < 6; i++) {
    for (const s of [host, g]) {
      const p = s.state.pub;
      if (p.status === 'playing' && p.turnPid === s.state.me.id) {
        const a = actionMC(s); const seq = p.seq; s.send(a); await until(() => s.state.pub.seq !== seq || s.state.pub.status !== 'playing');
        await until(() => g.state.pub.seq === host.state.pub.seq);
      }
    }
  }
  const seqBefore = host.state.pub.seq;
  const handBefore = JSON.stringify(host.state.priv.hand);
  host.destroy(); // "cierra la pestaña"
  const host2 = await OnlineSession.join({ store: hs, code, me });
  assert.equal(host2.state.isHost, true);
  await until(() => host2.state.pub && host2.state.priv);
  assert.equal(host2.state.pub.seq, seqBefore);
  assert.equal(JSON.stringify(host2.state.priv.hand), handBefore);
  const final = await playOut([host2, g], (s) => actionMC(s));
  assert.ok(['won', 'lost'].includes(final.status));
  host2.destroy(); g.destroy();
});

await t('MS online: 6 jugadores (3 reales + 3 bots), identidades privadas y fin', async () => {
  const db = makeDB();
  const mk = (id, name) => ({ store: db.client(id), me: { id, name } });
  const H = mk('h', 'Ana'), A = mk('a', 'Beto'), B = mk('b', 'Cami');
  const host = await OnlineSession.create({ store: H.store, game: 'ms', me: H.me, settings: { mode: 'remoto' } });
  const code = host.state.code;
  const ga = await OnlineSession.join({ store: A.store, code, me: A.me });
  const gb = await OnlineSession.join({ store: B.store, code, me: B.me });
  await assert.rejects(host.start(), /al menos 4/);
  await host.addBot(); await host.addBot(); await host.addBot();
  await until(() => host.state.members.length === 6);
  await host.start();
  await until(() => ga.state.pub && ga.state.priv && gb.state.priv && host.state.priv);
  const all = [host, ga, gb];
  for (const s of all) assert.ok(['engineer', 'saboteur'].includes(s.state.priv.identity));
  const pubStr = JSON.stringify(ga.state.pub);
  assert.ok(!pubStr.includes('saboteur') && !pubStr.includes('engineer'), 'la vista pública filtra identidades');
  const final = await playOut(all, (s) => actionMS(s));
  assert.ok(['engineers', 'saboteurs'].includes(final.status));
  await until(() => ga.state.pub.final);
  assert.equal(Object.keys(ga.state.pub.final.identities).length, 6);
  // Nueva partida: de vuelta a la sala
  await host.backToLobby();
  await until(() => ga.state.room.status === 'lobby' && !ga.state.pub);
  await host.start();
  await until(() => ga.state.pub && ga.state.pub.status === 'playing' && ga.state.priv && ga.state.priv.hand.length === 3);
  host.destroy(); ga.destroy(); gb.destroy();
});

await t('Chat en vivo, expulsión y cierre de sala', async () => {
  const db = makeDB();
  const host = await OnlineSession.create({ store: db.client('h'), game: 'mc', me: { id: 'h', name: 'Ana' }, settings: { mode: 'remoto' } });
  const g = await OnlineSession.join({ store: db.client('g'), code: host.state.code, me: { id: 'g', name: 'Beto' } });
  const got = [];
  g.onChat((msgs, initial) => got.push(...msgs.map((m) => ({ ...m, initial }))));
  await host.sendChat({ kind: 'text', text: 'hola equipo' });
  await host.sendChat({ kind: 'ping', text: 'No juegues aquí', target: 2 });
  await until(() => got.length >= 2);
  assert.equal(got[0].text, 'hola equipo');
  assert.equal(got[1].kind, 'ping');
  assert.equal(got[1].target, 2);
  await g.sendChat({ kind: 'text', text: 'x'.repeat(500) });
  await until(() => host.state.chat.length >= 3);
  assert.equal(host.state.chat[2].text.length, 200);
  await host.removeMember('g');
  await until(() => g.state.kicked);
  await host.leave();
  await until(() => g.state.closed);
  g.destroy();
});

console.log(`\n${passed} pruebas de protocolo online OK`);
process.exit(0);
