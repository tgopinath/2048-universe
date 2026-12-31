'use client';
/* ---------- Sign in with Google (Baniantree account) ----------
   The player signs into the same Baniantree account the games site uses
   (Firebase project gopinath-apps, Firestore bt_players/{uid}). Progress is kept
   in games["2048"].save, the same slot the games site fills when 2048 runs there,
   so it follows the player between the website, the Android app and the games site.
   Web: Google popup. Android app: native Google account picker, then the token is
   handed to the web SDK. Firebase loads only when needed. */
import { useEffect, useState } from 'react';
import { isNative, platform } from './platform';
import { getData, setAfterPersist, update } from './store';
import { mergeSnapshot, snapshot, type Snap } from './baniantree';

// Public web config (not a secret) — same app as games.baniantreee.com.
const firebaseConfig = {
  apiKey: 'AIzaSyAAfa2HyBS5G2Jduael4xCK-Dx2QNncWms',
  authDomain: 'gopinath-apps.firebaseapp.com',
  projectId: 'gopinath-apps',
  storageBucket: 'gopinath-apps.firebasestorage.app',
  messagingSenderId: '649205795156',
  appId: '1:649205795156:web:4c862128a89af5e98ae0c1',
};
const COLLECTION = 'bt_players';
const SLUG = '2048';

export interface Account { uid: string; name: string | null; email: string | null; photo: string | null }
type State = { ready: boolean; account: Account | null; syncing: boolean; syncedAt: number | null; error: string | null };

let state: State = { ready: false, account: null, syncing: false, syncedAt: null, error: null };
const listeners = new Set<() => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; listeners.forEach((l) => l()); };

type Fb = { auth: import('firebase/auth').Auth; db: import('firebase/firestore').Firestore; A: typeof import('firebase/auth'); F: typeof import('firebase/firestore') };
let fbP: Promise<Fb> | null = null;
function fb(): Promise<Fb> {
  fbP ??= (async () => {
    const [{ initializeApp, getApps }, A, F] = await Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/firestore')]);
    const app = getApps()[0] ?? initializeApp(firebaseConfig);
    // indexedDB persistence keeps the player signed in across app restarts (also in the Android WebView)
    const auth = A.initializeAuth(app, {
      persistence: [A.indexedDBLocalPersistence, A.browserLocalPersistence],
      // the web popup needs this; the Android app signs in natively instead
      ...(isNative() ? {} : { popupRedirectResolver: A.browserPopupRedirectResolver }),
    });
    return { auth, db: F.getFirestore(app), A, F };
  })();
  return fbP;
}

/* ---- cloud save ---- */
type Doc = { xp?: number; coins?: number; got?: string[]; seen?: string[]; games?: Record<string, Record<string, unknown>>; name?: string | null };

async function pull(uid: string) {
  const { db, F } = await fb();
  const snap = await F.getDoc(F.doc(db, COLLECTION, uid));
  const d = (snap.exists() ? snap.data() : {}) as Doc;
  const save = d.games?.[SLUG]?.save;
  if (typeof save === 'string') { try { mergeSnapshot(JSON.parse(save) as Partial<Snap>); } catch { /* bad blob: ignore */ } }
}

async function push(uid: string) {
  const { db, F } = await fb();
  const ref = F.doc(db, COLLECTION, uid);
  const cur = await F.getDoc(ref);
  const d = (cur.exists() ? cur.data() : {}) as Doc;
  const data = getData();
  const mine = d.games?.[SLUG] ?? {};
  const best = Math.max(Number(mine.best) || 0, data.totals.bestByMode.classic ?? 0);
  const game = { ...mine, best, save: JSON.stringify(snapshot()), plays: Math.max(Number(mine.plays) || 0, data.totals.games), updatedAt: Date.now() };
  // the rules want the whole profile on every write, so keep what other games stored
  await F.setDoc(ref, {
    xp: Math.floor(d.xp ?? 0), coins: Math.floor(d.coins ?? 0), got: (d.got ?? []).slice(0, 200), seen: (d.seen ?? []).slice(0, 200),
    games: { ...(d.games ?? {}), [SLUG]: game }, name: state.account?.name ?? d.name ?? null, updatedAt: F.serverTimestamp(),
  });
}

let pushTimer: ReturnType<typeof setTimeout> | null = null;
function schedulePush() {
  const a = state.account;
  if (!a) return;
  if (pushTimer) clearTimeout(pushTimer);
  pushTimer = setTimeout(async () => {
    try { set({ syncing: true }); await push(a.uid); set({ syncing: false, syncedAt: Date.now(), error: null }); }
    catch { set({ syncing: false, error: 'Could not save to your account — will retry after your next game.' }); }
  }, 2500);
}

/** Use the Google name and photo for the player profile (a name the player typed themselves is kept). */
function applyGoogleProfile(a: Account) {
  update((d) => {
    if (a.photo) { d.profile.photo = a.photo; d.profile.avatarSource ??= 'google'; }
    if (a.name && d.profile.nameSource !== 'user') { d.profile.name = a.name.trim().slice(0, 24); d.profile.nameSource = 'google'; }
    d.profile.onboarded = true;
  });
}

async function onSignedIn(a: Account) {
  set({ account: a, ready: true, syncing: true, error: null });
  applyGoogleProfile(a);
  try { await pull(a.uid); await push(a.uid); set({ syncing: false, syncedAt: Date.now() }); }
  catch { set({ syncing: false, error: 'Signed in, but your progress could not be synced yet.' }); }
}

let started = false;
let unhook: (() => void) | null = null;
/** Start watching sign-in state once on the client. Cheap if the player never signs in. */
export function initAccount() {
  if (started || typeof window === 'undefined') return;
  started = true;
  // only load Firebase on start if this device has signed in before
  if (!localStorage.getItem('u2048:acct')) { set({ ready: true }); return; }
  watch();
}
let watching = false;
async function watch() {
  if (watching) return;
  watching = true;
  const { auth, A } = await fb();
  A.onAuthStateChanged(auth, (u) => {
    if (u && !u.isAnonymous) {
      localStorage.setItem('u2048:acct', '1');
      unhook ??= setAfterPersist(schedulePush);
      onSignedIn({ uid: u.uid, name: u.displayName, email: u.email, photo: u.photoURL });
    } else {
      unhook?.(); unhook = null;
      set({ account: null, ready: true, syncing: false });
    }
  });
}

/** Load Firebase early so the sign-in popup opens straight from the tap (browsers block late popups). */
export function warmAccount() { fb().catch(() => {}); }

/** Android: our own Google sign-in (com.baniantree.signin), which signs returning players in without a tap. */
const GOOGLE_CLIENT_ID = '649205795156-up7svm7qan80v0ddbi079205287oj6dc.apps.googleusercontent.com';
type ShellAuth = { signIn(o: { clientId: string; auto?: boolean }): Promise<{ idToken: string | null }>; signOut(): Promise<void> };
const shell = (): ShellAuth | null =>
  (isNative() && platform() === 'android' && (window as unknown as { Capacitor?: { Plugins?: { BaniantreeSignIn?: ShellAuth } } }).Capacitor?.Plugins?.BaniantreeSignIn) || null;

/** Returns 'ok', 'cancel' (player closed the picker) or 'error'. */
export async function signInWithGoogle(): Promise<'ok' | 'cancel' | 'error'> {
  set({ error: null });
  try {
    const { auth, A } = await fb();
    watch();
    const app = shell();
    if (app) {
      const { idToken } = await app.signIn({ clientId: GOOGLE_CLIENT_ID });
      if (!idToken) return 'cancel';
      await A.signInWithCredential(auth, A.GoogleAuthProvider.credential(idToken));
    } else if (isNative()) {
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
      const r = await FirebaseAuthentication.signInWithGoogle();
      const idToken = r.credential?.idToken;
      if (!idToken) throw new Error('No Google token');
      await A.signInWithCredential(auth, A.GoogleAuthProvider.credential(idToken, r.credential?.accessToken));
    } else {
      await A.signInWithPopup(auth, new A.GoogleAuthProvider());
    }
    return 'ok';
  } catch (e) {
    console.warn('Google sign-in failed', e);
    const code = (e as { code?: string; message?: string }).code ?? '';
    const msg = (e as Error).message ?? '';
    if (/cancel|closed-by-user|popup-closed|12501/i.test(code + msg)) { set({ error: null }); return 'cancel'; }
    set({ error: code === 'auth/popup-blocked' ? 'Your browser blocked the sign-in window — allow pop-ups and try again.' : 'Google sign-in did not finish. Please try again.' });
    return 'error';
  }
}

/**
 * Android app only, when the player isn't signed in: sign in shortly after launch. Someone who used Google in this
 * game before (also before a reinstall) needs no tap; a new player sees Google's one-tap sheet, which Google requires
 * the first time. Closing it hides it for a day, and signing out stops it (both remembered by the native side).
 */
export function autoSignIn() {
  if (typeof window === 'undefined' || !isNative() || platform() !== 'android') return;
  if (localStorage.getItem('u2048:acct')) return; // already signed in on this device
  setTimeout(async () => {
    if (localStorage.getItem('u2048:acct')) return;
    try {
      const idToken = (await shell()?.signIn({ clientId: GOOGLE_CLIENT_ID, auto: true }))?.idToken;
      if (!idToken || localStorage.getItem('u2048:acct')) return;
      const { auth, A } = await fb();
      watch();
      await A.signInWithCredential(auth, A.GoogleAuthProvider.credential(idToken));
    } catch (e) { console.warn('Automatic sign-in skipped', e); }
  }, 1500);
}

export async function signOutAccount() {
  const { auth, A } = await fb();
  try { await shell()?.signOut(); } catch { /* ignore */ }
  if (isNative()) { try { const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication'); await FirebaseAuthentication.signOut(); } catch { /* ignore */ } }
  await A.signOut(auth);
  localStorage.removeItem('u2048:acct');
  update((d) => { d.profile.photo = null; });
}

export function useAccount() {
  const [, force] = useState(0);
  useEffect(() => { const l = () => force((n) => n + 1); listeners.add(l); return () => { listeners.delete(l); }; }, []);
  return state;
}
