/* =====================================================================
   СТОПКА — падающие фигуры, собирай полные ряды.
   Телефон: тап — поворот, веди пальцем — сдвиг, резкий свайп вниз — сброс.
   ===================================================================== */
(() => {
  const COLS = 10, ROWS = 20;
  const SHAPES = {
    I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
    O: [[1, 1], [1, 1]],
    T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
    S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
    Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
    J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
    L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
  };
  const COLORS = { I: "#3de0ff", O: "#ffe53d", T: "#a855ff", S: "#3dff9c", Z: "#ff3d6e", J: "#3d7bff", L: "#ff9a3d" };
  const LINE_PTS = [0, 100, 300, 500, 800];
  const rotCW = (m) => m[0].map((_, i) => m.map((row) => row[i]).reverse());
  const rotCCW = (m) => rotCW(rotCW(rotCW(m)));

  Arcade.add({
    id: "stack", name: "Стопка", emoji: "🧱", color: "#a855ff", scoreIcon: "⭐", realtime: true,
    desc: "Падающие фигуры: собирай ряды",
    how: "Тап по полю — повернуть. Веди пальцем влево-вправо — сдвинуть. Резкий свайп вниз — сбросить. Или кнопки снизу.",
    modes: [
      { id: "easy", label: "Легко", sub: "падают медленно" },
      { id: "", label: "Нормально", sub: "с 1-го уровня" },
      { id: "hard", label: "Хардкор", sub: "сразу 6-й уровень" },
    ],
    keys: "<kbd>←</kbd><kbd>→</kbd> — сдвиг · <kbd>↑</kbd> — поворот · <kbd>↓</kbd> — быстрее · <kbd>Пробел</kbd> — сбросить · <kbd>P</kbd> — пауза",
    tips: ["Оставляй один колодец сбоку для палки I — 4 линии сразу дают больше всего очков.", "Смотри на фигуру «ДАЛЬШЕ» и планируй заранее.", "Держи поверхность ровной, без дыр."],

    create(ctx) {
      const info = document.createElement("div");
      info.className = "st-info";
      info.innerHTML = `<span>УРОВЕНЬ <b class="st-lvl">1</b></span><span>ЛИНИИ <b class="st-lines">0</b></span><span class="st-nx">ДАЛЬШЕ <canvas class="st-next"></canvas></span>`;
      const cvs = document.createElement("canvas");
      cvs.className = "st-cvs";
      ctx.root.append(info, cvs);
      const g = cvs.getContext("2d");
      const nc = info.querySelector(".st-next");
      const ng = nc.getContext("2d");
      const lvlEl = info.querySelector(".st-lvl");
      const linesEl = info.querySelector(".st-lines");

      ctx.controls.innerHTML = `<div class="st-pad touch-only">
        <button type="button" class="kbtn" data-a="rot" aria-label="Повернуть">⟳</button>
        <button type="button" class="kbtn" data-a="left" aria-label="Влево">◀</button>
        <button type="button" class="kbtn" data-a="soft" aria-label="Вниз">▼</button>
        <button type="button" class="kbtn" data-a="right" aria-label="Вправо">▶</button>
        <button type="button" class="kbtn" data-a="hard" aria-label="Сбросить">⤓</button></div>`;

      let board, cur, next, bag = [], score = 0, lines = 0, level = 1;
      let raf = 0, last = 0, acc = 0, cs = 24, dpr = 1, alive = false;

      /* ---------- Размеры ---------- */
      function fit() {
        const { w, h } = ctx.size();
        cs = Math.max(12, Math.floor(Math.min(w / COLS, (h - 44) / ROWS, 40)));
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        cvs.width = COLS * cs * dpr; cvs.height = ROWS * cs * dpr;
        cvs.style.width = COLS * cs + "px"; cvs.style.height = ROWS * cs + "px";
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        const n = Math.max(8, Math.round(cs * 0.45));
        nc.width = nc.height = 4 * n * dpr;
        nc.style.width = nc.style.height = 4 * n + "px";
        ng.setTransform(dpr, 0, 0, dpr, 0, 0);
        nc.dataset.n = n;
        draw(); drawNext();
      }

      /* ---------- Фигуры ---------- */
      function fromBag() {
        // «Мешок» из всех семи фигур — без долгих засух на палку
        if (!bag.length) {
          bag = Object.keys(SHAPES);
          for (let i = bag.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [bag[i], bag[j]] = [bag[j], bag[i]]; }
        }
        return bag.pop();
      }
      function collide(m, x, y) {
        for (let r = 0; r < m.length; r++) for (let c = 0; c < m[r].length; c++) {
          if (!m[r][c]) continue;
          const X = x + c, Y = y + r;
          if (X < 0 || X >= COLS || Y >= ROWS) return true;
          if (Y >= 0 && board[Y][X]) return true;
        }
        return false;
      }
      function spawn() {
        const k = next;
        next = fromBag();
        const m = SHAPES[k].map((r) => r.slice());
        cur = { k, m, x: Math.floor((COLS - m[0].length) / 2), y: k === "I" ? -1 : 0 };
        drawNext();
        if (collide(cur.m, cur.x, cur.y)) gameOver();
      }

      /* ---------- Действия ---------- */
      function shift(dx) {
        if (!alive || !ctx.running) return;
        if (!collide(cur.m, cur.x + dx, cur.y)) { cur.x += dx; draw(); }
      }
      function rotate(dir = 1) {
        if (!alive || !ctx.running || cur.k === "O") return;
        const m2 = dir > 0 ? rotCW(cur.m) : rotCCW(cur.m);
        // Если упёрлись в стену — пробуем чуть сдвинуть (отскок)
        for (const [kx, ky] of [[0, 0], [-1, 0], [1, 0], [-2, 0], [2, 0], [0, -1]]) {
          if (!collide(m2, cur.x + kx, cur.y + ky)) {
            cur.m = m2; cur.x += kx; cur.y += ky;
            ctx.sfx("move");
            draw();
            return;
          }
        }
      }
      function soft() {
        if (!alive || !ctx.running) return;
        if (!collide(cur.m, cur.x, cur.y + 1)) { cur.y++; score += 1; ctx.score(score); acc = 0; draw(); }
        else lock();
      }
      function hard() {
        if (!alive || !ctx.running) return;
        let n = 0;
        while (!collide(cur.m, cur.x, cur.y + 1)) { cur.y++; n++; }
        score += n * 2;
        ctx.vibe(15);
        lock();
      }
      function lock() {
        let top = false;
        cur.m.forEach((row, r) => row.forEach((v, c) => {
          if (!v) return;
          const Y = cur.y + r;
          if (Y < 0) top = true; else board[Y][cur.x + c] = COLORS[cur.k];
        }));
        if (top) return gameOver();
        // Убираем заполненные ряды
        let n = 0;
        for (let y = ROWS - 1; y >= 0; y--) {
          if (board[y].every(Boolean)) {
            board.splice(y, 1);
            board.unshift(Array(COLS).fill(null));
            n++;
            y++;
          }
        }
        if (n) {
          lines += n;
          score += LINE_PTS[n] * level;
          const lv = (START[ctx.mode] || 1) + Math.floor(lines / 10);
          if (lv > level) { level = lv; ctx.sfx("win"); } else ctx.sfx("clear");
          ctx.vibe(n >= 4 ? [30, 40, 30] : 25);
          lvlEl.textContent = level;
          linesEl.textContent = lines;
        } else ctx.sfx("place");
        ctx.score(score);
        acc = 0;
        spawn();
        if (alive) draw();
      }
      function gameOver() {
        alive = false;
        cancelAnimationFrame(raf);
        draw(true);
        ctx.over({ score, delay: 450 });
      }

      /* ---------- Цикл падения ---------- */
      // Сложность: «Легко» — падает медленнее, «Хардкор» — сразу с 6-го уровня
      const SLOW = { easy: 1.45, "": 1, hard: 1 };
      const START = { easy: 1, "": 1, hard: 6 };
      const interval = () => Math.max(70, 800 * (SLOW[ctx.mode] || 1) * Math.pow(0.84, level - 1));
      function loop(now) {
        acc += Math.min(100, now - last);
        last = now;
        if (acc >= interval()) {
          acc = 0;
          if (!collide(cur.m, cur.x, cur.y + 1)) cur.y++;
          else lock();
        }
        if (!alive) return;
        draw();
        raf = requestAnimationFrame(loop);
      }

      /* ---------- Рисование ---------- */
      function cell(gx, x, y, s, color, alpha = 1) {
        gx.globalAlpha = alpha;
        gx.fillStyle = color;
        gx.fillRect(x + 1, y + 1, s - 2, s - 2);
        gx.fillStyle = "rgba(255,255,255,.28)";
        gx.fillRect(x + 1, y + 1, s - 2, Math.max(2, s * 0.14));
        gx.fillStyle = "rgba(0,0,0,.22)";
        gx.fillRect(x + 1, y + s - 1 - Math.max(2, s * 0.12), s - 2, Math.max(2, s * 0.12));
        gx.globalAlpha = 1;
      }
      function draw(dead) {
        if (!board) { g.clearRect(0, 0, COLS * cs, ROWS * cs); return; }
        g.clearRect(0, 0, COLS * cs, ROWS * cs);
        // Сетка
        g.strokeStyle = "rgba(255,255,255,.05)";
        g.lineWidth = 1;
        g.beginPath();
        for (let x = 1; x < COLS; x++) { g.moveTo(x * cs + 0.5, 0); g.lineTo(x * cs + 0.5, ROWS * cs); }
        for (let y = 1; y < ROWS; y++) { g.moveTo(0, y * cs + 0.5); g.lineTo(COLS * cs, y * cs + 0.5); }
        g.stroke();
        // Лежащие блоки
        for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
          if (board[y][x]) cell(g, x * cs, y * cs, cs, dead ? "#5a4a7a" : board[y][x]);
        }
        if (!cur || dead) return;
        // Тень: куда упадёт фигура
        let gy = cur.y;
        while (!collide(cur.m, cur.x, gy + 1)) gy++;
        const col = COLORS[cur.k];
        cur.m.forEach((row, r) => row.forEach((v, c) => {
          if (!v || gy + r < 0) return;
          g.strokeStyle = col;
          g.globalAlpha = 0.5;
          g.strokeRect((cur.x + c) * cs + 2.5, (gy + r) * cs + 2.5, cs - 5, cs - 5);
          g.globalAlpha = 1;
        }));
        // Текущая фигура со свечением
        g.shadowColor = col;
        g.shadowBlur = 12;
        cur.m.forEach((row, r) => row.forEach((v, c) => {
          if (v && cur.y + r >= 0) cell(g, (cur.x + c) * cs, (cur.y + r) * cs, cs, col);
        }));
        g.shadowBlur = 0;
      }
      function drawNext() {
        const n = +nc.dataset.n || 10;
        ng.clearRect(0, 0, 4 * n, 4 * n);
        if (!next) return;
        const m = SHAPES[next];
        const rows = m.filter((r) => r.some(Boolean));
        const w = m[0].length;
        const ox = ((4 - w) * n) / 2, oy = ((4 - rows.length) * n) / 2;
        let ry = 0;
        m.forEach((row) => {
          if (!row.some(Boolean)) return;
          row.forEach((v, c) => { if (v) cell(ng, ox + c * n, oy + ry * n, n, COLORS[next]); });
          ry++;
        });
      }

      /* ---------- Касания по полю ---------- */
      let t = null;
      cvs.addEventListener("pointerdown", (e) => {
        if (!ctx.running) return;
        t = { x: e.clientX, y: e.clientY, ax: e.clientX, ay: e.clientY, t: performance.now(), moved: false };
        try { cvs.setPointerCapture(e.pointerId); } catch (_) { /* не критично */ }
      });
      cvs.addEventListener("pointermove", (e) => {
        if (!t) return;
        const step = cs * 0.9;
        const dx = e.clientX - t.ax;
        if (Math.abs(dx) >= step) {
          const s = Math.sign(dx);
          for (let k = 0; k < Math.floor(Math.abs(dx) / step); k++) shift(s);
          t.ax += s * step * Math.floor(Math.abs(dx) / step);
          t.moved = true;
        }
        const dy = e.clientY - t.ay;
        if (dy >= cs * 1.1 && Math.abs(e.clientX - t.x) < cs * 1.5 && performance.now() - t.t > 120) {
          soft();
          t.ay += cs * 1.1;
          t.moved = true;
        }
      });
      cvs.addEventListener("pointerup", (e) => {
        if (!t) return;
        const dt = performance.now() - t.t, dx = e.clientX - t.x, dy = e.clientY - t.y;
        if (!t.moved && Math.hypot(dx, dy) < 12 && dt < 350) rotate(1);
        else if (dy > cs * 2.5 && dt < 260 && dy > Math.abs(dx) * 2) hard();
        t = null;
      });
      cvs.addEventListener("pointercancel", () => { t = null; });

      /* ---------- Кнопки (зажать — повторяется) ---------- */
      const ACT = { rot: () => rotate(1), left: () => shift(-1), right: () => shift(1), soft, hard };
      const holdTimers = new Set();
      ctx.controls.querySelectorAll(".kbtn").forEach((b) => {
        let tm = 0;
        const stop = () => { clearTimeout(tm); holdTimers.delete(tm); b.classList.remove("down"); };
        b.addEventListener("pointerdown", (e) => {
          e.preventDefault();
          if (!ctx.running) return;
          b.classList.add("down");
          const fn = ACT[b.dataset.a];
          fn();
          if (b.dataset.a === "rot" || b.dataset.a === "hard") return;
          const rep = () => { fn(); tm = setTimeout(rep, 55); holdTimers.add(tm); };
          tm = setTimeout(rep, 170);
          holdTimers.add(tm);
        });
        ["pointerup", "pointerleave", "pointercancel"].forEach((ev) => b.addEventListener(ev, stop));
      });

      const KEYS = {
        ArrowLeft: () => shift(-1), a: () => shift(-1), ф: () => shift(-1),
        ArrowRight: () => shift(1), d: () => shift(1), в: () => shift(1),
        ArrowDown: soft, s: soft, ы: soft,
        ArrowUp: () => rotate(1), w: () => rotate(1), ц: () => rotate(1), x: () => rotate(1), ч: () => rotate(1),
        z: () => rotate(-1), я: () => rotate(-1),
        " ": hard,
      };

      fit();

      return {
        start() {
          cancelAnimationFrame(raf);
          board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
          bag = []; score = 0; lines = 0; level = START[ctx.mode] || 1; acc = 0;
          lvlEl.textContent = level; linesEl.textContent = 0;
          ctx.score(0);
          alive = true;
          next = fromBag();
          spawn();
          last = performance.now();
          raf = requestAnimationFrame(loop);
        },
        pause() { cancelAnimationFrame(raf); },
        resume() { if (!alive) return; last = performance.now(); raf = requestAnimationFrame(loop); },
        key(e) { const f = KEYS[e.key] || KEYS[e.key.toLowerCase()]; if (!f) return false; f(); return true; },
        resize: fit,
        destroy() { cancelAnimationFrame(raf); holdTimers.forEach(clearTimeout); },
      };
    },
  });
})();
