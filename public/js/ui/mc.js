// Vista de Misión Cumplida: misiones, 4 montones, tu mano. Toca o arrastra para jugar.

import { DIFFICULTIES } from '../data/constants.js';
import { MISSION_BY_ID } from '../data/missions.js';
import { esc, highlight, mascot, missionBack, missionCard, numberCard } from './art.js';
import { endActionsHtml, nameOfFactory, playersHtml, topbarHtml } from './common.js';
import { confetti, flyFrom, ghostOut, haptic, overlay, toast } from './fx.js';
import { sfx } from './sfx.js';
import { recordResult, streakHtml } from './streaks.js';
import { cardsViewHtml } from './pileview.js';

const topOf = (p) => p.cards[p.cards.length - 1];
const fits = (card, pile) => card.c === topOf(pile).c || card.n === topOf(pile).n;

export class MCView {
  constructor(root, session, ctx) {
    this.root = root;
    this.session = session;
    this.ctx = ctx;
    this.pings = {};
    this.reset();
  }

  reset() {
    this.sel = null;
    this.busy = false;
    this.lastLogId = -1;
    this.prevHand = null;
    this.flyRect = null;
    this.wasMyTurn = false;
    this.ended = false;
    this.dragging = false;
    if (this.endOverlay) this.endOverlay.close();
    this.endOverlay = null;
    this.closeHistory();
  }

  // ---- historial de misiones cumplidas (se mantiene al día mientras está abierto)
  historyHtml(pub) {
    const nameOf = nameOfFactory(pub);
    const hist = (pub.history || []).slice().reverse();
    if (!hist.length) return '<p class="muted" style="text-align:center">Todavía no han cumplido ninguna misión.</p>';
    return `<ol class="hist-list">${hist.map((h) => {
      const m = MISSION_BY_ID[h.mission];
      const who = h.pid ? esc(nameOf(h.pid)) : 'Mesa inicial';
      return `<li><span class="hn">${h.n}</span><span class="ht">${m ? highlight(m.text) : '—'}</span><span class="hw">${who}${h.chain ? ' · entró ya cumplida' : ''}</span></li>`;
    }).join('')}</ol>`;
  }

  openHistory() {
    this.closeHistory();
    const pub = this.state && this.state.pub;
    if (!pub) return;
    this.histOverlay = overlay(`<div class="modal hist-modal">
        <h2>Misiones cumplidas <small id="hist-count">${pub.done}/${pub.total}</small></h2>
        <div class="hist-body">${this.historyHtml(pub)}</div>
        <div class="actions"><button class="btn navy" id="hist-close">Cerrar</button></div>
      </div>`, { closeOnClick: true });
    this.histOverlay.el.querySelector('#hist-close').onclick = () => this.closeHistory();
  }

  openCards() {
    this.closeCards();
    if (!this.state || !this.state.pub) return;
    const self = this;
    this.cardsTab = this.cardsTab || 'piles';
    const o = overlay(`<div class="modal hist-modal pv-modal">
        <h2>Cartas de la mesa</h2>
        <div class="pv-host"></div>
        <div class="actions"><button class="btn navy" id="pv-close">Cerrar</button></div>
      </div>`, { closeOnClick: true });
    o.render = () => {
      const st = self.state;
      if (!st || !st.pub || !st.priv) return;
      const host = o.el.querySelector('.pv-host');
      host.innerHTML = cardsViewHtml(st.pub, st.priv.hand, self.cardsTab);
      host.querySelectorAll('[data-tab]').forEach((b) => (b.onclick = () => { self.cardsTab = b.dataset.tab; sfx.play('tap'); o.render(); }));
    };
    o.el.querySelector('#pv-close').onclick = () => this.closeCards();
    o.render();
    this.cardsOverlay = o;
  }

  closeCards() {
    if (this.cardsOverlay) this.cardsOverlay.close();
    this.cardsOverlay = null;
  }

  closeHistory() {
    if (this.histOverlay) this.histOverlay.close();
    this.histOverlay = null;
  }

  refresh() {
    if (this.state) this.update(this.state);
  }

  showPing(msg) {
    const i = Number(msg.target);
    if (Number.isNaN(i)) return;
    this.pings[i] = { until: Date.now() + 7000, who: msg.name };
    this.refresh();
    setTimeout(() => this.refresh(), 7100);
  }

  update(state) {
    const { pub, priv } = state;
    this.state = state;
    if (!pub || !priv) {
      this.root.innerHTML = '<div class="screen"><div class="hero">' + mascot({ mood: 'meh' }) + '<p class="tagline">Preparando la mesa…</p></div></div>';
      return;
    }
    if (this.dragging) return; // no reconstruir mientras se arrastra una carta
    if (pub.seq < this.lastLogId) this.reset();

    const me = state.me.id;
    const nameOf = nameOfFactory(pub);
    const first = this.lastLogId < 0;
    const newLog = first ? [] : pub.log.filter((e) => e.id > this.lastLogId);
    this.lastLogId = pub.seq;
    if (newLog.length) this.busy = false;

    // Animaciones que necesitan el DOM ANTERIOR: misiones que salen.
    const outSlots = new Set(newLog.filter((e) => e.kind === 'mission').map((e) => e.slot));
    for (const slot of outSlots) ghostOut(this.root.querySelector(`.mslot[data-slot="${slot}"] .mcard`));

    const myTurn = pub.status === 'playing' && pub.turnPid === me;
    const hand = priv.hand;
    if (this.sel && !hand.some((c) => c.id === this.sel)) this.sel = null;
    if (!myTurn) this.sel = null;
    const selCard = hand.find((c) => c.id === this.sel);
    const valid = selCard ? pub.piles.map((p, i) => (fits(selCard, { cards: p.cards }) ? i : -1)).filter((i) => i >= 0) : [];
    const handIds = new Set(hand.map((c) => c.id));
    const drawn = new Set(this.prevHand ? hand.filter((c) => !this.prevHand.has(c.id)).map((c) => c.id) : []);
    this.prevHand = handIds;
    const newSlots = new Set(newLog.filter((e) => e.kind === 'mission' && e.next != null).map((e) => e.slot));
    const chatOn = !!(this.ctx.chat && this.ctx.chat.enabled && this.ctx.chat.available);

    const diff = (DIFFICULTIES.find((d) => d.id === pub.difficulty) || {}).label || '';
    const pct = Math.round((pub.done / pub.total) * 100);
    const now = Date.now();

    const missions = pub.missions.map((mid, i) => `<div class="mslot ${mid == null ? 'empty-slot' : ''}" data-slot="${i}">${mid == null ? missionBack() : missionCard(MISSION_BY_ID[mid], newSlots.has(i) ? 'anim-mission' : '')}</div>`).join('');

    const piles = pub.piles.map((p, i) => {
      const top = p.cards.length - 1;
      const ping = this.pings[i] && this.pings[i].until > now ? this.pings[i] : null;
      return `<div class="pile ${valid.includes(i) ? 'target' : ''} ${ping ? 'pinged' : ''}" data-pile="${i}" ${ping ? `data-ping="📣 ${esc(ping.who)}"` : ''}>
        ${p.cards.map((c, k) => numberCard(c, k === top ? '' : `u${top - k}`)).join('')}
        <span class="count">${p.count}</span>
        ${chatOn && pub.status === 'playing' ? `<button class="pingbtn" data-ping-pile="${i}" title="Avisar: no jugar aquí">📣</button>` : ''}
      </div>`;
    }).join('');

    const handHtml = hand.map((c) => {
      const playable = pub.piles.some((p) => fits(c, { cards: p.cards }));
      const cls = [c.id === this.sel ? 'sel' : '', myTurn && !playable ? 'dim' : '', !myTurn ? 'wait' : '', drawn.has(c.id) ? 'anim-draw' : ''].join(' ');
      return numberCard(c, cls);
    }).join('');

    let hint = '';
    if (pub.status === 'playing') {
      hint = myTurn
        ? `<span class="pill go">${selCard ? 'Toca un montón resaltado (o arrastra la carta)' : '¡Es tu turno! Elige una carta'}</span>`
        : `<span class="pill">Turno de ${esc(nameOf(pub.turnPid))}${pub.players.find((p) => p.id === pub.turnPid && p.bot) ? ' (bot pensando…)' : '…'}</span>`;
    }

    this.root.innerHTML = `
      <div class="screen mc-screen">
        ${topbarHtml({ title: 'Misión Cumplida', sub: diff + (pub.missionMode === 'intern' ? ' · Pasante' : ' · Líder'), code: state.code })}
        <div class="stats">
          <div class="progress" title="Misiones cumplidas"><i style="width:${pct}%"></i></div>
          <button class="chipbox hist-btn" id="hist-btn" title="Ver misiones cumplidas">📜 ${pub.done}/${pub.total}</button>
          <button class="chipbox hist-btn" id="cards-btn" title="Ver las cartas de cada montón y las que quedan">🔍 Cartas</button>
          <span class="chipbox ${pub.deckCount <= 8 ? 'low' : ''}" >🂠 Mazo ${pub.deckCount}</span>
        </div>
        ${playersHtml(pub, me)}
        <div class="mc-board">
          <div class="table-zone">
            <div class="missions">${missions}</div>
            <div class="piles">${piles}</div>
          </div>
          <div class="hint-bar">${hint}</div>
        </div>
        <div class="hand-zone">
          <div class="hand">${handHtml}</div>
          <div class="hand-actions">${this.sel ? '<button class="btn ghost small" id="cancel">Cancelar</button>' : ''}</div>
        </div>
      </div>`;

    this.bind(pub, hand);

    // Vuelo de la carta jugada hacia su montón.
    const plays = newLog.filter((e) => e.kind === 'play');
    const lastPlay = plays[plays.length - 1];
    if (lastPlay) {
      const topEl = this.root.querySelector(`.pile[data-pile="${lastPlay.pile}"] .ncard[data-id="${lastPlay.card.id}"]`);
      let from = null;
      if (lastPlay.pid === me && this.flyRect) from = this.flyRect;
      else {
        const chip = this.root.querySelector(`.pchip[data-pid="${CSS.escape(lastPlay.pid)}"]`);
        if (chip) from = chip.getBoundingClientRect();
      }
      if (topEl) {
        if (from) flyFrom(from, topEl);
        else topEl.classList.add('anim-drop');
      }
      sfx.play('play');
    }
    this.flyRect = null;
    const doneNow = newLog.filter((e) => e.kind === 'mission');
    if (doneNow.length) {
      sfx.play('mission');
      haptic([30, 40, 60]);
      confetti(Math.min(36 + doneNow.length * 14, 90));
      toast(doneNow.length > 1 ? `¡${doneNow.length} misiones cumplidas a la vez!` : '¡Misión cumplida!', 'good');
    }
    if (this.cardsOverlay) this.cardsOverlay.render();
    if (this.histOverlay) {
      const body = this.histOverlay.el.querySelector('.hist-body');
      const cnt = this.histOverlay.el.querySelector('#hist-count');
      if (body) body.innerHTML = this.historyHtml(pub);
      if (cnt) cnt.textContent = `${pub.done}/${pub.total}`;
    }
    if (newLog.some((e) => e.kind === 'draw' && e.pid === me)) sfx.play('draw');
    if (myTurn && !this.wasMyTurn && !first) { sfx.play('turn'); haptic(30); }
    this.wasMyTurn = myTurn;

    if (pub.status !== 'playing' && !this.ended) {
      this.ended = true;
      setTimeout(() => this.showEnd(), first ? 200 : 1400);
    }
  }

  bind(pub, hand) {
    const $ = (q) => this.root.querySelector(q);
    $('#menu-btn').onclick = () => this.ctx.openMenu();
    const chip = $('#code-chip');
    if (chip) chip.onclick = () => this.ctx.copyCode();
    const cancel = $('#cancel');
    if (cancel) cancel.onclick = () => { this.sel = null; this.refresh(); };
    const hb = $('#hist-btn');
    if (hb) hb.onclick = () => this.openHistory();
    const cb = $('#cards-btn');
    if (cb) cb.onclick = () => this.openCards();

    this.root.querySelectorAll('.pile').forEach((el) => (el.onclick = (e) => {
      if (e.target.closest('[data-ping-pile]')) return;
      const i = Number(el.dataset.pile);
      if (!this.sel) return;
      if (el.classList.contains('target')) this.play(this.sel, i);
      else { toast('Esa carta no coincide en color ni número', 'bad'); sfx.play('error'); el.classList.add('shake'); setTimeout(() => el.classList.remove('shake'), 500); }
    }));
    this.root.querySelectorAll('[data-ping-pile]').forEach((b) => (b.onclick = (e) => {
      e.stopPropagation();
      const i = Number(b.dataset.pingPile);
      this.ctx.chat.ping(i, `No juegues en el montón ${i + 1}`);
    }));
    this.root.querySelectorAll('.hand .ncard').forEach((el) => el.addEventListener('pointerdown', (e) => this.onDown(e, el, pub)));
  }

  canAct() {
    const { pub, me } = { pub: this.state.pub, me: this.state.me.id };
    return pub.status === 'playing' && pub.turnPid === me && !this.busy;
  }

  pileAt(x, y) {
    const el = document.elementsFromPoint(x, y).find((n) => n.classList && n.classList.contains('pile'));
    return el ? Number(el.dataset.pile) : null;
  }

  onDown(e, el, pub) {
    if (e.button && e.button !== 0) return;
    const id = el.dataset.id;
    if (!this.canAct()) {
      el.classList.add('shake');
      setTimeout(() => el.classList.remove('shake'), 500);
      if (pub.turnPid !== this.state.me.id) toast('Todavía no es tu turno');
      return;
    }
    const card = this.state.priv.hand.find((c) => c.id === id);
    const validPiles = pub.piles.map((p, i) => (fits(card, { cards: p.cards }) ? i : -1)).filter((i) => i >= 0);
    const sx = e.clientX;
    const sy = e.clientY;
    let ghost = null;
    let moved = false;

    const move = (ev) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 9) {
        moved = true;
        this.dragging = true;
        ghost = el.cloneNode(true);
        ghost.classList.add('drag-ghost');
        ghost.classList.remove('sel', 'dim');
        ghost.style.width = el.offsetWidth + 'px';
        document.body.appendChild(ghost);
        el.classList.add('dragging');
        validPiles.forEach((i) => this.root.querySelector(`.pile[data-pile="${i}"]`).classList.add('target'));
      }
      if (moved) {
        ghost.style.left = ev.clientX + 'px';
        ghost.style.top = ev.clientY + 'px';
        const over = this.pileAt(ev.clientX, ev.clientY);
        this.root.querySelectorAll('.pile').forEach((p) => p.classList.toggle('hover', Number(p.dataset.pile) === over && validPiles.includes(over)));
      }
    };
    const end = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (moved) {
        const over = this.pileAt(ev.clientX, ev.clientY);
        if (ghost) ghost.remove();
        this.dragging = false;
        if (ev.type !== 'pointercancel' && over != null && validPiles.includes(over)) this.play(id, over);
        else { sfx.play('error'); this.refresh(); }
      } else {
        sfx.play('tap');
        this.sel = this.sel === id ? null : id;
        this.refresh();
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  play(cardId, pile) {
    if (this.busy) return;
    const el = this.root.querySelector(`.hand .ncard[data-id="${cardId}"]`);
    this.flyRect = el ? el.getBoundingClientRect() : null;
    this.busy = true;
    this.sel = null;
    const res = this.session.send({ type: 'play', cardId, pile });
    if (!res.ok) {
      this.busy = false;
      this.flyRect = null;
      toast(res.error || 'Jugada no válida', 'bad');
      sfx.play('error');
      this.refresh();
      return;
    }
    if (res.pending && el) el.classList.add('sending'); // invitado: la jugada viaja por la red
    clearTimeout(this.busyTimer);
    this.busyTimer = setTimeout(() => { this.busy = false; this.refresh(); }, 5000);
  }

  showEnd() {
    const state0 = this.state;
    const { pub } = state0;
    if (!pub || pub.status === 'playing') return;
    const win = pub.status === 'won';
    const nameOf = nameOfFactory(pub);
    const info = pub.endInfo || {};
    const reason = win
      ? `¡Cumplieron las ${pub.total} misiones!`
      : info.reason === 'deck'
        ? `Se acabó el mazo con ${pub.done} de ${pub.total} misiones cumplidas.`
        : `${esc(nameOf(info.pid))} no tenía ninguna carta que pudiera jugar. Llevaban ${pub.done} de ${pub.total} misiones.`;
    let streakLine = '';
    if (state0.kind === 'local' && pub.players.length === 1) {
      const r = recordResult(pub.difficulty, win);
      if (r) streakLine = `<p class="streak-end">${streakHtml(pub.difficulty)}${r.record && r.cur > 1 ? ' <b class="newrec">¡Nuevo récord!</b>' : ''}</p>`;
    }
    if (win) { sfx.play('win'); confetti(120); haptic([40, 60, 40, 60, 120]); } else { sfx.play('lose'); haptic(200); }
    this.endOverlay = overlay(`<div class="modal endcard ${win ? 'win' : 'lose'}">
      ${mascot({ mood: win ? 'happy' : 'sad' })}
      <h2>${win ? '¡Bien hecho!' : 'Misión fallida'}</h2>
      <p>${reason}</p>${streakLine}
      <div class="actions">${endActionsHtml(this.state)}</div></div>`);
    this.endOverlay.el.querySelectorAll('[data-end]').forEach((b) => (b.onclick = () => {
      if (b.dataset.end === 'leave') this.ctx.leave();
      else { this.endOverlay.close(); this.ctx.playAgain(); }
    }));
  }

  destroy() {
    if (this.endOverlay) this.endOverlay.close();
    this.closeHistory();
    this.closeCards();
    clearTimeout(this.busyTimer);
  }
}
