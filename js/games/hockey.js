/* =====================================================================
   АЭРОХОККЕЙ — против бота или вдвоём на одном телефоне (каждый со своей стороны).
   Ведёшь биту пальцем в своей половине. Кто первый забьёт 7 — тот победил.
   ===================================================================== */
(() => {
  const WIN = 7;
  // Сложность бота: скорость биты, точность и как часто он идёт в атаку
  const BOTS = {
    easy: { speed: 0.75, aim: 0.6, attack: 0.35 },
    mid: { speed: 1.2, aim: 0.25, attack: 0.65 },
    hard: { speed: 1.9, aim: 0.05, attack: 1 },
  };

  Arcade.add({
    id: "hockey", name: "Аэрохоккей", emoji: "🏒", color: "#3dffd0", scoreIcon: "🥅", realtime: true, noBest: true,
    desc: "Против бота или вдвоём",
    how: "Веди биту пальцем в своей половине и забивай шайбу в ворота соперника. До 7 голов. Вдвоём: положите телефон на стол, каждый играет со своей стороны. По сети: каждый на своём телефоне, твоя бита всегда снизу.",
    keys: "Мышь или <kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> — бита · Вдвоём за компом: верхний — <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd>, нижний — стрелки · <kbd>P</kbd> — пауза",
    tips: ["Бей шайбу с разгона — чем быстрее бита, тем сильнее удар.", "Удар от борта под углом часто обманывает бота.", "Не уходи далеко от ворот, когда шайба у соперника."],
    modes: [
      { id: "easy", label: "Бот: лёгкий", sub: "для разминки" },
      { id: "mid", label: "Бот: средний", sub: "уже серьёзно" },
      { id: "hard", label: "Бот: сложный", sub: "попробуй выиграй 😈" },
      { id: "duo", label: "Вдвоём", sub: "телефон на столе" },
      { id: "online", label: "🌐 По сети", sub: "с другом по коду комнаты" },
    ],
    cardInfo(store) {
      const t = store.get("hockey-bot", { w: 0, l: 0 });
      return t.w + t.l ? `матчей: ты ${t.w} : ${t.l} бот` : "ещё не играл";
    },

    create(ctx) {
      const cvs = document.createElement("canvas");
      cvs.className = "hk-cvs";
      ctx.root.append(cvs);
      const g = cvs.getContext("2d");

      let W = 340, H = 580, dpr = 1, raf = 0, last = 0;
      let mode = "bot", puck, me, op, sc = [0, 0], st = "idle", wait = 0, flash = null;
      const ptr = new Map(); // палец → чья бита
      const isBot = () => mode !== "duo" && mode !== "online";
      let tally = ctx.store.get("hockey-bot", { w: 0, l: 0 });

      const PR = () => W * 0.045;   // радиус шайбы
      const MR = () => W * 0.08;    // радиус биты
      const GW = () => W * 0.38;    // ширина ворот
      const M = () => W * 0.03;     // бортик

      function fit() {
        const { w, h } = ctx.size();
        const oW = W, oH = H;
        W = Math.floor(Math.min(w, 480, h / 1.45));
        H = Math.floor(Math.min(h, W * 1.75));
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        cvs.width = W * dpr; cvs.height = H * dpr;
        cvs.style.width = W + "px"; cvs.style.height = H + "px";
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (puck) {
          // Пересчитываем позиции под новый размер поля
          [puck, me, op, me.t, op.t].forEach((o) => { o.x *= W / oW; o.y *= H / oH; });
        } else reset(1);
        draw();
      }

      function reset(serveTo) {
        // Шайба появляется на стороне того, кто пропустил
        puck = { x: W / 2, y: serveTo ? H * 0.68 : H * 0.32, vx: 0, vy: 0 };
        me = { x: W / 2, y: H * 0.88, vx: 0, vy: 0, t: { x: W / 2, y: H * 0.88 } };
        op = { x: W / 2, y: H * 0.12, vx: 0, vy: 0, t: { x: W / 2, y: H * 0.12 } };
      }

      function clampMallet(m, top) {
        const r = MR(), mg = M();
        m.t.x = Math.max(mg + r, Math.min(W - mg - r, m.t.x));
        m.t.y = top ? Math.max(mg + r, Math.min(H / 2 - r, m.t.y)) : Math.max(H / 2 + r, Math.min(H - mg - r, m.t.y));
      }
      function moveMallet(m, dt, maxV) {
        const dx = m.t.x - m.x, dy = m.t.y - m.y;
        const d = Math.hypot(dx, dy);
        if (d === 0 || dt <= 0) { m.vx = 0; m.vy = 0; return; }
        const lim = maxV * dt;
        const k = d > lim ? lim / d : 1;
        const nx = m.x + dx * k, ny = m.y + dy * k;
        m.vx = (nx - m.x) / dt; m.vy = (ny - m.y) / dt;
        m.x = nx; m.y = ny;
      }

      // Бот: защищает ворота, а когда шайба у него — бьёт в сторону игрока
      let botErr = 0, botAttack = true, botT = 0;
      function bot(dt) {
        const r = MR(), B = BOTS[mode];
        // Раз в полсекунды бот «решает»: насколько промахнуться и идти ли в атаку
        botT -= dt;
        if (botT <= 0) { botT = 0.5; botErr = (Math.random() - 0.5) * r * 2.4 * B.aim; botAttack = Math.random() < B.attack; }
        if (puck.y < H / 2 + PR() && botAttack) {
          if (puck.y < op.y + r * 0.3) {
            // Шайба за спиной — обходим сверху
            op.t.x = puck.x + (puck.x < W / 2 ? r * 1.6 : -r * 1.6);
            op.t.y = Math.max(M() + r, puck.y - r * 1.4);
          } else {
            op.t.x = puck.x + (puck.x - W / 2) * 0.15 + botErr;
            op.t.y = puck.y - r * 0.6;
          }
        } else {
          // Защита: стоит между шайбой и своими воротами
          op.t.x = W / 2 + (puck.x - W / 2) * (0.3 + 0.3 * (1 - B.aim)) + botErr;
          op.t.y = H * 0.13;
        }
        clampMallet(op, true);
      }

      function collide(m) {
        const R = MR() + PR();
        const dx = puck.x - m.x, dy = puck.y - m.y;
        const d = Math.hypot(dx, dy);
        if (d >= R || d === 0) return;
        const nx = dx / d, ny = dy / d;
        puck.x = m.x + nx * R; puck.y = m.y + ny * R;
        const rv = (puck.vx - m.vx) * nx + (puck.vy - m.vy) * ny;
        if (rv < 0) {
          puck.vx -= 1.9 * rv * nx;
          puck.vy -= 1.9 * rv * ny;
          const sp = Math.hypot(puck.vx, puck.vy), max = H * 2.4;
          if (sp > max) { puck.vx *= max / sp; puck.vy *= max / sp; }
          ctx.sfx("place");
          ctx.vibe(10);
        }
      }

      // Отскок от бортов. Проход есть только в створе ворот, стенки ворот тоже твёрдые.
      // Возвращает true, если забит гол.
      function walls() {
        const r = PR(), mg = M(), gw = GW();
        const bounce = () => { ctx.sfx("move"); ctx.vibe(5); };
        if (puck.x < mg + r) { puck.x = mg + r; puck.vx = Math.abs(puck.vx) * 0.9; bounce(); }
        if (puck.x > W - mg - r) { puck.x = W - mg - r; puck.vx = -Math.abs(puck.vx) * 0.9; bounce(); }
        const mouth = Math.abs(puck.x - W / 2) < gw / 2 - r * 0.3; // шайба целиком в створе
        const inLane = Math.abs(puck.x - W / 2) <= gw / 2;
        for (const top of [true, false]) {
          const depth = top ? puck.y : H - puck.y; // расстояние до своей линии ворот
          if (depth >= mg + r) continue;
          if (depth < mg && inLane) {
            // Уже в воротах: катится только вглубь, по бокам — стенки
            const lo = W / 2 - gw / 2 + r, hi = W / 2 + gw / 2 - r;
            if (puck.x < lo) { puck.x = lo; puck.vx = Math.abs(puck.vx) * 0.8; }
            if (puck.x > hi) { puck.x = hi; puck.vx = -Math.abs(puck.vx) * 0.8; }
            if (depth < -r) { goal(top); return true; }
          } else if (!mouth || depth < mg) {
            puck.y = top ? mg + r : H - mg - r;
            puck.vy = top ? Math.abs(puck.vy) * 0.9 : -Math.abs(puck.vy) * 0.9;
            bounce();
          }
        }
        return false;
      }
      // Если шайба зажата между битой и бортом — отодвигаем биту, а не шайбу
      function unsqueeze(m) {
        const R = MR() + PR();
        const dx = puck.x - m.x, dy = puck.y - m.y, d = Math.hypot(dx, dy);
        if (d >= R || d === 0) return;
        m.x = puck.x - (dx / d) * R;
        m.y = puck.y - (dy / d) * R;
      }

      function goal(bottomScored) {
        sc[bottomScored ? 0 : 1]++;
        ctx.score(`${sc[0]}:${sc[1]}`);
        ctx.sfx(bottomScored || mode === "duo" ? "clear" : "boom");
        ctx.vibe(bottomScored ? [30, 40, 30] : 80);
        flash = { bottom: bottomScored, t: 1 };
        if (mode === "online" && link) link.send({ t: "goal", b: bottomScored });
        if (sc[0] >= WIN || sc[1] >= WIN) {
          st = "end";
          const meWon = sc[0] > sc[1];
          let title;
          if (mode === "online") {
            if (link) link.send({ t: "end", sc });
            title = meWon ? "Ты победил! 🏆" : "Соперник победил 😤";
          } else if (isBot()) {
            if (meWon) tally.w++; else tally.l++;
            ctx.store.set("hockey-bot", tally);
            title = meWon ? "Ты победил! 🏆" : "Бот победил 🤖";
          } else title = meWon ? "Победил нижний! 🎉" : "Победил верхний! 🎉";
          ctx.over({ title, text: `Счёт ${sc[0]} : ${sc[1]}`, win: mode === "duo" || meWon, noRecord: true, again: "Ещё матч", delay: 600 });
          return;
        }
        st = "wait"; wait = 0.9;
        reset(!bottomScored);
      }

      // Клавиатура: стрелки — нижняя бита; WASD — тоже нижняя, а во «Вдвоём» — верхняя
      function kb(m, l, r, u, d, dt) {
        const dx = (held.has(r) ? 1 : 0) - (held.has(l) ? 1 : 0), dy = (held.has(d) ? 1 : 0) - (held.has(u) ? 1 : 0);
        if (!dx && !dy) return;
        const v = (H * 1.7 * dt) / Math.hypot(dx, dy); // скорость биты с клавиатуры
        m.t.x = m.x + dx * v; m.t.y = m.y + dy * v;
      }

      /* ---------- Игра по сети ----------
         Физику считает хозяин комнаты. Гость двигает свою биту у себя,
         шлёт её положение хозяину и рисует то, что пришло в ответ.
         У каждого своя бита — снизу, поэтому координаты гостя «переворачиваются».
         Координаты передаём в долях поля — экраны у телефонов разные. */
      let link = null, pendingNew = false, sendT = 0, opGoal = null;
      async function goOnline() {
        const l = await Arcade.Net.connect(ctx, "hockey");
        if (!l) return;
        link = l;
        link.onData((m) => {
          if (link.role === "host") {
            if (m.t === "m") { op.t.x = W * (1 - m.x); op.t.y = H * (1 - m.y); }
            else if (m.t === "again" && st === "end") ctx.restart();
            return;
          }
          if (m.t === "s") {
            // Состояние от хозяина, перевёрнутое под гостя
            puck.x = W * (1 - m.p[0]); puck.y = H * (1 - m.p[1]);
            puck.vx = -m.p[2] * H; puck.vy = -m.p[3] * H;
            opGoal = { x: W * (1 - m.o[0]), y: H * (1 - m.o[1]) };
            if (m.sc[1] !== sc[0] || m.sc[0] !== sc[1]) { sc = [m.sc[1], m.sc[0]]; ctx.score(`${sc[0]}:${sc[1]}`); }
          } else if (m.t === "goal") {
            const mine = !m.b; // хозяин забил снизу = гость пропустил
            flash = { bottom: mine, t: 1 };
            ctx.sfx(mine ? "clear" : "boom");
            ctx.vibe(mine ? [30, 40, 30] : 80);
          } else if (m.t === "end") {
            sc = [m.sc[1], m.sc[0]];
            ctx.score(`${sc[0]}:${sc[1]}`);
            st = "end";
            const won = sc[0] > sc[1];
            ctx.over({ title: won ? "Ты победил! 🏆" : "Соперник победил 😤", text: `Счёт ${sc[0]} : ${sc[1]}`, win: won, noRecord: true, again: "Ещё матч", delay: 600 });
          } else if (m.t === "new") { pendingNew = true; ctx.restart(); }
        });
        link.onClose(() => {
          link = null;
          cancelAnimationFrame(raf);
          ctx.overlay({
            title: "Связь потеряна 📡", text: "Соперник вышел или пропал интернет.",
            buttons: [{ label: "Подключиться снова", onClick: () => ctx.restart() }, { label: "Другой режим", ghost: true, onClick: () => ctx.intro() }],
          });
        });
        ctx.restart();
      }
      // Гость: только своя бита + плавное движение шайбы между пакетами
      function guestUpdate(dt) {
        if (flash) { flash.t -= dt * 1.5; if (flash.t <= 0) flash = null; }
        if (st === "end") return;
        kb(me, "arrowleft", "arrowright", "arrowup", "arrowdown", dt);
        kb(me, "a", "d", "w", "s", dt);
        clampMallet(me, false);
        moveMallet(me, dt, H * 6);
        puck.x += puck.vx * dt; puck.y += puck.vy * dt;
        if (opGoal) { op.x += (opGoal.x - op.x) * Math.min(1, dt * 18); op.y += (opGoal.y - op.y) * Math.min(1, dt * 18); }
        sendT -= dt;
        if (sendT <= 0 && link) { sendT = 1 / 40; link.send({ t: "m", x: Math.round((me.x / W) * 10000) / 10000, y: Math.round((me.y / H) * 10000) / 10000 }); }
      }
      // Хозяин: 40 раз в секунду рассылает состояние
      function hostSend(dt) {
        sendT -= dt;
        if (sendT > 0 || !link) return;
        sendT = 1 / 40;
        const r = (v) => Math.round(v * 10000) / 10000;
        link.send({ t: "s", p: [r(puck.x / W), r(puck.y / H), r(puck.vx / H), r(puck.vy / H)], o: [r(me.x / W), r(me.y / H)], sc });
      }

      function update(dt) {
        if (mode === "online" && link && link.role === "guest") return guestUpdate(dt);
        if (flash) { flash.t -= dt * 1.5; if (flash.t <= 0) flash = null; }
        if (st === "wait") { wait -= dt; if (wait <= 0) st = "play"; }
        if (mode === "online" && link) hostSend(dt);
        if (st !== "play" && st !== "wait") return;
        kb(me, "arrowleft", "arrowright", "arrowup", "arrowdown", dt);
        if (mode === "duo") kb(op, "a", "d", "w", "s", dt); else kb(me, "a", "d", "w", "s", dt);
        clampMallet(me, false);
        if (isBot()) bot(dt); else clampMallet(op, true);
        const steps = 4, h = dt / steps;
        for (let s = 0; s < steps; s++) {
          moveMallet(me, h, H * 6);
          moveMallet(op, h, isBot() ? H * BOTS[mode].speed : H * 6);
          if (st !== "play") continue;
          puck.x += puck.vx * h; puck.y += puck.vy * h;
          if (walls()) return;
          collide(me); collide(op);
          // Борта твёрдые: бита не может протолкнуть шайбу сквозь них
          if (walls()) return;
          unsqueeze(me); unsqueeze(op);
        }
        const f = Math.pow(0.55, dt); // трение «воздушного стола»
        puck.vx *= f; puck.vy *= f;
      }

      function mallet(m, col) {
        const r = MR();
        g.shadowColor = col; g.shadowBlur = 18;
        g.fillStyle = col;
        g.beginPath(); g.arc(m.x, m.y, r, 0, Math.PI * 2); g.fill();
        g.shadowBlur = 0;
        g.fillStyle = "rgba(11,6,20,.55)";
        g.beginPath(); g.arc(m.x, m.y, r * 0.62, 0, Math.PI * 2); g.fill();
        g.fillStyle = col;
        g.beginPath(); g.arc(m.x, m.y, r * 0.38, 0, Math.PI * 2); g.fill();
      }

      function draw() {
        g.clearRect(0, 0, W, H);
        const mg = M(), gw = GW();
        // Стол
        g.fillStyle = "rgba(10,5,22,.85)";
        g.beginPath();
        if (g.roundRect) g.roundRect(0, 0, W, H, W * 0.06); else g.rect(0, 0, W, H);
        g.fill();
        // Толстый неоновый борт
        g.lineWidth = Math.max(5, mg * 0.9);
        g.strokeStyle = "#3dffd0"; g.shadowColor = "#3dffd0"; g.shadowBlur = 16;
        g.beginPath();
        if (g.roundRect) g.roundRect(mg / 2, mg / 2, W - mg, H - mg, W * 0.05); else g.rect(mg / 2, mg / 2, W - mg, H - mg);
        g.stroke();
        g.shadowBlur = 0;
        // Разметка
        g.strokeStyle = "rgba(255,61,242,.55)"; g.lineWidth = 2;
        g.beginPath(); g.moveTo(mg, H / 2); g.lineTo(W - mg, H / 2); g.stroke();
        g.beginPath(); g.arc(W / 2, H / 2, W * 0.16, 0, Math.PI * 2); g.stroke();
        g.strokeStyle = "rgba(61,224,255,.35)";
        g.beginPath(); g.arc(W / 2, 0, gw * 0.62, 0, Math.PI); g.stroke();
        g.beginPath(); g.arc(W / 2, H, gw * 0.62, Math.PI, Math.PI * 2); g.stroke();
        // Ворота
        g.fillStyle = "#0b0614";
        g.fillRect(W / 2 - gw / 2, 0, gw, mg + 1);
        g.fillRect(W / 2 - gw / 2, H - mg - 1, gw, mg + 1);
        g.fillStyle = "#ffe53d";
        g.fillRect(W / 2 - gw / 2 - 3, 0, 3, mg + 4); g.fillRect(W / 2 + gw / 2, 0, 3, mg + 4);
        g.fillRect(W / 2 - gw / 2 - 3, H - mg - 4, 3, mg + 4); g.fillRect(W / 2 + gw / 2, H - mg - 4, 3, mg + 4);
        // Счёт крупно по половинам (верхний — перевёрнут для второго игрока)
        g.textAlign = "center"; g.textBaseline = "middle";
        g.font = `${Math.round(W * 0.16)}px "Russo One", sans-serif`;
        g.fillStyle = "rgba(255,255,255,.08)";
        g.fillText(sc[0], W / 2, H * 0.75);
        g.save(); g.translate(W / 2, H * 0.25); if (mode === "duo") g.rotate(Math.PI); g.fillText(sc[1], 0, 0); g.restore();
        // Вспышка гола
        if (flash) {
          g.fillStyle = `rgba(${flash.bottom ? "61,255,156" : "255,61,110"},${flash.t * 0.25})`;
          g.fillRect(0, flash.bottom ? 0 : H / 2, W, H / 2);
          g.font = `${Math.round(W * 0.12)}px "Russo One", sans-serif`;
          g.fillStyle = `rgba(255,255,255,${Math.min(1, flash.t * 1.5)})`;
          g.fillText("ГОЛ!", W / 2, H / 2);
        }
        // Шайба и биты
        g.shadowColor = "#ffffff"; g.shadowBlur = 14;
        g.fillStyle = "#ffffff";
        g.beginPath(); g.arc(puck.x, puck.y, PR(), 0, Math.PI * 2); g.fill();
        g.shadowBlur = 0;
        g.fillStyle = "#ff3df2";
        g.beginPath(); g.arc(puck.x, puck.y, PR() * 0.45, 0, Math.PI * 2); g.fill();
        mallet(me, "#3de0ff");
        mallet(op, isBot() ? "#ff3d6e" : "#ffe53d");
      }

      function loop(now) {
        const dt = Math.max(0, Math.min(1 / 30, (now - last) / 1000)); // первый кадр бывает «из прошлого»
        last = now;
        update(dt);
        draw();
        raf = requestAnimationFrame(loop);
      }
      function run() { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop); }

      /* ---------- Пальцы: каждый палец «берёт» биту своей половины ---------- */
      const pos = (e) => { const r = cvs.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      cvs.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        const p = pos(e);
        const who = p.y > H / 2 || mode !== "duo" ? me : op;
        ptr.set(e.pointerId, who);
        who.t.x = p.x; who.t.y = p.y;
        try { cvs.setPointerCapture(e.pointerId); } catch (_) { /* не критично */ }
      });
      cvs.addEventListener("pointermove", (e) => {
        const p = pos(e);
        const who = ptr.get(e.pointerId) || (e.pointerType === "mouse" ? me : null);
        if (who) { who.t.x = p.x; who.t.y = p.y; }
      });
      const up = (e) => ptr.delete(e.pointerId);
      cvs.addEventListener("pointerup", up);
      cvs.addEventListener("pointercancel", up);

      // Зажатые клавиши (русская раскладка приводится к латинице)
      const held = new Set();
      const RU = { ц: "w", ф: "a", ы: "s", в: "d" };
      const keyName = (e) => { const k = e.key.toLowerCase(); return RU[k] || k; };
      const MOVE = ["arrowleft", "arrowright", "arrowup", "arrowdown", "w", "a", "s", "d"];
      const onKeyUp = (e) => held.delete(keyName(e));
      const onBlur = () => held.clear();
      addEventListener("keyup", onKeyUp);
      addEventListener("blur", onBlur);

      fit();
      draw();

      return {
        start(m) {
          if (m !== "online" && link) { link.close(); link = null; }
          mode = m;
          sc = [0, 0];
          ctx.score("0:0");
          ptr.clear();
          reset(1);
          st = "wait"; wait = 0.6; flash = null; opGoal = null; sendT = 0;
          if (m === "online") {
            if (!link) { st = "idle"; cancelAnimationFrame(raf); draw(); goOnline(); return; }
            if (link.role === "host") { wait = 1.2; link.send({ t: "new" }); }
            else { if (!pendingNew) link.send({ t: "again" }); pendingNew = false; st = "net"; }
          }
          run();
        },
        pause() { cancelAnimationFrame(raf); ptr.clear(); held.clear(); },
        resume() { run(); },
        key(e) { const k = keyName(e); if (!MOVE.includes(k)) return false; held.add(k); return true; },
        resize: fit,
        destroy() { cancelAnimationFrame(raf); if (link) link.close(); removeEventListener("keyup", onKeyUp); removeEventListener("blur", onBlur); },
      };
    },
  });
})();
