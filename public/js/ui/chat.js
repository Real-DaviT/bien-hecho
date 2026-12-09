// Comunicación en vivo para jugar a distancia. Oculta por defecto en partidas presenciales:
// no ocupa espacio hasta que se activa (ajuste de la sala "Remoto", menú ☰ o tecla C).

import { esc } from './art.js';
import { floatReaction, haptic, toast } from './fx.js';
import { sfx } from './sfx.js';

const QUICK = {
  mc: ['¡Yo cierro una misión!', 'Espera, no juegues aún', 'Necesito ayuda 🆘', '¡Buena jugada!', 'Cuidado, poco mazo', 'Dame un momento'],
  ms: ['Sospecho de ti 🤨', 'Confía en mí 🙏', 'Yo no fui', '¿Quién puso la última?', 'Descarto, no me sirve', 'Ojo con esta pieza'],
};
const REACTIONS = ['👍', '😂', '😱', '🤔', '🎉', '😈'];

export class ChatDock {
  constructor({ session, game, enabled, onPing }) {
    this.session = session;
    this.game = game;
    this.enabled = !!enabled;
    this.onPing = onPing || (() => {});
    this.open = false;
    this.unread = 0;
    this.lastSent = 0;
    this.root = document.createElement('div');
    document.body.appendChild(this.root);
    this._key = (e) => {
      if (e.key.toLowerCase() !== 'c' || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      this.enabled = true;
      this.toggle(true);
    };
    document.addEventListener('keydown', this._key);
    this._unsub = session.onChat((msgs, initial) => this._incoming(msgs, initial));
    this.render();
  }

  get available() {
    return this.session.state.kind === 'online';
  }

  setEnabled(v) {
    this.enabled = !!v;
    if (!v) this.open = false;
    this.render();
  }

  toggle(force) {
    if (!this.available) return;
    this.open = force === undefined ? !this.open : force;
    if (this.open) this.unread = 0;
    this.render();
    if (this.open) {
      const box = this.root.querySelector('.chat-msgs');
      if (box) box.scrollTop = box.scrollHeight;
    }
  }

  _incoming(msgs, initial) {
    const me = this.session.state.me.id;
    for (const m of msgs) {
      if (initial) continue;
      if (m.kind === 'react') {
        floatReaction(m.text, m.name);
        continue;
      }
      if (m.uid !== me) {
        if (m.kind === 'ping') {
          sfx.play('ping');
          haptic(40);
          toast(`📣 ${m.name}: ${m.text}`, 'ping');
          this.onPing(m);
        } else if (!this.open) {
          this.unread += 1;
          sfx.play('msg');
        }
      } else if (m.kind === 'ping') {
        this.onPing(m);
      }
    }
    this.render();
  }

  async send(msg) {
    const now = Date.now();
    if (now - this.lastSent < 300) return;
    this.lastSent = now;
    try {
      await this.session.sendChat(msg);
    } catch (e) {
      toast('No se pudo enviar el mensaje', 'bad');
    }
  }

  ping(target, text) {
    return this.send({ kind: 'ping', text, target });
  }

  render() {
    const { root } = this;
    if (!this.available || !this.enabled) {
      root.innerHTML = '';
      return;
    }
    if (!this.open) {
      root.innerHTML = `<button class="chat-tab" aria-label="Abrir comunicación" title="Comunicación (C)">💬${this.unread ? `<span class="dot">${this.unread}</span>` : ''}</button>`;
      root.querySelector('.chat-tab').onclick = () => this.toggle(true);
      return;
    }
    const me = this.session.state.me.id;
    const msgs = this.session.state.chat
      .filter((m) => m.kind !== 'react')
      .map((m) => {
        const mine = m.uid === me;
        const cls = `msg ${mine ? 'me' : ''} ${m.kind === 'ping' ? 'ping' : ''}`;
        return `<div class="${cls}">${mine ? '' : `<b>${esc(m.name)}</b>`}${m.kind === 'ping' ? '📣 ' : ''}${esc(m.text)}</div>`;
      })
      .join('') || '<div class="msg sys">Aquí aparecerán los mensajes. Usa los botones rápidos o escribe.</div>';
    const keepText = root.querySelector('input') ? root.querySelector('input').value : '';
    root.innerHTML = `
      <section class="chat" role="dialog" aria-label="Comunicación">
        <header><span>Comunicación</span><button data-x aria-label="Cerrar">✕</button></header>
        <div class="chat-msgs">${msgs}</div>
        <div class="quick">${QUICK[this.game].map((q, i) => `<button data-q="${i}">${esc(q)}</button>`).join('')}</div>
        <div class="react">${REACTIONS.map((r) => `<button data-r="${r}">${r}</button>`).join('')}</div>
        <form><input maxlength="200" placeholder="Escribe un mensaje…" autocomplete="off"><button class="btn small blue" type="submit">Enviar</button></form>
      </section>`;
    const input = root.querySelector('input');
    input.value = keepText;
    root.querySelector('[data-x]').onclick = () => this.toggle(false);
    root.querySelectorAll('[data-q]').forEach((b) => (b.onclick = () => this.send({ kind: 'quick', text: QUICK[this.game][+b.dataset.q] })));
    root.querySelectorAll('[data-r]').forEach((b) => (b.onclick = () => this.send({ kind: 'react', text: b.dataset.r })));
    root.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      this.send({ kind: 'text', text });
      input.value = '';
    };
    const box = root.querySelector('.chat-msgs');
    box.scrollTop = box.scrollHeight;
  }

  destroy() {
    document.removeEventListener('keydown', this._key);
    if (this._unsub) this._unsub();
    this.root.remove();
  }
}
