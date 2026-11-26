/* =====================================================================
   ЗМЕЙКА — свайпы или стрелки, с каждым фруктом быстрее
   ===================================================================== */
Arcade.add({
  id: "snake", name: "Змейка", emoji: "🐍", color: "#3dff9c", scoreIcon: "🍎", realtime: true,
  desc: "Ешь фрукты, расти и не врезайся",
  how: "Свайпай по полю или жми стрелки. Собственный хвост — конец игры. Стены опасны на «Нормально» и «Хардкор».",
  modes: [
    { id: "easy", label: "Легко", sub: "медленно, сквозь стены" },
    { id: "", label: "Нормально", sub: "классика" },
    { id: "hard", label: "Хардкор", sub: "быстро и без пощады" },
  ],
  keys: "<kbd>←</kbd><kbd>↑</kbd><kbd>↓</kbd><kbd>→</kbd> или <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> — повороты · <kbd>P</kbd> — пауза",
  tips: ["Не прижимайся к стенам — там легко запереть себя.", "Двигайся «змейкой» вдоль поля, когда хвост длинный.", "Можно нажать два поворота подряд — оба сработают.", "На «Легко» можно проходить сквозь стены и выходить с другой стороны."],

  create(ctx) {
    const N = 17;                                   // клеток по стороне
    const FOODS = ["🍎", "🍒", "🍇", "🍉", "🍓", "🍑", "🍌", "🥝"];
    const DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

    const cvs = document.createElement("canvas");
    cvs.className = "sn-cvs";
    ctx.root.append(cvs);
    const g = cvs.getContext("2d");

    // Крестовина для телефона
    ctx.controls.innerHTML = `<div class="pad touch-only">
      <button type="button" data-d="up" aria-label="Вверх">▲</button>
      <button type="button" data-d="left" aria-label="Влево">◀</button>
      <button type="button" data-d="down" aria-label="Вниз">▼</button>
      <button type="button" data-d="right" aria-label="Вправо">▶</button></div>`;

    let snake, dir, queue, food, score, step, timer = 0, cell = 20;
    // Скорость по сложности: начальная задержка хода, минимум и ускорение за фрукт
    const SPEEDS = { easy: { start: 190, min: 110, d: 3, wrap: true }, "": { start: 150, min: 70, d: 4 }, hard: { start: 105, min: 50, d: 5 } };
    const SP = () => SPEEDS[ctx.mode] || SPEEDS[""];

    function fit() {
      const { w, h } = ctx.size();
      const size = Math.max(N * 10, Math.floor(Math.min(w, h, 560) / N) * N);
      cell = size / N;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      cvs.width = cvs.height = size * dpr;
      cvs.style.width = cvs.style.height = size + "px";
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      draw();
    }

    function placeFood() {
      const free = [];
      for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) {
        if (!snake.some((s) => s[0] === x && s[1] === y)) free.push([x, y]);
      }
      const [x, y] = free[(Math.random() * free.length) | 0];
      food = { x, y, e: FOODS[(Math.random() * FOODS.length) | 0] };
    }

    function reset() {
      const m = N >> 1;
      snake = [[m, m], [m - 1, m], [m - 2, m]];
      dir = "right"; queue = []; score = 0; step = SP().start;
      placeFood();
    }

    function turn(d) {
      if (!ctx.running) return;
      // Очередь из двух поворотов — быстрые свайпы не теряются
      const last = queue.length ? queue[queue.length - 1] : dir;
      const [a, b] = DIRS[d], [c, e] = DIRS[last];
      if (a === -c && b === -e) return; // разворот на 180° нельзя
      if (d !== last && queue.length < 2) queue.push(d);
    }

    function tick() {
      if (!ctx.running) return;
      if (queue.length) dir = queue.shift();
      const [dx, dy] = DIRS[dir];
      const head = [snake[0][0] + dx, snake[0][1] + dy];
      if (SP().wrap) { head[0] = (head[0] + N) % N; head[1] = (head[1] + N) % N; } // сквозь стены
      const eat = head[0] === food.x && head[1] === food.y;
      const rest = eat ? snake : snake.slice(0, -1); // хвост уходит, если ничего не съели
      if (head[0] < 0 || head[1] < 0 || head[0] >= N || head[1] >= N || rest.some((s) => s[0] === head[0] && s[1] === head[1])) {
        clearTimeout(timer);
        draw(true);
        ctx.sfx("boom");
        return ctx.over({ score, delay: 350 });
      }
      snake = [head, ...rest];
      if (eat) {
        score++;
        ctx.score(score);
        ctx.sfx("pop");
        ctx.vibe(12);
        step = Math.max(SP().min, step - SP().d); // постепенно быстрее
        if (snake.length === N * N) { draw(); return ctx.over({ score, win: true }); }
        placeFood();
      }
      draw();
      timer = setTimeout(tick, step);
    }

    function draw(dead) {
      const S = cell * N;
      g.clearRect(0, 0, S, S);
      // Клетчатое поле
      for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) {
        g.fillStyle = (x + y) % 2 ? "rgba(255,255,255,.03)" : "rgba(255,255,255,.065)";
        g.fillRect(x * cell, y * cell, cell, cell);
      }
      if (!snake) return;
      // Еда
      g.font = `${Math.round(cell * 0.82)}px "Segoe UI Emoji","Apple Color Emoji","Noto Color Emoji",sans-serif`;
      g.textAlign = "center"; g.textBaseline = "middle";
      g.fillStyle = "#fff"; // непрозрачный цвет, иначе эмодзи выходит бледным
      g.fillText(food.e, food.x * cell + cell / 2, food.y * cell + cell / 2 + 1);
      // Змейка: от неоново-зелёной головы к голубому хвосту
      snake.forEach(([x, y], i) => {
        const t = i / Math.max(1, snake.length - 1);
        const r = Math.round(61 + (61 - 61) * t), gg = Math.round(255 + (160 - 255) * t), b = Math.round(156 + (255 - 156) * t);
        g.fillStyle = dead ? "#ff3d6e" : `rgb(${r},${gg},${b})`;
        g.shadowColor = g.fillStyle;
        g.shadowBlur = i === 0 ? 14 : 5;
        const p = cell * 0.08;
        g.beginPath();
        if (g.roundRect) g.roundRect(x * cell + p, y * cell + p, cell - 2 * p, cell - 2 * p, cell * 0.3);
        else g.rect(x * cell + p, y * cell + p, cell - 2 * p, cell - 2 * p);
        g.fill();
      });
      g.shadowBlur = 0;
      // Глазки
      const [hx, hy] = snake[0], [dx, dy] = DIRS[dir];
      g.fillStyle = "#0b0614";
      [-1, 1].forEach((s) => {
        const ex = hx * cell + cell / 2 + dx * cell * 0.18 + (dy ? s * cell * 0.18 : 0);
        const ey = hy * cell + cell / 2 + dy * cell * 0.18 + (dx ? s * cell * 0.18 : 0);
        g.beginPath(); g.arc(ex, ey, cell * 0.08, 0, Math.PI * 2); g.fill();
      });
    }

    // Управление: крестовина
    ctx.controls.querySelectorAll(".pad button").forEach((b) =>
      b.addEventListener("pointerdown", (e) => { e.preventDefault(); turn(b.dataset.d); }));

    // Свайпы по полю: можно вести палец дальше и поворачивать снова
    let sx = 0, sy = 0, swiping = false;
    cvs.addEventListener("pointerdown", (e) => { sx = e.clientX; sy = e.clientY; swiping = true; });
    cvs.addEventListener("pointermove", (e) => {
      if (!swiping) return;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) return;
      turn(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
      sx = e.clientX; sy = e.clientY;
    });
    const stopSwipe = () => { swiping = false; };
    cvs.addEventListener("pointerup", stopSwipe);
    cvs.addEventListener("pointercancel", stopSwipe);
    cvs.addEventListener("pointerleave", stopSwipe);

    const KEYS = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", w: "up", s: "down", a: "left", d: "right", ц: "up", ы: "down", ф: "left", в: "right" };

    reset();
    fit();

    return {
      start() { clearTimeout(timer); reset(); ctx.score(0); draw(); timer = setTimeout(tick, step); },
      pause() { clearTimeout(timer); },
      resume() { clearTimeout(timer); timer = setTimeout(tick, step + 250); }, // фора, чтобы сориентироваться
      key(e) { const d = KEYS[e.key] || KEYS[e.key.toLowerCase()]; if (!d) return false; turn(d); return true; },
      resize: fit,
      destroy() { clearTimeout(timer); },
    };
  },
});
