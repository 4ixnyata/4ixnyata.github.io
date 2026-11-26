/* =====================================================================
   НОЧНОЙ ЗАБЕГ — бесконечный бегун. Неоновый кот бежит по ночному городу:
   прыгай через барьеры, пригибайся под дронами, собирай монеты.
   Скорости — в долях высоты поля, на любом экране одинаково.
   ===================================================================== */
Arcade.add({
  id: "runner", name: "Ночной забег", emoji: "🐈", color: "#ffe53d", scoreIcon: "⭐", realtime: true,
  desc: "Беги, прыгай и пригибайся",
  how: "Тап — прыжок (держи — выше). Свайп вниз или кнопка ⤓ — пригнуться под дроном. Монеты — бонус. С каждой секундой быстрее!",
  modes: [
    { id: "easy", label: "Легко", sub: "спокойный темп" },
    { id: "", label: "Нормально", sub: "классика" },
    { id: "hard", label: "Хардкор", sub: "сразу быстро" },
  ],
  keys: "<kbd>Пробел</kbd> или <kbd>↑</kbd> — прыжок (держи — выше) · <kbd>↓</kbd> — пригнуться · <kbd>P</kbd> — пауза",
  tips: ["Под дроном не прыгай — пригибайся.", "Держи прыжок дольше, чтобы перелететь высокий барьер.", "Монета = 10 очков, это как 100 метров бега."],

  create(ctx) {
    const cvs = document.createElement("canvas");
    cvs.className = "rn-cvs";
    ctx.root.append(cvs);
    const g = cvs.getContext("2d");
    ctx.controls.innerHTML = `<div class="rn-pad touch-only">
      <button type="button" class="kbtn" data-k="duck" aria-label="Пригнуться">⤓</button>
      <button type="button" class="kbtn rn-jump" data-k="jump" aria-label="Прыжок">⤒</button></div>`;

    let W = 360, H = 600, dpr = 1, raf = 0, last = 0;
    let st = "idle", cat, obs = [], coins = [], parts = [], dist = 0, coinN = 0, speed = 0, nextGap = 0, t = 0, flash = 0;
    let jumpHeld = false, duckHeld = false, duckT = 0, buildings = [];

    const GY = () => H * 0.8;                 // линия земли
    const U = () => H;                        // базовая единица
    // Сложность: стартовая и предельная скорость, разгон, расстояние между препятствиями
    const DIFF = { easy: { s0: 0.45, max: 0.95, acc: 0.008, gap: 1.25 }, "": { s0: 0.55, max: 1.25, acc: 0.012, gap: 1 }, hard: { s0: 0.7, max: 1.55, acc: 0.016, gap: 0.9 } };
    const D = () => DIFF[ctx.mode] || DIFF[""];

    function fit() {
      const { w, h } = ctx.size();
      W = Math.floor(Math.min(w, 760));
      H = Math.floor(Math.min(h, 720, W * 1.9));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cvs.width = W * dpr; cvs.height = H * dpr;
      cvs.style.width = W + "px"; cvs.style.height = H + "px";
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Силуэты домов для фона (два слоя)
      buildings = [0, 1].map((layer) => {
        const arr = [];
        let x = 0;
        while (x < W * 3) {
          const bw = H * (0.07 + Math.random() * 0.08);
          arr.push({ x, w: bw, h: H * (layer ? 0.18 + Math.random() * 0.2 : 0.28 + Math.random() * 0.25), seed: Math.random() * 1000 });
          x += bw + H * 0.01;
        }
        return { arr, len: x };
      });
      if (!cat || st === "idle") reset();
      draw();
    }

    function reset() {
      cat = { x: W * 0.22, y: GY(), vy: 0, ground: true, duck: false, leg: 0 };
      obs = []; coins = []; parts = [];
      dist = 0; coinN = 0; t = 0; flash = 0;
      speed = U() * D().s0;
      nextGap = W * 0.9;
    }

    const catBox = () => {
      const h = cat.duck ? U() * 0.055 : U() * 0.1, w = U() * 0.085;
      return { x: cat.x - w / 2 + w * 0.12, y: cat.y - h + h * 0.08, w: w * 0.76, h: h * 0.86 };
    };

    function jump() {
      if (st !== "play" || !ctx.running) return;
      if (cat.ground) {
        cat.vy = -U() * 1.08;
        cat.ground = false;
        ctx.sfx("jump");
      }
    }

    function spawn() {
      const r = Math.random();
      const x = W + 20;
      if (r < 0.32 && dist > 300) {
        // Дрон на уровне головы — пригнуться
        obs.push({ type: "drone", x, y: GY() - U() * 0.125, w: U() * 0.09, h: U() * 0.05 });
      } else {
        const big = Math.random() < 0.4;
        const n = Math.random() < 0.25 && dist > 600 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const h = U() * (big ? 0.1 : 0.065);
          obs.push({ type: "block", x: x + i * U() * 0.055, y: GY() - h, w: U() * 0.05, h });
        }
      }
      // Монеты дугой над препятствием или между ними
      if (Math.random() < 0.55) {
        const cx = x + W * 0.35;
        for (let i = 0; i < 5; i++) coins.push({ x: cx + i * U() * 0.05, y: GY() - U() * (0.08 + Math.sin((i / 4) * Math.PI) * 0.12), got: false });
      }
      // Следующее препятствие — через 0.7–1.5 секунды бега
      nextGap = speed * D().gap * (0.75 + Math.random() * 0.8);
    }

    function die() {
      st = "dead";
      flash = 1;
      ctx.sfx("boom");
      ctx.vibe([60, 30, 60]);
      for (let i = 0; i < 24; i++) parts.push({ x: cat.x, y: cat.y - U() * 0.05, vx: (Math.random() - 0.5) * U(), vy: -Math.random() * U() * 0.8, t: 0.8, c: Math.random() < 0.5 ? "#3de0ff" : "#ffe53d" });
      ctx.over({ score: Math.floor(dist / 10) + coinN * 10, text: `Пробежал ${Math.floor(dist / 10)} м · монет ${coinN}`, delay: 700 });
    }

    function update(dt) {
      t += dt;
      if (flash > 0) flash = Math.max(0, flash - dt * 3);
      parts.forEach((p) => { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += U() * 2 * dt; p.t -= dt; });
      parts = parts.filter((p) => p.t > 0);
      if (st !== "play") return;

      speed = Math.min(U() * D().max, speed + U() * D().acc * dt);
      const dx = speed * dt;
      dist += dx / (U() * 0.01); // «метры»: 1 м = 1% высоты экрана
      ctx.score(Math.floor(dist / 10) + coinN * 10);

      // Кот
      if (duckT > 0) duckT -= dt;
      cat.duck = (duckHeld || duckT > 0) && cat.ground;
      const grav = U() * 3.4 * ((duckHeld || duckT > 0) && !cat.ground ? 2.6 : 1); // в воздухе «вниз» — быстрое падение
      if (!cat.ground) {
        if (!jumpHeld && cat.vy < -U() * 0.45) cat.vy = -U() * 0.45; // отпустил — ниже
        cat.vy += grav * dt;
        cat.y += cat.vy * dt;
        if (cat.y >= GY()) { cat.y = GY(); cat.vy = 0; cat.ground = true; }
      }
      cat.leg += dt * speed / (U() * 0.06);

      // Препятствия и монеты
      nextGap -= dx;
      if (nextGap <= 0) spawn();
      obs.forEach((o) => { o.x -= dx; });
      coins.forEach((c) => { c.x -= dx; });
      obs = obs.filter((o) => o.x + o.w > -20);
      coins = coins.filter((c) => c.x > -20 && !c.got);

      const b = catBox();
      for (const o of obs) {
        const pad = o.w * 0.12;
        if (b.x < o.x + o.w - pad && b.x + b.w > o.x + pad && b.y < o.y + o.h - pad && b.y + b.h > o.y + pad) return die();
      }
      const cr = U() * 0.02;
      for (const c of coins) {
        if (c.x + cr > b.x && c.x - cr < b.x + b.w && c.y + cr > b.y && c.y - cr < b.y + b.h) {
          c.got = true; coinN++;
          ctx.sfx("pop");
        }
      }
    }

    function drawCat() {
      const s = U() * 0.01; // единица кота
      const x = cat.x, y = cat.y;
      g.save();
      g.translate(x, y);
      g.strokeStyle = "#3de0ff"; g.fillStyle = "#0b0614";
      g.lineWidth = Math.max(2, s * 0.8); g.lineCap = "round"; g.lineJoin = "round";
      g.shadowColor = "#3de0ff"; g.shadowBlur = 12;
      const duck = cat.duck;
      const bodyH = duck ? 3 : 4.2, bodyY = duck ? -3.2 : -6.2;
      // Ноги: бегут по кругу, в прыжке поджаты
      const ph = cat.leg;
      const legs = cat.ground ? [Math.sin(ph), Math.sin(ph + Math.PI)] : [0.6, -0.6];
      legs.forEach((k, i) => {
        const lx = (i ? 2.4 : -2.6) * s;
        g.beginPath(); g.moveTo(lx, (bodyY + bodyH / 2) * s); g.lineTo(lx + k * 1.6 * s, 0 - (cat.ground ? Math.max(0, -k) * 0.8 * s : 1.2 * s)); g.stroke();
      });
      // Тело
      g.beginPath(); g.ellipse(0, bodyY * s, 4.4 * s, bodyH / 2 * s + s, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      // Хвост
      g.beginPath(); g.moveTo(-4.2 * s, (bodyY - 0.5) * s);
      g.quadraticCurveTo(-7.5 * s, (bodyY - 3 + Math.sin(t * 10) * 1.2) * s, -6.5 * s, (bodyY - 5.5) * s); g.stroke();
      // Голова с ушами
      const hx = 4.6 * s, hy = (bodyY - (duck ? 0.6 : 2.2)) * s;
      g.beginPath();
      g.moveTo(hx - 2.4 * s, hy - 0.6 * s); g.lineTo(hx - 1.9 * s, hy - 3.6 * s); g.lineTo(hx - 0.6 * s, hy - 2.2 * s);
      g.lineTo(hx + 0.8 * s, hy - 2.2 * s); g.lineTo(hx + 1.9 * s, hy - 3.6 * s); g.lineTo(hx + 2.5 * s, hy - 0.6 * s);
      g.quadraticCurveTo(hx + 2.6 * s, hy + 2 * s, hx, hy + 2 * s);
      g.quadraticCurveTo(hx - 2.6 * s, hy + 2 * s, hx - 2.4 * s, hy - 0.6 * s);
      g.fill(); g.stroke();
      g.shadowBlur = 0;
      // Глаза
      g.fillStyle = "#ffe53d";
      g.beginPath(); g.arc(hx - 0.8 * s, hy, 0.55 * s, 0, Math.PI * 2); g.arc(hx + 1.2 * s, hy, 0.55 * s, 0, Math.PI * 2); g.fill();
      g.restore();
    }

    function draw() {
      g.clearRect(0, 0, W, H);
      const gy = GY();
      // Луна
      g.fillStyle = "#fff6d0"; g.shadowColor = "#ffe53d"; g.shadowBlur = 30;
      g.beginPath(); g.arc(W * 0.78, H * 0.16, H * 0.045, 0, Math.PI * 2); g.fill();
      g.shadowBlur = 0;
      // Город в два слоя: дальний медленнее
      buildings.forEach((L, li) => {
        const k = li ? 0.5 : 0.2;
        const off = (dist * U() * 0.01 * k) % L.len;
        g.fillStyle = li ? "#1d0b3a" : "#140829";
        L.arr.forEach((b) => {
          let x = b.x - off;
          if (x + b.w < 0) x += L.len;
          if (x > W) return;
          const top = gy - b.h;
          g.fillRect(x, top, b.w, b.h);
          if (li) {
            // Неоновые окна
            const cols = Math.max(1, Math.floor(b.w / (H * 0.02)));
            for (let r = 0; r < Math.floor(b.h / (H * 0.03)); r++) for (let c = 0; c < cols; c++) {
              const lit = Math.sin(b.seed + r * 7.1 + c * 3.3) > 0.35;
              if (!lit) continue;
              g.fillStyle = (r + c) % 3 ? "rgba(255,229,61,.55)" : "rgba(255,61,242,.55)";
              g.fillRect(x + H * 0.006 + c * (b.w / cols), top + H * 0.012 + r * H * 0.03, H * 0.008, H * 0.012);
            }
            g.fillStyle = "#1d0b3a";
          }
        });
      });
      // Земля: неоновая линия и бегущая сетка
      g.fillStyle = "#0c0418"; g.fillRect(0, gy, W, H - gy);
      g.strokeStyle = "#ff3df2"; g.lineWidth = 3; g.shadowColor = "#ff3df2"; g.shadowBlur = 12;
      g.beginPath(); g.moveTo(0, gy); g.lineTo(W, gy); g.stroke();
      g.shadowBlur = 0;
      g.strokeStyle = "rgba(255,61,242,.3)"; g.lineWidth = 1.5;
      const step = H * 0.06, off = (dist * U() * 0.01) % step;
      g.beginPath();
      for (let x = -off; x < W + step; x += step) { g.moveTo(x, gy + 4); g.lineTo(x - (W / 2 - x) * 0.6, H); }
      g.stroke();
      // Монеты
      const cr = U() * 0.02;
      coins.forEach((c) => {
        const k = Math.abs(Math.cos(t * 5 + c.x * 0.02));
        g.fillStyle = "#ffe53d"; g.shadowColor = "#ffe53d"; g.shadowBlur = 10;
        g.beginPath(); g.ellipse(c.x, c.y, Math.max(1.5, cr * k), cr, 0, 0, Math.PI * 2); g.fill();
      });
      g.shadowBlur = 0;
      // Препятствия
      obs.forEach((o) => {
        if (o.type === "block") {
          g.fillStyle = "rgba(255,61,110,.2)"; g.strokeStyle = "#ff3d6e"; g.lineWidth = 2.5;
          g.shadowColor = "#ff3d6e"; g.shadowBlur = 12;
          g.fillRect(o.x, o.y, o.w, o.h); g.strokeRect(o.x, o.y, o.w, o.h);
          g.shadowBlur = 0;
          g.fillStyle = "#ff3d6e";
          for (let y = o.y + 6; y < o.y + o.h - 4; y += 10) g.fillRect(o.x + 4, y, o.w - 8, 2);
        } else {
          // Дрон с мигающим огоньком и пропеллерами
          const bob = Math.sin(t * 8 + o.x * 0.05) * U() * 0.006;
          const y = o.y + bob;
          g.fillStyle = "#a855ff"; g.shadowColor = "#a855ff"; g.shadowBlur = 14;
          g.beginPath();
          if (g.roundRect) g.roundRect(o.x, y + o.h * 0.35, o.w, o.h * 0.6, 6); else g.rect(o.x, y + o.h * 0.35, o.w, o.h * 0.6);
          g.fill();
          g.shadowBlur = 0;
          g.strokeStyle = "#e8d8ff"; g.lineWidth = 2;
          const sp = Math.abs(Math.sin(t * 40)) * o.w * 0.22;
          [o.x + o.w * 0.2, o.x + o.w * 0.8].forEach((px) => { g.beginPath(); g.moveTo(px - sp, y + o.h * 0.2); g.lineTo(px + sp, y + o.h * 0.2); g.stroke(); });
          g.fillStyle = (t * 4) % 1 > 0.5 ? "#ff3d6e" : "#ffe53d";
          g.beginPath(); g.arc(o.x + o.w / 2, y + o.h * 0.65, o.h * 0.14, 0, Math.PI * 2); g.fill();
        }
      });
      if (st !== "dead") drawCat();
      parts.forEach((p) => { g.globalAlpha = Math.max(0, p.t); g.fillStyle = p.c; g.fillRect(p.x, p.y, 4, 4); });
      g.globalAlpha = 1;
      // Дистанция
      if (st === "play" || st === "dead") {
        g.textAlign = "left"; g.textBaseline = "top";
        g.font = `800 ${Math.round(H * 0.03)}px Nunito`; g.fillStyle = "rgba(255,255,255,.85)";
        g.fillText(`${Math.floor(dist / 10)} м   🪙 ${coinN}`, 12, 10);
      }
      if (st === "ready") {
        g.textAlign = "center"; g.textBaseline = "middle";
        g.font = `800 ${Math.round(H * 0.032)}px Nunito`; g.fillStyle = "rgba(255,255,255,.9)";
        g.fillText("тапни, чтобы побежать", W / 2, H * 0.45);
      }
      if (flash > 0) { g.fillStyle = `rgba(255,255,255,${flash * 0.5})`; g.fillRect(0, 0, W, H); }
    }

    function loop(now) {
      const dt = Math.min(1 / 30, (now - last) / 1000);
      last = now;
      update(dt);
      draw();
      raf = requestAnimationFrame(loop);
    }
    function run() { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(loop); }

    function press() {
      if (!ctx.running) return;
      if (st === "ready") { st = "play"; return; }
      jumpHeld = true;
      jump();
    }

    // Тап по полю — прыжок, свайп вниз — пригнуться
    let sy = 0, down = false;
    cvs.addEventListener("pointerdown", (e) => { e.preventDefault(); down = true; sy = e.clientY; press(); });
    cvs.addEventListener("pointermove", (e) => {
      if (down && e.clientY - sy > 30) { duckT = 0.55; jumpHeld = false; down = false; }
    });
    const release = () => { jumpHeld = false; down = false; };
    cvs.addEventListener("pointerup", release);
    cvs.addEventListener("pointercancel", release);

    ctx.controls.querySelectorAll(".kbtn").forEach((b) => {
      const k = b.dataset.k;
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault();
        b.classList.add("down");
        if (k === "jump") press(); else { if (st === "ready") st = "play"; duckHeld = true; }
      });
      const off = () => { b.classList.remove("down"); if (k === "jump") jumpHeld = false; else duckHeld = false; };
      ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => b.addEventListener(ev, off));
    });
    const onKeyUp = (e) => {
      if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "ц") jumpHeld = false;
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "ы") duckHeld = false;
    };
    addEventListener("keyup", onKeyUp);

    fit();
    run();

    return {
      start() { reset(); st = "ready"; jumpHeld = duckHeld = false; duckT = 0; ctx.score(0); run(); },
      pause() { cancelAnimationFrame(raf); jumpHeld = duckHeld = false; },
      resume() { run(); },
      key(e) {
        if (e.key === " " || e.key === "ArrowUp" || e.key === "w" || e.key === "ц") { if (!e.repeat) press(); return true; }
        if (e.key === "ArrowDown" || e.key === "s" || e.key === "ы") { if (st === "ready") st = "play"; duckHeld = true; return true; }
        return false;
      },
      resize: fit,
      destroy() { cancelAnimationFrame(raf); removeEventListener("keyup", onKeyUp); },
    };
  },
});
