// Camada de nuvem: login + sincronização (Firebase). Cada usuário só enxerga os próprios dados.
import * as F from './firebase.js';
import { firebaseConfig } from './firebase-config.js';

const configured = !!firebaseConfig && !String(firebaseConfig.apiKey || '').startsWith('COLE');
let app, auth, db, unsub = null, uid = null;

if (configured) {
  app = F.initializeApp(firebaseConfig);
  auth = F.getAuth(app);
  try {
    // cache no aparelho: funciona sem internet e sincroniza quando o sinal voltar
    db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  } catch (e) {
    db = F.initializeFirestore(app, {});
  }
}

const need = () => { if (!configured) { const e = new Error('not-configured'); e.code = 'app/not-configured'; throw e; } };
const col = () => F.collection(db, 'users', uid, 'contatos');

export const cloud = {
  configured,
  onAuth(cb) {
    if (!configured) { cb(null); return; }
    F.onAuthStateChanged(auth, u => { uid = u ? u.uid : null; cb(u ? { uid: u.uid, email: u.email } : null); });
  },
  signIn(email, pw) { need(); return F.signInWithEmailAndPassword(auth, email, pw); },
  signUp(email, pw) { need(); return F.createUserWithEmailAndPassword(auth, email, pw); },
  reset(email) { need(); return F.sendPasswordResetEmail(auth, email); },
  logout() { this.stop(); return F.signOut(auth); },
  listen(cb, onErr) {
    this.stop();
    if (!uid) return;
    unsub = F.onSnapshot(col(), { includeMetadataChanges: true }, snap => {
      cb(snap.docs.map(d => d.data()), { pending: snap.metadata.hasPendingWrites, fromCache: snap.metadata.fromCache });
    }, err => onErr && onErr(err));
  },
  stop() { if (unsub) { unsub(); unsub = null; } },
  // Não esperamos a resposta do servidor: o app grava local na hora e a nuvem atualiza quando houver sinal.
  put(c) { return F.setDoc(F.doc(db, 'users', uid, 'contatos', c.id), JSON.parse(JSON.stringify(c))); },
  del(id) { return F.deleteDoc(F.doc(db, 'users', uid, 'contatos', id)); }
};
