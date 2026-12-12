// Sesiones: lo único que la interfaz conoce.
//   LocalSession  -> partida en este dispositivo (solitario o con bots). No necesita Firebase.
//   OnlineSession -> sala en Firestore. El anfitrión ejecuta el motor; los invitados envían acciones.
//
// state = { kind, me, isHost, code, room, members, pub, priv, chat, closed, kicked, error }

import { BOT_NAMES, MS_MAX_PLAYERS, MS_MIN_PLAYERS } from '../data/constants.js';
import { GameRunner } from './runner.js';

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const MAX_PLAYERS = { mc: 4, ms: MS_MAX_PLAYERS };
const MIN_PLAYERS = { mc: 1, ms: MS_MIN_PLAYERS };

export const limitsFor = (game) => ({ min: MIN_PLAYERS[game], max: MAX_PLAYERS[game] });

export function randomCode(len = 4) {
  let s = '';
  const buf = new Uint32Array(len);
  (globalThis.crypto || {}).getRandomValues ? crypto.getRandomValues(buf) : buf.forEach((_, i) => (buf[i] = Math.random() * 4e9));
  for (let i = 0; i < len; i++) s += CODE_ALPHABET[buf[i] % CODE_ALPHABET.length];
  return s;
}

export function normalizeCode(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function pickBotName(taken) {
  const free = BOT_NAMES.filter((n) => !taken.includes(n));
  return (free.length ? free[Math.floor(Math.random() * free.length)] : 'Bot ' + (taken.length + 1));
}

class Session {
  constructor() {
    this.listeners = new Set();
    this.chatListeners = new Set();
    this.state = {
      kind: 'local', me: null, isHost: true, code: null, room: null, members: [],
      pub: null, priv: null, chat: [], closed: null, kicked: false, error: null,
    };
  }
  subscribe(fn) {
    this.listeners.add(fn);
    fn(this.state);
    return () => this.listeners.delete(fn);
  }
  onChat(fn) {
    this.chatListeners.add(fn);
    return () => this.chatListeners.delete(fn);
  }
  emit() {
    for (const fn of [...this.listeners]) fn(this.state);
  }
  _pushChat(msgs, initial) {
    const chat = this.state.chat.concat(msgs).slice(-80);
    this.state.chat = chat;
    for (const fn of [...this.chatListeners]) fn(msgs, initial);
    this.emit();
  }
}

// =====================================================================
export class LocalSession extends Session {
  constructor({ game, me, bots = 0, settings = {} }) {
    super();
    this.game = game;
    this.botCount = bots;
    this.settings = { mode: 'presencial', difficulty: 'normal', missionMode: 'leader', saboteursKnow: true, ...settings };
    this.state.kind = 'local';
    this.state.me = me;
    this.state.room = { game, status: 'playing', hostId: me.id, settings: this.settings };
    this.runner = null;
    this.restart();
  }

  restart() {
    if (this.runner) this.runner.destroy();
    const taken = [this.state.me.name];
    const players = [{ id: this.state.me.id, name: this.state.me.name, bot: false }];
    for (let i = 0; i < this.botCount; i++) {
      const name = pickBotName(taken);
      taken.push(name);
      players.push({ id: `bot-${i + 1}`, name, bot: true });
    }
    this.state.members = players.map((p, i) => ({ ...p, joinedAt: i }));
    this.runner = GameRunner.create({
      game: this.game,
      players,
      difficulty: this.settings.difficulty,
      settings: this.settings,
      onChange: (snap) => {
        this.state.pub = snap.pub;
        this.state.priv = snap.privs[this.state.me.id];
        this.emit();
      },
    });
    this.runner.start();
  }

  send(action) {
    return this.runner.act(this.state.me.id, action);
  }
  sendChat() {}
  ping() { return Promise.resolve(0); }
  leave() {
    this.destroy();
  }
  destroy() {
    if (this.runner) this.runner.destroy();
    this.listeners.clear();
  }
}

// =====================================================================
export class OnlineSession extends Session {
  constructor({ store, code, me, isHost }) {
    super();
    this.store = store;
    this.state.kind = 'online';
    this.state.code = code;
    this.state.me = me;
    this.state.isHost = isHost;
    this.unsubs = [];
    this.runner = null;
    this.lastSeq = {};
    this.mySeq = 0;
    this.writing = false;
    this.dirty = null;
    this.wasMember = false;
    this.latestRoom = null;
    this.latestPriv = null;
    this.holdTimer = null;
    this.lastPrivJson = {};   // última mano escrita de cada jugador (para no reescribir lo que no cambió)
    this.privVer = {};        // versión en la que cambió por última vez la mano de cada jugador
    this.secretTimer = null;
    this.sentAt = 0;
    this.state.latency = null;
  }

  // ---------- creación / unión ----------
  static async create({ store, game, me, settings = {} }) {
    const room = {
      game, hostId: me.id, status: 'lobby', v: 0, pub: null, players: [], createdAt: Date.now(),
      settings: { mode: 'presencial', difficulty: 'normal', missionMode: 'leader', saboteursKnow: true, ...settings },
    };
    let code = null;
    for (let i = 0; i < 8; i++) {
      const c = randomCode();
      try {
        await store.createRoom(c, room);
        code = c;
        break;
      } catch (e) {
        if (i === 7) throw new Error('No se pudo crear la sala. Revisa la configuración de Firebase y las reglas.');
      }
    }
    const s = new OnlineSession({ store, code, me, isHost: true });
    // Entramos a la sala sin esperar: registrarse como miembro y abrir los listeners van a la vez.
    const joined = store.setMember(code, me.id, { name: me.name, bot: false, joinedAt: Date.now() });
    await Promise.all([joined, s.init()]);
    return s;
  }

  static async join({ store, code, me }) {
    code = normalizeCode(code);
    // Sala y cantidad de miembros se leen a la vez (antes eran dos esperas seguidas).
    const [room, count] = await Promise.all([store.getRoom(code), store.countMembers(code).catch(() => 0)]);
    if (!room || room.status === 'closed') throw new Error('Esa sala no existe o ya se cerró.');
    const isHost = room.hostId === me.id;
    const wasPlayer = (room.players || []).some((p) => p.id === me.id);
    if (room.status === 'playing' && !wasPlayer) throw new Error('La partida ya empezó.');
    if (room.status === 'lobby' && !isHost) {
      // El cupo exacto lo valida el anfitrión al empezar; aquí solo evitamos entrar a una sala llena.
      if (count >= limitsFor(room.game).max) throw new Error('La sala está llena.');
    }
    const s = new OnlineSession({ store, code, me, isHost });
    s.latestRoom = room; // ya la tenemos: la pantalla puede mostrarse en cuanto lleguen los listeners
    // Registrarse como miembro y abrir los listeners ocurren a la vez, no uno detrás de otro.
    const register = !wasPlayer || room.status === 'lobby'
      ? store.setMember(code, me.id, { name: me.name, bot: false, joinedAt: Date.now() })
      : Promise.resolve();
    await Promise.all([register, s.init()]);
    return s;
  }

  async init() {
    const { store, state } = this;
    const code = state.code;
    const myId = state.me.id;

    this.unsubs.push(
      store.watchRoom(code, (room) => {
        this.latestRoom = room;
        if (!room || room.status === 'closed') {
          state.closed = room ? 'Se cerró la sala.' : 'La sala ya no existe.';
          state.room = room;
          return this.emit();
        }
        state.room = room;
        if (!state.isHost) this._recompute();
        else this.emit();
      }),
      store.watchMembers(code, (list) => {
        list.sort((a, b) => a.joinedAt - b.joinedAt);
        state.members = list;
        const mine = list.find((m) => m.id === myId);
        if (mine && this._pingWait && mine.ping === this._pingWait.token) {
          const w = this._pingWait;
          this._pingWait = null;
          w.resolve(Date.now() - w.t);
        }
        if (list.some((m) => m.id === myId)) this.wasMember = true;
        else if (this.wasMember && state.room && state.room.status === 'lobby' && !state.isHost) state.kicked = true;
        this.emit();
      }),
      store.watchChat(code, ({ initial, msgs }) => this._pushChat(msgs, initial)),
    );

    if (!state.isHost) {
      this.unsubs.push(
        store.watchPrivate(code, myId, (p) => {
          this.latestPriv = p;
          this._recompute();
        }),
      );
    } else {
      // Si el anfitrión cierra o cambia de pestaña, guardamos al instante la copia de respaldo.
      if (typeof document !== 'undefined') {
        this._onHide = () => { if (document.visibilityState === 'hidden' && this.secretSnapshot) this._scheduleSecret(true); };
        document.addEventListener('visibilitychange', this._onHide);
        window.addEventListener('pagehide', this._onHide);
      }
      await this._hostResume();
      this.unsubs.push(store.watchInbox(code, (docs) => docs.forEach((d) => this._hostHandleInbox(d))));
    }
  }

  // Invitado: combina sala + datos privados, esperando a que lleguen de la misma versión.
  _recompute() {
    const { state } = this;
    const room = this.latestRoom;
    if (!room || room.status === 'closed') return;
    if (room.status !== 'playing' || !room.pub) {
      state.pub = null;
      state.priv = null;
      return this.emit();
    }
    const priv = this.latestPriv;
    // La mano solo se reescribe cuando cambia; room.pv dice en qué versión cambió la mía por última vez.
    const need = (room.pv && room.pv[state.me.id]) || 0;
    const inSync = priv && priv.gid === room.gid && priv.v >= need;
    clearTimeout(this.holdTimer);
    if (inSync) {
      state.pub = room.pub;
      state.priv = priv;
      this.emit();
    } else {
      // El privado puede tardar un instante en llegar; si se demora, mostramos lo que haya.
      this.holdTimer = setTimeout(() => {
        state.pub = room.pub;
        state.priv = this.latestPriv;
        this.emit();
      }, 350);
    }
    this._measureGuest(room);
  }

  // Invitado: tiempo entre enviar una jugada y ver su resultado.
  _measureGuest(room) {
    if (!this.sentAt || !room.pub) return;
    if (room.pub.seq !== this.seqAtSend) {
      this.state.latency = Math.round(Date.now() - this.sentAt);
      this.sentAt = 0;
    }
  }

  // ---------- Anfitrión ----------
  async _hostResume() {
    const room = this.latestRoom || (await this.store.getRoom(this.state.code));
    if (!room || room.status !== 'playing') return;
    const secret = await this.store.getSecret(this.state.code);
    if (!secret) return;
    this.lastSeq = secret.lastSeq || {};
    this.gid = secret.gid || room.gid || 'g0';
    this._makeRunner(room.game, (secret.runner && secret.runner.state) || null, secret.runner && secret.runner.version);
    this.runner.start();
  }

  _makeRunner(game, existingState, version) {
    const onChange = (snap) => this._hostPublish(snap);
    if (existingState) this.runner = GameRunner.restore({ game, state: existingState, version, onChange });
    return this.runner;
  }

  async start() {
    const { state, store } = this;
    if (!state.isHost) return;
    const room = this.latestRoom || (await store.getRoom(state.code));
    const { min, max } = limitsFor(room.game);
    const members = state.members;
    if (members.length < min) throw new Error(`Hacen falta al menos ${min} jugadores.`);
    if (members.length > max) throw new Error(`Máximo ${max} jugadores.`);
    const players = members.map((m) => ({ id: m.id, name: m.name, bot: !!m.bot }));
    if (this.runner) this.runner.destroy();
    this.lastSeq = {};
    this.lastPrivJson = {};
    this.privVer = {};
    this.gid = Math.random().toString(36).slice(2, 10);
    this.runner = GameRunner.create({
      game: room.game, players, difficulty: room.settings.difficulty, settings: room.settings,
      onChange: (snap) => this._hostPublish(snap, players),
    });
    this.runner.start();
  }

  _hostPublish(snap, players) {
    const { state } = this;
    // Vista local inmediata (sin esperar a Firestore).
    state.pub = snap.pub;
    state.priv = snap.privs[state.me.id];
    state.room = { ...(state.room || {}), status: 'playing' };
    this.emit();
    // Solo se escriben las manos que CAMBIARON (antes se reescribían todas en cada jugada).
    const privates = {};
    for (const [pid, p] of Object.entries(snap.privs)) {
      const json = JSON.stringify(p);
      if (this.lastPrivJson[pid] === json) continue;
      this.lastPrivJson[pid] = json;
      this.privVer[pid] = snap.v;
      privates[pid] = { ...p, v: snap.v, gid: this.gid };
    }
    const room = { status: 'playing', pub: snap.pub, v: snap.v, gid: this.gid, pv: { ...this.privVer } };
    if (players) room.players = players;
    // Copia profunda AHORA: el estado vivo seguirá cambiando mientras se escribe.
    const prev = this.dirty;
    this.dirty = {
      room: JSON.parse(JSON.stringify(room)),
      // Si había un envío pendiente sin enviar, sus manos cambiadas también deben salir.
      privates: { ...(prev ? prev.privates : {}), ...JSON.parse(JSON.stringify(privates)) },
    };
    this.secretSnapshot = JSON.parse(JSON.stringify({ runner: this.runner.serialize(), lastSeq: this.lastSeq, gid: this.gid }));
    this._flush();
  }

  async _flush() {
    if (this.writing) return;
    this.writing = true;
    try {
      while (this.dirty) {
        const batch = this.dirty;
        this.dirty = null;
        const t0 = Date.now();
        try {
          await this.store.writeState(this.state.code, batch);
          this.state.latency = Date.now() - t0;
          if (this.state.error) this.state.error = null;
        } catch (e) {
          this.state.error = 'No se pudo guardar la partida: ' + (e.message || e);
          this.emit();
        }
      }
    } finally {
      this.writing = false;
    }
    this._scheduleSecret();
  }

  // La copia de respaldo del anfitrión se guarda aparte y sin prisa, para no frenar la partida.
  _scheduleSecret(now = false) {
    clearTimeout(this.secretTimer);
    const run = async () => {
      const snap = this.secretSnapshot;
      if (!snap) return;
      this.secretSnapshot = null;
      try { await this.store.writeSecret(this.state.code, snap); } catch (e) { /* se reintenta en la próxima jugada */ }
    };
    if (now) return run();
    this.secretTimer = setTimeout(run, 600);
  }

  _hostHandleInbox(d) {
    if (!this.runner || !d || !d.action) return;
    const last = this.lastSeq[d.uid] || 0;
    if (d.seq <= last) return;
    this.lastSeq[d.uid] = d.seq;
    this.runner.act(d.uid, d.action);
  }

  async setSettings(patch) {
    const settings = { ...(this.latestRoom ? this.latestRoom.settings : this.state.room.settings), ...patch };
    await this.store.updateRoom(this.state.code, { settings });
  }

  async addBot() {
    const { state, store } = this;
    const room = this.latestRoom;
    const { max } = limitsFor(room.game);
    if (state.members.length >= max) throw new Error('La sala está llena.');
    const id = 'bot-' + Math.random().toString(36).slice(2, 8);
    const name = pickBotName(state.members.map((m) => m.name));
    await store.setMember(state.code, id, { name, bot: true, joinedAt: Date.now() });
  }

  async removeMember(id) {
    await this.store.removeMember(this.state.code, id);
  }

  async backToLobby() {
    if (!this.state.isHost) return;
    if (this.runner) this.runner.destroy();
    this.runner = null;
    this.lastSeq = {};
    this.lastPrivJson = {};
    this.privVer = {};
    clearTimeout(this.secretTimer);
    this.state.pub = null;
    this.state.priv = null;
    await this.store.updateRoom(this.state.code, { status: 'lobby', pub: null, players: [], v: 0, gid: null, pv: null });
    // Los invitados que se hubieran ido durante la partida ya no cuentan: la lista de miembros manda.
  }

  // ---------- Todos ----------
  send(action) {
    if (this.state.isHost) {
      if (!this.runner) return { ok: false, error: 'La partida no ha empezado' };
      return this.runner.act(this.state.me.id, action);
    }
    this.mySeq = Math.max(this.mySeq + 1, Date.now());
    this.sentAt = Date.now();
    this.seqAtSend = this.latestRoom && this.latestRoom.pub ? this.latestRoom.pub.seq : null;
    this.store.sendInbox(this.state.code, this.state.me.id, { uid: this.state.me.id, seq: this.mySeq, action });
    return { ok: true, pending: true };
  }

  // Mide cuánto tarda en ir un cambio hasta el servidor y volver a nosotros (ida y vuelta real, en ms).
  ping() {
    const { state, store } = this;
    const mine = state.members.find((m) => m.id === state.me.id);
    const data = { name: state.me.name, bot: false, joinedAt: mine ? mine.joinedAt : Date.now() };
    return new Promise((resolve) => {
      const token = 'p' + Date.now() + Math.random().toString(36).slice(2, 5);
      this._pingWait = { token, t: Date.now(), resolve };
      store.setMember(state.code, state.me.id, { ...data, ping: token }).catch(() => resolve(null));
      setTimeout(() => { if (this._pingWait && this._pingWait.token === token) { this._pingWait = null; resolve(null); } }, 8000);
    });
  }

  sendChat(msg) {
    const text = String(msg.text || '').slice(0, 200);
    return this.store.sendChat(this.state.code, {
      uid: this.state.me.id, name: this.state.me.name, kind: msg.kind || 'text', text,
      target: msg.target == null ? null : msg.target, ts: Date.now(),
    });
  }

  async leave() {
    const { state, store } = this;
    try {
      if (state.isHost) await store.updateRoom(state.code, { status: 'closed' });
      else if (state.room && state.room.status === 'lobby') await store.removeMember(state.code, state.me.id);
    } catch (e) { /* sin conexión: da igual */ }
    this.destroy();
  }

  destroy() {
    for (const u of this.unsubs) try { u(); } catch (e) { /* noop */ }
    this.unsubs = [];
    clearTimeout(this.holdTimer);
    if (this._onHide) { document.removeEventListener('visibilitychange', this._onHide); window.removeEventListener('pagehide', this._onHide); }
    if (this.secretSnapshot && this.runner) this._scheduleSecret(true);
    clearTimeout(this.secretTimer);
    if (this.runner) this.runner.destroy();
    this.listeners.clear();
    this.chatListeners.clear();
  }
}
