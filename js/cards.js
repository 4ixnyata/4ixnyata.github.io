/* =====================================================================
   КАРТОЧНЫЙ СТОЛ — общая часть для карточных игр на 2–6 игроков.
   Режимы: против ботов или по сети (комната по коду, свободные места — боты).
   Логику партии считает один телефон — хозяин (или ты сам с ботами).
   Каждому игроку отправляется только его «вид»: свои карты и общий стол.

   Логика игры (def.logic):
     setup(names) → состояние
     view(s, seat) → { seats, hand, ok, center, msg, btns }
     act(s, seat, action) → true, если ход принят
     bot(s, seat) → действие бота или null
     auto(s) → { delay, run } — автоматический шаг (бито, ход дилера…) или null
     over(s) → null или { winners, losers, text }
   ===================================================================== */
(() => {
  const AV = ["🦊", "🐼", "🐸", "🐱", "🐯", "🐨"];
  const BOT_NAMES = ["Кузя", "Луна", "Тиша", "Буся", "Зефир", "Плюша"];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  // Обычная карта: достоинство и масть
  function std(c) {
    const red = c.s === "♥" || c.s === "♦";
    return { cls: red ? "red" : "", html: `<b>${c.r}</b><i>${c.s}</i><em>${c.s}</em>` };
  }
  const cardHtml = (c, face, extra = "") => { const f = face(c); return `<div class="cg-card ${f.cls} ${extra}" data-id="${c.id}">${f.html}</div>`; };
  const backHtml = (extra = "") => `<div class="cg-card back ${extra}"></div>`;

  Arcade.cards = { shuffle, std, cardHtml, backHtml, esc };

  Arcade.cards.logics = {}; // логика игр (нужна и для проверок)
  Arcade.cardGame = (def) => (Arcade.cards.logics[def.id] = def.logic) && Arcade.add({
    id: def.id, name: def.name, emoji: def.emoji, color: def.color, desc: def.desc, how: def.how, tips: def.tips,
    keys: "<kbd>1</kbd>–<kbd>9</kbd> — карта по порядку · <kbd>Enter</kbd> — главная кнопка",
    scoreIcon: def.scoreIcon || "🃏", noBest: true,
    modes: [
      { id: "bots", label: "Против ботов", sub: `от ${def.min} до ${def.max} игроков` },
      { id: "online", label: "🌐 По сети", sub: `до ${def.max} игроков, свободные места — боты` },
    ],
    cardInfo: def.cardInfo,

    create(ctx) {
      const G = def.logic, face = def.face || std;
      const wrap = document.createElement("div");
      wrap.className = "cg-wrap";
      wrap.innerHTML = `<div class="cg-seats"></div><div class="cg-center"></div><div class="cg-msg"></div><div class="cg-hand"></div>`;
      ctx.root.append(wrap);
      const seatsEl = wrap.querySelector(".cg-seats"), centerEl = wrap.querySelector(".cg-center");
      const msgEl = wrap.querySelector(".cg-msg"), handEl = wrap.querySelector(".cg-hand");
      const btnsEl = document.createElement("div");
      btnsEl.className = "cg-btns";
      ctx.controls.append(btnsEl);

      let host = null;      // мы ведём партию: { seats, s, timer }
      let room = null;      // наша комната (мы хозяин): { peer, code, guests, bots, started }
      let link = null;      // мы гость: связь с хозяином
      let mySeat = 0, view = null, ui = {}, pendingNew = false;
      let myName = ctx.store.get("name", "");

      /* ---------- Отрисовка ---------- */
      function render(v) {
        view = v;
        if (!v) return;
        // Соперники — по кругу, начиная со следующего после меня
        const n = v.seats.length;
        seatsEl.innerHTML = "";
        for (let k = 1; k < n; k++) {
          const j = (v.me + k) % n, p = v.seats[j];
          const el = document.createElement("div");
          el.className = "cg-seat" + (p.on ? " on" : "") + (p.out ? " out" : "");
          el.innerHTML = `<span class="cg-av">${AV[j % AV.length]}</span><span class="cg-sn"><b>${esc(p.name)}</b><small>${p.info !== undefined ? esc(p.info) : p.n + " 🂠"}</small></span>${p.tag ? `<em>${esc(p.tag)}</em>` : ""}${p.sub ? `<i class="cg-sub">${esc(p.sub)}</i>` : ""}`;
          seatsEl.append(el);
        }
        def.center(v, centerEl, ui, () => render(view));
        const me = v.seats[v.me];
        msgEl.innerHTML = `${me && me.on ? "👉 " : ""}${esc(v.msg || "")}`;
        msgEl.classList.toggle("on", !!(me && me.on));
        // Рука
        handEl.innerHTML = v.hand.map((c, k) => cardHtml(c, face, (v.ok.includes(c.id) ? "ok" : v.dim ? "dim" : "") + (k < 9 ? "" : ""))).join("");
        fitHand();
        handEl.querySelectorAll(".cg-card").forEach((el) => el.addEventListener("click", () => playCard(el.dataset.id)));
        // Кнопки
        btnsEl.innerHTML = "";
        (v.btns || []).forEach((b) => {
          const el = document.createElement("button");
          el.type = "button";
          el.className = "cg-btn" + (b.hot ? " hot" : "");
          el.textContent = b.label;
          el.addEventListener("click", () => act({ k: b.id, v: b.v }));
          btnsEl.append(el);
        });
        ctx.score(def.score ? def.score(v) : v.hand.length);
      }
      // Карты в руке: если не влезают — накладываются друг на друга
      function fitHand() {
        const cards = handEl.children, n = cards.length;
        if (!n) return;
        const W = handEl.clientWidth || 340, cw = cards[0].offsetWidth || 56;
        const step = n > 1 ? Math.min(cw + 6, (W - cw) / (n - 1)) : 0;
        [...cards].forEach((el, k) => { el.style.marginLeft = k ? Math.max(cw * 0.28, step) - cw + "px" : "0"; });
      }

      function playCard(id) {
        if (!view) return;
        if (!view.ok.includes(id)) { ctx.vibe(25); return; }
        const card = view.hand.find((c) => c.id === id);
        const opts = def.choose && def.choose(card);
        if (opts) {
          // Карта с выбором (например, смена цвета)
          ctx.overlay({
            title: def.chooseTitle || "Выбери",
            buttons: opts.map((o) => ({ label: o.label, onClick: () => { ctx.hide(); act({ k: "play", id, ch: o.id }); } }))
              .concat([{ label: "Отмена", ghost: true, onClick: () => ctx.hide() }]),
          });
          return;
        }
        act({ k: "play", id, ...ui });
      }
      function act(a) {
        if (host) hostAct(mySeat, a);
        else if (link) link.send({ t: "act", a });
      }

      /* ---------- Ведение партии (у хозяина или с ботами) ---------- */
      function newGame(seats) {
        stopHost();
        host = { seats, s: G.setup(seats.map((x) => x.name)), timer: 0 };
        mySeat = 0; ui = {};
        seats.forEach((x, i) => { if (x.kind === "net" && x.link) x.link.send({ t: "new", seat: i }); });
        ctx.hide();
        sync();
      }
      function stopHost() { if (host) clearTimeout(host.timer); host = null; }
      function sync() {
        if (!host) return;
        const { s, seats } = host;
        render(G.view(s, mySeat));
        seats.forEach((x, i) => { if (x.kind === "net" && x.link) x.link.send({ t: "v", v: G.view(s, i) }); });
        const ov = G.over(s);
        if (ov) {
          clearTimeout(host.timer);
          seats.forEach((x) => { if (x.kind === "net" && x.link) x.link.send({ t: "over", ov }); });
          showOver(ov);
          return;
        }
        schedule();
      }
      function schedule() {
        if (!host) return;
        clearTimeout(host.timer);
        if (paused) return; // на паузе боты ждут
        const { s, seats } = host;
        const au = G.auto(s);
        if (au) { host.timer = setTimeout(() => { if (!host || host.s !== s) return; au.run(); sync(); }, au.delay); return; }
        // Боты ходят по очереди, с небольшой паузой — чтобы было видно
        for (let i = 0; i < seats.length; i++) {
          if (seats[i].kind !== "bot") continue;
          const a = G.bot(s, i);
          if (!a) continue;
          host.timer = setTimeout(() => {
            if (!host || host.s !== s) return;
            if (G.act(s, i, a)) { ctx.sfx("place"); sync(); } else schedule();
          }, 650 + Math.random() * 450);
          return;
        }
      }
      let paused = false;
      function hostAct(i, a) {
        if (!host || paused) return;
        if (G.act(host.s, i, a)) { ctx.sfx(a.k === "play" ? "place" : "tap"); if (i === mySeat) ui = {}; sync(); }
        else if (i === mySeat) ctx.vibe(30);
      }
      function showOver(ov) {
        const win = ov.winners.includes(mySeat), lose = (ov.losers || []).includes(mySeat);
        const title = win ? "Победа! 🎉" : lose ? def.loseTitle || "Проигрыш 😔" : "Игра окончена";
        ctx.over({ title, text: ov.text, win, noRecord: true, again: "Ещё партия", delay: 900 });
      }

      /* ---------- Против ботов ---------- */
      function chooseCount() {
        const last = ctx.store.get(def.id + "-n", Math.min(4, def.max));
        const buttons = [];
        for (let n = def.min; n <= def.max; n++) buttons.push({ label: n === 1 ? "Один" : `${n} ${n < 5 ? "игрока" : "игроков"}`, sub: n === last ? "как в прошлый раз" : n === 1 ? "только ты и дилер" : `ты и ${n - 1} ${n - 1 === 1 ? "бот" : n - 1 < 5 ? "бота" : "ботов"}`, onClick: () => startBots(n) });
        buttons.push({ label: "Назад", ghost: true, onClick: () => ctx.intro() });
        ctx.overlay({ title: "Сколько игроков?", buttons });
      }
      function startBots(n) {
        ctx.store.set(def.id + "-n", n);
        const seats = [{ name: myName || "Ты", kind: "me" }];
        for (let i = 1; i < n; i++) seats.push({ name: "🤖 " + BOT_NAMES[i - 1], kind: "bot" });
        newGame(seats);
      }

      /* ---------- По сети ---------- */
      function nameHtml() { return `<input class="net-input cg-name" maxlength="12" placeholder="Твоё имя" value="${esc(myName)}">`; }
      function readName() {
        const el = document.querySelector(".cg-name");
        if (el) { myName = el.value.trim().slice(0, 12); ctx.store.set("name", myName); }
        return myName || "Игрок";
      }
      function onlineMenu() {
        ctx.overlay({
          title: "Игра по сети 🌐",
          text: `Хозяин создаёт комнату и говорит код друзьям (до ${def.max - 1}). Свободные места можно занять ботами.`,
          html: nameHtml(),
          buttons: [
            { label: "Создать комнату", sub: "я дам код друзьям", onClick: () => { readName(); hostRoom(); } },
            { label: "Войти по коду", sub: "мне дали код", onClick: () => { readName(); joinForm(); } },
            { label: "Назад", ghost: true, onClick: () => ctx.intro() },
          ],
        });
      }
      const fail = (txt) => {
        closeNet();
        ctx.overlay({ title: "Не получилось 😕", text: txt, buttons: [{ label: "Попробовать снова", onClick: onlineMenu }, { label: "Назад", ghost: true, onClick: () => ctx.intro() }] });
      };
      function closeNet() {
        stopHost();
        if (room) { room.guests.forEach((g) => g.link.close()); try { room.peer.destroy(); } catch (e) { /* ничего */ } room = null; }
        if (link) { link.close(); link = null; }
      }

      // Хозяин: комната, лобби, приём игроков
      async function hostRoom(tries = 0) {
        ctx.overlay({ title: "Создаю комнату… 📡", buttons: [{ label: "Отмена", ghost: true, onClick: () => { closeNet(); ctx.intro(); } }] });
        try { await Arcade.Net.lib(); } catch (e) { return fail("Не загрузилась сетевая библиотека. Проверь интернет."); }
        const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        const code = Array.from({ length: 4 }, () => ABC[(Math.random() * ABC.length) | 0]).join("");
        const peer = new window.Peer(Arcade.Net.peerId(def.id, code));
        room = { peer, code, guests: [], bots: 0, started: false };
        const my = room;
        peer.on("open", () => { if (room === my) lobby(); });
        peer.on("error", (e) => {
          if (room !== my) return;
          if (e.type === "unavailable-id" || (!my.opened && tries < 2)) { closeNet(); setTimeout(() => hostRoom(tries + 1), 600); }
          else if (e.type !== "peer-unavailable") fail("Сервер связи не отвечает. Попробуй ещё раз через минуту.");
        });
        peer.on("open", () => { my.opened = true; });
        peer.on("connection", (conn) => {
          conn.on("open", () => {
            if (room !== my) return;
            if (my.started || 1 + my.guests.length + my.bots >= def.max) {
              try { conn.send({ t: "full" }); } catch (e) { /* ничего */ }
              setTimeout(() => conn.close(), 500);
              return;
            }
            const g = { name: "Игрок", link: Arcade.Net.wrap(peer, conn, "guest", false) };
            my.guests.push(g);
            g.link.onData((m) => {
              if (m.t === "hello") { g.name = String(m.name || "Игрок").slice(0, 12); lobby(); }
              else if (m.t === "act" && host) {
                const i = host.seats.findIndex((x) => x.link === g.link);
                if (i >= 0) hostAct(i, m.a);
              }
            });
            g.link.onClose(() => {
              if (room !== my) return;
              my.guests = my.guests.filter((x) => x !== g);
              if (!my.started) { lobby(); return; }
              // Ушёл во время игры — его место занимает бот
              if (host) {
                const seat = host.seats.find((x) => x.link === g.link);
                if (seat) { seat.kind = "bot"; seat.link = null; }
                sync();
              }
            });
            lobby();
          });
        });
      }
      function lobbyNames() {
        return [(myName || "Хозяин") + " 👑", ...room.guests.map((g) => g.name), ...Array.from({ length: room.bots }, (_, i) => "🤖 " + BOT_NAMES[i])];
      }
      function lobby() {
        if (!room || room.started) return;
        const names = lobbyNames(), total = names.length;
        room.guests.forEach((g) => g.link.send({ t: "lobby", names, code: room.code }));
        const buttons = [];
        if (total >= def.min) buttons.push({ label: `Начать игру (${total})`, onClick: startOnline });
        if (total < def.max) buttons.push({ label: "+ Добавить бота", ghost: true, onClick: () => { room.bots++; lobby(); } });
        if (room.bots) buttons.push({ label: "− Убрать бота", ghost: true, onClick: () => { room.bots--; lobby(); } });
        buttons.push({ label: "Закрыть комнату", ghost: true, onClick: () => { closeNet(); ctx.intro(); } });
        ctx.overlay({
          title: "Комната создана",
          html: `<p class="net-code">${room.code}</p><p class="net-wait">Скажи код друзьям. Игроки (${total}/${def.max}):</p><ul class="cg-lobby">${names.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>${total < def.min ? `<p class="net-wait">Нужно хотя бы ${def.min} — подожди друга или добавь бота</p>` : ""}`,
          buttons,
        });
      }
      function startOnline() {
        room.started = true;
        const seats = [{ name: myName || "Хозяин", kind: "me" }];
        room.guests.forEach((g) => seats.push({ name: g.name, kind: "net", link: g.link }));
        for (let i = 0; i < room.bots; i++) seats.push({ name: "🤖 " + BOT_NAMES[i], kind: "bot" });
        newGame(seats);
      }

      // Гость: вход по коду
      function joinForm() {
        ctx.overlay({
          title: "Введи код комнаты",
          html: `<input class="net-input cg-code" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="КОД">`,
          buttons: [{ label: "Войти", onClick: () => join(document.querySelector(".cg-code").value) }, { label: "Назад", ghost: true, onClick: onlineMenu }],
        });
        const inp = document.querySelector(".cg-code");
        inp.addEventListener("input", () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); });
        inp.addEventListener("keydown", (e) => { if (e.key === "Enter") join(inp.value); });
        setTimeout(() => inp.focus(), 50);
      }
      async function join(raw) {
        const code = (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (code.length !== 4) return;
        ctx.overlay({ title: "Подключаюсь… 📡", text: "Ищу комнату " + code, buttons: [{ label: "Отмена", ghost: true, onClick: () => { closeNet(); ctx.intro(); } }] });
        try { await Arcade.Net.lib(); } catch (e) { return fail("Не загрузилась сетевая библиотека. Проверь интернет."); }
        const peer = new window.Peer();
        let done = false;
        const timer = setTimeout(() => { if (!done) { try { peer.destroy(); } catch (e) { /* ничего */ } fail(`Комната ${code} не отвечает. Проверь код или попробуй другую сеть.`); } }, 15000);
        peer.on("error", (e) => {
          if (done) return;
          done = true; clearTimeout(timer);
          try { peer.destroy(); } catch (er) { /* ничего */ }
          fail(e.type === "peer-unavailable" ? `Комнаты ${code} нет. Проверь код — может, её ещё не создали.` : "Сервер связи не отвечает. Попробуй ещё раз через минуту.");
        });
        peer.on("open", () => {
          const conn = peer.connect(Arcade.Net.peerId(def.id, code), { reliable: true, serialization: "json" });
          conn.on("open", () => {
            done = true; clearTimeout(timer);
            link = Arcade.Net.wrap(peer, conn, "guest");
            link.send({ t: "hello", name: myName || "Игрок" });
            link.onData(onHostMsg);
            link.onClose(() => {
              link = null;
              ctx.overlay({ title: "Связь потеряна 📡", text: "Хозяин вышел или пропал интернет.", buttons: [{ label: "Снова войти", onClick: onlineMenu }, { label: "В меню игры", ghost: true, onClick: () => ctx.intro() }] });
            });
            ctx.overlay({ title: "Подключено ✅", text: "Ждём, пока хозяин начнёт игру…", buttons: [{ label: "Выйти", ghost: true, onClick: () => { closeNet(); ctx.intro(); } }] });
          });
        });
      }
      function onHostMsg(m) {
        if (m.t === "lobby") {
          ctx.overlay({
            title: "Ты в комнате " + esc(m.code),
            html: `<p class="net-wait">Игроки:</p><ul class="cg-lobby">${m.names.map((n) => `<li>${esc(n)}</li>`).join("")}</ul><p class="net-wait">Ждём, пока хозяин начнёт…</p>`,
            buttons: [{ label: "Выйти", ghost: true, onClick: () => { closeNet(); ctx.intro(); } }],
          });
        } else if (m.t === "full") {
          fail("Эта комната уже играет или заполнена.");
        } else if (m.t === "new") {
          mySeat = m.seat; ui = {};
          if (!ctx.running) { pendingNew = true; ctx.restart(); } else ctx.hide();
        } else if (m.t === "v") {
          render(m.v);
        } else if (m.t === "over") {
          showOver(m.ov);
        }
      }

      window.addEventListener("resize", fitHand);

      return {
        start(mode) {
          paused = false;
          if (mode === "bots") { closeNet(); chooseCount(); return; }
          // По сети: продолжаем с теми же людьми, если комната уже есть
          if (room && room.started) { newGame(host ? host.seats : []); return; }
          if (link) {
            if (pendingNew) { pendingNew = false; ctx.hide(); return; }
            ctx.overlay({ title: "Ждём хозяина…", text: "Новую партию начинает хозяин комнаты.", buttons: [{ label: "Выйти", ghost: true, onClick: () => { closeNet(); ctx.intro(); } }] });
            return;
          }
          closeNet(); // старая несыгранная комната больше не нужна
          onlineMenu();
        },
        pause() { paused = true; if (host) clearTimeout(host.timer); },
        resume() { paused = false; schedule(); },
        key(e) {
          if (!view) return false;
          const n = +e.key;
          if (n >= 1 && n <= 9 && view.hand[n - 1]) { playCard(view.hand[n - 1].id); return true; }
          if (e.key === "Enter" && view.btns && view.btns.length) { act({ k: view.btns[0].id, v: view.btns[0].v }); return true; }
          return false;
        },
        resize: fitHand,
        destroy() { closeNet(); window.removeEventListener("resize", fitHand); },
      };
    },
  });
})();
