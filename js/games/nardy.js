/* =====================================================================
   НАРДЫ — длинные и короткие (выбор в правилах).
   Каждый игрок считает свои пункты по-своему: 0 — откуда начинает,
   23 — последний, 18–23 — дом, 24 — выброшена с доски.
   На экране пункты нумеруются «абсолютно»: 0–11 нижний ряд справа налево,
   12–23 верхний ряд слева направо.
   Длинные: все шашки на «голове», бить нельзя, на занятый пункт ставить нельзя,
            с головы — одна шашка за ход (первый ход 6-6, 4-4, 3-3 — две),
            нельзя строить забор из 6 шашек, если впереди него нет ни одной чужой.
   Короткие: одиночную шашку можно сбить на бар, оттуда она входит заново.
   ===================================================================== */
(() => {
  // Абсолютный пункт для игрока pl и его своего пункта p
  const ABS = {
    long: [(p) => 23 - p, (p) => (11 - p + 24) % 24],
    short: [(p) => 23 - p, (p) => p],
  };
  // OPP[v][pl][p] — свой пункт соперника на том же месте доски
  const OPP = {};
  for (const v of ["long", "short"]) {
    OPP[v] = [0, 1].map((pl) => Array.from({ length: 24 }, (_, p) => {
      const a = ABS[v][pl](p);
      for (let q = 0; q < 24; q++) if (ABS[v][1 - pl](q) === a) return q;
      return -1;
    }));
  }
  const oppAt = (s, pl, p) => s.pos[1 - pl][OPP[s.v][pl][p]];
  const clone = (s) => ({ ...s, pos: [s.pos[0].slice(), s.pos[1].slice()], bar: s.bar.slice(), off: s.off.slice(), left: s.left.slice(), turns: s.turns.slice(), last: s.last.slice() });

  // Нарушает ли ход «правило забора» (длинные нарды)
  function badBlock(s, pl) {
    const mine = s.pos[pl];
    for (let st = 0; st + 5 < 24; st++) {
      let ok = true;
      for (let k = 0; k < 6; k++) if (!mine[st + k]) { ok = false; break; }
      if (!ok) continue;
      // Где этот забор для соперника; впереди должна быть хоть одна его шашка
      const qs = [];
      for (let k = 0; k < 6; k++) qs.push(OPP[s.v][pl][st + k]);
      const wrap = Math.max(...qs) - Math.min(...qs) > 5;
      const from = wrap ? Math.max(...qs.filter((q) => q < 12)) + 1 : Math.max(...qs) + 1;
      const op = s.pos[1 - pl];
      let ahead = false;
      for (let q = from; q < 24 && !ahead; q++) if (op[q]) ahead = true;
      if (!ahead) return true;
    }
    return false;
  }

  // Все одиночные ходы для текущих кубиков (без правила «используй максимум»)
  function steps(s) {
    const pl = s.turn, out = [], mine = s.pos[pl];
    const home = s.bar[pl] === 0 && mine.slice(0, 18).every((n) => !n);
    for (const d of [...new Set(s.left)]) {
      if (s.v === "short" && s.bar[pl]) {
        if (oppAt(s, pl, d - 1) < 2) out.push({ f: -1, t: d - 1, d });
        continue;
      }
      for (let p = 0; p < 24; p++) {
        if (!mine[p]) continue;
        if (s.v === "long" && p === 0 && s.head >= s.headMax) continue;
        const to = p + d;
        if (to < 24) {
          const o = oppAt(s, pl, to);
          if (s.v === "long" ? o > 0 : o >= 2) continue;
          if (s.v === "long") { const c = clone(s); c.pos[pl][p]--; c.pos[pl][to]++; if (badBlock(c, pl)) continue; }
          out.push({ f: p, t: to, d });
        } else if (home && (to === 24 || !mine.slice(18, p).some(Boolean))) out.push({ f: p, t: 24, d });
      }
    }
    return out;
  }
  function doStep(s, m) {
    const pl = s.turn;
    if (m.f === -1) s.bar[pl]--; else s.pos[pl][m.f]--;
    if (s.v === "long" && m.f === 0) s.head++;
    let hit = false;
    if (m.t === 24) s.off[pl]++;
    else {
      if (s.v === "short") { const q = OPP.short[pl][m.t]; if (s.pos[1 - pl][q] === 1) { s.pos[1 - pl][q] = 0; s.bar[1 - pl]++; hit = true; } }
      s.pos[pl][m.t]++;
    }
    s.left.splice(s.left.indexOf(m.d), 1);
    return hit;
  }
  const keyOf = (s) => s.pos[s.turn].join(",") + "|" + s.pos[1 - s.turn].join(",") + "|" + s.bar + "|" + s.left + "|" + s.head;
  // Сколько ещё кубиков можно сыграть (с запоминанием, чтобы быстро)
  function maxUse(s, memo = new Map()) {
    if (!s.left.length) return 0;
    const k = keyOf(s);
    if (memo.has(k)) return memo.get(k);
    let best = 0;
    for (const m of steps(s)) {
      const c = clone(s);
      doStep(c, m);
      best = Math.max(best, 1 + maxUse(c, memo));
      if (best === s.left.length) break;
    }
    memo.set(k, best);
    return best;
  }
  // Ходы с учётом правил: сыграть как можно больше кубиков, а если только один — больший
  function legal(s) {
    const memo = new Map();
    const need = maxUse(s, memo);
    if (!need) return [];
    let ok = steps(s).filter((m) => { const c = clone(s); doStep(c, m); return 1 + maxUse(c, memo) === need; });
    if (need === 1 && s.left.length === 2 && s.left[0] !== s.left[1]) {
      const hi = Math.max(...s.left);
      if (ok.some((m) => m.d === hi)) ok = ok.filter((m) => m.d === hi);
    }
    return ok;
  }
  function endTurn(s) { s.turn = 1 - s.turn; s.dice = null; s.left = []; s.head = 0; }

  /* ---------- Бот: перебирает все варианты хода целиком и оценивает итог ---------- */
  function pips(s, pl) { let n = s.bar[pl] * 25; s.pos[pl].forEach((c, p) => { n += c * (24 - p); }); return n; }
  function evaluate(s, pl) {
    const op = 1 - pl, mine = s.pos[pl];
    let v = (pips(s, op) - pips(s, pl)) * 1.0 + (s.off[pl] - s.off[op]) * 6;
    if (s.v === "short") {
      v += s.bar[op] * 14 - s.bar[pl] * 14;
      for (let p = 0; p < 24; p++) {
        if (mine[p] === 1) {
          // Одиночка опасна, если позади неё есть чужие шашки
          const q = OPP.short[pl][p];
          let shooters = s.bar[op] ? 2 : 0;
          for (let x = 0; x < q; x++) if (s.pos[op][x] && q - x <= 12) shooters++;
          if (shooters) v -= 6 + shooters * 2 + (p >= 12 ? p - 10 : 0);
        } else if (mine[p] >= 2) v += p >= 18 ? 7 : p >= 12 ? 4 : 2;
      }
      let run = 0;
      for (let p = 0; p < 24; p++) { if (mine[p] >= 2) { run++; v += run * 2; } else run = 0; }
    } else {
      let run = 0, pts = 0;
      for (let p = 1; p < 24; p++) {
        if (mine[p]) { pts++; run++; v += Math.min(run, 5) * 1.5; } else run = 0;
        if (mine[p] > 3) v -= (mine[p] - 3) * 2;
      }
      v += pts * 2;
      // Пункты на пути соперника мешают ему (особенно в его первой половине)
      for (let p = 0; p < 24; p++) if (mine[p]) { const q = OPP.long[pl][p]; if (q > 0 && q < 12) v += 2; }
      if (mine[0] > 1 && s.turns[pl] > 3) v -= (mine[0] - 1) * 1.5;
    }
    return v;
  }
  function bestTurn(s, level) {
    // Все варианты (по итоговой позиции), первый шаг каждого
    const res = new Map();
    const walk = (st, first) => {
      const ms = legal(st);
      if (!ms.length) { const k = keyOf(st); if (!res.has(k)) res.set(k, { first, st }); return; }
      for (const m of ms) { const c = clone(st); doStep(c, m); walk(c, first || m); }
    };
    walk(clone(s), null);
    const opts = [...res.values()].filter((x) => x.first);
    if (level === "easy" && Math.random() < 0.5) return opts[(Math.random() * opts.length) | 0].first;
    const noise = level === "hard" ? 0 : level === "mid" ? 3 : 8;
    let best = null, bv = -Infinity;
    for (const o of opts) { const v = evaluate(o.st, s.turn) + (Math.random() * 2 - 1) * noise; if (v > bv) { bv = v; best = o.first; } }
    return best;
  }

  const logic = {
    init(opts) {
      const v = opts.kind === "short" ? "short" : "long";
      const pos = [Array(24).fill(0), Array(24).fill(0)];
      if (v === "long") { pos[0][0] = 15; pos[1][0] = 15; }
      else for (const pl of [0, 1]) { pos[pl][0] = 2; pos[pl][11] = 5; pos[pl][16] = 3; pos[pl][18] = 5; }
      return { v, pos, bar: [0, 0], off: [0, 0], turn: 0, dice: null, left: [], head: 0, headMax: 1, turns: [0, 0], last: [], ply: 0, rolls: 0, fx: "" };
    },
    moves(s) {
      if (logic.result(s)) return [];
      if (!s.dice) return [{ k: "roll" }];
      const ms = legal(s);
      return ms.length ? ms : [{ k: "pass", auto: true }];
    },
    play(s, m, rng = Math.random) {
      const n = clone(s);
      n.ply++;
      if (m.k === "roll") {
        const a = 1 + ((rng() * 6) | 0), b = 1 + ((rng() * 6) | 0);
        n.dice = [a, b];
        n.left = a === b ? [a, a, a, a] : [a, b];
        n.turns[n.turn]++;
        n.head = 0;
        n.headMax = n.v === "long" && n.turns[n.turn] === 1 && a === b && [3, 4, 6].includes(a) ? 2 : 1;
        n.last = [];
        n.rolls++;
        n.fx = "roll";
        return n;
      }
      if (m.k === "pass") { n.fx = "pass"; endTurn(n); return n; }
      const ok = legal(n).find((x) => x.f === m.f && x.t === m.t && x.d === m.d);
      if (!ok) return s;
      const pl = n.turn;
      const hit = doStep(n, ok);
      const A = ABS[n.v][pl];
      n.last.push({ pl, f: ok.f < 0 ? "bar" : A(ok.f), t: ok.t === 24 ? "off" : A(ok.t) });
      n.fx = hit ? "hit" : ok.t === 24 ? "off" : "move";
      if (n.off[pl] === 15) return n;
      if (!n.left.length || !legal(n).length) { n.done = n.left.length ? "rest" : ""; endTurn(n); }
      return n;
    },
    result(s) {
      for (const pl of [0, 1]) {
        if (s.off[pl] === 15) {
          const mars = s.off[1 - pl] === 0;
          return { w: pl, why: mars ? "марс — у соперника ни одной выброшенной шашки (двойная победа)" : "все шашки выброшены", pts: mars ? 2 : 1 };
        }
      }
      return null;
    },
    bot(s, level) {
      const ms = logic.moves(s);
      if (ms[0].k) return ms[0];
      return bestTurn(s, level) || ms[0];
    },
    note(s) {
      if (!s.dice) return "";
      if (!legal(s).length) return "ходов нет";
      if (s.v === "short" && s.bar[s.turn]) return "сначала зайди с бара";
      return "";
    },
    pips,
  };

  /* ---------- Вид: доска с треугольниками ---------- */
  function view(host, api) {
    let s = null, info = { can: false, moves: [], me: 0 }, sel = null, lastPly = -1, lastRolls = -1;
    const el = document.createElement("div");
    el.className = "nd-board";
    el.innerHTML = `<div class="nd-half top"></div><div class="nd-half bot"></div><div class="nd-bar"><div class="nd-barp t"></div><div class="nd-barp b"></div></div><div class="nd-mid"><div class="nd-dice"></div><button type="button" class="btn nd-roll">🎲 Бросить</button><div class="nd-msg"></div></div><button type="button" class="nd-off"><span>🏁</span><b></b></button>`;
    host.append(el);
    const top = el.querySelector(".top"), bot = el.querySelector(".bot");
    const diceEl = el.querySelector(".nd-dice"), rollBtn = el.querySelector(".nd-roll"), msgEl = el.querySelector(".nd-msg");
    const offBtn = el.querySelector(".nd-off"), barT = el.querySelector(".nd-barp.t"), barB = el.querySelector(".nd-barp.b");
    // 24 пункта: экранный номер d → место (верх/низ, колонка)
    const pts = [];
    for (let d = 0; d < 24; d++) {
      const p = document.createElement("button");
      p.type = "button";
      p.className = "nd-pt " + (d % 2 ? "o" : "e");
      p.dataset.d = d;
      pts.push(p);
    }
    // Низ: справа налево 0..11 → в DOM слева направо 11..0; верх: слева направо 12..23
    for (let d = 11; d >= 0; d--) bot.append(pts[d]);
    for (let d = 12; d < 24; d++) top.append(pts[d]);
    const view0 = () => (info.duo ? 0 : info.me); // кто смотрит снизу
    const dispOf = (a) => (a + 12 * view0()) % 24; // поворот доски на 180° для второго игрока
    const absOfDisp = (d) => (d + 12 * view0()) % 24;
    const own = (pl, a) => { for (let p = 0; p < 24; p++) if (ABS[s.v][pl](p) === a) return p; return -1; };

    const pipDots = (n) => {
      const P = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[n];
      return Array.from({ length: 9 }, (_, i) => `<i${P.includes(i) ? ' class="on"' : ""}></i>`).join("");
    };
    function drawDice(roll) {
      if (!s.dice) { diceEl.innerHTML = ""; return; }
      const used = s.dice[0] === s.dice[1] ? 4 - s.left.length : null;
      const list = s.dice[0] === s.dice[1] ? [s.dice[0], s.dice[0], s.dice[0], s.dice[0]] : s.dice;
      const leftCopy = s.left.slice();
      diceEl.innerHTML = list.map((d, k) => {
        let gone;
        if (used != null) gone = k < used;
        else { const j = leftCopy.indexOf(d); gone = j < 0; if (!gone) leftCopy.splice(j, 1); }
        return `<span class="nd-die pl${s.turn}${gone ? " used" : ""}${roll ? " roll" : ""}" style="--k:${k}">${pipDots(d)}</span>`;
      }).join("");
    }
    function draw() {
      const me = info.duo ? s.turn : info.me;
      const ms = info.can ? info.moves.filter((m) => !m.k) : [];
      const srcs = new Set(ms.map((m) => (m.f < 0 ? "bar" : ABS[s.v][me](m.f))));
      const tgts = sel == null ? [] : ms.filter((m) => (m.f < 0 ? "bar" : ABS[s.v][me](m.f)) === sel);
      const tSet = new Set(tgts.map((m) => (m.t === 24 ? "off" : ABS[s.v][me](m.t))));
      const lastT = new Set(s.last.filter((x) => x.t !== "off").map((x) => x.t));
      const lastF = new Set(s.last.filter((x) => x.f !== "bar").map((x) => x.f));
      for (let d = 0; d < 24; d++) {
        const a = absOfDisp(d), p = pts[d];
        let n = 0, pl = -1;
        for (const q of [0, 1]) { const o = own(q, a); if (s.pos[q][o]) { n = s.pos[q][o]; pl = q; } }
        const shown = Math.min(n, 5);
        p.innerHTML = Array.from({ length: shown }, (_, k) => `<i class="nd-ck pl${pl}${k === shown - 1 && lastT.has(a) ? " new" : ""}">${k === shown - 1 && n > 5 ? n : ""}</i>`).join("");
        p.className = `nd-pt ${d % 2 ? "o" : "e"}${srcs.has(a) ? " src" : ""}${sel === a ? " sel" : ""}${tSet.has(a) ? " tgt" : ""}${lastF.has(a) ? " was" : ""}`;
      }
      // Бар (короткие нарды): сверху — шашки того, кто сверху
      const vb = info.duo ? 0 : info.me;
      barT.innerHTML = Array.from({ length: s.bar[1 - vb] }, () => `<i class="nd-ck pl${1 - vb}"></i>`).join("");
      barB.innerHTML = Array.from({ length: s.bar[vb] }, () => `<i class="nd-ck pl${vb}"></i>`).join("");
      barT.classList.toggle("src", srcs.has("bar") && me !== vb);
      barB.classList.toggle("src", srcs.has("bar") && me === vb);
      barT.classList.toggle("sel", sel === "bar" && me !== vb);
      barB.classList.toggle("sel", sel === "bar" && me === vb);
      offBtn.classList.toggle("tgt", tSet.has("off"));
      offBtn.hidden = !tSet.has("off");
      offBtn.querySelector("b").textContent = "выбросить";
      const canRoll = info.can && info.moves.length === 1 && info.moves[0].k === "roll";
      rollBtn.hidden = !canRoll;
      msgEl.textContent = !s.dice && !canRoll ? "" : info.moves.length === 1 && info.moves[0].k === "pass" ? "Ходов нет 🤷" : "";
      el.classList.toggle("flip", false);
    }
    function pickSrc(a) {
      if (!info.can) return;
      const me = info.duo ? s.turn : info.me;
      const ms = info.moves.filter((m) => !m.k);
      // Нажали на цель — ход
      if (sel != null) {
        const go = ms.filter((m) => (m.f < 0 ? "bar" : ABS[s.v][me](m.f)) === sel && (m.t === 24 ? "off" : ABS[s.v][me](m.t)) === a);
        if (go.length) { go.sort((x, y) => x.d - y.d); sel = null; api.move(go[0]); return; }
      }
      const has = ms.some((m) => (m.f < 0 ? "bar" : ABS[s.v][me](m.f)) === a);
      sel = has && sel !== a ? a : null;
      if (has) api.sfx("tap");
      draw();
    }
    pts.forEach((p) => p.addEventListener("click", () => pickSrc(absOfDisp(+p.dataset.d))));
    offBtn.addEventListener("click", () => pickSrc("off"));
    [barT, barB].forEach((b) => b.addEventListener("click", () => pickSrc("bar")));
    rollBtn.addEventListener("click", () => { if (info.can) api.move({ k: "roll" }); });

    function fit() {
      const w = host.clientWidth, h = host.clientHeight;
      // Доска примерно 1.25 : 1 (шире, чем выше)
      let bw = Math.min(w, 720), bh = bw / 1.2;
      if (bh > h) { bh = h; bw = bh * 1.2; }
      el.style.width = Math.floor(bw) + "px";
      el.style.height = Math.floor(bh) + "px";
      el.style.setProperty("--ck", Math.floor(Math.min(bw / 15, bh / 11.5)) + "px");
    }

    return {
      render(st, inf) {
        const prevRolls = lastRolls;
        s = st; info = inf;
        if (!inf.can) sel = null;
        else if (sel != null && !inf.moves.some((m) => !m.k && (m.f < 0 ? "bar" : ABS[s.v][inf.duo ? s.turn : inf.me](m.f)) === sel)) sel = null;
        // Если ходить можно только одной шашкой — сразу выберем её
        const fresh = s.rolls !== prevRolls;
        lastRolls = s.rolls;
        draw();
        drawDice(fresh && s.fx === "roll");
        if (s.ply !== lastPly) {
          if (lastPly >= 0 && s.ply > lastPly) {
            if (s.fx === "roll") { api.sfx("jump"); api.vibe(15); }
            else if (s.fx === "hit") { api.sfx("pop"); api.vibe(25); }
            else if (s.fx === "off") api.sfx("clear");
            else if (s.fx !== "pass") api.sfx("place");
          }
          lastPly = s.ply;
        }
        fit();
      },
      resize: fit,
      clear() { lastPly = -1; },
      extra(st, c) {
        return `<small>🏁 ${st.off[c]}/15 · 📏 ${pips(st, c)}${st.v === "short" && st.bar[c] ? ` · бар ${st.bar[c]}` : ""}</small>`;
      },
    };
  }

  Arcade.boardGame({
    id: "nardy", name: "Нарды", emoji: "🎲", color: "#3dff9c",
    desc: "Длинные и короткие",
    how: "Брось кубики 🎲, нажми на пункт со своей шашкой — подсветятся, куда можно пойти, — и нажми на цель. Проведи все 15 шашек по кругу в свой дом и выброси их первым. Длинные или короткие — выбираешь в правилах.",
    keys: "мышкой: нажми шашку, потом пункт",
    tips: [
      "Длинные: не тяни с головы — выводи шашки по одной каждый ход.",
      "Длинные: занимай пункты на пути соперника — мешай ему пройти.",
      "Короткие: не оставляй одиночные шашки там, где их могут сбить.",
      "Короткие: стенка из занятых пунктов подряд не даёт сопернику пройти.",
      "📏 — сколько очков осталось пройти. Меньше — значит ты впереди.",
    ],
    levelSub: { easy: "часто ошибается", mid: "играет неплохо", hard: "выбирает лучший ход 😈" },
    sides: [{ name: "Белые", who: "белые", cls: "w" }, { name: "Чёрные", who: "чёрные", cls: "b" }],
    options: [{ id: "kind", label: "Какие нарды", choices: [{ v: "long", label: "Длинные" }, { v: "short", label: "Короткие" }] }],
    optNote: (o) => (o.kind === "short"
      ? "Короткие: шашки идут навстречу друг другу, одиночную можно сбить на бар."
      : "Длинные: все шашки стартуют с «головы», бить нельзя, на чужой пункт вставать нельзя."),
    autoDelay: 1400,
    botDelay: (s) => (s.dice ? 650 : 500),
    logic,
    view,
  });
})();
