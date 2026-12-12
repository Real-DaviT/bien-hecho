// Misión Cumplida — lógica pura (sin DOM, sin red). El estado es JSON puro.
// Nota: Firestore no admite arrays dentro de arrays, por eso los montones son objetos {cards:[]}.

import { COLORS, MC_HAND, MC_PILES, MC_TARGETS } from '../data/constants.js';
import { MISSIONS, MISSION_BY_ID, evalMission } from '../data/missions.js';
import { shuffle } from './rng.js';

export function buildDeck() {
  const deck = [];
  for (const c of COLORS) {
    for (let n = 1; n <= 7; n++) {
      for (const copy of ['a', 'b']) deck.push({ id: `${c[0].toUpperCase()}${n}${copy}`, c, n });
    }
  }
  return deck; // 56 cartas
}

export function missionTarget(nPlayers, difficulty) {
  const row = MC_TARGETS[nPlayers];
  if (!row || !row[difficulty]) throw new Error('Jugadores o dificultad no válidos');
  return row[difficulty];
}

export const topOf = (pile) => pile.cards[pile.cards.length - 1];
export const matches = (card, top) => card.c === top.c || card.n === top.n;

export function validMoves(state, pid) {
  const hand = state.hands[pid] || [];
  const moves = [];
  for (const card of hand) {
    state.piles.forEach((p, i) => {
      if (matches(card, topOf(p))) moves.push({ cardId: card.id, pile: i });
    });
  }
  return moves;
}

function pushLog(state, entry) {
  state.seq += 1;
  state.log.push({ id: state.seq, ...entry });
  if (state.log.length > 50) state.log.shift();
}

export function createMC({ players, difficulty = 'normal', missionMode, settings }, rng) {
  const mode = (missionMode || (settings && settings.missionMode)) === 'intern' ? 'intern' : 'leader';
  const n = players.length;
  if (n < 1 || n > 4) throw new Error('Misión Cumplida es de 1 a 4 jugadores');
  const total = missionTarget(n, difficulty);
  let deck = shuffle(buildDeck(), rng);

  const piles = [];
  for (let i = 0; i < MC_PILES; i++) piles.push({ cards: [deck.pop()] });

  const hands = {};
  for (const p of players) {
    hands[p.id] = [];
    for (let i = 0; i < MC_HAND; i++) hands[p.id].push(deck.pop());
  }

  const ids = shuffle(MISSIONS.map((m) => m.id), rng).slice(0, total);
  const state = {
    game: 'mc',
    status: 'playing',
    difficulty,
    missionMode: mode,
    players: players.map((p) => ({ id: p.id, name: p.name, bot: !!p.bot })),
    order: players.map((p) => p.id),
    turn: 0,
    deck,
    piles,
    hands,
    missions: ids.slice(0, 4),
    missionDeck: ids.slice(4),
    done: 0,
    total,
    history: [],
    endInfo: null,
    seq: 0,
    log: [],
  };
  pushLog(state, { kind: 'start' });
  resolveMissions(state, null); // misiones que ya nacen cumplidas con los 4 montones iniciales
  checkStuck(state);
  return state;
}

function checkStuck(state) {
  if (state.status !== 'playing') return;
  const pid = state.order[state.turn];
  if (validMoves(state, pid).length === 0) {
    state.status = 'lost';
    state.endInfo = { result: 'lost', reason: 'stuck', pid };
    pushLog(state, { kind: 'end', result: 'lost', reason: 'stuck', pid });
  }
}

// Completa TODAS las misiones visibles que ya se cumplen con la mesa actual.
// Al reponer una misión nueva, se vuelve a comprobar (puede entrar ya cumplida) hasta que no quede ninguna.
function resolveMissions(state, pid) {
  let guard = 0;
  while (guard++ < 100) {
    const tops = state.piles.map(topOf);
    const slots = [];
    state.missions.forEach((mid, slot) => {
      if (mid != null && evalMission(MISSION_BY_ID[mid], tops, state.missionMode !== 'intern')) slots.push(slot);
    });
    if (!slots.length) break;
    const chain = guard > 1;
    for (const slot of slots) {
      const mid = state.missions[slot];
      state.done += 1;
      state.history.push({ mission: mid, pid, n: state.done, chain });
      state.missions[slot] = state.missionDeck.length ? state.missionDeck.shift() : null;
      pushLog(state, { kind: 'mission', pid, slot, mission: mid, done: state.done, next: state.missions[slot], chain });
    }
  }
}

const COLOR_KEY = { red: 'r', blue: 'b', orange: 'o', green: 'g' };

const err = (error) => ({ ok: false, error });

export function applyMC(state, pid, action) {
  if (state.status !== 'playing') return err('La partida ya terminó');
  if (state.order[state.turn] !== pid) return err('No es tu turno');
  if (!action || action.type !== 'play') return err('Acción desconocida');

  const hand = state.hands[pid];
  const ci = hand.findIndex((c) => c.id === action.cardId);
  if (ci < 0) return err('Esa carta no está en tu mano');
  const pile = state.piles[action.pile];
  if (!pile) return err('Montón no válido');
  const card = hand[ci];
  if (!matches(card, topOf(pile))) return err('La carta debe coincidir en color o en número');

  hand.splice(ci, 1);
  pile.cards.push(card);
  pushLog(state, { kind: 'play', pid, card, pile: action.pile });

  // Todas las misiones que se cumplan (varias a la vez, y las que entren ya cumplidas).
  resolveMissions(state, pid);

  if (state.done >= state.total) {
    state.status = 'won';
    state.endInfo = { result: 'won' };
    pushLog(state, { kind: 'end', result: 'won' });
    return { ok: true };
  }

  // Robar hasta volver a tener 4. Si no hay mazo, se pierde.
  if (state.deck.length === 0) {
    state.status = 'lost';
    state.endInfo = { result: 'lost', reason: 'deck' };
    pushLog(state, { kind: 'end', result: 'lost', reason: 'deck' });
    return { ok: true };
  }
  hand.push(state.deck.pop());
  pushLog(state, { kind: 'draw', pid });

  state.turn = (state.turn + 1) % state.order.length;
  checkStuck(state);
  return { ok: true };
}

// Lo que ve todo el mundo.
export function publicMC(state) {
  return {
    game: 'mc',
    status: state.status,
    difficulty: state.difficulty,
    missionMode: state.missionMode || 'leader',
    players: state.players,
    order: state.order,
    turnPid: state.status === 'playing' ? state.order[state.turn] : null,
    piles: state.piles.map((p) => ({ count: p.cards.length, cards: p.cards.slice(-3) })),
    // Contenido completo de cada montón (información abierta), en texto compacto: base → tope, 2 letras por carta (color+número).
    pileLists: state.piles.map((p) => p.cards.map((c) => COLOR_KEY[c.c] + c.n).join('')),
    missions: state.missions,
    history: state.history,
    done: state.done,
    total: state.total,
    missionsLeft: state.missionDeck.length,
    deckCount: state.deck.length,
    handCounts: Object.fromEntries(state.order.map((id) => [id, state.hands[id].length])),
    endInfo: state.endInfo,
    seq: state.seq,
    log: state.log.slice(-12),
  };
}

// Lo que ve cada jugador de sí mismo.
export function privateMC(state, pid) {
  return { hand: state.hands[pid] ? state.hands[pid].slice() : [] };
}
