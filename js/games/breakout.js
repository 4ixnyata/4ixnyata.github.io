/* =====================================================================
   РАЗБИВАШКА — веди платформу пальцем, мяч разбивает кирпичи.
   Из кирпичей падают бонусы: шире платформа, три мяча, замедление, +жизнь.
   ===================================================================== */
(() => {
  const COLS = 10;
  const COLORS = ["#ff3d6e", "#ff9a3d", "#ffe53d", "#3dff9c", "#3de0ff", "#a855ff", "#ff3df2"];
  const POWERS = [
    { id: "wide", ch: "↔", col: "#3de0ff" },
    { id: "multi", ch: "●●", col: "#ff3df2" },
    { id: "slow", ch: "🐢", col: "#3dff9c" },
    { id: "life", ch: "♥", col: "#ff3d6e" },
  ];

  // Раскладки уровней: строки, цифра = прочность кирпича, «.» = пусто
  const LAYOUTS = [
    ["1111111111", "1111111111", "1111111111", "1111111111", "1111111111"],
    ["....11....", "...1111...", "..111111..", ".11111111.", "1111111111", "2222222222"],
    ["2.2.2.2.2.", ".1.1.1.1.1", "2.2.2.2.2.", ".1.1.1.1.1", "2.2.2.2.2.", ".1.1.1.1.1"],
    ["1111111111", "1........1", "1.222222.1", "1.2....2.1", "1.222222.1", "1........1", "1111111111"],
    ["33.3333.33", "22.2222.22", "1111111111", "..111111..", "2222222222", "3333333333"],
  ];

  Arcade.add({
    id: "breakout", name: "Разбивашка", emoji: "💥", color: "#4d8bff", scoreIcon: "⭐", realtime: true,
    desc: "Отбивай мяч, круши кирпичи",
    how: "Веди пальцем по полю — платформа едет за ним. Тап — запустить мяч. Лови падающие бонусы.",
    modes: [
      { id: "easy", label: "Легко", sub: "широкая платформа, 5 жизней" },
      { id: "", label: "Нормально", sub: "3 жизни" },
      { id: "hard", label: "Хардкор", sub: "узкая платформа, быстрый мяч" },
    ],
    keys: "<kbd>←</kbd><kbd>→</kbd> или мышь — платформа · <kbd>Пробел</kbd> — запустить мяч · <kbd>P</kbd> — пауза",
    tips: ["Край платформы отбивает мяч под острым углом — так проще достать угловые кирпичи.", "Лови бонусы: ширина, замедление, лишняя жизнь и мультимяч.", "Пробей дыру сбоку — мяч сам разнесёт кирпичи сверху."],

    create(ctx) {
      const cvs = document.createElement("canvas");
      cvs.className = "bo-cvs";
      ctx.root.append(cvs);
      const g = cvs.getContext("2d");

      let W = 360, Hh = 600, dpr = 1, raf = 0, last = 0;
      let bricks = [], balls = [], drops = [], parts = [];
      let pad = { x: 180, w: 70, target: 180 }, wideT = 0, slowT = 0;
      let score = 0, lives = 3, level = 0, stuck = true, alive = false, keyDir = 0;

      const BR = () => W * 0.016 + 3;         // радиус мяча
      const padY = () => Hh - Hh * 0.08;
      // Сложность: ширина платформы, скорость мяча, жизни
      const DIFF = { easy: { pad: 0.27, sp: 0.8, lives: 5 }, "": { pad: 0.2, sp: 1, lives: 3 }, hard: { pad: 0.15, sp: 1.25, lives: 2 } };
      const D = () => DIFF[ctx.mode] || DIFF[""];
      const baseSpeed = () => Hh * D().sp * (0.62 + Math.min(0.3, level * 0.06));

      function fit() {
        const { w, h } = ctx.size();
        W = Math.floor(Math.min(w, 520));
        Hh = Math.floor(Math.min(h, W * 1.75));
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        cvs.width = W * dpr; cvs.height = Hh * dpr;
        cvs.style.width = W + "px"; cvs.style.height = Hh + "px";
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        layoutBricks();
        pad.w = W * D().pad * (wideT > 0 ? 1.5 : 1);
        draw();
      }

      function makeLevel() {
        const L = LAYOUTS[level % LAYOUTS.length];
        const bonus = Math.floor(level / LAYOUTS.length); // по второму кругу кирпичи крепче
        bricks = [];
        L.forEach((row, r) => [...row].forEach((ch, c) => {
          if (ch === ".") return;
          const hp = Math.min(4, +ch + bonus);
          bricks.push({ r, c, hp, max: hp, col: COLORS[(r + level) % COLORS.length] });
        }));
        layoutBricks();
      }
      function layoutBricks() {
        const m = W * 0.03, gap = 4;
        const bw = (W - m * 2 - gap * (COLS - 1)) / COLS, bh = Math.max(12, bw * 0.42);
        bricks.forEach((b) => { b.x = m + b.c * (bw + gap); b.y = Hh * 0.1 + b.r * (bh + gap); b.w = bw; b.h = bh; });
      }
      function newBall() {
        balls = [{ x: pad.x, y: padY() - BR() - 1, vx: 0, vy: 0 }];
        stuck = true;
      }
      function launch() {
        if (!stuck || !alive || !ctx.running) return;
        stuck = false;
        const a = (Math.random() * 0.6 - 0.3);
        const s = baseSpeed();
        balls[0].vx = Math.sin(a) * s; balls[0].vy = -Math.cos(a) * s;
        ctx.sfx("jump");
      }

      function burst(x, y, col) {
        for (let i = 0; i < 10; i++) parts.push({ x, y, vx: (Math.random() - 0.5) * 240, vy: (Math.random() - 0.5) * 240, t: 0.5, col });
      }
      function hitBrick(b) {
        b.hp--;
        if (b.hp <= 0) {
          score += 10 * b.max;
          burst(b.x + b.w / 2, b.y + b.h / 2, b.col);
          if (Math.random() < 0.13) {
            const pw = POWERS[(Math.random() * POWERS.length) | 0];
            drops.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, ...pw });
          }
          ctx.sfx("pop");
        } else { score += 5; ctx.sfx("tap"); }
        ctx.score(score);
      }
      function power(p) {
        ctx.sfx("clear");
        ctx.vibe(20);
        if (p.id === "wide") { wideT = 12; pad.w = W * D().pad * 1.5; }
        if (p.id === "slow") { slowT = 8; }
        if (p.id === "life") { lives++; }
        if (p.id === "multi" && !stuck) {
          const src = balls[0];
          const s = Math.hypot(src.vx, src.vy);
          [-0.5, 0.5].forEach((da) => {
            const a = Math.atan2(src.vx, -src.vy) + da;
            balls.push({ x: src.x, y: src.y, vx: Math.sin(a) * s, vy: -Math.abs(Math.cos(a) * s) });
          });
        }
      }

      function update(dt) {
        // Платформа догоняет палец/мышь
        if (keyDir) pad.target = pad.x + keyDir * W * 1.4 * dt;
        pad.target = Math.max(pad.w / 2, Math.min(W - pad.w / 2, pad.target));
        pad.x += (pad.target - pad.x) * Math.min(1, dt * 22);
        if (wideT > 0) { wideT -= dt; if (wideT <= 0) pad.w = W * D().pad; }
        if (slowT > 0) slowT -= dt;
        const k = slowT > 0 ? 0.6 : 1;
        const r = BR(), py = padY();

        if (stuck) { balls[0].x = pad.x; balls[0].y = py - r - 1; }
        else {
          for (const b of balls) {
            // Несколько маленьких шагов — мяч не пролетает сквозь кирпичи
            const steps = Math.ceil((Math.hypot(b.vx, b.vy) * dt * k) / (r * 0.8));
            for (let s = 0; s < steps; s++) {
              b.x += (b.vx * dt * k) / steps;
              b.y += (b.vy * dt * k) / steps;
              if (b.x < r) { b.x = r; b.vx = Math.abs(b.vx); ctx.sfx("move"); }
              if (b.x > W - r) { b.x = W - r; b.vx = -Math.abs(b.vx); ctx.sfx("move"); }
              if (b.y < r) { b.y = r; b.vy = Math.abs(b.vy); ctx.sfx("move"); }
              // Платформа: угол отскока зависит от места удара
              if (b.vy > 0 && b.y + r >= py && b.y + r <= py + 14 && Math.abs(b.x - pad.x) <= pad.w / 2 + r) {
                const off = (b.x - pad.x) / (pad.w / 2);
                const a = Math.max(-1, Math.min(1, off)) * 1.05;
                const sp = Math.min(baseSpeed() * 1.35, Math.hypot(b.vx, b.vy) * 1.01);
                b.vx = Math.sin(a) * sp; b.vy = -Math.cos(a) * sp;
                b.y = py - r;
                ctx.sfx("place");
                ctx.vibe(8);
              }
              // Кирпичи
              for (const br of bricks) {
                if (br.hp <= 0) continue;
                if (b.x + r < br.x || b.x - r > br.x + br.w || b.y + r < br.y || b.y - r > br.y + br.h) continue;
                const ox = Math.min(b.x + r - br.x, br.x + br.w - (b.x - r));
                const oy = Math.min(b.y + r - br.y, br.y + br.h - (b.y - r));
                if (ox < oy) { b.vx = -b.vx; b.x += b.vx > 0 ? ox : -ox; } else { b.vy = -b.vy; b.y += b.vy > 0 ? oy : -oy; }
                hitBrick(br);
                break;
              }
            }
          }
          bricks = bricks.filter((br) => br.hp > 0);
          balls = balls.filter((b) => b.y - r < Hh);
          if (!balls.length) {
            lives--;
            ctx.sfx("boom");
            ctx.vibe(80);
            if (lives <= 0) { alive = false; draw(); return ctx.over({ score, delay: 400 }); }
            wideT = 0; slowT = 0; pad.w = W * D().pad; drops = [];
            newBall();
          }
          if (!bricks.length) {
            level++;
            score += 100;
            ctx.score(score);
            ctx.sfx("win");
            ctx.confetti(60);
            drops = [];
            makeLevel();
            newBall();
          }
        }
        // Бонусы падают
        drops.forEach((d) => { d.y += Hh * 0.28 * dt; });
        drops = drops.filter((d) => {
          if (d.y > py - 6 && d.y < py + 16 && Math.abs(d.x - pad.x) < pad.w / 2 + 12) { power(d); return false; }
          return d.y < Hh + 20;
        });
        parts.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 400 * dt; p.t -= dt; });
        parts = parts.filter((p) => p.t > 0);
      }

      function draw() {
        g.clearRect(0, 0, W, Hh);
        const r = BR();
        // Кирпичи
        for (const b of bricks) {
          g.fillStyle = b.col;
          g.globalAlpha = 0.35 + 0.65 * (b.hp / b.max);
          g.shadowColor = b.col; g.shadowBlur = 8;
          g.beginPath();
          if (g.roundRect) g.roundRect(b.x, b.y, b.w, b.h, 4); else g.rect(b.x, b.y, b.w, b.h);
          g.fill();
          g.shadowBlur = 0;
          g.globalAlpha = 1;
          g.fillStyle = "rgba(255,255,255,.35)";
          g.fillRect(b.x + 3, b.y + 2, b.w - 6, 2);
          if (b.hp > 1) { g.fillStyle = "#0b0614"; g.font = `800 ${Math.round(b.h * 0.7)}px Nunito`; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText(b.hp, b.x + b.w / 2, b.y + b.h / 2 + 1); }
        }
        // Частицы
        parts.forEach((p) => { g.globalAlpha = p.t * 2; g.fillStyle = p.col; g.fillRect(p.x, p.y, 3, 3); });
        g.globalAlpha = 1;
        // Бонусы
        g.textAlign = "center"; g.textBaseline = "middle";
        drops.forEach((d) => {
          g.fillStyle = d.col; g.shadowColor = d.col; g.shadowBlur = 12;
          g.beginPath(); g.arc(d.x, d.y, 12, 0, Math.PI * 2); g.fill();
          g.shadowBlur = 0;
          g.fillStyle = "#0b0614"; g.font = "900 12px Nunito";
          g.fillText(d.ch, d.x, d.y + 1);
        });
        // Платформа
        const py = padY();
        g.fillStyle = wideT > 0 ? "#3de0ff" : "#ff3df2";
        g.shadowColor = g.fillStyle; g.shadowBlur = 16;
        g.beginPath();
        if (g.roundRect) g.roundRect(pad.x - pad.w / 2, py, pad.w, 12, 6); else g.rect(pad.x - pad.w / 2, py, pad.w, 12);
        g.fill();
        g.shadowBlur = 0;
        // Мячи
        g.fillStyle = "#ffffff";
        g.shadowColor = slowT > 0 ? "#3dff9c" : "#3de0ff"; g.shadowBlur = 14;
        balls.forEach((b) => { g.beginPath(); g.arc(b.x, b.y, r, 0, Math.PI * 2); g.fill(); });
        g.shadowBlur = 0;
        // Жизни и уровень
        g.textAlign = "left"; g.textBaseline = "top";
        g.font = "800 14px Nunito"; g.fillStyle = "#ff3d6e";
        g.fillText("♥".repeat(Math.max(0, Math.min(lives, 8))), 10, 8);
        g.textAlign = "right"; g.fillStyle = "#a99bc9";
        g.fillText("уровень " + (level + 1), W - 10, 8);
        if (stuck && alive) {
          g.textAlign = "center"; g.fillStyle = "rgba(255,255,255,.85)"; g.font = "800 16px Nunito";
          g.fillText("тапни, чтобы запустить мяч", W / 2, Hh * 0.62);
        }
      }

      function loop(now) {
        const dt = Math.min(1 / 30, (now - last) / 1000);
        last = now;
        if (alive) update(dt);
        draw();
        if (alive) raf = requestAnimationFrame(loop);
      }
      function run() { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop); }

      // Палец/мышь: платформа едет за пальцем по горизонтали
      const toX = (e) => e.clientX - cvs.getBoundingClientRect().left;
      let down = false, moved = 0, sx = 0;
      cvs.addEventListener("pointerdown", (e) => { down = true; moved = 0; sx = e.clientX; pad.target = toX(e); try { cvs.setPointerCapture(e.pointerId); } catch (_) { /* не критично */ } });
      cvs.addEventListener("pointermove", (e) => {
        if (down || e.pointerType === "mouse") pad.target = toX(e);
        if (down) moved = Math.max(moved, Math.abs(e.clientX - sx));
      });
      cvs.addEventListener("pointerup", () => { if (down && moved < 12) launch(); down = false; });
      cvs.addEventListener("pointercancel", () => { down = false; });
      const onKeyUp = (e) => { if (e.key === "ArrowLeft" || e.key === "ArrowRight" || /^[adфв]$/i.test(e.key)) keyDir = 0; };
      addEventListener("keyup", onKeyUp);

      fit();
      makeLevel();
      newBall();
      draw();

      return {
        start() {
          score = 0; lives = D().lives; level = 0; wideT = 0; slowT = 0; drops = []; parts = [];
          pad.x = pad.target = W / 2; pad.w = W * D().pad;
          makeLevel(); newBall();
          ctx.score(0);
          alive = true;
          run();
        },
        pause() { cancelAnimationFrame(raf); keyDir = 0; },
        resume() { if (alive) run(); },
        key(e) {
          const k = e.key.toLowerCase();
          if (e.key === "ArrowLeft" || k === "a" || k === "ф") { keyDir = -1; return true; }
          if (e.key === "ArrowRight" || k === "d" || k === "в") { keyDir = 1; return true; }
          if (e.key === " " || e.key === "ArrowUp") { if (stuck) { launch(); return true; } return false; }
          return false;
        },
        resize: fit,
        destroy() { cancelAnimationFrame(raf); removeEventListener("keyup", onKeyUp); },
      };
    },
  });
})();
