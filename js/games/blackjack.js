/* =====================================================================
   БЛЭКДЖЕК (21) — до 6 игроков против дилера.
   У каждого 500 фишек и 8 раздач. Ставка → две карты → «Ещё» или «Хватит».
   Перебор (больше 21) — ставка сгорает. Дилер добирает до 17.
   Блэкджек (туз + десятка с раздачи) платит 3 к 2. Побеждает, у кого больше фишек.
   ===================================================================== */
(() => {
  const { shuffle, cardHtml, backHtml, std, esc } = Arcade.cards;
  const SUITS = ["♠", "♥", "♦", "♣"];
  const RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];
  const ROUNDS = 8, START = 500, BETS = [10, 25, 50, 100];

  function newShoe() {
    const d = [];
    for (let k = 0; k < 2; k++) SUITS.forEach((s) => RANKS.forEach((r, v) => d.push({ id: r + s + k, r, s, v })));
    return shuffle(d);
  }
  function total(cards) {
    let t = 0, aces = 0;
    cards.forEach((c) => { if (c.r === "A") { aces++; t += 11; } else t += c.v >= 8 ? 10 : c.v + 2; });
    while (t > 21 && aces) { t -= 10; aces--; }
    return t;
  }
  const isBJ = (h) => h.length === 2 && total(h) === 21;
  const inRound = (s, i) => s.bets[i] > 0;

  function deal(s) {
    if (s.shoe.length < 40) s.shoe = newShoe();
    s.dealer = [s.shoe.pop(), s.shoe.pop()];
    for (let i = 0; i < s.n; i++) {
      s.hands[i] = [];
      s.done[i] = !inRound(s, i);
      if (inRound(s, i)) { s.hands[i] = [s.shoe.pop(), s.shoe.pop()]; if (total(s.hands[i]) === 21) s.done[i] = true; }
    }
    s.phase = "play";
    s.turn = -1;
    advance(s);
  }
  function advance(s) {
    for (let k = s.turn + 1; k < s.n; k++) if (!s.done[k]) { s.turn = k; return; }
    s.turn = -1;
    s.phase = "dealer";
    s.log = "Дилер открывает карту";
  }
  function settle(s) {
    const dv = total(s.dealer), dbj = isBJ(s.dealer);
    for (let i = 0; i < s.n; i++) {
      if (!inRound(s, i)) { s.res[i] = ""; continue; }
      const h = s.hands[i], pv = total(h), b = s.bets[i];
      let pay = 0;
      if (pv > 21) pay = 0;
      else if (isBJ(h) && !dbj) pay = Math.floor(b * 2.5);
      else if (dbj && !isBJ(h)) pay = 0;
      else if (dv > 21 || pv > dv) pay = b * 2;
      else if (pv === dv) pay = b;
      s.chips[i] += pay;
      s.res[i] = pay > b ? `+${pay - b}` : pay === b ? "ничья" : `−${b}`;
    }
    s.phase = "result";
    s.log = dv > 21 ? `У дилера перебор (${dv})!` : `У дилера ${dv}${dbj ? " — блэкджек" : ""}`;
  }
  function nextRound(s) {
    s.round++;
    const alive = s.chips.some((c) => c > 0);
    if (s.round > ROUNDS || !alive) { s.over = true; return; }
    s.bets = Array(s.n).fill(0);
    s.hands = s.hands.map(() => []);
    s.res = Array(s.n).fill("");
    s.dealer = [];
    s.phase = "bet";
    s.log = `Раздача ${s.round} из ${ROUNDS} — делайте ставки`;
  }

  const logic = {
    setup(names) {
      const n = names.length;
      return {
        n, names, chips: Array(n).fill(START), bets: Array(n).fill(0), hands: names.map(() => []), done: Array(n).fill(false),
        res: Array(n).fill(""), dealer: [], phase: "bet", turn: -1, shoe: newShoe(), round: 1, over: false,
        log: `Раздача 1 из ${ROUNDS} — делайте ставки`,
      };
    },
    act(s, i, a) {
      if (s.over) return false;
      if (a.k === "bet") {
        if (s.phase !== "bet" || s.bets[i] || s.chips[i] <= 0) return false;
        const amt = a.v === "all" ? s.chips[i] : Math.min(+a.v || 10, s.chips[i]);
        s.chips[i] -= amt; s.bets[i] = amt;
        // Все, у кого есть фишки, поставили — раздаём
        if (s.chips.every((c, j) => s.bets[j] > 0 || c <= 0)) deal(s);
        return true;
      }
      if (s.phase !== "play" || s.turn !== i) return false;
      const h = s.hands[i];
      if (a.k === "hit") {
        h.push(s.shoe.pop());
        const t = total(h);
        if (t >= 21) { s.done[i] = true; if (t > 21) s.log = `${s.names[i]}: перебор!`; advance(s); }
        return true;
      }
      if (a.k === "stand") { s.done[i] = true; advance(s); return true; }
      if (a.k === "double") {
        if (h.length !== 2 || s.chips[i] < s.bets[i]) return false;
        s.chips[i] -= s.bets[i]; s.bets[i] *= 2;
        h.push(s.shoe.pop());
        s.done[i] = true;
        advance(s);
        return true;
      }
      return false;
    },
    auto(s) {
      if (s.over) return null;
      if (s.phase === "dealer") {
        const anyAlive = s.hands.some((h, i) => inRound(s, i) && total(h) <= 21);
        if (anyAlive && total(s.dealer) < 17) return { delay: 850, run: () => { s.dealer.push(s.shoe.pop()); } };
        return { delay: 900, run: () => settle(s) };
      }
      if (s.phase === "result") return { delay: 3600, run: () => nextRound(s) };
      return null;
    },
    bot(s, i) {
      if (s.over) return null;
      if (s.phase === "bet") {
        if (s.bets[i] || s.chips[i] <= 0) return null;
        const pick = BETS[(Math.random() * 3) | 0];
        return { k: "bet", v: Math.min(pick, s.chips[i]) };
      }
      if (s.phase !== "play" || s.turn !== i) return null;
      // Простая «базовая стратегия»
      const t = total(s.hands[i]), up = total([s.dealer[0]]);
      if ((t === 10 || t === 11) && s.hands[i].length === 2 && up < 10 && s.chips[i] >= s.bets[i]) return { k: "double" };
      if (t < 12) return { k: "hit" };
      if (t < 17 && up >= 7) return { k: "hit" };
      if (t === 12 && up <= 3) return { k: "hit" };
      return { k: "stand" };
    },
    over(s) {
      if (!s.over) return null;
      const max = Math.max(...s.chips);
      const order = [...Array(s.n).keys()].sort((a, b) => s.chips[b] - s.chips[a]);
      return { winners: order.filter((i) => s.chips[i] === max), losers: [], text: "Фишки: " + order.map((i) => `${s.names[i]} ${s.chips[i]}`).join(" · ") };
    },
    view(s, i) {
      const showAll = s.phase === "dealer" || s.phase === "result";
      const seats = s.names.map((name, j) => {
        const h = s.hands[j], t = h.length ? total(h) : 0;
        let tag = "";
        if (s.phase === "bet") tag = s.chips[j] <= 0 && !s.bets[j] ? "без фишек" : s.bets[j] ? `ставка ${s.bets[j]}` : "думает…";
        else if (inRound(s, j)) tag = (isBJ(h) ? "блэкджек!" : t > 21 ? `${t} перебор` : `${t}`) + (s.res[j] ? ` · ${s.res[j]}` : "");
        return {
          name, info: `💰 ${s.chips[j]}${s.bets[j] ? ` · ставка ${s.bets[j]}` : ""}`, tag, on: (s.phase === "play" && s.turn === j) || (s.phase === "bet" && !s.bets[j] && s.chips[j] > 0),
          out: s.phase !== "bet" && !inRound(s, j), sub: h.map((c) => c.r + c.s).join(" "),
        };
      });
      const h = s.hands[i], t = total(h);
      let msg = s.log, btns = [];
      if (s.phase === "bet" && !s.bets[i] && s.chips[i] > 0) {
        msg = `Твоя ставка? У тебя ${s.chips[i]} фишек`;
        BETS.filter((b) => b <= s.chips[i]).forEach((b) => btns.push({ id: "bet", v: b, label: String(b) }));
        btns.push({ id: "bet", v: "all", label: "Ва-банк", hot: false });
      } else if (s.phase === "bet") msg = s.chips[i] <= 0 && !s.bets[i] ? "Фишки кончились — смотри за остальными" : "Ждём ставки остальных…";
      else if (s.phase === "play" && s.turn === i) {
        msg = `У тебя ${t}. Ещё карту или хватит?`;
        btns.push({ id: "hit", label: "Ещё", hot: t < 17 }, { id: "stand", label: "Хватит", hot: t >= 17 });
        if (h.length === 2 && s.chips[i] >= s.bets[i]) btns.push({ id: "double", label: "Удвоить" });
      } else if (s.phase === "play") msg = inRound(s, i) ? (t > 21 ? `Перебор (${t}) 😬 Ждём остальных` : `У тебя ${t}. Ходит ${s.names[s.turn]}`) : `Ходит ${s.names[s.turn]}`;
      else if (s.phase === "result" && inRound(s, i)) msg = `${s.log}. Ты: ${s.res[i] === "ничья" ? "ничья" : s.res[i]}`;
      return {
        me: i, seats, hand: h, ok: [], msg, btns, dim: false, chips: s.chips[i],
        center: { dealer: s.dealer, hide: !showAll, dv: showAll ? total(s.dealer) : s.dealer.length ? total([s.dealer[0]]) : 0, round: s.round, total: t, res: s.res[i], bet: s.bets[i] },
      };
    },
  };

  Arcade.cardGame({
    id: "blackjack", name: "Блэкджек", emoji: "🎰", color: "#3dff9c", min: 1, max: 6, logic, scoreIcon: "💰",
    desc: "Набери 21 и обыграй дилера",
    how: "Сделай ставку, получи две карты. «Ещё» — взять карту, «Хватит» — остановиться. Больше 21 — перебор. Дилер берёт до 17. Картинки = 10, туз = 1 или 11. 8 раздач, побеждает самый богатый.",
    tips: ["При 17 и больше обычно лучше остановиться.", "Если у дилера открыта 2–6 — он часто перебирает: не рискуй.", "«Удвоить» выгодно при 10 или 11.", "Блэкджек с раздачи платит в полтора раза больше."],
    score: (v) => v.chips,
    cardInfo: () => "до 6 игроков · по сети",
    center(v, el) {
      const c = v.center;
      const dealer = c.dealer.map((card, k) => (k === 1 && c.hide ? backHtml() : cardHtml(card, std))).join("");
      el.innerHTML = `<div class="bj-dealer"><div class="bj-lbl">Дилер${c.dealer.length ? ` · ${c.dv}${c.hide ? " + ?" : ""}` : ""}</div><div class="bj-cards">${dealer || '<span class="du-empty">ждёт ставок</span>'}</div></div>
        <div class="bj-me">${c.bet ? `Ставка <b>${c.bet}</b>` : ""}${v.hand.length ? ` · у тебя <b>${c.total}</b>` : ""}${c.res ? ` · <b class="bj-res">${esc(c.res)}</b>` : ""}</div>
        <div class="bj-round">раздача ${Math.min(c.round, 8)} из 8</div>`;
    },
  });
})();
