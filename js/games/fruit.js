/* =====================================================================
   НАРЕЗКА — фрукты подлетают снизу, режь их свайпом.
   Классика: 3 упущенных фрукта или бомба — конец.
   Дзен: без бомб, 90 секунд — набери как можно больше.
   ===================================================================== */
(() => {
  const FRUITS = [
    { e: "🍉", c: "#ff3d6e" }, { e: "🍊", c: "#ff9a3d" }, { e: "🍎", c: "#ff3d3d" }, { e: "🍍", c: "#ffe53d" },
    { e: "🥝", c: "#7dff3d" }, { e: "🍑", c: "#ffb07a" }, { e: "🍋", c: "#fff23d" }, { e: "🍇", c: "#a855ff" },
    { e: "🥥", c: "#ffffff" }, { e: "🍓", c: "#ff3d6e" },
  ];
  const EMOJI_FONT = '"Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif';
  // Эмодзи рисуем один раз в маленький холст — потом быстро режем на половинки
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
  // Расстояние от точки до отрезка — для попадания свайпом
  function segDist(px, py, ax, ay, bx, by) {
    const dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy;
    let t = l ? ((px - ax) * dx + (py - ay) * dy) / l : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(px - ax - t * dx, py - ay - t * dy);
  }

  Arcade.add({
    id: "fruit", name: "Нарезка", emoji: "🍉", color: "#ff3d6e", scoreIcon: "🍉", realtime: true,
    desc: "Режь фрукты свайпом, не задень бомбу",
    how: "Проводи пальцем по экрану — режешь фрукты. Три и больше за один взмах — комбо! Не режь бомбы 💣 и не роняй фрукты.",
    keys: "Зажми левую кнопку мыши и веди по фруктам · <kbd>P</kbd> — пауза",
    tips: ["Режь длинными взмахами — так проще собрать комбо.", "Бомбу обводи стороной: даже кончик взмаха её взорвёт.", "Фрукты наверху на миг зависают — это лучший момент для удара."],
    modes: [
      { id: "", label: "Классика", sub: "3 жизни и бомбы" },
      { id: "zen", label: "Дзен", sub: "90 секунд, без бомб" },
    ],

    create(ctx) {
      const cvs = document.createElement("canvas");
      cvs.className = "fr-cvs";
      ctx.root.append(cvs);
      const g = cvs.getContext("2d");

      let W = 360, H = 600, dpr = 1, raf = 0, last = 0;
      let items = [], halves = [], drops = [], trail = [], pops = [];
      let score = 0, lives = 3, timeLeft = 90, spawnT = 0, t = 0, st = "idle", flash = 0, down = false;
      const R = () => W * 0.085; // радиус фрукта
      const zen = () => ctx.mode === "zen";

      function fit() {
        const { w, h } = ctx.size();
        W = Math.floor(Math.min(w, 560));
        H = Math.floor(Math.min(h, W * 1.9));
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        cvs.width = W * dpr; cvs.height = H * dpr;
        cvs.style.width = W + "px"; cvs.style.height = H + "px";
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        draw();
      }

      function launch() {
        // Волна: от 1 до 5 предметов, иногда бомба
        const n = 1 + Math.floor(Math.random() * Math.min(5, 1 + t / 12));
        for (let k = 0; k < n; k++) {
          const bomb = !zen() && Math.random() < Math.min(0.22, 0.08 + t * 0.002);
          const f = FRUITS[(Math.random() * FRUITS.length) | 0];
          const x = W * (0.15 + Math.random() * 0.7);
          const peak = H * (0.15 + Math.random() * 0.35);           // докуда долетит
          const grav = H * 1.1;
          const vy = -Math.sqrt(2 * grav * (H + R() - peak));
          const vx = (W / 2 - x) * (0.3 + Math.random() * 0.5) / 1.4;
          items.push({ x, y: H + R(), vx, vy, grav, rot: 0, vr: (Math.random() - 0.5) * 5, bomb, e: bomb ? "💣" : f.e, c: f.c, delay: k * 0.18 });
        }
        ctx.sfx("jump");
      }

      function slice(it, ang) {
        it.dead = true;
        if (it.bomb) {
          flash = 1;
          ctx.sfx("boom");
          ctx.vibe([90, 40, 140]);
          for (let i = 0; i < 40; i++) drops.push({ x: it.x, y: it.y, vx: (Math.random() - 0.5) * W, vy: (Math.random() - 0.5) * W, t: 0.8, c: Math.random() < 0.5 ? "#ffe53d" : "#ff3d6e", s: 4 });
          st = "dead";
          return ctx.over({ score, title: "Бах! 💣", text: "Задел бомбу", delay: 900 });
        }
        const n = { x: Math.cos(ang + Math.PI / 2), y: Math.sin(ang + Math.PI / 2) };
        [-1, 1].forEach((s) => halves.push({ x: it.x, y: it.y, vx: it.vx * 0.5 + n.x * s * W * 0.25, vy: it.vy * 0.4 + n.y * s * W * 0.25, rot: ang, vr: s * 4, side: s, e: it.e, grav: it.grav, t: 0 }));
        for (let i = 0; i < 14; i++) drops.push({ x: it.x, y: it.y, vx: (Math.random() - 0.5) * W * 0.8, vy: (Math.random() - 0.7) * W * 0.8, t: 0.6, c: it.c, s: 3 + Math.random() * 3 });
        score++;
        ctx.score(score);
        ctx.sfx("pop");
        ctx.vibe(10);
      }

      function update(dt) {
        if (flash > 0) flash = Math.max(0, flash - dt * 2);
        drops.forEach((d) => { d.x += d.vx * dt; d.y += d.vy * dt; d.vy += H * 1.2 * dt; d.t -= dt; });
        drops = drops.filter((d) => d.t > 0);
        halves.forEach((h) => { h.vy += h.grav * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.rot += h.vr * dt; h.t += dt; });
        halves = halves.filter((h) => h.y < H + R() * 2);
        pops.forEach((p) => { p.t += dt; });
        pops = pops.filter((p) => p.t < 1);
        const now = performance.now();
        trail = trail.filter((p) => now - p.t < 140);
        if (st !== "play") return;
        t += dt;
        if (zen()) {
          timeLeft -= dt;
          if (timeLeft <= 0) { timeLeft = 0; st = "dead"; return ctx.over({ score, text: "Время вышло!" }); }
        }
        spawnT -= dt;
        if (spawnT <= 0) { launch(); spawnT = Math.max(0.75, 2 - t * 0.012) + Math.random() * 0.6; }
        items.forEach((it) => {
          if (it.delay > 0) { it.delay -= dt; return; }
          it.vy += it.grav * dt; it.x += it.vx * dt; it.y += it.vy * dt; it.rot += it.vr * dt;
        });
        // Упустил фрукт — минус жизнь (в классике)
        items.forEach((it) => {
          if (!it.dead && it.vy > 0 && it.y > H + R()) {
            it.dead = true;
            if (!it.bomb && !zen()) {
              lives--;
              ctx.sfx("over");
              ctx.vibe(40);
              pops.push({ x: it.x, y: H - 30, txt: "✖", t: 0, c: "#ff3d6e" });
              if (lives <= 0) { st = "dead"; ctx.over({ score, text: "Упустил три фрукта", delay: 500 }); }
            }
          }
        });
        items = items.filter((it) => !it.dead);
      }

      // Свайп: проверяем каждый отрезок следа
      let swipeHits = 0, swipeT = 0;
      function cut(ax, ay, bx, by) {
        if (st !== "play" || !ctx.running) return;
        const ang = Math.atan2(by - ay, bx - ax);
        if (Math.hypot(bx - ax, by - ay) < 3) return;
        items.forEach((it) => {
          if (it.dead || it.delay > 0 || st !== "play") return;
          if (segDist(it.x, it.y, ax, ay, bx, by) < R() * 0.95) {
            slice(it, ang);
            if (!it.bomb) {
              swipeHits++;
              if (swipeHits >= 3 && performance.now() - swipeT < 600) {
                score += swipeHits - 2;
                ctx.score(score);
                pops.push({ x: it.x, y: it.y - R(), txt: `КОМБО ×${swipeHits}!`, t: 0, c: "#ffe53d" });
                ctx.sfx("clear");
              }
            }
          }
        });
      }

      function draw() {
        g.clearRect(0, 0, W, H);
        // Деревянная доска в неоне
        const bg = g.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, "#1a0b2e"); bg.addColorStop(1, "#2e0f2a");
        g.fillStyle = bg; g.fillRect(0, 0, W, H);
        g.strokeStyle = "rgba(255,255,255,.035)"; g.lineWidth = 2;
        for (let y = 30; y < H; y += 46) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y + 8); g.stroke(); }
        // Брызги
        drops.forEach((d) => { g.globalAlpha = Math.max(0, d.t * 1.6); g.fillStyle = d.c; g.beginPath(); g.arc(d.x, d.y, d.s, 0, Math.PI * 2); g.fill(); });
        g.globalAlpha = 1;
        const S = Math.round(R() * 2.3);
        // Половинки
        halves.forEach((h) => {
          const img = sprite(h.e, S);
          g.save(); g.translate(h.x, h.y); g.rotate(h.rot);
          // Разрез идёт вдоль взмаха: оставляем верхнюю или нижнюю половинку
          g.beginPath(); g.rect(-S / 2, h.side < 0 ? -S / 2 : 0, S, S / 2); g.clip();
          g.drawImage(img, -S / 2, -S / 2);
          g.restore();
        });
        // Целые фрукты и бомбы
        items.forEach((it) => {
          if (it.delay > 0) return;
          g.save(); g.translate(it.x, it.y); g.rotate(it.rot);
          if (it.bomb) { g.shadowColor = "#ff3d6e"; g.shadowBlur = 18 + Math.sin(t * 20) * 8; }
          g.drawImage(sprite(it.e, S), -S / 2, -S / 2);
          g.restore();
        });
        // След клинка
        if (trail.length > 1) {
          g.lineCap = "round"; g.lineJoin = "round";
          for (let i = 1; i < trail.length; i++) {
            const k = i / trail.length;
            g.strokeStyle = `rgba(200,240,255,${k})`;
            g.shadowColor = "#3de0ff"; g.shadowBlur = 12;
            g.lineWidth = 2 + k * 7;
            g.beginPath(); g.moveTo(trail[i - 1].x, trail[i - 1].y); g.lineTo(trail[i].x, trail[i].y); g.stroke();
          }
          g.shadowBlur = 0;
        }
        // Надписи
        g.textAlign = "center"; g.textBaseline = "middle";
        pops.forEach((p) => {
          g.globalAlpha = Math.max(0, 1 - p.t);
          g.fillStyle = p.c;
          g.font = `${Math.round(W * 0.07)}px "Russo One", sans-serif`;
          g.fillText(p.txt, p.x, p.y - p.t * 40);
        });
        g.globalAlpha = 1;
        // Жизни или таймер
        g.font = `${Math.round(W * 0.06)}px "Russo One", sans-serif`;
        g.textAlign = "right";
        if (zen()) { g.fillStyle = timeLeft < 10 ? "#ff3d6e" : "#fff"; g.fillText("⏱ " + Math.ceil(timeLeft), W - 12, 24); }
        else { g.fillStyle = "#ff3d6e"; g.fillText("✖".repeat(3 - Math.max(0, lives)) + "○".repeat(Math.max(0, lives)), W - 12, 24); }
        if (flash > 0) { g.fillStyle = `rgba(255,255,255,${flash * 0.8})`; g.fillRect(0, 0, W, H); }
      }

      function loop(now) {
        const dt = Math.min(1 / 30, (now - last) / 1000);
        last = now;
        update(dt);
        draw();
        raf = requestAnimationFrame(loop);
      }
      function run() { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop); }

      const pos = (e) => { const r = cvs.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
      cvs.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        down = true; swipeHits = 0; swipeT = performance.now();
        const p = pos(e);
        trail = [{ ...p, t: performance.now() }];
        try { cvs.setPointerCapture(e.pointerId); } catch (_) { /* не критично */ }
      });
      cvs.addEventListener("pointermove", (e) => {
        if (!down) return;
        const p = pos(e), prev = trail[trail.length - 1];
        trail.push({ ...p, t: performance.now() });
        if (prev) cut(prev.x, prev.y, p.x, p.y);
      });
      const up = () => { down = false; };
      cvs.addEventListener("pointerup", up);
      cvs.addEventListener("pointercancel", up);

      fit();

      return {
        start() {
          items = []; halves = []; drops = []; trail = []; pops = [];
          score = 0; lives = 3; timeLeft = 90; spawnT = 0.6; t = 0; flash = 0; st = "play";
          ctx.score(0);
          run();
        },
        pause() { cancelAnimationFrame(raf); down = false; },
        resume() { run(); },
        resize: fit,
        destroy() { cancelAnimationFrame(raf); },
      };
    },
  });
})();
