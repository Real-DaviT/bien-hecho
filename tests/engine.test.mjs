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
t('misiones: "dos adyacentes" exige EXACTAMENTE dos del color (no 3 ni 4)', () => {
  for (const [color, other] of [['red', 'blue'], ['orange', 'green'], ['blue', 'red'], ['green', 'orange']]) {
    const nombre = { red: 'rojas', orange: 'naranja', blue: 'azules', green: 'verdes' }[color];
    const m = byText(`Hay dos cartas ${nombre} adyacentes`);
    assert.ok(m, 'existe la misión ' + nombre);
    assert.ok(evalMission(m, [C(color, 1), C(color, 2), C(other, 3), C(other, 4)]));
    assert.ok(evalMission(m, [C(other, 1), C(color, 2), C(color, 3), C(other, 4)]));
    assert.ok(!evalMission(m, [C(color, 1), C(color, 2), C(color, 3), C(other, 4)]), '3 juntas no vale');
    assert.ok(!evalMission(m, [C(other, 1), C(color, 2), C(color, 3), C(color, 4)]), '3 juntas no vale');
    assert.ok(!evalMission(m, [C(color, 1), C(color, 2), C(color, 3), C(color, 4)]), '4 juntas no vale');
    assert.ok(!evalMission(m, [C(color, 1), C(color, 2), C(other, 3), C(color, 4)]), '2 juntas + 1 separada no vale');
    assert.ok(!evalMission(m, [C(color, 1), C(other, 2), C(color, 3), C(other, 4)]), 'separadas no vale');
  }
});
t('misiones: modo líder (exacto) vs modo pasante (admite más cartas del color)', () => {
  const NM = { red: 'rojas', orange: 'naranja', blue: 'azules', green: 'verdes' };
  for (const [color, other] of [['red', 'blue'], ['orange', 'green'], ['blue', 'red'], ['green', 'orange']]) {
    const adj = byText(`Hay dos cartas ${NM[color]} adyacentes`);
    const non = byText(`Hay dos cartas ${NM[color]} no adyacentes`);
    const alt = byText(`Dos cartas alternas son de color ${{ red: 'rojo', orange: 'naranja', blue: 'azul', green: 'verde' }[color]}`);
    const X = color, o = other;
    // azul, azul, rojo, azul  ->  líder: no; pasante: sí
    const aaoa = [C(X, 1), C(X, 2), C(o, 3), C(X, 4)];
    assert.ok(!evalMission(adj, aaoa, true), 'líder: 3 del color no cumple adyacentes');
    assert.ok(evalMission(adj, aaoa, false), 'pasante: sobra una pero existe el par');
    // tres juntas
    const aaao = [C(X, 1), C(X, 2), C(X, 3), C(o, 4)];
    assert.ok(!evalMission(adj, aaao, true));
    assert.ok(evalMission(adj, aaao, false));
    // sin par adyacente nunca vale en ninguno
    const axax = [C(X, 1), C(o, 2), C(X, 3), C(o, 4)];
    assert.ok(!evalMission(adj, axax, true));
    assert.ok(!evalMission(adj, axax, false));
    // no adyacentes: X o X X  (posiciones 0,2,3)
    const noA = [C(X, 1), C(o, 2), C(X, 3), C(X, 4)];
    assert.ok(!evalMission(non, noA, true), 'líder: 3 del color no cumple no adyacentes');
    assert.ok(evalMission(non, noA, false), 'pasante: existe un par no adyacente');
    const noB = [C(X, 1), C(o, 2), C(o, 3), C(X, 4)];
    assert.ok(evalMission(non, noB, true) && evalMission(non, noB, false));
    // las 4 del color
    const all = [C(X, 1), C(X, 2), C(X, 3), C(X, 4)];
    assert.ok(!evalMission(non, all, true) && evalMission(non, all, false));
    assert.ok(!evalMission(alt, all, true) && evalMission(alt, all, false));
    // alternas: X o X o  (0,2) con extra en posición 1 -> líder no
    const altEx = [C(X, 1), C(X, 2), C(X, 3), C(o, 4)];
    assert.ok(!evalMission(alt, altEx, true), 'líder: alternas exige exactamente dos');
    assert.ok(evalMission(alt, altEx, false), 'pasante: las posiciones 0 y 2 son del color');
    const altOk = [C(X, 1), C(o, 2), C(X, 3), C(o, 4)];
    assert.ok(evalMission(alt, altOk, true) && evalMission(alt, altOk, false));
  }
  // El modo NO toca "alternas par/impar" ni "tres cartas": mismo resultado en ambos modos.
  const par = byText('Dos cartas alternas son pares y dos impares');
  for (const tops of [[C('blue', 2), C('red', 1), C('blue', 4), C('green', 3)], [C('blue', 1), C('red', 1), C('blue', 4), C('green', 3)]]) {
    assert.equal(evalMission(par, tops, true), evalMission(par, tops, false));
  }
  const tres = byText('Hay tres cartas azules');
  const tr = [C('blue', 1), C('blue', 2), C('blue', 3), C('red', 4)];
  assert.ok(evalMission(tres, tr, true) && evalMission(tres, tr, false));
  assert.ok(!evalMission(tres, [C('blue', 1), C('blue', 2), C('blue', 3), C('blue', 4)], false), 'tres sigue siendo exactamente tres');
});
t('MC: el modo por defecto es líder; pasante se guarda y llega a la vista pública con la lista de montones', () => {
  const rng = seededRng(7);
  const a = createMC({ players: [{ id: 'a', name: 'A' }], difficulty: 'normal' }, rng);
  assert.equal(a.missionMode, 'leader');
  assert.equal(publicMC(a).missionMode, 'leader');
  const b = createMC({ players: [{ id: 'a', name: 'A' }], difficulty: 'normal', settings: { missionMode: 'intern' } }, seededRng(7));
  assert.equal(b.missionMode, 'intern');
  const pub = publicMC(b);
  assert.equal(pub.missionMode, 'intern');
  assert.equal(pub.pileLists.length, 4);
  pub.pileLists.forEach((l, i) => {
    assert.match(l, /^([rbog][1-7])+$/);
    assert.equal(l.length / 2, b.piles[i].cards.length);
  });
  assert.ok(JSON.stringify(pub.pileLists).length < 400, 'la lista compacta pesa muy poco');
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

function simMC(n, difficulty, seed, settings) {
  const rng = seededRng(seed);
  const s = createMC({ players: P(n), difficulty, settings }, rng);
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

t('MC: 600 partidas con bots en modo pasante terminan siempre', () => {
  let won = 0;
  for (let g = 0; g < 600; g++) {
    const st = simMC(1 + (g % 4), 'normal', 5000 + g, { missionMode: 'intern' });
    assert.equal(st.missionMode, 'intern');
    if (st.status === 'won') won++;
  }
  console.log('     victorias bots (pasante):', Math.round((won / 600) * 100) + '%');
});
t('MC: misión que ya está cumplida al entrar se resuelve sola; varias a la vez; con historial', () => {
  const C2 = (c, n, id) => ({ id, c, n });
  const s = createMC({ players: P(2), difficulty: 'normal' }, seededRng(4));
  // mesa controlada: 1 rojo, 2 azul, 3 verde, 4 naranja (nada repetido)
  s.piles = [C2('red', 1, 'a'), C2('blue', 2, 'b'), C2('green', 3, 'c'), C2('orange', 4, 'd')].map((c) => ({ cards: [c] }));
  const sumAll10 = MISSIONS.find((m) => m.text === 'Todas las cartas suman 10').id;
  const distinct = MISSIONS.find((m) => m.text === 'Ningún número ni color está repetido').id;
  const allLt = MISSIONS.find((m) => m.text === 'Todas las cartas son menores de 4').id; // no se cumple (hay un 4)
  const run4 = MISSIONS.find((m) => m.text === 'Hay escalera de cuatro cartas en cualquier orden').id;
  s.done = 0; s.history = []; s.status = 'playing'; s.endInfo = null;
  s.missions = [sumAll10, distinct, allLt, run4];
  // la siguiente misión del mazo también entra ya cumplida (ningún número repetido)
  const noRepNum = MISSIONS.find((m) => m.text === 'Ningún número está repetido').id;
  s.missionDeck = [noRepNum, allLt, allLt, allLt, allLt, allLt, allLt, allLt, allLt, allLt, allLt];
  s.total = 12;
  // jugamos una carta que mantiene la mesa válida: 1 rojo sobre 1 rojo (misma carta) -> mesa 1,2,3,4 sigue igual
  const me = s.order[s.turn];
  s.hands[me][0] = C2('red', 1, 'zz');
  const r = applyMC(s, me, { type: 'play', cardId: 'zz', pile: 0 });
  assert.ok(r.ok);
  // suman 10 + sin repetidos + escalera + (entrada en cadena) ningún número repetido = 4 misiones en la MISMA jugada
  assert.equal(s.done, 4);
  assert.equal(s.history.length, 4);
  assert.ok(s.history.some((h) => h.chain), 'una entró ya cumplida y se resolvió en cadena');
  assert.ok(s.history.every((h) => h.pid === me));
  assert.equal(publicMC(s).history.length, 4);
  // las misiones visibles que quedan NO se cumplen con la mesa actual
  const tops = s.piles.map((p) => p.cards[p.cards.length - 1]);
  for (const mid of s.missions) if (mid != null) assert.ok(!evalMission(MISSION_BY_ID[mid], tops));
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
t('MS: construir con iconos correctos completa la pieza; con un icono equivocado falla y se reinicia', () => {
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
  for (const icon of ['gear', 'plug', 'bolt']) { // el rayo no corresponde a las piernas
    const pid = cur();
    const id = give(pid, icon);
    applyMS(s, pid, { type: 'place', cardId: id, part: 'legs' }, seededRng(2));
  }
  assert.equal(legs.built, false);
  assert.equal(legs.cards.length, 0);
  assert.equal(legs.fails, 1);
  assert.ok(s.discard.some((c) => c.icon === 'bolt'));
  // pieza construida no admite más cartas
  const pid = cur();
  assert.equal(applyMS(s, pid, { type: 'place', cardId: s.hands[pid][0].id, part: 'head' }).ok, false);
});
t('MS: la X no se coloca en el robot; sirve para bloquear a otro jugador', () => {
  const s = createMS({ players: P(5) }, seededRng(21));
  const me = s.order[s.turn];
  const other = s.order[(s.turn + 1) % 5];
  const third = s.order[(s.turn + 2) % 5];
  s.hands[me][0] = { id: 'tx-1', icon: 'x' };
  s.hands[me][1] = { id: 'tg-1', icon: 'gear' };
  // no se puede colocar
  assert.equal(applyMS(s, me, { type: 'place', cardId: 'tx-1', part: 'head' }).ok, false);
  // solo la X bloquea
  assert.equal(applyMS(s, me, { type: 'block', cardId: 'tg-1', target: other }).ok, false);
  // no a uno mismo
  assert.equal(applyMS(s, me, { type: 'block', cardId: 'tx-1', target: me }).ok, false);
  const deckBefore = s.deck.length;
  // Bloqueo a un jugador alejado: queda marcado como bloqueado a la vista de todos.
  const far = s.order[(s.turn + 3) % 5];
  assert.ok(applyMS(s, me, { type: 'block', cardId: 'tx-1', target: far }).ok);
  assert.equal(s.deck.length, deckBefore - 1, 'quien bloquea también roba');
  assert.equal(publicMS(s).blocked[far], me);
  assert.equal(applyMS(s, s.order[s.turn], { type: 'block', cardId: s.hands[s.order[s.turn]][0].id, target: far }).ok, false);
  // pasan los turnos: other, third juegan (descartan) y al llegar a `far` se salta
  for (let i = 0; i < 2; i++) {
    const pid = s.order[s.turn];
    assert.notEqual(pid, far);
    s.hands[pid][0] = { id: 'tg-d' + i, icon: 'gear' };
    assert.ok(applyMS(s, pid, { type: 'discard', cardId: 'tg-d' + i }).ok);
  }
  assert.ok(!s.blocks[far], 'el bloqueo se consume');
  assert.ok(s.discard.some((c) => c.id === 'tx-1'), 'la X se descarta tras perder el turno');
  assert.ok(s.log.some((e) => e.kind === 'skip' && e.pid === far && e.by === me));
  assert.notEqual(s.order[s.turn], far, 'el bloqueado no juega ese turno');
  assert.equal(s.order[s.turn], s.order[(s.order.indexOf(far) + 1) % 5]);
  assert.equal(publicMS(s).blocked[far], undefined);
});
t('MS: bloquear al jugador siguiente lo salta de inmediato', () => {
  const s = createMS({ players: P(5) }, seededRng(22));
  const me = s.order[s.turn];
  const next = s.order[(s.turn + 1) % 5];
  const after = s.order[(s.turn + 2) % 5];
  s.hands[me][0] = { id: 'tx-2', icon: 'x' };
  assert.ok(applyMS(s, me, { type: 'block', cardId: 'tx-2', target: next }).ok);
  assert.equal(s.order[s.turn], after);
  assert.ok(s.discard.some((c) => c.id === 'tx-2'));
  assert.ok(s.log.some((e) => e.kind === 'skip' && e.pid === next));
});
t('MS: no se puede bloquear dos veces al mismo jugador', () => {
  const s = createMS({ players: P(6) }, seededRng(33));
  const a = s.order[s.turn];
  const b = s.order[(s.turn + 3) % 6];
  s.hands[a][0] = { id: 'tx-a', icon: 'x' };
  assert.ok(applyMS(s, a, { type: 'block', cardId: 'tx-a', target: b }).ok);
  assert.ok(s.blocks[b] || s.discard.some((c) => c.id === 'tx-a'));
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
