// Almacén real sobre Firebase (Auth anónima + Firestore). Se carga solo si hay configuración.
//
// Estructura en Firestore:
//   rooms/{code}                 sala: ajustes, estado público (pub), versión (v)
//   rooms/{code}/members/{uid}   quién está en la sala (también bots)
//   rooms/{code}/private/{uid}   mano e identidad de cada jugador (solo la lee su dueño)
//   rooms/{code}/secret/host     copia completa de la partida (solo el anfitrión) para poder reanudar
//   rooms/{code}/inbox/{uid}     última acción pedida por cada jugador (la procesa el anfitrión)
//   rooms/{code}/chat/{id}       mensajes en vivo

const V = '10.14.1';
const APP = `https://www.gstatic.com/firebasejs/${V}/firebase-app.js`;
const AUTH = `https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`;
const FS = `https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`;

const DAY = 24 * 60 * 60 * 1000;

export async function createFirebaseStore(config) {
  const [{ initializeApp }, authMod, fs] = await Promise.all([import(APP), import(AUTH), import(FS)]);
  const { getAuth, signInAnonymously, onAuthStateChanged } = authMod;
  const {
    initializeFirestore, doc, getDoc, setDoc, updateDoc, onSnapshot, collection, addDoc, deleteDoc,
    getDocs, query, orderBy, limit, writeBatch, Timestamp,
  } = fs;

  const app = initializeApp(config);
  const auth = getAuth(app);
  // Detecta solo si la red (wifi de casa, datos móviles, antivirus, proxy) bloquea la conexión rápida
  // y cambia a "long polling". Sin esto, esas redes pueden tardar muchos segundos en cada actualización.
  const db = initializeFirestore(app, { experimentalAutoDetectLongPolling: true, ignoreUndefinedProperties: true });

  if (auth.authStateReady) await auth.authStateReady();
  else await new Promise((res) => { const off = onAuthStateChanged(auth, () => { off(); res(); }); });
  if (!auth.currentUser) await signInAnonymously(auth);
  const uid = auth.currentUser.uid;

  const clean = (o) => JSON.parse(JSON.stringify(o)); // Firestore no admite "undefined"
  const expire = () => ({ expireAt: Timestamp.fromMillis(Date.now() + 3 * DAY) }); // para la política TTL opcional
  const roomRef = (code) => doc(db, 'rooms', code);
  let warmUnsub = null;

  return {
    uid,

    async createRoom(code, data) {
      // Si la sala ya existe, la regla de "update" lo rechaza (otro anfitrión) y lanzamos error.
      await setDoc(roomRef(code), { ...clean(data), ...expire() });
    },
    async getRoom(code) {
      const s = await getDoc(roomRef(code));
      return s.exists() ? s.data() : null;
    },
    async updateRoom(code, patch) {
      await updateDoc(roomRef(code), clean(patch));
    },
    watchRoom(code, cb) {
      return onSnapshot(roomRef(code), (s) => cb(s.exists() ? s.data() : null));
    },

    async setMember(code, id, data) {
      await setDoc(doc(db, 'rooms', code, 'members', id), { ...clean(data), ...expire() });
    },
    async removeMember(code, id) {
      await deleteDoc(doc(db, 'rooms', code, 'members', id));
    },
    watchMembers(code, cb) {
      return onSnapshot(collection(db, 'rooms', code, 'members'), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))));
    },

    // Lo que ven los jugadores: sala + manos que cambiaron, en una sola escritura atómica.
    async writeState(code, { room, privates }) {
      const batch = writeBatch(db);
      if (room) batch.update(roomRef(code), clean(room));
      for (const [id, data] of Object.entries(privates || {})) {
        batch.set(doc(db, 'rooms', code, 'private', id), { ...clean(data), ...expire() });
      }
      await batch.commit();
    },
    // Copia completa para que el anfitrión pueda reanudar. Va aparte para no retrasar la jugada.
    async writeSecret(code, secret) {
      await setDoc(doc(db, 'rooms', code, 'secret', 'host'), { json: JSON.stringify(secret), ...expire() });
    },
    // Cuántos miembros hay ahora (lectura única, sin abrir un listener).
    async countMembers(code) {
      const s = await getDocs(collection(db, 'rooms', code, 'members'));
      return s.size;
    },
    // Abre la conexión y despierta la red antes de que el jugador pulse nada.
    // Una escucha mínima y permanente abre el canal de tiempo real ya, no al crear/unirse (ahorra 1-2 s).
    async warm() {
      if (warmUnsub) return;
      await new Promise((res) => {
        warmUnsub = onSnapshot(doc(db, 'rooms', '_warm'), () => res(), () => res());
        setTimeout(res, 4000);
      });
    },
    async getSecret(code) {
      const s = await getDoc(doc(db, 'rooms', code, 'secret', 'host'));
      return s.exists() ? JSON.parse(s.data().json) : null;
    },
    watchPrivate(code, id, cb) {
      return onSnapshot(doc(db, 'rooms', code, 'private', id), (s) => cb(s.exists() ? s.data() : null));
    },

    async sendInbox(code, id, payload) {
      await setDoc(doc(db, 'rooms', code, 'inbox', id), { ...clean(payload), ...expire() });
    },
    watchInbox(code, cb) {
      return onSnapshot(collection(db, 'rooms', code, 'inbox'), (s) => {
        const changed = s.docChanges().filter((c) => c.type !== 'removed').map((c) => ({ id: c.doc.id, ...c.doc.data() }));
        if (changed.length) cb(changed);
      });
    },

    async sendChat(code, msg) {
      await addDoc(collection(db, 'rooms', code, 'chat'), { ...clean(msg), ...expire() });
    },
    watchChat(code, cb) {
      const q = query(collection(db, 'rooms', code, 'chat'), orderBy('ts', 'desc'), limit(40));
      let first = true;
      return onSnapshot(q, (s) => {
        if (first) {
          first = false;
          cb({ initial: true, msgs: s.docs.map((d) => d.data()).reverse() });
          return;
        }
        const added = s.docChanges().filter((c) => c.type === 'added').map((c) => c.doc.data());
        if (added.length) cb({ initial: false, msgs: added.sort((a, b) => a.ts - b.ts) });
      });
    },
  };
}
