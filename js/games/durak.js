/* =====================================================================
   ДУРАК — 2–6 игроков, против ботов или по сети.
   Правила выбираются перед игрой:
     колода 24 / 36 / 52 карты; подкидной или переводной;
     подкидывают все или только соседи; честная игра или «шулер»;
     сложность ботов.
   Ходящий кладёт карту, отбивающийся бьёт старшей той же масти или козырем.
   Подкидывать можно карты того же достоинства, что уже на столе.
   В переводном можно перевести атаку картой того же достоинства на следующего.
   В «шулере» можно класть любую карту — но если заметят и поймают,
   жулик забирает все карты со стола. Кто остался с картами последним — дурак.
   ===================================================================== */
(() => {
  const { shuffle, cardHtml, backHtml, std, esc } = Arcade.cards;
  const SUITS = ["♠", "♥", "♣", "♦"];
  const ALL_RANKS = ["2", "3", "4", "5", "6", "7", "8", "9", "10", "В", "Д", "К", "Т"];
  const DECKS = { 24: 7, 36: 4, 52: 0 }; // с какого достоинства начинается колода
  const MAXP = { 24: 4, 36: 6, 52: 6 };
  const LVL = { easy: { catchP: 0.3, cheatP: 0.12 }, normal: { catchP: 0.55, cheatP: 0.22 }, hard: { catchP: 0.8, cheatP: 0.3 } };

  /* ---------- Помощники ---------- */
  const next = (s, i) => { for (let k = 1; k <= s.n; k++) { const j = (i + k) % s.n; if (!s.out[j]) return j; } return i; };
  const prevP = (s, i) => { for (let k = 1; k <= s.n; k++) { const j = (i - k + s.n) % s.n; if (!s.out[j]) return j; } return i; };
  const beats = (s, a, d) => (d.s === a.s && d.v > a.v) || (d.s === s.trump && a.s !== s.trump);
  const unbeaten = (s) => s.table.filter((p) => !p.d).length;
  const ranksOn = (s) => new Set(s.table.flatMap((p) => (p.d ? [p.a.r, p.d.r] : [p.a.r])));
  const active = (s) => s.out.map((o, i) => (o ? -1 : i)).filter((i) => i >= 0);
  const cap = (s) => (s.firstBout ? 5 : 6); // в первом отбое — не больше 5 карт
  const cost = (s, c) => c.v + (c.s === s.trump ? 20 : 0);
  // Кому сейчас можно подкидывать
  const mayThrow = (s, i) => i !== s.def && !s.out[i] && (s.opts.who === "all" || i === s.att || i === next(s, s.def));
  // Есть ли место на столе для ещё одной карты
  const room = (s, i) => s.table.length > 0 && mayThrow(s, i) && s.table.length < s.limit && unbeaten(s) + 1 <= s.hands[s.def].length;
  function legalThrow(s, i, c) {
    if (!s.table.length) return i === s.att && !s.out[i];
    return room(s, i) && ranksOn(s).has(c.r);
  }
  function target(s, c, t) {
    if (t != null && s.table[t] && !s.table[t].d && beats(s, s.table[t].a, c)) return t;
    return s.table.findIndex((p) => !p.d && beats(s, p.a, c));
  }
  // Перевод: ни одна карта не побита, все атакующие одного достоинства, у следующего хватает карт
  function canTransfer(s, i, c) {
    if (s.opts.kind !== "perevod" || i !== s.def || s.taking || !s.table.length) return false;
    if (s.table.some((p) => p.d || p.a.r !== c.r)) return false;
    const nd = next(s, s.def);
    return nd !== s.def && s.hands[nd].length >= s.table.length + 1 && s.table.length + 1 <= cap(s);
  }
  function endCheck(s) {
    if (!s.table.length) return null;
    const others = active(s).filter((j) => j !== s.def);
    const allPassed = others.every((j) => s.passed.includes(j) || !s.hands[j].some((c) => legalThrow(s, j, c)));
    if (s.taking && allPassed) return "take";
    if (!s.taking && !unbeaten(s) && allPassed) return "bito";
    return null;
  }
  const fx = (s, actor, sink) => { s.fx = { n: (s.fx ? s.fx.n : 0) + 1, actor, sink }; };

  // Конец отбоя: e = take | bito | caughtDef | caughtAtt
  function endBout(s, e, cheater) {
    const cards = s.table.flatMap((p) => (p.d ? [p.a, p.d] : [p.a]));
    const oldDef = s.def;
    if (e === "take") { s.hands[s.def].push(...cards); fx(s, null, s.def); }
    else if (e === "bito") { s.bito += cards.length; fx(s, null, "bito"); }
    else { s.hands[cheater].push(...cards); fx(s, null, cheater); }
    s.table = []; s.passed = []; s.taking = false; s.falseCatch = []; s.firstBout = false; s.bout++;
    // Добор: сначала ходивший, потом остальные по кругу, отбивавшийся — последним
    const order = [];
    for (let k = 0; k < s.n; k++) { const j = (s.att + k) % s.n; if (!s.out[j] && j !== oldDef) order.push(j); }
    order.push(oldDef);
    order.forEach((p) => { while (s.hands[p].length < 6 && s.deck.length) s.hands[p].push(s.deck.pop()); });
    // Кто без карт и колода пуста — вышел
    for (let i = 0; i < s.n; i++) if (!s.out[i] && !s.hands[i].length && !s.deck.length) { s.out[i] = true; s.places.push(i); }
    const left = active(s);
    if (left.length <= 1) { s.over = { loser: left.length ? left[0] : null }; return; }
    // Взял (или пойман, отбиваясь) — пропускает ход; отбился — ходит сам
    const skip = e === "take" || (e === "caughtDef");
    const na = skip || s.out[oldDef] ? next(s, oldDef) : oldDef;
    s.att = na;
    s.def = next(s, na);
    s.limit = Math.min(cap(s), s.hands[s.def].length);
    if (e === "take") s.log = `${s.names[oldDef]} забрал карты`;
    else if (e === "bito") s.log = "Бито! ✋";
  }
  const sortHand = (s, h) => [...h].sort((a, b) => (a.s === s.trump) - (b.s === s.trump) || SUITS.indexOf(a.s) - SUITS.indexOf(b.s) || a.v - b.v);
  // «Настроение» бота жульничать в этом отбое — одно на весь отбой, чтобы не пробовать каждую секунду
  const mood = (s, i, p) => ((s.bout * 7919 + i * 104729 + s.seed) % 1000) / 1000 < p;

  const logic = {
    setup(names, opts = {}, prev = null) {
      opts = { deck: 36, kind: "podkid", who: "all", cheat: "off", lvl: "normal", ...opts };
      const n = names.length, deck = [], from = DECKS[opts.deck] ?? 4;
      SUITS.forEach((su) => ALL_RANKS.slice(from).forEach((r, v) => deck.push({ id: r + su, r, s: su, v })));
      shuffle(deck);
      const trumpCard = deck[0], trump = trumpCard.s; // нижняя карта колоды — козырь
      const hands = names.map(() => []);
      for (let k = 0; k < 6; k++) for (let i = 0; i < n; i++) hands[i].push(deck.pop());
      const s = {
        n, names, opts, hands, deck, trump, trumpCard, out: Array(n).fill(false), places: [], table: [], passed: [], taking: false,
        att: 0, def: 0, limit: 5, log: "", over: null, bito: 0, bout: 0, firstBout: true, falseCatch: [], seen: {}, fx: { n: 0 },
        seed: (Math.random() * 1e6) | 0, rc: ALL_RANKS.length - from,
      };
      // Первый ход: «под дурака» прошлой партии, иначе — у кого младший козырь
      if (prev && prev.loser != null && prev.names && prev.names.join() === names.join()) {
        s.def = prev.loser; s.att = prevP(s, prev.loser);
        s.log = `Ходят под прошлого дурака — ${names[s.def]} 🤡`;
      } else {
        let best = 99;
        hands.forEach((h, i) => h.forEach((c) => { if (c.s === trump && c.v < best) { best = c.v; s.att = i; } }));
        s.def = next(s, s.att);
        s.log = best < 99 ? `${names[s.att]}: младший козырь — ходит первым` : `${names[s.att]} ходит первым`;
      }
      s.limit = Math.min(cap(s), hands[s.def].length);
      return s;
    },
    act(s, i, a) {
      if (s.over || s.out[i]) return false;
      const cheat = s.opts.cheat === "on";
      if (a.k === "play") {
        const h = s.hands[i], ci = h.findIndex((c) => c.id === a.id);
        if (ci < 0) return false;
        const c = h[ci];
        if (i === s.def) {
          if (s.taking || !unbeaten(s)) return false;
          // Перевод (если попросили или если побить нечем)
          const t = target(s, c, a.target);
          if (canTransfer(s, i, c) && (a.transfer || (t < 0 && !a.beat))) {
            h.splice(ci, 1);
            s.table.push({ a: c, d: null, wa: i });
            s.att = s.def; s.def = next(s, s.def); s.passed = [];
            s.limit = Math.min(cap(s), s.hands[s.def].length);
            s.log = `${s.names[i]} переводит ${c.r}${c.s} → ${s.names[s.def]}`;
            fx(s, i);
            return true;
          }
          let tt = t, bad = false;
          if (tt < 0) {
            if (!cheat) return false;
            // Шулер: кладём неправильную карту на выбранную (или первую) небитую
            tt = a.target != null && s.table[a.target] && !s.table[a.target].d ? a.target : s.table.findIndex((p) => !p.d);
            bad = true;
          }
          s.table[tt].d = c; s.table[tt].wd = i; s.table[tt].cd = bad;
          h.splice(ci, 1); s.passed = [];
          s.log = `${s.names[i]} бьёт ${s.table[tt].a.r}${s.table[tt].a.s} картой ${c.r}${c.s}`;
          fx(s, i);
          return true;
        }
        let bad = false;
        if (!legalThrow(s, i, c)) {
          if (!cheat || !room(s, i)) return false;
          bad = true; // шулер: подкинул не то достоинство
        }
        h.splice(ci, 1);
        s.table.push({ a: c, d: null, wa: i, ca: bad });
        s.passed = [];
        s.log = `${s.names[i]} ${s.table.length === 1 ? "ходит" : "подкидывает"} ${c.r}${c.s}`;
        fx(s, i);
        return true;
      }
      if (a.k === "take") {
        if (i !== s.def || s.taking || !unbeaten(s)) return false;
        s.taking = true; s.passed = [];
        s.log = `${s.names[i]} берёт — можно подкинуть`;
        fx(s, i);
        return true;
      }
      if (a.k === "pass") {
        if (i === s.def || !s.table.length || s.passed.includes(i)) return false;
        s.passed.push(i);
        return true;
      }
      if (a.k === "catch") {
        // Поймать шулера: показать на подозрительную карту на столе
        if (!cheat || !s.table.length || s.falseCatch.includes(i)) return false;
        const p = s.table[a.t];
        if (!p) return false;
        const w = a.w === "d" ? "d" : "a", who = w === "d" ? p.wd : p.wa, bad = w === "d" ? p.cd : p.ca;
        if (who == null || who === i || (w === "d" && !p.d)) return false;
        if (bad) {
          s.log = `🕵️ ${s.names[i]} поймал ${s.names[who]} на жульничестве! ${s.names[who]} забирает карты`;
          endBout(s, who === s.def ? "caughtDef" : "caughtAtt", who);
        } else {
          s.falseCatch.push(i);
          s.log = `${s.names[i]} ошибся — карта честная 🙂`;
          fx(s, null);
        }
        return true;
      }
      return false;
    },
    auto(s) {
      if (s.over) return null;
      const e = endCheck(s);
      if (e) return { delay: s.opts.cheat === "on" ? 3200 : 1100, run: () => endBout(s, e) };
      // Отбивающийся всё сделал, а кто-то думает над подкидыванием — через 10 с считаем, что пас
      if (s.table.length && (s.taking || !unbeaten(s))) {
        const bout = s.bout, len = s.table.length;
        return { delay: 10000, run: () => { if (s.bout === bout && s.table.length === len) active(s).forEach((j) => { if (j !== s.def && !s.passed.includes(j)) s.passed.push(j); }); } };
      }
      return null;
    },
    bot(s, i, o = {}) {
      if (s.over || s.out[i]) return null;
      const lv = LVL[s.opts.lvl] || LVL.normal, cheat = s.opts.cheat === "on" && !o.hint;
      const h = s.hands[i], C = (c) => cost(s, c), easy = s.opts.lvl === "easy" && !o.hint, hard = s.opts.lvl === "hard" || o.hint;
      const say = (a, text) => (o.hint ? { ...a, text } : a);
      // Шулер: заметить чужое жульничество (каждую карту бот «рассматривает» один раз)
      if (cheat && s.table.length && !s.falseCatch.includes(i)) {
        for (let t = 0; t < s.table.length; t++) {
          const p = s.table[t];
          for (const w of ["a", "d"]) {
            const who = w === "a" ? p.wa : p.wd, bad = w === "a" ? p.ca : p.cd;
            if (who == null || who === i || (w === "d" && !p.d)) continue;
            const key = `${s.bout}:${t}:${w}:${i}`;
            if (s.seen[key]) continue;
            s.seen[key] = 1;
            if (bad && Math.random() < lv.catchP) return { k: "catch", t, w };
          }
        }
      }
      if (i === s.def) {
        if (s.taking || !unbeaten(s)) return null;
        // Перевод — дешёвой некозырной картой
        const tr = h.filter((c) => canTransfer(s, i, c)).sort((a, b) => C(a) - C(b));
        if (tr.length && (tr[0].s !== s.trump || !s.deck.length) && (!easy || Math.random() < 0.5)) return say({ k: "play", id: tr[0].id, transfer: true }, "Переведи атаку этой картой");
        const t = s.table.findIndex((p) => !p.d);
        const opts = h.filter((c) => beats(s, s.table[t].a, c)).sort((a, b) => C(a) - C(b));
        if (!opts.length) {
          if (cheat && mood(s, i, lv.cheatP)) {
            const fake = [...h].sort((a, b) => C(a) - C(b))[0];
            if (fake) return { k: "play", id: fake.id, target: t };
          }
          return say({ k: "take" }, "Побить нечем — бери");
        }
        const best = opts[0];
        // Жалко старший козырь, пока колода большая — лучше взять
        const pricey = best.s === s.trump && best.v >= s.rc - (hard ? 2 : 3) && s.deck.length > (hard ? 8 : 12);
        if (pricey && s.table.length <= 2 && !o.hint) return { k: "take" };
        if (easy && s.deck.length > 6 && Math.random() < 0.15) return { k: "take" };
        return say({ k: "play", id: best.id, target: t }, `Побей ${s.table[t].a.r}${s.table[t].a.s} этой картой`);
      }
      if (!s.table.length) {
        if (i !== s.att) return null;
        let pool = h.filter((c) => c.s !== s.trump);
        if (!pool.length) pool = h;
        pool = [...pool].sort((a, b) => C(a) - C(b));
        let c = pool[0];
        // Сильный бот ходит парой (чтобы потом подкинуть) и в конце давит старшими
        if (hard) {
          const pair = pool.find((x) => h.filter((y) => y.r === x.r).length > 1 && x.s !== s.trump);
          if (pair && C(pair) - C(c) <= 3) c = pair;
          const nd = next(s, i);
          if (!s.deck.length && s.hands[nd].length <= 2) c = [...h].sort((a, b) => C(b) - C(a))[0];
        }
        if (easy) c = pool[(Math.random() * Math.min(3, pool.length)) | 0];
        return c ? say({ k: "play", id: c.id }, "Ходи с самой дешёвой карты") : null;
      }
      if (s.passed.includes(i)) return null;
      const th = h.filter((c) => legalThrow(s, i, c)).sort((a, b) => C(a) - C(b));
      const pick = th.find((c) => c.s !== s.trump || !s.deck.length || (hard && s.deck.length < 4));
      if (pick && (!easy || Math.random() < 0.7)) return say({ k: "play", id: pick.id }, "Подкинь эту карту");
      if (cheat && !s.deck.length && room(s, i) && mood(s, i, lv.cheatP / 2)) {
        const fake = [...h].filter((c) => !ranksOn(s).has(c.r)).sort((a, b) => C(a) - C(b))[0];
        if (fake) return { k: "play", id: fake.id };
      }
      return say({ k: "pass" }, unbeaten(s) || s.taking ? "Подкинуть нечего — пас" : "Подкинуть нечего — бито");
    },
    over(s) {
      if (!s.over) return null;
      const L = s.over.loser;
      const winners = L == null ? [] : [...Array(s.n).keys()].filter((i) => i !== L);
      const places = s.places.map((j, k) => `${k + 1}. ${s.names[j]}`).join(" · ");
      return {
        winners, losers: L == null ? [] : [L], title: L == null ? "Ничья 🤝" : "",
        text: (L == null ? "Последние вышли одновременно — ничья!" : `Дурак — ${s.names[L]} 🤡`) + (places ? `\nВышли: ${places}` : ""),
      };
    },
    view(s, i) {
      const un = unbeaten(s), cheat = s.opts.cheat === "on", iDef = i === s.def;
      const seats = s.names.map((name, j) => {
        const canAct = !s.over && !s.out[j] && ((j === s.def && un > 0 && !s.taking) || (j === s.att && !s.table.length)
          || (j !== s.def && s.table.length && (s.taking || !un) && !s.passed.includes(j) && s.hands[j].some((c) => legalThrow(s, j, c))));
        return {
          name, n: s.hands[j].length, out: s.out[j], on: canAct,
          tag: s.out[j] ? `вышел ${s.places.indexOf(j) + 1}-м` : j === s.def ? (s.taking ? "берёт" : "отбивается") : j === s.att ? "ходит" : s.passed.includes(j) ? "пас" : "",
        };
      });
      const hand = sortHand(s, s.hands[i]);
      const ok = s.over || s.out[i] ? [] : hand.filter((c) => (iDef ? !s.taking && un > 0 && (target(s, c) >= 0 || canTransfer(s, i, c)) : legalThrow(s, i, c))).map((c) => c.id);
      // «Шулер»: можно класть любую карту, когда есть куда
      const free = cheat && !s.over && !s.out[i] && (iDef ? !s.taking && un > 0 : s.table.length ? room(s, i) : i === s.att);
      // Карта, которой можно и побить, и перевести, — спросим
      const ask = {};
      if (iDef) hand.forEach((c) => { if (canTransfer(s, i, c) && target(s, c) >= 0) ask[c.id] = [{ label: "🛡 Побить", a: { beat: true } }, { label: "↪ Перевести", a: { transfer: true } }]; });
      let msg, btns = [];
      if (s.out[i]) msg = "Ты вышел ✓ Смотри, кто станет дураком";
      else if (iDef) {
        if (s.taking) msg = "Ты берёшь — ждём, что подкинут";
        else if (un) {
          msg = s.opts.kind === "perevod" && hand.some((c) => canTransfer(s, i, c)) ? "Отбивайся или переведи картой того же достоинства" : "Отбивайся: тяни карту на карту соперника (или просто нажми)";
          btns.push({ id: "take", label: "Беру" });
        } else msg = s.table.length ? "Отбился! Ждём, подкинут ли ещё" : `Под тебя ходит ${s.names[s.att]}`;
      } else if (!s.table.length) msg = i === s.att ? "Твой ход — положи любую карту" : `Ходит ${s.names[s.att]}`;
      else {
        const can = ok.length > 0 || free;
        msg = s.taking ? (can ? "Соперник берёт — подкинь ему ещё!" : `${s.names[s.def]} берёт`) : can ? "Можно подкинуть карту такого же достоинства" : un ? `${s.names[s.def]} отбивается…` : "Ждём…";
        if (!s.passed.includes(i) && mayThrow(s, i) && (ok.length || (!un && !s.taking && i === s.att) || s.taking)) btns.push({ id: "pass", label: !un && !s.taking ? "Бито" : "Пас", hot: !un && !s.taking });
      }
      if (cheat && s.table.length && !s.out[i] && !s.falseCatch.includes(i) && s.table.some((p) => (p.wa !== i) || (p.d && p.wd !== i))) btns.push({ id: "catch", label: "🕵️ Поймать", toggle: true });
      const hintA = !s.over && !s.out[i] && (ok.length || btns.length) ? logic.bot(s, i, { hint: true }) : null;
      return {
        me: i, seats, hand, ok, msg, btns, dim: !ok.length && !free, free, ask, askTitle: "Побить или перевести?",
        hint: hintA && (hintA.id || hintA.k === "take" || hintA.k === "pass") ? hintA : null,
        fx: s.fx,
        center: {
          trumpCard: s.deck.length ? s.trumpCard : null, trump: s.trump, deck: s.deck.length, bito: s.bito,
          table: s.table.map((p) => ({ a: p.a, d: p.d, wa: p.wa, wd: p.wd })), iDef: iDef && !s.taking, log: s.log, me: i, cheat,
        },
      };
    },
  };

  const LABELS = { deck: { 24: "24", 36: "36", 52: "52" }, kind: { podkid: "подкидной", perevod: "переводной" }, who: { all: "подкидывают все", near: "только соседи" }, cheat: { off: "честно", on: "шулер" } };

  Arcade.cardGame({
    id: "durak", name: "Дурак", emoji: "🃏", color: "#ff9a3d", min: 2, max: 6, logic, scoreIcon: "🂠", hintable: true,
    desc: "Подкидной и переводной, 24/36/52 карты, шулер",
    how: "Ходящий кладёт карту, ты отбиваешься старшей той же масти или козырем — нажми карту или перетащи её на карту соперника. Не можешь — «Беру». Подкидывать можно карты того же достоинства, что уже на столе. В переводном — положи карту того же достоинства, и отбиваться будет следующий. В «шулере» можно жульничать, но если поймают (🕵️) — заберёшь все карты со стола. Кто последним остался с картами — дурак.",
    tips: ["Козыри береги на конец — когда колода кончится, они решают всё.", "Подкидывай мелкие карты, а не козыри.", "Иногда выгоднее взять, чем отдавать старший козырь.", "В переводном держи пары одинаковых карт — ими удобно переводить.", "В шулере следи за столом: неправильную карту можно поймать до «Бито».", "💡 — подсказка, если не знаешь, как сходить."],
    loseTitle: "Ты — дурак 🤡",
    tallyLabel: "Дураки",
    cardInfo: () => "24/36/52 · переводной · шулер · по сети",
    options: [
      { id: "deck", label: "Колода", def: 36, choices: [{ v: 24, label: "24 карты" }, { v: 36, label: "36 карт" }, { v: 52, label: "52 карты" }] },
      { id: "kind", label: "Вид", def: "podkid", choices: [{ v: "podkid", label: "Подкидной" }, { v: "perevod", label: "Переводной" }] },
      { id: "who", label: "Кто подкидывает", def: "all", choices: [{ v: "all", label: "Все" }, { v: "near", label: "Соседи" }] },
      { id: "cheat", label: "Шулер", def: "off", choices: [{ v: "off", label: "Честно" }, { v: "on", label: "🕵️ С шулерами" }] },
      { id: "lvl", label: "Боты", def: "normal", choices: [{ v: "easy", label: "Лёгкие" }, { v: "normal", label: "Обычные" }, { v: "hard", label: "Сильные" }] },
    ],
    maxFor: (o) => MAXP[o.deck] || 6,
    optSummary: (o) => `${LABELS.deck[o.deck]} карт · ${LABELS.kind[o.kind]} · ${LABELS.who[o.who]} · ${LABELS.cheat[o.cheat]}`,
    optNote: (o) => [
      o.deck === 24 ? "24 карты (с девятки) — до 4 игроков, быстрая партия." : o.deck === 52 ? "52 карты (с двойки) — долгая партия, хватит на шестерых." : "",
      o.kind === "perevod" ? "Переводной: пока ни одна карта не побита, положи карту того же достоинства — и отбиваться будет следующий." : "",
      o.who === "near" ? "Подкидывают только соседи отбивающегося." : "",
      o.cheat === "on" ? "Шулер: можно класть любую карту. Заметил обман — жми 🕵️ «Поймать» и выбери карту на столе. Пойманный забирает всё со стола." : "",
    ].filter(Boolean).join(" "),
    center(v, el, ui, rerender, act) {
      const c = v.center, red = c.trump === "♥" || c.trump === "♦";
      const deck = c.deck
        ? `<div class="du-deck cg-src">${c.trumpCard ? cardHtml(c.trumpCard, std, "du-trump") : ""}${c.deck > 1 ? backHtml("du-back") : ""}<span class="du-cnt">${c.deck}</span></div>`
        : `<div class="du-deck empty cg-src"><span class="du-suit ${red ? "red" : ""}">${c.trump}</span><span>козырь</span></div>`;
      const bito = `<div class="du-bito cg-bito">${c.bito ? Array.from({ length: Math.min(5, Math.ceil(c.bito / 4)) }, (_, k) => backHtml(`du-b${k}`)).join("") + `<span class="du-cnt">${c.bito}</span>` : '<span class="du-empty">бито</span>'}</div>`;
      const catching = ui.mode === "catch";
      const table = c.table.map((p, t) => {
        const canDrop = c.iDef && !p.d;
        const ca = catching && p.wa !== c.me ? " catch" : "", cd = catching && p.d && p.wd !== c.me ? " catch" : "";
        return `<div class="du-pair${canDrop ? " can" : ""}${ui.target === t ? " sel" : ""}" data-t="${t}"${canDrop ? ` data-drop="${t}"` : ""}>${cardHtml(p.a, std, "du-att" + ca).replace("<div ", `<div data-w="a" `)}${p.d ? cardHtml(p.d, std, "du-def" + cd).replace("<div ", `<div data-w="d" `) : ""}</div>`;
      }).join("");
      el.innerHTML = `<div class="du-top">${deck}<div class="du-log">${esc(c.log || "")}</div>${bito}</div>
        <div class="du-table${catching ? " catching" : ""}">${table || '<p class="du-empty">стол пуст</p>'}</div>
        <div class="du-trumpline">козырь <b class="${red ? "red" : ""}">${c.trump}</b>${c.cheat ? " · 🕵️ шулер" : ""}</div>`;
      // Отбивающийся может выбрать, какую карту бить (тапом по карте на столе)
      el.querySelectorAll(".du-pair.can").forEach((p) => p.addEventListener("click", () => {
        if (catching) return;
        const t = +p.dataset.t; ui.target = ui.target === t ? undefined : t; rerender();
      }));
      // Ловим шулера: тап по подозрительной карте
      if (catching) el.querySelectorAll(".cg-card.catch").forEach((cd) => cd.addEventListener("click", (e) => {
        e.stopPropagation();
        ui.mode = null;
        act({ k: "catch", t: +cd.closest(".du-pair").dataset.t, w: cd.dataset.w });
      }));
    },
  });
})();
