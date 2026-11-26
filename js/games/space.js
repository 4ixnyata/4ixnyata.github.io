/* =====================================================================
   ЗВЁЗДНЫЙ ТИР — корабль стреляет сам, ты уворачиваешься и целишься.
   Волны пришельцев: качаются строем, ныряют вниз и стреляют в ответ.
   Бонусы: двойной выстрел, щит, жизнь. Каждые 5 волн — большой корабль.
   ===================================================================== */
(() => {
  const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
  const cache = new Map();
  function sprite(e, size) {
    const k = e + size;
    if (cache.has(k)) return cache.get(k);
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const g = c.getContext("2d");
    g.font = `${Math.round(size * 0.84)}px ${EMOJI_FONT}`;
    g.textAlign = "center"; g.textBaseline = "middle";
    g.fillStyle = "#fff";
    g.fillText(e, size / 2, size / 2 + size * 0.04);
    cache.set(k, c);
    return c;
  }
  // Виды врагов: картинка, здоровье, очки
  const KINDS = {
    drone: { e: "👾", hp: 1, pts: 10 },
    ufo: { e: "🛸", hp: 2, pts: 25 },
    alien: { e: "👽", hp: 1, pts: 15 },
    boss: { e: "🐙", hp: 30, pts: 500 },
  };
  const POWERS = [{ id: "double", e: "⚡" }, { id: "shield", e: "🛡️" }, { id: "life", e: "❤️" }];

  Arcade.add({
    id: "space", name: "Звёздный тир", emoji: "🚀", color: "#a855ff", scoreIcon: "⭐", realtime: true,
    desc: "Отстреливай волны пришельцев",
    how: "Корабль стреляет сам. Веди пальцем по экрану — он летит следом. Уворачивайся от красных выстрелов, лови бонусы ⚡ 🛡️ ❤️. Каждая 5-я волна — босс-осьминог!",
    keys: "<kbd>←</kbd><kbd>→</kbd> или <kbd>A</kbd><kbd>D</kbd> — полёт (или мышь) · стреляет сам · <kbd>P</kbd> — пауза",
    tips: ["Не стой на месте — враги целятся туда, где ты сейчас.", "Сначала сбивай ныряющих — они самые опасные.", "⚡ даёт двойной выстрел на 12 секунд.", "Босс уязвим всегда, но стреляет веером — держись у края."],
    modes: [
      { id: "easy", label: "Легко", sub: "5 жизней, враги медленнее" },
      { id: "", label: "Нормально", sub: "3 жизни" },
      { id: "hard", label: "Хардкор", sub: "2 жизни, плотный огонь" },
    ],

    create(ctx) {
      const cvs = document.createElement("canvas");
      cvs.className = "sp-cvs";
      ctx.root.append(cvs);
      const g = cvs.getContext("2d");

      const DIFF = { easy: { lives: 5, fire: 0.6, sp: 0.8 }, "": { lives: 3, fire: 1, sp: 1 }, hard: { lives: 2, fire: 1.5, sp: 1.2 } };
      const D = () => DIFF[ctx.mode] || DIFF[""];

      let W = 360, H = 600, dpr = 1, raf = 0, last = 0;
      let ship, shots = [], foes = [], bolts = [], items = [], parts = [], stars = [], pops = [];
      let score = 0, lives = 3, wave = 0, t = 0, fireT = 0, dbl = 0, shield = 0, inv = 0, st = "idle", waveT = 0, flash = 0, kx = 0;
      const ES = () => W * 0.09; // размер врага

      function fit() {
        const { w, h } = ctx.size();
        const oW = W, oH = H;
        W = Math.floor(Math.min(w, 520));
        H = Math.floor(Math.min(h, W * 1.9));
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        cvs.width = W * dpr; cvs.height = H * dpr;
        cvs.style.width = W + "px"; cvs.style.height = H + "px";
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        if (ship) { ship.x *= W / oW; ship.tx *= W / oW; ship.y = H * 0.88; }
        stars = Array.from({ length: 70 }, () => ({ x: Math.random() * W, y: Math.random() * H, s: Math.random() * 1.6 + 0.4, v: Math.random() * 0.6 + 0.2 }));
        void oH;
        draw();
      }

      function nextWave() {
        wave++;
        waveT = 1.6;
        pops.push({ x: W / 2, y: H * 0.4, txt: wave % 5 === 0 ? "БОСС!" : "ВОЛНА " + wave, t: 0, big: true });
        if (wave % 5 === 0) {
          foes.push({ k: "boss", x: W / 2, y: -ES() * 2, bx: W / 2, by: H * 0.18, hp: KINDS.boss.hp + wave * 4, max: KINDS.boss.hp + wave * 4, ph: 0, dive: null, size: ES() * 2.6 });
          ctx.sfx("boom");
          return;
        }
        // Строй: ряды пришельцев
        const rows = Math.min(5, 2 + Math.floor(wave / 2)), cols = Math.min(7, 4 + Math.floor(wave / 3));
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const k = r === 0 && wave > 1 ? "ufo" : r % 2 ? "alien" : "drone";
          const bx = W * (0.5 + (c - (cols - 1) / 2) * 0.12), by = H * 0.08 + r * ES() * 1.1;
          foes.push({ k, x: bx, y: by - H * 0.5, bx, by, hp: KINDS[k].hp, max: KINDS[k].hp, ph: Math.random() * 6, dive: null, size: ES() });
        }
      }

      function reset() {
        ship = { x: W / 2, tx: W / 2, y: H * 0.88 };
        shots = []; foes = []; bolts = []; items = []; parts = []; pops = [];
        score = 0; lives = D().lives; wave = 0; t = 0; fireT = 0; dbl = 0; shield = 0; inv = 0; flash = 0; kx = 0;
        nextWave();
      }

      function boom(x, y, col, n = 14) {
        for (let i = 0; i < n; i++) parts.push({ x, y, vx: (Math.random() - 0.5) * W * 0.6, vy: (Math.random() - 0.5) * W * 0.6, t: 0.5 + Math.random() * 0.3, c: col });
      }
      function hurt() {
        if (inv > 0) return;
        if (shield > 0) { shield = 0; inv = 1; ctx.sfx("flag"); return; }
        lives--;
        inv = 2;
        flash = 1;
        boom(ship.x, ship.y, "#3de0ff", 24);
        ctx.sfx("boom");
        ctx.vibe([60, 40, 60]);
        if (lives <= 0) { st = "dead"; ctx.over({ score, text: `Дошёл до волны ${wave}`, delay: 900 }); }
      }

      function update(dt) {
        t += dt;
        stars.forEach((s) => { s.y += s.v * H * 0.15 * dt * (st === "play" ? 1 : 0.3); if (s.y > H) { s.y = 0; s.x = Math.random() * W; } });
        parts.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.t -= dt; });
        parts = parts.filter((p) => p.t > 0);
        pops.forEach((p) => { p.t += dt; });
        pops = pops.filter((p) => p.t < (p.big ? 1.6 : 0.8));
        if (flash > 0) flash = Math.max(0, flash - dt * 2);
        if (st !== "play") return;
        if (inv > 0) inv -= dt;
        if (dbl > 0) dbl -= dt;
        if (shield > 0) shield -= dt;
        // Корабль: клавиши или палец
        if (kx) ship.tx = Math.max(W * 0.05, Math.min(W * 0.95, ship.x + kx * W * 1.2 * dt));
        ship.x += (ship.tx - ship.x) * Math.min(1, dt * 14);
        // Стрельба
        fireT -= dt;
        if (fireT <= 0) {
          fireT = 0.24;
          if (dbl > 0) { shots.push({ x: ship.x - W * 0.03, y: ship.y - 14 }, { x: ship.x + W * 0.03, y: ship.y - 14 }); }
          else shots.push({ x: ship.x, y: ship.y - 16 });
        }
        shots.forEach((s) => { s.y -= H * 1.3 * dt; });
        shots = shots.filter((s) => s.y > -20 && !s.hit);
        // Враги
        const sp = D().sp * (1 + wave * 0.04);
        if (waveT > 0) waveT -= dt;
        foes.forEach((f) => {
          f.ph += dt;
          if (f.k === "boss") {
            f.x += (W / 2 + Math.sin(f.ph * 0.8 * sp) * W * 0.3 - f.x) * Math.min(1, dt * 2);
            f.y += (f.by - f.y) * Math.min(1, dt * 1.5);
            if (Math.random() < dt * 1.1 * D().fire) {
              for (let a = -2; a <= 2; a++) bolts.push({ x: f.x, y: f.y + f.size * 0.3, vx: a * W * 0.12, vy: H * 0.38 });
              ctx.sfx("move");
            }
            return;
          }
          if (f.dive) {
            // Ныряет к кораблю по дуге, а внизу улетает и возвращается сверху
            f.dive.t += dt * sp;
            f.x += (f.dive.tx - f.x) * Math.min(1, dt * 1.2) + Math.sin(f.dive.t * 5) * W * 0.25 * dt;
            f.y += H * 0.45 * sp * dt;
            if (f.y > H + f.size) { f.y = -f.size; f.dive = null; }
          } else {
            const sway = Math.sin(t * 0.9 * sp) * W * 0.08;
            f.x += (f.bx + sway - f.x) * Math.min(1, dt * 3);
            f.y += (f.by + Math.min(H * 0.25, wave * H * 0.01) - f.y) * Math.min(1, dt * 2);
            if (waveT <= 0 && Math.random() < dt * 0.05 * sp * (1 + wave * 0.1)) f.dive = { t: 0, tx: ship.x };
          }
          if (waveT <= 0 && Math.random() < dt * 0.08 * D().fire * (1 + wave * 0.06)) bolts.push({ x: f.x, y: f.y + f.size * 0.3, vx: 0, vy: H * 0.45 * sp });
        });
        bolts.forEach((b) => { b.x += b.vx * dt; b.y += b.vy * dt; });
        bolts = bolts.filter((b) => b.y < H + 10 && !b.hit);
        items.forEach((it) => { it.y += H * 0.22 * dt; });
        items = items.filter((it) => it.y < H + 20 && !it.got);
        // Попадания по врагам
        shots.forEach((s) => {
          for (const f of foes) {
            if (f.hp <= 0) continue;
            if (Math.abs(s.x - f.x) < f.size * 0.45 && Math.abs(s.y - f.y) < f.size * 0.45) {
              s.hit = true;
              f.hp--;
              f.hitT = 0.1;
              if (f.hp <= 0) {
                score += KINDS[f.k].pts;
                ctx.score(score);
                boom(f.x, f.y, f.k === "boss" ? "#ff3df2" : "#3dff9c", f.k === "boss" ? 60 : 14);
                pops.push({ x: f.x, y: f.y, txt: "+" + KINDS[f.k].pts, t: 0 });
                ctx.sfx(f.k === "boss" ? "win" : "pop");
                if (f.k === "boss") { ctx.confetti(80); lives = Math.min(9, lives + 1); }
                if (Math.random() < 0.08 || f.k === "boss") items.push({ x: f.x, y: f.y, ...POWERS[(Math.random() * POWERS.length) | 0] });
              } else ctx.sfx("tap");
              break;
            }
          }
        });
        foes = foes.filter((f) => f.hp > 0);
        if (!foes.length && waveT <= 0) { score += wave * 50; ctx.score(score); nextWave(); }
        // Попадания по кораблю
        const sr = W * 0.045;
        bolts.forEach((b) => { if (Math.abs(b.x - ship.x) < sr && Math.abs(b.y - ship.y) < sr * 1.2) { b.hit = true; hurt(); } });
        foes.forEach((f) => {
          if (f.k !== "boss" && Math.hypot(f.x - ship.x, f.y - ship.y) < f.size * 0.45 + sr) { f.hp = 0; boom(f.x, f.y, "#ff3d6e"); hurt(); }
        });
        foes = foes.filter((f) => f.hp > 0);
        items.forEach((it) => {
          if (Math.abs(it.x - ship.x) < sr * 1.6 && Math.abs(it.y - ship.y) < sr * 1.6) {
            it.got = true;
            if (it.id === "double") dbl = 12;
            if (it.id === "shield") shield = 15;
            if (it.id === "life") lives = Math.min(9, lives + 1);
            pops.push({ x: it.x, y: it.y, txt: it.id === "double" ? "ДВОЙНОЙ!" : it.id === "shield" ? "ЩИТ!" : "+ЖИЗНЬ", t: 0 });
            ctx.sfx("win");
          }
        });
      }

      function drawShip(x, y) {
        const s = W * 0.05;
        g.shadowColor = "#3de0ff"; g.shadowBlur = 14;
        g.fillStyle = "#3de0ff";
        g.beginPath(); g.moveTo(x, y - s * 1.2); g.lineTo(x + s, y + s * 0.8); g.lineTo(x, y + s * 0.35); g.lineTo(x - s, y + s * 0.8); g.closePath(); g.fill();
        g.shadowBlur = 0;
        g.fillStyle = "#ffffff"; g.beginPath(); g.arc(x, y - s * 0.15, s * 0.25, 0, Math.PI * 2); g.fill();
        // Пламя
        g.fillStyle = (t * 20) % 2 < 1 ? "#ffe53d" : "#ff9a3d";
        g.beginPath(); g.moveTo(x - s * 0.3, y + s * 0.55); g.lineTo(x + s * 0.3, y + s * 0.55); g.lineTo(x, y + s * (1.1 + Math.random() * 0.3)); g.closePath(); g.fill();
      }

      function draw() {
        g.fillStyle = "#06030f";
        g.fillRect(0, 0, W, H);
        stars.forEach((s) => { g.globalAlpha = 0.4 + s.s * 0.3; g.fillStyle = "#fff"; g.fillRect(s.x, s.y, s.s, s.s * (st === "play" ? 3 : 1)); });
        g.globalAlpha = 1;
        // Враги
        foes.forEach((f) => {
          const S = Math.round(f.size);
          g.save();
          if (f.hitT > 0) { f.hitT -= 1 / 60; g.globalAlpha = 0.5; }
          g.drawImage(sprite(KINDS[f.k].e, S), f.x - S / 2, f.y - S / 2);
          g.restore();
          if (f.k === "boss") {
            g.fillStyle = "rgba(255,255,255,.15)"; g.fillRect(W * 0.2, 10, W * 0.6, 6);
            g.fillStyle = "#ff3df2"; g.fillRect(W * 0.2, 10, W * 0.6 * (f.hp / f.max), 6);
          }
        });
        // Выстрелы
        g.fillStyle = "#3dff9c"; g.shadowColor = "#3dff9c"; g.shadowBlur = 8;
        shots.forEach((s) => g.fillRect(s.x - 1.5, s.y - 8, 3, 12));
        g.fillStyle = "#ff3d6e"; g.shadowColor = "#ff3d6e";
        bolts.forEach((b) => { g.beginPath(); g.arc(b.x, b.y, 4, 0, Math.PI * 2); g.fill(); });
        g.shadowBlur = 0;
        // Бонусы
        items.forEach((it) => { const S = Math.round(W * 0.08); g.drawImage(sprite(it.e, S), it.x - S / 2, it.y - S / 2); });
        // Корабль
        if (ship && st !== "dead" && !(inv > 0 && Math.floor(t * 12) % 2)) {
          drawShip(ship.x, ship.y);
          if (shield > 0) { g.strokeStyle = "#3de0ff"; g.lineWidth = 2; g.globalAlpha = 0.6 + Math.sin(t * 8) * 0.3; g.beginPath(); g.arc(ship.x, ship.y, W * 0.08, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1; }
        }
        parts.forEach((p) => { g.globalAlpha = Math.max(0, p.t * 2); g.fillStyle = p.c; g.fillRect(p.x - 2, p.y - 2, 4, 4); });
        g.globalAlpha = 1;
        // Надписи
        g.textAlign = "center"; g.textBaseline = "middle";
        pops.forEach((p) => {
          g.globalAlpha = Math.max(0, 1 - p.t / (p.big ? 1.6 : 0.8));
          g.fillStyle = p.big ? "#ffe53d" : "#ffffff";
          g.font = `${Math.round(W * (p.big ? 0.1 : 0.045))}px "Russo One", sans-serif`;
          g.fillText(p.txt, p.x, p.y - (p.big ? 0 : p.t * 40));
        });
        g.globalAlpha = 1;
        // Жизни и бонусы внизу
        g.textAlign = "left";
        g.font = `${Math.round(W * 0.045)}px ${EMOJI_FONT}`;
        g.fillStyle = "#fff";
        g.fillText("❤️".repeat(Math.max(0, Math.min(lives, 6))) + (dbl > 0 ? " ⚡" : "") + (shield > 0 ? " 🛡️" : ""), 10, H - 16);
        g.textAlign = "right";
        g.font = `${Math.round(W * 0.04)}px "Russo One", sans-serif`;
        g.fillText("волна " + wave, W - 10, H - 16);
        if (flash > 0) { g.fillStyle = `rgba(255,61,110,${flash * 0.3})`; g.fillRect(0, 0, W, H); }
      }

      function loop(now) {
        const dt = Math.min(1 / 30, (now - last) / 1000);
        last = now;
        update(dt);
        draw();
        raf = requestAnimationFrame(loop);
      }
      function run() { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop); }

      // Палец: корабль летит туда, где палец (по горизонтали)
      const px = (e) => { const r = cvs.getBoundingClientRect(); return Math.max(W * 0.05, Math.min(W * 0.95, e.clientX - r.left)); };
      let down = false;
      cvs.addEventListener("pointerdown", (e) => { e.preventDefault(); down = true; if (ship) ship.tx = px(e); try { cvs.setPointerCapture(e.pointerId); } catch (_) { /* не критично */ } });
      cvs.addEventListener("pointermove", (e) => { if (ship && (down || e.pointerType === "mouse")) ship.tx = px(e); });
      const up = () => { down = false; };
      cvs.addEventListener("pointerup", up);
      cvs.addEventListener("pointercancel", up);
      const held = new Set();
      const onKeyUp = (e) => { held.delete(e.key.toLowerCase()); kx = dirOf(); };
      const dirOf = () => (["arrowright", "d", "в"].some((k) => held.has(k)) ? 1 : 0) - (["arrowleft", "a", "ф"].some((k) => held.has(k)) ? 1 : 0);
      addEventListener("keyup", onKeyUp);
      const onBlur = () => { held.clear(); kx = 0; };
      addEventListener("blur", onBlur);

      fit();
      draw();

      return {
        start() { reset(); st = "play"; ctx.score(0); run(); },
        pause() { cancelAnimationFrame(raf); onBlur(); },
        resume() { run(); },
        key(e) {
          const k = e.key.toLowerCase();
          if (!["arrowright", "d", "в", "arrowleft", "a", "ф"].includes(k)) return false;
          held.add(k); kx = dirOf();
          return true;
        },
        resize: fit,
        destroy() { cancelAnimationFrame(raf); removeEventListener("keyup", onKeyUp); removeEventListener("blur", onBlur); },
      };
    },
  });
})();
