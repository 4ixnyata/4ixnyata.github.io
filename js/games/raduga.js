/* =====================================================================
   РАДУГА — своя карточная игра «сбрось все карты», 2–6 игроков.
   Кладёшь карту того же цвета или того же знака. Особые карты:
   ⊘ пропуск, ⇄ разворот, +2, 🌈 смена цвета, 🌈+4 и 🌀 Вихрь —
   все передают свои карты следующему по кругу. Кто первым сбросил всё — победил.
   ===================================================================== */
(() => {
  const { shuffle, esc } = Arcade.cards;
  const COLORS = [
    { id: "r", name: "Красный", dot: "🔴" },
    { id: "y", name: "Жёлтый", dot: "🟡" },
    { id: "g", name: "Зелёный", dot: "🟢" },
    { id: "b", name: "Синий", dot: "🔵" },
  ];
  const cname = (id) => (COLORS.find((c) => c.id === id) || {}).name || "";
  const SIGN = { skip: "⊘", rev: "⇄", p2: "+2", swirl: "🌀", wild: "🌈", w4: "+4" };
  const label = (c) => (c.k === "num" ? String(c.v) : SIGN[c.k]);
  const isWild = (c) => c.k === "wild" || c.k === "w4";

  function newDeck() {
    const d = [];
    let n = 0;
    const add = (col, k, v) => d.push({ id: "c" + n++, col, k, v });
    COLORS.forEach(({ id }) => {
      add(id, "num", 0);
      for (let v = 1; v <= 9; v++) { add(id, "num", v); add(id, "num", v); }
      for (let k = 0; k < 2; k++) { add(id, "skip"); add(id, "rev"); add(id, "p2"); }
      add(id, "swirl");
    });
    for (let k = 0; k < 4; k++) { add(null, "wild"); add(null, "w4"); }
    return shuffle(d);
  }
  const top = (s) => s.pile[s.pile.length - 1];
  const fits = (s, c) => isWild(c) || c.col === s.color || (c.k === top(s).k && (c.k !== "num" || c.v === top(s).v));
  const step = (s, i, k = 1) => (((i + s.dir * k) % s.n) + s.n) % s.n;
  function draw(s, i, k) {
    for (let t = 0; t < k; t++) {
      if (!s.deck.length) {
        // Колода кончилась — перемешиваем сброс (кроме верхней карты)
        const keep = s.pile.pop();
        s.deck = shuffle(s.pile);
        s.pile = [keep];
        if (!s.deck.length) return;
      }
      s.hands[i].push(s.deck.pop());
    }
  }
  const bestColor = (h) => {
    const cnt = {};
    h.forEach((c) => { if (c.col) cnt[c.col] = (cnt[c.col] || 0) + 1; });
    return Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || COLORS[(Math.random() * 4) | 0].id;
  };
  const sortHand = (h) => [...h].sort((a, b) => (a.col || "z").localeCompare(b.col || "z") || (a.k === "num" ? a.v : 20) - (b.k === "num" ? b.v : 20));

  const logic = {
    setup(names) {
      const n = names.length, deck = newDeck(), hands = names.map(() => []);
      for (let k = 0; k < 7; k++) for (let i = 0; i < n; i++) hands[i].push(deck.pop());
      // Первая карта сброса — обычная цифра
      let first = deck.findIndex((c) => c.k === "num");
      const pile = deck.splice(first, 1);
      const turn = (Math.random() * n) | 0;
      return { n, names, deck, pile, hands, color: pile[0].col, dir: 1, turn, drawn: null, winner: null, log: `Начинает ${names[turn]}` };
    },
    act(s, i, a) {
      if (s.winner !== null || s.turn !== i) return false;
      const h = s.hands[i];
      if (a.k === "draw") {
        if (s.drawn) return false;
        draw(s, i, 1);
        const c = h[h.length - 1];
        if (c && fits(s, c)) { s.drawn = c.id; s.log = `${s.names[i]} взял карту`; }
        else { s.log = `${s.names[i]} взял карту и пропускает`; s.turn = step(s, i); }
        return true;
      }
      if (a.k === "pass") {
        if (!s.drawn) return false;
        s.drawn = null; s.turn = step(s, i); s.log = `${s.names[i]} пропускает`;
        return true;
      }
      if (a.k !== "play") return false;
      const ci = h.findIndex((c) => c.id === a.id);
      if (ci < 0) return false;
      const c = h[ci];
      if (s.drawn && c.id !== s.drawn) return false;
      if (!fits(s, c)) return false;
      if (isWild(c) && !COLORS.some((x) => x.id === a.ch)) return false;
      h.splice(ci, 1);
      s.pile.push(c);
      s.drawn = null;
      s.color = isWild(c) ? a.ch : c.col;
      let say = `${s.names[i]}: ${label(c)}${isWild(c) ? " → " + cname(s.color) : ""}`;
      if (!h.length) { s.winner = i; s.log = say; return true; }
      let next = step(s, i);
      if (c.k === "skip") { say += `, ${s.names[next]} пропускает`; next = step(s, i, 2); }
      else if (c.k === "rev") { s.dir *= -1; next = s.n === 2 ? i : step(s, i); say += ", разворот"; }
      else if (c.k === "p2" || c.k === "w4") {
        const k = c.k === "p2" ? 2 : 4;
        draw(s, next, k);
        say += `, ${s.names[next]} берёт ${k}`;
        next = step(s, i, 2);
      } else if (c.k === "swirl") {
        // Все передают руку следующему по направлению игры
        const old = s.hands.map((x) => x);
        for (let j = 0; j < s.n; j++) s.hands[step(s, j)] = old[j];
        say += ", все передали карты 🌀";
      }
      if (s.hands[i].length === 1) say += " — последняя карта!";
      s.log = say;
      s.turn = next;
      return true;
    },
    auto: () => null,
    bot(s, i) {
      if (s.winner !== null || s.turn !== i) return null;
      const h = s.hands[i];
      if (s.drawn) {
        const c = h.find((x) => x.id === s.drawn);
        return c ? { k: "play", id: c.id, ch: bestColor(h.filter((x) => x !== c)) } : { k: "pass" };
      }
      const can = h.filter((c) => fits(s, c));
      if (!can.length) return { k: "draw" };
      // Сначала обычные и «злые» карты своего цвета, джокеры — в конце
      const nextLen = s.hands[step(s, i)].length;
      const score = (c) => (isWild(c) ? (c.k === "w4" && nextLen <= 2 ? 5 : 1) : c.k === "num" ? 3 : nextLen <= 3 ? 6 : 4) + (c.col === s.color ? 0.5 : 0);
      const c = can.sort((a, b) => score(b) - score(a))[0];
      return { k: "play", id: c.id, ch: bestColor(h.filter((x) => x !== c)) };
    },
    over(s) {
      if (s.winner === null) return null;
      const others = [...Array(s.n).keys()].filter((j) => j !== s.winner).sort((a, b) => s.hands[a].length - s.hands[b].length);
      return { winners: [s.winner], losers: [], text: `${s.names[s.winner]} сбросил все карты! ` + others.map((j) => `${s.names[j]}: ${s.hands[j].length}`).join(" · ") };
    },
    view(s, i) {
      const seats = s.names.map((name, j) => ({ name, n: s.hands[j].length, on: s.winner === null && s.turn === j, tag: s.hands[j].length === 1 ? "1 карта!" : "" }));
      const hand = sortHand(s.hands[i]), mine = s.turn === i && s.winner === null;
      const ok = !mine ? [] : s.drawn ? [s.drawn] : hand.filter((c) => fits(s, c)).map((c) => c.id);
      let msg, btns = [];
      if (!mine) msg = s.winner === null ? `Ходит ${s.names[s.turn]}` : "";
      else if (s.drawn) { msg = "Взятую карту можно сразу положить"; btns.push({ id: "pass", label: "Оставить себе" }); }
      else { msg = ok.length ? "Твой ход — положи подходящую карту" : "Нечем ходить — возьми карту"; btns.push({ id: "draw", label: "Взять карту", hot: !ok.length }); }
      return {
        me: i, seats, hand, ok, msg, btns, dim: mine && !ok.length,
        center: { top: top(s), color: s.color, dir: s.dir, deck: s.deck.length, log: s.log },
      };
    },
  };

  function face(c) {
    const col = isWild(c) ? "rb-w" : "rb-" + c.col;
    const big = label(c);
    return { cls: "rb " + col + (big.length > 1 ? " sm" : ""), html: `<b>${big}</b><span class="rb-mid">${big}</span>` };
  }

  Arcade.cardGame({
    id: "raduga", name: "Радуга", emoji: "🌈", color: "#ff4fd8", min: 2, max: 6, logic, face,
    desc: "Сбрось все карты первым",
    how: "Клади карту того же цвета или того же знака. ⊘ — следующий пропускает, ⇄ — разворот, +2 — следующий берёт 2, 🌈 — выбираешь цвет, 🌈+4 — цвет и следующий берёт 4, 🌀 Вихрь — все передают свои карты соседу! Нечем ходить — бери карту.",
    tips: ["🌀 Вихрь выгоден, когда у тебя много карт, а у соседа мало.", "Джокеры 🌈 береги на крайний случай.", "Видишь, что у соседа «1 карта!» — бей его +2.", "Меняй цвет на тот, которого у тебя больше всего."],
    chooseTitle: "Какой цвет?",
    choose: (c) => (isWild(c) ? COLORS.map((x) => ({ id: x.id, label: `${x.dot} ${x.name}` })) : null),
    cardInfo: () => "2–6 игроков · по сети",
    center(v, el) {
      const c = v.center, col = COLORS.find((x) => x.id === c.color);
      const f = face(c.top);
      el.innerHTML = `<div class="rb-table"><div class="cg-card back rb-deck"><span>${c.deck}</span></div>
        <div class="cg-card ${f.cls} rb-top">${f.html}</div>
        <div class="rb-info"><span class="rb-color rb-${c.color}">${col ? col.dot + " " + col.name : ""}</span><span class="rb-dir">${c.dir > 0 ? "по часовой ↻" : "против ↺"}</span></div></div>
        <div class="du-log">${esc(c.log || "")}</div>`;
    },
  });
})();
