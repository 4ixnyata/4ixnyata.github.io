/* =====================================================================
   КРИСТАЛЛЫ — «три в ряд». Меняй соседние камни местами, собирай линии.
   30 ходов: набери как можно больше. Цепочки и линии из 4–5 дают бонус.
   ===================================================================== */
(() => {
  const N = 8, MOVES = 30;
  const GEMS = [
    { c: "#ff3d6e", s: "◆" }, { c: "#3de0ff", s: "●" }, { c: "#3dff9c", s: "▲" },
    { c: "#ffe53d", s: "★" }, { c: "#a855ff", s: "■" }, { c: "#ff9a3d", s: "♥" },
  ];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const rnd = (n) => (Math.random() * n) | 0;

  Arcade.add({
    id: "match3", name: "Кристаллы", emoji: "💎", color: "#a855ff", scoreIcon: "⭐",
    desc: "Три в ряд за 30 ходов",
    how: "Свайпни камень в сторону соседа (или тапни два соседних) — они поменяются. Три и больше одинаковых в ряд исчезают. Цепочки и линии из 4–5 — бонус.",
    modes: [
      { id: "easy", label: "Легко", sub: "45 ходов" },
      { id: "", label: "Нормально", sub: "30 ходов" },
      { id: "hard", label: "Хардкор", sub: "20 ходов" },
    ],
    keys: "<kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> — курсор · <kbd>Пробел</kbd> — взять камень, потом стрелка — поменять · <kbd>H</kbd> — подсказка",
    tips: ["Собирай внизу поля — упавшие сверху камни чаще дают цепочки.", "Линия из 4 даёт +50, из 5 — +150.", "Не видишь ход? Кнопка 💡 покажет. А если ждать 8 секунд — подсказка появится сама."],

    create(ctx) {
      const MOVES_BY = { easy: 45, "": 30, hard: 20 };
      const info = document.createElement("div");
      info.className = "m3-info";
      info.innerHTML = `ХОДОВ <b class="m3-moves">${MOVES}</b>`;
      const board = document.createElement("div");
      board.className = "m3-board";
      ctx.root.append(info, board);
      const movesEl = info.querySelector(".m3-moves");
      ctx.controls.innerHTML = `<button class="hint-btn m3-hint" type="button">💡 Подсказка</button>`;
      ctx.controls.querySelector(".m3-hint").addEventListener("click", () => showHint());

      // Подсказка: ищем любой ход и подсвечиваем два камня
      let hintT = 0, kb = null;
      function findMove() {
        const T = grid.map((row) => row.map((g) => g.t));
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
          for (const [dr, dc] of [[0, 1], [1, 0]]) {
            const r2 = r + dr, c2 = c + dc;
            if (r2 >= N || c2 >= N) continue;
            [T[r][c], T[r2][c2]] = [T[r2][c2], T[r][c]];
            const ok = findMatches(T).set.size > 0;
            [T[r][c], T[r2][c2]] = [T[r2][c2], T[r][c]];
            if (ok) return [grid[r][c], grid[r2][c2]];
          }
        }
        return null;
      }
      function showHint() {
        if (busy || !ctx.running) return;
        const m = findMove();
        if (!m) return;
        m.forEach((g) => { g.el.classList.remove("hint-pulse"); void g.el.offsetWidth; g.el.classList.add("hint-pulse"); });
        ctx.sfx("flag");
      }
      function idleHint() { clearTimeout(hintT); hintT = setTimeout(() => { if (ctx.running && !busy) showHint(); idleHint(); }, 8000); }
      // Курсор клавиатуры
      function setKb(p) {
        board.querySelectorAll(".kb-cur").forEach((el) => el.classList.remove("kb-cur"));
        kb = p;
        if (kb && grid[kb.r][kb.c]) grid[kb.r][kb.c].el.classList.add("kb-cur");
      }
      function keyDown(e) {
        const k = e.key.toLowerCase();
        const D = { arrowleft: [0, -1], a: [0, -1], ф: [0, -1], arrowright: [0, 1], d: [0, 1], в: [0, 1], arrowup: [-1, 0], w: [-1, 0], ц: [-1, 0], arrowdown: [1, 0], s: [1, 0], ы: [1, 0] }[k];
        if (k === "h" || k === "р") { showHint(); return true; }
        if (!D && k !== " " && k !== "enter") return false;
        if (busy) return true;
        if (!kb) { setKb({ r: 4, c: 3 }); return true; }
        if (D) {
          const to = { r: Math.max(0, Math.min(N - 1, kb.r + D[0])), c: Math.max(0, Math.min(N - 1, kb.c + D[1])) };
          // Камень взят — стрелка меняет его с соседом
          if (sel && sel === grid[kb.r][kb.c] && (to.r !== kb.r || to.c !== kb.c)) { const from = kb; setKb(to); swap(from, to).then(() => setKb(kb)); return true; }
          setKb(to);
          return true;
        }
        const g = grid[kb.r][kb.c];
        setSel(sel === g ? null : g);
        ctx.sfx("tap");
        return true;
      }

      let grid = [], cs = 44, score = 0, moves = MOVES, busy = false, sel = null, gen = 0;

      /* ---------- Камни ---------- */
      function makeGem(t, r, c, fromRow) {
        const el = document.createElement("div");
        el.className = "m3-gem";
        el.style.setProperty("--g", GEMS[t].c);
        el.innerHTML = `<span>${GEMS[t].s}</span>`;
        const gem = { t, el, r, c };
        board.append(el);
        place(gem, fromRow, true);
        return gem;
      }
      function place(gem, row = gem.r, instant = false) {
        if (instant) gem.el.style.transition = "none";
        gem.el.style.transform = `translate(${gem.c * cs}px,${row * cs}px)`;
        if (instant) { void gem.el.offsetWidth; gem.el.style.transition = ""; }
      }
      function fit() {
        const { w, h } = ctx.size();
        cs = Math.floor(Math.min(w, h - 40, 480) / N);
        board.style.width = board.style.height = cs * N + "px";
        board.style.setProperty("--cs", cs + "px");
        grid.forEach((row) => row.forEach((g) => g && place(g, g.r, true)));
      }

      // Поле без готовых совпадений
      function fill() {
        board.innerHTML = "";
        grid = [];
        for (let r = 0; r < N; r++) {
          grid[r] = [];
          for (let c = 0; c < N; c++) {
            let t;
            do t = rnd(GEMS.length);
            while ((c >= 2 && grid[r][c - 1].t === t && grid[r][c - 2].t === t) || (r >= 2 && grid[r - 1][c].t === t && grid[r - 2][c].t === t));
            grid[r][c] = makeGem(t, r, c, r);
          }
        }
        if (!hasMove()) fill();
      }

      /* ---------- Поиск совпадений ---------- */
      function findMatches(types) {
        const T = types || grid.map((row) => row.map((g) => (g ? g.t : -1)));
        const set = new Set();
        let bonus = 0;
        const run = (cells) => {
          if (cells.length >= 3) {
            cells.forEach((k) => set.add(k));
            if (cells.length === 4) bonus += 50;
            if (cells.length >= 5) bonus += 150;
          }
        };
        for (let r = 0; r < N; r++) {
          let cur = [];
          for (let c = 0; c < N; c++) {
            if (c && T[r][c] === T[r][c - 1] && T[r][c] >= 0) cur.push(r * N + c);
            else { run(cur); cur = [r * N + c]; }
          }
          run(cur);
        }
        for (let c = 0; c < N; c++) {
          let cur = [];
          for (let r = 0; r < N; r++) {
            if (r && T[r][c] === T[r - 1][c] && T[r][c] >= 0) cur.push(r * N + c);
            else { run(cur); cur = [r * N + c]; }
          }
          run(cur);
        }
        return { set, bonus };
      }
      function hasMove() {
        const T = grid.map((row) => row.map((g) => g.t));
        for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
          for (const [dr, dc] of [[0, 1], [1, 0]]) {
            const r2 = r + dr, c2 = c + dc;
            if (r2 >= N || c2 >= N) continue;
            [T[r][c], T[r2][c2]] = [T[r2][c2], T[r][c]];
            const ok = findMatches(T).set.size > 0;
            [T[r][c], T[r2][c2]] = [T[r2][c2], T[r][c]];
            if (ok) return true;
          }
        }
        return false;
      }

      function floatText(txt) {
        const f = document.createElement("div");
        f.className = "bb-float";
        f.textContent = txt;
        board.append(f);
        setTimeout(() => f.remove(), 1000);
      }

      /* ---------- Ход ---------- */
      async function swap(a, b) {
        if (busy || !ctx.running) return;
        busy = true;
        idleHint();
        const my = gen;
        setSel(null);
        const A = grid[a.r][a.c], B = grid[b.r][b.c];
        const exch = () => {
          grid[A.r][A.c] = B; grid[B.r][B.c] = A;
          [A.r, B.r] = [B.r, A.r]; [A.c, B.c] = [B.c, A.c];
          place(A); place(B);
        };
        exch();
        ctx.sfx("move");
        await sleep(190);
        if (my !== gen) return;
        if (!findMatches().set.size) {
          exch(); // не получилось — камни возвращаются
          await sleep(190);
          if (my !== gen) return;
          busy = false;
          ctx.vibe(30);
          return;
        }
        moves--;
        movesEl.textContent = moves;
        await resolve(my);
        if (my !== gen) return;
        busy = false;
        if (moves <= 0) return ctx.over({ score, text: "Ходы закончились" });
        if (!hasMove()) {
          floatText("ПЕРЕМЕШИВАЮ");
          await sleep(600);
          if (my !== gen) return;
          fill();
        }
      }

      async function resolve(my) {
        let chain = 1;
        for (;;) {
          const { set, bonus } = findMatches();
          if (!set.size) break;
          const gain = set.size * 10 * chain + bonus;
          score += gain;
          ctx.score(score);
          floatText(`+${gain}${chain > 1 ? " · цепочка ×" + chain : ""}`);
          ctx.sfx(chain > 1 ? "clear" : "pop");
          ctx.vibe(chain > 1 ? 25 : 12);
          set.forEach((k) => {
            const g = grid[(k / N) | 0][k % N];
            g.el.classList.add("gone");
            grid[g.r][g.c] = null;
          });
          await sleep(230);
          if (my !== gen) return;
          board.querySelectorAll(".m3-gem.gone").forEach((el) => el.remove());
          // Падение вниз и новые камни сверху
          for (let c = 0; c < N; c++) {
            let w = N - 1;
            for (let r = N - 1; r >= 0; r--) {
              const g = grid[r][c];
              if (!g) continue;
              if (w !== r) { grid[w][c] = g; grid[r][c] = null; g.r = w; place(g); }
              w--;
            }
            for (let r = w, k = 1; r >= 0; r--, k++) {
              const g = makeGem(rnd(GEMS.length), r, c, -k);
              grid[r][c] = g;
              requestAnimationFrame(() => place(g));
            }
          }
          await sleep(300);
          if (my !== gen) return;
          chain++;
        }
      }

      /* ---------- Касания: свайп или два тапа ---------- */
      function setSel(g) {
        if (sel) sel.el.classList.remove("sel");
        sel = g;
        if (sel) sel.el.classList.add("sel");
      }
      function cellAt(e) {
        const r = board.getBoundingClientRect();
        const c = Math.floor((e.clientX - r.left) / cs), row = Math.floor((e.clientY - r.top) / cs);
        return c >= 0 && c < N && row >= 0 && row < N ? { r: row, c } : null;
      }
      let start = null, swiped = false;
      board.addEventListener("pointerdown", (e) => {
        if (busy || !ctx.running) return;
        start = { ...cellAt(e), x: e.clientX, y: e.clientY };
        swiped = false;
        if (start.r === undefined) start = null;
        try { board.setPointerCapture(e.pointerId); } catch (_) { /* не критично */ }
      });
      board.addEventListener("pointermove", (e) => {
        if (!start || swiped) return;
        const dx = e.clientX - start.x, dy = e.clientY - start.y;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < cs * 0.35) return;
        swiped = true;
        const to = Math.abs(dx) > Math.abs(dy) ? { r: start.r, c: start.c + Math.sign(dx) } : { r: start.r + Math.sign(dy), c: start.c };
        if (to.r >= 0 && to.r < N && to.c >= 0 && to.c < N) swap(start, to);
      });
      board.addEventListener("pointerup", () => {
        if (!start || swiped || busy) { start = null; return; }
        const g = grid[start.r][start.c];
        if (sel && Math.abs(sel.r - g.r) + Math.abs(sel.c - g.c) === 1) swap({ r: sel.r, c: sel.c }, { r: g.r, c: g.c });
        else { setSel(sel === g ? null : g); ctx.sfx("tap"); }
        start = null;
      });

      fit();
      fill();

      return {
        start() {
          gen++;
          busy = false; sel = null;
          score = 0; moves = MOVES_BY[ctx.mode] || MOVES; kb = null;
          idleHint();
          movesEl.textContent = moves;
          ctx.score(0);
          fill();
        },
        resize: fit,
        pause() { clearTimeout(hintT); },
        resume() { idleHint(); },
        key: keyDown,
        destroy() { gen++; clearTimeout(hintT); },
      };
    },
  });
})();
