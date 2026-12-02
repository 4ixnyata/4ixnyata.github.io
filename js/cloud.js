/* =====================================================================
   АРКАДА — облако (Firebase): вход, профиль, синхронизация, рейтинг
   Пока FIREBASE = null — всё работает локально, облако выключено.
   Данные в Firestore:
     users/{uid}   — { nick, avatar, data: {все сохранения}, at }   (видит только владелец)
     boards/{key}  — { <uid>: { n: ник, a: аватар, s: рекорд, t: время } }  (видят все)
   ===================================================================== */
(() => {
  "use strict";
  // Настройки проекта Firebase (не секрет — это публичные адреса проекта)
  const FIREBASE = {
    apiKey: "AIzaSyAPKAOfW80MDR2P1-vpIUXYLVUBQvREu30",
    authDomain: "arcade-5cdf4.firebaseapp.com",
    projectId: "arcade-5cdf4",
    storageBucket: "arcade-5cdf4.firebasestorage.app",
    messagingSenderId: "1034384695126",
    appId: "1:1034384695126:web:031839d1abcfa7c8cf00f7",
  };

  const { store, defs } = Arcade;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const V = "10.12.2";
  // Эти ключи — настройки конкретного устройства, в облако не отправляем
  const LOCAL = /^(sound|tab|mus-|top-|recent$)/;

  const Cloud = { enabled: !!FIREBASE, user: null, board: () => Promise.resolve([]), renderAccount() {}, saveProfile() {} };
  Arcade.Cloud = Cloud;
  if (!FIREBASE) return;

  let fb = null, auth = null, db = null, ready = null;
  const load = (src) => new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = src; s.onload = res; s.onerror = rej;
    document.head.append(s);
  });
  function init() {
    if (!ready) ready = (async () => {
      const base = `https://www.gstatic.com/firebasejs/${V}/`;
      await load(base + "firebase-app-compat.js");
      await Promise.all([load(base + "firebase-auth-compat.js"), load(base + "firebase-firestore-compat.js")]);
      fb = window.firebase;
      fb.initializeApp(FIREBASE);
      auth = fb.auth();
      db = fb.firestore();
      auth.languageCode = "ru";
      auth.onAuthStateChanged(onUser);
      try { await auth.getRedirectResult(); } catch (e) { authError(e); }
    })();
    return ready;
  }

  /* ---------- Рекорды: какой лучше ---------- */
  // best-<id>[-<mode>] → игра; у «Сапёра» меньше — лучше
  function defOf(key) {
    const rest = key.slice(5);
    return defs.find((d) => rest === d.id || rest.startsWith(d.id + "-"));
  }
  const better = (key, a, b) => { // true, если a лучше b
    if (b === null || b === undefined) return true;
    const d = defOf(key);
    return d && d.lower ? a < b : a > b;
  };

  /* ---------- Синхронизация ---------- */
  let syncing = false, pushT = 0;
  function localData() {
    const all = store.all(), o = {};
    for (const k in all) if (!LOCAL.test(k)) o[k] = all[k];
    return o;
  }
  async function pull(uid) {
    const snap = await db.collection("users").doc(uid).get();
    const cloud = snap.exists ? snap.data() : null;
    store.quiet = true;
    try {
      if (cloud && cloud.data) {
        for (const [k, v] of Object.entries(cloud.data)) {
          const mine = store.get(k, null);
          if (k.startsWith("best-")) { if (typeof v === "number" && better(k, v, mine)) store.set(k, v); }
          else if (mine === null || JSON.stringify(mine) !== JSON.stringify(v)) store.set(k, v); // облако главнее
        }
      }
      // Ник/аватар: из облака, если локально не задано
      const p = store.get("profile", null);
      if (cloud && (cloud.nick || cloud.avatar) && (!p || !p.nick)) store.set("profile", { nick: cloud.nick || "", avatar: cloud.avatar || (p && p.avatar) || "😎" });
      else if (!p || !p.nick) {
        const name = (Cloud.user.displayName || (Cloud.user.email || "").split("@")[0] || "Игрок").slice(0, 20);
        store.set("profile", { nick: name, avatar: (p && p.avatar) || "😎" });
      }
    } finally { store.quiet = false; }
    await push(true);
    await pushBoards();
    Arcade.rerender && Arcade.rerender();
  }
  async function push(now) {
    if (!Cloud.user) return;
    clearTimeout(pushT);
    const go = async () => {
      const p = Arcade.profile();
      try {
        await db.collection("users").doc(Cloud.user.uid).set({ nick: p.nick || "", avatar: p.avatar || "", data: localData(), at: Date.now() });
      } catch (e) { console.warn("cloud push", e); }
    };
    if (now) return go();
    pushT = setTimeout(go, 2500);
  }
  // Отправить свои рекорды во все таблицы, где они лучше облачных
  async function pushBoards(only) {
    if (!Cloud.user) return;
    const p = Arcade.profile();
    const all = store.all();
    const keys = only ? [only] : Object.keys(all).filter((k) => k.startsWith("best-"));
    for (const k of keys) {
      const v = all[k];
      if (typeof v !== "number") continue;
      try {
        const ref = db.collection("boards").doc(k);
        await ref.set({ [Cloud.user.uid]: { n: p.nick || "Игрок", a: p.avatar || "🙂", s: v, t: Date.now() } }, { merge: true });
      } catch (e) { console.warn("board", k, e); }
    }
  }
  addEventListener("arcade-store", (e) => {
    if (!Cloud.user || store.quiet) return;
    const k = e.detail.k;
    if (LOCAL.test(k)) return;
    if (k.startsWith("best-")) pushBoards(k);
    push();
  });

  async function onUser(u) {
    Cloud.user = u;
    if (u) { try { syncing = true; rerenderAcc(); await pull(u.uid); } catch (e) { console.warn("pull", e); } finally { syncing = false; } }
    rerenderAcc();
    Arcade.rerender && Arcade.rerender();
  }

  Cloud.board = async (key) => {
    await init();
    const snap = await db.collection("boards").doc(key).get();
    if (!snap.exists) return [];
    return Object.entries(snap.data()).map(([uid, r]) => ({ uid, ...r })).filter((r) => typeof r.s === "number");
  };
  Cloud.saveProfile = () => { push(true).then(() => pushBoards()); };

  /* ---------- Вход ---------- */
  const ERR = {
    "auth/invalid-email": "Неверный e-mail",
    "auth/missing-password": "Введи пароль",
    "auth/weak-password": "Пароль слишком короткий (минимум 6 символов)",
    "auth/email-already-in-use": "Этот e-mail уже зарегистрирован — нажми «Войти»",
    "auth/invalid-credential": "Неверный e-mail или пароль",
    "auth/wrong-password": "Неверный пароль",
    "auth/user-not-found": "Такого аккаунта нет — нажми «Регистрация»",
    "auth/too-many-requests": "Слишком много попыток, подожди немного",
    "auth/popup-closed-by-user": "",
    "auth/cancelled-popup-request": "",
    "auth/network-request-failed": "Нет связи с сервером входа",
    "auth/unauthorized-domain": "Сайт не добавлен в Firebase (Authorized domains)",
  };
  function authError(e) {
    const t = ERR[e && e.code];
    if (t === "") return;
    Arcade.toast(t || "Ошибка входа: " + ((e && e.code) || e));
  }
  async function google() {
    await init();
    const pr = new fb.auth.GoogleAuthProvider();
    try { await auth.signInWithPopup(pr); } catch (e) {
      // В установленном приложении всплывающие окна часто запрещены — тогда через переход
      if (e && /popup-blocked|operation-not-supported/.test(e.code)) { try { await auth.signInWithRedirect(pr); } catch (e2) { authError(e2); } }
      else authError(e);
    }
  }
  async function email(mode, em, pw) {
    await init();
    try {
      if (mode === "up") await auth.createUserWithEmailAndPassword(em, pw);
      else await auth.signInWithEmailAndPassword(em, pw);
    } catch (e) { authError(e); }
  }
  async function reset(em) {
    await init();
    try { await auth.sendPasswordResetEmail(em); Arcade.toast("Письмо для сброса пароля отправлено 📧"); } catch (e) { authError(e); }
  }

  let accBox = null, accLine = null;
  function rerenderAcc() { if (accBox && accBox.isConnected) Cloud.renderAccount(accBox, accLine); }
  Cloud.renderAccount = (box, line) => {
    accBox = box; accLine = line;
    const u = Cloud.user;
    if (u) {
      line.textContent = (syncing ? "⏳ синхронизация… · " : "☁️ ") + (u.email || u.displayName || "вошёл");
      box.innerHTML = `<h3>☁️ Аккаунт</h3><p class="note">Рекорды, монетки, лайки и плейлисты сохраняются в облаке — заходи с любого устройства.</p>
        <button type="button" class="btn ghost acc-out">Выйти</button>`;
      $(".acc-out", box).addEventListener("click", async () => {
        if (!confirm("Выйти из аккаунта? Сохранения на этом устройстве останутся.")) return;
        await auth.signOut();
        Arcade.toast("Вы вышли");
      });
      return;
    }
    line.textContent = "не вошёл · всё хранится на этом устройстве";
    box.innerHTML = `<h3>☁️ Войти</h3><p class="note">Чтобы попасть в рейтинг и не потерять рекорды</p>
      <button type="button" class="btn acc-g"><b class="g-logo">G</b> Войти через Google</button>
      <div class="acc-or">или по почте</div>
      <input class="acc-in acc-em" type="email" placeholder="E-mail" autocomplete="email">
      <input class="acc-in acc-pw" type="password" placeholder="Пароль (от 6 символов)" autocomplete="current-password">
      <div class="acc-row"><button type="button" class="btn acc-in-btn">Войти</button><button type="button" class="btn ghost acc-up">Регистрация</button></div>
      <button type="button" class="acc-forgot">Забыл пароль?</button>`;
    const em = () => $(".acc-em", box).value.trim(), pw = () => $(".acc-pw", box).value;
    $(".acc-g", box).addEventListener("click", google);
    $(".acc-in-btn", box).addEventListener("click", () => email("in", em(), pw()));
    $(".acc-up", box).addEventListener("click", () => email("up", em(), pw()));
    $(".acc-forgot", box).addEventListener("click", () => { if (!em()) Arcade.toast("Сначала впиши e-mail"); else reset(em()); });
  };

  // Если уже входили раньше — подключаемся сразу (тихо, после загрузки страницы)
  addEventListener("load", () => setTimeout(() => init().catch(() => { Cloud.enabled = false; }), 300));
})();
