/* =====================================================================
   ШАШКИ (русские, 8×8). Простые ходят вперёд, бьют вперёд и назад.
   Бить обязательно, за один ход — всю цепочку. Дамка «летает» по диагонали.
   Если простая дошла до конца во время боя — сразу бьёт дальше как дамка.
   Клетки: 1/2 — белая простая/дамка, 3/4 — чёрная простая/дамка.
   ===================================================================== */
(() => {
  const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  const side = (p) => (p <= 2 ? 0 : 1);
  const isKing = (p) => p === 2 || p === 4;
  const kingOf = (c) => (c ? 4 : 2);
  const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;

  // Все цепочки взятий для шашки на клетке sq (b — доска без самой шашки)
  function caps(b, sq, pc, me, taken, path, out) {
    const r = sq >> 3, c = sq & 7;
    let found = false;
    for (const [dr, dc] of DIAG) {
      if (!isKing(pc)) {
        const r1 = r + dr, c1 = c + dc, r2 = r + 2 * dr, c2 = c + 2 * dc;
        if (!inside(r2, c2)) continue;
        const mid = r1 * 8 + c1, to = r2 * 8 + c2;
        if (!b[mid] || side(b[mid]) === me || taken.includes(mid) || b[to]) continue;
        found = true;
        const promo = (me === 0 && r2 === 0) || (me === 1 && r2 === 7);
        taken.push(mid); path.push(to);
        if (!caps(b, to, promo ? kingOf(me) : pc, me, taken, path, out)) out.push({ path: path.slice(), caps: taken.slice() });
        taken.pop(); path.pop();
      } else {
        // Дамка: летит до первой фигуры; если это чужая и за ней пусто — бьёт
        let rr = r + dr, cc = c + dc, enemy = -1;
        while (inside(rr, cc)) {
          const i = rr * 8 + cc;
          if (b[i]) { if (side(b[i]) !== me && !taken.includes(i)) enemy = i; break; }
          rr += dr; cc += dc;
        }
        if (enemy < 0) continue;
        const lands = [];
        rr += dr; cc += dc;
        while (inside(rr, cc) && !b[rr * 8 + cc]) { lands.push(rr * 8 + cc); rr += dr; cc += dc; }
        if (!lands.length) continue;
        found = true;
        taken.push(enemy);
        // Если с какого-то поля можно бить дальше — обязаны встать именно туда
        const sub = lands.map((L) => { const o = []; path.push(L); const more = caps(b, L, pc, me, taken, path, o); path.pop(); return { L, more, o }; });
        const cont = sub.filter((x) => x.more);
        if (cont.length) cont.forEach((x) => out.push(...x.o));
        else sub.forEach((x) => out.push({ path: path.concat(x.L), caps: taken.slice() }));
        taken.pop();
      }
    }
    return found;
  }

  function allMoves(b, me) {
    const out = [];
    for (let sq = 0; sq < 64; sq++) {
      const pc = b[sq];
      if (!pc || side(pc) !== me) continue;
      b[sq] = 0;
      caps(b, sq, pc, me, [], [sq], out);
      b[sq] = pc;
    }
    if (out.length) return out;
    for (let sq = 0; sq < 64; sq++) {
      const pc = b[sq];
      if (!pc || side(pc) !== me) continue;
      const r = sq >> 3, c = sq & 7;
      for (const [dr, dc] of DIAG) {
        if (!isKing(pc)) {
          if ((me === 0 && dr > 0) || (me === 1 && dr < 0)) continue;
          if (inside(r + dr, c + dc) && !b[(r + dr) * 8 + c + dc]) out.push({ path: [sq, (r + dr) * 8 + c + dc], caps: [] });
        } else {
          for (let rr = r + dr, cc = c + dc; inside(rr, cc) && !b[rr * 8 + cc]; rr += dr, cc += dc) out.push({ path: [sq, rr * 8 + cc], caps: [] });
        }
      }
    }
    return out;
  }

  // Сделать ход на доске (возвращает новую доску)
  function apply(b, m) {
    const n = b.slice(), f = m.path[0], t = m.path[m.path.length - 1];
    let pc = n[f];
    const me = side(pc);
    n[f] = 0;
    m.caps.forEach((i) => { n[i] = 0; });
    if (!isKing(pc) && m.path.slice(1).some((i) => (me === 0 ? i >> 3 === 0 : i >> 3 === 7))) pc = kingOf(me);
    n[t] = pc;
    return n;
  }

  /* ---------- Бот ---------- */
  function evaluate(b, me) {
    let s = 0;
    for (let i = 0; i < 64; i++) {
      const p = b[i];
      if (!p) continue;
      const r = i >> 3, c = i & 7, mine = side(p) === me;
      let v;
      if (isKing(p)) v = 300 + (r > 1 && r < 6 && c > 1 && c < 6 ? 10 : 0);
      else {
        const adv = side(p) === 0 ? 7 - r : r; // насколько продвинулась
        v = 100 + adv * 4 + (c > 1 && c < 6 ? 4 : 0) + (adv === 0 ? 6 : 0); // задний ряд держит оборону
      }
      s += mine ? v : -v;
    }
    return s;
  }
  const STOP = {};
  let nodes = 0, deadline = 0;
  function search(b, me, depth, alpha, beta, ply) {
    if ((++nodes & 511) === 0 && Date.now() > deadline) throw STOP;
    const ms = allMoves(b, me);
    if (!ms.length) return -10000 + ply;
    // Взятия обязательны — досчитываем их, даже если глубина кончилась
    if (depth <= 0 && (!ms[0].caps.length || depth < -6)) return evaluate(b, me);
    ms.sort((a, z) => z.caps.length - a.caps.length);
    let best = -Infinity;
    for (const m of ms) {
      const v = -search(apply(b, m), 1 - me, depth - 1, -beta, -alpha, ply + 1);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    return best;
  }
  const LV = { easy: { max: 2, ms: 300, noise: 60 }, mid: { max: 4, ms: 700, noise: 12 }, hard: { max: 12, ms: 1300, noise: 0 } };
  function think(s, level) {
    const cfg = LV[level] || LV.mid, me = s.turn;
    const ms = allMoves(s.b.slice(), me);
    if (ms.length === 1) return ms[0];
    let scored = ms.map((m) => ({ m, v: 0 }));
    nodes = 0;
    deadline = Date.now() + cfg.ms;
    for (let d = 1; d <= cfg.max; d++) {
      try {
        const cur = scored.map((x) => ({ m: x.m, v: -search(apply(s.b, x.m), 1 - me, d - 1, -Infinity, Infinity, 1) }));
        scored = cur;
        if (cur.some((x) => x.v > 9000)) break;
      } catch (e) { if (e !== STOP) throw e; break; }
    }
    scored.forEach((x) => { x.v += (Math.random() * 2 - 1) * cfg.noise; });
    scored.sort((a, z) => z.v - a.v);
    const top = scored.filter((x) => x.v >= scored[0].v - (cfg.noise ? 5 : 0));
    return top[(Math.random() * top.length) | 0].m;
  }

  const keyOf = (s) => s.b.join("") + s.turn;
  const logic = {
    init() {
      const b = Array(64).fill(0);
      for (let i = 0; i < 64; i++) { const r = i >> 3, c = i & 7; if ((r + c) % 2) { if (r < 3) b[i] = 3; else if (r > 4) b[i] = 1; } }
      let id = 0;
      const s = { b, ids: b.map((x) => (x ? id++ : null)), turn: 0, ply: 0, quiet: 0, last: null, fx: "" };
      s.hist = [keyOf(s)];
      return s;
    },
    moves: (s) => allMoves(s.b.slice(), s.turn),
    play(s, m) {
      const ms = allMoves(s.b.slice(), s.turn);
      const mv = ms.find((x) => JSON.stringify(x) === JSON.stringify(m));
      if (!mv) return s;
      const f = mv.path[0], t = mv.path[mv.path.length - 1];
      const ids = s.ids.slice();
      mv.caps.forEach((i) => { ids[i] = null; });
      const id = ids[f]; ids[f] = null; ids[t] = id;
      const b = apply(s.b, mv);
      const wasKing = isKing(s.b[f]);
      const n = { ...s, b, ids, turn: 1 - s.turn, ply: s.ply + 1, last: mv, fx: mv.caps.length ? "cap" : "move" };
      if (!wasKing && isKing(b[t])) n.fx = "king";
      n.quiet = !mv.caps.length && wasKing ? s.quiet + 1 : 0;
      n.hist = s.hist.concat(keyOf(n));
      return n;
    },
    result(s) {
      if (!allMoves(s.b.slice(), s.turn).length) {
        const any = s.b.some((p) => p && side(p) === s.turn);
        return { w: 1 - s.turn, why: any ? "соперник заперт — ходить некуда" : "все шашки соперника побиты" };
      }
      if (s.quiet >= 30) return { w: null, why: "15 ходов дамками без взятий" };
      const k = s.hist[s.hist.length - 1];
      if (s.hist.filter((x) => x === k).length >= 3) return { w: null, why: "позиция повторилась три раза" };
      return null;
    },
    bot: (s, level) => think(s, level),
    note(s) { const ms = allMoves(s.b.slice(), s.turn); return ms.length && ms[0].caps.length ? "Бить обязательно!" : ""; },
  };

  function view(host, api) {
    let s = null, info = { can: false, moves: [] }, sel = [], lastPly = -1;
    const grid = Arcade.boards.grid(host, onSquare);
    grid.el.classList.add("ck");
    const pieceHtml = (p) => `<i class="ck-p ${side(p) ? "bk" : "wh"}${isKing(p) ? " king" : ""}"></i>`;
    // Ходы, которые начинаются с уже выбранного пути
    const fits = () => info.moves.filter((m) => sel.every((x, k) => m.path[k] === x));

    function marks() {
      const m = {};
      const add = (i, c) => { m[i] = (m[i] ? m[i] + " " : "") + c; };
      if (s.last) s.last.path.forEach((i) => add(i, "last"));
      if (info.can && !sel.length) {
        // Если надо бить — подсветим, кто может
        if (info.moves.length && info.moves[0].caps.length) new Set(info.moves.map((x) => x.path[0])).forEach((i) => add(i, "must"));
      }
      if (sel.length) {
        sel.forEach((i, k) => add(i, k ? "hop" : "sel"));
        new Set(fits().map((x) => x.path[sel.length]).filter((x) => x != null)).forEach((i) => add(i, "dot"));
      }
      grid.marks(m);
    }
    function onSquare(i, kind) {
      if (!s || !info.can) return null;
      const starts = info.moves.filter((x) => x.path[0] === i);
      if (kind === "down") {
        if (starts.length && sel[0] !== i) { sel = [i]; marks(); return { id: s.ids[i] }; }
        if (starts.length) return { id: s.ids[i] };
        return null;
      }
      if (sel.length) {
        const next = fits().filter((x) => x.path[sel.length] === i);
        if (next.length) {
          sel = sel.concat(i);
          const done = next.filter((x) => x.path.length === sel.length);
          if (done.length === 1 && next.length === 1) { const m = done[0]; sel = []; api.move(m); return null; }
          api.sfx("tap");
          marks();
          return null;
        }
      }
      sel = starts.length ? [i] : [];
      marks();
      return null;
    }
    return {
      render(st, inf) {
        const prev = s;
        s = st; info = inf;
        if (!inf.can) sel = [];
        grid.setFlip(!inf.duo && inf.me === 1);
        const list = [];
        s.b.forEach((p, i) => { if (p) list.push({ id: s.ids[i], sq: i, html: pieceHtml(p) }); });
        const anim = prev && s.last && s.ply === prev.ply + 1 ? { id: prev.ids[s.last.path[0]], path: s.last.path } : null;
        grid.pieces(list, anim);
        marks();
        if (s.ply !== lastPly) {
          if (lastPly >= 0 && s.ply === lastPly + 1) {
            api.sfx(s.fx === "cap" ? "pop" : s.fx === "king" ? "win" : "place");
            api.vibe(s.fx === "cap" ? 20 : 10);
          }
          lastPly = s.ply;
        }
        grid.fit();
      },
      resize() { grid.fit(); },
      clear() { grid.clear(); lastPly = -1; },
      extra(st, c) {
        let men = 0, kings = 0;
        st.b.forEach((p) => { if (p && side(p) === c) { if (isKing(p)) kings++; else men++; } });
        return `<small>⛀ ${men}${kings ? ` · 👑 ${kings}` : ""}</small>`;
      },
    };
  }

  Arcade.boardGame({
    id: "checkers", name: "Шашки", emoji: "⛀", color: "#ff9f3d",
    desc: "Русские шашки 8×8",
    how: "Нажми на свою шашку, потом на клетку. Простые ходят вперёд, а бьют и назад. Бить обязательно — до конца цепочки (если ударов несколько, нажимай клетки по очереди). Дошла до конца доски — стала дамкой 👑, она ходит далеко.",
    keys: "мышкой: нажми шашку, потом клетку — или перетащи",
    tips: [
      "Бить обязательно — иногда можно специально отдать шашку и забрать две.",
      "Не спеши уходить с последнего ряда: он мешает сопернику пройти в дамки.",
      "Держи шашки вместе — одиночную легко побить.",
      "Дамка очень сильная: беги в дамки, если путь свободен.",
    ],
    levelSub: { easy: "часто ошибается", mid: "думает на 4 хода", hard: "считает глубоко 😈" },
    sides: [{ name: "Белые", who: "белые", cls: "w" }, { name: "Чёрные", who: "чёрные", cls: "b" }],
    botDelay: () => 450,
    logic,
    view,
  });
})();
