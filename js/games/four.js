/* =====================================================================
   ЧЕТЫРЕ В РЯД — бросай фишки в колонки, собери 4 подряд
   (по горизонтали, вертикали или диагонали). Против бота или вдвоём.
   Бот думает перебором ходов вперёд (минимакс с отсечениями).
   ===================================================================== */
(() => {
  const C = 7, R = 6;
  // Сложность бота: глубина перебора и шанс случайного хода
  const BOT = { easy: { depth: 1, rnd: 0.35 }, mid: { depth: 3, rnd: 0.08 }, hard: { depth: 6, rnd: 0 } };
  const ORDER = [3, 2, 4, 1, 5, 0, 6]; // сначала центр — так перебор быстрее

  const at = (b, r, c) => b[r * C + c];
  function dropRow(b, c) { for (let r = R - 1; r >= 0; r--) if (!at(b, r, c)) return r; return -1; }
  // Все «окна» по 4 клетки — пригодятся и для проверки победы, и для оценки позиции
  const WINDOWS = [];
  for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
    [[0, 1], [1, 0], [1, 1], [1, -1]].forEach(([dr, dc]) => {
      const w = [];
      for (let k = 0; k < 4; k++) {
        const rr = r + dr * k, cc = c + dc * k;
        if (rr < 0 || rr >= R || cc < 0 || cc >= C) return;
        w.push(rr * C + cc);
      }
      WINDOWS.push(w);
    });
  }
  function winner(b) {
    for (const w of WINDOWS) { const v = b[w[0]]; if (v && v === b[w[1]] && v === b[w[2]] && v === b[w[3]]) return { w: v, line: w }; }
    return b.every(Boolean) ? { w: null } : null;
  }
  function evaluate(b, me, op) {
    let s = 0;
    for (let r = 0; r < R; r++) { if (at(b, r, 3) === me) s += 3; else if (at(b, r, 3) === op) s -= 3; }
    for (const w of WINDOWS) {
      let m = 0, o = 0;
      for (const i of w) { if (b[i] === me) m++; else if (b[i] === op) o++; }
      if (m && o) continue;
      if (m === 3) s += 6; else if (m === 2) s += 2;
      if (o === 3) s -= 8; else if (o === 2) s -= 2;
    }
    return s;
  }
  function minimax(b, depth, a, beta, turn, me, op) {
    const res = winner(b);
    if (res) return res.w === me ? 100000 + depth : res.w ? -100000 - depth : 0;
    if (depth === 0) return evaluate(b, me, op);
    let best = turn === me ? -Infinity : Infinity;
    for (const c of ORDER) {
      const r = dropRow(b, c);
      if (r < 0) continue;
      b[r * C + c] = turn;
      const v = minimax(b, depth - 1, a, beta, turn === me ? op : me, me, op);
      b[r * C + c] = "";
      if (turn === me) { best = Math.max(best, v); a = Math.max(a, v); } else { best = Math.min(best, v); beta = Math.min(beta, v); }
      if (a >= beta) break;
    }
    return best;
  }
  function botMove(b, level) {
    const cfg = BOT[level] || BOT.mid;
    const free = ORDER.filter((c) => dropRow(b, c) >= 0);
    if (Math.random() < cfg.rnd) return free[(Math.random() * free.length) | 0];
    let best = -Infinity, pick = [];
    for (const c of free) {
      const r = dropRow(b, c);
      b[r * C + c] = "O";
      const v = minimax(b, cfg.depth - 1, -Infinity, Infinity, "X", "O", "X");
      b[r * C + c] = "";
      if (v > best) { best = v; pick = [c]; } else if (v === best) pick.push(c);
    }
    return pick[(Math.random() * pick.length) | 0];
  }

  const loadTally = (store) => store.get("four-bot", { w: 0, l: 0, d: 0 });

  Arcade.add({
    id: "four", name: "Четыре в ряд", emoji: "🔴", color: "#ffe53d", scoreIcon: "⚔️", noBest: true,
    desc: "Брось фишку — собери 4 подряд",
    how: "Тапни по колонке — фишка упадёт вниз. Собери 4 своих подряд: в ряд, в столбик или по диагонали. Ты — голубые фишки.",
    keys: "<kbd>←</kbd><kbd>→</kbd> — выбрать колонку · <kbd>Пробел</kbd>/<kbd>↓</kbd> — бросить · или <kbd>1</kbd>–<kbd>7</kbd>",
    tips: [
      "Центральная колонка — самая сильная: через неё проходит больше всего линий.",
      "Смотри, куда упадёт фишка соперника после твоего хода — не подставляйся.",
      "Сделай две угрозы сразу — закрыть обе соперник не успеет.",
    ],
    modes: [
      { id: "easy", label: "Бот: лёгкий", sub: "для разминки" },
      { id: "mid", label: "Бот: средний", sub: "думает на 3 хода" },
      { id: "hard", label: "Бот: сложный", sub: "думает на 6 ходов 😈" },
      { id: "duo", label: "Вдвоём", sub: "на одном экране" },
      { id: "online", label: "🌐 По сети", sub: "с другом по коду комнаты" },
    ],
    cardInfo(store) {
      const t = loadTally(store);
      return t.w + t.l + t.d ? `ты ${t.w} : ${t.l} бот` : "ещё не играл";
    },

    create(ctx) {
      const turnEl = document.createElement("div");
      turnEl.className = "tt-turn";
      const board = document.createElement("div");
      board.className = "c4-board";
      ctx.root.append(turnEl, board);
      const ghost = document.createElement("div");
      ghost.className = "c4-ghost";
      board.append(ghost);
      const cells = [];
      for (let i = 0; i < R * C; i++) {
        const el = document.createElement("div");
        el.className = "c4-cell";
        board.append(el);
        cells.push(el);
      }

      let b = Array(R * C).fill(""), turn = "X", mode = "", round = 0, busy = false, botT = 0, col = 3, over = false;
      let tally = loadTally(ctx.store), duo = { x: 0, o: 0, d: 0 };
      const vsBot = () => mode !== "duo" && mode !== "online";
      const online = () => mode === "online";

      /* ---------- Игра по сети ---------- */
      let link = null, me = "X", pendingFirst = null, net = { me: 0, op: 0, d: 0 };
      async function goOnline() {
        const l = await Arcade.Net.connect(ctx, "four");
        if (!l) return; // передумали
        link = l;
        me = link.role === "host" ? "X" : "O";
        net = { me: 0, op: 0, d: 0 };
        round = 0;
        link.onData((m) => {
          if (m.t === "round") { pendingFirst = m.first; ctx.restart(); }
          else if (m.t === "again") { if (link.role === "host" && over) ctx.restart(); }
          else if (m.t === "move") { if (turn && turn !== me && !over) drop(m.c, true); }
        });
        link.onClose(() => {
          link = null;
          ctx.overlay({
            title: "Связь потеряна 📡", text: "Соперник вышел или пропал интернет.",
            buttons: [{ label: "Подключиться снова", onClick: () => ctx.restart() }, { label: "Другой режим", ghost: true, onClick: () => ctx.intro() }],
          });
        });
        ctx.restart();
      }

      function fit() {
        const { w, h } = ctx.size();
        const cs = Math.floor(Math.min((w - 20) / C, (h - 60) / (R + 0.9), 70));
        board.style.setProperty("--cs", cs + "px");
      }
      function showTally() { ctx.score(online() ? `${net.me}:${net.op}` : vsBot() ? `${tally.w}:${tally.l}` : `${duo.x}:${duo.o}`); }
      function showTurn() {
        if (!turn) { turnEl.textContent = "Ждём соперника…"; ghost.hidden = true; return; }
        const dot = `<b class="c4-dot ${turn === "X" ? "x" : "o"}"></b>`;
        turnEl.innerHTML = online() ? (turn === me ? `Твой ход ${dot}` : `Ход соперника… ${dot}`)
          : vsBot() ? (turn === "X" ? `Твой ход ${dot}` : `Бот думает… ${dot}`) : `Ходит ${dot}`;
        ghost.className = "c4-ghost " + (turn === "X" ? "x" : "o");
        ghost.hidden = over || (vsBot() && turn === "O") || (online() && turn !== me);
        ghost.style.setProperty("--col", col);
      }

      function drop(c, remote) {
        const r = dropRow(b, c);
        if (r < 0) return false;
        if (online() && !remote) link && link.send({ t: "move", c });
        b[r * C + c] = turn;
        const disc = document.createElement("div");
        disc.className = "c4-disc " + (turn === "X" ? "x" : "o");
        disc.style.setProperty("--n", r + 1);
        cells[r * C + c].append(disc);
        ctx.sfx("place");
        ctx.vibe(10);
        const res = winner(b);
        if (res) { finish(res); return true; }
        turn = turn === "X" ? "O" : "X";
        showTurn();
        if (vsBot() && turn === "O") botTurn(500);
        return true;
      }
      function botTurn(delay) {
        busy = true;
        showTurn();
        botT = setTimeout(() => { busy = false; if (ctx.running && !over) drop(botMove(b, mode)); }, delay);
      }
      function human(c) {
        if (!ctx.running || busy || over || !turn || (vsBot() && turn !== "X") || (online() && turn !== me)) return;
        if (!drop(c)) { ctx.vibe(30); }
      }
      function finish(res) {
        over = true;
        ghost.hidden = true;
        if (res.line) setTimeout(() => res.line.forEach((i) => cells[i].classList.add("win")), 350);
        let title, win;
        if (online()) {
          if (res.w === me) { net.me++; title = "Ты выиграл! 🎉"; win = true; }
          else if (res.w) { net.op++; title = "Соперник победил 😤"; win = false; }
          else { net.d++; title = "Ничья 🤝"; win = false; }
        } else if (vsBot()) {
          if (res.w === "X") { tally.w++; title = "Ты выиграл! 🎉"; win = true; }
          else if (res.w === "O") { tally.l++; title = "Бот победил 🤖"; win = false; }
          else { tally.d++; title = "Ничья 🤝"; win = false; }
          ctx.store.set("four-bot", tally);
        } else {
          if (res.w === "X") { duo.x++; title = "Победили голубые 🎉"; }
          else if (res.w === "O") { duo.o++; title = "Победили розовые 🎉"; }
          else { duo.d++; title = "Ничья 🤝"; }
          win = !!res.w;
        }
        showTally();
        turnEl.textContent = "";
        const text = online() ? `Счёт: ты ${net.me} · соперник ${net.op} · ничьих ${net.d}`
          : vsBot() ? `Счёт: ты ${tally.w} · бот ${tally.l} · ничьих ${tally.d}` : `Счёт: голубые ${duo.x} · розовые ${duo.o} · ничьих ${duo.d}`;
        ctx.over({ title, text, win, noRecord: true, again: "Ещё партия", delay: 1300 });
      }

      // Колонка по положению пальца/мыши
      const colAt = (e) => {
        const r = board.getBoundingClientRect();
        return Math.max(0, Math.min(C - 1, Math.floor(((e.clientX - r.left) / r.width) * C)));
      };
      board.addEventListener("pointermove", (e) => { col = colAt(e); ghost.style.setProperty("--col", col); });
      board.addEventListener("click", (e) => { col = colAt(e); human(col); });

      fit();

      return {
        start(m) {
          clearTimeout(botT);
          busy = false; over = false;
          if (m !== "online" && link) { link.close(); link = null; }
          if (m !== mode) { mode = m; round = 0; }
          b = Array(R * C).fill("");
          cells.forEach((c) => { c.innerHTML = ""; c.classList.remove("win"); });
          if (online()) {
            if (!link) { turn = null; showTurn(); goOnline(); return; }
            if (link.role === "host") {
              // Хозяин комнаты решает, кто ходит первым, и сообщает гостю
              round++;
              turn = round % 2 ? "X" : "O";
              link.send({ t: "round", first: turn });
            } else if (pendingFirst) { turn = pendingFirst; pendingFirst = null; }
            else { turn = null; link.send({ t: "again" }); }
            showTally();
            showTurn();
            if (turn) turnEl.innerHTML += ` <small class="net-you">ты — ${me === "X" ? "голубые" : "розовые"}</small>`;
            return;
          }
          round++;
          turn = round % 2 ? "X" : "O"; // первым ходят по очереди
          showTally();
          showTurn();
          if (vsBot() && turn === "O") botTurn(600);
        },
        pause() { clearTimeout(botT); busy = false; },
        resume() { if (vsBot() && turn === "O" && !over) botTurn(300); },
        key(e) {
          const n = +e.key;
          if (n >= 1 && n <= C) { col = n - 1; human(col); return true; }
          if (e.key === "ArrowLeft" || e.key === "a" || e.key === "ф") { col = Math.max(0, col - 1); showTurn(); return true; }
          if (e.key === "ArrowRight" || e.key === "d" || e.key === "в") { col = Math.min(C - 1, col + 1); showTurn(); return true; }
          if (e.key === " " || e.key === "Enter" || e.key === "ArrowDown") { human(col); return true; }
          return false;
        },
        resize: fit,
        destroy() { clearTimeout(botT); if (link) link.close(); },
      };
    },
  });
})();
