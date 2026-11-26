/* =====================================================================
   ШАРИКИ — сортировка по колбам. Перекладывай верхний шарик в колбу,
   где сверху такой же цвет (или в пустую). В каждой колбе — один цвет.
   Есть отмена хода и подсказка (ищет решение перебором).
   ===================================================================== */
(() => {
  const CAP = 4;
  const COLORS = ["#ff3d6e", "#3de0ff", "#3dff9c", "#ffe53d", "#a855ff", "#ff9a3d", "#ff3df2", "#3d7bff", "#ffffff", "#8a5a2b", "#1fa37a", "#ff9ec9"];
  const colorsFor = (lvl) => Math.min(COLORS.length, 3 + Math.floor((lvl - 1) / 2));

  const solved = (t) => t.every((x) => !x.length || (x.length === CAP && x.every((v) => v === x[0])));
  const keyOf = (t) => t.map((x) => x.join(",")).sort().join("|");
  // Возможные ходы: [откуда, куда]
  function moves(t) {
    const out = [];
    t.forEach((a, i) => {
      if (!a.length) return;
      const top = a[a.length - 1];
      const uniform = a.every((v) => v === top);
      let emptyUsed = false;
      t.forEach((b, j) => {
        if (i === j || b.length >= CAP) return;
        if (b.length && b[b.length - 1] !== top) return;
        if (!b.length) {
          if (uniform) return;       // перекладывать одноцветную колбу в пустую бессмысленно
          if (emptyUsed) return;     // все пустые колбы одинаковы
          emptyUsed = true;
        }
        out.push([i, j]);
      });
    });
    return out;
  }
  // Поиск решения в глубину (с ограничением, чтобы не подвисать)
  function solve(t0, limit = 40000) {
    const seen = new Set();
    let nodes = 0;
    const path = [];
    function dfs(t) {
      if (solved(t)) return true;
      if (++nodes > limit) return false;
      const k = keyOf(t);
      if (seen.has(k)) return false;
      seen.add(k);
      // Сначала ходы, которые кладут шарик на свой цвет
      const ms = moves(t).sort((a, b) => (t[b[1]].length ? 1 : 0) - (t[a[1]].length ? 1 : 0));
      for (const [i, j] of ms) {
        const nt = t.map((x) => x.slice());
        nt[j].push(nt[i].pop());
        path.push([i, j]);
        if (dfs(nt)) return true;
        path.pop();
        if (nodes > limit) return false;
      }
      return false;
    }
    return dfs(t0.map((x) => x.slice())) ? path : null;
  }
  function makeLevel(lvl) {
    const n = colorsFor(lvl);
    for (let tries = 0; tries < 30; tries++) {
      const balls = [];
      for (let c = 0; c < n; c++) for (let k = 0; k < CAP; k++) balls.push(c);
      for (let i = balls.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [balls[i], balls[j]] = [balls[j], balls[i]]; }
      const t = [];
      for (let c = 0; c < n; c++) t.push(balls.slice(c * CAP, c * CAP + CAP));
      t.push([], []);
      if (solved(t)) continue;
      if (solve(t, 25000)) return t;
    }
    // Запасной вариант — почти собранная раскладка
    const t = [];
    for (let c = 0; c < n; c++) t.push([c, c, c, c]);
    for (let c = 0; c < n - 1; c++) { const a = t[c].pop(); t[c].push(t[c + 1].pop()); t[c + 1].push(a); }
    t.push([], []);
    return t;
  }

  Arcade.add({
    id: "sort", name: "Шарики", emoji: "🧪", color: "#3dff9c", scoreIcon: "🏁", noBest: true,
    desc: "Разложи шарики по цветам",
    how: "Тапни колбу, потом другую — верхний шарик перелетит. Класть можно только на такой же цвет или в пустую колбу. Собери в каждой колбе один цвет!",
    keys: "<kbd>←</kbd><kbd>→</kbd> — выбрать колбу · <kbd>Пробел</kbd> — взять/положить · <kbd>1</kbd>–<kbd>9</kbd> — колба по номеру · <kbd>Z</kbd> — отменить · <kbd>H</kbd> — подсказка",
    tips: ["Сначала освободи одну колбу полностью — с пустой колбой проще.", "Не забивай пустые колбы разными цветами.", "Ошибся — жми ↶, отмена без ограничений.", "Кнопка 💡 сама найдёт правильный ход."],
    cardInfo(store) { const l = store.get("sort-level", 1); return l > 1 ? `пройдено уровней: ${l - 1}` : "ещё не играл"; },

    create(ctx) {
      const box = document.createElement("div");
      box.className = "so-box";
      ctx.root.append(box);
      ctx.controls.innerHTML = `<button class="kbtn so-undo" type="button" aria-label="Отменить ход">↶</button>
        <button class="kbtn so-reset" type="button" aria-label="Начать уровень заново">⟲</button>
        <button class="hint-btn so-hint" type="button">💡 Подсказка</button>`;
      const undoBtn = ctx.controls.querySelector(".so-undo");

      let tubes = [], hist = [], sel = -1, cur = 0, lvl = 1, done = false, start0 = [];

      function fit() {
        const { w, h } = ctx.size();
        const n = tubes.length || 5;
        const rows = n > 7 ? 2 : 1;
        const perRow = Math.ceil(n / rows);
        const bs = Math.floor(Math.min((w - 10) / perRow - 14, (h / rows - 40) / (CAP + 0.9), 52));
        box.style.setProperty("--bs", Math.max(20, bs) + "px");
        box.style.setProperty("--per", perRow);
      }
      function render() {
        box.innerHTML = "";
        tubes.forEach((t, i) => {
          const el = document.createElement("button");
          el.type = "button";
          el.className = "so-tube" + (i === sel ? " sel" : "") + (i === cur && kbUsed ? " kb-cur" : "");
          el.setAttribute("aria-label", "Колба " + (i + 1));
          if (t.length === CAP && t.every((v) => v === t[0])) el.classList.add("full");
          t.forEach((c, k) => {
            const ball = document.createElement("span");
            ball.className = "so-ball" + (i === sel && k === t.length - 1 ? " up" : "");
            ball.style.setProperty("--k", COLORS[c]);
            el.append(ball);
          });
          el.addEventListener("click", () => tap(i));
          box.append(el);
        });
        undoBtn.disabled = !hist.length;
        ctx.score(lvl);
      }

      function tap(i) {
        if (!ctx.running || done) return;
        if (sel < 0) {
          if (!tubes[i].length) return;
          sel = i; ctx.sfx("tap"); render(); return;
        }
        if (sel === i) { sel = -1; render(); return; }
        const a = tubes[sel], b = tubes[i];
        if (b.length < CAP && (!b.length || b[b.length - 1] === a[a.length - 1])) {
          hist.push(tubes.map((x) => x.slice()));
          b.push(a.pop());
          sel = -1;
          ctx.sfx(b.length === CAP && b.every((v) => v === b[0]) ? "clear" : "place");
          ctx.vibe(8);
          render();
          if (solved(tubes)) win();
        } else {
          // Нельзя — переключаемся на новую колбу или просто трясём
          ctx.vibe(30);
          const el = box.children[i];
          if (b.length && b.length < CAP + 1) { sel = i; ctx.sfx("tap"); render(); }
          else if (el) { el.classList.remove("shake"); void el.offsetWidth; el.classList.add("shake"); }
        }
      }
      function undo() {
        if (!hist.length || done) return;
        tubes = hist.pop();
        sel = -1;
        ctx.sfx("move");
        render();
      }
      function hint() {
        if (done || !ctx.running) return;
        const path = solve(tubes, 60000);
        if (!path) {
          ctx.overlay({ title: "Тупик 🤔", text: "Отсюда уже не решить. Отмени пару ходов (↶) или начни уровень заново (⟲).", buttons: [{ label: "Понятно", onClick: () => ctx.hide() }] });
          return;
        }
        if (!path.length) return;
        const [i, j] = path[0];
        sel = -1;
        render();
        [i, j].forEach((k, n) => setTimeout(() => {
          const el = box.children[k];
          if (el) { el.classList.remove("hint-pulse"); void el.offsetWidth; el.classList.add("hint-pulse"); }
        }, n * 350));
        ctx.sfx("flag");
      }
      function win() {
        done = true;
        lvl++;
        ctx.store.set("sort-level", lvl);
        ctx.confetti(90);
        ctx.over({ title: `Уровень ${lvl - 1} пройден! 🎉`, text: `На следующем уровне цветов: ${colorsFor(lvl)}.`, win: true, noRecord: true, again: "Следующий уровень", delay: 500 });
      }

      undoBtn.addEventListener("click", undo);
      ctx.controls.querySelector(".so-reset").addEventListener("click", () => {
        if (done) return;
        tubes = start0.map((x) => x.slice()); hist = []; sel = -1; ctx.sfx("move"); render();
      });
      ctx.controls.querySelector(".so-hint").addEventListener("click", hint);

      let kbUsed = false;
      fit();

      return {
        start() {
          lvl = ctx.store.get("sort-level", 1);
          tubes = makeLevel(lvl);
          start0 = tubes.map((x) => x.slice());
          hist = []; sel = -1; cur = 0; done = false;
          fit();
          render();
        },
        key(e) {
          const k = e.key.toLowerCase();
          if (k === "z" || k === "я" || k === "backspace") { undo(); return true; }
          if (k === "h" || k === "р") { hint(); return true; }
          const n = +e.key;
          if (n >= 1 && n <= 9 && n <= tubes.length) { kbUsed = true; cur = n - 1; tap(cur); render(); return true; }
          if (k === "arrowleft" || k === "a" || k === "ф") { kbUsed = true; cur = (cur - 1 + tubes.length) % tubes.length; render(); return true; }
          if (k === "arrowright" || k === "d" || k === "в") { kbUsed = true; cur = (cur + 1) % tubes.length; render(); return true; }
          if (k === " " || k === "enter") { kbUsed = true; tap(cur); render(); return true; }
          return false;
        },
        resize: fit,
        destroy() {},
      };
    },
  });
})();
