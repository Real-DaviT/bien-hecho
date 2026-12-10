// RTDB falso en memoria con la misma API que "firebase/database" (solo lo que usa rtdbStore.js).
// Imita las rarezas reales: se descartan los null, los arrays vacíos desaparecen y un array con huecos
// vuelve como objeto. Así las pruebas detectan si guardamos algo que Realtime Database estropearía.

const clone = (x) => JSON.parse(JSON.stringify(x));

// Normaliza como lo hace RTDB al guardar.
function norm(v) {
  if (v === null || v === undefined) return null;
  if (Array.isArray(v)) {
    const o = {};
    v.forEach((x, i) => { const n = norm(x); if (n !== null) o[i] = n; });
    return Object.keys(o).length ? o : null;
  }
  if (typeof v === 'object') {
    const o = {};
    for (const [k, x] of Object.entries(v)) { const n = norm(x); if (n !== null) o[k] = n; }
    return Object.keys(o).length ? o : null;
  }
  return v;
}
// Al leer, un objeto con claves 0..n-1 consecutivas vuelve como array (como en el SDK real).
function denorm(v) {
  if (v === null || typeof v !== 'object') return v;
  const keys = Object.keys(v);
  const out = {};
  for (const k of keys) out[k] = denorm(v[k]);
  if (keys.length && keys.every((k, i) => String(i) === k)) return keys.map((k) => out[k]);
  return out;
}

class Snap {
  constructor(key, value) { this.key = key; this._v = value; this.size = value && typeof value === 'object' ? Object.keys(value).length : 0; }
  exists() { return this._v !== null && this._v !== undefined; }
  val() { return this._v === undefined ? null : denorm(clone(this._v)); }
  forEach(fn) { for (const [k, v] of Object.entries(this._v || {})) if (fn(new Snap(k, v))) return true; return false; }
}

export class FakeRTDB {
  constructor() { this.root = {}; this.listeners = new Set(); this.pushN = 0; this.log = { writes: 0 }; }

  _get(path) {
    let cur = this.root;
    for (const p of path.split('/').filter(Boolean)) { if (cur == null || typeof cur !== 'object') return null; cur = cur[p]; }
    return cur === undefined ? null : cur;
  }
  _put(path, value) {
    const parts = path.split('/').filter(Boolean);
    let cur = this.root;
    for (let i = 0; i < parts.length - 1; i++) {
      if (cur[parts[i]] == null || typeof cur[parts[i]] !== 'object') cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    const last = parts[parts.length - 1];
    const n = norm(clone(value));
    if (n === null) delete cur[last]; else cur[last] = n;
    // limpiar padres vacíos
    for (let i = parts.length - 1; i > 0; i--) {
      const parent = this._get(parts.slice(0, i).join('/'));
      if (parent && typeof parent === 'object' && !Object.keys(parent).length) {
        const gp = this._get(parts.slice(0, i - 1).join('/')) || this.root;
        delete gp[parts[i - 1]];
      } else break;
    }
  }

  _snapshotAll() { return new Map([...this.listeners].map((l) => [l, JSON.stringify(this._get(l.path))])); }
  _apply(fn) {
    const before = this._snapshotAll();
    fn();
    this.log.writes++;
    for (const l of [...this.listeners]) {
      const was = before.get(l);
      const now = JSON.stringify(this._get(l.path));
      if (was !== now) queueMicrotask(() => l.fire(was === undefined ? null : JSON.parse(was), JSON.parse(now)));
    }
  }

  sdkFor(uid) {
    const db = this;
    const ref = (_db, path) => ({ path: (path || '').split('/').filter(Boolean).join('/') });
    const mk = (path, extra = {}) => ({ path, ...extra });
    return {
      uid,
      db: {},
      ref,
      async set(r, value) { db._apply(() => db._put(r.path, value)); },
      async update(r, obj) {
        db._apply(() => {
          for (const [k, v] of Object.entries(obj)) {
            const p = [r.path, k].filter(Boolean).join('/');
            db._put(p, v);
          }
        });
      },
      async remove(r) { db._apply(() => db._put(r.path, null)); },
      async get(r) {
        let v = db._get(r.path);
        if (r.limit && v) { const ks = Object.keys(v).sort().slice(-r.limit); v = Object.fromEntries(ks.map((k) => [k, v[k]])); }
        return new Snap(r.path.split('/').pop(), v);
      },
      // Como el real: push(ref, valor) escribe el valor y devuelve una promesa con la referencia nueva.
      push(r, value) {
        const id = '-N' + String(++db.pushN).padStart(6, '0');
        const child = { path: r.path + '/' + id, key: id };
        const done = value === undefined ? Promise.resolve() : (db._apply(() => db._put(child.path, value)), Promise.resolve());
        return Object.assign(done.then(() => child), child);
      },
      query: (r, ...mods) => Object.assign(mk(r.path), ...mods),
      limitToLast: (n) => ({ limit: n }),
      onValue(r, cb) {
        const l = { path: r.path, fire: (_o, n) => cb(new Snap(r.path.split('/').pop(), n)) };
        db.listeners.add(l);
        queueMicrotask(() => { if (db.listeners.has(l)) cb(new Snap(r.path.split('/').pop(), db._get(r.path))); });
        return () => db.listeners.delete(l);
      },
      onChildAdded(r, cb) { return db._child(r, cb, 'added'); },
      onChildChanged(r, cb) { return db._child(r, cb, 'changed'); },
    };
  }

  _child(r, cb, kind) {
    const known = new Set();
    const emit = (cur) => {
      let entries = Object.entries(cur || {});
      if (r.limit) entries = entries.sort(([a], [b]) => (a < b ? -1 : 1)).slice(-r.limit);
      return entries;
    };
    const l = {
      path: r.path,
      fire: (old, cur) => {
        for (const [k, v] of emit(cur)) {
          const was = old && old[k];
          if (kind === 'added' && !known.has(k)) { known.add(k); cb(new Snap(k, v)); }
          else if (kind === 'changed' && known.has(k) && JSON.stringify(was) !== JSON.stringify(v)) cb(new Snap(k, v));
          else if (kind === 'changed') known.add(k);
        }
      },
    };
    this.listeners.add(l);
    queueMicrotask(() => {
      if (!this.listeners.has(l)) return;
      for (const [k, v] of emit(this._get(r.path))) { known.add(k); if (kind === 'added') cb(new Snap(k, v)); }
    });
    return () => this.listeners.delete(l);
  }
}
