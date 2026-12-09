// Misión Secreta — lógica pura. Roles ocultos: ingenieros vs saboteadores.
//
// Reglas implementadas:
//  - Cada jugador recibe una identidad secreta y 3 cartas de icono.
//  - En su turno: PONER una carta boca abajo en una pieza del robot, o DESCARTAR una carta boca arriba.
//    Después roba hasta tener 3 (si queda mazo).
//  - La carta X NO se coloca en el robot: se usa como tercera acción, BLOQUEAR a otro jugador. Ese jugador
//    pierde su próximo turno y, al pasar, la X se descarta.
//  - Cuando una pieza llena todos sus huecos, las cartas se barajan y se revelan.
//    Si coinciden exactamente con lo que pide la pieza, queda construida (se mantiene en el tablero,
//    ya sin transparencia). Si no, las cartas se descartan y la pieza se vacía para intentarlo de nuevo.
//  - Ganan los ingenieros si se construyen las 4 piezas. Ganan los saboteadores si se agotan las cartas.

import { MS_DECK, MS_HAND, MS_MAX_PLAYERS, MS_MIN_PLAYERS, saboteursFor } from '../data/constants.js';
import { ICON_ORDER, robotFor } from '../data/robot.js';
import { randInt, shuffle } from './rng.js';

export function buildDeck() {
  const deck = [];
  for (const [icon, count] of Object.entries(MS_DECK)) {
    for (let i = 1; i <= count; i++) deck.push({ id: `${icon}-${i}`, icon });
  }
  return deck; // 44 cartas
}

function pushLog(state, entry) {
  state.seq += 1;
  state.log.push({ id: state.seq, ...entry });
  if (state.log.length > 50) state.log.shift();
}

export function createMS({ players, settings = {} }, rng) {
  const n = players.length;
  if (n < MS_MIN_PLAYERS || n > MS_MAX_PLAYERS) {
    throw new Error(`Misión Secreta es de ${MS_MIN_PLAYERS} a ${MS_MAX_PLAYERS} jugadores`);
  }
  const deck = shuffle(buildDeck(), rng);
  const s = saboteursFor(n);
  const roles = shuffle([...Array(n - s).fill('engineer'), ...Array(s).fill('saboteur')], rng);

  const identities = {};
  const hands = {};
  players.forEach((p, i) => {
    identities[p.id] = roles[i];
    hands[p.id] = [];
    for (let k = 0; k < MS_HAND; k++) hands[p.id].push(deck.pop());
  });

  const state = {
    game: 'ms',
    status: 'playing',
    settings: { saboteursKnow: settings.saboteursKnow !== false },
    players: players.map((p) => ({ id: p.id, name: p.name, bot: !!p.bot })),
    order: players.map((p) => p.id),
    turn: randInt(n, rng),
    identities,
    hands,
    deck,
    discard: [],
    parts: robotFor(n).map((p) => ({ ...p, cards: [], built: false, icons: null, fails: 0 })),
    blocks: {},
    endInfo: null,
    seq: 0,
    log: [],
  };
  pushLog(state, { kind: 'start' });
  return state;
}

const err = (error) => ({ ok: false, error });

function nextTurn(state) {
  const n = state.order.length;
  let idx = state.turn;
  for (let k = 0; k < n * 2; k++) {
    idx = (idx + 1) % n;
    const pid = state.order[idx];
    if (state.hands[pid].length === 0) continue;
    const block = state.blocks[pid];
    if (block) {
      // Jugador bloqueado: pierde el turno y la X se descarta.
      delete state.blocks[pid];
      state.discard.push(block.card);
      pushLog(state, { kind: 'skip', pid, by: block.by });
      continue;
    }
    state.turn = idx;
    return true;
  }
  return false;
}

function endGame(state, winner, reason) {
  state.status = winner; // 'engineers' | 'saboteurs'
  state.endInfo = { winner, reason };
  pushLog(state, { kind: 'end', winner, reason });
}

export function applyMS(state, pid, action, rng) {
  if (state.status !== 'playing') return err('La partida ya terminó');
  if (state.order[state.turn] !== pid) return err('No es tu turno');
  if (!action || !['place', 'discard', 'block'].includes(action.type)) return err('Acción desconocida');

  const hand = state.hands[pid];
  const ci = hand.findIndex((c) => c.id === action.cardId);
  if (ci < 0) return err('Esa carta no está en tu mano');
  const card = hand[ci];

  if (action.type === 'discard') {
    hand.splice(ci, 1);
    state.discard.push(card);
    pushLog(state, { kind: 'discard', pid, icon: card.icon });
  } else if (action.type === 'block') {
    if (card.icon !== 'x') return err('Solo la carta X sirve para bloquear');
    const target = action.target;
    if (!state.order.includes(target) || target === pid) return err('Elige a otro jugador');
    if (state.blocks[target]) return err('Ese jugador ya está bloqueado');
    if (state.hands[target].length === 0) return err('Ese jugador no tiene cartas');
    hand.splice(ci, 1);
    state.blocks[target] = { by: pid, card };
    pushLog(state, { kind: 'block', pid, target });
  } else {
    if (card.icon === 'x') return err('La X no se coloca en el robot: úsala para bloquear a un jugador');
    const part = state.parts.find((p) => p.key === action.part);
    if (!part) return err('Pieza no válida');
    if (part.built) return err('Esa pieza ya está construida');
    if (part.cards.length >= part.size) return err('Esa pieza ya está llena');
    hand.splice(ci, 1);
    part.cards.push({ card, by: pid });
    pushLog(state, { kind: 'place', pid, part: part.key, placed: part.cards.length, size: part.size });

    if (part.cards.length === part.size) resolvePart(state, part, rng);
  }

  // Robar
  if (state.deck.length > 0) {
    hand.push(state.deck.pop());
  }

  if (state.status === 'playing') {
    if (state.parts.every((p) => p.built)) {
      endGame(state, 'engineers', 'robot');
    } else if (!nextTurn(state)) {
      endGame(state, 'saboteurs', 'deck');
    }
  }
  return { ok: true };
}

function resolvePart(state, part, rng) {
  const icons = shuffle(part.cards.map((e) => e.card.icon), rng);
  const by = part.cards.map((e) => e.by);
  const counts = {};
  for (const i of icons) counts[i] = (counts[i] || 0) + 1;
  const ok = !counts.x && ICON_ORDER.every((i) => (counts[i] || 0) === part.need[i]);

  if (ok) {
    part.built = true;
    part.icons = icons;
    part.by = by;
    part.cards = [];
  } else {
    part.fails += 1;
    for (const e of part.cards) state.discard.push(e.card);
    part.cards = [];
  }
  pushLog(state, { kind: 'reveal', part: part.key, icons, ok, by, fails: part.fails });
}

export function publicMS(state) {
  const ended = state.status !== 'playing';
  return {
    game: 'ms',
    status: state.status,
    players: state.players,
    order: state.order,
    turnPid: state.status === 'playing' ? state.order[state.turn] : null,
    parts: state.parts.map((p) => ({
      key: p.key,
      name: p.name,
      need: p.need,
      size: p.size,
      placed: p.cards.length,
      by: p.built ? p.by : p.cards.map((e) => e.by),
      built: p.built,
      icons: p.built ? p.icons : null,
      fails: p.fails,
    })),
    deckCount: state.deck.length,
    discard: state.discard.map((c) => c.icon),
    blocked: Object.fromEntries(Object.entries(state.blocks).map(([p, b]) => [p, b.by])),
    handCounts: Object.fromEntries(state.order.map((id) => [id, state.hands[id].length])),
    endInfo: state.endInfo,
    final: ended ? { identities: state.identities } : null,
    seq: state.seq,
    log: state.log.slice(-12),
  };
}

export function privateMS(state, pid) {
  const identity = state.identities[pid];
  const out = { hand: state.hands[pid] ? state.hands[pid].slice() : [], identity };
  if (identity === 'saboteur' && state.settings.saboteursKnow) {
    out.mates = state.order.filter((id) => id !== pid && state.identities[id] === 'saboteur');
  }
  return out;
}
