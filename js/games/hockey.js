/* =====================================================================
   АЭРОХОККЕЙ — против бота или вдвоём на одном телефоне (каждый со своей стороны).
   Ведёшь биту пальцем в своей половине. Кто первый забьёт 7 — тот победил.
   ===================================================================== */
(() => {
  const WIN = 7;

  Arcade.add({
    id: "hockey", name: "Аэрохоккей", emoji: "🏒", color: "#3dffd0", scoreIcon: "🥅", realtime: true, noBest: true,
    desc: "Против бота или вдвоём",
    how: "Веди биту пальцем в своей половине и забивай шайбу в ворота соперника. До 7 голов. Вдвоём: положите телефон на стол, каждый играет со своей стороны.",
    modes: [
      { id: "bot", label: "Против бота", sub: "ты — снизу" },
      { id: "duo", label: "Вдвоём", sub: "телефон на столе" },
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
        const lim = maxV * dt;
        const k = d > lim ? lim / d : 1;
        const nx = m.x + dx * k, ny = m.y + dy * k;
        m.vx = (nx - m.x) / dt; m.vy = (ny - m.y) / dt;
        m.x = nx; m.y = ny;
      }

      // Бот: защищает ворота, а когда шайба у него — бьёт в сторону игрока
      function bot() {
        const r = MR();
        if (puck.y < H / 2 + PR()) {
          if (puck.y < op.y + r * 0.3) {
            // Шайба за спиной — обходим сверху
            op.t.x = puck.x + (puck.x < W / 2 ? r * 1.6 : -r * 1.6);
            op.t.y = Math.max(M() + r, puck.y - r * 1.4);
          } else {
            op.t.x = puck.x + (puck.x - W / 2) * 0.15;
            op.t.y = puck.y - r * 0.6;
          }
        } else {
          op.t.x = W / 2 + (puck.x - W / 2) * 0.45;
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

      function goal(bottomScored) {
        sc[bottomScored ? 0 : 1]++;
        ctx.score(`${sc[0]}:${sc[1]}`);
        ctx.sfx(bottomScored || mode === "duo" ? "clear" : "boom");
        ctx.vibe(bottomScored ? [30, 40, 30] : 80);
        flash = { bottom: bottomScored, t: 1 };
        if (sc[0] >= WIN || sc[1] >= WIN) {
          st = "end";
          const meWon = sc[0] > sc[1];
          let title;
          if (mode === "bot") {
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

      function update(dt) {
        if (flash) { flash.t -= dt * 1.5; if (flash.t <= 0) flash = null; }
        if (st === "wait") { wait -= dt; if (wait <= 0) st = "play"; }
        if (st !== "play" && st !== "wait") return;
        clampMallet(me, false);
        if (mode === "bot") bot(); else clampMallet(op, true);
        const steps = 4, h = dt / steps;
        for (let s = 0; s < steps; s++) {
          moveMallet(me, h, H * 6);
          moveMallet(op, h, mode === "bot" ? H * 1.25 : H * 6);
          if (st !== "play") continue;
          puck.x += puck.vx * h; puck.y += puck.vy * h;
          const r = PR(), mg = M();
          if (puck.x < mg + r) { puck.x = mg + r; puck.vx = Math.abs(puck.vx) * 0.92; ctx.sfx("move"); }
          if (puck.x > W - mg - r) { puck.x = W - mg - r; puck.vx = -Math.abs(puck.vx) * 0.92; ctx.sfx("move"); }
          const inGoal = Math.abs(puck.x - W / 2) < GW() / 2 - r * 0.3;
          if (puck.y < mg + r) {
            if (inGoal) { if (puck.y < -r) return goal(true); }
            else { puck.y = mg + r; puck.vy = Math.abs(puck.vy) * 0.92; ctx.sfx("move"); }
          }
          if (puck.y > H - mg - r) {
            if (inGoal) { if (puck.y > H + r) return goal(false); }
            else { puck.y = H - mg - r; puck.vy = -Math.abs(puck.vy) * 0.92; ctx.sfx("move"); }
          }
          collide(me); collide(op);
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
        g.lineWidth = 3;
        g.strokeStyle = "#3dffd0"; g.shadowColor = "#3dffd0"; g.shadowBlur = 12;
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
        mallet(op, mode === "bot" ? "#ff3d6e" : "#ffe53d");
      }

      function loop(now) {
        const dt = Math.min(1 / 30, (now - last) / 1000);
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
        const who = p.y > H / 2 || mode === "bot" ? me : op;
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

      fit();
      draw();

      return {
        start(m) {
          mode = m;
          sc = [0, 0];
          ctx.score("0:0");
          ptr.clear();
          reset(1);
          st = "wait"; wait = 0.6; flash = null;
          run();
        },
        pause() { cancelAnimationFrame(raf); ptr.clear(); },
        resume() { run(); },
        resize: fit,
        destroy() { cancelAnimationFrame(raf); },
      };
    },
  });
})();
