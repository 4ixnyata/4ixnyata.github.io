/* =====================================================================
   АРКАДА — «оболочка» сайта
   Нижнее меню (Игры / Музыка / Рейтинг / Профиль), главная с поиском и
   категориями, музыка из Audius как в Spotify, мини- и большой плеер,
   установка как приложение (PWA). Облако и вход — в js/cloud.js.
   ===================================================================== */
(() => {
  "use strict";
  const { store, Sound, Music, defs } = Arcade;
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
    { id: "games", icon: "🎮", label: "Игры" },
    { id: "music", icon: "🎵", label: "Музыка" },
    { id: "top", icon: "🏆", label: "Рейтинг" },
    { id: "me", icon: "👤", label: "Профиль" },
  ];
  let tab = store.get("tab", "games");
  if (!TABS.some((t) => t.id === tab)) tab = "games";
  const tabbar = $("#tabbar");
  tabbar.innerHTML = TABS.map((t) => `<button type="button" data-t="${t.id}"><i>${t.icon}</i><span>${t.label}</span></button>`).join("");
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
  tools.innerHTML = `<label class="search"><span>🔍</span><input type="search" placeholder="Найти игру…" enterkeyhint="search" autocomplete="off"></label>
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
        <button type="button" class="c-fav${fav ? " on" : ""}" aria-label="В избранное">${fav ? "★" : "☆"}</button>`;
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
    // Ряды «Избранное» и «Недавние» — только без поиска и фильтра
    rows.innerHTML = "";
    if (!query && cat === "all") {
      const f = row("⭐ Избранное", favs().map(byId).filter(Boolean));
      const r = row("🕘 Недавние", store.get("recent", []).map(byId).filter(Boolean));
      if (f) rows.append(f);
      if (r) rows.append(r);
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
  const playable = (t) => t.is_streamable !== false && !t.is_delete;

  const GENRES = [
    ["Hip-Hop/Rap", "🎤 Хип-хоп"], ["Electronic", "⚡ Электроника"], ["Pop", "🍭 Поп"], ["Lo-Fi", "☕ Lo-Fi"],
    ["Rock", "🎸 Рок"], ["R&B/Soul", "💜 R&B"], ["House", "🏠 House"], ["Trap", "🔥 Трэп"], ["Techno", "🌀 Техно"],
    ["Dubstep", "💥 Дабстеп"], ["Drum & Bass", "🥁 DnB"], ["Latin", "💃 Латино"], ["Ambient", "🌙 Эмбиент"],
    ["Alternative", "🎧 Альтернатива"], ["Jazz", "🎷 Джаз"], ["Classical", "🎻 Классика"], ["Soundtrack", "🎬 Саундтреки"], ["Metal", "🤘 Метал"],
  ];

  // Нравится / плейлисты — в store (значит, синхронизируются с облаком)
  const likes = () => store.get("likes", []);
  const isLiked = (t) => !!t && likes().some((x) => (t.aid ? x.aid === t.aid : x.src === t.src && !x.aid));
  function toggleLike(t) {
    if (!t) return;
    if (t.id && !t.aid) { toast("Свои треки и так в «Моё» 🙂"); return; }
    const L = likes();
    const on = !isLiked(t);
    const keep = { aid: t.aid, title: t.title, artist: t.artist, art: t.art || "", dur: t.dur || 0, src: t.aid ? "" : t.src };
    store.set("likes", on ? [keep, ...L] : L.filter((x) => (t.aid ? x.aid !== t.aid : x.src !== t.src)));
    toast(on ? "❤️ Добавлено в «Нравится»" : "Убрано из «Нравится»");
    Sound.play(on ? "pop" : "tap");
    MusicTab.refreshHearts();
    renderMini();
    FP.render();
  }
  const lists = () => store.get("playlists", []);
  function addToList(t) {
    if (!t || (t.id && !t.aid)) { toast("Свой файл нельзя добавить в плейлист"); return; }
    const L = lists();
    const box = el("div", "sheet", `<div class="sheet-box"><h3>Добавить в плейлист</h3><div class="sheet-list"></div>
      <button type="button" class="btn ghost sheet-new">➕ Новый плейлист</button><button type="button" class="btn ghost sheet-x">Отмена</button></div>`);
    const lEl = $(".sheet-list", box);
    L.forEach((p, i) => {
      const b = el("button", "sheet-item", `<span>📁</span><b>${esc(p.name)}</b><small>${p.tracks.length} тр.</small>`);
      b.type = "button";
      b.addEventListener("click", () => {
        const all = lists();
        if (!all[i].tracks.some((x) => x.aid === t.aid)) all[i].tracks.push({ aid: t.aid, title: t.title, artist: t.artist, art: t.art || "", dur: t.dur || 0 });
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
      store.set("playlists", [...lists(), { name, tracks: [{ aid: t.aid, title: t.title, artist: t.artist, art: t.art || "", dur: t.dur || 0 }] }]);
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
    : `<span class="${cls} art-none">🎵</span>`);

  // Строка трека в списке
  function trackRow(t, i, list, label, opts = {}) {
    const r = el("div", "trk");
    r.dataset.k = t.aid || t.src;
    r.innerHTML = `<button type="button" class="trk-main">${opts.num ? `<span class="trk-n">${i + 1}</span>` : ""}${artHtml(t)}
      <span class="trk-txt"><b></b><small></small></span><span class="trk-dur">${t.dur ? mmss(t.dur) : ""}</span></button>
      <button type="button" class="trk-like" aria-label="Нравится"></button>
      <button type="button" class="trk-more" aria-label="Ещё">⋯</button>`;
    $("b", r).textContent = t.title;
    $("small", r).textContent = t.artist;
    $(".trk-main", r).addEventListener("click", () => {
      Sound.unlock();
      const cur = Music.current;
      if (cur && (cur.aid ? cur.aid === t.aid : cur.src === t.src) && Music.label === label) { Music.toggle(); return; }
      Music.playQueue(list.map(live), i, label);
    });
    const like = $(".trk-like", r);
    if (opts.custom) { like.remove(); } else like.addEventListener("click", () => toggleLike(t));
    $(".trk-more", r).addEventListener("click", () => {
      if (opts.custom) {
        if (confirm(`Убрать «${t.title}» из своих треков?`)) Music.remove(t.id);
        return;
      }
      if (opts.onRemove) {
        const act = confirm("Убрать трек из этого плейлиста?\n(Отмена — добавить в другой)");
        if (act) { opts.onRemove(i); return; }
      }
      addToList(t);
    });
    return r;
  }
  function trackList(list, label, opts) {
    const w = el("div", "trk-list");
    list.forEach((t, i) => w.append(trackRow(t, i, list, label, opts)));
    if (!list.length) w.append(el("p", "empty", opts && opts.empty ? opts.empty : "Пусто"));
    return w;
  }

  const MusicTab = (() => {
    const box = $('[data-tab="music"]', home);
    box.innerHTML = `<header class="sec-head"><h1>Музыка</h1><p>миллионы бесплатных треков из Audius</p></header>
      <label class="search"><span>🔍</span><input type="search" placeholder="Песня или исполнитель…" enterkeyhint="search" autocomplete="off"></label>
      <div class="seg"><button type="button" data-v="home">🔥 Главная</button><button type="button" data-v="mine">❤️ Моё</button></div>
      <div class="m-body"></div>`;
    const input = $("input", box), body = $(".m-body", box);
    let view = store.get("mus-view", "home"), genre = "", sTimer = 0, sReq = 0;
    const cache = {};
    async function cached(key, fn) {
      const c = cache[key];
      if (c && Date.now() - c.t < 10 * 60e3) return c.v;
      const v = await fn();
      cache[key] = { v, t: Date.now() };
      return v;
    }

    $(".seg", box).addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      Sound.play("tap");
      view = b.dataset.v; store.set("mus-view", view);
      input.value = "";
      render();
    });
    input.addEventListener("input", () => {
      clearTimeout(sTimer);
      sTimer = setTimeout(() => { if (input.value.trim()) search(input.value.trim()); else render(); }, 350);
    });

    const loading = () => el("div", "m-load", "<i></i><i></i><i></i>");
    function fail(where, retry) {
      const p = el("div", "m-fail", `<p>Не удалось загрузить музыку 😕<br><small>Проверь интернет. Если ты в России — Audius может открываться только через VPN.</small></p><button type="button" class="btn ghost">Ещё раз</button>`);
      $("button", p).addEventListener("click", retry);
      where.replaceChildren(p);
    }

    async function search(q) {
      const my = ++sReq;
      view = "search";
      $$(".seg button", box).forEach((b) => b.classList.remove("on"));
      body.replaceChildren(loading());
      try {
        const [tr, us] = await Promise.all([
          cached("s:" + q, () => api(`/tracks/search?query=${encodeURIComponent(q)}`)),
          cached("u:" + q, () => api(`/users/search?query=${encodeURIComponent(q)}`).catch(() => [])),
        ]);
        if (my !== sReq) return;
        body.innerHTML = "";
        const artists = us.filter((u) => u.track_count > 0).slice(0, 8);
        if (artists.length) {
          const s = el("section", "m-sec", "<h3>Исполнители</h3><div class=\"h-scroll\"></div>");
          artists.forEach((u) => $(".h-scroll", s).append(artistTile(u)));
          body.append(s);
        }
        const list = tr.filter(playable).map(fromAudius);
        const s = el("section", "m-sec", "<h3>Треки</h3>");
        s.append(trackList(list, "Поиск: " + q, { empty: "Ничего не нашлось. Попробуй по-английски или другое название." }));
        body.append(s);
      } catch (e) { if (my === sReq) fail(body, () => search(q)); }
    }

    function artistTile(u) {
      const img = u.profile_picture && (u.profile_picture["480x480"] || u.profile_picture["150x150"]);
      const b = el("button", "tile tile-round", `${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="art-none">🎤</span>`}<b></b><small>исполнитель</small>`);
      b.type = "button";
      $("b", b).textContent = u.name;
      b.addEventListener("click", () => { Sound.play("tap"); openArtist(u); });
      return b;
    }
    function listTile(p) {
      const img = p.artwork && (p.artwork["480x480"] || p.artwork["150x150"]);
      const b = el("button", "tile", `${img ? `<img src="${esc(img)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="art-none">🎶</span>`}<b></b><small></small>`);
      b.type = "button";
      $("b", b).textContent = p.playlist_name;
      $("small", b).textContent = p.user ? p.user.name : "";
      b.addEventListener("click", () => { Sound.play("tap"); openPlaylist(p); });
      return b;
    }

    // Отдельная страница внутри вкладки: исполнитель / подборка / жанр
    function page(title, sub, art, load, label) {
      view = "page";
      $$(".seg button", box).forEach((b) => b.classList.remove("on"));
      body.innerHTML = "";
      const head = el("div", "m-page", `<button type="button" class="icon-btn m-back" aria-label="Назад">←</button>
        ${art ? `<img src="${esc(art)}" alt="" referrerpolicy="no-referrer">` : ""}<div><h2></h2><small></small></div>
        <button type="button" class="btn m-playall">▶ Слушать</button>`);
      $("h2", head).textContent = title;
      $("small", head).textContent = sub;
      $(".m-back", head).addEventListener("click", () => { Sound.play("tap"); view = store.get("mus-view", "home"); input.value = ""; render(); });
      body.append(head);
      const holder = el("div");
      holder.append(loading());
      body.append(holder);
      scrollTo(0, 0);
      const go = () => load().then((list) => {
        holder.replaceChildren(trackList(list, label, { num: true }));
        $(".m-playall", head).onclick = () => { if (list.length) { Sound.unlock(); Music.playQueue(list.map(live), 0, label); } };
      }).catch(() => fail(holder, go));
      go();
    }
    const openArtist = (u) => page(u.name, `${u.follower_count || 0} подписчиков`, u.profile_picture && u.profile_picture["480x480"],
      () => cached("a:" + u.id, () => api(`/users/${u.id}/tracks`, "&sort=plays&limit=50")).then((l) => l.filter(playable).map(fromAudius)), u.name);
    const openPlaylist = (p) => page(p.playlist_name, p.user ? p.user.name : "", p.artwork && p.artwork["480x480"],
      () => cached("p:" + p.id, () => api(`/playlists/${p.id}/tracks`)).then((l) => l.filter(playable).map(fromAudius)), p.playlist_name);
    const openGenre = (g, name) => page(name, "в тренде за неделю", "",
      () => cached("g:" + g, () => api(`/tracks/trending?genre=${encodeURIComponent(g)}&time=week&limit=50`)).then((l) => l.filter(playable).map(fromAudius)), name);

    function renderHome() {
      body.innerHTML = "";
      // Жанры
      const gs = el("section", "m-sec", "<h3>Жанры</h3><div class=\"genres\"></div>");
      GENRES.forEach(([g, name], i) => {
        const b = el("button", "genre", name);
        b.type = "button";
        b.style.setProperty("--h", (i * 47) % 360);
        b.addEventListener("click", () => { Sound.play("tap"); genre = g; openGenre(g, name); });
        $(".genres", gs).append(b);
      });
      // Подборки
      const ps = el("section", "m-sec", "<h3>Подборки недели</h3>");
      const pHolder = el("div", "h-scroll");
      pHolder.append(loading());
      ps.append(pHolder);
      // Тренды
      const ts = el("section", "m-sec", "<h3>🔥 В тренде</h3>");
      const tHolder = el("div");
      tHolder.append(loading());
      ts.append(tHolder);
      body.append(ts, ps, gs);
      const loadT = () => cached("trend", () => api("/tracks/trending", "&time=week&limit=40"))
        .then((l) => { const list = l.filter(playable).map(fromAudius); tHolder.replaceChildren(trackList(list, "В тренде", { num: true })); })
        .catch(() => fail(tHolder, loadT));
      const loadP = () => cached("plist", () => api("/playlists/trending", "&time=week&limit=12"))
        .then((l) => { pHolder.innerHTML = ""; l.slice(0, 12).forEach((p) => pHolder.append(listTile(p))); })
        .catch(() => { pHolder.innerHTML = ""; ps.remove(); });
      loadT(); loadP();
    }

    function renderMine() {
      body.innerHTML = "";
      const L = likes();
      const ls = el("section", "m-sec", `<h3>❤️ Нравится <small>${L.length}</small></h3>`);
      ls.append(trackList(L, "Нравится", { empty: "Жми ♡ у трека, и он появится здесь" }));
      // Плейлисты
      const ps = el("section", "m-sec", `<h3>📁 Мои плейлисты</h3>`);
      const all = lists();
      all.forEach((p, i) => {
        const d = el("details", "pl-card", `<summary><span class="art-none">📁</span><b></b><small>${p.tracks.length} тр.</small><button type="button" class="pl-play-all" aria-label="Слушать">▶</button><button type="button" class="pl-del-list" aria-label="Удалить плейлист">🗑</button></summary>`);
        $("b", d).textContent = p.name;
        d.append(trackList(p.tracks, p.name, {
          empty: "Добавляй треки кнопкой ⋯",
          onRemove: (k) => { const a = lists(); a[i].tracks.splice(k, 1); store.set("playlists", a); renderMine(); },
        }));
        $(".pl-play-all", d).addEventListener("click", (e) => { e.preventDefault(); if (p.tracks.length) { Sound.unlock(); Music.playQueue(p.tracks.map(live), 0, p.name); } });
        $(".pl-del-list", d).addEventListener("click", (e) => {
          e.preventDefault();
          if (!confirm(`Удалить плейлист «${p.name}»?`)) return;
          const a = lists(); a.splice(i, 1); store.set("playlists", a); renderMine();
        });
        ps.append(d);
      });
      const nb = el("button", "btn ghost", "➕ Новый плейлист");
      nb.type = "button";
      nb.addEventListener("click", () => {
        const name = (prompt("Название плейлиста", "Мой плейлист") || "").trim().slice(0, 40);
        if (name) { store.set("playlists", [...lists(), { name, tracks: [] }]); renderMine(); }
      });
      ps.append(nb);
      // Свои файлы
      const fs = el("section", "m-sec", `<h3>📂 Свои треки</h3>`);
      fs.append(trackList(Music.library, "Мои треки", { custom: true }));
      $$(".trk", fs).forEach((r, i) => { if (!Music.library[i].id) $(".trk-more", r).remove(); });
      // Свои треки играют своей очередью
      $$(".trk-main", fs).forEach((b, i) => { b.onclick = (e) => { e.stopImmediatePropagation(); Sound.unlock(); Music.playLibrary(i); }; });
      const add = el("label", "btn ghost", `➕ Добавить с устройства<input type="file" accept="audio/*" multiple hidden>`);
      $("input", add).addEventListener("change", (e) => { Music.add([...e.target.files]).then(() => { if (view === "mine") renderMine(); }); e.target.value = ""; });
      fs.append(add, el("p", "note", "Свои файлы хранятся только в этом браузере"));
      body.append(ls, ps, fs);
    }

    function render() {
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
        const liked = likes().some((x) => x.aid === k);
        const lk = $(".trk-like", r);
        const h = liked ? "♥" : "♡";
        if (lk && lk.textContent !== h) lk.textContent = h; // без лишних изменений — иначе MutationObserver зациклится
        if (lk) lk.classList.toggle("on", liked);
        r.classList.toggle("cur", !!cur && (cur.aid || cur.src) === k);
        r.classList.toggle("playing", !!cur && (cur.aid || cur.src) === k && Music.playing);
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
    <div class="mp-row"><button type="button" class="mp-open">${artHtml(null, "mp-art")}<span class="mp-txt"><b>Музыка</b><small>нажми ▶</small></span></button>
    <button type="button" class="mp-like" aria-label="Нравится">♡</button>
    <button type="button" class="pl-btn mp-play" aria-label="Играть">▶</button>
    <button type="button" class="pl-btn mp-next" aria-label="Следующий">⏭</button></div>`;
  player.hidden = false;
  const mpBar = $(".mp-prog i", player);
  $(".mp-play", player).addEventListener("click", () => { Sound.unlock(); Music.toggle(); });
  $(".mp-next", player).addEventListener("click", () => Music.next());
  $(".mp-like", player).addEventListener("click", () => toggleLike(Music.current));
  $(".mp-open", player).addEventListener("click", () => FP.open());
  let lastArt = null;
  function renderMini() {
    const t = Music.current;
    $(".mp-play", player).textContent = Music.playing ? "⏸" : "▶";
    $(".mp-txt b", player).textContent = t ? t.title : "Музыка";
    $(".mp-txt small", player).textContent = t ? t.artist : "нажми ▶";
    const art = t && t.art ? t.art : "";
    if (art !== lastArt) { lastArt = art; $(".mp-art", player).outerHTML = artHtml(t, "mp-art"); }
    const lk = $(".mp-like", player);
    const liked = isLiked(t);
    lk.textContent = liked ? "♥" : "♡";
    lk.classList.toggle("on", liked);
    lk.hidden = !t || (!!t.id && !t.aid) || !t.aid && !t.src.startsWith("http");
    player.classList.toggle("playing", Music.playing);
  }
  Music.on(renderMini);
  Music.on(() => FP.render());
  Music.audio.addEventListener("timeupdate", () => {
    const a = Music.audio;
    mpBar.style.width = a.duration ? (a.currentTime / a.duration) * 100 + "%" : "0";
    FP.time();
  });
  Music.audio.addEventListener("loadedmetadata", () => FP.time());
  // Пока трек грузится — крутилка на кнопке
  Music.audio.addEventListener("waiting", () => player.classList.add("wait"));
  ["playing", "pause", "error"].forEach((ev) => Music.audio.addEventListener(ev, () => player.classList.remove("wait")));

  const FP = (() => {
    const fp = $("#fullplayer");
    fp.innerHTML = `<div class="fp-bg"></div><div class="fp-in">
      <div class="fp-top"><button type="button" class="icon-btn fp-x" aria-label="Свернуть">▾</button><span class="fp-label"></span><button type="button" class="icon-btn fp-q" aria-label="Очередь">☰</button></div>
      <div class="fp-art-wrap"><div class="fp-art"></div></div>
      <div class="fp-meta"><div><b class="fp-title"></b><small class="fp-artist"></small></div><button type="button" class="fp-like" aria-label="Нравится">♡</button></div>
      <input class="fp-seek" type="range" min="0" max="1000" value="0" aria-label="Перемотка">
      <div class="fp-times"><span class="fp-cur">0:00</span><span class="fp-dur">0:00</span></div>
      <div class="fp-ctrl">
        <button type="button" class="fp-sh" aria-label="Перемешать">🔀</button>
        <button type="button" class="fp-prev" aria-label="Назад">⏮</button>
        <button type="button" class="fp-play" aria-label="Играть">▶</button>
        <button type="button" class="fp-next" aria-label="Вперёд">⏭</button>
        <button type="button" class="fp-rep" aria-label="Повтор">🔁</button>
      </div>
      <div class="fp-extra"><button type="button" class="fp-add">➕ В плейлист</button><label class="fp-vol pc-only">🔊<input type="range" min="0" max="1" step="0.05"></label></div>
      <div class="fp-queue" hidden><h3>Очередь</h3><div class="fp-qlist"></div></div>
    </div>`;
    const seek = $(".fp-seek", fp);
    let seeking = false;
    $(".fp-x", fp).addEventListener("click", () => close());
    $(".fp-play", fp).addEventListener("click", () => { Sound.unlock(); Music.toggle(); });
    $(".fp-next", fp).addEventListener("click", () => Music.next());
    $(".fp-prev", fp).addEventListener("click", () => Music.prev());
    $(".fp-sh", fp).addEventListener("click", () => { Music.setShuffle(!Music.shuffle); toast(Music.shuffle ? "🔀 Перемешивание включено" : "Перемешивание выключено"); });
    $(".fp-rep", fp).addEventListener("click", () => {
      const nx = { all: "one", one: "off", off: "all" }[Music.repeat];
      Music.setRepeat(nx);
      toast({ all: "🔁 Повтор очереди", one: "🔂 Повтор трека", off: "Без повтора" }[nx]);
    });
    $(".fp-like", fp).addEventListener("click", () => toggleLike(Music.current));
    $(".fp-add", fp).addEventListener("click", () => addToList(Music.current));
    $(".fp-q", fp).addEventListener("click", () => { const q = $(".fp-queue", fp); q.hidden = !q.hidden; if (!q.hidden) { renderQueue(); q.scrollIntoView({ behavior: "smooth" }); } });
    const vol = $(".fp-vol input", fp);
    vol.value = Music.audio.volume;
    vol.addEventListener("input", () => Music.setVol(+vol.value));
    seek.addEventListener("input", () => { seeking = true; const a = Music.audio; if (a.duration) $(".fp-cur", fp).textContent = mmss((seek.value / 1000) * a.duration); });
    seek.addEventListener("change", () => { const a = Music.audio; if (a.duration) a.currentTime = (seek.value / 1000) * a.duration; seeking = false; });
    // Свайп вниз — свернуть
    let y0 = null;
    fp.addEventListener("touchstart", (e) => { if (e.target.closest(".fp-art-wrap, .fp-top")) y0 = e.touches[0].clientY; }, { passive: true });
    fp.addEventListener("touchend", (e) => { if (y0 !== null && e.changedTouches[0].clientY - y0 > 90) close(); y0 = null; });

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
        $(".fp-art", fp).innerHTML = art ? `<img src="${esc(art)}" alt="" referrerpolicy="no-referrer">` : `<span class="art-none">🎵</span>`;
        $(".fp-bg", fp).style.backgroundImage = art ? `url("${art.replace(/"/g, "")}")` : "";
      }
      $(".fp-play", fp).textContent = Music.playing ? "⏸" : "▶";
      fp.classList.toggle("playing", Music.playing);
      $(".fp-sh", fp).classList.toggle("on", Music.shuffle);
      const rp = $(".fp-rep", fp);
      rp.textContent = Music.repeat === "one" ? "🔂" : "🔁";
      rp.classList.toggle("on", Music.repeat !== "off");
      const liked = isLiked(t), lk = $(".fp-like", fp);
      lk.textContent = liked ? "♥" : "♡";
      lk.classList.toggle("on", liked);
      lk.hidden = !t || !t.aid;
      $(".fp-add", fp).hidden = !t || !t.aid;
      if (!$(".fp-queue", fp).hidden) renderQueue();
      time();
    }
    function time() {
      if (fp.hidden) return;
      const a = Music.audio, d = a.duration || (Music.current && Music.current.dur) || 0;
      if (!seeking) {
        seek.value = d ? (a.currentTime / d) * 1000 : 0;
        $(".fp-cur", fp).textContent = mmss(a.currentTime);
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
    }
    function close() {
      fp.hidden = true;
      document.documentElement.classList.remove("fp-on");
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
      if (!C.user) topBox.insertBefore(el("p", "top-hint", `Войди в профиле 👤, чтобы попасть в таблицу`), holder);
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
    const syncS = () => { $("b", ss).textContent = Sound.on ? "Вкл 🔊" : "Выкл 🔇"; ss.classList.toggle("on", Sound.on); };
    ss.addEventListener("click", () => { Sound.toggle(); syncS(); Sound.play("tap"); const sb = $("#sound"); if (sb) sb.textContent = Sound.on ? "🔊" : "🔇"; });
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
