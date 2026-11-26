/* =====================================================================
   2048 — свайпы двигают плитки, одинаковые складываются
   ===================================================================== */
(() => {
  // Неоновые цвета плиток по значению
  const PAL = {
    2: "#3de0ff", 4: "#3dffd0", 8: "#3dff9c", 16: "#b6ff3d", 32: "#ffe53d", 64: "#ffb13d",
    128: "#ff7a3d", 256: "#ff3d6e", 512: "#ff3df2", 1024: "#b03dff", 2048: "#ffffff",
  };
  const VEC = { left: [0, -1], right: [0, 1], up: [-1, 0], down: [1, 0] };
  const MOVE_MS = 110;

  Arcade.add({
    id: "2048", name: "2048", emoji: "🔢", color: "#ffe53d", scoreIcon: "⭐",
    desc: "Складывай плитки до 2048",
    how: "Свайпай в любую сторону — все плитки едут, одинаковые складываются в одну. Собери 2048!",
    keys: "<kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> или <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> — сдвиг плиток",
    tips: ["Держи самую большую плитку в углу и не уводи её оттуда.", "Старайся ходить в основном в две-три стороны, редко — в четвёртую.", "Строй «змейку» из убывающих плиток вдоль края."],

    create(ctx) {
      const area = document.createElement("div");
      area.className = "t2-area";
      const board = document.createElement("div");
      board.className = "t2-board";
      area.append(board);
      ctx.root.append(area);
      const bg = [];
      for (let i = 0; i < 16; i++) {
        const c = document.createElement("div");
        c.className = "t2-cell";
        board.append(c);
        bg.push(c);
      }

      let grid = [], tiles = [], score = 0, won = false, S = 300, gap = 10, ts = 62;

      const pos = (r, c) => [gap + c * (ts + gap), gap + r * (ts + gap)];
      function place(t) {
        const [x, y] = pos(t.r, t.c);
        t.el.style.transform = `translate(${x}px,${y}px)`;
      }
      function look(t) {
        const v = t.v;
        const col = PAL[v] || "#ffffff";
        const big = v >= 2048;
        t.inEl.textContent = v;
        t.inEl.style.background = big ? col : col + "2e";
        t.inEl.style.color = big ? "#0b0614" : col;
        t.inEl.style.boxShadow = `inset 0 0 0 2px ${col}, 0 0 ${v >= 128 ? 22 : 10}px -2px ${col}`;
        t.inEl.style.fontSize = ts * (v < 100 ? 0.46 : v < 1000 ? 0.38 : v < 10000 ? 0.3 : 0.24) + "px";
      }
      function fit() {
        const { w, h } = ctx.size();
        S = Math.floor(Math.min(w, h, 480));
        gap = Math.max(6, Math.round(S * 0.03));
        ts = (S - gap * 5) / 4;
        board.style.width = board.style.height = S + "px";
        bg.forEach((c, i) => {
          const [x, y] = pos((i / 4) | 0, i % 4);
          c.style.cssText = `left:${x}px;top:${y}px;width:${ts}px;height:${ts}px`;
        });
        tiles.forEach((t) => {
          t.el.style.transition = "none";
          t.el.style.width = t.el.style.height = ts + "px";
          place(t); look(t);
          void t.el.offsetWidth;
          t.el.style.transition = "";
        });
      }

      function addTile() {
        const empty = [];
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if (!grid[r][c]) empty.push([r, c]);
        if (!empty.length) return;
        const [r, c] = empty[(Math.random() * empty.length) | 0];
        const el = document.createElement("div");
        el.className = "t2-tile new";
        const inEl = document.createElement("div");
        inEl.className = "t2-in";
        el.append(inEl);
        const t = { v: Math.random() < 0.9 ? 2 : 4, r, c, el, inEl };
        el.style.width = el.style.height = ts + "px";
        grid[r][c] = t;
        tiles.push(t);
        place(t); look(t);
        board.append(el);
      }

      function canMove() {
        for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) {
          const t = grid[r][c];
          if (!t) return true;
          if (c < 3 && grid[r][c + 1] && grid[r][c + 1].v === t.v) return true;
          if (r < 3 && grid[r + 1][c] && grid[r + 1][c].v === t.v) return true;
        }
        return false;
      }

      function move(dir) {
        if (!ctx.running) return;
        const [dr, dc] = VEC[dir];
        const rows = [0, 1, 2, 3], cols = [0, 1, 2, 3];
        if (dr === 1) rows.reverse();
        if (dc === 1) cols.reverse();
        const merged = new Set(), dead = [];
        let moved = false, gained = 0;
        for (const r of rows) for (const c of cols) {
          const t = grid[r][c];
          if (!t) continue;
          let nr = r, nc = c, into = null;
          for (;;) {
            const rr = nr + dr, cc = nc + dc;
            if (rr < 0 || rr > 3 || cc < 0 || cc > 3) break;
            const o = grid[rr][cc];
            if (!o) { nr = rr; nc = cc; continue; }
            if (o.v === t.v && !merged.has(o)) into = o;
            break;
          }
          if (into) {
            // Сливаемся: плитка доезжает до соседа и исчезает, сосед удваивается
            grid[r][c] = null;
            t.r = into.r; t.c = into.c;
            place(t);
            dead.push(t);
            into.v *= 2;
            merged.add(into);
            gained += into.v;
            moved = true;
          } else if (nr !== r || nc !== c) {
            grid[r][c] = null;
            grid[nr][nc] = t;
            t.r = nr; t.c = nc;
            place(t);
            moved = true;
          }
        }
        if (!moved) return;
        tiles = tiles.filter((t) => !dead.includes(t));
        score += gained;
        ctx.score(score);
        if (gained) { ctx.sfx("pop"); ctx.vibe(10); } else ctx.sfx("move");
        setTimeout(() => {
          dead.forEach((t) => t.el.remove());
          merged.forEach((t) => {
            look(t);
            t.inEl.classList.remove("pop");
            void t.inEl.offsetWidth;
            t.inEl.classList.add("pop");
            t.el.style.zIndex = 2;
          });
        }, MOVE_MS);
        addTile();
        // Собрал 2048 — праздник, но можно играть дальше
        if (!won && [...merged].some((t) => t.v === 2048)) {
          won = true;
          setTimeout(() => {
            if (!ctx.running) return;
            ctx.confetti();
            ctx.sfx("win");
            ctx.overlay({
              title: "2048! 🎉", text: "Ты собрал 2048. Можно играть дальше и добивать рекорд.",
              buttons: [{ label: "Играть дальше", onClick: ctx.hide }, { label: "Заново", ghost: true, onClick: ctx.restart }],
            });
          }, 300);
        }
        if (!canMove()) ctx.over({ score, text: "Ходов больше нет", delay: 500 });
      }

      // Свайпы по всей области
      let sx = 0, sy = 0, down = false;
      area.addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; down = true; });
      area.addEventListener("pointerup", (e) => {
        if (!down) return;
        down = false;
        const dx = e.clientX - sx, dy = e.clientY - sy;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
        move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
      });
      area.addEventListener("pointercancel", () => { down = false; });

      const KEYS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right", ц: "up", ы: "down", ф: "left", в: "right" };

      function reset() {
        tiles.forEach((t) => t.el.remove());
        tiles = [];
        grid = [[null, null, null, null], [null, null, null, null], [null, null, null, null], [null, null, null, null]];
      }
      reset();
      fit();

      return {
        start() { reset(); score = 0; won = false; ctx.score(0); addTile(); addTile(); },
        key(e) { const d = KEYS[e.key] || KEYS[e.key.toLowerCase()]; if (!d) return false; move(d); return true; },
        resize: fit,
        destroy() {},
      };
    },
  });
})();
