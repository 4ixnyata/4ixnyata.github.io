/* =====================================================================
   АРКАДА — «оболочка» сайта
   Нижнее меню (Игры / Музыка / Рейтинг / Профиль), главная с поиском и
   категориями, музыка из Audius как в Spotify, мини- и большой плеер,
   установка как приложение (PWA). Облако и вход — в js/cloud.js.
   ===================================================================== */
(() => {
  "use strict";
  const { store, Sound, Music, defs, ico, setIco } = Arcade;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const mmss = (s) => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0"); };
  const home = $("#home");
  const Cloud = () => window.Arcade.Cloud; // появится из cloud.js

  /* ---------- Всплывашка внизу экрана ---------- */
  let toastT = 0;
  function toast(text) {
    let t = $(".toast");
    if (!t) { t = el("div", "toast"); document.body.append(t); }
    t.textContent = text;
    t.classList.add("on");
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove("on"), 2200);
  }
  Arcade.toast = toast;

  /* =====================================================================
     Вкладки
     ===================================================================== */
  const TABS = [
    { id: "games", icon: "gamepad", label: "Игры" },
    { id: "music", icon: "note", label: "Музыка" },
    { id: "top", icon: "trophy", label: "Рейтинг" },
    { id: "me", icon: "user", label: "Профиль" },
  ];
  let tab = store.get("tab", "games");
  if (!TABS.some((t) => t.id === tab)) tab = "games";
  const tabbar = $("#tabbar");
  tabbar.innerHTML = TABS.map((t) => `<button type="button" data-t="${t.id}"><i>${ico(t.icon)}</i><span>${t.label}</span></button>`).join("");
  tabbar.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    Sound.play("tap");
    if (b.dataset.t === tab) { scrollTo({ top: 0, behavior: "smooth" }); return; }
    setTab(b.dataset.t);
  });
  const rendered = {};
  function setTab(t) {
    tab = t;
    store.set("tab", t);
    $$("button", tabbar).forEach((b) => b.classList.toggle("on", b.dataset.t === t));
    $$(".tab", home).forEach((s) => { s.hidden = s.dataset.tab !== t; });
    scrollTo(0, 0);
    renderTab(t);
  }
  function renderTab(t) {
    if (t === "games") renderGames();
    else if (t === "music") MusicTab.render();
    else if (t === "top") renderTop();
    else if (t === "me") renderMe();
    rendered[t] = true;
  }
  Arcade.setTab = setTab;
  // core.js зовёт это при возврате из игры
  Arcade.renderHome = () => renderTab(tab);

  /* =====================================================================
     Игры: поиск, категории, избранное, недавние
     ===================================================================== */
  const CATS = [
    { id: "all", label: "Все" },
    { id: "arcade", label: "🕹️ Аркады", ids: ["pixelrun", "snake", "fruit", "breakout", "runner", "space", "tower", "stack", "jump", "hockey"] },
    { id: "puzzle", label: "🧩 Головоломки", ids: ["mines", "blocks", "2048", "match3", "sort", "words"] },
    { id: "duo", label: "👥 Вдвоём", ids: ["hockey", "four", "ttt", "durak", "raduga", "blackjack", "chess", "checkers", "nardy"] },
    { id: "cards", label: "🃏 Карты", ids: ["durak", "raduga", "blackjack"] },
    { id: "board", label: "♟️ Настолки", ids: ["chess", "checkers", "nardy", "four", "ttt"] },
    { id: "art", label: "🎨 Творчество", ids: ["paint", "piano", "salon"] },
  ];
  let cat = "all", query = "";
  const gTab = $('[data-tab="games"]', home);
  const tools = $(".h-tools", gTab), rows = $(".h-rows", gTab), cardsEl = $("#cards");
  tools.innerHTML = `<label class="search"><span class="s-ic">${ico("search")}</span><input type="search" placeholder="Найти игру…" enterkeyhint="search" autocomplete="off"></label>
    <div class="chips">${CATS.map((c) => `<button type="button" class="chip-btn" data-c="${c.id}">${c.label}</button>`).join("")}</div>`;
  const gSearch = $("input", tools);
  gSearch.addEventListener("input", () => { query = gSearch.value.trim().toLowerCase(); renderGames(); });
  $(".chips", tools).addEventListener("click", (e) => {
    const b = e.target.closest(".chip-btn");
    if (!b) return;
    Sound.play("tap");
    cat = b.dataset.c;
    renderGames();
  });

  const favs = () => store.get("favs", []);
  function toggleFav(id) {
    const f = favs();
    const on = !f.includes(id);
    store.set("favs", on ? [id, ...f] : f.filter((x) => x !== id));
    toast(on ? "⭐ Добавлено в избранное" : "Убрано из избранного");
    renderGames();
  }

  function card(d, i, small) {
    const a = el("a", small ? "mini-card" : "card");
    a.href = "#" + d.id;
    a.style.setProperty("--c", d.color);
    a.style.setProperty("--i", i);
    if (small) {
      a.innerHTML = `<span class="c-emoji" aria-hidden="true">${d.emoji}</span><span class="c-name">${esc(d.name)}</span>`;
    } else {
      const fav = favs().includes(d.id);
      a.innerHTML = `<span class="c-emoji" aria-hidden="true">${d.emoji}</span>
        <span class="c-txt"><span class="c-name">${esc(d.name)}</span><span class="c-desc">${d.desc}</span>
        <span class="c-best">${Arcade.cardBest(d)}</span></span>
        <button type="button" class="c-fav${fav ? " on" : ""}" aria-label="В избранное">${ico("star")}</button>`;
      $(".c-fav", a).addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); Sound.play("tap"); toggleFav(d.id); });
    }
    a.addEventListener("click", () => Sound.play("tap"));
    return a;
  }

  function row(title, list) {
    if (!list.length) return null;
    const w = el("section", "h-row", `<h3>${title}</h3><div class="h-scroll"></div>`);
    list.forEach((d, i) => $(".h-scroll", w).append(card(d, i, true)));
    return w;
  }

  function renderGames() {
    $$(".chip-btn", tools).forEach((b) => b.classList.toggle("on", b.dataset.c === cat));
    const byId = (id) => defs.find((d) => d.id === id);
    // Ряд «Избранное» — только без поиска и фильтра
    rows.innerHTML = "";
    if (!query && cat === "all") {
      const f = row("⭐ Избранное", favs().map(byId).filter(Boolean));
      if (f) rows.append(f);
    }
    const c = CATS.find((x) => x.id === cat);
    let list = defs.filter((d) => !c.ids || c.ids.includes(d.id));
    if (query) list = list.filter((d) => (d.name + " " + d.desc.replace(/<[^>]+>/g, "")).toLowerCase().includes(query));
    cardsEl.innerHTML = "";
    cardsEl.classList.toggle("filtered", !!(query || cat !== "all"));
    list.forEach((d, i) => cardsEl.append(card(d, i)));
    if (!list.length) cardsEl.append(el("p", "empty", "Ничего не нашлось 🤷"));
  }

  /* =====================================================================
     Музыка: Audius (бесплатная открытая музыкальная площадка)
     ===================================================================== */
  const AUDIUS = "https://api.audius.co/v1";
  const APP = "app_name=neon-arcade";
  async function api(path, params = "") {
    const r = await fetch(`${AUDIUS}${path}${path.includes("?") ? "&" : "?"}${APP}${params}`);
    if (!r.ok) throw new Error("audius " + r.status);
    return (await r.json()).data || [];
  }
  // Ссылки на звук: основная + зеркала (узлы Audius иногда падают)
  function streamUrls(s) {
    if (!s || !s.url) return [];
    const path = s.url.replace(/^https?:\/\/[^/]+/, "");
    return [s.url, ...(s.mirrors || []).map((m) => m.replace(/\/$/, "") + path)];
  }
  // Трек Audius → наш формат (то, что сохраняем в «Нравится» и плейлисты)
  const fromAudius = (t) => ({
    aid: t.id, title: t.title, artist: (t.user && t.user.name) || "",
    art: (t.artwork && (t.artwork["480x480"] || t.artwork["150x150"])) || "",
    dur: t.duration || 0, src: `${AUDIUS}/tracks/${t.id}/stream?${APP}`,
    urls: streamUrls(t.stream), at: Date.now(),
  });
  // Перед игрой: свежие ссылки (у сохранённых треков старые подписи уже не действуют)
  async function resolveAudius(aid) {
    const fall = `${AUDIUS}/tracks/${aid}/stream?${APP}`;
    try {
      const r = await fetch(`${AUDIUS}/tracks/${aid}?${APP}`);
      const d = (await r.json()).data;
      return [...streamUrls(d && d.stream), fall];
    } catch (e) { return [fall]; }
  }
  const live = (t) => (t.aid ? { ...t, src: `${AUDIUS}/tracks/${t.aid}/stream?${APP}`, resolve: () => resolveAudius(t.aid) } : t);
  // Ключ трека (для лайков, плейлистов, подсветки) и «трек из интернета»
  const tkey = (t) => (!t ? "" : t.aid ? "a:" + t.aid : t.yt ? "y:" + t.yt : "f:" + t.src);
  const online = (t) => !!t && !!(t.aid || t.yt);
  // Что сохраняем (без пустых полей — облако не любит undefined)
  const slim = (t) => { const o = { title: t.title || "", artist: t.artist || "", art: t.art || "", dur: t.dur || 0 }; if (t.aid) o.aid = t.aid; if (t.yt) o.yt = t.yt; return o; };
  const playable = (t) => t.is_streamable !== false && !t.is_delete;

  // Жанры и настроение: название → что искать на YouTube
  const MOODS = [
    ["🎤 Русский рэп", "русский рэп новинки"], ["🌑 Фонк", "phonk"], ["🎮 Саундтреки игр", "video game ost"], ["☕ Lo-Fi", "lofi hip hop"],
    ["🍭 Поп", "русская поп музыка хиты"], ["🎸 Рок", "русский рок"], ["💔 Грустное", "грустные песни"], ["🔥 Тренды TikTok", "тренды тикток песни"],
    ["🎹 Ремиксы", "ремиксы хиты"], ["🌙 Спокойное", "спокойная музыка для души"], ["🕹️ 8-бит", "8 bit chiptune music"], ["🎬 Аниме", "anime opening"],
  ];

  // Нравится / плейлисты — в store (значит, синхронизируются с облаком)
  const likes = () => store.get("likes", []);
  const isLiked = (t) => !!t && likes().some((x) => tkey(x) === tkey(t));
  function toggleLike(t) {
    if (!t) return;
    if (!online(t)) { toast("Свои треки и так в «Моё» 🙂"); return; }
    const L = likes();
    const on = !isLiked(t);
    const keep = slim(t);
    store.set("likes", on ? [keep, ...L] : L.filter((x) => tkey(x) !== tkey(t)));
    toast(on ? "❤️ Добавлено в «Нравится»" : "Убрано из «Нравится»");
    Sound.play(on ? "pop" : "tap");
    MusicTab.refreshHearts();
    renderMini();
    FP.render();
  }
  const lists = () => store.get("playlists", []);
  function addToList(t) {
    if (!online(t)) { toast("Свой файл нельзя добавить в плейлист"); return; }
    const L = lists();
    const box = el("div", "sheet", `<div class="sheet-box"><h3>Добавить в плейлист</h3><div class="sheet-list"></div>
      <button type="button" class="btn ghost sheet-new">${ico("plus")} Новый плейлист</button><button type="button" class="btn ghost sheet-x">Отмена</button></div>`);
    const lEl = $(".sheet-list", box);
    L.forEach((p, i) => {
      const b = el("button", "sheet-item", `<span>${ico("library")}</span><b>${esc(p.name)}</b><small>${p.tracks.length} тр.</small>`);
      b.type = "button";
      b.addEventListener("click", () => {
        const all = lists();
        if (!all[i].tracks.some((x) => tkey(x) === tkey(t))) all[i].tracks.push(slim(t));
        store.set("playlists", all);
        toast(`Добавлено в «${p.name}»`);
        box.remove();
        if (tab === "music") MusicTab.render();
      });
      lEl.append(b);
    });
    if (!L.length) lEl.append(el("p", "empty", "Плейлистов пока нет"));
    $(".sheet-new", box).addEventListener("click", () => {
      const name = (prompt("Название плейлиста", "Мой плейлист") || "").trim().slice(0, 40);
      if (!name) return;
      store.set("playlists", [...lists(), { name, tracks: [slim(t)] }]);
      toast(`Создан «${name}»`);
      box.remove();
      if (tab === "music") MusicTab.render();
    });
    $(".sheet-x", box).addEventListener("click", () => box.remove());
    box.addEventListener("click", (e) => { if (e.target === box) box.remove(); });
    document.body.append(box);
  }

  // Обложка: картинка или цветной квадрат с нотой
  const artHtml = (t, cls = "art") => (t && t.art
    ? `<img class="${cls}" src="${esc(t.art)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : `<span class="${cls} art-none">${ico("note")}</span>`);

  // Строка трека в списке
  function trackRow(t, i, list, label, opts = {}) {
    const r = el("div", "trk");
    r.dataset.k = tkey(t);
    r.innerHTML = `<button type="button" class="trk-main">${opts.num ? `<span class="trk-n">${i + 1}</span>` : ""}<span class="trk-art">${artHtml(t)}<span class="eqi" aria-hidden="true"><i></i><i></i><i></i></span></span>
      <span class="trk-txt"><b></b><small></small></span><span class="trk-dur">${t.dur ? mmss(t.dur) : ""}</span></button>
      <button type="button" class="trk-like" aria-label="Нравится">${ico("heart")}</button>
      <button type="button" class="trk-more" aria-label="Ещё">${ico("more")}</button>`;
    $("b", r).textContent = t.title;
    $("small", r).textContent = t.artist;
    $(".trk-main", r).addEventListener("click", () => {
      Sound.unlock();
      const cur = Music.current;
      if (cur && tkey(cur) === tkey(t) && Music.label === label) { Music.toggle(); return; }
      Music.playQueue(list.map(live), i, label);
    });
    const like = $(".trk-like", r);
    if (opts.custom) { like.remove(); } else like.addEventListener("click", () => toggleLike(t));
    $(".trk-more", r).addEventListener("click", () => {
      if (opts.custom) { localTrackMenu(t, i, opts); return; }
      if (opts.onRemove) {
        const act = confirm("Убрать трек из этого плейлиста?\n(Отмена — добавить в другой)");
        if (act) { opts.onRemove(i); return; }
      }
      addToList(t);
    });
    return r;
  }
  // Меню своего файла: в плейлист устройства / убрать из плейлиста / удалить с устройства
  function localTrackMenu(t, i, opts) {
    const after = () => (opts.after ? opts.after() : tab === "music" && MusicTab.render());
    const sh = el("div", "sheet", `<div class="sheet-box"><h3></h3><p class="note">Добавить в плейлист устройства</p><div class="sheet-list"></div>
      <button type="button" class="btn ghost s-new">${ico("plus")} Новый плейлист</button>
      ${opts.onRemove ? `<button type="button" class="sheet-item s-out"><span>${ico("close")}</span><b>Убрать из этого плейлиста</b></button>` : ""}
      <button type="button" class="sheet-item s-del"><span>${ico("trash")}</span><b>Удалить файл с устройства</b></button>
      <button type="button" class="btn ghost sheet-x">Отмена</button></div>`);
    $("h3", sh).textContent = t.title;
    const lEl = $(".sheet-list", sh);
    Music.localLists.forEach((l) => {
      const b = el("button", "sheet-item", `<span>${ico("library")}</span><b></b><small>${l.tracks.length} тр.</small>`);
      b.type = "button";
      $("b", b).textContent = l.name;
      b.addEventListener("click", async () => {
        sh.remove();
        const has = l.tracks.some((x) => x.id === t.id);
        if (!has) await Music.updateList(l.id, (x) => { x.ids.push(t.id); return x; });
        toast(has ? `Уже есть в «${l.name}»` : `Добавлено в «${l.name}»`);
        after();
      });
      lEl.append(b);
    });
    if (!Music.localLists.length) lEl.append(el("p", "empty", "Плейлистов устройства пока нет"));
    $(".s-new", sh).addEventListener("click", async () => {
      const name = (prompt("Название плейлиста", "Мои треки") || "").trim().slice(0, 40);
      if (!name) return;
      sh.remove();
      await Music.createList(name, [t.id]);
      toast(`Создан «${name}»`);
      after();
    });
    if (opts.onRemove) $(".s-out", sh).addEventListener("click", () => { sh.remove(); opts.onRemove(i); });
    $(".s-del", sh).addEventListener("click", async () => {
      if (!confirm(`Удалить «${t.title}» с этого устройства? Файл пропадёт из всех плейлистов устройства.`)) return;
      sh.remove();
      await Music.remove(t.id);
      after();
    });
    $(".sheet-x", sh).addEventListener("click", () => sh.remove());
    sh.addEventListener("click", (e) => { if (e.target === sh) sh.remove(); });
    document.body.append(sh);
  }

  function trackList(list, label, opts) {
    const w = el("div", "trk-list");
    list.forEach((t, i) => w.append(trackRow(t, i, list, label, opts)));
    if (!list.length) w.append(el("p", "empty", opts && opts.empty ? opts.empty : "Пусто"));
    return w;
  }

  /* =====================================================================
     YouTube: поиск (YouTube Data API) и плеер (официальный IFrame API)
     ===================================================================== */
  const YT_KEY = "AIzaSyBZIctgt2QEwPlTWVMgDwQ_R1QXykTqIoE"; // ключ YouTube: работает только на 4ixnyata.github.io
  // Ключ привязан к сайту: браузер обязательно должен сообщить YouTube, с какого сайта запрос
  const YTF = { referrerPolicy: "strict-origin-when-cross-origin" };
  const decode = (s) => { const t = document.createElement("textarea"); t.innerHTML = s; return t.value; };
  const isoDur = (s) => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(s || "") || []; return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0); };
  // «Исполнитель - Песня (Official Video)» → { artist, title }
  function cleanYT(title, channel) {
    let t = decode(title).replace(/\s*[([【]\s*(official|оф\w*|lyric|текст|клип|audio|video|music video|mv|hd|4k|премьера|premiere)[^)\]】]*[)\]】]/gi, "").replace(/\s*\|.*$/, "").trim();
    let a = decode(channel).replace(/\s*-\s*Topic$/i, "").replace(/VEVO$/i, "").trim();
    const m = /^(.+?)\s+[-–—]\s+(.+)$/.exec(t);
    if (m) { a = m[1].trim(); t = m[2].trim(); }
    return { title: t || decode(title), artist: a };
  }
  // Кэш поиска на 3 дня: у YouTube дневной лимит запросов
  const ytCache = {
    get(q) { try { const c = JSON.parse(localStorage.getItem("ytc:" + q)); return c && Date.now() - c.t < 3 * 864e5 ? c.v : null; } catch (e) { return null; } },
    set(q, v) {
      try { localStorage.setItem("ytc:" + q, JSON.stringify({ t: Date.now(), v })); } catch (e) {
        // место кончилось — чистим старый кэш
        try { Object.keys(localStorage).filter((k) => k.startsWith("ytc:")).forEach((k) => localStorage.removeItem(k)); } catch (e2) { /* ничего */ }
      }
    },
  };
  async function ytSearch(q) {
    const key = q.toLowerCase().trim();
    const c = ytCache.get(key);
    if (c) return c;
    const p = new URLSearchParams({ part: "snippet", type: "video", videoEmbeddable: "true", maxResults: "25", relevanceLanguage: "ru", q, key: YT_KEY });
    const r = await fetch("https://www.googleapis.com/youtube/v3/search?" + p, YTF);
    const j = await r.json();
    if (!r.ok) {
      const reason = j && j.error && (j.error.errors && j.error.errors[0] && j.error.errors[0].reason || j.error.status);
      const e = new Error("yt " + reason); e.reason = reason || "";
      throw e;
    }
    const items = (j.items || []).filter((it) => it.id && it.id.videoId);
    // Длительность — отдельным дешёвым запросом
    let durs = {};
    try {
      const r2 = await fetch("https://www.googleapis.com/youtube/v3/videos?" + new URLSearchParams({ part: "contentDetails", id: items.map((it) => it.id.videoId).join(","), key: YT_KEY }), YTF);
      const j2 = await r2.json();
      (j2.items || []).forEach((v) => { durs[v.id] = isoDur(v.contentDetails && v.contentDetails.duration); });
    } catch (e) { /* без длительности тоже ок */ }
    const list = items.map((it) => {
      const s = it.snippet, th = s.thumbnails || {};
      const { title, artist } = cleanYT(s.title, s.channelTitle);
      return { yt: it.id.videoId, title, artist, art: (th.high || th.medium || th.default || {}).url || "", dur: durs[it.id.videoId] || 0 };
    }).filter((t) => !t.dur || t.dur < 20 * 60); // часовые сборники не нужны
    ytCache.set(key, list);
    return list;
  }

  // Плеер YouTube: невидимый, пока закрыт большой плеер; в большом плеере — вместо обложки
  const YTP = (() => {
    const box = el("div", "ytbox");
    const slot = el("div");
    box.append(slot);
    document.body.append(box);
    let player = null, ready = null, paused = true, curId = null, timer = 0, startT = 0;
    function api() {
      if (!ready) ready = new Promise((res, rej) => {
        const prev = window.onYouTubeIframeAPIReady;
        window.onYouTubeIframeAPIReady = () => { if (prev) prev(); res(); };
        const s = document.createElement("script");
        s.src = "https://www.youtube.com/iframe_api";
        s.onerror = () => { ready = null; rej(new Error("yt api")); };
        document.head.append(s);
      }).then(() => new Promise((res) => {
        player = new YT.Player(slot, {
          width: "100%", height: "100%",
          playerVars: { playsinline: 1, controls: 0, disablekb: 1, rel: 0, iv_load_policy: 3, fs: 0, modestbranding: 1 },
          events: { onReady: () => { player.setVolume(Math.round(Music.volume * 100)); res(); }, onStateChange: onState, onError: onErr },
        });
      }));
      return ready;
    }
    function tick(on) {
      clearInterval(timer);
      if (on) timer = setInterval(() => Music.notify("time", eng), 300);
    }
    function onState(e) {
      const S = YT.PlayerState;
      if (e.data === S.PLAYING) { paused = false; tick(true); Music.notify("play", eng); Music.notify("playing", eng); }
      else if (e.data === S.PAUSED) { paused = true; tick(false); Music.notify("pause", eng); }
      else if (e.data === S.ENDED) { paused = true; tick(false); Music.notify("ended", eng); }
      else if (e.data === S.BUFFERING) Music.notify("wait", eng);
    }
    function onErr() { paused = true; tick(false); Music.notify("error", eng); }
    const eng = {
      load(id, play) {
        curId = id; paused = !play; startT = Date.now();
        box.classList.add("on");
        api().then(() => {
          if (curId !== id) return;
          if (play) player.loadVideoById(id); else player.cueVideoById(id);
          // На iPhone YouTube иногда не стартует без касания самого видео
          if (play) setTimeout(() => {
            if (curId === id && !paused && player.getPlayerState && player.getPlayerState() !== YT.PlayerState.PLAYING && player.getPlayerState() !== YT.PlayerState.BUFFERING) {
              FP.open();
              toast("Нажми на видео ▶, чтобы запустить");
            }
          }, 3500);
        }).catch(() => { toast("YouTube не загрузился 😕 (в России может понадобиться VPN)"); onErr(); });
        Music.notify("wait", eng);
      },
      play() { paused = false; if (player && player.playVideo) player.playVideo(); },
      pause() { paused = true; if (player && player.pauseVideo) player.pauseVideo(); },
      stop() { paused = true; curId = null; tick(false); box.classList.remove("on"); if (player && player.stopVideo) player.stopVideo(); },
      get paused() { return paused; },
      get time() { return player && player.getCurrentTime ? player.getCurrentTime() || 0 : 0; },
      get dur() { return player && player.getDuration ? player.getDuration() || 0 : 0; },
      seek(s) { if (player && player.seekTo) player.seekTo(s, true); },
      setVol(v) { if (player && player.setVolume) player.setVolume(Math.round(v * 100)); },
    };
    Music.register("yt", eng);
    // Видео поверх обложки в большом плеере
    function place(target) {
      if (!target) { box.classList.remove("show"); box.style.cssText = ""; return; }
      const r = target.getBoundingClientRect();
      box.classList.add("show");
      Object.assign(box.style, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" });
    }
    return { eng, place, warm: () => api().catch(() => {}) };
  })();

  const MusicTab = (() => {
    const box = $('[data-tab="music"]', home);
    box.classList.add("mu");
    box.innerHTML = `<header class="mu-head"><div><small class="mu-hello"></small><h1>Музыка</h1></div>
        <div class="eq" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div></header>
      <label class="search mu-search"><span class="s-ic">${ico("search")}</span><input type="search" placeholder="Что хочешь послушать?" enterkeyhint="search" autocomplete="off"><button type="button" class="mu-clear" aria-label="Очистить" hidden>${ico("close")}</button></label>
      <div class="seg mu-seg"><button type="button" data-v="home">${ico("home")}Главная</button><button type="button" data-v="mine">${ico("library")}Моя музыка</button></div>
      <div class="m-body"></div>`;
    const input = $("input", box), body = $(".m-body", box), clearBtn = $(".mu-clear", box);
    let view = store.get("mus-view", "home"), sTimer = 0, sReq = 0;
    if (view !== "home" && view !== "mine") view = "home";

    function hello() {
      const h = new Date().getHours();
      const g = h < 5 ? "Доброй ночи" : h < 12 ? "Доброе утро" : h < 18 ? "Добрый день" : "Добрый вечер";
      const n = (Arcade.profile && Arcade.profile().nick) || "";
      $(".mu-hello", box).textContent = g + (n ? ", " + n : "") + " 👋";
    }
    Music.on(() => box.classList.toggle("playing", Music.playing));

    $(".seg", box).addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      Sound.play("tap");
      view = b.dataset.v; store.set("mus-view", view);
      input.value = ""; clearBtn.hidden = true;
      render();
    });
    input.addEventListener("keydown", (e) => { if (e.key === "Enter" && input.value.trim()) { clearTimeout(sTimer); input.blur(); search(input.value.trim()); } });
    input.addEventListener("input", () => {
      clearTimeout(sTimer);
      clearBtn.hidden = !input.value;
      // Ищем, когда перестали печатать: у YouTube дневной лимит поисков
      sTimer = setTimeout(() => { if (input.value.trim().length >= 2) search(input.value.trim()); else if (!input.value.trim()) render(); }, 1200);
    });
    clearBtn.addEventListener("click", (e) => { e.preventDefault(); input.value = ""; clearBtn.hidden = true; clearTimeout(sTimer); render(); });

    const loading = () => el("div", "m-load", "<i></i><i></i><i></i>");
    // Понятное сообщение об ошибке YouTube + кнопка «Ещё раз»
    function ytFail(where, e, retry) {
      const r = (e && e.reason) || "";
      const txt = /quota|dailyLimit|rateLimit/i.test(r) ? "Лимит поиска YouTube на сегодня закончился — попробуй завтра. То, что уже искали, работает."
        : /accessNotConfigured|SERVICE_DISABLED|BLOCKED|forbidden|PERMISSION|keyInvalid|ipRefererBlocked/i.test(r) ? "YouTube отказал в доступе 😕 Обнови страницу."
          : "YouTube не отвечает 😕 Проверь интернет (в России может понадобиться VPN).";
      const p = el("div", "m-fail", `<p>${txt}</p><button type="button" class="btn ghost">Ещё раз</button>`);
      $("button", p).addEventListener("click", retry);
      where.replaceChildren(p);
    }
    const playList = (list, i, label) => { if (!list.length) return; Sound.unlock(); Music.playQueue(list.map(live), i, label); };
    const shuffleList = (list, label) => { if (!list.length) return; Music.setShuffle(true); playList(list, (Math.random() * list.length) | 0, label); };
    const totalMin = (list) => Math.round(list.reduce((s, t) => s + (t.dur || 0), 0) / 60);
    const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? b : c);
    const trWord = (n) => `${n} ${plural(n, "трек", "трека", "треков")}`;

    // Обложка плейлиста: коллаж из 4 обложек, одна обложка или градиент с эмодзи
    function cover(tracks, emoji, hue, cls = "cover") {
      const arts = [...new Set((tracks || []).map((t) => t.art).filter(Boolean))];
      if (arts.length >= 4) return `<span class="${cls} collage">${arts.slice(0, 4).map((a) => `<img src="${esc(a)}" alt="" loading="lazy" referrerpolicy="no-referrer">`).join("")}</span>`;
      if (arts.length) return `<span class="${cls}"><img src="${esc(arts[0])}" alt="" loading="lazy" referrerpolicy="no-referrer"></span>`;
      return `<span class="${cls} cover-none" style="--h:${hue}"><b>${emoji}</b></span>`;
    }
    const hueOf = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

    /* ---------- Поиск ---------- */
    function search(q) {
      const my = ++sReq;
      view = "search";
      $$(".seg button", box).forEach((b) => b.classList.remove("on"));
      body.innerHTML = "";
      const holder = el("div");
      holder.append(loading());
      body.append(holder);
      const go = () => {
        if (my !== sReq) return;
        holder.replaceChildren(loading());
        ytSearch(q).then((list) => {
          if (my !== sReq) return;
          holder.innerHTML = "";
          if (!list.length) { holder.append(el("p", "empty", "Ничего не нашлось 🤷 Попробуй написать иначе")); return; }
          // Лучший результат — большой карточкой
          const t = list[0];
          const top = el("section", "m-sec", `<h3>Лучший результат</h3><button type="button" class="mu-top">${artHtml(t, "mu-top-art")}<span class="mu-top-txt"><b></b><small></small></span><span class="mu-top-play">${ico("play")}</span></button>`);
          $("b", top).textContent = t.title;
          $("small", top).textContent = t.artist;
          $(".mu-top", top).addEventListener("click", () => playList(list, 0, q));
          const rest = el("section", "m-sec", "<h3>Треки</h3>");
          rest.append(trackList(list, q));
          holder.append(top, rest);
        }).catch((e) => { if (my === sReq) ytFail(holder, e, () => { ytCache.set(q.toLowerCase().trim(), null); go(); }); });
      };
      go();
    }

    /* ---------- Страница: плейлист / «Любимые» / жанр ---------- */
    function back() { Sound.play("tap"); view = store.get("mus-view", "home"); input.value = ""; clearBtn.hidden = true; render(); scrollTo(0, 0); }
    function pageHead(o) {
      const head = el("div", "mu-page", `<button type="button" class="icon-btn m-back" aria-label="Назад">←</button>
        <div class="mu-page-bg" style="--h:${o.hue}"></div>
        ${o.coverHtml}
        <div class="mu-page-txt"><small>${o.kind}</small><h2></h2><p></p></div>
        <div class="mu-page-btns"><button type="button" class="mu-play" aria-label="Слушать">${ico("play")}</button><button type="button" class="mu-shuf" aria-label="Перемешать">${ico("shuffle")}</button>${o.menu ? `<button type="button" class="mu-menu" aria-label="Ещё">${ico("more")}</button>` : ""}</div>`);
      $("h2", head).textContent = o.title;
      $("p", head).textContent = o.sub;
      $(".m-back", head).addEventListener("click", back);
      return head;
    }
    function openList(which) {
      // which: "likes" или номер плейлиста
      view = "page";
      $$(".seg button", box).forEach((b) => b.classList.remove("on"));
      const isLikes = which === "likes";
      const p = isLikes ? { name: "Любимые треки", tracks: likes() } : lists()[which];
      if (!p) { back(); return; }
      body.innerHTML = "";
      const head = pageHead({
        kind: isLikes ? "плейлист" : "твой плейлист", title: p.name,
        sub: p.tracks.length ? `${trWord(p.tracks.length)} · ${totalMin(p.tracks)} мин` : "пока пусто",
        hue: isLikes ? 290 : hueOf(p.name), menu: !isLikes,
        coverHtml: isLikes ? `<span class="cover cover-likes"><b>${ico("heart")}</b></span>` : cover(p.tracks, ico("headphones"), hueOf(p.name)),
      });
      $(".mu-play", head).addEventListener("click", () => playList(p.tracks, 0, p.name));
      $(".mu-shuf", head).addEventListener("click", () => shuffleList(p.tracks, p.name));
      if (!isLikes) $(".mu-menu", head).addEventListener("click", () => listMenu(which));
      body.append(head);
      body.append(trackList(p.tracks, p.name, {
        num: true,
        empty: isLikes ? "Жми сердечко у любого трека — и он появится здесь" : "Найди трек через поиск и добавь его через три точки справа",
        onRemove: isLikes ? null : (k) => { const a = lists(); a[which].tracks.splice(k, 1); store.set("playlists", a); openList(which); },
      }));
      scrollTo(0, 0);
    }
    function listMenu(i) {
      const p = lists()[i];
      const sh = el("div", "sheet", `<div class="sheet-box"><h3></h3>
        <button type="button" class="sheet-item s-ren"><span>${ico("edit")}</span><b>Переименовать</b></button>
        <button type="button" class="sheet-item s-del"><span>${ico("trash")}</span><b>Удалить плейлист</b></button>
        <button type="button" class="btn ghost sheet-x">Отмена</button></div>`);
      $("h3", sh).textContent = p.name;
      $(".s-ren", sh).addEventListener("click", () => {
        const name = (prompt("Новое название", p.name) || "").trim().slice(0, 40);
        sh.remove();
        if (!name) return;
        const a = lists(); a[i].name = name; store.set("playlists", a); openList(i);
      });
      $(".s-del", sh).addEventListener("click", () => {
        sh.remove();
        if (!confirm(`Удалить плейлист «${p.name}»?`)) return;
        const a = lists(); a.splice(i, 1); store.set("playlists", a);
        view = "mine"; store.set("mus-view", "mine"); render();
      });
      $(".sheet-x", sh).addEventListener("click", () => sh.remove());
      sh.addEventListener("click", (e) => { if (e.target === sh) sh.remove(); });
      document.body.append(sh);
    }
    function openMood(i) {
      const [name, q] = MOODS[i];
      view = "page";
      $$(".seg button", box).forEach((b) => b.classList.remove("on"));
      body.innerHTML = "";
      const emoji = name.split(" ")[0], title = name.slice(emoji.length + 1);
      const head = pageHead({ kind: "подборка", title, sub: "с YouTube", hue: (i * 47) % 360, coverHtml: `<span class="cover cover-none" style="--h:${(i * 47) % 360}"><b>${emoji}</b></span>` });
      body.append(head);
      const holder = el("div");
      holder.append(loading());
      body.append(holder);
      scrollTo(0, 0);
      const go = () => ytSearch(q).then((list) => {
        holder.replaceChildren(trackList(list, title, { num: true }));
        $(".mu-play", head).onclick = () => playList(list, 0, title);
        $(".mu-shuf", head).onclick = () => shuffleList(list, title);
        $("p", head).textContent = `${trWord(list.length)} · с YouTube`;
      }).catch((e) => ytFail(holder, e, go));
      go();
    }
    function newList(after) {
      const name = (prompt("Название плейлиста", "Мой плейлист") || "").trim().slice(0, 40);
      if (!name) return;
      store.set("playlists", [...lists(), { name, tracks: [] }]);
      toast(`Создан «${name}» ✨`);
      after();
    }

    /* ---------- Главная ---------- */
    let heroEl = null;
    function renderHero() {
      if (!heroEl || !heroEl.isConnected) return;
      const t = Music.current;
      heroEl.hidden = !t;
      if (!t) return;
      $(".mu-hero-bg", heroEl).style.backgroundImage = t.art ? `url("${String(t.art).replace(/"/g, "")}")` : "";
      $(".mu-hero-art", heroEl).innerHTML = t.art ? `<img src="${esc(t.art)}" alt="" referrerpolicy="no-referrer">` : `<b>${ico("note")}</b>`;
      $(".mu-hero-txt b", heroEl).textContent = t.title;
      $(".mu-hero-txt small", heroEl).textContent = t.artist;
      setIco($(".mu-hero-play", heroEl), Music.playing ? "pause" : "play");
      heroEl.classList.toggle("on", Music.playing);
    }
    Music.on(renderHero);
    function renderHome() {
      body.innerHTML = "";
      // Сейчас играет
      heroEl = el("section", "mu-hero", `<div class="mu-hero-bg"></div><button type="button" class="mu-hero-open"><span class="mu-hero-art"></span>
        <span class="mu-hero-txt"><em>Сейчас играет <span class="eq mini"><i></i><i></i><i></i></span></em><b></b><small></small></span></button>
        <button type="button" class="mu-hero-play" aria-label="Играть"></button>`);
      $(".mu-hero-open", heroEl).addEventListener("click", () => FP.open());
      $(".mu-hero-play", heroEl).addEventListener("click", () => { Sound.unlock(); Music.toggle(); });
      body.append(heroEl);
      renderHero();
      // Ничего не играет — подсказка, с чего начать
      if (!Music.current) {
        const w = el("section", "mu-welcome", `<b>${ico("headphones")}</b><h3>Найди любимые треки</h3><p>Напиши в поиске песню или исполнителя, жми сердечко и собирай свои плейлисты — они сохраняются в аккаунте.</p>`);
        body.append(w);
      }
      // Твои плейлисты — быстрый доступ
      const L = likes(), P = lists();
      const ps = el("section", "m-sec", "<h3>Твои плейлисты</h3><div class=\"h-scroll\"></div>");
      const sc = $(".h-scroll", ps);
      sc.append(listCard("likes", "Любимые треки", L, true));
      P.forEach((p, i) => sc.append(listCard(i, p.name, p.tracks)));
      const nb = el("button", "pl-tile pl-new", `<span class="cover"><b>${ico("plus")}</b></span><b>Новый плейлист</b>`);
      nb.type = "button";
      nb.addEventListener("click", () => newList(render));
      sc.append(nb);
      body.append(ps);
      // Жанры и настроение
      const gs = el("section", "m-sec", "<h3>🎭 Жанры и настроение</h3><div class=\"moods\"></div>");
      MOODS.forEach(([name], i) => {
        const emoji = name.split(" ")[0];
        const b = el("button", "mood", `<b></b><span>${emoji}</span>`);
        b.type = "button";
        $("b", b).textContent = name.slice(emoji.length + 1);
        b.style.setProperty("--h", (i * 47) % 360);
        b.style.setProperty("--i", i);
        b.addEventListener("click", () => { Sound.play("tap"); openMood(i); });
        $(".moods", gs).append(b);
      });
      body.append(gs);
    }
    // Карточка плейлиста (обложка + название + сколько треков)
    function listCard(which, name, tracks, isLikes) {
      const b = el("button", "pl-tile", `${isLikes ? `<span class="cover cover-likes"><b>${ico("heart")}</b></span>` : cover(tracks, ico("headphones"), hueOf(name))}<b></b><small>${trWord(tracks.length)}</small>`);
      b.type = "button";
      $(":scope > b", b).textContent = name;
      b.addEventListener("click", () => { Sound.play("tap"); openList(which); });
      return b;
    }

    /* ---------- Моя музыка ---------- */
    function renderMine() {
      body.innerHTML = "";
      const L = likes(), P = lists();
      const s = el("section", "m-sec", `<h3>Плейлисты <small>${P.length + 1}</small></h3><div class="pl-grid"></div>`);
      const g = $(".pl-grid", s);
      g.append(listCard("likes", "Любимые треки", L, true));
      P.forEach((p, i) => g.append(listCard(i, p.name, p.tracks)));
      const nb = el("button", "pl-tile pl-new", `<span class="cover"><b>${ico("plus")}</b></span><b>Новый плейлист</b><small>создать</small>`);
      nb.type = "button";
      nb.addEventListener("click", () => newList(renderMine));
      g.append(nb);
      const C = Cloud();
      const note = el("p", "note", C && C.user ? "☁️ Плейлисты сохраняются в твоём аккаунте" : "Войди в Профиле — и плейлисты будут на всех твоих устройствах");
      body.append(s, note);
      // Свои файлы с устройства: плейлисты устройства + все файлы
      const files = Music.library, LL = Music.localLists;
      const fs = el("details", "mu-files", `<summary>${ico("folder")}Файлы с этого устройства <small>${files.length}</small></summary>`);
      fs.open = filesOpen;
      fs.addEventListener("toggle", () => { filesOpen = fs.open; });
      if (files.length) {
        const lg = el("div", "pl-grid");
        LL.forEach((l) => lg.append(localCard(l)));
        const ln = el("button", "pl-tile pl-new", `<span class="cover"><b>${ico("plus")}</b></span><b>Новый плейлист</b><small>из своих файлов</small>`);
        ln.type = "button";
        ln.addEventListener("click", () => {
          const name = (prompt("Название плейлиста", "Мои треки") || "").trim().slice(0, 40);
          if (name) Music.createList(name).then(() => { toast(`Создан «${name}»`); renderMine(); });
        });
        lg.append(ln);
        fs.append(el("h4", "mu-sub", "Плейлисты устройства"), lg, el("h4", "mu-sub", "Все файлы"));
        fs.append(trackList(files, "Мои треки", { custom: true, after: renderMine }));
        $$(".trk-main", fs).forEach((b, i) => { b.onclick = (e) => { e.stopImmediatePropagation(); Sound.unlock(); Music.playLibrary(i); }; });
      }
      const add = el("label", "btn ghost", `${ico("plus")} Добавить mp3 с устройства<input type="file" accept="audio/*" multiple hidden>`);
      $("input", add).addEventListener("change", (e) => {
        const n = e.target.files.length;
        if (n) toast("Добавляю…");
        Music.add([...e.target.files]).then((k) => { toast(k ? `Добавлено файлов: ${k}` : "Это не похоже на музыку"); if (view === "mine") renderMine(); });
        e.target.value = "";
      });
      fs.append(add, el("p", "note", "Эти файлы хранятся только в этом браузере — не в аккаунте. При выходе из аккаунта они остаются. Название, исполнитель и обложка берутся из самого mp3"));
      body.append(fs);
    }
    let filesOpen = false;
    function localCard(l) {
      const b = el("button", "pl-tile", `${cover(l.tracks, ico("headphones"), hueOf(l.name))}<b></b><small>${trWord(l.tracks.length)}</small>`);
      b.type = "button";
      $(":scope > b", b).textContent = l.name;
      b.addEventListener("click", () => { Sound.play("tap"); openLocalList(l.id); });
      return b;
    }
    // Плейлист из своих файлов (живёт только на этом устройстве)
    function openLocalList(id) {
      const l = Music.localLists.find((x) => x.id === id);
      if (!l) { back(); return; }
      view = "page";
      $$(".seg button", box).forEach((b) => b.classList.remove("on"));
      body.innerHTML = "";
      const hue = hueOf(l.name);
      const head = pageHead({ kind: "плейлист устройства", title: l.name, sub: l.tracks.length ? trWord(l.tracks.length) : "пока пусто", hue, menu: true, coverHtml: cover(l.tracks, ico("headphones"), hue) });
      $(".mu-play", head).addEventListener("click", () => playList(l.tracks, 0, l.name));
      $(".mu-shuf", head).addEventListener("click", () => shuffleList(l.tracks, l.name));
      $(".mu-menu", head).addEventListener("click", () => localListMenu(l));
      body.append(head, trackList(l.tracks, l.name, {
        num: true, custom: true,
        empty: "Добавь сюда свои файлы: три точки у трека → выбери этот плейлист",
        onRemove: (k) => Music.updateList(id, (x) => { x.ids.splice(k, 1); return x; }).then(() => openLocalList(id)),
        after: () => openLocalList(id),
      }));
      scrollTo(0, 0);
    }
    function localListMenu(l) {
      const sh = el("div", "sheet", `<div class="sheet-box"><h3></h3>
        <button type="button" class="sheet-item s-ren"><span>${ico("edit")}</span><b>Переименовать</b></button>
        <button type="button" class="sheet-item s-del"><span>${ico("trash")}</span><b>Удалить плейлист</b><small>файлы останутся</small></button>
        <button type="button" class="btn ghost sheet-x">Отмена</button></div>`);
      $("h3", sh).textContent = l.name;
      $(".s-ren", sh).addEventListener("click", () => {
        sh.remove();
        const name = (prompt("Новое название", l.name) || "").trim().slice(0, 40);
        if (name) Music.updateList(l.id, (x) => { x.name = name; return x; }).then(() => openLocalList(l.id));
      });
      $(".s-del", sh).addEventListener("click", () => {
        sh.remove();
        if (!confirm(`Удалить плейлист «${l.name}»? Сами файлы останутся.`)) return;
        Music.updateList(l.id, () => null).then(() => { view = "mine"; store.set("mus-view", "mine"); filesOpen = true; render(); });
      });
      $(".sheet-x", sh).addEventListener("click", () => sh.remove());
      sh.addEventListener("click", (e) => { if (e.target === sh) sh.remove(); });
      document.body.append(sh);
    }

    function render() {
      hello();
      if (view === "search" || view === "page") view = store.get("mus-view", "home");
      $$(".seg button", box).forEach((b) => b.classList.toggle("on", b.dataset.v === view));
      if (input.value.trim()) return search(input.value.trim());
      if (view === "mine") renderMine(); else renderHome();
    }
    // Сердечки и «сейчас играет» без перерисовки всего списка
    function refreshHearts() {
      const cur = Music.current;
      $$(".trk", box).forEach((r) => {
        const k = r.dataset.k;
        const liked = likes().some((x) => tkey(x) === k);
        const lk = $(".trk-like", r);
        if (lk) lk.classList.toggle("on", liked);
        r.classList.toggle("cur", !!cur && tkey(cur) === k);
        r.classList.toggle("playing", !!cur && tkey(cur) === k && Music.playing);
      });
    }
    new MutationObserver(() => refreshHearts()).observe(body, { childList: true, subtree: true });
    Music.on(refreshHearts);
    return { render, refreshHearts };
  })();

  /* =====================================================================
     Мини-плеер (над нижним меню) и большой плеер
     ===================================================================== */
  const player = $("#player");
  player.innerHTML = `<div class="mp-prog"><i></i></div>
    <div class="mp-row"><button type="button" class="mp-open">${artHtml(null, "mp-art")}<span class="mp-txt"><b>Музыка</b><small>выбери трек</small></span></button>
    <button type="button" class="mp-like" aria-label="Нравится">${ico("heart")}</button>
    <button type="button" class="pl-btn mp-play" aria-label="Играть" data-ic="play">${ico("play")}</button>
    <button type="button" class="pl-btn mp-next" aria-label="Следующий">${ico("next")}</button></div>`;
  player.hidden = true;
  const mpBar = $(".mp-prog i", player);
  $(".mp-play", player).addEventListener("click", () => { Sound.unlock(); Music.toggle(); });
  $(".mp-next", player).addEventListener("click", () => Music.next());
  $(".mp-like", player).addEventListener("click", () => toggleLike(Music.current));
  $(".mp-open", player).addEventListener("click", () => FP.open());
  let lastArt = null;
  function renderMini() {
    const t = Music.current;
    setIco($(".mp-play", player), Music.playing ? "pause" : "play");
    $(".mp-txt b", player).textContent = t ? t.title : "Музыка";
    $(".mp-txt small", player).textContent = t ? t.artist : "выбери трек";
    const art = t && t.art ? t.art : "";
    if (art !== lastArt) { lastArt = art; $(".mp-art", player).outerHTML = artHtml(t, "mp-art"); }
    const lk = $(".mp-like", player);
    const liked = isLiked(t);
    lk.classList.toggle("on", liked);
    lk.hidden = !online(t);
    player.classList.toggle("playing", Music.playing);
    // Мини-плеер появляется, только когда есть что играть
    player.hidden = !t;
    document.documentElement.classList.toggle("has-mp", !!t);
  }
  Music.on(renderMini);
  Music.on(() => FP.render());
  Music.onTime(() => {
    const d = Music.duration;
    mpBar.style.width = d ? Math.min(100, (Music.time / d) * 100) + "%" : "0";
    FP.time();
  });
  // Пока трек грузится — пульсирует кнопка
  Music.onWait((on) => player.classList.toggle("wait", on));
  Music.on(() => { if (!Music.playing) player.classList.remove("wait"); });

  const FP = (() => {
    const fp = $("#fullplayer");
    fp.innerHTML = `<div class="fp-bg"></div><div class="fp-in">
      <div class="fp-top"><button type="button" class="icon-btn fp-x" aria-label="Свернуть">${ico("down")}</button><span class="fp-label"></span><button type="button" class="icon-btn fp-q" aria-label="Очередь">${ico("queue")}</button></div>
      <div class="fp-art-wrap"><div class="fp-art"></div></div>
      <div class="fp-meta"><div><b class="fp-title"></b><small class="fp-artist"></small></div><button type="button" class="fp-like" aria-label="Нравится">${ico("heart")}</button></div>
      <input class="fp-seek" type="range" min="0" max="1000" value="0" aria-label="Перемотка">
      <div class="fp-times"><span class="fp-cur">0:00</span><span class="fp-dur">0:00</span></div>
      <div class="fp-ctrl">
        <button type="button" class="fp-sh" aria-label="Перемешать">${ico("shuffle")}</button>
        <button type="button" class="fp-prev" aria-label="Назад">${ico("prev")}</button>
        <button type="button" class="fp-play" aria-label="Играть" data-ic="play">${ico("play")}</button>
        <button type="button" class="fp-next" aria-label="Вперёд">${ico("next")}</button>
        <button type="button" class="fp-rep" aria-label="Повтор" data-ic="repeat">${ico("repeat")}</button>
      </div>
      <div class="fp-extra"><button type="button" class="fp-add">${ico("plus")}<span>В плейлист</span></button><label class="fp-vol pc-only">${ico("vol")}<input type="range" min="0" max="1" step="0.05"></label></div>
      <div class="fp-queue" hidden><h3>Очередь</h3><div class="fp-qlist"></div></div>
    </div>`;
    const seek = $(".fp-seek", fp);
    let seeking = false;
    $(".fp-x", fp).addEventListener("click", () => close());
    $(".fp-play", fp).addEventListener("click", () => { Sound.unlock(); Music.toggle(); });
    $(".fp-next", fp).addEventListener("click", () => Music.next());
    $(".fp-prev", fp).addEventListener("click", () => Music.prev());
    $(".fp-sh", fp).addEventListener("click", () => { Music.setShuffle(!Music.shuffle); toast(Music.shuffle ? "Перемешивание включено" : "Перемешивание выключено"); });
    $(".fp-rep", fp).addEventListener("click", () => {
      const nx = { all: "one", one: "off", off: "all" }[Music.repeat];
      Music.setRepeat(nx);
      toast({ all: "Повтор очереди", one: "Повтор трека", off: "Без повтора" }[nx]);
    });
    $(".fp-like", fp).addEventListener("click", () => toggleLike(Music.current));
    $(".fp-add", fp).addEventListener("click", () => addToList(Music.current));
    $(".fp-q", fp).addEventListener("click", () => { const q = $(".fp-queue", fp); q.hidden = !q.hidden; if (!q.hidden) { renderQueue(); q.scrollIntoView({ behavior: "smooth" }); } });
    const vol = $(".fp-vol input", fp);
    vol.value = Music.volume;
    vol.addEventListener("input", () => Music.setVol(+vol.value));
    seek.addEventListener("input", () => { seeking = true; const d = Music.duration; if (d) $(".fp-cur", fp).textContent = mmss((seek.value / 1000) * d); });
    seek.addEventListener("change", () => { const d = Music.duration; if (d) Music.seek((seek.value / 1000) * d); seeking = false; });
    // Свайп вниз — свернуть
    let y0 = null;
    fp.addEventListener("touchstart", (e) => { if (e.target.closest(".fp-art-wrap, .fp-top")) y0 = e.touches[0].clientY; }, { passive: true });
    fp.addEventListener("touchend", (e) => { if (y0 !== null && e.changedTouches[0].clientY - y0 > 90) close(); y0 = null; });
    // Видео YouTube лежит поверх обложки и едет вместе с ней
    const placeVideo = () => YTP.place(!fp.hidden && Music.engine === "yt" && Music.current && Music.current.yt ? $(".fp-art", fp) : null);
    fp.addEventListener("scroll", placeVideo, { passive: true });
    addEventListener("resize", placeVideo);

    function renderQueue() {
      const q = $(".fp-qlist", fp);
      q.innerHTML = "";
      Music.list.forEach((t, i) => {
        const b = el("button", "fp-qi" + (i === Music.idx ? " cur" : ""), `${artHtml(t, "art")}<span><b></b><small></small></span>`);
        b.type = "button";
        $("b", b).textContent = t.title;
        $("small", b).textContent = t.artist;
        b.addEventListener("click", () => Music.select(i));
        q.append(b);
      });
    }
    let lastFpArt = null;
    function render() {
      if (fp.hidden) return;
      const t = Music.current;
      $(".fp-label", fp).textContent = Music.label || "Сейчас играет";
      $(".fp-title", fp).textContent = t ? t.title : "Ничего не играет";
      $(".fp-artist", fp).textContent = t ? t.artist : "Выбери трек в разделе «Музыка»";
      const art = t && t.art ? t.art : "";
      if (art !== lastFpArt) {
        lastFpArt = art;
        $(".fp-art", fp).innerHTML = art ? `<img src="${esc(art)}" alt="" referrerpolicy="no-referrer">` : `<span class="art-none">${ico("note")}</span>`;
        $(".fp-bg", fp).style.backgroundImage = art ? `url("${art.replace(/"/g, "")}")` : "";
      }
      setIco($(".fp-play", fp), Music.playing ? "pause" : "play");
      fp.classList.toggle("playing", Music.playing);
      $(".fp-sh", fp).classList.toggle("on", Music.shuffle);
      const rp = $(".fp-rep", fp);
      setIco(rp, Music.repeat === "one" ? "repeat1" : "repeat");
      rp.classList.toggle("on", Music.repeat !== "off");
      const liked = isLiked(t), lk = $(".fp-like", fp);
      lk.classList.toggle("on", liked);
      lk.hidden = !online(t);
      $(".fp-add", fp).hidden = !online(t);
      if (!$(".fp-queue", fp).hidden) renderQueue();
      placeVideo();
      time();
    }
    function time() {
      if (fp.hidden) return;
      const d = Music.duration, now = Music.time;
      if (!seeking) {
        seek.value = d ? (now / d) * 1000 : 0;
        $(".fp-cur", fp).textContent = mmss(now);
      }
      seek.style.setProperty("--p", (seek.value / 10) + "%");
      $(".fp-dur", fp).textContent = mmss(d);
    }
    function open() {
      Sound.play("tap");
      fp.hidden = false;
      document.documentElement.classList.add("fp-on");
      document.documentElement.classList.remove("pl-open");
      lastFpArt = null;
      render();
      setTimeout(placeVideo, 320); // после анимации открытия
    }
    function close() {
      fp.hidden = true;
      document.documentElement.classList.remove("fp-on");
      YTP.place(null);
    }
    addEventListener("keydown", (e) => { if (e.key === "Escape" && !fp.hidden) { e.stopImmediatePropagation(); close(); } }, true);
    return { open, close, render, time };
  })();
  Arcade.FP = FP;

  /* =====================================================================
     Рейтинг
     ===================================================================== */
  const topBox = $('[data-tab="top"]', home);
  let topGame = store.get("top-game", "");
  function myRecords() {
    // Все свои рекорды по всем играм и режимам
    const out = [];
    defs.forEach((d) => {
      if (d.noBest) return;
      (d.modes || [{ id: "", label: "" }]).forEach((m) => {
        const b = Arcade.getBest(d, m.id);
        if (b !== null) out.push({ d, mode: m.id, label: m.label || "", v: b });
      });
    });
    return out;
  }
  function renderTop() {
    const C = Cloud();
    const games = defs.filter((d) => !d.noBest);
    if (!games.some((d) => d.id === topGame)) topGame = games[0] ? games[0].id : "";
    const d = games.find((x) => x.id === topGame);
    topBox.innerHTML = `<header class="sec-head"><h1>Рейтинг</h1><p>${C && C.enabled ? "лучшие игроки по каждой игре" : "твои рекорды"}</p></header>`;
    if (C && C.enabled) {
      const pick = el("div", "top-pick", `<select class="top-game">${games.map((g) => `<option value="${g.id}"${g.id === topGame ? " selected" : ""}>${g.emoji} ${esc(g.name)}</option>`).join("")}</select>`);
      const modes = d && d.modes && d.modes.length > 1 ? d.modes : null;
      let mode = store.get("top-mode-" + topGame, modes ? modes[0].id : "");
      if (modes && !modes.some((m) => m.id === mode)) mode = modes[0].id;
      if (modes) pick.insertAdjacentHTML("beforeend", `<select class="top-mode">${modes.map((m) => `<option value="${m.id}"${m.id === mode ? " selected" : ""}>${esc(m.label)}</option>`).join("")}</select>`);
      topBox.append(pick);
      $(".top-game", pick).addEventListener("change", (e) => { topGame = e.target.value; store.set("top-game", topGame); renderTop(); });
      if (modes) $(".top-mode", pick).addEventListener("change", (e) => { store.set("top-mode-" + topGame, e.target.value); renderTop(); });
      const holder = el("div", "top-list");
      holder.append(el("div", "m-load", "<i></i><i></i><i></i>"));
      topBox.append(holder);
      if (!C.user) topBox.insertBefore(el("p", "top-hint", `Войди в профиле, чтобы попасть в таблицу`), holder);
      C.board(Arcade.bestKey(d, modes ? mode : "")).then((rowsList) => {
        holder.innerHTML = "";
        if (!rowsList.length) { holder.append(el("p", "empty", "Тут пока никого. Стань первым! 🚀")); return; }
        const lower = !!d.lower;
        rowsList.sort((a, b) => (lower ? a.s - b.s : b.s - a.s));
        rowsList.slice(0, 50).forEach((r, i) => {
          const me = C.user && r.uid === C.user.uid;
          const li = el("div", "top-row" + (me ? " me" : ""), `<span class="top-n">${i < 3 ? ["🥇", "🥈", "🥉"][i] : i + 1}</span><span class="top-av">${esc(r.a || "🙂")}</span><b></b><span class="top-s">${esc(Arcade.fmt(d, r.s))}</span>`);
          $("b", li).textContent = r.n || "Игрок";
          holder.append(li);
        });
      }).catch(() => { holder.innerHTML = ""; holder.append(el("p", "empty", "Не удалось загрузить рейтинг 😕")); });
    }
    // Свои рекорды — всегда
    const recs = myRecords();
    const s = el("section", "m-sec", `<h3>Мои рекорды</h3>`);
    if (!recs.length) s.append(el("p", "empty", "Пока пусто — поиграй во что-нибудь 🎮"));
    recs.forEach((r) => {
      const a = el("a", "top-row", `<span class="top-av">${r.d.emoji}</span><b></b><span class="top-s">${esc(Arcade.fmt(r.d, r.v))}</span>`);
      a.href = "#" + r.d.id;
      $("b", a).textContent = r.d.name + (r.label ? " · " + r.label.replace(/<[^>]+>/g, "") : "");
      s.append(a);
    });
    topBox.append(s);
  }

  /* =====================================================================
     Профиль
     ===================================================================== */
  const meBox = $('[data-tab="me"]', home);
  const AVATARS = ["😎", "🦊", "🐱", "🐼", "🐸", "🦄", "👾", "🤖", "👻", "🐲", "🦁", "🐧", "🍕", "⚡", "🌸", "💎", "🔥", "🎧", "🚀", "👑"];
  let installEvt = null;
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvt = e; if (tab === "me") renderMe(); });
  const standalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

  function profile() {
    let p = store.get("profile", null);
    if (!p) { p = { nick: "", avatar: AVATARS[(Math.random() * AVATARS.length) | 0] }; store.set("profile", p); } // аватар выбираем один раз
    return p;
  }
  Arcade.profile = profile;

  function renderMe() {
    const C = Cloud();
    const p = profile();
    const recs = myRecords();
    const salon = store.get("salon", {});
    meBox.innerHTML = `<header class="sec-head"><h1>Профиль</h1></header>
      <div class="me-card">
        <button type="button" class="me-av" aria-label="Сменить аватар">${esc(p.avatar)}</button>
        <div class="me-name"><input class="me-nick" maxlength="20" placeholder="Твой ник" value="${esc(p.nick)}"><small class="me-acc"></small></div>
      </div>
      <div class="me-avs" hidden>${AVATARS.map((a) => `<button type="button">${a}</button>`).join("")}</div>
      <div class="me-stats">
        <div><b>${recs.length}</b><small>рекордов</small></div>
        <div><b>${new Set(recs.map((r) => r.d.id)).size}</b><small>игр с рекордом</small></div>
        <div><b>${likes().length}</b><small>любимых треков</small></div>
        <div><b>${salon.coins || 0}</b><small>💰 в салоне</small></div>
      </div>
      <section class="m-sec me-cloud"></section>
      <section class="m-sec me-app"></section>
      <section class="m-sec"><h3>Настройки</h3>
        <button type="button" class="set-row set-sound"><span>Звуки в играх</span><b></b></button>
      </section>
      <p class="foot">Аркада · сделано с ❤️</p>`;
    const avs = $(".me-avs", meBox);
    $(".me-av", meBox).addEventListener("click", () => { Sound.play("tap"); avs.hidden = !avs.hidden; });
    avs.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      store.set("profile", { ...profile(), avatar: b.textContent });
      Sound.play("pop");
      renderMe();
      if (C && C.user) C.saveProfile();
    });
    const nick = $(".me-nick", meBox);
    nick.addEventListener("change", () => {
      store.set("profile", { ...profile(), nick: nick.value.trim().slice(0, 20) });
      toast("Ник сохранён ✅");
      if (C && C.user) C.saveProfile();
    });
    // Аккаунт
    const cl = $(".me-cloud", meBox);
    if (C && C.enabled) C.renderAccount(cl, $(".me-acc", meBox));
    else cl.innerHTML = `<h3>☁️ Аккаунт</h3><p class="note">Вход и общий рейтинг скоро появятся. Пока всё хранится на этом устройстве.</p>`;
    // Приложение
    const ap = $(".me-app", meBox);
    if (standalone()) ap.innerHTML = `<h3>📱 Приложение</h3><p class="note">✅ Аркада установлена как приложение</p>`;
    else if (installEvt) {
      ap.innerHTML = `<h3>📱 Приложение</h3><button type="button" class="btn">📲 Установить на телефон</button><p class="note">Иконка на экране, во весь экран, игры работают без интернета</p>`;
      $("button", ap).addEventListener("click", async () => { installEvt.prompt(); try { await installEvt.userChoice; } catch (e) { /* закрыли */ } installEvt = null; renderMe(); });
    } else if (isIOS) {
      ap.innerHTML = `<h3>📱 Приложение</h3><p class="note">На iPhone: открой сайт в Safari → нажми <b>Поделиться</b> <span class="ios-ic">⬆️</span> → <b>«На экран „Домой“»</b>.</p>`;
    } else {
      ap.innerHTML = `<h3>📱 Приложение</h3><p class="note">Открой меню браузера (⋮) → <b>«Установить приложение»</b> или <b>«Добавить на главный экран»</b>.</p>`;
    }
    const ss = $(".set-sound", meBox);
    const syncS = () => { $("b", ss).textContent = Sound.on ? "Вкл" : "Выкл"; ss.classList.toggle("on", Sound.on); };
    ss.addEventListener("click", () => { Sound.toggle(); syncS(); Sound.play("tap"); const sb = $("#sound"); setIco($("#sound"), Sound.on ? "vol" : "mute"); });
    syncS();
  }
  Arcade.rerender = () => { if (!document.documentElement.classList.contains("in-game")) renderTab(tab); };

  /* =====================================================================
     Запуск
     ===================================================================== */
  // Вкладка открыта по ссылке: …/#music, #top, #me
  const h = location.hash.slice(1);
  if (TABS.some((t) => t.id === h)) { tab = h; history.replaceState(null, "", location.pathname + location.search); }
  setTab(tab);
  renderMini();

  // Офлайн и установка: service worker
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));
  }
})();
