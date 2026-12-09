// Vista de Misión Secreta: grilla del robot (piezas translúcidas que se solidifican al completarse),
// tu mano de 3 cartas, tu identidad secreta (mantén pulsado) y la revelación animada de cada pieza.

import { ICON_ES, saboteursFor } from '../data/constants.js';
import { ICON_ORDER, PART_KEYS, PART_NAMES } from '../data/robot.js';
import { esc, iconBack, iconCard, identityBack, identityFace, mascot, partArt, slotIcon } from './art.js';
import { endActionsHtml, nameOfFactory, playersHtml, topbarHtml } from './common.js';
import { confetti, haptic, overlay, sleep, toast } from './fx.js';
import { describe, playerColor } from './logtext.js';
import { sfx } from './sfx.js';

const isOpen = (p) => !p.built && p.placed < p.size;
// Jugadores a los que se puede poner una X: otros, sin bloqueo previo y con cartas.
const blockableIds = (pub, me) => pub.order.filter((id) => id !== me && !(pub.blocked && pub.blocked[id]) && pub.handCounts[id] > 0);

export class MSView {
  constructor(root, session, ctx) {
    this.root = root;
    this.session = session;
    this.ctx = ctx;
    this.pings = {};
    this.queue = Promise.resolve();
    this.reset();
  }

  reset() {
    this.sel = null;
    this.busy = false;
    this.lastLogId = -1;
    this.wasMyTurn = false;
    this.ended = false;
    this.dragging = false;
    this.flash = {};
    if (this.endOverlay) this.endOverlay.close();
    this.endOverlay = null;
  }

  refresh() {
    if (this.state) this.update(this.state);
  }

  showPing(msg) {
    this.pings[msg.target] = { until: Date.now() + 7000, who: msg.name, text: msg.text };
    this.refresh();
    setTimeout(() => this.refresh(), 7100);
  }

  update(state) {
    const { pub, priv } = state;
    this.state = state;
    if (!pub || !priv) {
      this.root.innerHTML = '<div class="screen"><div class="hero">' + mascot({ mood: 'meh' }) + '<p class="tagline">Armando el taller…</p></div></div>';
      return;
    }
    if (this.dragging) return;
    if (pub.seq < this.lastLogId) this.reset();

    const me = state.me.id;
    const nameOf = nameOfFactory(pub);
    this.nameOf = nameOf;
    const first = this.lastLogId < 0;
    const newLog = first ? [] : pub.log.filter((e) => e.id > this.lastLogId);
    this.lastLogId = pub.seq;
    if (newLog.length) this.busy = false;

    const myTurn = pub.status === 'playing' && pub.turnPid === me;
    const hand = priv.hand;
    if (this.sel && !hand.some((c) => c.id === this.sel)) this.sel = null;
    if (!myTurn) this.sel = null;
    const selCard = hand.find((c) => c.id === this.sel);
    const selIsX = !!selCard && selCard.icon === 'x';
    const blockable = myTurn && selIsX ? blockableIds(pub, me) : [];
    const meBlocked = !!(pub.blocked && pub.blocked[me]);
    const chatOn = !!(this.ctx.chat && this.ctx.chat.enabled && this.ctx.chat.available);
    const now = Date.now();
    const built = pub.parts.filter((p) => p.built).length;
    const sab = saboteursFor(pub.players.length);

    // ---- piezas del robot
    const partsByKey = Object.fromEntries(pub.parts.map((p) => [p.key, p]));
    const parts = PART_KEYS.map((key) => {
      const p = partsByKey[key];
      const icons = ICON_ORDER.flatMap((i) => Array(p.need[i]).fill(i));
      const slots = [...icons.map((i) => slotIcon(i)), ...Array(Math.max(0, 5 - icons.length)).fill('<span class="slot empty"></span>')].join('');
      const tray = Array.from({ length: p.size }, (_, k) => {
        if (k >= p.placed) return '<span class="tchip"></span>';
        const who = p.by[k];
        const nm = nameOf(who);
        return `<span class="tchip on" style="--who:${playerColor(pub.order, who)}" title="${esc(nm)}"><i>${esc(nm.slice(0, 1).toUpperCase())}</i></span>`;
      }).join('');
      const canDrop = myTurn && this.sel && !selIsX && isOpen(p);
      const ping = this.pings[key] && this.pings[key].until > now ? this.pings[key] : null;
      const cls = ['part', p.built ? 'built' : 'ghost', canDrop ? 'can-drop' : '', ping ? 'pinged' : '', this.flash[key] || ''].join(' ');
      return `<div class="${cls}" data-part="${key}" ${ping ? `data-ping="📣 ${esc(ping.who)}: ${esc(ping.text)}"` : ''}>
        <div class="part-card">${partArt(key)}
          <div class="part-name">${PART_NAMES[key]}</div>
          <div class="slots">${slots}</div>
          <div class="tray">${tray}</div>
          <div class="part-badge">✔ COMPLETA</div>
          ${chatOn && isOpen(p) && pub.status === 'playing' ? `<button class="pingbtn part-ping" data-ping-part="${key}" title="Avisar sobre esta pieza">📣</button>` : ''}
        </div>
      </div>`;
    }).join('');

    // ---- mano e identidad
    const handHtml = hand.map((c) => iconCard(c.icon, c.id === this.sel ? 'sel' : '', c.id)).join('');
    const identity = priv.identity;
    const mates = (priv.mates || []).map((id) => nameOf(id));
    const capShow = identity === 'saboteur'
      ? `Eres SABOTEADOR${mates.length ? ' · compañeros: ' + esc(mates.join(', ')) : ''}`
      : 'Eres INGENIERO';

    // ---- registro
    const lines = pub.log.map((e) => describe(e, nameOf)).filter(Boolean).slice(-8)
      .map((l) => `<p class="${l.cls || ''}">${esc(l.text)}</p>`).join('');

    let hint = '';
    if (pub.status === 'playing') {
      const selHint = selIsX
        ? (blockable.length ? 'Toca a un jugador para bloquearle el turno, o descarta la X' : 'Nadie puede ser bloqueado ahora: descarta la X')
        : 'Toca una pieza resaltada para poner la carta, o descártala';
      hint = myTurn
        ? `<span class="pill go">${this.sel ? selHint : '¡Es tu turno! Elige una carta'}</span>`
        : `<span class="pill">Turno de ${esc(nameOf(pub.turnPid))}${pub.players.find((p) => p.id === pub.turnPid && p.bot) ? ' (bot pensando…)' : '…'}</span>`;
      if (meBlocked) hint += '<span class="pill bad">✖ Estás bloqueado: perderás tu próximo turno</span>';
    }

    this.root.innerHTML = `
      <div class="screen ms-screen">
        ${topbarHtml({ title: 'Misión Secreta', sub: `${pub.players.length} jugadores`, code: state.code })}
        <div class="stats">
          <span class="chipbox">🔧 Piezas ${built}/${pub.parts.length}</span>
          <span class="chipbox">🂠 Mazo ${pub.deckCount}</span>
          <span class="chipbox">🕵️ ${sab} saboteador${sab > 1 ? 'es' : ''}</span>
        </div>
        ${playersHtml(pub, me, { blockable })}
        <div class="hint-bar">${hint}</div>
        <div class="ms-layout">
          <div class="robot">${parts}</div>
          <div class="side-col">
            <div class="panel"><b>Descartes (a la vista)</b><div class="discard">${pub.discard.length ? pub.discard.map((i) => slotIcon(i)).join('') : '<span class="muted tiny">Aún no hay descartes</span>'}</div></div>
            <div class="panel"><b>Registro</b><div class="log">${lines || '<span class="muted tiny">La partida acaba de empezar</span>'}</div></div>
          </div>
        </div>
        <div class="hand-zone">
          <div class="ms-bottom">
            <div class="role-wrap">
              <div class="my-role" id="role" aria-label="Mantén pulsado para ver tu identidad">
                <div class="flipper"><div class="face back">${identityBack()}</div><div class="face front">${identityFace(identity, state.me.id + (state.code || ''))}</div></div>
              </div>
              <div class="my-role-cap"><span class="cap-hide">Mantén pulsado<br>para ver tu rol</span><span class="cap-show">${capShow}</span></div>
            </div>
            <div class="hand">${handHtml}</div>
          </div>
          <div class="hand-actions">
            ${this.sel ? '<button class="btn red small discard-btn" id="discard">Descartar esta carta</button><button class="btn ghost small" id="cancel">Cancelar</button>' : ''}
          </div>
        </div>
      </div>`;

    const logBox = this.root.querySelector('.log');
    if (logBox) logBox.scrollTop = logBox.scrollHeight;
    this.bind(pub);

    // ---- sonidos y efectos de lo nuevo
    for (const e of newLog) {
      if (e.kind === 'place') sfx.play('play');
      if (e.kind === 'discard') sfx.play('tap');
      if (e.kind === 'block') {
        sfx.play('error');
        haptic(60);
        toast(e.target === me ? `✖ ${this.nameOf(e.pid)} te bloqueó: perderás tu próximo turno` : `✖ ${this.nameOf(e.pid)} bloqueó a ${this.nameOf(e.target)}`, 'bad');
      }
      if (e.kind === 'skip') toast(e.pid === me ? '✖ Pierdes este turno (bloqueado)' : `✖ ${this.nameOf(e.pid)} pierde su turno`, 'bad');
      if (e.kind === 'reveal') this.queue = this.queue.then(() => this.showReveal(e));
    }
    if (newLog.some((e) => e.kind === 'draw' && e.pid === me)) sfx.play('draw');
    if (myTurn && !this.wasMyTurn && !first) { sfx.play('turn'); haptic(30); }
    this.wasMyTurn = myTurn;

    if (pub.status !== 'playing' && !this.ended) {
      this.ended = true;
      this.queue = this.queue.then(() => sleep(first ? 200 : 900)).then(() => this.showEnd());
    }
  }

  bind(pub) {
    const $ = (q) => this.root.querySelector(q);
    $('#menu-btn').onclick = () => this.ctx.openMenu();
    const chip = $('#code-chip');
    if (chip) chip.onclick = () => this.ctx.copyCode();
    const cancel = $('#cancel');
    if (cancel) cancel.onclick = () => { this.sel = null; this.refresh(); };
    const disc = $('#discard');
    if (disc) disc.onclick = () => this.act({ type: 'discard', cardId: this.sel });

    // Identidad: solo se ve mientras la mantienes pulsada.
    const role = $('#role');
    const wrap = role.parentElement;
    const peek = (on) => { role.classList.toggle('peek', on); wrap.classList.toggle('peeking', on); };
    role.addEventListener('pointerdown', (e) => { e.preventDefault(); peek(true); });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => role.addEventListener(t, () => peek(false)));
    role.addEventListener('contextmenu', (e) => e.preventDefault());

    this.root.querySelectorAll('.part').forEach((el) => (el.onclick = (e) => {
      if (e.target.closest('[data-ping-part]')) return;
      if (!this.sel) return;
      if (el.classList.contains('can-drop')) this.act({ type: 'place', cardId: this.sel, part: el.dataset.part });
      else {
        toast(this.isXSelected() ? 'La X no va al robot: tócala sobre un jugador para bloquearlo' : 'Esa pieza ya está construida o llena', 'bad');
        sfx.play('error');
      }
    }));
    this.root.querySelectorAll('.pchip.can-block').forEach((el) => (el.onclick = () => {
      if (this.sel) this.act({ type: 'block', cardId: this.sel, target: el.dataset.pid });
    }));
    this.root.querySelectorAll('[data-ping-part]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); this.openPingMenu(b, b.dataset.pingPart); }));
    this.root.querySelectorAll('.hand .icard').forEach((el) => el.addEventListener('pointerdown', (e) => this.onDown(e, el, pub)));
  }

  openPingMenu(btn, key) {
    document.querySelectorAll('.ping-pop').forEach((n) => n.remove());
    const pop = document.createElement('div');
    pop.className = 'ping-pop';
    pop.innerHTML = '<button data-t="Pongan aquí">Pongan aquí</button><button data-t="No pongan aquí">No pongan aquí</button>';
    const r = btn.getBoundingClientRect();
    pop.style.top = Math.min(r.bottom + 6, window.innerHeight - 110) + 'px';
    pop.style.left = Math.max(8, Math.min(r.left - 90, window.innerWidth - 170)) + 'px';
    document.body.appendChild(pop);
    pop.querySelectorAll('button').forEach((b) => (b.onclick = () => { this.ctx.chat.ping(key, `${b.dataset.t} → ${PART_NAMES[key]}`); pop.remove(); }));
    setTimeout(() => document.addEventListener('pointerdown', function off(ev) { if (!pop.contains(ev.target)) { pop.remove(); document.removeEventListener('pointerdown', off); } }), 0);
  }

  isXSelected() {
    const c = this.state.priv.hand.find((x) => x.id === this.sel);
    return !!c && c.icon === 'x';
  }

  canAct() {
    const { pub, me } = { pub: this.state.pub, me: this.state.me.id };
    return pub.status === 'playing' && pub.turnPid === me && !this.busy;
  }

  targetAt(x, y) {
    for (const n of document.elementsFromPoint(x, y)) {
      if (!n.classList) continue;
      if (n.id === 'discard') return { kind: 'discard' };
      const chip = n.closest && n.closest('.pchip.can-block');
      if (chip) return { kind: 'block', pid: chip.dataset.pid };
      const part = n.closest && n.closest('.part');
      if (part && part.classList.contains('can-drop')) return { kind: 'part', key: part.dataset.part };
    }
    return null;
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
        ghost.classList.remove('sel');
        ghost.style.width = el.offsetWidth + 'px';
        document.body.appendChild(ghost);
        el.classList.add('dragging');
        const isX = el.dataset.icon === 'x' || (this.state.priv.hand.find((c) => c.id === id) || {}).icon === 'x';
        if (isX) {
          blockableIds(pub, this.state.me.id).forEach((pid) => {
            const chip = this.root.querySelector(`.pchip[data-pid="${CSS.escape(pid)}"]`);
            if (chip) chip.classList.add('can-block');
          });
        } else {
          pub.parts.filter(isOpen).forEach((p) => this.root.querySelector(`.part[data-part="${p.key}"]`).classList.add('can-drop'));
        }
        this.sel = id;
        if (!this.root.querySelector('#discard')) {
          const bar = this.root.querySelector('.hand-actions');
          bar.innerHTML = '<button class="btn red small discard-btn" id="discard">Soltar aquí para descartar</button>';
        }
      }
      if (moved) {
        ghost.style.left = ev.clientX + 'px';
        ghost.style.top = ev.clientY + 'px';
        const t = this.targetAt(ev.clientX, ev.clientY);
        this.root.querySelectorAll('.part').forEach((p) => p.classList.toggle('drop-hover', !!t && t.kind === 'part' && p.dataset.part === t.key));
        this.root.querySelectorAll('.pchip').forEach((p) => p.classList.toggle('drop-hover', !!t && t.kind === 'block' && p.dataset.pid === t.pid));
        const d = this.root.querySelector('#discard');
        if (d) d.classList.toggle('hover', !!t && t.kind === 'discard');
      }
    };
    const end = (ev) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (moved) {
        const t = ev.type === 'pointercancel' ? null : this.targetAt(ev.clientX, ev.clientY);
        if (ghost) ghost.remove();
        this.dragging = false;
        if (t && t.kind === 'part') this.act({ type: 'place', cardId: id, part: t.key });
        else if (t && t.kind === 'block') this.act({ type: 'block', cardId: id, target: t.pid });
        else if (t && t.kind === 'discard') this.act({ type: 'discard', cardId: id });
        else {
          const dropped = ev.type === 'pointercancel' ? null : document.elementsFromPoint(ev.clientX, ev.clientY).find((n) => n.classList && n.closest && n.closest('.part'));
          if (dropped && this.isXSelected()) toast('La X no va al robot: suéltala sobre un jugador para bloquearlo', 'bad');
          this.sel = null; sfx.play('error'); this.refresh();
        }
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

  act(action) {
    if (this.busy) return;
    this.busy = true;
    this.sel = null;
    const res = this.session.send(action);
    if (!res.ok) {
      this.busy = false;
      toast(res.error || 'Jugada no válida', 'bad');
      sfx.play('error');
      this.refresh();
      return;
    }
    // Invitado: la jugada viaja por la red. Mostramos la carta "enviando…" hasta que llegue la respuesta.
    if (res.pending && action.cardId) {
      const card = this.root.querySelector(`.hand .icard[data-id="${CSS.escape(action.cardId)}"]`);
      if (card) card.classList.add('sending');
    }
    clearTimeout(this.busyTimer);
    this.busyTimer = setTimeout(() => { this.busy = false; this.refresh(); }, 5000);
  }

  // ---- revelación animada de una pieza completa
  async showReveal(ev) {
    const part = PART_NAMES[ev.part];
    const by = [...new Set(ev.by)].map((id) => this.nameOf(id)).join(', ');
    const o = overlay(`<div class="reveal">
        <h2>Revelando: ${part}</h2>
        <div class="sub">Pusieron cartas: ${esc(by)}</div>
        <div class="reveal-cards">${ev.icons.map((i) => `<div class="rc shuf">${iconBack()}${iconCard(i, 'fr')}</div>`).join('')}</div>
        <div class="reveal-verdict" hidden></div>
      </div>`, { cls: 'reveal-overlay' });
    let skip = false;
    o.el.addEventListener('click', () => { skip = true; });
    const wait = async (ms) => { const t0 = Date.now(); while (!skip && Date.now() - t0 < ms) await sleep(40); };
    const cards = [...o.el.querySelectorAll('.rc')];
    sfx.play('shuffle');
    await wait(1100);
    cards.forEach((c) => c.classList.remove('shuf'));
    for (const c of cards) {
      await wait(520);
      c.classList.add('flipped');
      sfx.play('flip');
    }
    await wait(500);
    const v = o.el.querySelector('.reveal-verdict');
    v.hidden = false;
    v.className = `reveal-verdict ${ev.ok ? 'ok' : 'no'}`;
    v.textContent = ev.ok ? '¡Pieza construida!' : '¡Falló! Había cartas equivocadas';
    sfx.play(ev.ok ? 'built' : 'fail');
    haptic(ev.ok ? [30, 40, 60] : 160);
    if (ev.ok) confetti(70);
    await wait(2200);
    o.close();
    const el = this.root.querySelector(`.part[data-part="${ev.part}"]`);
    if (el) {
      const cls = ev.ok ? 'pop' : 'fail';
      el.classList.add(cls);
      setTimeout(() => el.classList.remove(cls), 1100);
    }
    await sleep(500);
  }

  showEnd() {
    const { pub, priv } = this.state;
    if (!pub || pub.status === 'playing') return;
    const eng = pub.status === 'engineers';
    const mine = priv.identity;
    const iWon = (eng && mine === 'engineer') || (!eng && mine === 'saboteur');
    const ids = (pub.final && pub.final.identities) || {};
    const chips = pub.players.map((p) => `<span class="role-chip ${ids[p.id]}">${esc(p.name)} · ${ids[p.id] === 'saboteur' ? 'Saboteador' : 'Ingeniero'}</span>`).join('');
    if (iWon) { sfx.play('win'); confetti(110); haptic([40, 60, 40, 60, 120]); } else { sfx.play('lose'); haptic(200); }
    this.endOverlay = overlay(`<div class="modal endcard ${iWon ? 'win' : 'lose'}">
      ${mascot({ mood: iWon ? 'happy' : 'sad' })}
      <h2>${iWon ? '¡Ganaste!' : 'Perdiste'}</h2>
      <p><b>${eng ? '¡El robot está construido! Ganan los ingenieros.' : 'Se acabaron las cartas. Ganan los saboteadores.'}</b></p>
      <div class="role-list">${chips}</div>
      <div class="actions">${endActionsHtml(this.state)}</div></div>`);
    this.endOverlay.el.querySelectorAll('[data-end]').forEach((b) => (b.onclick = () => {
      if (b.dataset.end === 'leave') this.ctx.leave();
      else { this.endOverlay.close(); this.ctx.playAgain(); }
    }));
  }

  destroy() {
    if (this.endOverlay) this.endOverlay.close();
    clearTimeout(this.busyTimer);
    document.querySelectorAll('.ping-pop').forEach((n) => n.remove());
  }
}
