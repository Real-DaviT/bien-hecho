// Piezas de interfaz compartidas por los dos juegos.

import { esc, mascot } from './art.js';
import { playerColor } from './logtext.js';

export function topbarHtml({ title, sub, code }) {
  return `<div class="topbar">
    <button class="btn navy icon-btn" id="menu-btn" aria-label="Menú">☰</button>
    <div class="title">${title}<small>${sub || ''}</small></div>
    ${code ? `<span class="chipbox code" id="code-chip" title="Código de la sala">${esc(code)}</span>` : ''}
  </div>`;
}

// opts.blockable = ids de jugadores a los que se puede poner la X (Misión Secreta).
export function playersHtml(pub, meId, opts = {}) {
  const blockable = opts.blockable || [];
  return `<div class="players">${pub.players.map((p) => {
    const av = p.bot ? mascot({ mood: 'happy' }) : esc((p.name || '?').slice(0, 1).toUpperCase());
    const isBlocked = !!(pub.blocked && pub.blocked[p.id]);
    const can = blockable.includes(p.id);
    const cls = ['pchip', p.id === pub.turnPid ? 'turn' : '', p.id === meId ? 'me' : '', isBlocked ? 'blocked' : '', can ? 'can-block' : ''].join(' ');
    return `<div class="${cls}" data-pid="${esc(p.id)}" style="--av:${playerColor(pub.order, p.id)}" ${isBlocked ? 'title="Bloqueado: perderá su próximo turno"' : ''}>
      <span class="av">${av}</span>${esc(p.name)}<span class="n" title="Cartas en la mano">${pub.handCounts[p.id]}</span>${isBlocked ? '<span class="xmark" aria-label="Bloqueado">✖</span>' : ''}</div>`;
  }).join('')}</div>`;
}

// Botones del final de la partida según quién eres.
export function endActionsHtml(state) {
  if (state.kind === 'local') return '<button class="btn green" data-end="again">Jugar otra vez</button><button class="btn ghost" data-end="leave">Menú</button>';
  if (state.isHost) return '<button class="btn green" data-end="again">Nueva partida (volver a la sala)</button><button class="btn ghost" data-end="leave">Salir</button>';
  return '<p class="muted" style="width:100%;text-align:center;margin:0">Esperando al anfitrión…</p><button class="btn ghost" data-end="leave">Salir</button>';
}

export function nameOfFactory(pub) {
  const map = Object.fromEntries(pub.players.map((p) => [p.id, p.name]));
  return (pid) => map[pid] || '¿?';
}
