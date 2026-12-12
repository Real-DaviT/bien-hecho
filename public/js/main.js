// Punto de entrada: cielo, navegación entre inicio / sala / partida, menú y chat.

import { firebaseConfig, isConfigured } from './firebase-config.js';

// Modo turbo: si en firebase-config.js hay un databaseURL (https://...), se usa Realtime Database.
const useTurbo = () => isConfigured() && /^https:\/\//.test(String(firebaseConfig.databaseURL || ''));
import { LocalSession, OnlineSession, normalizeCode } from './net/session.js';
import { ChatDock } from './ui/chat.js';
import { overlay, toast } from './ui/fx.js';
import { openRules, renderHome } from './ui/home.js';
import { LobbyView } from './ui/lobby.js';
import { MCView } from './ui/mc.js';
import { MSView } from './ui/ms.js';
import { sfx } from './ui/sfx.js';
import { canInstall, initInstall, install } from './ui/install.js';
import { cycleTheme, initTheme, themeLabel } from './ui/theme.js';

const app = document.getElementById('app');
const params = new URLSearchParams(location.search);
const DEMO = params.has('demo'); // modo de prueba: salas en memoria, sin Firebase (solo una pestaña)

const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { /* sin almacenamiento */ } return null; };

initTheme();
initInstall();

// ---------- cielo ----------
(function sky() {
  const el = document.createElement('div');
  el.className = 'sky';
  for (let i = 0; i < 5; i++) {
    const c = document.createElement('div');
    c.className = 'cloud';
    c.style.top = 4 + Math.random() * 70 + '%';
    c.style.transform = `scale(${0.6 + Math.random() * 0.9})`;
    c.style.animationDuration = 70 + Math.random() * 80 + 's';
    c.style.animationDelay = -Math.random() * 120 + 's';
    el.appendChild(c);
  }
  document.body.prepend(el);
})();

// ---------- almacén (Firebase real o demo) ----------
let storePromise = null;
async function getStore() {
  if (DEMO) {
    if (!storePromise) storePromise = import('./net/memoryStore.js').then((m) => new m.MemoryDB().client('demo-' + Math.random().toString(36).slice(2, 8)));
    return storePromise;
  }
  if (!isConfigured()) throw new Error('Falta configurar Firebase (mira la guía del README).');
  if (!storePromise) {
    // Con databaseURL usamos Realtime Database (modo turbo); si no, Firestore.
    storePromise = useTurbo()
      ? import('./net/rtdbStore.js').then((m) => m.createRtdbStore(firebaseConfig))
      : import('./net/firebaseStore.js').then((m) => m.createFirebaseStore(firebaseConfig));
  }
  try { return await storePromise; } catch (e) { storePromise = null; throw e; }
}

// Calienta la conexión con Firebase en segundo plano: al pulsar "Crear sala" o "Unirme" ya está lista.
if (!DEMO && isConfigured()) {
  const warm = () => getStore().then((st) => st.warm && st.warm()).catch(() => {});
  if ('requestIdleCallback' in window) requestIdleCallback(warm, { timeout: 1500 });
  else setTimeout(warm, 400);
}

// ---------- estado de la app ----------
let session = null;
let unsub = null;
let view = null;
let viewKind = null; // 'lobby' | 'game'
let chat = null;
let lastMode = null;
let lastError = null;
let homeApi = null;

function teardown() {
  lastSig = null;
  keepAwake(false);
  if (unsub) unsub();
  unsub = null;
  if (view) view.destroy();
  view = null;
  viewKind = null;
  if (chat) chat.destroy();
  chat = null;
  if (session) session.destroy();
  session = null;
  lastMode = null;
}

function clearRoom() { store('bh-room', null); }

function showHome() {
  teardown();
  document.title = '¡Bien hecho!';
  homeApi = renderHome(app, {
    name: store('bh-name') || '',
    online: isConfigured() || DEMO,
    resume: store('bh-room'),
    handlers: { local: startLocal, create: createRoom, join: joinRoom, resume: resumeRoom },
  });
  const code = normalizeCode(params.get('sala'));
  if (code && homeApi) { homeApi.setCode(code); }
}

function remember(name) { store('bh-name', name); }

// ---------- arrancar sesiones ----------
function startLocal({ game, name, bots, settings }) {
  remember(name);
  sfx.unlock();
  enter(new LocalSession({ game, me: { id: 'local-me', name }, bots, settings }));
}

async function createRoom({ game, name, settings }) {
  remember(name);
  sfx.unlock();
  try {
    const st = await getStore();
    const s = await OnlineSession.create({ store: st, game, me: { id: st.uid, name }, settings });
    store('bh-room', s.state.code);
    enter(s);
  } catch (e) {
    toast(e.message || 'No se pudo crear la sala', 'bad');
  }
}

async function joinRoom(code, name, resuming = false) {
  remember(name);
  sfx.unlock();
  try {
    const st = await getStore();
    const s = await OnlineSession.join({ store: st, code, me: { id: st.uid, name } });
    store('bh-room', s.state.code);
    enter(s);
  } catch (e) {
    toast(e.message || 'No se pudo entrar a la sala', 'bad');
    if (resuming) { clearRoom(); showHome(); }
  }
}

async function resumeRoom(name) {
  const code = store('bh-room');
  if (code) await joinRoom(code, name, true);
}

function enter(s) {
  teardown();
  session = s;
  const ctx = {
    get chat() { return chat; },
    openMenu, openRules,
    leave: leaveGame,
    playAgain,
    copyCode: async () => { try { await navigator.clipboard.writeText(session.state.code); toast('Código copiado', 'good'); } catch (e) { toast(session.state.code); } },
  };
  window.__ctx = ctx;
  lastSig = null;
  unsub = session.subscribe((state) => route(state, ctx));
  if (s.state.kind === 'online') keepAwake(true);
}

// Evita que la pantalla se apague mientras estás en una sala (si el anfitrión se duerme, la partida se frena para todos).
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (!on) { if (wakeLock) await wakeLock.release(); wakeLock = null; return; }
    if ('wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    }
  } catch (e) { /* no disponible: da igual */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && session && session.state.kind === 'online') keepAwake(true); });

// Firma barata de lo que realmente se ve. Si no cambió nada (p. ej. el eco de nuestra propia escritura),
// no se vuelve a dibujar toda la pantalla.
let lastSig = null;
function signature(state) {
  const r = state.room || {};
  return JSON.stringify([
    r.status, r.settings, state.members, state.pub, state.priv, state.error, state.kind,
    (state.chat || []).length,
  ]);
}

function route(state, ctx) {
  if (state.closed || state.kicked) {
    toast(state.kicked ? 'El anfitrión te sacó de la sala' : state.closed, 'bad');
    clearRoom();
    return showHome();
  }
  if (state.error && state.error !== lastError) { lastError = state.error; toast(state.error, 'bad'); }
  const room = state.room;
  if (!room) return;
  const lobby = state.kind === 'online' && room.status === 'lobby';
  const kind = lobby ? 'lobby' : 'game';

  if (state.kind === 'online' && !chat) {
    lastMode = (room.settings || {}).mode;
    chat = new ChatDock({
      session, game: room.game, enabled: lastMode === 'remoto',
      onPing: (m) => { if (view && view.showPing) view.showPing(m); },
    });
  }
  if (chat && room.settings && room.settings.mode !== lastMode) {
    lastMode = room.settings.mode;
    chat.setEnabled(lastMode === 'remoto');
  }

  if (kind !== viewKind) {
    if (view) view.destroy();
    viewKind = kind;
    lastSig = null;
    view = lobby ? new LobbyView(app, session, ctx) : room.game === 'mc' ? new MCView(app, session, ctx) : new MSView(app, session, ctx);
    document.title = (room.game === 'mc' ? 'Misión Cumplida' : 'Misión Secreta') + ' · ¡Bien hecho!';
  }
  const sig = signature(state);
  if (sig === lastSig && !view.alwaysRender) return;
  lastSig = sig;
  view.update(state);
}

// ---------- menú ----------
function openMenu() {
  if (!session) return;
  const st = session.state;
  const online = st.kind === 'online';
  const chatOn = chat && chat.enabled;
  const lat = online && st.latency != null ? `<p class="muted tiny" style="text-align:center;margin:0 0 8px">📶 Conexión: ${st.latency} ms ${st.latency < 400 ? '(rápida)' : st.latency < 1200 ? '(normal)' : '(lenta)'}</p>` : '';
  const o = overlay(`<div class="modal">
    <h2>Menú</h2>${lat}
    <div class="menu-list">
      <button class="btn blue" data-m="rules">📖 Reglas</button>
      <button class="btn navy" data-m="sound">${sfx.muted ? '🔇 Sonido: apagado' : '🔊 Sonido: encendido'}</button>
      <button class="btn navy" data-m="theme">${themeLabel()}</button>
      ${canInstall() ? '<button class="btn navy" data-m="install">📲 Instalar como app</button>' : ''}
      ${online ? `<button class="btn navy" data-m="ping">📶 Medir conexión</button>` : ''}
      ${online ? `<button class="btn navy" data-m="chat">${chatOn ? '💬 Ocultar comunicación' : '💬 Activar comunicación (tecla C)'}</button><button class="btn navy" data-m="code">🔗 Copiar código de sala</button>` : ''}
      <button class="btn red" data-m="leave">🚪 Salir de la partida</button>
      <button class="btn ghost" data-m="close">Seguir jugando</button>
    </div></div>`, { closeOnClick: true });
  o.el.querySelectorAll('[data-m]').forEach((b) => (b.onclick = () => {
    const m = b.dataset.m;
    if (m === 'close') return o.close();
    if (m === 'ping') {
      b.textContent = '📶 Midiendo…';
      session.ping().then((ms) => {
        b.textContent = ms == null ? '📶 Sin respuesta: revisa tu conexión' : `📶 ${ms} ms · ${ms < 300 ? 'excelente' : ms < 800 ? 'normal' : 'lenta'}`;
      });
      return;
    }
    if (m === 'theme') { cycleTheme(); b.textContent = themeLabel(); return; }
    o.close();
    if (m === 'install') return doInstall();
    if (m === 'rules') openRules(st.room.game);
    if (m === 'sound') { sfx.toggle(); toast(sfx.muted ? 'Sonido apagado' : 'Sonido encendido'); }
    if (m === 'chat') { chat.setEnabled(!chat.enabled); if (chat.enabled) chat.toggle(true); }
    if (m === 'code') window.__ctx.copyCode();
    if (m === 'leave') leaveGame();
  }));
}

export async function doInstall() {
  const r = await install();
  if (r === 'ios') toast('En iPhone: botón Compartir → «Añadir a pantalla de inicio»');
  else if (r === 'accepted') toast('¡Instalada!', 'good');
  else if (r === 'unavailable') toast('Tu navegador no ofrece instalar. Prueba con Chrome o Safari.');
}
window.__install = doInstall;

function leaveGame() {
  if (!session) return showHome();
  const st = session.state;
  const inGame = st.pub && st.pub.status === 'playing';
  const doLeave = async () => { const s = session; clearRoom(); if (s && s.leave) await s.leave(); showHome(); };
  if (st.kind === 'online' && st.isHost && inGame) {
    const o = overlay(`<div class="modal"><h2>¿Salir?</h2><p>Eres el anfitrión: si sales, la sala se cierra para todos.</p>
      <div class="actions"><button class="btn red" data-y>Sí, cerrar la sala</button><button class="btn ghost" data-n>Seguir jugando</button></div></div>`);
    o.el.querySelector('[data-y]').onclick = () => { o.close(); doLeave(); };
    o.el.querySelector('[data-n]').onclick = o.close;
    return;
  }
  doLeave();
}

async function playAgain() {
  if (!session) return;
  if (session.state.kind === 'local') session.restart();
  else if (session.state.isHost) { try { await session.backToLobby(); } catch (e) { toast('No se pudo volver a la sala', 'bad'); } }
}

// ---------- inicio ----------
showHome();
if (window.__bhReady) window.__bhReady();
