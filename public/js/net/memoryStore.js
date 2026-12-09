// Almacén en memoria con la misma interfaz que el de Firebase.
// Sirve para las pruebas automáticas del protocolo de salas (varios "usuarios" en un solo proceso).

export class MemoryDB {
  constructor() {
    this.docs = new Map(); // ruta -> datos
    this.watchers = new Set(); // {prefix, exact, fn}
  }

  client(uid) {
    return new MemoryStore(this, uid);
  }

  _get(path) {
    const v = this.docs.get(path);
    return v === undefined ? null : JSON.parse(JSON.stringify(v));
  }

  _set(path, data) {
    this.docs.set(path, JSON.parse(JSON.stringify(data)));
    this._notify(path);
  }

  _notify(path) {
    for (const w of [...this.watchers]) {
      if (w.exact === path || (w.prefix && path.startsWith(w.prefix))) {
        queueMicrotask(() => w.fn(path));
      }
    }
  }

  _watch(w) {
    this.watchers.add(w);
    return () => this.watchers.delete(w);
  }
}

export class MemoryStore {
  constructor(db, uid) {
    this.db = db;
    this.uid = uid;
    this._seq = 0;
  }

  async createRoom(code, data) {
    const path = `rooms/${code}`;
    if (this.db.docs.has(path)) throw new Error('exists');
    this.db._set(path, data);
  }
  async getRoom(code) {
    return this.db._get(`rooms/${code}`);
  }
  async updateRoom(code, patch) {
    const path = `rooms/${code}`;
    const cur = this.db._get(path);
    if (!cur) throw new Error('not-found');
    this.db._set(path, { ...cur, ...patch });
  }
  watchRoom(code, cb) {
    const path = `rooms/${code}`;
    const fire = () => cb(this.db._get(path));
    queueMicrotask(fire);
    return this.db._watch({ exact: path, fn: fire });
  }

  async setMember(code, uid, data) {
    this.db._set(`rooms/${code}/members/${uid}`, data);
  }
  async removeMember(code, uid) {
    const path = `rooms/${code}/members/${uid}`;
    this.db.docs.delete(path);
    this.db._notify(path);
  }
  watchMembers(code, cb) {
    const prefix = `rooms/${code}/members/`;
    const fire = () => {
      const out = [];
      for (const [p, v] of this.db.docs) if (p.startsWith(prefix)) out.push({ id: p.slice(prefix.length), ...JSON.parse(JSON.stringify(v)) });
      cb(out);
    };
    queueMicrotask(fire);
    return this.db._watch({ prefix, fn: fire });
  }

  // Escritura atómica del anfitrión: sala + privados + secreto.
  async writeState(code, { room, privates }) {
    // Primero las manos y luego la sala: así una sala nueva nunca llega antes que su mano privada.
    for (const [uid, data] of Object.entries(privates || {})) this.db._set(`rooms/${code}/private/${uid}`, data);
    if (room) await this.updateRoom(code, room);
  }
  async writeSecret(code, secret) {
    this.db._set(`rooms/${code}/secret/host`, { json: JSON.stringify(secret) });
  }
  async countMembers(code) {
    const prefix = `rooms/${code}/members/`;
    let n = 0;
    for (const k of this.db.docs.keys()) if (k.startsWith(prefix)) n++;
    return n;
  }
  async warm() {}
  async getSecret(code) {
    const d = this.db._get(`rooms/${code}/secret/host`);
    return d ? JSON.parse(d.json) : null;
  }
  watchPrivate(code, uid, cb) {
    const path = `rooms/${code}/private/${uid}`;
    const fire = () => cb(this.db._get(path));
    queueMicrotask(fire);
    return this.db._watch({ exact: path, fn: fire });
  }

  async sendInbox(code, uid, payload) {
    this.db._set(`rooms/${code}/inbox/${uid}`, payload);
  }
  watchInbox(code, cb) {
    const prefix = `rooms/${code}/inbox/`;
    const seen = new Map();
    const fire = (path) => {
      const changed = [];
      const consider = (p) => {
        const v = this.db._get(p);
        if (!v) return;
        const sig = JSON.stringify(v);
        if (seen.get(p) !== sig) {
          seen.set(p, sig);
          changed.push({ id: p.slice(prefix.length), ...v });
        }
      };
      if (path) consider(path);
      else for (const p of this.db.docs.keys()) if (p.startsWith(prefix)) consider(p);
      if (changed.length) cb(changed);
    };
    queueMicrotask(() => fire(null));
    return this.db._watch({ prefix, fn: fire });
  }

  async sendChat(code, msg) {
    this._seq += 1;
    const id = `${String(msg.ts).padStart(15, '0')}-${this.uid}-${this._seq}`;
    this.db._set(`rooms/${code}/chat/${id}`, msg);
  }
  watchChat(code, cb) {
    const prefix = `rooms/${code}/chat/`;
    const seen = new Set();
    const initial = [];
    for (const [p, v] of this.db.docs) if (p.startsWith(prefix)) { seen.add(p); initial.push(JSON.parse(JSON.stringify(v))); }
    initial.sort((a, b) => a.ts - b.ts);
    queueMicrotask(() => cb({ initial: true, msgs: initial }));
    return this.db._watch({
      prefix,
      fn: (path) => {
        if (seen.has(path)) return;
        seen.add(path);
        const v = this.db._get(path);
        if (v) cb({ initial: false, msgs: [v] });
      },
    });
  }
}
