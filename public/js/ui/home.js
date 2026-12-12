// Pantalla de inicio y ventanas de configuración de cada modo.

import { DIFFICULTIES } from '../data/constants.js';
import { esc, iconCard, mascot, numberCard } from './art.js';
import { overlay } from './fx.js';
import { RULES } from './rules.js';
import { sfx } from './sfx.js';
import { streakHtml } from './streaks.js';
import { canInstall } from './install.js';
import { cycleTheme, themeLabel } from './theme.js';

const seg = (name, options, value) =>
  `<div class="seg" data-seg="${name}">${options.map(([v, label]) => `<button type="button" data-v="${v}" class="${String(v) === String(value) ? 'on' : ''}">${label}</button>`).join('')}</div>`;

export function openRules(game) {
  const o = overlay(`<div class="modal">${RULES[game]}<div class="actions"><button class="btn blue" data-close>¡Entendido!</button></div></div>`, { closeOnClick: true });
  o.el.querySelector('[data-close]').onclick = o.close;
}

export function renderHome(root, { name, online, resume, handlers }) {
  const fan = (cards) => `<div class="fan">${cards}</div>`;
  const mcCards = [
    { id: 'a', c: 'blue', n: 1 }, { id: 'b', c: 'orange', n: 7 }, { id: 'c', c: 'red', n: 4 }, { id: 'd', c: 'green', n: 2 },
  ].map((c) => numberCard(c)).join('');
  const msCards = ['gear', 'plug', 'bolt', 'x'].map((i) => iconCard(i)).join('');

  root.innerHTML = `
    <div class="screen home">
      <div class="hero">
        ${mascot({ mood: 'happy' })}
        <h1 class="logo">¡Bien <span>hecho</span>!</h1>
        <div class="tagline">Juegos cooperativos para resolver en equipo</div>
      </div>
      <div class="panel">
        <label class="field"><span>Tu nombre</span><input class="input" id="name" maxlength="14" placeholder="¿Cómo te llamas?" value="${esc(name)}" autocomplete="off"></label>
      </div>
      ${resume ? `<div class="panel row"><div class="grow"><b>Tienes una partida en curso</b><div class="muted tiny">Sala ${esc(resume)}</div></div><button class="btn green small" id="resume">Volver</button></div>` : ''}
      <div class="modes">
        <button class="mode-tile mc" data-mode="mc">
          <h2>Misión<br>Cumplida</h2><p>Cumplan misiones jugando cartas sobre 4 montones.</p><span class="badge">1–4 jugadores · solitario o en equipo</span>${fan(mcCards)}
        </button>
        <button class="mode-tile ms" data-mode="ms">
          <h2>Misión<br>Secreta</h2><p>Construyan el robot… si no hay saboteadores entre ustedes.</p><span class="badge">4–10 jugadores · roles ocultos</span>${fan(msCards)}
        </button>
      </div>
      <div class="panel">
        <div class="join-row">
          <label class="field grow"><span>Tengo un código de sala</span><input class="input code-input" id="code" maxlength="6" placeholder="ABCD" autocomplete="off" autocapitalize="characters"></label>
          <button class="btn blue" id="join">Entrar</button>
        </div>
        ${online ? '' : '<p class="muted tiny" style="margin:8px 0 0">Las salas en línea necesitan configurar Firebase (mira la guía). El modo solitario y las prácticas con bots funcionan sin eso.</p>'}
      </div>
      <p class="footer-note"><a href="#" id="theme-link">${themeLabel()}</a>${canInstall() ? ' · <a href="#" id="install-link">📲 Instalar como app</a>' : ''}</p>
      <p class="footer-note">Hecho para jugar entre amigos · <a href="#" id="r-mc">Reglas Misión Cumplida</a> · <a href="#" id="r-ms">Reglas Misión Secreta</a></p>
    </div>`;

  const tl = root.querySelector('#theme-link');
  if (tl) tl.onclick = (e) => { e.preventDefault(); cycleTheme(); tl.textContent = themeLabel(); };
  const il = root.querySelector('#install-link');
  if (il) il.onclick = (e) => { e.preventDefault(); if (window.__install) window.__install(); };

  const nameEl = root.querySelector('#name');
  const getName = () => {
    const v = nameEl.value.trim().slice(0, 14);
    if (!v) { nameEl.focus(); nameEl.classList.add('shake'); setTimeout(() => nameEl.classList.remove('shake'), 500); return null; }
    return v;
  };
  root.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => { sfx.unlock(); sfx.play('tap'); const n = getName(); if (n) openModeSheet(b.dataset.mode, n, online, handlers); }));
  root.querySelector('#join').onclick = () => { sfx.unlock(); const n = getName(); const code = root.querySelector('#code').value; if (n && code) handlers.join(code, n); };
  root.querySelector('#code').onkeydown = (e) => { if (e.key === 'Enter') root.querySelector('#join').click(); };
  root.querySelector('#r-mc').onclick = (e) => { e.preventDefault(); openRules('mc'); };
  root.querySelector('#r-ms').onclick = (e) => { e.preventDefault(); openRules('ms'); };
  const rs = root.querySelector('#resume');
  if (rs) rs.onclick = () => { const n = getName(); if (n) handlers.resume(n); };
  return { setCode: (c) => { root.querySelector('#code').value = c; } };
}

const MM_NOTE = {
  leader: 'Las misiones de dos cartas de un color exigen exactamente dos.',
  intern: 'Esas misiones admiten más cartas del color si existe el par pedido.',
};

function openModeSheet(game, name, online, handlers) {
  const f = { difficulty: 'normal', bots: 0, players: 5, mode: 'presencial', know: 'yes', missionMode: 'leader' };
  const diffSeg = () => seg('difficulty', DIFFICULTIES.map((d) => [d.id, d.label]), f.difficulty);
  const modeSeg = () => seg('mode', [['presencial', 'Cerca (presencial)'], ['remoto', 'A distancia (con chat)']], f.mode);
  const onlineNote = online ? '' : '<p class="muted tiny">Configura Firebase para habilitar las salas en línea.</p>';

  const html =
    game === 'mc'
      ? `<div class="modal">
          <h2>Misión Cumplida</h2>
          <label class="field"><span>Dificultad</span>${diffSeg()}</label>
          <label class="field"><span>Tipo de misiones</span>${seg('missionMode', [['leader', 'Misiones de líder'], ['intern', 'Misiones de pasante']], f.missionMode)}<small class="muted tiny" id="mm-note">${MM_NOTE.leader}</small></label>
          <h3>En este dispositivo</h3>
          <label class="field"><span>Compañeros bot</span>${seg('bots', [[0, 'Ninguno (solitario)'], [1, '1'], [2, '2'], [3, '3']], f.bots)}</label>
          <p class="muted tiny" id="streak-line" style="margin:0 0 6px"></p>
          <div class="actions"><button class="btn orange" data-act="local">Jugar ahora</button></div>
          <h3>Con amigos (sala en línea)</h3>
          <label class="field"><span>¿Cómo juegan?</span>${modeSeg()}</label>
          <div class="actions"><button class="btn blue" data-act="room" ${online ? '' : 'disabled'}>Crear sala</button></div>
          ${onlineNote}
          <div class="actions"><button class="btn ghost small" data-act="rules">Ver reglas</button><button class="btn ghost small" data-act="close">Cerrar</button></div>
        </div>`
      : `<div class="modal">
          <h2>Misión Secreta</h2>
          <h3>Practicar en este dispositivo</h3>
          <label class="field"><span>Jugadores en total (tú + bots)</span>${seg('players', [4, 5, 6, 7, 8, 9, 10].map((n) => [n, n]), f.players)}</label>
          <div class="actions"><button class="btn orange" data-act="local">Practicar con bots</button></div>
          <h3>Con amigos (sala en línea)</h3>
          <label class="field"><span>¿Cómo juegan?</span>${modeSeg()}</label>
          <label class="field"><span>¿Los saboteadores se conocen?</span>${seg('know', [['yes', 'Sí'], ['no', 'No (más difícil)']], f.know)}</label>
          <div class="actions"><button class="btn blue" data-act="room" ${online ? '' : 'disabled'}>Crear sala</button></div>
          ${onlineNote}
          <div class="actions"><button class="btn ghost small" data-act="rules">Ver reglas</button><button class="btn ghost small" data-act="close">Cerrar</button></div>
        </div>`;

  const o = overlay(html, { closeOnClick: true });
  const modal = o.el.querySelector('.modal');
  const refresh = () => {
    const note = modal.querySelector('#mm-note');
    if (note) note.textContent = MM_NOTE[f.missionMode] || '';
    const line = modal.querySelector('#streak-line');
    if (line) line.innerHTML = +f.bots === 0 ? streakHtml(f.difficulty) : '';
  };
  refresh();
  modal.querySelectorAll('[data-seg]').forEach((s) => {
    s.querySelectorAll('button').forEach((b) => (b.onclick = () => {
      s.querySelectorAll('button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      f[s.dataset.seg] = b.dataset.v;
      refresh();
      sfx.play('tap');
    }));
  });
  modal.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => {
    const act = b.dataset.act;
    if (act === 'close') return o.close();
    if (act === 'rules') return openRules(game);
    o.close();
    const settings = { difficulty: f.difficulty, mode: f.mode, missionMode: f.missionMode, saboteursKnow: f.know === 'yes' };
    if (act === 'local') handlers.local({ game, name, bots: game === 'mc' ? +f.bots : +f.players - 1, settings: { ...settings, mode: 'presencial' } });
    if (act === 'room') handlers.create({ game, name, settings });
  }));
}
