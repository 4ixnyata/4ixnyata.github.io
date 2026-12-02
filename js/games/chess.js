/* =====================================================================
   ШАХМАТЫ — все правила (рокировка, взятие на проходе, превращение,
   мат, пат, ничьи), бот с перебором ходов, часы по желанию.
   Фигуры — коды: белые 1–6, чёрные 9–14 (пешка, конь, слон, ладья, ферзь, король).
   Клетка i = ряд*8 + столбец, ряд 0 — восьмая горизонталь (сверху).
   ===================================================================== */
(() => {
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6;
  const VAL = [0, 100, 320, 330, 500, 900, 0];
  const DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [-1, 1], [1, -1], [1, 1]];
  const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
  const RAYS = [], KN = [], KG = [];
  for (let i = 0; i < 64; i++) {
    const r = i >> 3, c = i & 7;
    RAYS[i] = DIRS.map(([dr, dc]) => { const a = []; for (let rr = r + dr, cc = c + dc; inside(rr, cc); rr += dr, cc += dc) a.push(rr * 8 + cc); return a; });
    KN[i] = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]].filter(([dr, dc]) => inside(r + dr, c + dc)).map(([dr, dc]) => (r + dr) * 8 + c + dc);
    KG[i] = DIRS.filter(([dr, dc]) => inside(r + dr, c + dc)).map(([dr, dc]) => (r + dr) * 8 + c + dc);
  }
  // Какие права на рокировку пропадают, если с клетки (или на клетку) походили
  const CRM = Array(64).fill(0);
  CRM[60] = 3; CRM[63] = 1; CRM[56] = 2; CRM[4] = 12; CRM[7] = 4; CRM[0] = 8;

  // Бьёт ли сторона by клетку sq
  function attacked(b, sq, by) {
    const r = sq >> 3, c = sq & 7, o = by << 3;
    const pr = by === 0 ? r + 1 : r - 1;
    if (pr >= 0 && pr < 8) {
      if (c > 0 && b[pr * 8 + c - 1] === (o | P)) return true;
      if (c < 7 && b[pr * 8 + c + 1] === (o | P)) return true;
    }
    for (const t of KN[sq]) if (b[t] === (o | N)) return true;
    for (const t of KG[sq]) if (b[t] === (o | K)) return true;
    const rays = RAYS[sq];
    for (let d = 0; d < 8; d++) {
      const ray = rays[d];
      for (let k = 0; k < ray.length; k++) {
        const p = b[ray[k]];
        if (!p) continue;
        if (p >> 3 === by) { const t = p & 7; if (t === Q || (d < 4 ? t === R : t === B)) return true; }
        break;
      }
    }
    return false;
  }

  /* Ход — число: откуда | куда<<6 | превращение<<12 | флаги<<15
     флаги: 1 — на проходе, 2 — рокировка, 4 — пешка на два поля */
  function gen(p, capsOnly) {
    const out = [], b = p.b, me = p.turn, them = 1 - me;
    for (let f = 0; f < 64; f++) {
      const pc = b[f];
      if (!pc || pc >> 3 !== me) continue;
      const t = pc & 7;
      if (t === P) {
        const dir = me === 0 ? -8 : 8, r = f >> 3, c = f & 7;
        const start = me === 0 ? 6 : 1, last = me === 0 ? 1 : 6;
        const to = f + dir;
        if (!b[to]) {
          if (r === last) { for (const pr of [Q, N, R, B]) out.push(f | (to << 6) | (pr << 12)); }
          else if (!capsOnly) {
            out.push(f | (to << 6));
            if (r === start && !b[to + dir]) out.push(f | ((to + dir) << 6) | (4 << 15));
          }
        }
        for (const dc of [-1, 1]) {
          if (c + dc < 0 || c + dc > 7) continue;
          const x = to + dc, q = b[x];
          if (q && q >> 3 === them) {
            if (r === last) for (const pr of [Q, N, R, B]) out.push(f | (x << 6) | (pr << 12));
            else out.push(f | (x << 6));
          } else if (x === p.ep && !q) out.push(f | (x << 6) | (1 << 15));
        }
      } else if (t === N || t === K) {
        for (const x of (t === N ? KN : KG)[f]) { const q = b[x]; if (q ? q >> 3 === them : !capsOnly) out.push(f | (x << 6)); }
        if (t === K && !capsOnly) {
          const op = them;
          if (me === 0 && f === 60) {
            if (p.cr & 1 && !b[61] && !b[62] && b[63] === R && !attacked(b, 60, op) && !attacked(b, 61, op) && !attacked(b, 62, op)) out.push(60 | (62 << 6) | (2 << 15));
            if (p.cr & 2 && !b[59] && !b[58] && !b[57] && b[56] === R && !attacked(b, 60, op) && !attacked(b, 59, op) && !attacked(b, 58, op)) out.push(60 | (58 << 6) | (2 << 15));
          } else if (me === 1 && f === 4) {
            if (p.cr & 4 && !b[5] && !b[6] && b[7] === (8 | R) && !attacked(b, 4, op) && !attacked(b, 5, op) && !attacked(b, 6, op)) out.push(4 | (6 << 6) | (2 << 15));
            if (p.cr & 8 && !b[3] && !b[2] && !b[1] && b[0] === (8 | R) && !attacked(b, 4, op) && !attacked(b, 3, op) && !attacked(b, 2, op)) out.push(4 | (2 << 6) | (2 << 15));
          }
        }
      } else {
        const d0 = t === B ? 4 : 0, d1 = t === R ? 4 : 8;
        for (let d = d0; d < d1; d++) {
          for (const x of RAYS[f][d]) {
            const q = b[x];
            if (!q) { if (!capsOnly) out.push(f | (x << 6)); continue; }
            if (q >> 3 === them) out.push(f | (x << 6));
            break;
          }
        }
      }
    }
    return out;
  }

  function make(p, m) {
    const b = p.b, f = m & 63, t = (m >> 6) & 63, pr = (m >> 12) & 7, fl = m >> 15;
    const pc = b[f];
    let capSq = t, cap = b[t];
    if (fl & 1) { capSq = t + (p.turn === 0 ? 8 : -8); cap = b[capSq]; b[capSq] = 0; }
    const u = { m, cap, capSq, cr: p.cr, ep: p.ep, hm: p.hm };
    b[t] = pr ? (p.turn << 3) | pr : pc;
    b[f] = 0;
    if (fl & 2) {
      if (t === 62) { b[61] = b[63]; b[63] = 0; } else if (t === 58) { b[59] = b[56]; b[56] = 0; }
      else if (t === 6) { b[5] = b[7]; b[7] = 0; } else { b[3] = b[0]; b[0] = 0; }
    }
    if ((pc & 7) === K) p.k[p.turn] = t;
    p.cr &= ~(CRM[f] | CRM[t]);
    p.ep = fl & 4 ? (f + t) >> 1 : -1;
    p.hm = (pc & 7) === P || cap ? 0 : p.hm + 1;
    p.turn ^= 1;
    return u;
  }
  function unmake(p, u) {
    p.turn ^= 1;
    const m = u.m, b = p.b, f = m & 63, t = (m >> 6) & 63, pr = (m >> 12) & 7, fl = m >> 15;
    const pc = pr ? (p.turn << 3) | P : b[t];
    b[f] = pc;
    b[t] = 0;
    if (u.cap) b[u.capSq] = u.cap;
    if (fl & 2) {
      if (t === 62) { b[63] = b[61]; b[61] = 0; } else if (t === 58) { b[56] = b[59]; b[59] = 0; }
      else if (t === 6) { b[7] = b[5]; b[5] = 0; } else { b[0] = b[3]; b[3] = 0; }
    }
    if ((pc & 7) === K) p.k[p.turn] = f;
    p.cr = u.cr; p.ep = u.ep; p.hm = u.hm;
  }
  const inCheck = (p) => attacked(p.b, p.k[p.turn], 1 - p.turn);
  function legal(p) {
    const me = p.turn;
    return gen(p, false).filter((m) => { const u = make(p, m); const ok = !attacked(p.b, p.k[me], 1 - me); unmake(p, u); return ok; });
  }
  const pos = (s) => ({ b: s.b.slice(), turn: s.turn, cr: s.cr, ep: s.ep, hm: s.hm, k: [s.b.indexOf(K), s.b.indexOf(8 | K)] });

  /* ---------- Оценка позиции (для бота) ---------- */
  const PST = {
    [P]: [0,0,0,0,0,0,0,0, 50,50,50,50,50,50,50,50, 10,10,20,30,30,20,10,10, 5,5,10,25,25,10,5,5, 0,0,0,20,20,0,0,0, 5,-5,-10,0,0,-10,-5,5, 5,10,10,-20,-20,10,10,5, 0,0,0,0,0,0,0,0],
    [N]: [-50,-40,-30,-30,-30,-30,-40,-50, -40,-20,0,0,0,0,-20,-40, -30,0,10,15,15,10,0,-30, -30,5,15,20,20,15,5,-30, -30,0,15,20,20,15,0,-30, -30,5,10,15,15,10,5,-30, -40,-20,0,5,5,0,-20,-40, -50,-40,-30,-30,-30,-30,-40,-50],
    [B]: [-20,-10,-10,-10,-10,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,10,10,5,0,-10, -10,5,5,10,10,5,5,-10, -10,0,10,10,10,10,0,-10, -10,10,10,10,10,10,10,-10, -10,5,0,0,0,0,5,-10, -20,-10,-10,-10,-10,-10,-10,-20],
    [R]: [0,0,0,0,0,0,0,0, 5,10,10,10,10,10,10,5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, -5,0,0,0,0,0,0,-5, 0,0,0,5,5,0,0,0],
    [Q]: [-20,-10,-10,-5,-5,-10,-10,-20, -10,0,0,0,0,0,0,-10, -10,0,5,5,5,5,0,-10, -5,0,5,5,5,5,0,-5, 0,0,5,5,5,5,0,-5, -10,5,5,5,5,5,0,-10, -10,0,5,0,0,0,0,-10, -20,-10,-10,-5,-5,-10,-10,-20],
    [K]: [-30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -30,-40,-40,-50,-50,-40,-40,-30, -20,-30,-30,-40,-40,-30,-30,-20, -10,-20,-20,-20,-20,-20,-20,-10, 20,20,0,0,0,0,20,20, 20,30,10,0,0,10,30,20],
    KE: [-50,-40,-30,-20,-20,-30,-40,-50, -30,-20,-10,0,0,-10,-20,-30, -30,-10,20,30,30,20,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,30,40,40,30,-10,-30, -30,-10,20,30,30,20,-10,-30, -30,-30,0,0,0,0,-30,-30, -50,-30,-30,-30,-30,-30,-30,-50],
  };
  const mir = (i) => (7 - (i >> 3)) * 8 + (i & 7);
  function evaluate(p) { // с точки зрения того, чей ход
    const b = p.b;
    let s = 0, heavy = 0;
    for (let i = 0; i < 64; i++) { const t = b[i] & 7; if (t > P && t < K) heavy += VAL[t]; }
    const endg = heavy <= 1600;
    for (let i = 0; i < 64; i++) {
      const pc = b[i];
      if (!pc) continue;
      const t = pc & 7, white = pc >> 3 === 0, sq = white ? i : mir(i);
      const v = VAL[t] + (t === K && endg ? PST.KE[sq] : PST[t][sq]);
      s += white ? v : -v;
    }
    return p.turn === 0 ? s : -s;
  }

  /* ---------- Поиск лучшего хода (альфа-бета + добор взятий) ---------- */
  const MATE = 100000, STOP = {};
  let nodes = 0, deadline = 0;
  const isCap = (p, m) => p.b[(m >> 6) & 63] || (m >> 15) & 1;
  function order(p, ms) {
    const sc = (m) => {
      const t = (m >> 6) & 63, pr = (m >> 12) & 7;
      let v = 0;
      const q = p.b[t];
      if (q) v += 10 * VAL[q & 7] - VAL[p.b[m & 63] & 7] + 1000;
      if (pr) v += VAL[pr];
      return v;
    };
    return ms.map((m) => [sc(m), m]).sort((a, b) => b[0] - a[0]).map((x) => x[1]);
  }
  function qs(p, alpha, beta, d) {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) throw STOP;
    const stand = evaluate(p);
    if (stand >= beta) return stand;
    if (stand > alpha) alpha = stand;
    if (d > 6) return stand;
    const me = p.turn;
    for (const m of order(p, gen(p, true))) {
      const u = make(p, m);
      if (attacked(p.b, p.k[me], 1 - me)) { unmake(p, u); continue; }
      const v = -qs(p, -beta, -alpha, d + 1);
      unmake(p, u);
      if (v >= beta) return v;
      if (v > alpha) alpha = v;
    }
    return alpha;
  }
  function search(p, depth, alpha, beta, ply) {
    if ((++nodes & 1023) === 0 && Date.now() > deadline) throw STOP;
    if (depth <= 0) return qs(p, alpha, beta, 0);
    if (p.hm >= 100) return 0;
    const me = p.turn;
    let n = 0, best = -MATE * 2;
    for (const m of order(p, gen(p, false))) {
      const u = make(p, m);
      if (attacked(p.b, p.k[me], 1 - me)) { unmake(p, u); continue; }
      n++;
      const v = -search(p, depth - 1, -beta, -alpha, ply + 1);
      unmake(p, u);
      if (v > best) best = v;
      if (v > alpha) alpha = v;
      if (alpha >= beta) break;
    }
    if (!n) return inCheck(p) ? -MATE + ply : 0;
    return best;
  }
  const LV = { easy: { max: 1, ms: 300, noise: 140 }, mid: { max: 2, ms: 700, noise: 25 }, hard: { max: 6, ms: 1300, noise: 0 } };
  function think(s, level) {
    const cfg = LV[level] || LV.mid;
    const p = pos(s);
    let root = legal(p).map((m) => ({ m, v: 0 }));
    if (root.length === 1) return root[0].m;
    // Не повторять позицию, если выигрываем, — штраф за ходы в повтор
    const rep = (m) => { const u = make(p, m); const k = keyOf(p); unmake(p, u); return s.hist.includes(k); };
    root.forEach((r) => { r.rep = rep(r.m); r.noise = (Math.random() * 2 - 1) * cfg.noise; });
    nodes = 0;
    deadline = Date.now() + cfg.ms;
    let done = root.map((r) => ({ ...r, v: 0 }));
    for (let depth = 1; depth <= cfg.max; depth++) {
      try {
        let alpha = -MATE * 2;
        const sorted = done.slice().sort((a, b) => b.v - a.v);
        const cur = [];
        for (const r of sorted) {
          const u = make(p, r.m);
          // С «шумом» (лёгкий/средний) нужна точная оценка каждого хода — окно полное
          let v = -search(p, depth - 1, -MATE * 2, cfg.noise ? MATE * 2 : -alpha + 1, 1);
          unmake(p, u);
          if (r.rep && v > 0) v = Math.min(v, 0) - 1;
          cur.push({ ...r, v });
          if (v > alpha) alpha = v;
        }
        done = cur;
        if (alpha > MATE - 100) break; // нашли мат
      } catch (e) { if (e !== STOP) throw e; break; }
    }
    done.forEach((r) => { r.score = r.v + r.noise; });
    done.sort((a, b) => b.score - a.score);
    // Немного разнообразия: среди почти равных лучших — случайный
    const top = done.filter((r) => r.score >= done[0].score - (cfg.noise ? 12 : 0));
    return top[(Math.random() * top.length) | 0].m;
  }
  const toObj = (m) => { const o = { f: m & 63, t: (m >> 6) & 63 }; const pr = (m >> 12) & 7; if (pr) o.pr = pr; return o; };

  // Ключ позиции для правила троекратного повторения (короткое число)
  function keyOf(p) {
    let h = 2166136261;
    for (let i = 0; i < 64; i++) { h ^= p.b[i]; h = Math.imul(h, 16777619); }
    h ^= p.turn * 7 + p.cr * 131 + (p.ep + 1) * 4099;
    return Math.imul(h, 16777619) >>> 0;
  }

  /* ---------- Логика для общей основы ---------- */
  const START = [12, 10, 11, 13, 14, 11, 10, 12, 9, 9, 9, 9, 9, 9, 9, 9, ...Array(32).fill(0), 1, 1, 1, 1, 1, 1, 1, 1, 4, 2, 3, 5, 6, 3, 2, 4];
  function fromFen(fen) {
    const [rows, turn, cr, ep] = fen.split(" ");
    const b = [];
    for (const ch of rows.replace(/\//g, "")) {
      if (/\d/.test(ch)) for (let k = 0; k < +ch; k++) b.push(0);
      else { const t = "pnbrqk".indexOf(ch.toLowerCase()) + 1; b.push(ch === ch.toLowerCase() ? 8 | t : t); }
    }
    let c = 0;
    if (cr.includes("K")) c |= 1; if (cr.includes("Q")) c |= 2; if (cr.includes("k")) c |= 4; if (cr.includes("q")) c |= 8;
    const e = ep === "-" ? -1 : (8 - +ep[1]) * 8 + "abcdefgh".indexOf(ep[0]);
    return mkState(b, turn === "w" ? 0 : 1, c, e);
  }
  function mkState(b, turn, cr, ep) {
    let id = 0;
    const s = { b, ids: b.map((x) => (x ? id++ : null)), turn, cr, ep, hm: 0, ply: 0, last: null, cap: [[], []], fx: "" };
    s.hist = [keyOf(pos(s))];
    return s;
  }

  const logic = {
    init: () => mkState(START.slice(), 0, 15, -1),
    fen: fromFen,
    perft(s, d) {
      const p = pos(s);
      const go = (d) => { if (!d) return 1; let n = 0; for (const m of legal(p)) { const u = make(p, m); n += go(d - 1); unmake(p, u); } return n; };
      return go(d);
    },
    moves: (s) => legal(pos(s)).map(toObj),
    play(s, m) {
      const p = pos(s);
      const mv = legal(p).find((x) => (x & 63) === m.f && ((x >> 6) & 63) === m.t && ((x >> 12) & 7) === (m.pr || 0));
      if (mv == null) return s;
      const fl = mv >> 15, mover = s.turn;
      const ids = s.ids.slice();
      let capT = 0;
      if (fl & 1) { ids[m.t + (mover === 0 ? 8 : -8)] = null; capT = P; }
      else if (s.b[m.t]) capT = s.b[m.t] & 7;
      ids[m.t] = ids[m.f]; ids[m.f] = null;
      if (fl & 2) { const [rf, rt] = m.t === 62 ? [63, 61] : m.t === 58 ? [56, 59] : m.t === 6 ? [7, 5] : [0, 3]; ids[rt] = ids[rf]; ids[rf] = null; }
      make(p, mv);
      const n = { ...s, b: p.b, ids, turn: p.turn, cr: p.cr, ep: p.ep, hm: p.hm, ply: s.ply + 1, last: { f: m.f, t: m.t }, cap: [s.cap[0].slice(), s.cap[1].slice()] };
      if (capT) n.cap[mover].push(capT);
      n.hist = s.hist.concat(keyOf(p));
      n.fx = inCheck(p) ? "check" : capT ? "cap" : fl & 2 ? "castle" : (m.pr ? "promo" : "move");
      return n;
    },
    result(s) {
      const p = pos(s);
      if (!legal(p).length) return inCheck(p) ? { w: 1 - s.turn, why: "мат ♚" } : { w: null, why: "пат — ходить некуда" };
      if (s.hm >= 100) return { w: null, why: "50 ходов без взятий и ходов пешками" };
      const k = s.hist[s.hist.length - 1];
      if (s.hist.filter((x) => x === k).length >= 3) return { w: null, why: "позиция повторилась три раза" };
      const rest = s.b.filter((x) => x && (x & 7) !== K);
      if (!rest.length || (rest.length === 1 && [N, B].includes(rest[0] & 7))) return { w: null, why: "не хватает фигур для мата" };
      return null;
    },
    bot: (s, level) => toObj(think(s, level)),
    note: (s) => (inCheck(pos(s)) ? "Шах!" : ""),
    inCheck: (s) => inCheck(pos(s)),
  };

  /* ---------- Рисунки фигур (свои, SVG) ---------- */
  const BASE = `<path d="M24 80h52a4 4 0 0 1 4 4v4H20v-4a4 4 0 0 1 4-4z"/>`;
  const SHAPES = {
    [P]: `${BASE}<path d="M36 80c2-12 6-20 8-26h12c2 6 6 14 8 26z"/><path d="M38 54h24l-3-6H41z"/><circle cx="50" cy="35" r="12"/>`,
    [N]: `${BASE}<path d="M30 80c0-12 6-20 14-28-6 1-11 4-16 6-5 2-9-3-7-8 3-10 10-20 20-24l4-9 5 8c14 4 24 18 24 36v19z"/><circle class="eye" cx="40" cy="34" r="3"/>`,
    [B]: `${BASE}<path d="M34 80c2-10 6-18 8-24h16c2 6 6 14 8 24z"/><path d="M38 56h24l-2-6H40z"/><path d="M50 18c-9 6-14 14-14 21 0 7 6 11 14 11s14-4 14-11c0-7-5-15-14-21z"/><circle cx="50" cy="14" r="5"/><path class="cut" d="M55 28l-8 10"/>`,
    [R]: `${BASE}<path d="M32 80l3-36h30l3 36z"/><path d="M28 44V22h9v8h8v-8h10v8h8v-8h9v22z"/>`,
    [Q]: `${BASE}<path d="M30 80l6-30h28l6 30z"/><path d="M26 30l10 20h28l10-20-12 9-6-17-6 15-6-15-6 17z"/><circle cx="26" cy="28" r="4"/><circle cx="38" cy="20" r="4"/><circle cx="50" cy="17" r="4"/><circle cx="62" cy="20" r="4"/><circle cx="74" cy="28" r="4"/>`,
    [K]: `${BASE}<path d="M30 80l5-30h30l5 30z"/><path d="M32 50c-4-10 0-18 10-17l8 5 8-5c10-1 14 7 10 17z"/><path d="M47 9h6v7h7v6h-7v12h-6V22h-7v-6h7z"/>`,
  };
  const svg = (code, cls = "") => `<svg viewBox="0 0 100 100" class="ch-svg ${code >> 3 ? "bk" : "wh"} ${cls}">${SHAPES[code & 7]}</svg>`;

  function view(host, api) {
    let s = null, info = { can: false, moves: [] }, sel = -1, lastPly = -1, promo = null;
    const grid = Arcade.boards.grid(host, onSquare);
    const pick = document.createElement("div");
    pick.className = "ch-promo";
    pick.hidden = true;
    grid.el.append(pick);

    function marks() {
      const m = {};
      const add = (i, c) => { m[i] = (m[i] ? m[i] + " " : "") + c; };
      if (s.last) { add(s.last.f, "last"); add(s.last.t, "last"); }
      if (logic.inCheck(s)) add(s.b.indexOf(s.turn ? 8 | K : K), "chk");
      if (sel >= 0) {
        add(sel, "sel");
        info.moves.filter((x) => x.f === sel).forEach((x) => add(x.t, s.b[x.t] || (s.ep === x.t && (s.b[sel] & 7) === P) ? "cap" : "dot"));
      }
      grid.marks(m);
    }
    function onSquare(i, kind) {
      if (!s || !info.can) return null;
      pick.hidden = true;
      const mine = info.moves.filter((x) => x.f === i);
      if (kind === "down") {
        if (mine.length) { if (sel !== i) { sel = i; marks(); } return { id: s.ids[i] }; }
        return null;
      }
      if (sel >= 0) {
        const ms = info.moves.filter((x) => x.f === sel && x.t === i);
        if (ms.length === 1) { sel = -1; api.move(ms[0]); return null; }
        if (ms.length > 1) { choosePromo(ms); return null; }
      }
      sel = mine.length ? i : -1;
      marks();
      return null;
    }
    // Выбор, во что превратить пешку
    function choosePromo(ms) {
      promo = ms;
      const c = s.turn << 3;
      pick.innerHTML = `<p>Во что превратить пешку?</p><div>${[Q, R, B, N].map((t) => `<button type="button" data-t="${t}">${svg(c | t)}</button>`).join("")}</div>`;
      pick.hidden = false;
      pick.querySelectorAll("button").forEach((b) => b.addEventListener("click", (e) => {
        e.stopPropagation();
        const m = promo.find((x) => x.pr === +b.dataset.t);
        pick.hidden = true;
        sel = -1;
        api.sfx("tap");
        api.move(m);
      }));
    }
    pick.addEventListener("pointerdown", (e) => e.stopPropagation());

    return {
      render(st, inf) {
        s = st; info = inf;
        if (!inf.can) { sel = -1; pick.hidden = true; }
        grid.setFlip(!inf.duo && inf.me === 1);
        const list = [];
        s.b.forEach((code, i) => { if (code) list.push({ id: s.ids[i], sq: i, html: svg(code), cls: (code & 7) === K && s.last && logic.inCheck(s) && code >> 3 === s.turn ? "chk" : "" }); });
        grid.pieces(list);
        marks();
        if (s.ply !== lastPly) {
          if (lastPly >= 0 && s.ply === lastPly + 1) {
            api.sfx(s.fx === "cap" ? "pop" : s.fx === "check" ? "flag" : "place");
            api.vibe(s.fx === "cap" ? 20 : 10);
          }
          lastPly = s.ply;
        }
        grid.fit();
      },
      resize() { grid.fit(); },
      clear() { grid.clear(); lastPly = -1; },
      extra(st, c) {
        // Съеденные фигуры соперника и перевес в материале
        const eaten = st.cap[c].slice().sort((a, b) => VAL[b] - VAL[a]);
        const adv = st.cap[c].reduce((a, t) => a + VAL[t], 0) - st.cap[1 - c].reduce((a, t) => a + VAL[t], 0);
        return eaten.map((t) => svg(((1 - c) << 3) | t, "mini")).join("") + (adv > 0 ? ` <small>+${Math.round(adv / 100)}</small>` : "");
      },
    };
  }

  Arcade.boardGame({
    id: "chess", name: "Шахматы", emoji: "♟️", color: "#7cf3ff",
    desc: "Классика: мат королю",
    how: "Нажми на свою фигуру — точками подсветятся ходы. Нажми на клетку (или перетащи фигуру). Поставь мат королю соперника! С ботом цвета меняются каждую партию.",
    keys: "мышкой: нажми фигуру, потом клетку — или перетащи",
    tips: [
      "В начале выводи коней и слонов к центру и сделай рокировку.",
      "Не выводи ферзя слишком рано — его будут гонять.",
      "Перед каждым ходом проверь: что сейчас бьёт соперник?",
      "Ладьи сильнее всего на открытых линиях.",
      "Пешка, дошедшая до конца доски, превращается в любую фигуру.",
    ],
    levelSub: { easy: "часто ошибается", mid: "думает на 2 хода", hard: "считает глубоко 😈" },
    sides: [{ name: "Белые", who: "белые", cls: "w" }, { name: "Чёрные", who: "чёрные", cls: "b" }],
    options: [{ id: "clock", label: "Часы", choices: [{ v: 0, label: "Без часов" }, { v: 10, label: "10 минут" }, { v: 5, label: "5 минут" }, { v: 3, label: "3 минуты" }] }],
    optNote: (o) => (o.clock ? `У каждого ${o.clock} мин на всю партию. Кончилось время — проиграл.` : "Думай сколько хочешь."),
    clock: true,
    botDelay: () => 350,
    logic,
    view,
  });
})();
