/* =====================================================================
   САПЁР — тап открывает, долгое нажатие ставит флажок.
   Первый ход всегда безопасный. Рекорд — лучшее время на каждом уровне.
   ===================================================================== */
(() => {
  const CFG = {
    easy: { c: 9, r: 9, m: 10 },
    mid: { c: 10, r: 14, m: 24 },
    hard: { c: 12, r: 18, m: 42 },
  };
  // Время: до минуты — с десятыми, дальше — минуты:секунды
  const fmtTime = (v) => (v < 60 ? v.toFixed(1).replace(".", ",") + " с" : Math.floor(v / 60) + ":" + String(Math.floor(v % 60)).padStart(2, "0"));
  const clock = (sec) => Math.floor(sec / 60) + ":" + String(Math.floor(sec % 60)).padStart(2, "0");

  Arcade.add({
    id: "mines", name: "Сапёр", emoji: "💣", color: "#3de0ff", scoreIcon: "⏱", realtime: true, lower: true,
    desc: "Открывай клетки и обходи мины",
    how: "Тап — открыть клетку, долгое нажатие — флажок 🚩. Цифра = сколько мин вокруг. Тап по цифре открывает соседей, если флажки уже стоят.",
    modes: [
      { id: "easy", label: "Лёгкий", sub: "9×9 · 10 мин" },
      { id: "mid", label: "Средний", sub: "10×14 · 24 мины" },
      { id: "hard", label: "Сложный", sub: "12×18 · 42 мины" },
    ],
    fmt: fmtTime,
    keys: "<kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> — курсор · <kbd>Пробел</kbd> — открыть · <kbd>F</kbd> — флажок · <kbd>H</kbd> — подсказка · мышь: правая кнопка — флажок",
    tips: [
      "Цифра 1 рядом с одной закрытой клеткой — там точно мина.",
      "Тапни по цифре, когда вокруг уже стоят все флажки, — откроются все соседи сразу.",
      "Застрял? Кнопка 💡 откроет безопасную клетку (но +10 секунд).",
      "Узор 1-2-1 вдоль стены: мины под единицами, под двойкой пусто.",
    ],

    create(ctx) {
      const board = document.createElement("div");
      board.className = "ms-board";
      ctx.root.append(board);
      ctx.controls.innerHTML = `<div class="chip ms-left">💣 <b>0</b></div>
        <button class="tog ms-mode" type="button" aria-pressed="false">⛏ Открываю</button>
        <button class="hint-btn ms-hint" type="button">💡 +10 с</button>`;
      const leftEl = ctx.controls.querySelector(".ms-left b");
      const modeBtn = ctx.controls.querySelector(".ms-mode");
      const hintBtn = ctx.controls.querySelector(".ms-hint");

      let cfg = CFG.easy, cells = [], first = true, opened = 0, flags = 0, done = false;
      let started = false, t0 = 0, acc = 0, iv = 0, flagMode = false, kc = -1;

      // Курсор для игры с клавиатуры
      function setKc(i) {
        if (kc >= 0 && cells[kc]) cells[kc].el.classList.remove("kb-cur");
        kc = i;
        if (kc >= 0) cells[kc].el.classList.add("kb-cur");
      }
      // Подсказка: открывает безопасную клетку рядом с уже открытыми, но добавляет 10 секунд
      function hint() {
        if (done || !ctx.running) return;
        if (first) { open(((cfg.r / 2) | 0) * cfg.c + ((cfg.c / 2) | 0)); return; }
        const closed = cells.filter((c) => !c.open && !c.mine && !c.flag);
        const near = closed.filter((c) => around(c.i).some((j) => cells[j].open));
        const pool = near.length ? near : closed;
        if (!pool.length) return;
        const c = pool[(Math.random() * pool.length) | 0];
        acc += 10000;
        showTime();
        open(c.i);
        c.el.classList.add("hint-pulse");
        ctx.sfx("flag");
      }
      hintBtn.addEventListener("click", hint);

      /* ---------- Поле ---------- */
      function build() {
        board.innerHTML = "";
        board.style.setProperty("--cols", cfg.c);
        cells = [];
        kc = -1;
        for (let i = 0; i < cfg.c * cfg.r; i++) {
          const el = document.createElement("div");
          el.className = "ms-cell";
          el.dataset.i = i;
          board.append(el);
          cells.push({ i, x: i % cfg.c, y: (i / cfg.c) | 0, mine: false, n: 0, open: false, flag: false, el });
        }
        fit();
      }
      function fit() {
        const { w, h } = ctx.size();
        const cs = Math.floor(Math.min((w - 12 - (cfg.c - 1) * 2) / cfg.c, (h - 12 - (cfg.r - 1) * 2) / cfg.r, 46));
        board.style.setProperty("--cs", Math.max(18, cs) + "px");
      }
      function around(i) {
        const { x, y } = cells[i], out = [];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          if (!dx && !dy) continue;
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < cfg.c && ny < cfg.r) out.push(ny * cfg.c + nx);
        }
        return out;
      }
      // Мины расставляем после первого тапа — вокруг него их не будет
      function plant(safe) {
        const ban = new Set([safe, ...around(safe)]);
        const pool = cells.filter((c) => !ban.has(c.i)).map((c) => c.i);
        for (let k = 0; k < cfg.m; k++) {
          const j = k + ((Math.random() * (pool.length - k)) | 0);
          [pool[k], pool[j]] = [pool[j], pool[k]];
          cells[pool[k]].mine = true;
        }
        cells.forEach((c) => { c.n = around(c.i).filter((j) => cells[j].mine).length; });
      }
      function paint(c) {
        c.el.className = "ms-cell" + (c.open ? " o" : "") + (c.flag ? " f" : "") + (c.i === kc ? " kb-cur" : "");
        c.el.textContent = c.open ? (c.n || "") : c.flag ? "🚩" : "";
        if (c.open && c.n) c.el.dataset.n = c.n;
      }

      /* ---------- Таймер ---------- */
      const elapsed = () => acc + (t0 ? performance.now() - t0 : 0);
      const showTime = () => ctx.score(clock(elapsed() / 1000));
      function runClock() { t0 = performance.now(); clearInterval(iv); iv = setInterval(showTime, 250); }
      function stopClock() { if (t0) acc += performance.now() - t0; t0 = 0; clearInterval(iv); }

      /* ---------- Ходы ---------- */
      function open(i) {
        const c = cells[i];
        if (c.open || c.flag || done) return;
        if (first) { first = false; plant(i); started = true; runClock(); }
        if (c.mine) return lose(i);
        // Заливка: пустые клетки открывают соседей
        const st = [i];
        let n = 0;
        while (st.length) {
          const k = st.pop(), cc = cells[k];
          if (cc.open || cc.flag) continue;
          cc.open = true; opened++; n++;
          paint(cc);
          if (cc.n === 0) around(k).forEach((j) => { if (!cells[j].open && !cells[j].flag) st.push(j); });
        }
        ctx.sfx(n > 4 ? "clear" : "tap");
        if (opened === cfg.c * cfg.r - cfg.m) win();
      }
      function chord(i) {
        const c = cells[i];
        if (!c.open || !c.n) return;
        const nb = around(i);
        if (nb.filter((j) => cells[j].flag).length !== c.n) return;
        nb.forEach((j) => { if (!done) open(j); });
      }
      function toggleFlag(i) {
        const c = cells[i];
        if (c.open || done) return;
        c.flag = !c.flag;
        flags += c.flag ? 1 : -1;
        leftEl.textContent = cfg.m - flags;
        paint(c);
        ctx.sfx("flag");
        ctx.vibe(15);
      }
      function lose(i) {
        done = true;
        stopClock();
        cells.forEach((c) => {
          if (c.mine && !c.flag) { c.el.className = "ms-cell o m"; c.el.textContent = "💣"; }
          if (!c.mine && c.flag) { c.el.classList.add("x"); c.el.textContent = "❌"; }
        });
        cells[i].el.classList.add("boom");
        ctx.sfx("boom");
        ctx.vibe([80, 40, 120]);
        ctx.over({ title: "Бум! 💥", text: "Мина. Бывает. Ещё разок?", delay: 1100 });
      }
      function win() {
        done = true;
        stopClock();
        cells.forEach((c) => { if (c.mine && !c.flag) { c.flag = true; paint(c); } });
        leftEl.textContent = 0;
        const sec = Math.round(elapsed() / 100) / 10;
        ctx.score(clock(sec));
        ctx.over({ score: sec, win: true, delay: 500 });
      }
      function act(i) {
        const c = cells[i];
        if (c.open) chord(i); else if (flagMode) toggleFlag(i); else open(i);
      }

      /* ---------- Касания: тап, долгое нажатие, правая кнопка мыши ---------- */
      let lp = 0, lpFired = false, downI = -1, x0 = 0, y0 = 0;
      board.addEventListener("pointerdown", (e) => {
        const t = e.target.closest(".ms-cell");
        if (!t || done || !ctx.running) return;
        downI = +t.dataset.i; lpFired = false; x0 = e.clientX; y0 = e.clientY;
        if (e.button === 2) { toggleFlag(downI); lpFired = true; return; }
        clearTimeout(lp);
        lp = setTimeout(() => {
          lpFired = true;
          if (downI >= 0) { if (flagMode) open(downI); else toggleFlag(downI); }
        }, 380);
      });
      board.addEventListener("pointermove", (e) => {
        if (downI >= 0 && Math.hypot(e.clientX - x0, e.clientY - y0) > 12) { clearTimeout(lp); downI = -1; }
      });
      board.addEventListener("pointerup", () => {
        clearTimeout(lp);
        const i = downI;
        downI = -1;
        if (i < 0 || lpFired || !ctx.running) return;
        act(i);
      });
      board.addEventListener("pointercancel", () => { clearTimeout(lp); downI = -1; });
      board.addEventListener("contextmenu", (e) => e.preventDefault());

      // Переключатель: тап открывает или ставит флажки (удобно одной рукой)
      modeBtn.addEventListener("click", () => {
        flagMode = !flagMode;
        modeBtn.textContent = flagMode ? "🚩 Ставлю флажки" : "⛏ Открываю";
        modeBtn.classList.toggle("on", flagMode);
        modeBtn.setAttribute("aria-pressed", flagMode);
        ctx.sfx("tap");
      });

      build();
      leftEl.textContent = cfg.m;

      return {
        start(mode) {
          cfg = CFG[mode] || CFG.easy;
          first = true; opened = 0; flags = 0; done = false;
          started = false; t0 = 0; acc = 0; clearInterval(iv);
          leftEl.textContent = cfg.m;
          ctx.score("0:00");
          board.classList.remove("hide");
          build();
        },
        pause() { stopClock(); board.classList.add("hide"); },
        resume() { board.classList.remove("hide"); if (started && !done) runClock(); },
        key(e) {
          const k = e.key.toLowerCase();
          const D = { arrowleft: [-1, 0], a: [-1, 0], ф: [-1, 0], arrowright: [1, 0], d: [1, 0], в: [1, 0], arrowup: [0, -1], w: [0, -1], ц: [0, -1], arrowdown: [0, 1], s: [0, 1], ы: [0, 1] }[k];
          if (D) {
            if (kc < 0) { setKc(((cfg.r / 2) | 0) * cfg.c + ((cfg.c / 2) | 0)); return true; }
            const x = Math.max(0, Math.min(cfg.c - 1, cells[kc].x + D[0])), y = Math.max(0, Math.min(cfg.r - 1, cells[kc].y + D[1]));
            setKc(y * cfg.c + x);
            return true;
          }
          if (kc < 0 && (k === " " || k === "enter" || k === "f" || k === "а")) { setKc(((cfg.r / 2) | 0) * cfg.c + ((cfg.c / 2) | 0)); return true; }
          if (k === " " || k === "enter") { if (cells[kc].open) chord(kc); else open(kc); return true; }
          if (k === "f" || k === "а") { toggleFlag(kc); return true; }
          if (k === "h" || k === "р") { hint(); return true; }
          return false;
        },
        resize: fit,
        destroy() { clearInterval(iv); clearTimeout(lp); },
      };
    },
  });
})();
