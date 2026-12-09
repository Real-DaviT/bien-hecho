// Convierte las entradas del registro de partida en frases en español.

import { COLOR_ES, ICON_ES } from '../data/constants.js';
import { PART_NAMES } from '../data/robot.js';

export function describe(entry, nameOf) {
  const n = (pid) => nameOf(pid);
  switch (entry.kind) {
    case 'play':
      return { text: `${n(entry.pid)} jugó ${entry.card.n} ${COLOR_ES[entry.card.c]} en el montón ${entry.pile + 1}` };
    case 'mission':
      return { text: `¡Misión cumplida! (${entry.done})${entry.chain ? ' · entró ya cumplida' : ''}`, cls: 'good' };
    case 'block':
      return { text: `${n(entry.pid)} bloqueó a ${n(entry.target)} con una X`, cls: 'bad' };
    case 'skip':
      return { text: `${n(entry.pid)} pierde su turno (bloqueado por ${n(entry.by)})`, cls: 'bad' };
    case 'place':
      return { text: `${n(entry.pid)} puso una carta en ${PART_NAMES[entry.part]} (${entry.placed}/${entry.size})` };
    case 'discard':
      return { text: `${n(entry.pid)} descartó ${ICON_ES[entry.icon]}` };
    case 'reveal':
      return entry.ok
        ? { text: `¡${PART_NAMES[entry.part]} construida!`, cls: 'good' }
        : { text: `Falló ${PART_NAMES[entry.part]}: salió ${entry.icons.map((i) => ICON_ES[i]).join(', ')}`, cls: 'bad' };
    default:
      return null;
  }
}

export const PLAYER_COLORS = ['#12a5e3', '#f47a1f', '#e8283a', '#14a878', '#8b5cf6', '#ec4899', '#0ea5a5', '#7c5cff', '#64748b', '#a3a817'];

export function playerColor(order, pid) {
  const i = order.indexOf(pid);
  return PLAYER_COLORS[(i < 0 ? 0 : i) % PLAYER_COLORS.length];
}
