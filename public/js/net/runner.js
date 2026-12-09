// GameRunner: quien tiene el estado COMPLETO de una partida (manos, mazo, identidades).
// Vive en el navegador del anfitrión (o del único jugador en modo local).
// Aplica acciones, mueve a los bots y entrega "snapshots" (vista pública + vista privada de cada humano).

import { applyMC, createMC, privateMC, publicMC } from '../engine/mc.js';
import { applyMS, createMS, privateMS, publicMS } from '../engine/ms.js';
import { chooseAction } from '../engine/bots.js';
import { defaultRng } from '../engine/rng.js';

const ENGINES = {
  mc: { create: createMC, apply: (s, pid, a, rng) => applyMC(s, pid, a, rng), pub: publicMC, priv: privateMC },
  ms: { create: createMS, apply: (s, pid, a, rng) => applyMS(s, pid, a, rng), pub: publicMS, priv: privateMS },
};

// Ajustable (las pruebas lo ponen a [0,0] para ir rápido).
export const config = { botDelay: [1100, 1900] };

export class GameRunner {
  constructor({ game, state, version = 1, rng = defaultRng, botDelay = config.botDelay, onChange }) {
    this.game = game;
    this.state = state;
    this.version = version;
    this.rng = rng;
    this.botDelay = botDelay;
    this.onChange = onChange || (() => {});
    this.timer = null;
    this.destroyed = false;
  }

  static create({ game, players, difficulty, settings, ...rest }) {
    const state = ENGINES[game].create({ players, difficulty, settings }, rest.rng || defaultRng);
    return new GameRunner({ game, state, ...rest });
  }

  static restore({ game, state, version, ...rest }) {
    return new GameRunner({ game, state, version, ...rest });
  }

  get engine() {
    return ENGINES[this.game];
  }

  get turnPid() {
    return this.state.status === 'playing' ? this.state.order[this.state.turn] : null;
  }

  isBot(pid) {
    const p = this.state.players.find((x) => x.id === pid);
    return !!(p && p.bot);
  }

  snapshot() {
    const privs = {};
    for (const p of this.state.players) {
      if (!p.bot) privs[p.id] = this.engine.priv(this.state, p.id);
    }
    return { v: this.version, pub: this.engine.pub(this.state), privs };
  }

  start() {
    this.onChange(this.snapshot());
    this.scheduleBot();
  }

  act(pid, action) {
    if (this.destroyed) return { ok: false, error: 'cerrado' };
    const res = this.engine.apply(this.state, pid, action, this.rng);
    if (res.ok) {
      this.version += 1;
      this.onChange(this.snapshot());
      this.scheduleBot();
    }
    return res;
  }

  scheduleBot() {
    clearTimeout(this.timer);
    if (this.destroyed || this.state.status !== 'playing') return;
    const pid = this.turnPid;
    if (!pid || !this.isBot(pid)) return;
    const [lo, hi] = this.botDelay;
    const delay = lo + this.rng() * (hi - lo);
    this.timer = setTimeout(() => {
      if (this.destroyed || this.turnPid !== pid) return;
      const action = chooseAction(this.state, pid, this.rng);
      if (action) this.act(pid, action);
    }, delay);
  }

  serialize() {
    return { state: this.state, version: this.version };
  }

  destroy() {
    this.destroyed = true;
    clearTimeout(this.timer);
  }
}
