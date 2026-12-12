// Sala de espera (solo en línea): código, jugadores, bots opcionales y ajustes del anfitrión.

import { DIFFICULTIES } from '../data/constants.js';
import { limitsFor } from '../net/session.js';
import { esc, mascot } from './art.js';
import { toast } from './fx.js';
import { playerColor } from './logtext.js';
import { openRules } from './home.js';
import { sfx } from './sfx.js';

const seg = (name, options, value, disabled) =>
  `<div class="seg" data-seg="${name}">${options.map(([v, label]) => `<button type="button" ${disabled ? 'disabled' : ''} data-v="${v}" class="${String(v) === String(value) ? 'on' : ''}">${label}</button>`).join('')}</div>`;

export class LobbyView {
  constructor(root, session, ctx) {
    this.root = root;
    this.session = session;
    this.ctx = ctx;
    this.busy = false;
  }

  update(state) {
    const { room, members, me, isHost, code } = state;
    if (!room) return;
    const game = room.game;
    const s = room.settings || {};
    const { min, max } = limitsFor(game);
    const order = members.map((m) => m.id);
    const link = `${location.origin}${location.pathname}?sala=${code}`;
    const gameName = game === 'mc' ? 'Misión Cumplida' : 'Misión Secreta';
    const count = members.length;
    const canStart = count >= min && count <= max;

    const rows = members.map((m) => {
      const isMe = m.id === me.id;
      const host = m.id === room.hostId;
      return `<div class="member" style="--av:${playerColor(order, m.id)}">
        <span class="av">${m.bot ? mascot({ mood: 'happy' }) : esc((m.name || '?').slice(0, 1).toUpperCase())}</span>
        <span class="grow">${esc(m.name)}${isMe ? ' <span class="muted">(tú)</span>' : ''}</span>
        ${host ? '<span class="tag host">Anfitrión</span>' : ''}${m.bot ? '<span class="tag bot">Bot</span>' : ''}
        ${isHost && !host ? `<button class="btn red small icon-btn" data-kick="${esc(m.id)}" aria-label="Quitar">✕</button>` : ''}
      </div>`;
    }).join('');

    const settings = `
      ${game === 'mc' ? `<label class="field"><span>Dificultad</span>${seg('difficulty', DIFFICULTIES.map((d) => [d.id, d.label]), s.difficulty, !isHost)}</label>` : ''}
      ${game === 'mc' ? `<label class="field"><span>Tipo de misiones</span>${seg('missionMode', [['leader', 'Misiones de líder'], ['intern', 'Misiones de pasante']], s.missionMode || 'leader', !isHost)}</label>` : ''}
      <label class="field"><span>¿Cómo juegan?</span>${seg('mode', [['presencial', 'Cerca'], ['remoto', 'A distancia (chat)']], s.mode, !isHost)}</label>
      ${game === 'ms' ? `<label class="field"><span>¿Los saboteadores se conocen?</span>${seg('saboteursKnow', [['true', 'Sí'], ['false', 'No']], String(s.saboteursKnow !== false), !isHost)}</label>` : ''}`;

    this.root.innerHTML = `
      <div class="screen lobby-screen">
        <div class="topbar"><div class="title">${gameName}<small>Sala de espera</small></div>
          <button class="btn ghost small" id="l-rules">Reglas</button><button class="btn red small" id="l-leave">Salir</button></div>
        <div class="lobby">
          <div class="panel bigcode">
            <div class="muted tiny" style="font-weight:800;letter-spacing:.08em">CÓDIGO DE LA SALA</div>
            <div class="code" id="code" title="Toca para copiar">${esc(code)}</div>
            <div class="row" style="justify-content:center;margin-top:8px"><button class="btn blue small" id="copy-link">Copiar enlace para invitar</button></div>
          </div>
          <div class="panel">
            <div class="row"><b class="grow">Jugadores ${count}/${max}</b>${isHost ? `<button class="btn small" id="add-bot" ${count >= max ? 'disabled' : ''}>+ Bot</button>` : ''}</div>
            <div class="member-list" style="margin-top:10px">${rows}</div>
            <p class="muted tiny" style="margin:10px 0 0">${count < min ? `Faltan jugadores: se necesitan al menos ${min}. Puedes añadir bots.` : 'Todo listo.'}</p>
          </div>
          <div class="panel" style="display:grid;gap:12px">${settings}</div>
          ${isHost
            ? `<button class="btn green wide" id="start" ${canStart ? '' : 'disabled'} style="min-height:56px;font-size:1.15rem">¡Empezar partida!</button>`
            : '<div class="panel" style="text-align:center;font-weight:800">Esperando a que el anfitrión empiece… ⏳</div>'}
        </div>
      </div>`;

    const $ = (q) => this.root.querySelector(q);
    const copy = async (text, msg) => {
      try { await navigator.clipboard.writeText(text); toast(msg, 'good'); } catch (e) { toast(text); }
    };
    $('#code').onclick = () => copy(code, 'Código copiado');
    $('#copy-link').onclick = () => copy(link, 'Enlace copiado: envíaselo a tus amigos');
    $('#l-rules').onclick = () => openRules(game);
    $('#l-leave').onclick = () => this.ctx.leave();
    this.root.querySelectorAll('[data-seg]').forEach((sg) => {
      sg.querySelectorAll('button').forEach((b) => (b.onclick = async () => {
        if (!isHost) return;
        sfx.play('tap');
        let v = b.dataset.v;
        if (sg.dataset.seg === 'saboteursKnow') v = v === 'true';
        try { await this.session.setSettings({ [sg.dataset.seg]: v }); } catch (e) { toast('No se pudo cambiar el ajuste', 'bad'); }
      }));
    });
    this.root.querySelectorAll('[data-kick]').forEach((b) => (b.onclick = () => this.session.removeMember(b.dataset.kick)));
    if (isHost) {
      $('#add-bot').onclick = async () => { try { await this.session.addBot(); sfx.play('tap'); } catch (e) { toast(e.message, 'bad'); } };
      $('#start').onclick = async () => {
        if (this.busy) return;
        this.busy = true;
        try { sfx.unlock(); await this.session.start(); } catch (e) { toast(e.message, 'bad'); }
        this.busy = false;
      };
    }
  }

  destroy() {}
}
