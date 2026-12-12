// Visor de cartas de Misión Cumplida: contenido de cada montón y cartas que aún no se ven.
// Se calcula en el navegador a partir de pub.pileLists; solo se dibuja cuando el panel está abierto.

import { COLORS } from '../data/constants.js';
import { numberCard } from './art.js';

const KEY2COLOR = { r: 'red', b: 'blue', o: 'orange', g: 'green' };

export function parsePile(str = '') {
  const out = [];
  for (let i = 0; i + 1 < str.length; i += 2) out.push({ c: KEY2COLOR[str[i]], n: +str[i + 1] });
  return out;
}

function pilesTab(pub) {
  const lists = pub.pileLists || pub.piles.map((p) => p.cards.map((c) => ({ c: c.c, n: c.n })));
  return `<div class="pv-piles">${lists.map((l, i) => {
    const cards = typeof l === 'string' ? parsePile(l) : l;
    const top = cards.length - 1;
    return `<section class="pv-pile">
      <h4>Montón ${i + 1} <small>${cards.length} carta${cards.length === 1 ? '' : 's'}</small></h4>
      <div class="pv-row">${cards.map((c, k) => `<span class="pv-card ${k === top ? 'top' : ''}">${numberCard({ id: `pv${i}-${k}`, c: c.c, n: c.n })}</span>`).join('')}</div>
    </section>`;
  }).join('')}</div>`;
}

function leftTab(pub, hand) {
  const lists = pub.pileLists || pub.piles.map((p) => p.cards);
  const inPile = {};
  const inHand = {};
  for (const l of lists) for (const c of (typeof l === 'string' ? parsePile(l) : l)) inPile[c.c + c.n] = (inPile[c.c + c.n] || 0) + 1;
  for (const c of hand || []) inHand[c.c + c.n] = (inHand[c.c + c.n] || 0) + 1;
  let unseen = 0;
  const rows = COLORS.map((col) => {
    const cells = [1, 2, 3, 4, 5, 6, 7].map((n) => {
      const k = col + n;
      let p = inPile[k] || 0;
      let h = inHand[k] || 0;
      const dots = [0, 1].map(() => {
        if (p > 0) { p--; return '<i class="pv-dot used"></i>'; }
        if (h > 0) { h--; return '<i class="pv-dot mine"></i>'; }
        unseen++;
        return '<i class="pv-dot left"></i>';
      }).join('');
      return `<div class="pv-cell c-${col}"><b>${n}</b><span>${dots}</span></div>`;
    }).join('');
    return `<div class="pv-line">${cells}</div>`;
  }).join('');
  return `<p class="muted tiny" style="margin:0 0 8px">Cada carta existe 2 veces. <i class="pv-dot used"></i> en la mesa · <i class="pv-dot mine"></i> en tu mano · <i class="pv-dot left"></i> aún no se ve (mazo o manos de otros).</p>
    <div class="pv-grid">${rows}</div>
    <p class="pv-total">Sin ver: <b>${unseen}</b> de 56</p>`;
}

export function cardsViewHtml(pub, hand, tab) {
  return `<div class="pv-tabs"><button data-tab="piles" class="${tab === 'piles' ? 'on' : ''}">Montones</button><button data-tab="left" class="${tab === 'left' ? 'on' : ''}">Quedan</button></div>
    <div class="pv-body">${tab === 'piles' ? pilesTab(pub) : leftTab(pub, hand)}</div>`;
}
