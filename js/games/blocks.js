/* =====================================================================
   БЛОКИ — поле 8×8, перетаскиваешь фигуры, полные ряды и столбцы сгорают.
   Несколько линий сразу и серии подряд дают больше очков.
   ===================================================================== */
(() => {
  const N = 8;
  const P = 5; // отступ внутри поля, px
  // Фигуры: список клеток [ряд, столбец]
  const SHAPES = [
    [[0, 0]],
    [[0, 0], [0, 1]], [[0, 0], [1, 0]],
    [[0, 0], [0, 1], [0, 2]], [[0, 0], [1, 0], [2, 0]],
    [[0, 0], [0, 1], [0, 2], [0, 3]], [[0, 0], [1, 0], [2, 0], [3, 0]],
    [[0, 0], [0, 1], [0, 2], [0, 3], [0, 4]], [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0]],
    [[0, 0], [0, 1], [1, 0], [1, 1]],
    [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2], [2, 0], [2, 1], [2, 2]],
    [[0, 0], [0, 1], [0, 2], [1, 0], [1, 1], [1, 2]], [[0, 0], [0, 1], [1, 0], [1, 1], [2, 0], [2, 1]],
    // маленькие уголки
    [[0, 0], [1, 0], [1, 1]], [[0, 1], [1, 0], [1, 1]], [[0, 0], [0, 1], [1, 0]], [[0, 0], [0, 1], [1, 1]],
    // большие уголки
    [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]], [[0, 2], [1, 2], [2, 0], [2, 1], [2, 2]],
    [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]], [[0, 0], [0, 1], [0, 2], [1, 2], [2, 2]],
    // буква Г из четырёх
    [[0, 0], [1, 0], [2, 0], [2, 1]], [[0, 1], [1, 1], [2, 1], [2, 0]], [[0, 0], [0, 1], [1, 0], [2, 0]], [[0, 0], [0, 1], [1, 1], [2, 1]],
    [[0, 0], [0, 1], [0, 2], [1, 0]], [[0, 0], [0, 1], [0, 2], [1, 2]], [[1, 0], [1, 1], [1, 2], [0, 0]], [[1, 0], [1, 1], [1, 2], [0, 2]],
    // буква Т
    [[0, 0], [0, 1], [0, 2], [1, 1]], [[1, 0], [1, 1], [1, 2], [0, 1]], [[0, 0], [1, 0], [2, 0], [1, 1]], [[0, 1], [1, 1], [2, 1], [1, 0]],
    // зигзаги
    [[0, 1], [0, 2], [1, 0], [1, 1]], [[0, 0], [0, 1], [1, 1], [1, 2]], [[0, 0], [1, 0], [1, 1], [2, 1]], [[0, 1], [1, 1], [1, 0], [2, 0]],
  ];
  const COLORS = ["#ff3df2", "#3de0ff", "#3dff9c", "#ffe53d", "#ff9a3d", "#a855ff", "#ff3d6e"];
  const rnd = (n) => (Math.random() * n) | 0;

  function makePiece() {
    const cells = SHAPES[rnd(SHAPES.length)];
    return {
      cells,
      h: Math.max(...cells.map((c) => c[0])) + 1,
      w: Math.max(...cells.map((c) => c[1])) + 1,
      color: COLORS[rnd(COLORS.length)],
    };
  }

  Arcade.add({
    id: "blocks", name: "Блоки", emoji: "🧩", color: "#ff3df2", scoreIcon: "⭐",
    desc: "Ставь фигуры и собирай линии",
    how: "Перетаскивай фигуры на поле. Заполнил ряд или столбец — он сгорает. Несколько линий сразу и серии подряд — больше очков. Не осталось места — конец.",
    keys: "<kbd>1</kbd><kbd>2</kbd><kbd>3</kbd> — взять фигуру · <kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> — двигать · <kbd>Пробел</kbd> — поставить · <kbd>0</kbd> — положить обратно · <kbd>H</kbd> — подсказка · мышью можно перетаскивать",
    tips: ["Не забивай середину — оставляй место для большого квадрата 3×3.", "Ставь фигуры так, чтобы закрывать сразу ряд и столбец.", "Серия: линии подряд дают множитель ×2, ×3…", "Кнопка 💡 покажет самый выгодный ход."],

    create(ctx) {
      const wrap = document.createElement("div");
      wrap.className = "bb-wrap";
      const board = document.createElement("div");
      board.className = "bb-board";
      const tray = document.createElement("div");
      tray.className = "bb-tray";
      wrap.append(board, tray);
      ctx.root.append(wrap);

      const els = [];
      for (let i = 0; i < N * N; i++) {
        const el = document.createElement("div");
        el.className = "bb-cell";
        board.append(el);
        els.push(el);
      }

      let grid = Array(N * N).fill(null);
      let pieces = [null, null, null];
      let score = 0, combo = 0, miss = 0, cs = 40, drag = null;

      /* ---------- Размеры ---------- */
      function fit() {
        const { w, h } = ctx.size();
        cs = Math.floor(Math.min((w - 2 * P) / N, (h - 2 * P - 14) / (N + 2.9), 58));
        const S = cs * N + 2 * P;
        board.style.width = board.style.height = S + "px";
        els.forEach((el, i) => {
          el.style.left = P + (i % N) * cs + "px";
          el.style.top = P + ((i / N) | 0) * cs + "px";
          el.style.width = el.style.height = cs - 3 + "px";
        });
        tray.style.width = S + "px";
        tray.style.height = Math.round(cs * 2.9) + "px";
        renderTray();
      }

      /* ---------- Отрисовка ---------- */
      function renderBoard() {
        grid.forEach((v, i) => {
          els[i].classList.toggle("f", !!v);
          if (v) els[i].style.setProperty("--k", v);
        });
      }
      function pieceEl(p, size, gap) {
        const el = document.createElement("div");
        el.className = "bb-piece";
        el.style.width = p.w * size + "px";
        el.style.height = p.h * size + "px";
        p.cells.forEach(([r, c]) => {
          const s = document.createElement("span");
          s.className = "bb-pc";
          s.style.cssText = `left:${c * size}px;top:${r * size}px;width:${size - gap}px;height:${size - gap}px;--k:${p.color}`;
          el.append(s);
        });
        return el;
      }
      function renderTray() {
        tray.innerHTML = "";
        const mc = Math.max(10, Math.floor(cs * 0.5));
        pieces.forEach((p, k) => {
          const slot = document.createElement("div");
          slot.className = "bb-slot";
          slot.dataset.k = k;
          if (p) {
            slot.append(pieceEl(p, mc, 2));
            if (!fitsAnywhere(p)) slot.classList.add("nofit");
          }
          tray.append(slot);
        });
      }

      /* ---------- Логика ---------- */
      function fits(p, r0, c0) {
        return p.cells.every(([r, c]) => {
          const R = r0 + r, C = c0 + c;
          return R >= 0 && C >= 0 && R < N && C < N && !grid[R * N + C];
        });
      }
      function fitsAnywhere(p) {
        for (let r = 0; r <= N - p.h; r++) for (let c = 0; c <= N - p.w; c++) if (fits(p, r, c)) return true;
        return false;
      }
      // Какие ряды/столбцы заполнятся, если поставить фигуру
      function fullLines(g) {
        const rows = [], cols = [];
        for (let r = 0; r < N; r++) { let ok = true; for (let c = 0; c < N; c++) if (!g[r * N + c]) { ok = false; break; } if (ok) rows.push(r); }
        for (let c = 0; c < N; c++) { let ok = true; for (let r = 0; r < N; r++) if (!g[r * N + c]) { ok = false; break; } if (ok) cols.push(c); }
        return { rows, cols };
      }
      function lineCells({ rows, cols }) {
        const s = new Set();
        rows.forEach((r) => { for (let c = 0; c < N; c++) s.add(r * N + c); });
        cols.forEach((c) => { for (let r = 0; r < N; r++) s.add(r * N + c); });
        return s;
      }
      // Новый набор из трёх фигур: хотя бы одна должна куда-то влезать
      function newTray() {
        for (let t = 0; t < 40; t++) {
          pieces = [makePiece(), makePiece(), makePiece()];
          if (pieces.some(fitsAnywhere)) return;
        }
      }
      function floatText(t) {
        const f = document.createElement("div");
        f.className = "bb-float";
        f.textContent = t;
        board.append(f);
        setTimeout(() => f.remove(), 1000);
      }

      function place(k, r0, c0) {
        const p = pieces[k];
        const idx = p.cells.map(([r, c]) => (r0 + r) * N + c0 + c);
        idx.forEach((i) => { grid[i] = p.color; });
        pieces[k] = null;
        renderBoard();
        idx.forEach((i) => { els[i].classList.remove("in"); void els[i].offsetWidth; els[i].classList.add("in"); });

        let pts = idx.length;
        const lines = fullLines(grid);
        const n = lines.rows.length + lines.cols.length;
        if (n) {
          combo++; miss = 0;
          const gain = 10 * n * n * combo;
          pts += gain;
          const gone = lineCells(lines);
          gone.forEach((i) => { grid[i] = null; els[i].classList.add("clr"); });
          setTimeout(() => { gone.forEach((i) => els[i].classList.remove("clr")); renderBoard(); }, 330);
          let txt = "+" + gain;
          if (n > 1) txt += ` · ${n} линии`;
          if (combo > 1) txt += ` · серия ×${combo}`;
          if (grid.every((v) => !v)) { pts += 300; txt = "ЧИСТО! +" + (gain + 300); }
          floatText(txt);
          ctx.sfx("clear");
          ctx.vibe(25);
        } else {
          miss++;
          if (miss >= 3) combo = 0; // серия сгорает после трёх ходов без линий
          ctx.sfx("place");
          ctx.vibe(8);
        }
        score += pts;
        ctx.score(score);
        if (pieces.every((x) => !x)) newTray();
        renderTray();
        if (!pieces.some((x) => x && fitsAnywhere(x))) {
          ctx.over({ score, text: "Фигуры больше не влезают", delay: 700 });
        }
      }

      /* ---------- Перетаскивание ---------- */
      function clearPreview() {
        els.forEach((el) => el.classList.remove("pv", "pl", "bad"));
      }
      // Тень фигуры на поле + подсветка линий, которые сгорят
      function preview(p, r, c) {
        clearPreview();
        if (!fits(p, r, c)) return false;
        const g2 = grid.slice();
        p.cells.forEach(([rr, cc]) => {
          const i = (r + rr) * N + c + cc;
          g2[i] = p.color;
          els[i].classList.add("pv");
          els[i].style.setProperty("--k", p.color);
        });
        lineCells(fullLines(g2)).forEach((i) => els[i].classList.add("pl"));
        return true;
      }
      function moveDrag(x, y) {
        const d = drag, p = d.p;
        const W = p.w * cs, H = p.h * cs;
        const left = x - W / 2, top = y - H / 2 - d.lift;
        d.gh.style.transform = `translate(${left}px,${top}px)`;
        const br = board.getBoundingClientRect();
        const c = Math.round((left - br.left - P) / cs), r = Math.round((top - br.top - P) / cs);
        if (r === d.r && c === d.c) return;
        d.r = r; d.c = c;
        d.ok = preview(p, r, c);
      }

      /* ---------- Подсказка: лучший ход (больше всего линий) ---------- */
      let hintT = 0;
      function bestMove() {
        let best = null;
        pieces.forEach((p, k) => {
          if (!p) return;
          for (let r = 0; r <= N - p.h; r++) for (let c = 0; c <= N - p.w; c++) {
            if (!fits(p, r, c)) continue;
            const g2 = grid.slice();
            p.cells.forEach(([rr, cc]) => { g2[(r + rr) * N + c + cc] = 1; });
            const l = fullLines(g2);
            // Очки: линии важнее всего, потом — прижатость к краю
            const v = (l.rows.length + l.cols.length) * 100 + p.cells.length + (r === 0 || c === 0 || r + p.h === N || c + p.w === N ? 3 : 0);
            if (!best || v > best.v) best = { k, r, c, v };
          }
        });
        return best;
      }
      function showHint() {
        if (!ctx.running || drag) return;
        const m = bestMove();
        if (!m) return;
        if (kbd) kbd = null;
        preview(pieces[m.k], m.r, m.c);
        const slot = tray.children[m.k];
        if (slot) { slot.classList.remove("hint-pulse"); void slot.offsetWidth; slot.classList.add("hint-pulse"); }
        ctx.sfx("flag");
        clearTimeout(hintT);
        hintT = setTimeout(() => { if (!kbd && !drag) clearPreview(); }, 1800);
      }
      ctx.controls.innerHTML = `<button class="hint-btn bb-hint" type="button">💡 Подсказка</button>`;
      ctx.controls.querySelector(".bb-hint").addEventListener("click", showHint);

      /* ---------- Клавиатура: 1-2-3 взять фигуру, стрелки, пробел ---------- */
      let kbd = null;
      function kbShow() {
        tray.querySelectorAll(".bb-slot").forEach((s, i) => s.classList.toggle("drag", !!kbd && i === kbd.k));
        if (kbd) kbd.ok = preview(pieces[kbd.k], kbd.r, kbd.c); else clearPreview();
        // Если фигура не влезает — показываем её контур красным
        if (kbd && !kbd.ok) pieces[kbd.k].cells.forEach(([rr, cc]) => {
          const R = kbd.r + rr, C = kbd.c + cc;
          if (R >= 0 && C >= 0 && R < N && C < N) els[R * N + C].classList.add("pv", "bad");
        });
      }
      function keyDown(e) {
        const k = e.key.toLowerCase();
        if (k === "h" || k === "р") { showHint(); return true; }
        const n = +e.key;
        if (n >= 1 && n <= 3) {
          const p = pieces[n - 1];
          if (!p) return true;
          // Ставим фигуру туда, где она влезает (или в центр)
          let pos = { r: Math.floor((N - p.h) / 2), c: Math.floor((N - p.w) / 2) };
          if (!fits(p, pos.r, pos.c)) for (let r = 0; r <= N - p.h; r++) for (let c = 0; c <= N - p.w; c++) if (fits(p, r, c) && !fits(p, pos.r, pos.c)) pos = { r, c };
          kbd = { k: n - 1, r: pos.r, c: pos.c, ok: false };
          ctx.sfx("tap");
          kbShow();
          return true;
        }
        if (!kbd) return false;
        const D = { arrowleft: [0, -1], a: [0, -1], ф: [0, -1], arrowright: [0, 1], d: [0, 1], в: [0, 1], arrowup: [-1, 0], w: [-1, 0], ц: [-1, 0], arrowdown: [1, 0], s: [1, 0], ы: [1, 0] }[k];
        const p = pieces[kbd.k];
        if (D) {
          kbd.r = Math.max(0, Math.min(N - p.h, kbd.r + D[0]));
          kbd.c = Math.max(0, Math.min(N - p.w, kbd.c + D[1]));
          kbShow();
          return true;
        }
        if (k === " " || k === "enter") {
          if (!kbd.ok) { ctx.vibe(30); return true; }
          const { k: kk, r, c } = kbd;
          kbd = null;
          kbShow();
          place(kk, r, c);
          return true;
        }
        if (k === "0" || k === "backspace") { kbd = null; kbShow(); return true; }
        return false;
      }
      function endDrag(commit) {
        const d = drag;
        if (!d) return;
        drag = null;
        clearPreview();
        renderBoard();
        if (commit && d.ok) {
          d.gh.remove();
          place(d.k, d.r, d.c);
          return;
        }
        // Не влезло — фигура плавно возвращается на место
        const sr = d.slot.getBoundingClientRect();
        const W = d.p.w * cs, H = d.p.h * cs;
        d.gh.style.transition = "transform .18s ease-out, opacity .18s";
        d.gh.style.transform = `translate(${sr.left + sr.width / 2 - W / 2}px,${sr.top + sr.height / 2 - H / 2}px) scale(.5)`;
        d.gh.style.opacity = ".4";
        setTimeout(() => { d.gh.remove(); d.slot.classList.remove("drag"); }, 180);
      }

      tray.addEventListener("pointerdown", (e) => {
        if (!ctx.running || drag) return;
        const slot = e.target.closest(".bb-slot");
        if (!slot) return;
        const k = +slot.dataset.k, p = pieces[k];
        if (!p) return;
        e.preventDefault();
        const gh = pieceEl(p, cs, 3);
        gh.classList.add("bb-ghost");
        gh.style.setProperty("--c", getComputedStyle(board).getPropertyValue("--c"));
        document.body.append(gh);
        // На телефоне фигура «приподнята» над пальцем, чтобы её было видно
        const lift = e.pointerType === "mouse" ? 0 : cs * 1.2 + (p.h * cs) / 2;
        drag = { k, p, gh, slot, id: e.pointerId, lift, r: null, c: null, ok: false };
        slot.classList.add("drag");
        try { tray.setPointerCapture(e.pointerId); } catch (_) { /* не критично */ }
        moveDrag(e.clientX, e.clientY);
        ctx.sfx("tap");
      });
      tray.addEventListener("pointermove", (e) => { if (drag && e.pointerId === drag.id) moveDrag(e.clientX, e.clientY); });
      tray.addEventListener("pointerup", (e) => { if (drag && e.pointerId === drag.id) endDrag(true); });
      tray.addEventListener("pointercancel", () => endDrag(false));

      fit();
      renderBoard();

      return {
        start() {
          if (drag) endDrag(false);
          grid = Array(N * N).fill(null);
          score = 0; combo = 0; miss = 0; kbd = null;
          els.forEach((el) => el.classList.remove("clr", "in"));
          newTray();
          renderBoard();
          renderTray();
          ctx.score(0);
        },
        pause() { if (drag) endDrag(false); },
        key: keyDown,
        resize: fit,
        destroy() { clearTimeout(hintT); if (drag) { drag.gh.remove(); drag = null; } },
      };
    },
  });
})();
