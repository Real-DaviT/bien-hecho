// Almacén "turbo" sobre Firebase Realtime Database (Auth anónima + RTDB).
// Misma interfaz que firebaseStore.js, pero con una conexión WebSocket permanente: los cambios llegan
// a todos los jugadores en decenas de milisegundos, sin pasar por consultas ni "commits" como en Firestore.
//
// Estructura en la base de datos:
//   rooms/{code}/room            sala: ajustes, estado público (pub, como texto JSON), versión (v)
//   rooms/{code}/members/{uid}   quién está en la sala (también bots)
//   rooms/{code}/private/{uid}   mano e identidad de cada jugador (solo la lee su dueño)
//   rooms/{code}/secret          copia completa de la partida (solo el anfitrión) para poder reanudar
//   rooms/{code}/inbox/{uid}     última acción pedida por cada jugador (la procesa el anfitrión)
//   rooms/{code}/chat/{id}       mensajes en vivo
//
// Nota: Realtime Database elimina los valores null y convierte arrays con huecos en objetos, así que
// todo lo que tiene arrays (pub, players, manos, acciones) se guarda como texto JSON. Es seguro y pequeño.

const V = '10.14.1';
const APP = `https://www.gstatic.com/firebasejs/${V}/firebase-app.js`;
const AUTH = `https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`;
const DB = `https://www.gstatic.com/firebasejs/${V}/firebase-database.js`;

const json = (o) => JSON.stringify(o === undefined ? null : o);
const parse = (s) => (typeof s === 'string' ? JSON.parse(s) : s);

// Convierte un documento de sala "lógico" (con pub/players como objetos) al formato guardado, y al revés.
function packRoom(r) {
  const out = {};
  for (const [k, v] of Object.entries(r)) {
    if (v === undefined) continue;
    if (k === 'pub' || k === 'players') out[k] = v === null ? null : json(v);
    else out[k] = v;
  }
  return out;
}
function unpackRoom(r) {
  if (!r) return null;
  const out = { ...r };
  out.pub = r.pub ? parse(r.pub) : null;
  out.players = r.players ? parse(r.players) : [];
  out.settings = r.settings || {};
  return out;
}

// `sdk` se puede inyectar para las pruebas automáticas (un RTDB falso en memoria).
export async function createRtdbStore(config, sdk) {
  let m = sdk;
  let uid;
  if (!m) {
    const [{ initializeApp }, authMod, dbMod] = await Promise.all([import(APP), import(AUTH), import(DB)]);
    const { getAuth, signInAnonymously, onAuthStateChanged } = authMod;
    const app = initializeApp(config);
    const auth = getAuth(app);
    if (auth.authStateReady) await auth.authStateReady();
    else await new Promise((res) => { const off = onAuthStateChanged(auth, () => { off(); res(); }); });
    if (!auth.currentUser) await signInAnonymously(auth);
    uid = auth.currentUser.uid;
    m = { ...dbMod, db: dbMod.getDatabase(app) };
  } else {
    uid = m.uid;
  }
  return buildRtdbStore(m, uid);
}

// Parte síncrona: recibe el SDK ya cargado (real o falso) y devuelve el almacén.
export function buildRtdbStore(m, uid) {
  const { db, ref, set, update, get, remove, push, onValue, onChildAdded, onChildChanged, query, limitToLast } = m;

  const R = (code, ...p) => ref(db, ['rooms', code, ...p].join('/'));
  const val = (snap) => (snap.exists() ? snap.val() : null);

  return {
    uid,

    async createRoom(code, data) {
      // Si el código ya lo usa otro anfitrión, las reglas rechazan la escritura y lanzamos error.
      await set(R(code, 'room'), packRoom(data));
    },
    async getRoom(code) {
      return unpackRoom(val(await get(R(code, 'room'))));
    },
    async updateRoom(code, patch) {
      await update(R(code, 'room'), packRoom(patch));
    },
    watchRoom(code, cb) {
      return onValue(R(code, 'room'), (s) => cb(unpackRoom(val(s))));
    },

    async setMember(code, id, data) {
      await set(R(code, 'members', id), JSON.parse(JSON.stringify(data)));
    },
    async removeMember(code, id) {
      await remove(R(code, 'members', id));
    },
    watchMembers(code, cb) {
      return onValue(R(code, 'members'), (s) => {
        const list = [];
        s.forEach((c) => { list.push({ id: c.key, ...c.val() }); });
        cb(list);
      });
    },

    // Sala + manos que cambiaron: UNA sola escritura atómica en varias rutas a la vez.
    async writeState(code, { room, privates }) {
      const updates = {};
      for (const [k, v] of Object.entries(packRoom(room || {}))) updates[`rooms/${code}/room/${k}`] = v;
      for (const [id, data] of Object.entries(privates || {})) updates[`rooms/${code}/private/${id}`] = { json: json(data) };
      await update(ref(db), updates);
    },
    async writeSecret(code, secret) {
      await set(R(code, 'secret'), { json: json(secret) });
    },
    async countMembers(code) {
      return (await get(R(code, 'members'))).size;
    },
    // Abre el WebSocket antes de que el jugador pulse nada.
    async warm() {
      try { await get(R('_warm', 'room')); } catch (e) { /* solo calienta */ }
    },
    async getSecret(code) {
      const s = val(await get(R(code, 'secret')));
      return s ? parse(s.json) : null;
    },
    watchPrivate(code, id, cb) {
      return onValue(R(code, 'private', id), (s) => {
        const v = val(s);
        cb(v ? parse(v.json) : null);
      });
    },

    async sendInbox(code, id, payload) {
      await set(R(code, 'inbox', id), { uid: payload.uid, seq: payload.seq, action: json(payload.action) });
    },
    watchInbox(code, cb) {
      const handle = (c) => {
        const v = c.val();
        if (v && v.action) cb([{ id: c.key, uid: v.uid, seq: v.seq, action: parse(v.action) }]);
      };
      const a = onChildAdded(R(code, 'inbox'), handle);
      const b = onChildChanged(R(code, 'inbox'), handle);
      return () => { try { a(); } catch (e) { /* noop */ } try { b(); } catch (e) { /* noop */ } };
    },

    async sendChat(code, msg) {
      await push(R(code, 'chat'), { ...JSON.parse(JSON.stringify(msg)), target: msg.target == null ? '' : msg.target });
    },
    watchChat(code, cb) {
      // Las claves de push() ya van en orden cronológico, así que no hace falta índice.
      const q = query(R(code, 'chat'), limitToLast(40));
      const seen = new Set();
      let off = () => {};
      let stopped = false;
      const fix = (v) => ({ ...v, target: v.target === '' || v.target === undefined ? null : v.target });
      get(q).then((snap) => {
        if (stopped) return;
        const msgs = [];
        snap.forEach((c) => { seen.add(c.key); msgs.push(fix(c.val())); });
        cb({ initial: true, msgs });
        off = onChildAdded(q, (c) => {
          if (seen.has(c.key)) return;
          seen.add(c.key);
          cb({ initial: false, msgs: [fix(c.val())] });
        });
      }).catch(() => {});
      return () => { stopped = true; try { off(); } catch (e) { /* noop */ } };
    },
  };
}
