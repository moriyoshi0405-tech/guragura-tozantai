/**
 * データベースへの出入り口。本番は Firebase Realtime Database(盤遊びと同じプロジェクト、画面に出ない匿名ログイン)。
 * ?db=local のときは、同じブラウザのタブどうしだけがつながる代わりを使う。Firebase を汚さずに 2 人ぶんを試せる。
 */
const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';

/** @param {object} config firebaseConfig @param {string} name アプリ名(ゲームごとに変える) @returns {Promise<object>} createLocalDB と同じ関数の組 */
export async function createFirebaseDB(config, name) {
  const [A, U, D] = await Promise.all(['firebase-app.js', 'firebase-auth.js', 'firebase-database.js'].map((f) => import(SDK + f)));
  const app = A.initializeApp(config, name), auth = U.getAuth(app), db = D.getDatabase(app);
  await auth.authStateReady();
  if (!auth.currentUser) await U.signInAnonymously(auth);
  let offset = 0;
  D.onValue(D.ref(db, '.info/serverTimeOffset'), (s) => { offset = s.val() || 0; });
  const ref = (p) => D.ref(db, p);
  return {
    kind: 'firebase',
    // ログインは同じブラウザの全タブで共通。タブごとに文字を足して、別の人として数える
    uid: `${auth.currentUser.uid}_${Math.random().toString(36).slice(2, 6)}`,
    /** 全員で同じ時計(ms)。端末の時計は人によってずれるので、Date.now() を直接使わない */
    serverNow: () => Date.now() + offset,
    get: async (p) => (await D.get(ref(p))).val(),
    set: (p, v) => D.set(ref(p), v),
    remove: (p) => D.remove(ref(p)),
    /** 今の値と、変わるたびの値で cb を呼ぶ。止める関数を返す */
    onValue: (p, cb) => D.onValue(ref(p), (s) => cb(s.val()), (e) => console.warn('onValue', e.code ?? e.message)),
    onConnected: (cb) => D.onValue(ref('.info/connected'), (s) => cb(!!s.val())),
    onDisconnectRemove: (p) => D.onDisconnect(ref(p)).remove(),
    cancelOnDisconnect: (p) => D.onDisconnect(ref(p)).cancel(),
    /** 取り合いになる値だけに使う(判定役の引きつぎなど)。fn が undefined を返したら書かない */
    transaction: async (p, fn) => (await D.runTransaction(ref(p), (cur) => fn(cur))).snapshot.val(),
  };
}

/** 同じブラウザのタブどうし(と、同じページの中の練習相手)で共有する代わり。 */
export function createLocalDB(key = 'gura_localdb') {
  const uid = 'local-' + Math.random().toString(36).slice(2, 10), ch = new BroadcastChannel(key), listeners = new Set(), bye = new Set();
  let tree = {}, clock = 0; const stamps = new Map(); // 同時に書いたとき、全員が同じほうを残すための通し番号
  try { tree = JSON.parse(localStorage.getItem(key) || '{}'); } catch { tree = {}; }
  const copy = (v) => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
  const read = (p) => p.split('/').reduce((n, k) => (n && typeof n === 'object' ? n[k] : undefined), tree);
  const write = (p, v) => {
    const ks = p.split('/'), last = ks.pop();
    let n = tree;
    for (const k of ks) { if (typeof n[k] !== 'object' || n[k] === null) n[k] = {}; n = n[k]; }
    if (v === null || v === undefined) delete n[last]; else n[last] = v;
  };
  const fire = () => { for (const l of listeners) { const v = read(l.p), j = JSON.stringify(v ?? null); if (j !== l.last) { l.last = j; l.cb(copy(v)); } } };
  const apply = (p, v, mine, k = ++clock, from = uid) => {
    const s = stamps.get(p); clock = Math.max(clock, k); if (s && (s.k > k || (s.k === k && s.from > from))) return; stamps.set(p, { k, from });
    write(p, v);
    if (mine) { ch.postMessage({ p, v, k, from }); try { localStorage.setItem(key, JSON.stringify(tree)); } catch { /* いっぱい */ } }
    queueMicrotask(fire);
  };
  ch.onmessage = (e) => apply(e.data.p, e.data.v, false, e.data.k, e.data.from);
  addEventListener('pagehide', () => { for (const p of bye) apply(p, null, true); });
  return {
    kind: 'local', uid, serverNow: () => Date.now(),
    get: async (p) => copy(read(p)), set: async (p, v) => apply(p, copy(v), true), remove: async (p) => apply(p, null, true),
    onValue: (p, cb) => { const l = { p, cb, last: undefined }; listeners.add(l); queueMicrotask(fire); return () => listeners.delete(l); },
    onConnected: (cb) => { queueMicrotask(() => cb(true)); return () => {}; },
    onDisconnectRemove: async (p) => { bye.add(p); }, cancelOnDisconnect: async (p) => { bye.delete(p); },
    transaction: async (p, fn) => { const v = fn(copy(read(p))); if (v !== undefined) apply(p, copy(v), true); return copy(read(p)); },
  };
}
