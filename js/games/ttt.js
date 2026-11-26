/* =====================================================================
   КРЕСТИКИ-НОЛИКИ — против бота или вдвоём на одном телефоне.
   Бот играет почти идеально, но иногда «зевает» — его можно обыграть.
   ===================================================================== */
(() => {
  const LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
  // Шанс, что бот сходит случайно: лёгкий часто ошибается, «гений» — никогда
  const MISTAKE = { easy: 0.55, bot: 0.2, pro: 0 };

  function winner(b) {
    for (const l of LINES) if (b[l[0]] && b[l[0]] === b[l[1]] && b[l[0]] === b[l[2]]) return { w: b[l[0]], line: l };
    return b.every(Boolean) ? { w: null } : null;
  }
  // Минимакс: перебор всех вариантов (для поля 3×3 это мгновенно)
  function minimax(b, me, turn, depth) {
    const res = winner(b);
    if (res) return res.w === me ? 10 - depth : res.w ? depth - 10 : 0;
    const scores = [];
    for (let i = 0; i < 9; i++) {
      if (b[i]) continue;
      b[i] = turn;
      scores.push(minimax(b, me, turn === "X" ? "O" : "X", depth + 1));
      b[i] = "";
    }
    return turn === me ? Math.max(...scores) : Math.min(...scores);
  }
  function botMove(b, mode) {
    const free = b.map((v, i) => (v ? -1 : i)).filter((i) => i >= 0);
    if (Math.random() < (MISTAKE[mode] ?? 0.2)) return free[(Math.random() * free.length) | 0];
    let best = -Infinity, pick = [];
    for (const i of free) {
      b[i] = "O";
      const s = minimax(b, "O", "X", 1);
      b[i] = "";
      if (s > best) { best = s; pick = [i]; } else if (s === best) pick.push(i);
    }
    return pick[(Math.random() * pick.length) | 0];
  }

  const loadTally = (store) => store.get("ttt-bot", { w: 0, l: 0, d: 0 });

  Arcade.add({
    id: "ttt", name: "Крестики-нолики", emoji: "❌", color: "#ff3d6e", scoreIcon: "⚔️", noBest: true,
    desc: "Против бота или вдвоём",
    how: "Собери три в ряд. Выбери, насколько умный бот.",
    keys: "<kbd>1</kbd>–<kbd>9</kbd> — клетка (как на телефонной клавиатуре: 1 — левый верх, 9 — правый низ)",
    tips: ["Начни с центра или угла — так больше шансов.", "Сделай «вилку»: ход, после которого у тебя две угрозы сразу.", "Гения обыграть нельзя — только ничья. Проверь!"],
    modes: [
      { id: "easy", label: "Бот: лёгкий", sub: "часто ошибается" },
      { id: "bot", label: "Бот: хитрый", sub: "иногда зевает" },
      { id: "pro", label: "Бот: гений", sub: "не проигрывает никогда 🤖" },
      { id: "duo", label: "Вдвоём", sub: "на одном телефоне" },
    ],
    cardInfo(store) {
      const t = loadTally(store);
      return t.w + t.l + t.d ? `ты ${t.w} : ${t.l} бот` : "ещё не играл";
    },

    create(ctx) {
      const turnEl = document.createElement("div");
      turnEl.className = "tt-turn";
      const boardEl = document.createElement("div");
      boardEl.className = "tt-board";
      ctx.root.append(turnEl, boardEl);
      const cells = [];
      for (let i = 0; i < 9; i++) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "tt-cell";
        b.setAttribute("aria-label", "Клетка " + (i + 1));
        b.addEventListener("click", () => human(i));
        boardEl.append(b);
        cells.push(b);
      }

      let b = Array(9).fill(""), turn = "X", mode = "", round = 0, busy = false, botT = 0;
      let tally = loadTally(ctx.store);
      let duo = { x: 0, o: 0, d: 0 };

      function fit() {
        const { w, h } = ctx.size();
        boardEl.style.setProperty("--S", Math.floor(Math.min(w, h - 50, 420)) + "px");
      }
      function showTally() {
        ctx.score(mode !== "duo" ? `${tally.w}:${tally.l}` : `${duo.x}:${duo.o}`);
      }
      function showTurn() {
        const mark = turn === "X" ? `<b class="x">X</b>` : `<b class="o">O</b>`;
        turnEl.innerHTML = mode !== "duo" ? (turn === "X" ? `Твой ход ${mark}` : `Бот думает… ${mark}`) : `Ходит ${mark}`;
      }
      function render() {
        cells.forEach((c, i) => {
          c.textContent = b[i];
          c.classList.toggle("x", b[i] === "X");
          c.classList.toggle("o", b[i] === "O");
        });
      }

      function put(i) {
        b[i] = turn;
        render();
        cells[i].classList.add("put");
        ctx.sfx("tap");
        ctx.vibe(8);
        const res = winner(b);
        if (res) return finish(res);
        turn = turn === "X" ? "O" : "X";
        showTurn();
        if (mode !== "duo" && turn === "O") {
          busy = true;
          botT = setTimeout(() => { busy = false; if (ctx.running) put(botMove(b, mode)); }, 450);
        }
      }
      function human(i) {
        if (!ctx.running || busy || b[i] || (mode !== "duo" && turn !== "X")) return;
        put(i);
      }
      function finish(res) {
        if (res.line) res.line.forEach((i) => cells[i].classList.add("win"));
        boardEl.classList.add("end");
        let title, win;
        if (mode !== "duo") {
          if (res.w === "X") { tally.w++; title = "Ты выиграл! 🎉"; win = true; }
          else if (res.w === "O") { tally.l++; title = "Бот победил 🤖"; win = false; }
          else { tally.d++; title = "Ничья 🤝"; win = false; }
          ctx.store.set("ttt-bot", tally);
        } else {
          if (res.w === "X") { duo.x++; title = "Победил X 🎉"; }
          else if (res.w === "O") { duo.o++; title = "Победил O 🎉"; }
          else { duo.d++; title = "Ничья 🤝"; }
          win = !!res.w;
        }
        showTally();
        turnEl.textContent = "";
        const text = mode !== "duo" ? `Счёт: ты ${tally.w} · бот ${tally.l} · ничьих ${tally.d}` : `Счёт: X ${duo.x} · O ${duo.o} · ничьих ${duo.d}`;
        ctx.over({ title, text, win, noRecord: true, again: "Ещё раунд", delay: 700 });
      }

      fit();
      render();

      return {
        start(m) {
          clearTimeout(botT);
          busy = false;
          if (m !== mode) { mode = m; round = 0; }
          round++;
          b = Array(9).fill("");
          cells.forEach((c) => c.classList.remove("win", "put"));
          boardEl.classList.remove("end");
          // Первым ходят по очереди: раунд — X, раунд — O
          turn = round % 2 ? "X" : "O";
          render();
          showTally();
          showTurn();
          if (mode !== "duo" && turn === "O") {
            busy = true;
            botT = setTimeout(() => { busy = false; if (ctx.running) put(botMove(b, mode)); }, 550);
          }
        },
        pause() { clearTimeout(botT); },
        resume() { if (mode !== "duo" && turn === "O" && !winner(b)) { busy = true; botT = setTimeout(() => { busy = false; if (ctx.running) put(botMove(b, mode)); }, 400); } },
        key(e) { const n = +e.key; if (n >= 1 && n <= 9) { human(n - 1); return true; } return false; },
        resize: fit,
        destroy() { clearTimeout(botT); },
      };
    },
  });
})();
