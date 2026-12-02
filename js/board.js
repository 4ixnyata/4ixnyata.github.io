/* =====================================================================
   НАСТОЛКИ — общая основа для игр вдвоём на доске (шахматы, шашки, нарды).
   Режимы: бот (3 уровня), вдвоём на одном экране, по сети.
   Сама игра описывается «логикой» (чистые правила) и «видом» (рисует доску):
     logic.init(opts, rng) → состояние s (s.turn — 0 или 1, кто ходит)
     logic.moves(s)        → список возможных ходов (объекты; {auto:true} — сделать самим)
     logic.play(s, m, rng) → новое состояние
     logic.result(s)       → null или { w: 0|1|null, why }
     logic.bot(s, level)   → ход бота
     logic.note(s)         → короткая подпись («Шах!»)
     view(host, api)       → { render(s, info), resize(), extra?(s, c) }
   По сети: хозяин комнаты считает игру, гость присылает ходы, хозяин рассылает состояние.
   ===================================================================== */
(() => {
  const logics = {};
  Arcade.boards = { logics };

  const LEVELS = [
    { id: "easy", label: "Бот: лёгкий", sub: "для разминки" },
    { id: "mid", label: "Бот: средний", sub: "думает получше" },
    { id: "hard", label: "Бот: сложный", sub: "сильный соперник 😈" },
  ];
  const isBot = (m) => m === "easy" || m === "mid" || m === "hard";
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const clock = (ms) => { const t = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };

  Arcade.boardGame = function (def) {
    const L = def.logic;
    logics[def.id] = L;
    const tKey = def.id + "-bot";
    const loadTally = (store) => store.get(tKey, { w: 0, l: 0, d: 0 });

    Arcade.add({
      id: def.id, name: def.name, emoji: def.emoji, color: def.color, desc: def.desc, how: def.how, tips: def.tips, keys: def.keys,
      scoreIcon: "⚔️", noBest: true,
      modes: [
        ...LEVELS.map((l) => ({ ...l, sub: (def.levelSub && def.levelSub[l.id]) || l.sub })),
        { id: "duo", label: "Вдвоём", sub: "на одном экране" },
        { id: "online", label: "🌐 По сети", sub: "с другом по коду комнаты" },
      ],
      cardInfo(store) {
        const t = loadTally(store);
        return t.w + t.l + t.d ? `ты ${t.w} : ${t.l} бот` : "ещё не играл";
      },

      create(ctx) {
        const wrap = document.createElement("div");
        wrap.className = "bg-wrap";
        wrap.innerHTML = `<div class="bg-bar"></div><div class="bg-host"></div><div class="bg-bar"></div><div class="bg-status"></div>`;
        ctx.root.append(wrap);
        const [barTop, host, barBot, statusEl] = wrap.children;
        const resignBtn = document.createElement("button");
        resignBtn.type = "button";
        resignBtn.className = "btn ghost bg-resign";
        resignBtn.textContent = "🏳️ Сдаться";
        resignBtn.hidden = true;
        ctx.controls.append(resignBtn);

        let mode = "", s = null, me = 0, round = 0, over = false, thinking = false, waitMove = false;
        let timer = 0, since = 0, link = null, again = false;
        let opts = {};
        (def.options || []).forEach((o) => { opts[o.id] = o.choices[0].v; });
        Object.assign(opts, ctx.store.get(def.id + "-opts", {}));
        let tally = loadTally(ctx.store), duo = [0, 0, 0], net = { me: 0, op: 0, d: 0 };

        const view = def.view(host, { move: (m) => human(m), sfx: (n) => ctx.sfx(n), vibe: (p) => ctx.vibe(p) });

        const online = () => mode === "online";
        const boss = () => !online() || (link && link.role === "host"); // кто считает игру
        const result = () => {
          if (!s) return null;
          if (s.flag != null) return { w: 1 - s.flag, why: "время вышло ⏰" };
          if (s.resign != null) return { w: 1 - s.resign, why: "соперник сдался 🏳️" };
          return L.result(s);
        };
        const left = (c) => s.clk[c] - (s.turn === c && since && !over ? Date.now() - since : 0);
        const autoNow = () => { const ms = L.moves(s); return ms.length > 0 && ms.every((x) => x.auto); };
        const canAct = () => !!s && !over && !thinking && !waitMove && ctx.running && (mode === "duo" || s.turn === me) && !autoNow();
        const who = (c) => (mode === "duo" ? def.sides[c].name : c === me ? "Ты" : online() ? "Соперник" : "Бот");

        // Окно правил (варианты игры, часы)
        function rules(onDone, onBack) {
          const draw = () => {
            const groups = def.options.map((d) => `<div class="cg-opt"><span>${d.label}</span><div>${d.choices.map((c) => `<button type="button" data-o="${d.id}" data-v="${c.v}" class="${opts[d.id] === c.v ? "on" : ""}">${c.label}</button>`).join("")}</div></div>`).join("");
            const note = def.optNote ? def.optNote(opts) : "";
            ctx.overlay({
              title: `${def.emoji} ${def.name}`,
              html: `<div class="cg-opts">${groups}</div>${note ? `<p class="cg-note">${note}</p>` : ""}`,
              buttons: [
                { label: "Играть", onClick: () => { ctx.store.set(def.id + "-opts", opts); onDone(); } },
                { label: "Назад", ghost: true, onClick: onBack },
              ],
            });
            document.querySelectorAll(".cg-opts button").forEach((b) => b.addEventListener("click", () => {
              const d = def.options.find((x) => x.id === b.dataset.o);
              opts[d.id] = d.choices.find((x) => String(x.v) === b.dataset.v).v;
              ctx.sfx("tap");
              draw();
            }));
          };
          draw();
        }

        /* ---------- Отрисовка ---------- */
        function bars() {
          if (!s) { barTop.innerHTML = barBot.innerHTML = ""; return; }
          const bottom = mode === "duo" ? 0 : me;
          [[barTop, 1 - bottom], [barBot, bottom]].forEach(([el, c]) => {
            const extra = view.extra ? view.extra(s, c) : "";
            el.className = "bg-bar" + (!over && s.turn === c ? " on" : "");
            el.innerHTML = `<i class="bg-dot ${def.sides[c].cls}"></i><b>${who(c)}</b><span class="bg-extra">${extra}</span>${s.clk ? `<span class="bg-clock${left(c) < 20000 ? " low" : ""}">${clock(left(c))}</span>` : ""}`;
          });
        }
        function status() {
          if (!s || over) return "";
          const note = L.note ? L.note(s) : "";
          let t;
          if (mode === "duo") t = `Ходят ${def.sides[s.turn].who}`;
          else if (s.turn === me) t = waitMove ? "Отправляю ход…" : "Твой ход";
          else t = online() ? "Ход соперника…" : "Бот думает…";
          return t + (note ? ` · <b>${note}</b>` : "");
        }
        function refresh() {
          if (!s) return;
          const can = canAct();
          view.render(s, { me: mode === "duo" ? 0 : me, can, moves: can ? L.moves(s) : [], duo: mode === "duo", over });
          bars();
          statusEl.innerHTML = status();
          resignBtn.hidden = over || mode === "duo";
        }
        // Часы: перерисовка и проверка «флажка»
        const tick = setInterval(() => {
          if (!s || !s.clk || over || !ctx.running) return;
          bars();
          if (boss() && left(s.turn) <= 0) { s.clk[s.turn] = 0; s.flag = s.turn; send(); end(); }
        }, 250);

        /* ---------- Ходы ---------- */
        function apply(m) {
          if (s.clk && since) s.clk[s.turn] = left(s.turn);
          s = L.play(s, m, Math.random) || s;
          since = Date.now();
          send();
          refresh();
          if (result()) return end();
          schedule();
        }
        function schedule() {
          clearTimeout(timer);
          if (!s || over || !boss()) return;
          if (autoNow()) {
            const m = L.moves(s)[0];
            timer = setTimeout(() => { if (ctx.running && !over) apply(m); }, def.autoDelay || 1300);
            return;
          }
          if (isBot(mode) && s.turn !== me) {
            thinking = true;
            refresh();
            timer = setTimeout(() => {
              if (!ctx.running || over) { thinking = false; return; }
              const m = L.bot(s, mode);
              thinking = false;
              apply(m);
            }, def.botDelay ? def.botDelay(s) : 450);
          }
        }
        function human(m) {
          if (!canAct()) return;
          if (!L.moves(s).some((x) => same(x, m))) return;
          if (online() && link.role === "guest") { waitMove = true; link.send({ t: "m", m }); refresh(); return; }
          apply(m);
        }
        function newState() {
          s = L.init(opts, Math.random);
          s.n = round;
          if (def.clock && opts.clock) s.clk = [opts.clock * 60000, opts.clock * 60000];
          since = Date.now();
          over = false; thinking = false; waitMove = false;
        }

        function end() {
          if (over) return;
          over = true;
          clearTimeout(timer);
          thinking = false;
          const r = result();
          refresh();
          let title, win = false;
          const pts = r.pts > 1 ? r.pts : 1;
          if (mode === "duo") {
            if (r.w == null) { duo[2]++; title = "Ничья 🤝"; } else { duo[r.w] += pts; title = `Победили ${def.sides[r.w].who} 🎉`; win = true; }
          } else {
            const t = online() ? net : null;
            if (r.w == null) { title = "Ничья 🤝"; if (t) t.d++; else tally.d++; }
            else if (r.w === me) { title = "Ты выиграл! 🎉"; win = true; if (t) t.me += pts; else tally.w += pts; }
            else { title = online() ? "Соперник победил 😤" : "Бот победил 🤖"; if (t) t.op += pts; else tally.l += pts; }
            if (!t) ctx.store.set(tKey, tally);
          }
          let why = r.why || "";
          if (r.why && r.w != null && r.resignBy == null && s.resign === me) why = "ты сдался 🏳️";
          if (s.flag === me && mode !== "duo") why = "у тебя закончилось время ⏰";
          showScore();
          const score = mode === "duo" ? `Счёт: ${def.sides[0].name.toLowerCase()} ${duo[0]} · ${def.sides[1].name.toLowerCase()} ${duo[1]} · ничьих ${duo[2]}`
            : online() ? `Счёт: ты ${net.me} · соперник ${net.op} · ничьих ${net.d}` : `Счёт: ты ${tally.w} · бот ${tally.l} · ничьих ${tally.d}`;
          again = true;
          ctx.over({ title, text: (why ? why[0].toUpperCase() + why.slice(1) + ". " : "") + score, win, noRecord: true, again: "Ещё партия", delay: 1400 });
        }
        function showScore() { ctx.score(online() ? `${net.me}:${net.op}` : mode === "duo" ? `${duo[0]}:${duo[1]}` : `${tally.w}:${tally.l}`); }

        resignBtn.addEventListener("click", () => {
          if (!s || over || mode === "duo") return;
          ctx.overlay({
            title: "Сдаться? 🏳️", text: "Партия засчитается сопернику.",
            buttons: [
              { label: "Да, сдаюсь", onClick: () => {
                ctx.hide();
                if (over) return;
                if (online() && link && link.role === "guest") { link.send({ t: "resign" }); return; }
                s.resign = me; send(); end();
              } },
              { label: "Нет, играем", ghost: true, onClick: () => ctx.hide() },
            ],
          });
        });

        /* ---------- По сети ---------- */
        function send() { if (online() && link && link.role === "host" && s) link.send({ t: "s", s, you: 1 - me, n: round }); }
        function newOnline() {
          round++;
          me = round % 2 ? 0 : 1; // цвет хозяина меняется каждую партию
          newState();
          ctx.hide();
          showScore();
          send();
          refresh();
          schedule();
        }
        const leave = () => { if (link) { link.close(); link = null; } ctx.intro(); };
        async function goOnline() {
          const l = await Arcade.Net.connect(ctx, def.id);
          if (!l) return;
          link = l;
          net = { me: 0, op: 0, d: 0 };
          round = 0;
          link.onData(onNet);
          link.onClose(() => {
            link = null;
            clearTimeout(timer);
            ctx.overlay({
              title: "Связь потеряна 📡", text: "Соперник вышел или пропал интернет.",
              buttons: [{ label: "Подключиться снова", onClick: () => ctx.restart() }, { label: "Другой режим", ghost: true, onClick: () => ctx.intro() }],
            });
          });
          if (link.role === "host") {
            if (def.options) rules(newOnline, leave);
            else newOnline();
          } else {
            ctx.overlay({ title: "Подключено ✅", text: "Хозяин комнаты выбирает правила…", buttons: [{ label: "Выйти", ghost: true, onClick: leave }] });
          }
        }
        function onNet(m) {
          if (link.role === "host") {
            if (m.t === "m" && s && !over && s.turn !== me) {
              if (L.moves(s).some((x) => same(x, m.m))) apply(m.m);
              else send(); // ход устарел — пусть гость увидит, как есть
            } else if (m.t === "resign" && s && !over) { s.resign = 1 - me; send(); end(); }
            else if (m.t === "again" && over) ctx.restart();
            return;
          }
          if (m.t !== "s") return;
          waitMove = false;
          if (m.n !== round) { // новая партия
            round = m.n; me = m.you; s = m.s; over = false; since = Date.now();
            if (!ctx.running) { ctx.restart(); return; }
            ctx.hide();
            showScore();
            refresh();
            return;
          }
          s = m.s;
          since = Date.now();
          refresh();
          if (!over && result()) end();
        }

        // Стартовое окно игры показали заново — значит, правила можно спросить снова
        const msgEl = document.querySelector(".g-msg");
        const mo = new MutationObserver(() => { const h = msgEl.querySelector("h2"); if (h && h.textContent === `${def.emoji} ${def.name}` && !msgEl.querySelector(".cg-opts")) again = false; });
        mo.observe(msgEl, { childList: true });

        return {
          start(m) {
            clearTimeout(timer);
            thinking = false; waitMove = false;
            if (m !== "online" && link) { link.close(); link = null; }
            const changed = m !== mode;
            mode = m;
            if (online()) {
              if (!link) { s = null; bars(); statusEl.innerHTML = ""; view.clear && view.clear(); goOnline(); return; }
              if (link.role === "host") newOnline();
              else if (s && !over) { ctx.hide(); refresh(); }
              else {
                link.send({ t: "again" });
                ctx.overlay({ title: "Ждём соперника…", text: "Хозяин комнаты скоро начнёт новую партию", buttons: [{ label: "Выйти", ghost: true, onClick: leave }] });
              }
              return;
            }
            const go = () => {
              ctx.hide();
              round++;
              me = isBot(mode) ? (round % 2 ? 0 : 1) : 0; // с ботом цвета меняются каждую партию
              newState();
              showScore();
              refresh();
              schedule();
            };
            if (def.options && (!again || changed)) { again = false; rules(go, () => ctx.intro()); return; }
            again = false;
            go();
          },
          pause() {
            clearTimeout(timer);
            thinking = false;
            if (s && s.clk && !online() && since && !over) { s.clk[s.turn] = left(s.turn); since = 0; }
          },
          resume() {
            if (s && s.clk && !online()) since = Date.now();
            refresh();
            schedule();
          },
          resize() { if (view.resize) view.resize(); },
          destroy() { clearTimeout(timer); clearInterval(tick); mo.disconnect(); if (link) link.close(); },
        };
      },
    });
  };

  /* ---------- Доска 8×8 для шахмат и шашек ----------
     Клетки, фигуры (плавно переезжают), подсветка, тап и перетаскивание. */
  Arcade.boards.grid = function (host, onSquare) {
    const el = document.createElement("div");
    el.className = "bg-grid";
    const sqs = [];
    for (let i = 0; i < 64; i++) {
      const q = document.createElement("div");
      q.className = "bg-sq " + (((i >> 3) + (i & 7)) % 2 ? "d" : "l");
      q.dataset.i = i;
      el.append(q);
      sqs.push(q);
    }
    const layer = document.createElement("div");
    layer.className = "bg-pieces";
    el.append(layer);
    host.append(el);
    let flip = false;
    const pieces = new Map(); // id → элемент
    const xy = (i) => { let r = i >> 3, c = i & 7; if (flip) { r = 7 - r; c = 7 - c; } return [c, r]; };
    const tr = (i) => { const [x, y] = xy(i); return `translate(${x * 100}%, ${y * 100}%)`; };
    // Подписи клеток (буквы и цифры по краю)
    function labels() {
      sqs.forEach((q, i) => {
        const [x, y] = xy(i);
        const r = i >> 3, c = i & 7;
        q.style.gridArea = `${y + 1} / ${x + 1}`;
        q.innerHTML = (y === 7 ? `<em class="fl">${"abcdefgh"[c]}</em>` : "") + (x === 0 ? `<em class="rk">${8 - r}</em>` : "");
      });
    }
    labels();

    // Где палец — какая клетка
    const sqAt = (cx, cy) => {
      const r = el.getBoundingClientRect();
      let x = Math.floor(((cx - r.left) / r.width) * 8), y = Math.floor(((cy - r.top) / r.height) * 8);
      if (x < 0 || x > 7 || y < 0 || y > 7) return -1;
      if (flip) { x = 7 - x; y = 7 - y; }
      return y * 8 + x;
    };
    /* Управление: нажал на свою фигуру — она выбрана (можно тащить);
       отпустил на другой клетке — ход; тап по клетке-цели — тоже ход.
       onSquare(i, "down") возвращает { id }, если фигуру можно взять. */
    let drag = null;
    el.addEventListener("pointerdown", (e) => {
      const i = sqAt(e.clientX, e.clientY);
      if (i < 0) return;
      const picked = onSquare(i, "down");
      drag = { i, picked: !!picked, p: picked ? pieces.get(picked.id) : null, x0: e.clientX, y0: e.clientY, moved: false };
      try { el.setPointerCapture(e.pointerId); } catch (er) { /* ничего */ }
    });
    el.addEventListener("pointermove", (e) => {
      if (!drag || !drag.p) return;
      const dx = e.clientX - drag.x0, dy = e.clientY - drag.y0;
      if (!drag.moved && Math.hypot(dx, dy) < 8) return;
      drag.moved = true;
      drag.p.classList.add("drag");
      drag.p.style.transform = `${tr(drag.i)} translate(${dx}px, ${dy}px)`;
    });
    const endDrag = (e, cancel) => {
      if (!drag) return;
      const d = drag;
      drag = null;
      if (d.p) { d.p.classList.remove("drag"); d.p.style.transform = tr(+d.p.dataset.sq); }
      if (cancel) return;
      const i = sqAt(e.clientX, e.clientY);
      if (d.moved) { if (i >= 0 && i !== d.i) onSquare(i, "drop"); }
      else if (!d.picked && i >= 0) onSquare(i, "tap");
    };
    el.addEventListener("pointerup", (e) => endDrag(e));
    el.addEventListener("pointercancel", (e) => endDrag(e, true));
    // Клик без мыши (клавиатура, проверки) — как тап
    el.addEventListener("click", (e) => {
      if (e.detail === 0) { const i = sqAt(e.clientX, e.clientY); if (i >= 0) onSquare(i, "tap"); }
    });

    return {
      el,
      setFlip(f) { if (f !== flip) { flip = f; labels(); pieces.forEach((p) => { p.style.transform = tr(+p.dataset.sq); }); } },
      // list: [{ id, sq, html, cls }]; anim: { id, path } — пройти по клеткам (шашки)
      pieces(list, anim) {
        const seen = new Set();
        list.forEach((pc) => {
          seen.add(pc.id);
          let p = pieces.get(pc.id);
          if (!p) {
            p = document.createElement("div");
            p.className = "bg-pc";
            p.style.transform = tr(pc.sq);
            layer.append(p);
            pieces.set(pc.id, p);
            p.animate([{ opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1 }], { duration: 200 });
          }
          if (p.dataset.html !== pc.html) { p.innerHTML = pc.html; p.dataset.html = pc.html; }
          p.className = "bg-pc " + (pc.cls || "");
          if (+p.dataset.sq !== pc.sq || p.dataset.sq === undefined) {
            if (anim && anim.id === pc.id && anim.path.length > 2) {
              p.style.transition = "none";
              p.animate(anim.path.map((i) => ({ transform: tr(i) })), { duration: 200 * (anim.path.length - 1), easing: "ease-in-out" });
              p.style.transform = tr(pc.sq);
              requestAnimationFrame(() => { p.style.transition = ""; });
            } else p.style.transform = tr(pc.sq);
            p.dataset.sq = pc.sq;
          }
        });
        pieces.forEach((p, id) => {
          if (seen.has(id)) return;
          pieces.delete(id);
          const delay = anim ? 200 * (anim.path.length - 1) : 150;
          p.animate([{ opacity: 1, scale: 1 }, { opacity: 0, scale: 0.4 }], { duration: 250, delay, fill: "forwards" }).onfinish = () => p.remove();
        });
      },
      // marks: { i: "класс класс" }
      marks(m) { sqs.forEach((q, i) => { const c = "bg-sq " + (((i >> 3) + (i & 7)) % 2 ? "d" : "l") + (m[i] ? " " + m[i] : ""); if (q.className !== c) q.className = c; }); },
      clear() { pieces.forEach((p) => p.remove()); pieces.clear(); this.marks({}); },
      fit() {
        const w = host.clientWidth, h = host.clientHeight;
        const size = Math.max(160, Math.floor(Math.min(w, h, 640) / 8) * 8);
        el.style.width = el.style.height = size + "px";
        el.style.setProperty("--sq", size / 8 + "px");
      },
    };
  };
})();
