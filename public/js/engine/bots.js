// Bots opcionales. Juegan "honestos": solo usan su propia mano y lo que es público en la mesa.
// Devuelven una acción lista para enviar al motor, o null si no pueden jugar.

import { MISSION_BY_ID, evalMission } from '../data/missions.js';
import { ICON_ORDER } from '../data/robot.js';
import { topOf, validMoves } from './mc.js';
import { defaultRng } from './rng.js';

// ---------- Misión Cumplida ----------
export function chooseMC(state, pid, rng = defaultRng) {
  const moves = validMoves(state, pid);
  if (!moves.length) return null;
  const hand = state.hands[pid];
  let best = null;
  const strict = state.missionMode !== 'intern';
  let bestScore = -Infinity;
  for (const mv of moves) {
    const card = hand.find((c) => c.id === mv.cardId);
    const tops = state.piles.map((p, i) => (i === mv.pile ? card : topOf(p)));
    let completed = 0;
    for (const mid of state.missions) {
      if (mid != null && evalMission(MISSION_BY_ID[mid], tops, strict)) completed++;
    }
    // Más variedad en la mesa = más jugadas posibles para el siguiente.
    const variety = new Set(tops.map((t) => t.c)).size + new Set(tops.map((t) => t.n)).size;
    // Mirada adelante: ¿con el resto de MI mano podría cerrar una misión en una jugada?
    let setups = 0;
    if (!completed) {
      for (const other of hand) {
        if (other.id === card.id) continue;
        for (let i = 0; i < tops.length; i++) {
          if (other.c !== tops[i].c && other.n !== tops[i].n) continue;
          const next = tops.map((t, j) => (j === i ? other : t));
          if (state.missions.some((mid) => mid != null && evalMission(MISSION_BY_ID[mid], next, strict))) setups++;
        }
      }
    }
    const score = completed * 100 + Math.min(setups, 3) * 12 + variety + rng() * 1.5;
    if (score > bestScore) {
      bestScore = score;
      best = { type: 'play', cardId: mv.cardId, pile: mv.pile };
    }
  }
  return best;
}

// ---------- Misión Secreta ----------
function counts(icons) {
  const c = { gear: 0, plug: 0, bolt: 0, x: 0 };
  for (const i of icons) c[i] += 1;
  return c;
}

function partInfo(part, botId, omniscient) {
  const known = counts(part.cards.filter((e) => omniscient || e.by === botId).map((e) => e.card.icon));
  const remain = {};
  let doomed = known.x > 0;
  for (const i of ICON_ORDER) {
    remain[i] = Math.max(0, part.need[i] - known[i]);
    if (known[i] > part.need[i]) doomed = true;
  }
  return { remain, doomed, free: part.size - part.cards.length };
}

export function chooseMS(state, pid, rng = defaultRng) {
  const hand = state.hands[pid];
  if (!hand.length) return null;
  const role = state.identities[pid];
  const open = state.parts.filter((p) => !p.built && p.cards.length < p.size);
  if (!open.length) return { type: 'discard', cardId: hand[0].id };

  const place = (card, part) => ({ type: 'place', cardId: card.id, part: part.key });
  const discard = (card) => ({ type: 'discard', cardId: card.id });

  // Carta X: a veces bloquea a alguien sospechoso; si no, se descarta.
  const xCard = hand.find((c) => c.icon === 'x');
  if (xCard) {
    const targets = state.order.filter((id) => id !== pid && !state.blocks[id] && state.hands[id].length > 0
      && !(role === 'saboteur' && state.identities[id] === 'saboteur'));
    const lastFail = state.log.slice().reverse().find((e) => e.kind === 'reveal' && !e.ok);
    const suspects = lastFail ? lastFail.by.filter((id) => targets.includes(id)) : [];
    const chance = role === 'saboteur' ? 0.35 : suspects.length ? 0.55 : 0.2;
    if (targets.length && rng() < chance) {
      const pool = role === 'engineer' && suspects.length ? suspects : targets;
      return { type: 'block', cardId: xCard.id, target: pool[Math.floor(rng() * pool.length)] };
    }
  }

  // Saboteur: a veces rompe una pieza (de preferencia cuando está a punto de revelarse).
  if (role === 'saboteur') {
    const almost = open.some((p) => p.size - p.cards.length === 1);
    if (rng() < 0.45 + (almost ? 0.3 : 0)) {
      const target =
        open.find((p) => p.size - p.cards.length === 1 && rng() < 0.8) || open[Math.floor(rng() * open.length)];
      const info = partInfo(target, pid, true);
      const bad = hand.find((c) => c.icon !== 'x' && info.remain[c.icon] === 0);
      if (bad) return place(bad, target);
    }
  }

  const omni = rng() < 0.6; // "escuchó" lo que dijeron los demás sobre la mesa
  const infos = new Map(open.map((p) => [p, partInfo(p, pid, omni)]));

  // 1) Poner un icono que la pieza todavía necesita.
  let best = null;
  let bestScore = -1;
  for (const part of open) {
    const info = infos.get(part);
    if (info.doomed) continue;
    for (const card of hand) {
      if (card.icon === 'x' || info.remain[card.icon] <= 0) continue;
      const score = 10 + (part.cards.length / part.size) * 5 + rng();
      if (score > bestScore) {
        bestScore = score;
        best = place(card, part);
      }
    }
  }
  if (best) return best;

  const globalRemain = {};
  for (const i of ICON_ORDER) {
    globalRemain[i] = open.reduce((s, p) => s + (infos.get(p).doomed ? 0 : infos.get(p).remain[i]), 0);
  }
  const junk = hand.filter((c) => c.icon === 'x' || globalRemain[c.icon] <= 0);

  // 2) Si una pieza ya está echada a perder, rellenarla con basura para que se reinicie.
  const doomedPart = open.find((p) => infos.get(p).doomed);
  const placeJunk = junk.filter((c) => c.icon !== 'x');
  if (doomedPart && placeJunk.length) return place(placeJunk[0], doomedPart);

  // 3) Descartar: primero X o sobrantes, si no lo menos necesario.
  if (junk.length) return discard(junk[0]);
  const sorted = hand.slice().sort((a, b) => globalRemain[a.icon] - globalRemain[b.icon]);
  return discard(sorted[0]);
}

export function chooseAction(state, pid, rng = defaultRng) {
  return state.game === 'mc' ? chooseMC(state, pid, rng) : chooseMS(state, pid, rng);
}
