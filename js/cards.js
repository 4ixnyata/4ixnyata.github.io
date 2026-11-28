/* =====================================================================
   КАРТОЧНЫЙ СТОЛ — общая часть для карточных игр на 2–6 игроков.
   Режимы: против ботов или по сети (комната по коду, свободные места — боты).
   Логику партии считает один телефон — хозяин (или ты сам с ботами).
   Каждому игроку отправляется только его «вид»: свои карты и общий стол.

   Логика игры (def.logic):
     setup(names, opts, prev) → состояние (opts — правила, prev — итог прошлой партии)
     view(s, seat) → { seats, hand, ok, center, msg, btns, free?, ask?, hint?, fx? }
     act(s, seat, action) → true, если ход принят
     bot(s, seat) → действие бота или null
     auto(s) → { delay, run } — автоматический шаг (бито, ход дилера…) или null
     over(s) → null или { winners, losers, text }

   Правила (def.options): [{ id, label, def, choices: [{ v, label }] }] — экран перед игрой.
   Анимации: карты с одинаковым id плавно перелетают между рукой, столом и местами игроков.
   ===================================================================== */
(() => {
  const AV = ["🦊", "🐼", "🐸", "🐱", "🐯", "🐨"];
  const BOT_NAMES = ["Кузя", "Луна", "Тиша", "Буся", "Зефир", "Плюша"];
  const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  /* ---------- Рисунок обычной карты ----------
     Углы с достоинством и мастью, в середине — значки масти как на настоящей карте,
     у картинок — персонаж, у туза — одна большая масть. */
  const PIPS = {
    2: [[50, 20], [50, 80]],
    3: [[50, 20], [50, 50], [50, 80]],
    4: [[33, 20], [67, 20], [33, 80], [67, 80]],
    5: [[33, 20], [67, 20], [50, 50], [33, 80], [67, 80]],
    6: [[33, 20], [67, 20], [33, 50], [67, 50], [33, 80], [67, 80]],
    7: [[33, 20], [67, 20], [50, 35], [33, 50], [67, 50], [33, 80], [67, 80]],
    8: [[33, 20], [67, 20], [50, 35], [33, 50], [67, 50], [50, 65], [33, 80], [67, 80]],
    9: [[33, 18], [67, 18], [33, 39], [67, 39], [50, 50], [33, 61], [67, 61], [33, 82], [67, 82]],
    10: [[33, 18], [67, 18], [50, 29], [33, 39], [67, 39], [33, 61], [67, 61], [50, 71], [33, 82], [67, 82]],
  };
  const FACE = { В: "💂", J: "💂", Д: "👸", Q: "👸", К: "🤴", K: "🤴" };
  function std(c) {
    const red = c.s === "♥" || c.s === "♦";
    const idx = `<b>${c.r}</b><i>${c.s}</i>`;
    let mid;
    if (PIPS[c.r]) mid = PIPS[c.r].map(([x, y]) => `<u style="left:${x}%;top:${y}%"${y > 55 ? ' class="dn"' : ""}>${c.s}</u>`).join("");
    else if (FACE[c.r]) mid = `<span class="cf"><span>${FACE[c.r]}</span><i>${c.s}</i></span>`;
    else mid = `<span class="ca">${c.s}</span>`; // туз
    return { cls: "std" + (red ? " red" : ""), html: `<span class="ci tl">${idx}</span><span class="cc">${mid}</span><span class="ci br">${idx}</span>` };
  }
  const cardHtml = (c, face, extra = "") => { const f = face(c); return `<div class="cg-card ${f.cls} ${extra}" data-id="${c.id}">${f.html}</div>`; };
  const backHtml = (extra = "") => `<div class="cg-card back ${extra}"></div>`;

  Arcade.cards = { shuffle, std, cardHtml, backHtml, esc };

  Arcade.cards.logics = {}; // логика игр (нужна и для проверок)
  Arcade.cardGame = (def) => (Arcade.cards.logics[def.id] = def.logic) && Arcade.add({
    id: def.id, name: def.name, emoji: def.emoji, color: def.color, desc: def.desc, how: def.how, tips: def.tips,
    keys: "<kbd>1</kbd>–<kbd>9</kbd> — карта по порядку · <kbd>Enter</kbd> — главная кнопка" + (def.hintable ? " · <kbd>H</kbd> — подсказка" : ""),
    scoreIcon: def.scoreIcon || "🃏", noBest: true,
    modes: [
      { id: "bots", label: "Против ботов", sub: `от ${def.min} до ${def.max} игроков` },
      { id: "online", label: "🌐 По сети", sub: `до ${def.max} игроков, свободные места — боты` },
    ],
    cardInfo: def.cardInfo,

    create(ctx) {
      const G = def.logic, face = def.face || std;
      const wrap = document.createElement("div");
      wrap.className = "cg-wrap cg-" + def.id;
      wrap.innerHTML = `<div class="cg-seats"></div><div class="cg-center"></div><div class="cg-msg"></div><div class="cg-hand"></div><div class="cg-fly"></div>`;
      ctx.root.append(wrap);
      const seatsEl = wrap.querySelector(".cg-seats"), centerEl = wrap.querySelector(".cg-center");
      const msgEl = wrap.querySelector(".cg-msg"), handEl = wrap.querySelector(".cg-hand"), flyEl = wrap.querySelector(".cg-fly");
      const btnsEl = document.createElement("div");
      btnsEl.className = "cg-btns";
      ctx.controls.append(btnsEl);

      let host = null;      // мы ведём партию: { seats, s, timer, afk }
      let room = null;      // наша комната (мы хозяин): { peer, code, guests, bots, started }
      let link = null;      // мы гость: связь с хозяином
      let mySeat = 0, view = null, ui = {}, pendingNew = false, lastFx = -1;
      let myName = ctx.store.get("name", "");
      let opts = loadOpts();
      let prev = null;           // итог прошлой партии (кто дурак — тот и «под ним» ходят)
      const tally = {};          // сколько раз проигрывал за вечер: имя → число

      /* ---------- Правила ---------- */
      function loadOpts() {
        const o = {}, saved = ctx.store.get(def.id + "-opts", {});
        (def.options || []).forEach((d) => { o[d.id] = d.choices.some((c) => c.v === saved[d.id]) ? saved[d.id] : d.def; });
        return o;
      }
      const maxPlayers = () => (def.maxFor ? def.maxFor(opts) : def.max);
      const summary = () => (def.optSummary ? def.optSummary(opts) : "");
      // Экран правил: группы кнопок-переключателей; withCount — ещё и выбор числа игроков (игра с ботами)
      function rulesOverlay(withCount, onDone, onBack) {
        let count = ctx.store.get(def.id + "-n", Math.min(4, def.max));
        const draw = () => {
          const mx = maxPlayers();
          if (count > mx) count = mx;
          const groups = (def.options || []).map((d) => `<div class="cg-opt"><span>${d.label}</span><div>${d.choices.map((c) => `<button type="button" data-o="${d.id}" data-v="${c.v}" class="${opts[d.id] === c.v ? "on" : ""}">${c.label}</button>`).join("")}</div></div>`).join("");
          const cnt = withCount ? `<div class="cg-opt"><span>Игроков (ты + боты)</span><div>${Array.from({ length: def.max - def.min + 1 }, (_, k) => def.min + k).map((n) => `<button type="button" data-n="${n}" class="${n === count ? "on" : ""}"${n > mx ? " disabled" : ""}>${n}</button>`).join("")}</div></div>` : "";
          const note = def.optNote ? def.optNote(opts) : "";
          ctx.overlay({
            title: withCount ? `${def.emoji} ${def.name}` : "Правила игры",
            html: `<div class="cg-opts">${cnt}${groups}</div>${note ? `<p class="cg-note">${note}</p>` : ""}`,
            buttons: [
              { label: withCount ? "Играть" : "Готово", onClick: () => { ctx.store.set(def.id + "-opts", opts); if (withCount) ctx.store.set(def.id + "-n", count); onDone(count); } },
              { label: "Назад", ghost: true, onClick: onBack },
            ],
          });
          document.querySelectorAll(".cg-opts button").forEach((b) => b.addEventListener("click", () => {
            if (b.dataset.n) count = +b.dataset.n;
            else { const d = def.options.find((x) => x.id === b.dataset.o); const c = d.choices.find((x) => String(x.v) === b.dataset.v); opts[d.id] = c.v; }
            ctx.sfx("tap");
            draw();
          }));
        };
        draw();
      }

      /* ---------- Отрисовка ---------- */
      // Где сейчас лежит каждая карта (по id) — чтобы после перерисовки она «перелетела»
      function snapshot() {
        const m = new Map();
        wrap.querySelectorAll(".cg-hand [data-id], .cg-center [data-id]").forEach((el) => m.set(el.dataset.id, { r: el.getBoundingClientRect(), html: el.outerHTML, hand: handEl.contains(el) }));
        return m;
      }
      const seatEl = (j) => (j === mySeat ? handEl : seatsEl.querySelector(`[data-seat="${j}"]`));
      const srcEl = () => wrap.querySelector(".cg-src") || centerEl;
      const center = (el) => { const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; };
      // Летящая копия карты (для карт, которые исчезли со стола: в отбой или кому-то в руку)
      function flyClone(html, from, toEl, delay = 0) {
        if (!toEl) return;
        const box = flyEl.getBoundingClientRect();
        const d = document.createElement("div");
        d.innerHTML = html;
        const el = d.firstElementChild;
        el.classList.add("flying");
        el.style.left = from.left - box.left + "px";
        el.style.top = from.top - box.top + "px";
        flyEl.append(el);
        const to = center(toEl), fx = from.left + from.width / 2, fy = from.top + from.height / 2;
        const a = el.animate([{ translate: "0 0", rotate: "0deg", scale: 1, opacity: 1 }, { translate: `${to.x - fx}px ${to.y - fy}px`, rotate: `${(Math.random() - 0.5) * 60}deg`, scale: 0.6, opacity: 0.2 }], { duration: 480, delay, easing: "cubic-bezier(.5,0,.4,1)", fill: "both" });
        a.onfinish = () => el.remove();
      }
      function animate(before, v, seatCounts) {
        if (!wrap.animate) return;
        const fxNew = v.fx && v.fx.n !== lastFx;
        const els = wrap.querySelectorAll(".cg-hand [data-id], .cg-center [data-id]");
        const seen = new Set();
        let dealt = 0;
        els.forEach((el) => {
          const id = el.dataset.id;
          seen.add(id);
          const nr = el.getBoundingClientRect();
          let from = null, spin = 0;
          if (before.has(id)) from = before.get(id).r;
          else if (lastFx >= 0) {
            // Новая карта: со стола соперника — от его места, в мою руку — из колоды
            const inHand = handEl.contains(el);
            const src = !inHand && v.fx && v.fx.actor != null && v.fx.actor !== mySeat ? seatEl(v.fx.actor) : srcEl();
            if (src) { const c = center(src); from = { left: c.x - nr.width / 2, top: c.y - nr.height / 2, width: nr.width, height: nr.height }; spin = inHand ? 0 : -25; }
            if (inHand) dealt++;
          }
          if (!from) return;
          const dx = from.left - nr.left, dy = from.top - nr.top;
          if (Math.abs(dx) < 2 && Math.abs(dy) < 2) return;
          el.animate([{ translate: `${dx}px ${dy}px`, rotate: spin + "deg" }, { translate: "0 0", rotate: "0deg" }], { duration: 420, delay: handEl.contains(el) && !before.has(id) ? dealt * 70 : 0, easing: "cubic-bezier(.2,.8,.3,1)", fill: "backwards" });
        });
        // Исчезнувшие со стола карты улетают в отбой или в руку тому, кто взял
        if (fxNew && v.fx.sink != null) {
          let k = 0;
          before.forEach((b, id) => {
            if (seen.has(id) || b.hand) return; // со стола исчезла — улетает
            const to = v.fx.sink === "bito" ? wrap.querySelector(".cg-bito") : seatEl(v.fx.sink);
            flyClone(b.html, b.r, to, k++ * 40);
          });
        }
        // Соперникам раздали карты — рубашки летят из колоды к ним
        if (seatCounts && lastFx >= 0) {
          let k = 0;
          v.seats.forEach((p, j) => {
            if (j === mySeat || seatCounts[j] == null || p.n == null) return;
            const got = p.n - seatCounts[j];
            if (got <= 0 || (fxNew && v.fx.sink === j)) return;
            const src = wrap.querySelector(".cg-src");
            if (!src) return;
            for (let t = 0; t < Math.min(got, 6); t++) flyClone(backHtml(), src.getBoundingClientRect(), seatEl(j), k++ * 70);
          });
        }
      }

      function render(v) {
        const before = view ? snapshot() : new Map();
        const seatCounts = view ? view.seats.map((p) => p.n) : null;
        view = v;
        if (!v) return;
        // Соперники — по кругу, начиная со следующего после меня
        const n = v.seats.length;
        seatsEl.innerHTML = "";
        seatsEl.dataset.n = n - 1;
        for (let k = 1; k < n; k++) {
          const j = (v.me + k) % n, p = v.seats[j];
          const el = document.createElement("div");
          el.className = "cg-seat" + (p.on ? " on" : "") + (p.out ? " out" : "");
          el.dataset.seat = j;
          // Веер рубашек — сколько карт у соперника
          const fc = Math.min(p.n || 0, 7);
          const fan = p.n != null && p.info === undefined ? `<span class="cg-fan">${Array.from({ length: fc }, (_, t) => `<i style="rotate:${(t - (fc - 1) / 2) * 9}deg"></i>`).join("")}<b>${p.n}</b></span>` : "";
          el.innerHTML = `<span class="cg-av">${AV[j % AV.length]}</span><span class="cg-sn"><b>${esc(p.name.replace(/^🤖 /, ""))}</b>${p.info !== undefined ? `<small>${esc(p.info)}</small>` : ""}${p.tag ? `<em>${esc(p.tag)}</em>` : ""}</span>${fan}${p.sub ? `<i class="cg-sub">${esc(p.sub)}</i>` : ""}`;
          if (/^🤖 /.test(p.name)) el.classList.add("bot");
          seatsEl.append(el);
        }
        def.center(v, centerEl, ui, () => render(view), (a) => act(a));
        const me = v.seats[v.me];
        msgEl.innerHTML = `${me && me.on ? "👉 " : ""}${esc(v.msg || "")}`;
        msgEl.classList.toggle("on", !!(me && me.on));
        // Рука
        handEl.innerHTML = v.hand.map((c) => cardHtml(c, face, v.ok.includes(c.id) ? "ok" : v.free ? "" : v.dim ? "dim" : "")).join("");
        fitHand();
        handEl.querySelectorAll(".cg-card").forEach(bindDrag);
        // Кнопки
        btnsEl.innerHTML = "";
        const btns = (v.btns || []).slice();
        if (v.hint) btns.push({ id: "__hint", label: "💡" });
        btns.forEach((b) => {
          const el = document.createElement("button");
          el.type = "button";
          el.className = "cg-btn" + (b.hot ? " hot" : "") + (b.id === "__hint" ? " hint" : "") + (ui.mode && ui.mode === b.id ? " on" : "");
          el.textContent = b.label;
          el.dataset.b = b.id;
          el.addEventListener("click", () => (b.id === "__hint" ? showHint() : b.toggle ? (ui.mode = ui.mode === b.id ? null : b.id, render(view)) : act({ k: b.id, v: b.v })));
          btnsEl.append(el);
        });
        ctx.score(def.score ? def.score(v) : v.hand.length);
        animate(before, v, seatCounts);
        if (v.fx) lastFx = v.fx.n;
      }
      // Подсказка: подсвечиваем лучшую карту или кнопку
      function showHint() {
        const h = view && view.hint;
        if (!h) return;
        const el = h.id ? handEl.querySelector(`[data-id="${CSS.escape(h.id)}"]`) : btnsEl.querySelector(`[data-b="${h.k}"]`);
        if (el) { el.classList.remove("hinted"); void el.offsetWidth; el.classList.add("hinted"); }
        msgEl.textContent = "💡 " + (h.text || "Попробуй так");
      }
      // Веер карт в руке: по дуге, а если не влезают — внахлёст
      function fitHand() {
        const cards = handEl.children, n = cards.length;
        if (!n) return;
        const W = handEl.clientWidth || 340, cw = cards[0].offsetWidth || 60;
        const step = n > 1 ? Math.min(cw * 0.82, (W - cw - 8) / (n - 1)) : 0;
        const spread = Math.min(4.5, 36 / n);
        [...cards].forEach((el, k) => {
          const off = k - (n - 1) / 2;
          el.style.marginLeft = k ? step - cw + "px" : "0";
          el.style.rotate = off * spread + "deg";
          el.style.marginTop = Math.abs(off) * Math.abs(off) * spread * 0.35 + "px";
          el.style.zIndex = k + 1;
        });
      }

      // Перетаскивание карты пальцем: на карту соперника на столе — побить её, вверх — сыграть
      function bindDrag(el) {
        let st = null;
        el.addEventListener("pointerdown", (e) => {
          if (e.button) return;
          st = { x: e.clientX, y: e.clientY, drag: false, id: e.pointerId };
          try { el.setPointerCapture(e.pointerId); } catch (er) { /* ничего */ }
        });
        el.addEventListener("pointermove", (e) => {
          if (!st || st.id !== e.pointerId) return;
          const dx = e.clientX - st.x, dy = e.clientY - st.y;
          if (!st.drag && Math.hypot(dx, dy) > 12) { st.drag = true; el.classList.add("drag"); }
          if (st.drag) {
            el.style.translate = `${dx}px ${dy}px`;
            wrap.querySelectorAll("[data-drop].over").forEach((d) => d.classList.remove("over"));
            const t = dropAt(e.clientX, e.clientY);
            if (t) t.classList.add("over");
          }
        });
        const end = (e) => {
          if (!st || st.id !== e.pointerId) return;
          const s0 = st;
          st = null;
          wrap.querySelectorAll("[data-drop].over").forEach((d) => d.classList.remove("over"));
          if (!s0.drag) return; // простой тап — сработает обычный click ниже
          el.dataset.dragged = "1"; // после перетаскивания click не нужен
          setTimeout(() => delete el.dataset.dragged, 400);
          el.classList.remove("drag");
          const t = e.type === "pointerup" ? dropAt(e.clientX, e.clientY) : null;
          const up = s0.y - e.clientY > 60;
          const ok = (t || up) && view && (view.ok.includes(el.dataset.id) || view.free);
          if (ok) {
            if (t) ui.target = +t.dataset.drop;
            // Карта остаётся там, где её отпустили, — оттуда и полетит на место.
            // Если ход не приняли (или ждём ответа хозяина) — плавно вернётся в руку.
            playCard(el.dataset.id);
            setTimeout(() => {
              if (!el.isConnected || !el.style.translate) return;
              const r0 = el.style.translate;
              el.style.translate = "";
              el.animate([{ translate: r0 }, { translate: "0 0" }], { duration: 220, easing: "ease-out" });
            }, link ? 1500 : 0);
          } else {
            const r0 = el.style.translate;
            el.style.translate = "";
            el.animate([{ translate: r0 }, { translate: "0 0" }], { duration: 220, easing: "ease-out" });
          }
        };
        el.addEventListener("pointerup", end);
        el.addEventListener("click", () => { if (el.dataset.dragged) { delete el.dataset.dragged; return; } playCard(el.dataset.id); });
        el.addEventListener("pointercancel", end);
      }
      function dropAt(x, y) {
        const under = document.elementsFromPoint(x, y);
        for (const u of under) { const d = u.closest && u.closest("[data-drop]"); if (d && wrap.contains(d)) return d; }
        return null;
      }

      function playCard(id) { // карта по id: проверка, выбор (если нужен) и ход
        if (!view) return;
        if (!view.ok.includes(id) && !view.free) { ctx.vibe(25); shake(id); return; }
        const card = view.hand.find((c) => c.id === id);
        // Карта с выбором (смена цвета, «побить или перевести»…)
        const opts2 = (view.ask && view.ask[id]) || (def.choose && def.choose(card));
        if (opts2) {
          ctx.overlay({
            title: (view.ask && view.ask[id] && view.askTitle) || def.chooseTitle || "Выбери",
            buttons: opts2.map((o) => ({ label: o.label, onClick: () => { ctx.hide(); act({ k: "play", id, ch: o.id, ...ui, ...(o.a || {}) }); } }))
              .concat([{ label: "Отмена", ghost: true, onClick: () => ctx.hide() }]),
          });
          return;
        }
        act({ k: "play", id, ...ui });
      }
      function shake(id) {
        const el = handEl.querySelector(`[data-id="${CSS.escape(id)}"]`);
        if (el && el.animate) el.animate([{ translate: "0 0" }, { translate: "-6px 0" }, { translate: "6px 0" }, { translate: "0 0" }], { duration: 220 });
      }
      function act(a) {
        if (a.mode === undefined) delete a.mode;
        if (host) hostAct(mySeat, a);
        else if (link) { link.send({ t: "act", a }); ui = {}; }
      }

      /* ---------- Ведение партии (у хозяина или с ботами) ---------- */
      function newGame(seats) {
        stopHost();
        host = { seats, s: G.setup(seats.map((x) => x.name), { ...opts }, prev), timer: 0, afk: 0 };
        mySeat = 0; ui = {}; lastFx = -1; view = null;
        seats.forEach((x, i) => { if (x.kind === "net" && x.link) x.link.send({ t: "new", seat: i }); });
        ctx.hide();
        sync();
      }
      function stopHost() { if (host) { clearTimeout(host.timer); clearTimeout(host.afk); } host = null; }
      function sync() {
        if (!host) return;
        const { s, seats } = host;
        render(G.view(s, mySeat));
        seats.forEach((x, i) => { if (x.kind === "net" && x.link) x.link.send({ t: "v", v: G.view(s, i) }); });
        const ov = G.over(s);
        if (ov) {
          clearTimeout(host.timer); clearTimeout(host.afk);
          // Итог партии и счёт за вечер
          (ov.losers || []).forEach((i) => { const nm = seats[i].name; tally[nm] = (tally[nm] || 0) + 1; });
          prev = { loser: (ov.losers || [])[0], names: seats.map((x) => x.name) };
          const t = Object.keys(tally).length ? `\n${def.tallyLabel || "Проигрыши"} за вечер: ` + Object.entries(tally).sort((a, b) => b[1] - a[1]).map(([k, c]) => `${k} — ${c}`).join(" · ") : "";
          const full = { ...ov, text: ov.text + t };
          seats.forEach((x) => { if (x.kind === "net" && x.link) x.link.send({ t: "over", ov: full }); });
          showOver(full);
          return;
        }
        schedule();
      }
      function schedule() {
        if (!host) return;
        clearTimeout(host.timer); clearTimeout(host.afk);
        if (paused) return; // на паузе боты ждут
        const { s, seats } = host;
        // Сначала ходят боты (по очереди, с паузой — чтобы было видно)
        for (let i = 0; i < seats.length; i++) {
          if (seats[i].kind !== "bot") continue;
          const a = G.bot(s, i);
          if (!a) continue;
          host.timer = setTimeout(() => {
            if (!host || host.s !== s) return;
            if (G.act(s, i, a)) { ctx.sfx(a.k === "play" ? "place" : "tap"); sync(); } else schedule();
          }, (def.botDelay || 700) + Math.random() * 450);
          return;
        }
        const au = G.auto(s);
        if (au) { host.timer = setTimeout(() => { if (!host || host.s !== s) return; au.run(); sync(); }, au.delay); }
        // Человек долго не ходит (ушёл, уснул) — через 45 с за него сходит бот, чтобы игра не зависла
        if (room) host.afk = setTimeout(() => {
          if (!host || host.s !== s) return;
          for (let i = 0; i < seats.length; i++) {
            if (seats[i].kind === "bot") continue;
            const vi = G.view(s, i);
            if (!vi.seats[i] || !vi.seats[i].on) continue;
            const a = G.bot(s, i);
            if (a && G.act(s, i, a)) { sync(); return; }
          }
        }, 45000);
      }
      let paused = false;
      function hostAct(i, a) {
        if (!host || paused) return;
        if (G.act(host.s, i, a)) { ctx.sfx(a.k === "play" ? "place" : "tap"); if (i === mySeat) ui = {}; sync(); }
        else if (i === mySeat) { ctx.vibe(30); if (a.id) shake(a.id); }
      }
      function showOver(ov) {
        const win = ov.winners.includes(mySeat), lose = (ov.losers || []).includes(mySeat);
        const title = win ? "Победа! 🎉" : lose ? def.loseTitle || "Проигрыш 😔" : ov.title || "Игра окончена";
        ctx.over({ title, text: esc(ov.text).replace(/\n/g, "<br>"), win, noRecord: true, again: "Ещё партия", delay: 1100 });
      }

      /* ---------- Против ботов ---------- */
      function chooseCount() {
        if (def.options) { rulesOverlay(true, (n) => startBots(n), () => ctx.intro()); return; }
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
        if (!prev || prev.names.join() !== seats.map((x) => x.name).join()) prev = null; // другой состав — с начала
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
        const peer = Arcade.Net.newPeer(Arcade.Net.peerId(def.id, code));
        room = { peer, code, guests: [], bots: 0, started: false };
        prev = null;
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
                if (seat) { seat.kind = "bot"; seat.link = null; seat.name = "🤖 " + seat.name; }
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
        const names = lobbyNames(), total = names.length, mx = maxPlayers();
        room.guests.forEach((g) => g.link.send({ t: "lobby", names, code: room.code, rules: summary() }));
        const buttons = [];
        if (total >= def.min && total <= mx) buttons.push({ label: `Начать игру (${total})`, onClick: startOnline });
        if (total < mx) buttons.push({ label: "+ Добавить бота", ghost: true, onClick: () => { room.bots++; lobby(); } });
        if (room.bots) buttons.push({ label: "− Убрать бота", ghost: true, onClick: () => { room.bots--; lobby(); } });
        if (def.options) buttons.push({ label: "⚙️ Правила", sub: summary(), ghost: true, onClick: () => rulesOverlay(false, lobby, lobby) });
        buttons.push({ label: "Закрыть комнату", ghost: true, onClick: () => { closeNet(); ctx.intro(); } });
        ctx.overlay({
          title: "Комната создана",
          html: `<p class="net-code">${room.code}</p><p class="net-wait">Скажи код друзьям. Игроки (${total}/${mx}):</p><ul class="cg-lobby">${names.map((n) => `<li>${esc(n)}</li>`).join("")}</ul>${total < def.min ? `<p class="net-wait">Нужно хотя бы ${def.min} — подожди друга или добавь бота</p>` : ""}${total > mx ? `<p class="net-wait">С такими правилами можно не больше ${mx} игроков — убери бота или поменяй колоду</p>` : ""}`,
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
        const peer = Arcade.Net.newPeer();
        let done = false;
        const timer = setTimeout(() => { if (!done) { try { peer.destroy(); } catch (e) { /* ничего */ } fail(`Комната ${code} не отвечает. ${Arcade.Net.NO_LINK}`); } }, Arcade.Net.WAIT);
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
            html: `${m.rules ? `<p class="net-wait">Правила: <b>${esc(m.rules)}</b></p>` : ""}<p class="net-wait">Игроки:</p><ul class="cg-lobby">${m.names.map((n) => `<li>${esc(n)}</li>`).join("")}</ul><p class="net-wait">Ждём, пока хозяин начнёт…</p>`,
            buttons: [{ label: "Выйти", ghost: true, onClick: () => { closeNet(); ctx.intro(); } }],
          });
        } else if (m.t === "full") {
          fail("Эта комната уже играет или заполнена.");
        } else if (m.t === "new") {
          mySeat = m.seat; ui = {}; lastFx = -1; view = null;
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
        pause() { paused = true; if (host) { clearTimeout(host.timer); clearTimeout(host.afk); } },
        resume() { paused = false; schedule(); },
        key(e) {
          if (!view) return false;
          const n = +e.key;
          if (n >= 1 && n <= 9 && view.hand[n - 1]) { playCard(view.hand[n - 1].id); return true; }
          if (e.key === "Enter" && view.btns && view.btns.length) { const b = view.btns.find((x) => !x.toggle) || view.btns[0]; act({ k: b.id, v: b.v }); return true; }
          if ((e.code === "KeyH") && view.hint) { showHint(); return true; }
          return false;
        },
        resize: fitHand,
        destroy() { closeNet(); window.removeEventListener("resize", fitHand); },
      };
    },
  });
})();
