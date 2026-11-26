/* =====================================================================
   ПРЫГАЛКА — тапай, чтобы НЛО подлетело, и пролетай между столбами.
   Скорости заданы в долях высоты поля — на любом экране играется одинаково.
   ===================================================================== */
Arcade.add({
  id: "jump", name: "Прыгалка", emoji: "🛸", color: "#ff9a3d", scoreIcon: "⭐", realtime: true,
  desc: "Тапай и пролетай между столбами",
  how: "Тапни по экрану, чтобы подлететь. Пролетай в просветы между неоновыми столбами. Чем дальше — тем быстрее.",
  modes: [
    { id: "easy", label: "Легко", sub: "широкие просветы" },
    { id: "", label: "Нормально", sub: "классика" },
    { id: "hard", label: "Хардкор", sub: "узко и быстро" },
  ],
  keys: "<kbd>Пробел</kbd>, <kbd>↑</kbd> или клик — подлететь · <kbd>P</kbd> — пауза",
  tips: ["Тапай коротко и ритмично — не зажимай.", "Держись ближе к середине просвета, а не к краю.", "Смотри на следующий столб заранее."],

  create(ctx) {
    const cvs = document.createElement("canvas");
    cvs.className = "jp-cvs";
    ctx.root.append(cvs);
    const g = cvs.getContext("2d");

    let W = 360, H = 640, dpr = 1, raf = 0, last = 0;
    let st = "idle";            // idle — ждём старта, ready — ждём первого тапа, play, dead
    let ship, pipes, score, stars = [], tt = 0, groundX = 0, flash = 0;

    const GRAV = 2.5, FLAP = -0.68, MAXV = 1.15; // в долях H в секунду
    const groundY = () => H - H * 0.07;
    const pw = () => Math.max(50, H * 0.085);
    // Сложность: ширина просвета и скорость
    const DIFF = { easy: { gap: 1.2, sp: 0.85 }, "": { gap: 1, sp: 1 }, hard: { gap: 0.88, sp: 1.18 } };
    const D = () => DIFF[ctx.mode] || DIFF[""];
    const gapH = () => H * D().gap * Math.max(0.215, 0.285 - score * 0.0035);
    const speed = () => H * D().sp * Math.min(0.5, 0.34 + score * 0.005);
    const spacing = () => Math.max(W * 0.6, H * 0.42);

    function fit() {
      const { w, h } = ctx.size();
      W = Math.floor(Math.min(w, 560));
      H = Math.floor(Math.min(h, 960));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cvs.width = W * dpr; cvs.height = H * dpr;
      cvs.style.width = W + "px"; cvs.style.height = H + "px";
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = Array.from({ length: 50 }, () => ({ x: Math.random() * W, y: Math.random() * H * 0.85, r: Math.random() * 1.4 + 0.3, s: Math.random() * 0.5 + 0.2 }));
      if (st === "idle" || !ship) reset();
      draw();
    }

    function reset() {
      ship = { x: W * 0.3, y: H * 0.45, vy: 0, a: 0 };
      pipes = [];
      score = 0;
    }

    function addPipe(x) {
      const gh = gapH();
      const prev = pipes.length ? pipes[pipes.length - 1].gy : H * 0.45;
      const lo = H * 0.12 + gh / 2, hi = groundY() - H * 0.06 - gh / 2;
      let gy = lo + Math.random() * (hi - lo);
      gy = Math.max(prev - H * 0.3, Math.min(prev + H * 0.3, gy)); // без невозможных перепадов
      pipes.push({ x, gy, gh, passed: false });
    }

    function flap() {
      if (!ctx.running) return;
      if (st === "ready") { st = "play"; addPipe(W + 30); }
      if (st !== "play") return;
      ship.vy = FLAP * H;
      ctx.sfx("jump");
    }

    function die() {
      st = "dead";
      flash = 1;
      ctx.sfx("boom");
      ctx.vibe([60, 30, 60]);
      ctx.over({ score, delay: 650 });
    }

    function update(dt) {
      tt += dt;
      const sp = st === "play" ? speed() : H * 0.2;
      groundX = (groundX + sp * dt) % 40;
      stars.forEach((s) => { s.x -= sp * s.s * 0.15 * dt; if (s.x < 0) s.x += W; });
      if (flash > 0) flash = Math.max(0, flash - dt * 3);

      if (st === "ready" || st === "idle") {
        ship.y = H * 0.45 + Math.sin(tt * 3) * H * 0.015; // покачивается, ждёт тапа
        ship.a = 0;
        return;
      }
      if (st === "dead") {
        // Падает после столкновения
        if (ship.y < groundY() - H * 0.02) { ship.vy = Math.min(MAXV * H, ship.vy + GRAV * H * dt); ship.y += ship.vy * dt; ship.a = Math.min(1.2, ship.a + dt * 4); }
        return;
      }
      ship.vy = Math.min(MAXV * H, ship.vy + GRAV * H * dt);
      ship.y += ship.vy * dt;
      ship.a = Math.max(-0.4, Math.min(0.9, ship.vy / (H * 1.2)));
      const r = H * 0.026;
      if (ship.y - r < 0) { ship.y = r; ship.vy = 0; }

      pipes.forEach((p) => { p.x -= sp * dt; });
      const lastP = pipes[pipes.length - 1];
      if (lastP && lastP.x < W - spacing()) addPipe(lastP.x + spacing());
      while (pipes.length && pipes[0].x + pw() < -10) pipes.shift();

      // Очки и столкновения (хитбокс чуть меньше картинки — так честнее)
      const hr = r * 0.82;
      for (const p of pipes) {
        if (!p.passed && p.x + pw() < ship.x - hr) {
          p.passed = true;
          score++;
          ctx.score(score);
          ctx.sfx("pop");
        }
        if (ship.x + hr > p.x && ship.x - hr < p.x + pw()) {
          if (ship.y - hr < p.gy - p.gh / 2 || ship.y + hr > p.gy + p.gh / 2) return die();
        }
      }
      if (ship.y + r > groundY()) { ship.y = groundY() - r; return die(); }
    }

    function drawShip() {
      const r = H * 0.026;
      g.save();
      g.translate(ship.x, ship.y);
      g.rotate(ship.a * 0.5);
      // Луч снизу
      g.fillStyle = "rgba(61,224,255,.12)";
      g.beginPath(); g.moveTo(-r * 0.6, r * 0.3); g.lineTo(r * 0.6, r * 0.3); g.lineTo(r * 1.1, r * 2.2); g.lineTo(-r * 1.1, r * 2.2); g.fill();
      // Купол
      g.fillStyle = "rgba(61,224,255,.75)";
      g.shadowColor = "#3de0ff"; g.shadowBlur = 12;
      g.beginPath(); g.ellipse(0, -r * 0.25, r * 0.62, r * 0.62, 0, Math.PI, 0); g.fill();
      // Корпус
      g.fillStyle = "#ff9a3d";
      g.shadowColor = "#ff9a3d"; g.shadowBlur = 16;
      g.beginPath(); g.ellipse(0, 0, r * 1.45, r * 0.5, 0, 0, Math.PI * 2); g.fill();
      g.shadowBlur = 0;
      // Огоньки
      const blink = Math.floor(tt * 6) % 3;
      [-0.85, 0, 0.85].forEach((k, i) => {
        g.fillStyle = i === blink ? "#ffffff" : "#ffe53d";
        g.beginPath(); g.arc(k * r, r * 0.08, r * 0.15, 0, Math.PI * 2); g.fill();
      });
      // Пилот: два глаза в куполе
      g.fillStyle = "#0b0614";
      g.beginPath(); g.arc(-r * 0.18, -r * 0.45, r * 0.09, 0, Math.PI * 2); g.arc(r * 0.18, -r * 0.45, r * 0.09, 0, Math.PI * 2); g.fill();
      g.restore();
    }

    function draw() {
      g.clearRect(0, 0, W, H);
      // Звёзды
      g.fillStyle = "#ffffff";
      stars.forEach((s) => { g.globalAlpha = 0.25 + s.s; g.beginPath(); g.arc(s.x, s.y, s.r, 0, Math.PI * 2); g.fill(); });
      g.globalAlpha = 1;
      // Столбы
      const w = pw();
      g.lineWidth = 3;
      for (const p of pipes || []) {
        const top = p.gy - p.gh / 2, bot = p.gy + p.gh / 2;
        g.fillStyle = "rgba(255,61,242,.16)";
        g.strokeStyle = "#ff3df2";
        g.shadowColor = "#ff3df2"; g.shadowBlur = 14;
        g.fillRect(p.x, -4, w, top + 4); g.strokeRect(p.x, -4, w, top + 4);
        g.fillRect(p.x, bot, w, groundY() - bot); g.strokeRect(p.x, bot, w, groundY() - bot);
        // «Шапки» столбов
        g.fillStyle = "#ff3df2";
        g.fillRect(p.x - 4, top - 10, w + 8, 10);
        g.fillRect(p.x - 4, bot, w + 8, 10);
        g.shadowBlur = 0;
      }
      // Земля: неоновая линия и бегущие полоски
      const gy = groundY();
      g.fillStyle = "rgba(61,224,255,.08)";
      g.fillRect(0, gy, W, H - gy);
      g.strokeStyle = "#3de0ff";
      g.shadowColor = "#3de0ff"; g.shadowBlur = 10;
      g.beginPath(); g.moveTo(0, gy); g.lineTo(W, gy); g.stroke();
      g.shadowBlur = 0;
      g.strokeStyle = "rgba(61,224,255,.35)";
      g.lineWidth = 2;
      g.beginPath();
      for (let x = -groundX; x < W + 40; x += 40) { g.moveTo(x, gy + 6); g.lineTo(x - 16, H); }
      g.stroke();

      if (ship) drawShip();

      // Большой счёт сверху
      if (st === "play" || st === "dead") {
        g.font = `${Math.round(H * 0.08)}px "Russo One", sans-serif`;
        g.textAlign = "center"; g.textBaseline = "top";
        g.fillStyle = "rgba(255,255,255,.9)";
        g.shadowColor = "#ff9a3d"; g.shadowBlur = 16;
        g.fillText(score, W / 2, H * 0.06);
        g.shadowBlur = 0;
      }
      if (st === "ready") {
        g.font = `800 ${Math.round(H * 0.032)}px Nunito, sans-serif`;
        g.textAlign = "center"; g.textBaseline = "middle";
        g.fillStyle = "rgba(255,255,255,.85)";
        g.fillText("тапни, чтобы взлететь", W / 2, H * 0.62);
      }
      if (flash > 0) { g.fillStyle = `rgba(255,255,255,${flash * 0.6})`; g.fillRect(0, 0, W, H); }
    }

    function loop(now) {
      const dt = Math.min(1 / 30, (now - last) / 1000);
      last = now;
      update(dt);
      draw();
      raf = requestAnimationFrame(loop);
    }
    function run() { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop); }

    // Тап по всему полю
    cvs.addEventListener("pointerdown", (e) => { e.preventDefault(); flap(); });

    fit();
    run(); // фон живёт и до старта

    return {
      start() { reset(); st = "ready"; flash = 0; ctx.score(0); run(); },
      pause() { cancelAnimationFrame(raf); },
      resume() { run(); },
      key(e) { if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "ц") { flap(); return true; } return false; },
      resize: fit,
      destroy() { cancelAnimationFrame(raf); },
    };
  },
});
