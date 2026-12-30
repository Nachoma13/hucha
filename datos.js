// Conexión con Firebase: entrar, leer y guardar.
import * as F from './firebase.js';
import {firebaseConfig} from './config.js';

export const configurada = !Object.values(firebaseConfig).some(v => String(v).includes('PEGAR_AQUI'));
let auth, db, avisar = () => {};
if (configurada) {
  const app = F.initializeApp(firebaseConfig);
  auth = F.initializeAuth(app, {persistence: [F.indexedDBLocalPersistence, F.browserLocalPersistence]});
  db = F.initializeFirestore(app, {localCache: F.persistentLocalCache()});
  if (firebaseConfig.emulador) {
    F.connectAuthEmulator(auth, 'http://127.0.0.1:9099', {disableWarnings: true});
    F.connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
}
export const alFallar = f => { avisar = f; };
export const sesion = f => F.onAuthStateChanged(auth, f);
export const entrar = (c, p) => F.signInWithEmailAndPassword(auth, c, p);
export const olvido = c => F.sendPasswordResetEmail(auth, c);
export const salir = () => F.signOut(auth);

// Sin conexión, Firebase guarda el cambio en el móvil y lo envía después;
// por eso no se espera a que el servidor conteste.
const lanzar = p => { p.catch(e => avisar(e)); return Promise.resolve(); };
export const coleccion = n => ({
  doc: id => {
    const r = F.doc(db, n, id);
    return {
      set: v => lanzar(F.setDoc(r, v)),
      update: v => lanzar(F.setDoc(r, v, {merge: true})),
      delete: () => lanzar(F.deleteDoc(r)),
      deleteYa: () => F.deleteDoc(r)
    };
  },
  onSnapshot: (ok, mal) => F.onSnapshot(F.collection(db, n), {includeMetadataChanges: true},
    s => ok({docs: s.docs, metadata: {fromCache: s.metadata.fromCache && s.empty}}), mal)
});
export const documento = (n, id, ok) => F.onSnapshot(F.doc(db, n, id), {includeMetadataChanges: true},
  s => { if (s.exists() || !s.metadata.fromCache) ok(s.data()); }, () => {});
