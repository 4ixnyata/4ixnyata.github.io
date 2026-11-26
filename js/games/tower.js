/* =====================================================================
   БАШНЯ — блок ездит туда-сюда, тап — уронить. Что свисает с края,
   отрезается. Ставь ровно: «идеально» подряд — блок снова растёт.
   Размеры — в долях ширины поля, на любом экране одинаково.
   ===================================================================== */
Arcade.add({
  id: "tower", name: "Башня", emoji: "🏗️", color: "#3de0ff", scoreIcon: "🧱", realtime: true,
  desc: "Ставь блоки ровно и строй ввысь",
  how: "Блок ездит туда-сюда. Тапни, чтобы уронить его на башню. Всё, что свисает, отрезается — блок становится уже. Поставил идеально 3 раза подряд — блок снова растёт!",
  keys: "<kbd>Пробел</kbd>, <kbd>↓</kbd> или клик — уронить блок · <kbd>P</kbd> — пауза",
  tips: ["Смотри не на движущийся блок, а на край башни под ним.", "Серия «идеально» возвращает ширину блока.", "Чем выше, тем быстрее ездит блок."],
  modes: [
    { id: "easy", label: "Легко", sub: "медленный блок" },
    { id: "", label: "Нормально", sub: "классика" },
    { id: "hard", label: "Хардкор", sub: "быстро и без пощады" },
  ],

  create(ctx) {
    const cvs = document.createElement("canvas");
    cvs.className = "tw-cvs";
    ctx.root.append(cvs);
    const g = cvs.getContext("2d");

    let W = 360, H = 600, dpr = 1, raf = 0, last = 0;
    let st = "idle", blocks = [], mov = null, bits = [], camY = 0, combo = 0, flash = 0, pops = [];
    const SPD = { easy: 0.55, "": 0.75, hard: 1.0 };
    const BH = () => H * 0.055;        // высота блока
    const BASE = () => H * 0.86;       // низ башни
    const hue = (i) => (190 + i * 9) % 360;

    function fit() {
      const { w, h } = ctx.size();
      const oW = W;
      W = Math.floor(Math.min(w, 480));
      H = Math.floor(Math.min(h, W * 1.8));
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cvs.width = W * dpr; cvs.height = H * dpr;
      cvs.style.width = W + "px"; cvs.style.height = H + "px";
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Пересчёт под новую ширину
      const k = W / oW;
      blocks.forEach((b) => { b.x *= k; b.w *= k; });
      if (mov) { mov.x *= k; mov.w *= k; }
      draw();
    }

    function reset() {
      blocks = [{ x: W * 0.2, w: W * 0.6 }];
      bits = []; pops = []; camY = 0; combo = 0; flash = 0;
      spawn();
    }
    function spawn() {
      const top = blocks[blocks.length - 1];
      const n = blocks.length;
      const from = n % 2 ? -1 : 1; // по очереди слева и справа
      const speed = W * (SPD[ctx.mode] || SPD[""]) * (1 + Math.min(1.2, n * 0.035));
      mov = { x: from < 0 ? -top.w : W, w: top.w, dir: -from, speed };
    }
    const yOf = (i) => BASE() - (i + 1) * BH(); // верх i-го блока

    function dropBlock() {
      if (st !== "play" || !mov) return;
      const top = blocks[blocks.length - 1];
      const L = Math.max(mov.x, top.x), R = Math.min(mov.x + mov.w, top.x + top.w);
      const i = blocks.length;
      if (R - L <= 0) {
        // Промах — блок падает целиком
        bits.push({ x: mov.x, y: yOf(i), w: mov.w, vy: 0, vx: mov.dir * 40, rot: 0, vr: mov.dir * 2, c: hue(i) });
        mov = null;
        st = "dead";
        flash = 1;
        ctx.sfx("boom");
        ctx.vibe([60, 40, 80]);
        return ctx.over({ score: blocks.length - 1, text: `Высота башни: ${blocks.length - 1}`, delay: 900 });
      }
      const tol = Math.max(3, top.w * 0.035);
      if (Math.abs(mov.x - top.x) <= tol) {
        // Идеально! Встаёт ровно, после серии блок растёт
        combo++;
        let nw = top.w, nx = top.x;
        if (combo >= 3) { nw = Math.min(W * 0.6, top.w + W * 0.04); nx = top.x - (nw - top.w) / 2; }
        blocks.push({ x: nx, w: nw, perfect: 1 });
        pops.push({ txt: combo >= 3 ? "ИДЕАЛЬНО! РАСТЁТ ⬆" : combo > 1 ? `ИДЕАЛЬНО ×${combo}` : "ИДЕАЛЬНО!", t: 0 });
        ctx.sfx(combo >= 3 ? "win" : "clear");
        ctx.vibe(20);
      } else {
        combo = 0;
        blocks.push({ x: L, w: R - L });
        // Отрезанный кусок улетает вниз
        const cutX = mov.x < top.x ? mov.x : R, cutW = mov.w - (R - L);
        bits.push({ x: cutX, y: yOf(i), w: cutW, vy: 0, vx: (mov.x < top.x ? -1 : 1) * 60, rot: 0, vr: (mov.x < top.x ? -1 : 1) * 1.5, c: hue(i) });
        ctx.sfx("place");
        ctx.vibe(10);
      }
      ctx.score(blocks.length - 1);
      spawn();
    }

    function update(dt) {
      if (flash > 0) flash = Math.max(0, flash - dt * 2.5);
      bits.forEach((b) => { b.vy += H * 2.2 * dt; b.y += b.vy * dt; b.x += b.vx * dt; b.rot += b.vr * dt; });
      bits = bits.filter((b) => b.y - camY < H * 1.5);
      pops.forEach((p) => { p.t += dt; });
      pops = pops.filter((p) => p.t < 1.1);
      if (st === "play" && mov) {
        mov.x += mov.dir * mov.speed * dt;
        if (mov.x + mov.w > W + mov.w * 0.3 && mov.dir > 0) mov.dir = -1;
        if (mov.x < -mov.w * 0.3 && mov.dir < 0) mov.dir = 1;
      }
      // Камера плавно поднимается за башней
      const want = Math.min(0, yOf(blocks.length) - H * 0.38);
      camY += (want - camY) * Math.min(1, dt * 5);
    }

    function block(x, y, w, h, hu, glow) {
      g.fillStyle = `hsl(${hu},95%,${glow ? 72 : 60}%)`;
      g.fillRect(x, y, w, h);
      g.fillStyle = `hsla(${hu},100%,92%,.6)`;
      g.fillRect(x, y, w, Math.max(2, h * 0.16)); // блик сверху
      g.fillStyle = "rgba(0,0,0,.22)";
      g.fillRect(x, y + h * 0.84, w, h * 0.16);
    }
    function draw() {
      g.clearRect(0, 0, W, H);
      if (!blocks.length) return;
      // Небо темнеет с высотой
      const hgt = Math.min(1, -camY / (H * 4));
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, `hsl(${265 - hgt * 40},70%,${10 - hgt * 5}%)`);
      sky.addColorStop(1, `hsl(${300 - hgt * 60},60%,${20 - hgt * 10}%)`);
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);
      g.save();
      g.translate(0, -camY);
      // Земля
      g.fillStyle = "#1a0b33";
      g.fillRect(0, BASE(), W, H);
      g.fillStyle = "#3de0ff";
      g.fillRect(0, BASE(), W, 2);
      const h = BH();
      // Фундамент (блок 0) и этажи
      g.fillStyle = "#2a1450"; g.fillRect(blocks[0].x, yOf(0), blocks[0].w, h);
      g.fillStyle = "#3de0ff"; g.fillRect(blocks[0].x, yOf(0), blocks[0].w, 2);
      for (let i = 1; i < blocks.length; i++) block(blocks[i].x, yOf(i), blocks[i].w, h, hue(i), false);
      if (mov) {
        const i = blocks.length;
        // Подсказка: пунктир по краям башни
        const top = blocks[i - 1];
        g.strokeStyle = "rgba(255,255,255,.22)"; g.setLineDash([4, 5]); g.lineWidth = 1;
        g.beginPath();
        g.moveTo(top.x + 0.5, yOf(i) - h); g.lineTo(top.x + 0.5, yOf(i - 1));
        g.moveTo(top.x + top.w - 0.5, yOf(i) - h); g.lineTo(top.x + top.w - 0.5, yOf(i - 1));
        g.stroke(); g.setLineDash([]);
        block(mov.x, yOf(i), mov.w, h, hue(i), true);
      }
      bits.forEach((b) => {
        g.save();
        g.translate(b.x + b.w / 2, b.y + h / 2);
        g.rotate(b.rot);
        block(-b.w / 2, -h / 2, b.w, h, b.c, false);
        g.restore();
      });
      g.restore();
      // Надписи
      g.textAlign = "center"; g.textBaseline = "middle";
      pops.forEach((p) => {
        g.globalAlpha = Math.max(0, 1 - p.t);
        g.fillStyle = "#ffe53d";
        g.font = `${Math.round(W * 0.06)}px "Russo One", sans-serif`;
        g.fillText(p.txt, W / 2, H * 0.22 - p.t * 30);
      });
      g.globalAlpha = 1;
      g.font = `${Math.round(W * 0.2)}px "Russo One", sans-serif`;
      g.fillStyle = "rgba(255,255,255,.1)";
      g.fillText(blocks.length - 1, W / 2, H * 0.12);
      if (st === "play" && blocks.length === 1) {
        g.font = `${Math.round(W * 0.055)}px "Russo One", sans-serif`;
        g.fillStyle = "#fff";
        g.fillText("Тапни, чтобы уронить блок", W / 2, H * 0.3);
      }
      if (flash > 0) { g.fillStyle = `rgba(255,61,110,${flash * 0.35})`; g.fillRect(0, 0, W, H); }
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
      dropBlock();
    }
    cvs.addEventListener("pointerdown", (e) => { e.preventDefault(); press(); });

    fit();
    reset();
    draw();

    return {
      start() { reset(); st = "play"; ctx.score(0); run(); },
      pause() { cancelAnimationFrame(raf); },
      resume() { run(); },
      key(e) { if (e.key === " " || e.key === "ArrowDown" || e.key === "Enter") { if (!e.repeat) press(); return true; } return false; },
      resize: fit,
      destroy() { cancelAnimationFrame(raf); },
    };
  },
});
