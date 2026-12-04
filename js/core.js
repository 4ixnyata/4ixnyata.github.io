/* =====================================================================
   АРКАДА — общий «движок»
   Главное меню, экран игры, пауза, рекорды, звук, конфетти.
   Каждая игра регистрируется через Arcade.add({...}) в своём файле.
   ===================================================================== */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);

  /* ---------- Переезд со старого адреса: сохранения приходят в #import=… ---------- */
  try {
    const m = /^#import=([A-Za-z0-9+/=_-]+)/.exec(location.hash);
    if (m) {
      const data = JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g, "+").replace(/_/g, "/")))));
      for (const [k, v] of Object.entries(data)) {
        if (!k.startsWith("arcade-") || typeof v !== "string") continue;
        const cur = localStorage.getItem(k);
        if (cur === null) { localStorage.setItem(k, v); continue; }
        // Рекорды: берём лучший (у «Сапёра» лучше меньшее время)
        if (k.startsWith("arcade-best-")) {
          const a = +v, b = +cur;
          if (!isNaN(a) && !isNaN(b) && (k.startsWith("arcade-best-mines") ? a < b : a > b)) localStorage.setItem(k, v);
        }
      }
      history.replaceState(null, "", location.pathname + location.search);
    }
  } catch (e) { /* битые данные — просто пропускаем */ }

  /* ---------- Хранилище (в приватном режиме может падать — молча игнорируем) ---------- */
  const store = {
    get(k, d = null) {
      try { const v = localStorage.getItem("arcade-" + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; }
    },
    set(k, v) {
      try { localStorage.setItem("arcade-" + k, JSON.stringify(v)); } catch (e) { /* нет места или приватный режим */ }
      // Для облака: сообщаем, что что-то сохранилось
      if (!store.quiet) dispatchEvent(new CustomEvent("arcade-store", { detail: { k, v } }));
    },
    // Все сохранённые ключи (для синхронизации с облаком)
    all() {
      const o = {};
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith("arcade-")) { try { o[k.slice(7)] = JSON.parse(localStorage.getItem(k)); } catch (e) { /* битое — пропустим */ } }
        }
      } catch (e) { /* нет доступа */ }
      return o;
    },
    // Стереть все данные сайта на этом устройстве (сохранения, настройки, кэш поиска)
    clear() {
      try {
        const ks = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && (k.startsWith("arcade-") || k.startsWith("ytc:"))) ks.push(k);
        }
        ks.forEach((k) => localStorage.removeItem(k));
      } catch (e) { /* нет доступа */ }
    },
  };

  /* ---------- Звук: короткие 8-битные «пики» через Web Audio, без файлов ---------- */
  const Sound = (() => {
    let ac = null;
    let on = store.get("sound", true);
    function ctx() {
      if (!ac) {
        const C = window.AudioContext || window.webkitAudioContext;
        if (!C) return null;
        ac = new C();
      }
      if (ac.state === "suspended") ac.resume();
      return ac;
    }
    function tone(freq, dur = 0.08, type = "square", vol = 0.05, slide = 0, delay = 0) {
      if (!on) return;
      const a = ctx();
      if (!a) return;
      const t = a.currentTime + delay;
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(a.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    }
    const fx = {
      tap: () => tone(660, 0.04, "square", 0.025),
      move: () => tone(300, 0.03, "triangle", 0.035),
      pop: () => tone(520, 0.09, "square", 0.045, 500),
      place: () => tone(200, 0.07, "triangle", 0.09),
      flag: () => tone(880, 0.06, "sine", 0.06),
      jump: () => tone(380, 0.12, "sine", 0.07, 360),
      clear: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, "square", 0.04, 0, i * 0.055)),
      boom: () => { tone(150, 0.45, "sawtooth", 0.08, -110); tone(90, 0.5, "square", 0.05, -40, 0.05); },
      over: () => [392, 330, 262].forEach((f, i) => tone(f, 0.18, "triangle", 0.07, 0, i * 0.14)),
      win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.14, "square", 0.045, 0, i * 0.08)),
    };
    return {
      play(n) { try { fx[n] && fx[n](); } catch (e) { /* звук — не главное */ } },
      get on() { return on; },
      // Для фоновой музыки в играх: AudioContext, если звук включён
      audio() { return on ? ctx() : null; },
      toggle() { on = !on; store.set("sound", on); if (on) ctx(); return on; },
      unlock() { if (on) ctx(); },
    };
  })();

  /* ---------- Музыкальный плеер: встроенные треки + свои файлы (хранятся в браузере) ---------- */
  const Music = (() => {
    const BUILT = []; // встроенных треков нет — музыка ищется на YouTube
    // Свои треки лежат в IndexedDB этого браузера — на сайт они не загружаются
    let dbp = null;
    function db() {
      if (!dbp) dbp = new Promise((res, rej) => {
        const r = indexedDB.open("arcade-music", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("tracks", { keyPath: "id", autoIncrement: true });
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      return dbp;
    }
    const tx = (mode, fn) => db().then((d) => new Promise((res, rej) => {
      const t = d.transaction("tracks", mode);
      const req = fn(t.objectStore("tracks"));
      t.oncomplete = () => res(req && req.result);
      t.onerror = () => rej(t.error);
    }));

    /* Очередь: что сейчас играет (свои треки, Audius, YouTube, плейлист…).
       Трек: { title, artist, src?, art?, dur?, aid? (Audius), yt? (YouTube), id? (свой файл) } */
    const audio = new Audio();
    audio.preload = "none";
    let vol = store.get("mus-vol", 0.8);
    audio.volume = vol;
    let lib = BUILT.slice(), queue = lib, qLabel = "Мои треки", idx = 0;
    let shuffle = store.get("mus-shuffle", false), repeat = store.get("mus-repeat", "all"); // all | one | off
    const subs = [], timeSubs = [], waitSubs = [];
    const emit = () => { subs.forEach((f) => f()); dispatchEvent(new Event("arcade-music")); };

    /* Движки: обычный <audio> и внешние (YouTube — его подключает js/app.js).
       У каждого: load(src, play), play(), pause(), stop(), paused, time, dur, seek(s), setVol(v) */
    const htmlEng = {
      load(src, play) { audio.src = src; if (play) audio.play().catch(() => {}); },
      play() { audio.play().catch(() => {}); },
      pause() { audio.pause(); },
      stop() { audio.pause(); audio.removeAttribute("src"); try { audio.load(); } catch (e) { /* ничего */ } },
      get paused() { return audio.paused; },
      get time() { return audio.currentTime || 0; },
      get dur() { return audio.duration || 0; },
      seek(s) { audio.currentTime = s; },
      setVol(v) { audio.volume = v; },
    };
    const engines = { html: htmlEng };
    let eng = htmlEng, loaded = false;
    const engFor = (t) => (t && t.yt && engines.yt ? engines.yt : htmlEng);

    // События от движков
    let errs = 0;
    function notify(type, from) {
      if (from && from !== eng) return; // старый движок — не слушаем
      if (type === "play" || type === "pause") emit();
      else if (type === "playing") { errs = 0; waitSubs.forEach((f) => f(false)); emit(); }
      else if (type === "wait") waitSubs.forEach((f) => f(true));
      else if (type === "time") timeSubs.forEach((f) => f());
      else if (type === "ended") next(true);
      else if (type === "error") { waitSubs.forEach((f) => f(false)); if (errs++ < 3) next(); }
    }
    audio.addEventListener("play", () => notify("play", htmlEng));
    audio.addEventListener("pause", () => notify("pause", htmlEng));
    audio.addEventListener("playing", () => notify("playing", htmlEng));
    audio.addEventListener("waiting", () => notify("wait", htmlEng));
    audio.addEventListener("timeupdate", () => notify("time", htmlEng));
    audio.addEventListener("loadedmetadata", () => notify("time", htmlEng));
    audio.addEventListener("ended", () => notify("ended", htmlEng));
    audio.addEventListener("error", () => {
      if (eng !== htmlEng || !audio.getAttribute("src")) return;
      if (ui < urls.length - 1) { audio.src = urls[++ui]; audio.play().catch(() => {}); return; } // следующее зеркало
      notify("error", htmlEng);
    });

    async function loadCustom() {
      try {
        const rows = await tx("readonly", (s) => s.getAll());
        lib.filter((t) => t.id).forEach((t) => URL.revokeObjectURL(t.src));
        const curSrc = queue[idx] && queue[idx].src;
        lib = BUILT.concat(rows.map((r) => {
          // «Исполнитель - Название.mp3» → две строки
          const base = r.name.replace(/\.[^.]+$/, "").replace(/_/g, " ");
          const [a, ...rest] = base.split(" - ");
          return { id: r.id, title: rest.length ? rest.join(" - ") : base, artist: rest.length ? a : "своя музыка", src: URL.createObjectURL(r.blob) };
        }));
        if (qLabel === "Мои треки") {
          queue = lib;
          const keep = queue.findIndex((t) => t.src === curSrc);
          if (keep >= 0) idx = keep; else if (idx >= queue.length) idx = 0;
        }
      } catch (e) { /* IndexedDB недоступен (приватный режим) — только встроенные треки */ }
      emit();
    }

    // У треков Audius адрес узнаём прямо перед игрой (t.resolve → список зеркал)
    let selTok = 0, urls = [], ui = 0;
    function select(i, play = true) {
      if (!queue.length) return;
      idx = (i + queue.length) % queue.length;
      if (queue === lib) store.set("mus-idx", idx < BUILT.length ? idx : 0);
      const t = queue[idx], my = ++selTok;
      const e = engFor(t);
      if (e !== eng) { eng.stop(); eng = e; eng.setVol(vol); }
      loaded = true;
      if (t.yt) eng.load(t.yt, play);
      else {
        const start = (list) => {
          if (my !== selTok) return; // уже выбрали другой трек
          urls = list.length ? list : [t.src]; ui = 0;
          htmlEng.load(urls[0], play);
        };
        if (t.urls && Date.now() - t.at < 15 * 60e3) start(t.urls); // свежие ссылки — сразу (важно для iPhone)
        else if (t.resolve) { audio.pause(); t.resolve().then(start, () => start([t.src])); } else start([t.src]);
      }
      setMeta();
      emit();
    }
    function toggle() {
      if (!loaded) return select(idx);
      if (eng.paused) eng.play(); else eng.pause();
    }
    function next(auto) {
      if (!queue.length) return;
      if (auto && repeat === "one") { eng.seek(0); eng.play(); return; }
      if (shuffle && queue.length > 1) { let j; do j = (Math.random() * queue.length) | 0; while (j === idx); return select(j); }
      if (auto && repeat === "off" && idx === queue.length - 1) { emit(); return; }
      select(idx + 1);
    }
    function setMeta() {
      const t = queue[idx];
      if (!t || !("mediaSession" in navigator)) return;
      try {
        navigator.mediaSession.metadata = new MediaMetadata({ title: t.title, artist: t.artist, album: "Аркада", artwork: t.art ? [{ src: t.art, sizes: "480x480" }] : [] });
      } catch (e) { /* старый браузер */ }
    }
    if ("mediaSession" in navigator) {
      try {
        navigator.mediaSession.setActionHandler("play", toggle);
        navigator.mediaSession.setActionHandler("pause", toggle);
        navigator.mediaSession.setActionHandler("previoustrack", () => select(idx - 1));
        navigator.mediaSession.setActionHandler("nexttrack", () => next());
        navigator.mediaSession.setActionHandler("seekto", (d) => { if (d.seekTime != null) eng.seek(d.seekTime); });
      } catch (e) { /* не везде есть */ }
    }

    return {
      audio,
      get list() { return queue; },
      get library() { return lib; },
      get label() { return qLabel; },
      get idx() { return idx; },
      get current() { return queue[idx] || null; },
      get playing() { return loaded && !eng.paused; },
      get shuffle() { return shuffle; },
      get repeat() { return repeat; },
      get volume() { return vol; },
      get time() { return eng.time; },
      get duration() { return eng.dur || (queue[idx] && queue[idx].dur) || 0; },
      get engine() { return eng === htmlEng ? "html" : "yt"; },
      seek(s) { eng.seek(s); },
      select, toggle,
      next: () => next(),
      prev: () => (eng.time > 3 ? eng.seek(0) : select(idx - 1)),
      // Играть список треков (например, тренды) с i-го
      playQueue(tracks, i = 0, label = "") { queue = tracks.slice(); qLabel = label; select(i); },
      playLibrary(i) { queue = lib; qLabel = "Мои треки"; select(i); },
      setShuffle(v) { shuffle = v; store.set("mus-shuffle", v); emit(); },
      setRepeat(v) { repeat = v; store.set("mus-repeat", v); emit(); },
      setVol(v) { vol = v; eng.setVol(v); store.set("mus-vol", v); },
      // Подключить внешний движок (YouTube) и сообщать о его событиях
      register(name, e) { engines[name] = e; e.setVol(vol); },
      notify,
      onTime(f) { timeSubs.push(f); },
      onWait(f) { waitSubs.push(f); },
      async add(files) {
        for (const f of files) {
          if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|ogg|wav|flac|opus)$/i.test(f.name)) continue;
          try { await tx("readwrite", (s) => s.add({ name: f.name, blob: f })); } catch (e) { /* нет места */ }
        }
        await loadCustom();
      },
      async remove(id) {
        const wasCur = queue[idx] && queue[idx].id === id;
        if (wasCur) { eng.stop(); loaded = false; }
        try { await tx("readwrite", (s) => s.delete(id)); } catch (e) { /* ничего */ }
        await loadCustom();
        if (wasCur) { idx = 0; emit(); }
      },
      on(f) { subs.push(f); },
      init: loadCustom,
      // Остановить музыку (при выходе из аккаунта). Свои mp3 не трогаем — они живут в браузере, не в аккаунте
      stopAll() { try { eng.stop(); } catch (e) { /* ничего */ } loaded = false; emit(); },
    };
  })();

  const vibe = (p) => { if (navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* не везде есть */ } };

  /* ---------- Конфетти на рекорд ---------- */
  function confetti(n = 130) {
    const colors = ["#3dff9c", "#ff3df2", "#3de0ff", "#ffe53d", "#ffffff", "#a855ff"];
    const c = document.createElement("canvas");
    c.className = "confetti";
    c.width = innerWidth;
    c.height = innerHeight;
    document.body.append(c);
    const g = c.getContext("2d");
    const ps = Array.from({ length: n }, () => ({
      x: innerWidth / 2 + (Math.random() - 0.5) * 80, y: innerHeight * 0.38,
      vx: (Math.random() - 0.5) * 15, vy: -Math.random() * 15 - 4,
      r: Math.random() * 7 + 4, a: Math.random() * 6, va: (Math.random() - 0.5) * 0.3,
      c: colors[(Math.random() * colors.length) | 0],
    }));
    const t0 = performance.now();
    (function frame(now) {
      const t = now - t0;
      g.clearRect(0, 0, c.width, c.height);
      g.globalAlpha = Math.max(0, 1 - t / 2300);
      for (const p of ps) {
        p.vy += 0.36; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.a += p.va;
        g.save(); g.translate(p.x, p.y); g.rotate(p.a);
        g.fillStyle = p.c; g.fillRect(-p.r / 2, -p.r / 4, p.r, p.r / 2);
        g.restore();
      }
      if (t < 2300) requestAnimationFrame(frame); else c.remove();
    })(t0);
  }

  /* ---------- Реестр игр ---------- */
  const defs = [];
  const bestKey = (d, mode) => "best-" + d.id + (mode ? "-" + mode : "");
  const getBest = (d, mode) => store.get(bestKey(d, mode), null);
  const fmt = (d, v) => (d.fmt ? d.fmt(v) : String(v));

  window.Arcade = { add: (def) => defs.push(def), store, Sound, Music, vibe, confetti, defs, getBest, bestKey, fmt, cardBest: (d) => cardBest(d), renderHome: null };

  /* ---------- Элементы страницы ---------- */
  const home = $("#home");
  const cardsEl = $("#cards");
  const scr = $("#game");
  const stage = $(".stage");
  const msg = $(".g-msg");
  const titleEl = $(".g-title");
  const scoreChip = $(".g-score");
  const bestChip = $(".g-best");
  const pauseBtn = $(".g-pause");
  const keysEl = $(".g-keys");
  let root = $(".g-root");
  let controls = $(".g-controls");

  let cur = null;          // текущая игра: { def, inst, mode, running, paused }
  let openedByNav = false; // открыли из меню (есть куда вернуться кнопкой «назад»)
  let homeScroll = 0;

  /* ---------- Главное меню ---------- */
  function cardBest(d) {
    if (d.cardInfo) return d.cardInfo(store);
    const modes = d.modes || [{ id: "" }];
    for (const m of modes) {
      const b = getBest(d, m.id);
      if (b !== null) return `🏆 ${fmt(d, b)}${m.label ? " · " + m.label.toLowerCase() : ""}`;
    }
    return "ещё не играл";
  }

  function renderCards() {
    if (Arcade.renderHome) return Arcade.renderHome(); // новая главная (js/app.js)
    cardsEl.innerHTML = "";
    defs.forEach((d, i) => {
      const a = document.createElement("a");
      a.href = "#" + d.id;
      a.className = "card";
      a.style.setProperty("--c", d.color);
      a.style.setProperty("--i", i);
      a.innerHTML = `<span class="c-emoji" aria-hidden="true">${d.emoji}</span>
        <span class="c-txt"><span class="c-name">${d.name}</span><span class="c-desc">${d.desc}</span>
        <span class="c-best">${cardBest(d)}</span></span>`;
      a.addEventListener("click", () => Sound.play("tap"));
      cardsEl.append(a);
    });
  }

  const soundBtn = $("#sound");
  const syncSound = () => { if (!soundBtn) return; soundBtn.textContent = Sound.on ? "🔊" : "🔇"; soundBtn.classList.toggle("on", Sound.on); };
  if (soundBtn) soundBtn.addEventListener("click", () => { Sound.toggle(); syncSound(); Sound.play("tap"); });
  syncSound();
  // Браузеры разрешают звук только после первого касания
  addEventListener("pointerdown", () => Sound.unlock(), { once: true });

  /* ---------- Музыка в игре: мини-плеер прячется за кнопкой 🎵 (сам плеер рисует js/app.js) ---------- */
  const gMus = $(".g-mus");
  Music.on(() => gMus.classList.toggle("on", Music.playing));
  gMus.addEventListener("click", (e) => { e.stopPropagation(); document.documentElement.classList.toggle("pl-open"); });
  document.addEventListener("pointerdown", (e) => {
    const pl = $("#player");
    if ((pl && pl.contains(e.target)) || e.target === gMus) return;
    document.documentElement.classList.remove("pl-open");
  });
  Music.init();

  /* ---------- Всплывающее окно поверх поля ---------- */
  function overlay(o) {
    msg.innerHTML = `<div class="m-box">${o.title ? `<h2>${o.title}</h2>` : ""}${o.text ? `<p>${o.text}</p>` : ""}${o.html || ""}<div class="m-btns"></div></div>`;
    const wrap = msg.querySelector(".m-btns");
    if ((o.buttons || []).length > 6) wrap.classList.add("many"); // много кнопок — в две колонки
    (o.buttons || []).forEach((b) => {
      const el = document.createElement("button");
      el.type = "button";
      el.className = "btn" + (b.ghost ? " ghost" : "");
      el.innerHTML = b.label + (b.sub ? `<small>${b.sub}</small>` : "");
      el.addEventListener("click", () => { Sound.play("tap"); b.onClick(); });
      wrap.append(el);
    });
    msg.hidden = false;
  }
  const hideOverlay = () => { msg.hidden = true; };

  /* ---------- Верхняя панель ---------- */
  function updateBest(mode) {
    const d = cur.def;
    bestChip.hidden = !!d.noBest;
    const b = getBest(d, mode);
    bestChip.querySelector("b").textContent = b === null ? "—" : fmt(d, b);
  }
  function syncPause() {
    const can = !!cur && cur.running;
    pauseBtn.disabled = !can;
    pauseBtn.textContent = cur && cur.paused ? "▶" : "⏸";
    pauseBtn.setAttribute("aria-label", cur && cur.paused ? "Продолжить" : "Пауза");
    pauseBtn.classList.toggle("on", !!(cur && cur.paused));
  }

  /* ---------- Жизненный цикл игры ---------- */
  function makeCtx() {
    const me = cur;
    const alive = () => cur === me; // защита от вызовов уже закрытой игры
    return {
      get root() { return root; },
      get controls() { return controls; },
      get mode() { return me.mode; },
      get running() { return alive() && me.running && !me.paused; },
      size: () => ({ w: root.clientWidth - 16, h: root.clientHeight - 16 }),
      score: (v) => { if (alive()) scoreChip.querySelector("b").textContent = v; },
      bestChip: (t) => { if (alive()) bestChip.querySelector("b").textContent = t; },
      best: () => getBest(me.def, me.mode),
      over: (o) => { if (alive()) over(o); },
      overlay: (o) => { if (alive()) overlay(o); },
      hide: () => { if (alive()) hideOverlay(); },
      restart: () => { if (alive()) start(me.mode); },
      intro: () => { if (alive()) intro(); },
      sfx: (n) => Sound.play(n),
      vibe, confetti, store,
    };
  }

  function open(def) {
    if (cur) close();
    homeScroll = scrollY;
    // Для каждой игры — новые элементы поля, чтобы старые обработчики не мешали
    const r2 = document.createElement("div"); r2.className = "g-root"; root.replaceWith(r2); root = r2;
    const c2 = document.createElement("div"); c2.className = "g-controls"; controls.replaceWith(c2); controls = c2;

    cur = { def, inst: null, mode: "", running: false, paused: false };
    store.set("recent", [def.id, ...store.get("recent", []).filter((x) => x !== def.id)].slice(0, 8)); // «недавние» на главной
    document.documentElement.classList.add("in-game");
    home.hidden = true;
    scr.hidden = false;
    scr.style.setProperty("--c", def.color);
    titleEl.textContent = def.name;
    scoreChip.querySelector("i").textContent = def.scoreIcon || "⭐";
    scoreChip.querySelector("b").textContent = "0";
    document.title = def.name + " · Аркада";
    // Подсказка по клавишам внизу экрана (видна только на компьютере)
    keysEl.innerHTML = def.keys ? "⌨️ " + def.keys : "";
    keysEl.hidden = !def.keys;
    cur.inst = def.create(makeCtx());
    intro();
  }

  function close() {
    if (!cur) return;
    try { cur.inst && cur.inst.destroy && cur.inst.destroy(); } catch (e) { console.error(e); }
    cur = null;
    root.innerHTML = "";
    controls.innerHTML = "";
    hideOverlay();
    scr.hidden = true;
    home.hidden = false;
    document.documentElement.classList.remove("in-game", "pl-open");
    document.title = "Аркада 🕹️";
    renderCards();
    scrollTo(0, homeScroll);
  }

  // Случайный совет из списка игры (в начале и после проигрыша)
  const tipHtml = (d) => (d.tips && d.tips.length ? `<p class="m-tip">💡 ${d.tips[(Math.random() * d.tips.length) | 0]}</p>` : "");

  // Стартовое окно игры: описание + кнопка «Играть» (или выбор режима)
  function intro() {
    const d = cur.def;
    cur.running = false; cur.paused = false;
    syncPause();
    const modes = d.modes;
    updateBest(modes ? modes[0].id : "");
    const buttons = modes
      ? modes.map((m) => {
        const b = d.noBest ? null : getBest(d, m.id);
        return { label: m.label, sub: [m.sub, b !== null ? "🏆 " + fmt(d, b) : null].filter(Boolean).join(" · "), onClick: () => start(m.id) };
      })
      : [{ label: "Играть", onClick: () => start("") }];
    buttons.push({ label: "В меню", ghost: true, onClick: goHome });
    const keys = d.keys ? `<p class="m-keys pc-only">⌨️ ${d.keys}</p>` : "";
    const tip = tipHtml(d);
    overlay({ title: `${d.emoji} ${d.name}`, text: d.how, html: tip + keys, buttons });
  }

  function start(mode) {
    if (!cur) return;
    cur.mode = mode;
    cur.running = true;
    cur.paused = false;
    hideOverlay();
    updateBest(mode);
    scoreChip.querySelector("b").textContent = "0";
    syncPause();
    cur.inst.start(mode);
  }

  // Конец игры: сохраняем рекорд, показываем итог
  function over(o = {}) {
    if (!cur.running) return;
    const d = cur.def;
    cur.running = false; cur.paused = false;
    syncPause();
    let rec = false;
    let best = getBest(d, cur.mode);
    if (o.score !== undefined && !o.noRecord) {
      const counts = d.lower ? !!o.win : o.score > 0; // время засчитываем только за победу
      const better = best === null || (d.lower ? o.score < best : o.score > best);
      if (counts && better) {
        store.set(bestKey(d, cur.mode), o.score);
        best = o.score;
        rec = true;
      }
    }
    updateBest(cur.mode);
    Sound.play(rec || o.win ? "win" : "over");
    vibe(rec ? [30, 50, 30] : 50);
    const me = cur;
    setTimeout(() => {
      if (cur !== me) return; // уже ушли из игры
      if (rec) confetti();
      const title = o.title || (rec ? "Новый рекорд! 🏆" : o.win ? "Победа! 🎉" : "Игра окончена");
      const line = o.score !== undefined && !o.noRecord
        ? `<p class="m-score">${d.scoreIcon || "⭐"} <b>${fmt(d, o.score)}</b>${!rec && best !== null ? ` <span>· рекорд ${fmt(d, best)}</span>` : ""}</p>`
        : "";
      const buttons = [{ label: o.again || "Ещё раз", onClick: () => start(me.mode) }];
      if (d.modes) buttons.push({ label: "Другой режим", ghost: true, onClick: intro });
      buttons.push({ label: "В меню", ghost: true, onClick: goHome });
      overlay({ title, text: o.text, html: line + (o.win ? "" : tipHtml(d)), buttons });
    }, o.delay || 0);
  }

  // Пауза: кнопка ⏸, клавиши P / Esc, или сама — если свернуть вкладку
  function setPause(on) {
    if (!cur || !cur.running || cur.paused === on) return;
    cur.paused = on;
    syncPause();
    if (on) {
      cur.inst.pause && cur.inst.pause();
      overlay({
        title: "Пауза ⏸", text: "Игра ждёт тебя",
        buttons: [
          { label: "Продолжить", onClick: () => setPause(false) },
          { label: "Заново", ghost: true, onClick: () => start(cur.mode) },
          { label: "В меню", ghost: true, onClick: goHome },
        ],
      });
    } else {
      hideOverlay();
      cur.inst.resume && cur.inst.resume();
    }
  }

  /* ---------- Навигация через #адрес: работает кнопка «назад» на телефоне ---------- */
  function route() {
    const id = decodeURIComponent(location.hash.slice(1));
    const d = defs.find((x) => x.id === id);
    if (d) { if (!cur || cur.def !== d) open(d); } else if (cur) close();
  }
  function goHome() {
    if (openedByNav) { openedByNav = false; history.back(); }
    else { history.replaceState(null, "", location.pathname + location.search); route(); }
  }
  addEventListener("hashchange", () => { openedByNav = !!location.hash; route(); });

  $(".g-back").addEventListener("click", () => { Sound.play("tap"); goHome(); });
  pauseBtn.addEventListener("click", () => { Sound.play("tap"); setPause(!cur.paused); });

  document.addEventListener("visibilitychange", () => {
    if (document.hidden && cur && cur.running && cur.def.realtime) setPause(true);
  });

  // Размер поля подстраивается под экран (поворот телефона, окно браузера)
  let rzT = 0;
  new ResizeObserver(() => {
    cancelAnimationFrame(rzT);
    rzT = requestAnimationFrame(() => { if (cur && cur.inst && cur.inst.resize) cur.inst.resize(); });
  }).observe(stage);

  /* ---------- Клавиатура ---------- */
  addEventListener("keydown", (e) => {
    if (!cur || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && e.target.tagName === "INPUT") return; // печатают код комнаты — не мешаем
    if (e.key === "Escape") {
      e.preventDefault();
      if (cur.paused) setPause(false); else if (cur.running) setPause(true); else goHome();
      return;
    }
    if (!msg.hidden) {
      if (e.key === "Enter" || e.key === " ") {
        const b = msg.querySelector(".btn");
        if (b) { e.preventDefault(); b.click(); }
      }
      return;
    }
    // Сначала клавишу получает игра (в «Словах» буква «з» — это буква, а не пауза)
    if (cur.running && !cur.paused && cur.inst.key && cur.inst.key(e)) { e.preventDefault(); return; }
    if (/^[pPзЗ]$/.test(e.key)) { setPause(true); return; }
    if (e.key === " " && cur.running) { e.preventDefault(); setPause(true); }
  });

  /* ---------- Запуск ---------- */
  addEventListener("DOMContentLoaded", () => {
    const n = defs.length;
    const word = n % 10 === 1 && n % 100 !== 11 ? "игра" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "игры" : "игр";
    $(".tag").textContent = `${n} ${word} · музыка · рейтинг`;
    renderCards();
    route();
  });
})();
