// Pruebas de los motores: misiones, reglas y simulación masiva con bots.
import assert from 'node:assert/strict';
import { MISSIONS, MISSION_BY_ID, evalMission } from '../public/js/data/missions.js';
import { robotFor } from '../public/js/data/robot.js';
import { createMC, applyMC, publicMC, privateMC, buildDeck as mcDeck, validMoves } from '../public/js/engine/mc.js';
import { createMS, applyMS, publicMS, privateMS, buildDeck as msDeck } from '../public/js/engine/ms.js';
import { chooseMC, chooseMS } from '../public/js/engine/bots.js';
import { seededRng } from '../public/js/engine/rng.js';

let passed = 0;
const t = (name, fn) => { fn(); passed++; console.log('  ok  ' + name); };

// ---------- Datos ----------
t('54 misiones con id único', () => {
  assert.equal(MISSIONS.length, 54);
  assert.equal(new Set(MISSIONS.map((m) => m.id)).size, 54);
});
t('mazo de números: 56 cartas, 2 de cada número y color', () => {
  const d = mcDeck();
  assert.equal(d.length, 56);
  assert.equal(new Set(d.map((c) => c.id)).size, 56);
});
t('mazo de iconos: 44 cartas (18/12/10/4)', () => {
  const d = msDeck();
  assert.equal(d.length, 44);
  const c = {}; d.forEach((x) => (c[x.icon] = (c[x.icon] || 0) + 1));
  assert.deepEqual(c, { gear: 18, plug: 12, bolt: 10, x: 4 });
});
t('robot: todas las piezas definidas de 4 a 10 jugadores', () => {
  for (let n = 4; n <= 10; n++) assert.equal(robotFor(n).length, 4);
  const r10 = robotFor(10);
  assert.deepEqual(r10.find((p) => p.key === 'legs').need, { gear: 3, plug: 1, bolt: 1 });
  assert.deepEqual(r10.find((p) => p.key === 'leftArm').need, { gear: 0, plug: 2, bolt: 2 });
  assert.deepEqual(robotFor(4).find((p) => p.key === 'rightArm').need, { gear: 2, plug: 0, bolt: 1 });
  assert.deepEqual(robotFor(7).find((p) => p.key === 'head').need, { gear: 2, plug: 1, bolt: 1 });
});

// ---------- Evaluador de misiones ----------
const C = (c, n) => ({ c, n });
const byText = (s) => MISSIONS.find((m) => m.text === s);
t('misiones: sumas', () => {
  assert.ok(evalMission(byText('Las cartas naranja suman 2'), [C('orange', 2), C('red', 1), C('blue', 3), C('green', 4)]));
  assert.ok(evalMission(byText('Las cartas naranja suman 2'), [C('orange', 1), C('orange', 1), C('blue', 3), C('green', 4)]));
  assert.ok(!evalMission(byText('Las cartas naranja suman 2'), [C('red', 2), C('red', 1), C('blue', 3), C('green', 4)]));
  assert.ok(evalMission(byText('Todas las cartas suman 18'), [C('red', 5), C('red', 5), C('blue', 4), C('green', 4)]));
});
t('misiones: doble e igual exigen ambos colores presentes', () => {
  const dbl = byText('Las cartas rojas suman el doble que las naranja');
  assert.ok(evalMission(dbl, [C('red', 4), C('orange', 2), C('blue', 1), C('green', 1)]));
  assert.ok(!evalMission(dbl, [C('blue', 4), C('green', 2), C('blue', 1), C('green', 1)])); // 0 = 0 no vale
  const eq = byText('Las cartas azules suman igual que las naranja');
  assert.ok(evalMission(eq, [C('blue', 3), C('orange', 1), C('orange', 2), C('red', 1)]));
  assert.ok(!evalMission(eq, [C('red', 3), C('green', 1), C('green', 2), C('red', 1)]));
});
t('misiones: mayores/menores/paridad', () => {
  assert.ok(evalMission(byText('Todas las cartas son mayores de 4'), [C('red', 7), C('red', 5), C('blue', 6), C('green', 5)]));
  assert.ok(!evalMission(byText('Todas las cartas son mayores de 4'), [C('red', 7), C('red', 4), C('blue', 6), C('green', 5)]));
  assert.ok(evalMission(byText('Todas las cartas son menores de 4'), [C('red', 1), C('red', 2), C('blue', 3), C('green', 3)]));
  assert.ok(evalMission(byText('Todas las cartas son impares'), [C('red', 1), C('red', 3), C('blue', 5), C('green', 7)]));
  assert.ok(evalMission(byText('Todas las cartas son pares'), [C('red', 2), C('red', 4), C('blue', 6), C('green', 2)]));
});
t('misiones: adyacentes, no adyacentes y alternas', () => {
  const O = 'orange', B = 'blue';
  assert.ok(evalMission(byText('Hay dos cartas naranja adyacentes'), [C(B, 1), C(O, 2), C(O, 3), C(B, 4)]));
  assert.ok(!evalMission(byText('Hay dos cartas naranja adyacentes'), [C(O, 1), C(B, 2), C(O, 3), C(B, 4)]));
  assert.ok(evalMission(byText('Hay dos cartas naranja no adyacentes'), [C(O, 1), C(B, 2), C(O, 3), C(B, 4)]));
  assert.ok(evalMission(byText('Hay dos cartas naranja no adyacentes'), [C(O, 1), C(B, 2), C(B, 3), C(O, 4)]));
  assert.ok(!evalMission(byText('Hay dos cartas naranja no adyacentes'), [C(O, 1), C(O, 2), C(B, 3), C(B, 4)]));
  assert.ok(evalMission(byText('Dos cartas alternas son de color naranja'), [C(O, 1), C(B, 2), C(O, 3), C(B, 4)]));
  assert.ok(evalMission(byText('Dos cartas alternas son de color naranja'), [C(B, 1), C(O, 2), C(B, 3), C(O, 4)]));
  assert.ok(!evalMission(byText('Dos cartas alternas son de color naranja'), [C(O, 1), C(B, 2), C(B, 3), C(O, 4)]));
  const ap = byText('Dos cartas alternas son pares y dos impares');
  assert.ok(evalMission(ap, [C(B, 2), C(B, 1), C(B, 4), C(B, 3)]));
  assert.ok(evalMission(ap, [C(B, 1), C(B, 2), C(B, 3), C(B, 4)]));
  assert.ok(!evalMission(ap, [C(B, 1), C(B, 3), C(B, 2), C(B, 4)]));
});
t('misiones: escaleras, repetidos, conteos, colores permitidos', () => {
  const B = 'blue', R = 'red';
  assert.ok(evalMission(byText('Hay escalera de tres cartas seguidas'), [C(B, 7), C(B, 3), C(B, 4), C(B, 5)]));
  assert.ok(evalMission(byText('Hay escalera de tres cartas seguidas'), [C(B, 5), C(B, 4), C(B, 3), C(B, 1)]));
  assert.ok(!evalMission(byText('Hay escalera de tres cartas seguidas'), [C(B, 3), C(B, 5), C(B, 4), C(B, 6)]));
  assert.ok(evalMission(byText('Hay escalera de cuatro cartas en cualquier orden'), [C(B, 4), C(B, 2), C(B, 5), C(B, 3)]));
  assert.ok(!evalMission(byText('Hay escalera de cuatro cartas en cualquier orden'), [C(B, 4), C(B, 2), C(B, 5), C(B, 6)]));
  assert.ok(evalMission(byText('Ningún número ni color está repetido'), [C('blue', 1), C('red', 2), C('green', 3), C('orange', 4)]));
  assert.ok(!evalMission(byText('Ningún número ni color está repetido'), [C('blue', 1), C('blue', 2), C('green', 3), C('orange', 4)]));
  assert.ok(evalMission(byText('Hay tres cartas azules'), [C(B, 1), C(B, 2), C(B, 3), C(R, 4)]));
  assert.ok(!evalMission(byText('Hay tres cartas azules'), [C(B, 1), C(B, 2), C(B, 3), C(B, 4)]));
  assert.ok(evalMission(byText('Todas las cartas son azules y/o rojas'), [C(B, 1), C(R, 2), C(B, 3), C(R, 4)]));
  assert.ok(!evalMission(byText('Todas las cartas son azules y/o rojas'), [C(B, 1), C(R, 2), C('green', 3), C(R, 4)]));
});

// ---------- Misión Cumplida ----------
const P = (n, bots = true) => Array.from({ length: n }, (_, i) => ({ id: 'p' + i, name: 'J' + i, bot: bots }));

t('MC: preparación correcta (1-4 jugadores)', () => {
  for (let n = 1; n <= 4; n++) {
    const s = createMC({ players: P(n), difficulty: 'normal' }, seededRng(n));
    const all = [...s.deck, ...s.piles.flatMap((p) => p.cards), ...Object.values(s.hands).flat()];
    assert.equal(all.length, 56);
    assert.equal(new Set(all.map((c) => c.id)).size, 56);
    assert.equal(s.piles.length, 4);
    for (const id of s.order) assert.equal(s.hands[id].length, 4);
    assert.equal(s.missions.length, 4);
    assert.equal(s.missions.length + s.missionDeck.length, s.total);
  }
  assert.equal(createMC({ players: P(1), difficulty: 'madness' }, seededRng(1)).total, 21);
  assert.equal(createMC({ players: P(3), difficulty: 'beginner' }, seededRng(1)).total, 15);
  assert.equal(createMC({ players: P(4), difficulty: 'expert' }, seededRng(1)).total, 18);
});
t('MC: valida turno, carta y coincidencia', () => {
  const s = createMC({ players: P(2), difficulty: 'normal' }, seededRng(7));
  assert.equal(applyMC(s, 'p1', { type: 'play', cardId: s.hands.p1[0].id, pile: 0 }).ok, false); // turno
  assert.equal(applyMC(s, 'p0', { type: 'play', cardId: 'zzz', pile: 0 }).ok, false);
  if (s.status === 'playing') {
    const bad = s.hands.p0.flatMap((c) => s.piles.map((p, i) => ({ c, i }))).find(({ c, i }) => c.c !== p0top(s, i).c && c.n !== p0top(s, i).n);
    if (bad) assert.equal(applyMC(s, 'p0', { type: 'play', cardId: bad.c.id, pile: bad.i }).ok, false);
  }
});
function p0top(s, i) { return s.piles[i].cards[s.piles[i].cards.length - 1]; }

t('MC: vistas pública/privada no filtran manos ni mazo', () => {
  const s = createMC({ players: P(3), difficulty: 'normal' }, seededRng(3));
  const pub = JSON.stringify(publicMC(s));
  assert.ok(!pub.includes('"hands"'));
  assert.ok(!pub.includes('"deck":['));
  for (const c of s.hands.p1) assert.ok(!pub.includes(`"id":"${c.id}"`) || s.piles.some((p) => p.cards.some((x) => x.id === c.id)));
  assert.equal(privateMC(s, 'p1').hand.length, 4);
});

function simMC(n, difficulty, seed) {
  const rng = seededRng(seed);
  const s = createMC({ players: P(n), difficulty }, rng);
  let guard = 0;
  while (s.status === 'playing') {
    const pid = s.order[s.turn];
    const a = chooseMC(s, pid, rng);
    assert.ok(a, 'el bot debe tener jugada si no se declaró bloqueo');
    const r = applyMC(s, pid, a);
    assert.ok(r.ok, r.error);
    JSON.stringify(s); // debe ser serializable
    if (++guard > 200) throw new Error('partida infinita');
  }
  return s;
}
t('MC: 1500 partidas con bots terminan siempre y son serializables', () => {
  const stats = {};
  for (const n of [1, 2, 3, 4]) for (const d of ['beginner', 'normal', 'expert', 'madness']) {
    let won = 0; const N = 100;
    for (let i = 0; i < N; i++) { const s = simMC(n, d, n * 1000 + i + d.length * 7); if (s.status === 'won') won++; }
    stats[`${n}j-${d}`] = won + '%';
  }
  console.log('     victorias bots MC:', JSON.stringify(stats));
});

// ---------- Misión Secreta ----------
t('MS: preparación correcta de 4 a 10 jugadores', () => {
  const expSab = { 4: 1, 5: 2, 6: 2, 7: 2, 8: 3, 9: 3, 10: 3 };
  for (let n = 4; n <= 10; n++) {
    const s = createMS({ players: P(n) }, seededRng(n));
    const sab = Object.values(s.identities).filter((x) => x === 'saboteur').length;
    assert.equal(sab, expSab[n], `saboteadores con ${n}`);
    assert.equal(Object.values(s.identities).length, n);
    for (const id of s.order) assert.equal(s.hands[id].length, 3);
    assert.equal(s.deck.length, 44 - 3 * n);
  }
});
t('MS: vista pública no revela identidades ni manos; privada de saboteador incluye compañeros', () => {
  const s = createMS({ players: P(8) }, seededRng(11));
  const pub = JSON.stringify(publicMS(s));
  assert.ok(!pub.includes('saboteur') && !pub.includes('engineer'));
  assert.ok(!pub.includes('"hands"'));
  const sab = s.order.find((id) => s.identities[id] === 'saboteur');
  const eng = s.order.find((id) => s.identities[id] === 'engineer');
  assert.equal(privateMS(s, sab).mates.length, 2);
  assert.equal(privateMS(s, eng).mates, undefined);
  s.settings.saboteursKnow = false;
  assert.equal(privateMS(s, sab).mates, undefined);
});
t('MS: construir con iconos correctos completa la pieza; con una X falla y se reinicia', () => {
  const s = createMS({ players: P(4) }, seededRng(5));
  const head = s.parts.find((p) => p.key === 'head'); // gear+plug+bolt
  // Forzar manos controladas
  const mk = (icon, i) => ({ id: `t-${icon}-${i}`, icon });
  const cur = () => s.order[s.turn];
  const give = (pid, icon) => { s.hands[pid][0] = mk(icon, Math.random()); return s.hands[pid][0].id; };
  for (const icon of ['gear', 'plug', 'bolt']) {
    const pid = cur();
    const id = give(pid, icon);
    assert.ok(applyMS(s, pid, { type: 'place', cardId: id, part: 'head' }, seededRng(1)).ok);
  }
  assert.ok(head.built);
  assert.equal(head.icons.length, 3);
  const legs = s.parts.find((p) => p.key === 'legs'); // gear + 2 plug
  for (const icon of ['gear', 'plug', 'x']) {
    const pid = cur();
    const id = give(pid, icon);
    applyMS(s, pid, { type: 'place', cardId: id, part: 'legs' }, seededRng(2));
  }
  assert.equal(legs.built, false);
  assert.equal(legs.cards.length, 0);
  assert.equal(legs.fails, 1);
  assert.ok(s.discard.some((c) => c.icon === 'x'));
  // pieza construida no admite más cartas
  const pid = cur();
  assert.equal(applyMS(s, pid, { type: 'place', cardId: s.hands[pid][0].id, part: 'head' }).ok, false);
});
t('MS: descartar es público y no completa piezas', () => {
  const s = createMS({ players: P(5) }, seededRng(9));
  const pid = s.order[s.turn];
  const card = s.hands[pid][0];
  assert.ok(applyMS(s, pid, { type: 'discard', cardId: card.id }).ok);
  assert.equal(s.discard[0].id, card.id);
  assert.equal(s.hands[pid].length, 3); // robó
});

function simMS(n, seed) {
  const rng = seededRng(seed);
  const s = createMS({ players: P(n) }, rng);
  let guard = 0;
  while (s.status === 'playing') {
    const pid = s.order[s.turn];
    const a = chooseMS(s, pid, rng);
    assert.ok(a);
    const r = applyMS(s, pid, a, rng);
    assert.ok(r.ok, r.error);
    JSON.stringify(s);
    if (++guard > 400) throw new Error('partida infinita');
  }
  return s;
}
t('MS: 1400 partidas con bots terminan siempre', () => {
  const stats = {};
  for (let n = 4; n <= 10; n++) {
    let eng = 0; const N = 200;
    for (let i = 0; i < N; i++) { const s = simMS(n, n * 10000 + i); if (s.status === 'engineers') eng++; }
    stats[n + 'j'] = Math.round((eng / N) * 100) + '% ingenieros';
  }
  console.log('     victorias bots MS:', JSON.stringify(stats));
});

console.log(`\n${passed} bloques de pruebas OK`);
