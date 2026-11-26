/* =====================================================================
   ДУРАК ПОДКИДНОЙ — 36 карт, 2–6 игроков.
   Ходящий кладёт карту, отбивающийся бьёт старшей той же масти или козырем.
   Подкидывать могут все, кроме отбивающегося (карты того же достоинства,
   что уже есть на столе). Кто остался с картами последним — дурак.
   ===================================================================== */
(() => {
  const { shuffle, cardHtml, backHtml, std, esc } = Arcade.cards;
  const SUITS = ["♠", "♥", "♦", "♣"];
  const RANKS = ["6", "7", "8", "9", "10", "В", "Д", "К", "Т"];

  const next = (s, i) => { for (let k = 1; k <= s.n; k++) { const j = (i + k) % s.n; if (!s.out[j]) return j; } return i; };
  const beats = (s, a, d) => (d.s === a.s && d.v > a.v) || (d.s === s.trump && a.s !== s.trump);
  const unbeaten = (s) => s.table.filter((p) => !p.d).length;
  const ranksOn = (s) => new Set(s.table.flatMap((p) => (p.d ? [p.a.r, p.d.r] : [p.a.r])));
  const active = (s) => s.out.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
  function canThrow(s, i, c) {
    if (i === s.def || s.out[i]) return false;
    if (!s.table.length) return i === s.att;
    if (s.table.length >= s.limit) return false;
    if (unbeaten(s) + 1 > s.hands[s.def].length) return false;
    return ranksOn(s).has(c.r);
  }
  function target(s, c, t) {
    if (t != null && s.table[t] && !s.table[t].d && beats(s, s.table[t].a, c)) return t;
    return s.table.findIndex((p) => !p.d && beats(s, p.a, c));
  }
  function endCheck(s) {
    if (!s.table.length) return null;
    const others = active(s).filter((j) => j !== s.def);
    const allPassed = others.every((j) => s.passed.includes(j) || !s.hands[j].some((c) => canThrow(s, j, c)));
    if (s.taking && allPassed) return "take";
    if (!s.taking && !unbeaten(s) && allPassed) return "bito";
    return null;
  }
  function endBout(s, e) {
    const cards = s.table.flatMap((p) => (p.d ? [p.a, p.d] : [p.a]));
    const oldDef = s.def;
    if (e === "take") s.hands[s.def].push(...cards);
    s.table = []; s.passed = []; s.taking = false;
    // Добор: сначала ходивший, потом остальные по кругу, отбивавшийся — последним
    const order = [];
    for (let k = 0; k < s.n; k++) { const j = (s.att + k) % s.n; if (!s.out[j] && j !== s.def) order.push(j); }
    order.push(s.def);
    order.forEach((p) => { while (s.hands[p].length < 6 && s.deck.length) s.hands[p].push(s.deck.pop()); });
    // Кто без карт и колода пуста — вышел
    for (let i = 0; i < s.n; i++) if (!s.out[i] && !s.hands[i].length && !s.deck.length) { s.out[i] = true; s.places.push(i); }
    const left = active(s);
    if (left.length <= 1) { s.over = { loser: left.length ? left[0] : null }; return; }
    const na = e === "take" ? next(s, oldDef) : s.out[oldDef] ? next(s, oldDef) : oldDef;
    s.att = na;
    s.def = next(s, na);
    s.limit = Math.min(6, s.hands[s.def].length);
    s.log = e === "take" ? `${s.names[oldDef]} забрал карты` : "Бито! ✋";
  }
  const sortHand = (s, h) => [...h].sort((a, b) => (a.s === s.trump) - (b.s === s.trump) || SUITS.indexOf(a.s) - SUITS.indexOf(b.s) || a.v - b.v);

  const logic = {
    setup(names) {
      const n = names.length, deck = [];
      SUITS.forEach((s) => RANKS.forEach((r, v) => deck.push({ id: r + s, r, s, v })));
      shuffle(deck);
      const trumpCard = deck[0], trump = trumpCard.s; // нижняя карта колоды — козырь
      const hands = names.map(() => []);
      for (let k = 0; k < 6; k++) for (let i = 0; i < n; i++) hands[i].push(deck.pop());
      // Первым ходит тот, у кого младший козырь
      let att = 0, best = 99;
      hands.forEach((h, i) => h.forEach((c) => { if (c.s === trump && c.v < best) { best = c.v; att = i; } }));
      const s = { n, names, hands, deck, trump, trumpCard, out: Array(n).fill(false), places: [], table: [], passed: [], taking: false, att, def: 0, limit: 6, log: "", over: null };
      s.def = next(s, att);
      s.limit = Math.min(6, hands[s.def].length);
      s.log = best < 99 ? `${names[att]} ходит первым — у него младший козырь` : `${names[att]} ходит первым`;
      return s;
    },
    act(s, i, a) {
      if (s.over || s.out[i]) return false;
      if (a.k === "play") {
        const h = s.hands[i], ci = h.findIndex((c) => c.id === a.id);
        if (ci < 0) return false;
        const c = h[ci];
        if (i === s.def) {
          if (s.taking) return false;
          const t = target(s, c, a.target);
          if (t < 0) return false;
          s.table[t].d = c; h.splice(ci, 1); s.passed = [];
          s.log = `${s.names[i]} бьёт ${c.r}${c.s}`;
          return true;
        }
        if (!canThrow(s, i, c)) return false;
        s.table.push({ a: c, d: null }); h.splice(ci, 1); s.passed = [];
        s.log = `${s.names[i]} ${s.table.length === 1 ? "ходит" : "подкидывает"} ${c.r}${c.s}`;
        return true;
      }
      if (a.k === "take") {
        if (i !== s.def || s.taking || !unbeaten(s)) return false;
        s.taking = true; s.passed = [];
        s.log = `${s.names[i]} берёт — можно подкинуть`;
        return true;
      }
      if (a.k === "pass") {
        if (i === s.def || !s.table.length || s.passed.includes(i)) return false;
        s.passed.push(i);
        return true;
      }
      return false;
    },
    auto(s) {
      if (s.over) return null;
      const e = endCheck(s);
      return e ? { delay: 1100, run: () => endBout(s, e) } : null;
    },
    bot(s, i) {
      if (s.over || s.out[i]) return null;
      const h = s.hands[i], cost = (c) => c.v + (c.s === s.trump ? 20 : 0);
      if (i === s.def) {
        if (s.taking || !unbeaten(s)) return null;
        const t = s.table.findIndex((p) => !p.d);
        const opts = h.filter((c) => beats(s, s.table[t].a, c)).sort((a, b) => cost(a) - cost(b));
        if (!opts.length) return { k: "take" };
        if (s.deck.length > 10 && cost(opts[0]) >= 26) return { k: "take" }; // жалко старший козырь в начале
        return { k: "play", id: opts[0].id, target: t };
      }
      if (!s.table.length) {
        if (i !== s.att) return null;
        const c = [...h].sort((a, b) => cost(a) - cost(b))[0];
        return c ? { k: "play", id: c.id } : null;
      }
      if (s.passed.includes(i)) return null;
      const th = h.filter((c) => canThrow(s, i, c)).sort((a, b) => cost(a) - cost(b));
      const pick = th.find((c) => c.s !== s.trump || !s.deck.length);
      return pick ? { k: "play", id: pick.id } : { k: "pass" };
    },
    over(s) {
      if (!s.over) return null;
      const L = s.over.loser;
      const winners = [...Array(s.n).keys()].filter((i) => i !== L);
      return { winners, losers: L == null ? [] : [L], text: L == null ? "Все вышли одновременно — ничья!" : `Дурак — ${s.names[L]} 🤡` };
    },
    view(s, i) {
      const un = unbeaten(s);
      const seats = s.names.map((name, j) => ({
        name, n: s.hands[j].length, out: s.out[j],
        on: (j === s.def && un > 0 && !s.taking) || (j === s.att && !s.table.length),
        tag: s.out[j] ? "вышел ✓" : j === s.def ? (s.taking ? "берёт" : "отбивается") : j === s.att ? "ходит" : s.passed.includes(j) ? "пас" : "",
      }));
      const hand = sortHand(s, s.hands[i]);
      const ok = s.over ? [] : hand.filter((c) => (i === s.def ? !s.taking && target(s, c) >= 0 : canThrow(s, i, c))).map((c) => c.id);
      let msg, btns = [];
      if (s.out[i]) msg = "Ты вышел из игры ✓ Смотри, кто станет дураком";
      else if (i === s.def) {
        if (s.taking) msg = "Ты берёшь карты — ждём, что подкинут";
        else if (un) { msg = "Отбивайся! Нажми свою карту (или сначала карту на столе)"; btns.push({ id: "take", label: "Беру" }); }
        else msg = s.table.length ? "Отбился — ждём, подкинут ли ещё" : `Под тебя ходит ${s.names[s.att]}`;
      } else if (!s.table.length) msg = i === s.att ? "Твой ход — положи любую карту" : `Ходит ${s.names[s.att]}`;
      else {
        const can = ok.length > 0;
        msg = can ? "Можно подкинуть карту такого же достоинства" : "Ждём…";
        if (!s.passed.includes(i) && can) btns.push({ id: "pass", label: !un && !s.taking ? "Бито" : "Пас", hot: !un });
      }
      return {
        me: i, seats, hand, ok, msg, btns, dim: !ok.length,
        center: { trumpCard: s.deck.length ? s.trumpCard : null, trump: s.trump, deck: s.deck.length, table: s.table, iDef: i === s.def && !s.taking, log: s.log },
      };
    },
  };

  Arcade.cardGame({
    id: "durak", name: "Дурак", emoji: "🃏", color: "#ff9a3d", min: 2, max: 6, logic, scoreIcon: "🂠",
    desc: "Подкидной дурак на 2–6 игроков",
    how: "Ходящий кладёт карту, ты отбиваешься старшей картой той же масти или козырем. Не можешь — «Беру». Подкидывать можно карты того же достоинства, что уже на столе. Кто последним остался с картами — дурак.",
    tips: ["Козыри береги на конец — когда колода кончится, они решают всё.", "Подкидывай мелкие карты, а не козыри.", "Если отбиваться слишком дорого — иногда выгоднее взять.", "Следи, какие козыри уже вышли."],
    loseTitle: "Ты — дурак 🤡",
    cardInfo: () => "2–6 игроков · по сети",
    center(v, el, ui, rerender) {
      const c = v.center;
      const deck = c.deck
        ? `<div class="du-deck">${c.trumpCard ? cardHtml(c.trumpCard, std, "du-trump") : ""}${c.deck > 1 ? backHtml("du-back") : ""}<span>${c.deck}</span></div>`
        : `<div class="du-deck empty"><span class="du-suit ${c.trump === "♥" || c.trump === "♦" ? "red" : ""}">${c.trump}</span><span>козырь</span></div>`;
      const table = c.table.map((p, t) => `<div class="du-pair${c.iDef && !p.d ? " can" : ""}${ui.target === t ? " sel" : ""}" data-t="${t}">${cardHtml(p.a, std)}${p.d ? cardHtml(p.d, std, "du-def") : ""}</div>`).join("");
      el.innerHTML = `<div class="du-top">${deck}<div class="du-log">${esc(c.log || "")}</div></div><div class="du-table">${table || '<p class="du-empty">стол пуст</p>'}</div>`;
      // Отбивающийся может выбрать, какую карту на столе бить
      el.querySelectorAll(".du-pair.can").forEach((p) => p.addEventListener("click", () => { const t = +p.dataset.t; ui.target = ui.target === t ? undefined : t; rerender(); }));
    },
  });
})();
