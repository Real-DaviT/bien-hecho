// Pega aquí la configuración de TU proyecto de Firebase (Consola de Firebase > Configuración del proyecto >
// Tus apps > Web). No es un secreto: la seguridad la dan las reglas de Firestore (firestore.rules).
// Mientras tenga "PEGA_AQUI", el solitario y las prácticas con bots funcionan; las salas en línea no.

export const firebaseConfig = {
  apiKey: 'AIzaSyA5ZoYb1Id3u6MVo7GMWLf_FT3RygXte3k',
  authDomain: 'waos-hecho.firebaseapp.com',
  projectId: 'waos-hecho',
  storageBucket: 'waos-hecho.firebasestorage.app',
  messagingSenderId: '344930039478',
  appId: '1:344930039478:web:582996f39cc32689e95817',
  databaseURL: 'https://waos-hecho-default-rtdb.firebaseio.com/',
};

export function isConfigured() {
  return !!firebaseConfig.apiKey && !String(firebaseConfig.apiKey).startsWith('PEGA') && !String(firebaseConfig.projectId).startsWith('PEGA');
}
