// Rachas del modo solitario: una por dificultad, con mejor racha.
import assert from 'node:assert/strict';
const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };
const { getStreak, recordResult } = await import('../public/js/ui/streaks.js');

assert.deepEqual(getStreak('normal'), { cur: 0, best: 0 });
assert.equal(recordResult('normal', true).cur, 1);
assert.equal(recordResult('normal', true).cur, 2);
const r3 = recordResult('normal', true);
assert.ok(r3.record && r3.cur === 3 && r3.best === 3);
assert.deepEqual(getStreak('expert'), { cur: 0, best: 0 }, 'cada dificultad tiene su racha');
const loss = recordResult('normal', false);
assert.deepEqual({ cur: loss.cur, best: loss.best }, { cur: 0, best: 3 });
const w = recordResult('normal', true);
assert.ok(!w.record && w.cur === 1 && w.best === 3);
assert.equal(recordResult('inventada', true), null);
mem['bh-streaks'] = '{no es json';
assert.deepEqual(getStreak('normal'), { cur: 0, best: 0 }, 'datos corruptos no rompen nada');
console.log('  ok  rachas por dificultad (sumar, reiniciar, récord, datos corruptos)');
