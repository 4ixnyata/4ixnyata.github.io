/* =====================================================================
   ПИКСЕЛЬ-РАН — пиксельный платформер про неоновую лягушку.
   Бег, прыжки (держишь — выше), монеты, жуки (прыгни сверху), блоки-сюрпризы,
   шипы, движущиеся платформы, чекпоинты и флаг в конце. 3 уровня, 3 жизни.
   Мир считается в «пикселях» 16×16 на клетку, высота уровня — 15 клеток.
   ===================================================================== */
(() => {
  const T = 16, H = 15;
  const SOLID = new Set(["#", "B", "?", "S", "u"]);
  // Прыжок: скорость вверх и гравитация (выше прыжок — легче допрыгнуть)
  const JUMP = 8.6, GRAV = 0.42;
  // У каждого мира свои цвета
  const THEMES = [
    { sky: ["#0d0420", "#2a0c4e", "#4a1250"], far: "#2c0f55", near: "#3e1468", edge: "#ff3df2", top: "#3dff9c", topD: "#14a35c", ground: "#24104a", dot: "#3a1a6e", sun: "#ff3df2" },
    { sky: ["#020a1e", "#0c2a4e", "#1a3a6a"], far: "#0f2a55", near: "#163a70", edge: "#3de0ff", top: "#3de0ff", topD: "#1a6a8a", ground: "#10204a", dot: "#1a3060", sun: "#3de0ff" },
    { sky: ["#1a0408", "#4a0c1e", "#6a1a20"], far: "#3a0c1e", near: "#55122a", edge: "#ff3d6e", top: "#ff9a3d", topD: "#a04a10", ground: "#2a0c14", dot: "#4a1420", sun: "#ff9a3d" },
    { sky: ["#04140e", "#0c3a2a", "#145040"], far: "#0c3020", near: "#124a30", edge: "#3dff9c", top: "#b6ff3d", topD: "#5a9a10", ground: "#0c2418", dot: "#164030", sun: "#b6ff3d" },
    { sky: ["#0a0a12", "#1e1e30", "#2a2a40"], far: "#1a1a2a", near: "#26263a", edge: "#a855ff", top: "#a855ff", topD: "#5a2a9a", ground: "#18142a", dot: "#2a2440", sun: "#a855ff" },
    { sky: ["#1a0000", "#3a0410", "#5a0a10"], far: "#2a0408", near: "#3a0810", edge: "#ff3d6e", top: "#ff3d6e", topD: "#8a1020", ground: "#1e0610", dot: "#3a0c18", sun: "#ffe53d" },
  ];
  const NAMES = ["разминка", "над пропастью", "шипастая тропа", "летучие жуки", "крепость", "логово короля жуков"];

  /* ---------- Пиксельные спрайты: строки → маленький canvas ---------- */
  function sprite(rows, pal) {
    const c = document.createElement("canvas");
    c.width = rows[0].length; c.height = rows.length;
    const g = c.getContext("2d");
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (pal[ch]) { g.fillStyle = pal[ch]; g.fillRect(x, y, 1, 1); } }));
    return c;
  }
  function flip(c) {
    const o = document.createElement("canvas");
    o.width = c.width; o.height = c.height;
    const g = o.getContext("2d");
    g.translate(c.width, 0); g.scale(-1, 1); g.drawImage(c, 0, 0);
    return o;
  }
  const FROG_PAL = { g: "#3dff9c", d: "#14a35c", w: "#ffffff", k: "#0b0614", l: "#c4ffe0", p: "#ff7ab8" };
  const FROG_BODY = [
    "...www....www...",
    "..wwwww..wwwww..",
    "..wwwkk..wwwkk..",
    "..wwwkk..wwwkk..",
    ".gwwwwwggwwwwwg.",
    ".gggggggggggggg.",
    "gggggggggggggggg",
    "gpggggggggggggpg",
    "gggddddddddddggg",
    "gggggggggggggggg",
    ".gggllllllllggg.",
    ".gggllllllllggg.",
  ];
  const LEGS = {
    stand: ["..ggg......ggg..", ".dddd......dddd."],
    run: ["..gg........gg..", "dddd......dddd.."],
    jump: [".gg..........gg.", "dd............dd"],
  };
  const FROG = {};
  for (const k of Object.keys(LEGS)) {
    const r = sprite([...FROG_BODY, ...LEGS[k]], FROG_PAL);
    FROG[k] = { r, l: flip(r) };
  }
  const BUG_PAL = { P: "#ff3df2", p: "#9a1ea0", w: "#ffffff", k: "#0b0614", y: "#ffe53d" };
  const BUG_TOP = [
    "....pppppppp....",
    "..ppPPPPPPPPpp..",
    ".pPPPPPPPPPPPPp.",
    ".pPPwkPPPPwkPPp.",
    "pPPPwkPPPPwkPPPp",
    "pPPPPPPPPPPPPPPp",
    "pppppppppppppppp",
  ];
  const BUG = [sprite([...BUG_TOP, ".yy..yy..yy..yy."], BUG_PAL), sprite([...BUG_TOP, "..yy..yy..yy..yy"], BUG_PAL)];
  const BUG_FLAT = sprite(["..pppppppppppp..", "pPPPPPPPPPPPPPPp", "pppppppppppppppp"], BUG_PAL);
  const COIN = sprite(["..yyyy..", ".yyyyyy.", "yywyyyyo", "yywyyyyo", "yywyyyyo", "yyyyyyyo", ".yyyyoo.", "..oooo.."], { y: "#ffe53d", o: "#ff9a3d", w: "#ffffff" });

  /* ---------- Уровни: собираются «конструктором» ---------- */
  function build(fn) {
    let W = 0;
    const g = [], enemies = [], movers = [];
    let flagX = 0, boss = null;
    const api = {
      W(n) { W = n; for (let y = 0; y < H; y++) g[y] = Array(n).fill("."); },
      ground(a, b, top = 13) { for (let x = a; x <= b; x++) for (let y = top; y < H; y++) g[y][x] = "#"; },
      row(x, y, n, ch = "B") { for (let i = 0; i < n; i++) g[y][x + i] = ch; },
      col(x, y, n, ch = "#") { for (let i = 0; i < n; i++) g[y + i][x] = ch; },
      coins(x, y, n = 1) { for (let i = 0; i < n; i++) g[y][x + i] = "o"; },
      stairs(x, h, down = false) { for (let i = 0; i < h; i++) { const hh = down ? h - i : i + 1; for (let k = 0; k < hh; k++) g[12 - k][x + i] = "#"; } },
      spikes(x, n, y = 12) { for (let i = 0; i < n; i++) g[y][x + i] = "^"; },
      enemy(x, y = 12) { enemies.push({ x: x * T + 1, y: (y + 1) * T - 8 }); },
      // Летучий жук: висит на высоте y и плавает вверх-вниз на amp клеток
      flyer(x, y, amp = 2) { enemies.push({ x: x * T + 1, y: y * T + 4, fly: true, amp }); },
      boss(x) { boss = { x: x * T, y: 13 * T - 24 }; },
      // Решётка: твёрдая, пока жив босс
      gate(x) { for (let y = 3; y <= 12; y++) g[y][x] = "G"; },
      mover(x, y, len, range, speed = 0.6) { movers.push({ x0: x * T, y: y * T, w: len * T, range: range * T, speed }); },
      check(x) { g[12][x] = "C"; },
      flag(x) { flagX = x; for (let y = 3; y <= 12; y++) g[y][x] = "F"; },
    };
    fn(api);
    return { W, g, enemies, movers, flagX, boss };
  }

  const LEVELS = [
    (L) => {
      L.W(132);
      L.ground(0, 24);
      L.coins(6, 10, 3);
      L.row(11, 9, 1, "?"); L.row(13, 9, 1, "B"); L.row(14, 9, 1, "S"); L.row(15, 9, 1, "B"); L.row(16, 9, 1, "?");
      L.enemy(21);
      L.coins(25, 9, 3);
      L.ground(28, 50);
      L.col(33, 11, 2);
      L.enemy(37); L.enemy(41);
      L.col(45, 10, 3);
      L.row(48, 10, 2, "B"); L.coins(48, 8, 2);
      L.coins(51, 9, 3);
      L.ground(54, 80);
      L.check(56);
      L.row(60, 9, 3, "?");
      L.enemy(66); L.enemy(70);
      L.stairs(74, 3); L.stairs(77, 3, true);
      L.coins(81, 9, 2);
      L.ground(83, 131);
      L.row(88, 10, 5, "B"); L.coins(88, 8, 5); L.enemy(92);
      L.enemy(98); L.enemy(101);
      L.row(104, 9, 1, "S");
      L.stairs(110, 4);
      L.flag(122);
    },
    (L) => {
      L.W(152);
      L.ground(0, 18);
      L.coins(6, 10, 3); L.row(10, 9, 1, "?"); L.row(11, 9, 1, "B"); L.row(12, 9, 1, "?");
      L.enemy(15);
      L.mover(19, 10, 3, 2);
      L.ground(24, 40);
      L.enemy(28); L.enemy(31);
      L.col(35, 11, 2);
      L.row(38, 9, 1, "S");
      L.mover(41, 11, 2, 3, 0.7);
      L.ground(47, 70);
      L.check(49);
      L.row(55, 10, 6, "B"); L.enemy(57, 9); L.coins(55, 7, 6);
      L.enemy(64); L.enemy(67);
      L.mover(71, 10, 3, 3, 0.8);
      L.ground(77, 100);
      L.stairs(80, 3); L.stairs(83, 3, true);
      L.enemy(88); L.enemy(92);
      L.row(94, 9, 3, "?");
      L.coins(101, 9, 3);
      L.ground(104, 151);
      L.enemy(108); L.enemy(111); L.enemy(114);
      L.col(118, 10, 3); L.col(122, 11, 2);
      L.row(126, 9, 1, "S");
      L.stairs(131, 4);
      L.flag(143);
    },
    (L) => {
      L.W(168);
      L.ground(0, 20);
      L.coins(9, 9, 4); L.spikes(10, 2);
      L.enemy(16);
      L.coins(21, 9, 3);
      L.ground(24, 45);
      L.row(29, 10, 3, "B"); L.spikes(29, 3);
      L.enemy(36); L.enemy(39);
      L.row(42, 9, 1, "S");
      L.mover(46, 10, 2, 4, 0.7);
      L.ground(53, 75);
      L.check(55);
      L.spikes(58, 2);
      L.col(62, 10, 3); L.spikes(63, 2); L.col(65, 10, 3);
      L.enemy(70); L.enemy(72);
      L.mover(76, 10, 2, 3, 0.9);
      L.ground(82, 110);
      L.row(85, 10, 3, "B"); L.spikes(85, 3); L.coins(85, 8, 3);
      L.enemy(92); L.enemy(95); L.enemy(98);
      L.stairs(102, 3);
      L.row(106, 9, 2, "?");
      L.coins(111, 9, 3);
      L.ground(114, 167);
      L.check(116);
      L.enemy(119); L.spikes(123, 2); L.enemy(127);
      L.col(131, 11, 2); L.spikes(132, 2); L.col(134, 11, 2);
      L.row(138, 9, 1, "S");
      L.enemy(141); L.enemy(143);
      L.stairs(147, 4);
      L.flag(159);
    },
    // Мир 4: летучие жуки над ямами
    (L) => {
      L.W(150);
      L.ground(0, 20);
      L.coins(5, 10, 3); L.row(9, 9, 3, "?");
      L.flyer(15, 8, 2);
      L.coins(21, 8, 4); L.flyer(22, 9, 2);
      L.ground(25, 45);
      L.enemy(30); L.enemy(34);
      L.row(37, 9, 1, "S");
      L.flyer(41, 9, 2);
      L.mover(46, 11, 2, 2);
      L.ground(50, 75);
      L.check(52);
      L.row(56, 9, 4, "B"); L.coins(56, 6, 4);
      L.flyer(62, 8, 3); L.flyer(66, 10, 2); L.enemy(70);
      L.flyer(77, 8, 2); L.coins(76, 10, 4);
      L.ground(80, 105);
      L.stairs(84, 3); L.stairs(87, 3, true);
      L.enemy(92); L.flyer(96, 9, 2); L.row(99, 9, 2, "?");
      L.coins(106, 8, 4);
      L.ground(110, 149);
      L.check(112);
      L.enemy(115); L.flyer(118, 8, 3); L.enemy(122);
      L.col(126, 10, 3); L.flyer(130, 7, 2);
      L.stairs(134, 4);
      L.flag(144);
    },
    // Мир 5: крепость — низкие потолки, шипы и платформы
    (L) => {
      L.W(160);
      L.ground(0, 22);
      L.row(8, 8, 10, "B");
      L.enemy(12); L.enemy(15);
      L.spikes(19, 2);
      L.mover(23, 10, 2, 2, 0.7);
      L.ground(27, 50);
      L.row(30, 9, 1, "S");
      L.row(32, 10, 5, "B"); L.spikes(33, 3); L.enemy(34, 9);
      L.flyer(40, 8, 2);
      L.col(44, 10, 3); L.spikes(45, 2); L.col(47, 10, 3);
      L.check(49);
      L.mover(51, 9, 2, 2, 0.8);
      L.ground(55, 80);
      L.row(58, 8, 12, "B");
      L.enemy(61); L.enemy(65);
      L.spikes(71, 2);
      L.row(74, 9, 1, "?");
      L.flyer(78, 9, 2);
      L.coins(81, 8, 4); L.flyer(83, 10, 2);
      L.ground(85, 110);
      L.stairs(88, 4); L.spikes(92, 3); L.stairs(95, 4, true);
      L.enemy(102); L.enemy(105);
      L.row(107, 9, 2, "?");
      L.mover(111, 10, 2, 2, 0.9);
      L.ground(115, 159);
      L.check(117);
      L.flyer(121, 8, 3); L.enemy(124);
      L.spikes(127, 2); L.enemy(131);
      L.col(135, 10, 3); L.spikes(136, 3); L.col(139, 10, 3);
      L.row(143, 9, 1, "S");
      L.stairs(147, 4);
      L.flag(154);
    },
    // Мир 6: логово Короля жуков. Решётка к флагу откроется, когда босс побеждён
    (L) => {
      L.W(72);
      L.ground(0, 71);
      L.coins(3, 10, 3); L.row(7, 9, 1, "S"); L.row(8, 9, 1, "?");
      L.row(20, 9, 3, "B"); L.row(42, 9, 3, "B");
      L.coins(20, 7, 3); L.coins(42, 7, 3);
      L.boss(38);
      L.gate(56);
      L.flag(64);
    },
  ];

  /* ---------- Фоновая мелодия: своя, 8-бит, по кругу ---------- */
  function makeMusic() {
    const MEL = [72, 0, 76, 79, 81, 0, 79, 76, 74, 0, 76, 0, 72, 0, 67, 0, 72, 0, 76, 79, 84, 0, 81, 79, 76, 0, 74, 0, 72, 0, 0, 0];
    const BASS = [48, 48, 55, 55, 53, 53, 55, 43];
    const STEP = 60 / 150 / 2; // восьмые при 150 ударах в минуту
    let timer = 0, next = 0, i = 0, out = null;
    const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);
    function note(a, m, t, dur, type, vol) {
      const o = a.createOscillator(), gn = a.createGain();
      o.type = type; o.frequency.value = hz(m);
      gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(gn).connect(out); o.start(t); o.stop(t + dur + 0.02);
    }
    function tick() {
      const a = Arcade.Sound.audio();
      if (!a || !out || Arcade.Music.playing) return stop(); // играет плеер — 8-бит молчит
      while (next < a.currentTime + 0.3) {
        if (MEL[i]) note(a, MEL[i], next, STEP * 0.9, "square", 0.035);
        if (i % 2 === 0) note(a, BASS[(i >> 2) % BASS.length], next, STEP * 1.6, "triangle", 0.09);
        if (i % 4 === 2) note(a, 96, next, 0.03, "square", 0.012); // «хай-хэт»
        next += STEP;
        i = (i + 1) % MEL.length;
      }
    }
    function start() {
      const a = Arcade.Sound.audio();
      if (!a || Arcade.Music.playing) return;
      stop();
      out = a.createGain(); out.gain.value = 1; out.connect(a.destination);
      next = a.currentTime + 0.05; i = 0;
      timer = setInterval(tick, 80);
      tick();
    }
    function stop() { clearInterval(timer); timer = 0; if (out) { try { out.disconnect(); } catch (e) { /* уже отключён */ } out = null; } }
    return { start, stop, get playing() { return !!out; } };
  }

  Arcade.add({
    id: "pixelrun", name: "Пиксель-ран", emoji: "🐸", color: "#3dff9c", scoreIcon: "⭐", realtime: true,
    desc: "Платформер: 6 миров и босс",
    // Кнопки в начале: «с начала» и «продолжить» с самого дальнего открытого мира
    get modes() {
      const n = Math.min(LEVELS.length, Arcade.store.get("pr-reached", 1));
      const m = [{ id: "", label: "Играть с начала", sub: "мир 1" }];
      if (n > 1) m.push({ id: "cont", label: `Продолжить с мира ${n}`, sub: NAMES[n - 1] });
      return m;
    },
    how: "Беги к флагу! ◀ ▶ — бег, ⤒ — прыжок (держи — выше). Прыгай на жуков сверху, бей блоки «?» головой, обходи шипы. В конце — Король жуков: прыгни ему на голову 5 раз.",
    keys: "<kbd>←</kbd><kbd>→</kbd> или <kbd>A</kbd><kbd>D</kbd> — бег · <kbd>Пробел</kbd>/<kbd>↑</kbd> — прыжок (держи — выше) · <kbd>M</kbd> — 8-бит музыка · <kbd>P</kbd> — пауза",
    tips: ["Держи прыжок дольше — лягушка прыгнет выше.", "Можно прыгнуть чуть позже края платформы — есть маленькая фора.", "Синий кристалл даёт щит: один удар не страшен.", "Король жуков после каждого удара бегает быстрее — прыгай, когда он развернётся.", "Флаг посередине уровня — это чекпоинт."],

    create(ctx) {
      const hud = document.createElement("div");
      hud.className = "pr-hud";
      hud.innerHTML = `<span class="pr-lives"></span><span>🪙 <b class="pr-coins">0</b></span><span>⏱ <b class="pr-time">300</b></span><span class="pr-lvl">1-1</span><button class="pr-mus" type="button" aria-label="Музыка">🎵</button>`;
      const cvs = document.createElement("canvas");
      cvs.className = "pr-cvs";
      ctx.root.append(hud, cvs);
      const g = cvs.getContext("2d");
      const livesEl = hud.querySelector(".pr-lives"), coinsEl = hud.querySelector(".pr-coins"), timeEl = hud.querySelector(".pr-time"), lvlEl = hud.querySelector(".pr-lvl");
      const musBtn = hud.querySelector(".pr-mus");

      ctx.controls.innerHTML = `<div class="pr-pad touch-only">
        <div class="pr-lr"><button type="button" class="kbtn" data-k="left" aria-label="Влево">◀</button><button type="button" class="kbtn" data-k="right" aria-label="Вправо">▶</button></div>
        <button type="button" class="kbtn pr-jump" data-k="jump" aria-label="Прыжок">⤒</button></div>`;

      const music = makeMusic();
      let musicOn = ctx.store.get("pr-music", true);
      const syncMus = () => { musBtn.classList.toggle("off", !musicOn); musBtn.textContent = musicOn ? "🎵" : "🔇"; };
      syncMus();
      musBtn.addEventListener("click", () => {
        musicOn = !musicOn;
        ctx.store.set("pr-music", musicOn);
        syncMus();
        if (musicOn && ctx.running) music.start(); else music.stop();
      });

      /* ---------- Состояние ---------- */
      const keys = { left: false, right: false, jump: false };
      let jumpBuf = 0;
      let lvl = 0, L = null, grid = null, LW = 0, enemies = [], movers = [], items = [], pops = [], bumps = new Map();
      let p = null, cam = 0, score = 0, coins = 0, lives = 3, shield = false;
      let state = "idle", stT = 0, frame = 0, timeLeft = 300, checkpoint = null, banner = 0;
      let raf = 0, last = 0, acc = 0;
      let ps = 2, viewW = 200, dpr = 1;
      let mountains = [], stars = [];
      let boss = null, bossDead = false;
      const TH = () => THEMES[lvl % THEMES.length];

      function hudLives() { livesEl.textContent = "❤️".repeat(Math.max(0, lives)) + (shield ? " 🛡️" : ""); }
      function hudAll() { hudLives(); coinsEl.textContent = coins; timeEl.textContent = timeLeft; lvlEl.textContent = "Мир " + (lvl + 1); ctx.score(score); }

      /* ---------- Размеры: целый масштаб — пиксели остаются чёткими ---------- */
      function fit() {
        const { w, h } = ctx.size();
        dpr = Math.min(window.devicePixelRatio || 1, 3);
        const avail = h - 40;
        ps = Math.max(1, Math.floor(Math.min(avail / (H * T), w / (11 * T)) * dpr));
        const cw = Math.floor(Math.min(w, 760) * dpr);
        cvs.width = cw; cvs.height = H * T * ps;
        viewW = cw / ps;
        cvs.style.width = cw / dpr + "px";
        cvs.style.height = (H * T * ps) / dpr + "px";
        hud.style.width = cw / dpr + "px";
        draw();
      }

      function loadLevel(n, keepCheckpoint) {
        lvl = n;
        if (n + 1 > ctx.store.get("pr-reached", 1)) ctx.store.set("pr-reached", n + 1); // запоминаем, докуда дошли
        L = build(LEVELS[n]);
        grid = L.g.map((r) => r.slice());
        LW = L.W;
        if (!keepCheckpoint) checkpoint = { x: 2 * T, y: 13 * T - 13 };
        bossDead = false;
        resetActors();
        timeLeft = 300;
        banner = 100;
        // Фон: горы и звёзды под длину уровня
        mountains = [];
        for (let x = 0; x < LW * T; x += 4) {
          mountains.push([
            40 + Math.sin(x * 0.011) * 22 + Math.sin(x * 0.027) * 12,
            25 + Math.sin(x * 0.019 + 2) * 16 + Math.sin(x * 0.05) * 6,
          ]);
        }
        stars = Array.from({ length: 40 }, () => ({ x: Math.random() * 400, y: Math.random() * 150, b: Math.random() }));
        hudAll();
      }
      function resetActors() {
        enemies = L.enemies.map((e) => ({ x: e.x, y: e.y, w: 14, h: 8, vx: -0.5, vy: 0, alive: true, squash: 0, active: false, fly: !!e.fly, by: e.y, amp: e.amp || 0, ph: Math.random() * 6 }));
        // Босс: 5 жизней, после поражения не возвращается
        boss = L.boss && !bossDead ? { x: L.boss.x, y: L.boss.y, w: 44, h: 22, vx: -0.8, vy: 0, hp: 5, inv: 0, t: 0, active: false } : null;
        movers = L.movers.map((m) => ({ ...m, x: m.x0, pos: 0, dir: 1, dx: 0 }));
        items = []; pops = [];
        p = { x: checkpoint.x, y: checkpoint.y, w: 12, h: 13, vx: 0, vy: 0, ground: false, face: 1, coyote: 0, inv: 60, on: null, anim: 0 };
        cam = Math.max(0, p.x - viewW * 0.42);
      }

      /* ---------- Столкновения с клетками ---------- */
      const tileAt = (tx, ty) => (ty < 0 || ty >= H || tx < 0 || tx >= LW ? "." : grid[ty][tx]);
      function solidAt(tx, ty) {
        if (tx < 0 || tx >= LW) return true; // края уровня — стены
        if (ty < 0 || ty >= H) return false;
        if (grid[ty][tx] === "G") return !bossDead; // решётка открывается после босса
        return SOLID.has(grid[ty][tx]);
      }
      function moveX(e, dx) {
        e.x += dx;
        const y0 = Math.floor(e.y / T), y1 = Math.floor((e.y + e.h - 0.01) / T);
        if (dx > 0) {
          const tx = Math.floor((e.x + e.w - 0.01) / T);
          for (let ty = y0; ty <= y1; ty++) if (solidAt(tx, ty)) { e.x = tx * T - e.w; return true; }
        } else if (dx < 0) {
          const tx = Math.floor(e.x / T);
          for (let ty = y0; ty <= y1; ty++) if (solidAt(tx, ty)) { e.x = (tx + 1) * T; return true; }
        }
        return false;
      }
      function moveY(e, dy) {
        e.y += dy;
        const x0 = Math.floor(e.x / T), x1 = Math.floor((e.x + e.w - 0.01) / T);
        if (dy > 0) {
          const ty = Math.floor((e.y + e.h - 0.01) / T);
          for (let tx = x0; tx <= x1; tx++) if (solidAt(tx, ty)) { e.y = ty * T - e.h; return { dir: 1 }; }
        } else if (dy < 0) {
          const ty = Math.floor(e.y / T);
          let hit = null, best = 1e9;
          for (let tx = x0; tx <= x1; tx++) {
            if (!solidAt(tx, ty)) continue;
            const d = Math.abs((tx + 0.5) * T - (e.x + e.w / 2));
            if (d < best) { best = d; hit = tx; }
          }
          if (hit !== null) { e.y = (ty + 1) * T; return { dir: -1, tx: hit, ty }; }
        }
        return null;
      }
      const overlap = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

      /* ---------- События ---------- */
      function addScore(n, x, y) {
        score += n;
        ctx.score(score);
        if (x !== undefined) pops.push({ x, y, t: 0, txt: "+" + n });
      }
      function bump(tx, ty) {
        const t = grid[ty][tx];
        bumps.set(tx + "," + ty, 10);
        if (t === "?") {
          grid[ty][tx] = "u";
          coins++; coinsEl.textContent = coins;
          addScore(50, tx * T + 8, ty * T - 6);
          pops.push({ x: tx * T + 4, y: ty * T - 10, t: 0, coin: true });
          ctx.sfx("pop");
        } else if (t === "S") {
          grid[ty][tx] = "u";
          items.push({ x: tx * T + 3, y: ty * T, w: 10, h: 10, rise: 12 });
          ctx.sfx("flag");
        } else ctx.sfx("tap");
        // Жук на блоке, который ударили снизу, — улетает
        enemies.forEach((e) => {
          if (e.alive && Math.abs(e.x + e.w / 2 - (tx * T + 8)) < 14 && Math.abs(e.y + e.h - ty * T) < 3) kill(e);
        });
      }
      function kill(e) {
        e.alive = false; e.squash = 30;
        addScore(100, e.x + 7, e.y - 4);
        ctx.sfx("pop");
        ctx.vibe(15);
      }
      function hurt() {
        if (p.inv > 0 || state !== "play") return;
        if (shield) {
          shield = false; p.inv = 90; hudLives();
          ctx.sfx("boom"); ctx.vibe(40);
          return;
        }
        die();
      }
      function die() {
        if (state !== "play") return;
        state = "dead"; stT = 0;
        lives--;
        hudLives();
        p.vy = -6; p.vx = 0;
        music.stop();
        ctx.sfx("boom");
        ctx.vibe([80, 40, 80]);
      }
      function clearLevel() {
        state = "clear"; stT = 0;
        music.stop();
        ctx.sfx("win");
        ctx.vibe([30, 40, 30]);
        const bonus = timeLeft * 5;
        addScore(bonus);
        pops.push({ x: p.x, y: p.y - 20, t: -40, txt: "+" + bonus + " за время" });
      }

      /* ---------- Один шаг физики (60 раз в секунду) ---------- */
      function step() {
        frame++;
        if (banner > 0) banner--;
        pops.forEach((q) => q.t++);
        pops = pops.filter((q) => q.t < 45);
        bumps.forEach((v, k) => { if (v <= 1) bumps.delete(k); else bumps.set(k, v - 1); });

        if (state === "dead") {
          stT++;
          p.vy = Math.min(7, p.vy + 0.35);
          p.y += p.vy;
          if (stT > 80) {
            if (lives <= 0) { state = "over"; ctx.over({ score, text: "Лягушка устала 🐸 Попробуй ещё!" }); return; }
            resetActors();
            timeLeft = Math.max(timeLeft, 150);
            state = "play";
            if (musicOn) music.start();
            hudAll();
          }
          return;
        }
        if (state === "clear") {
          stT++;
          if (stT > 130) {
            if (lvl + 1 < LEVELS.length) {
              loadLevel(lvl + 1);
              state = "play";
              if (musicOn) music.start();
            } else {
              state = "over";
              ctx.over({ score, win: true, title: "Все уровни пройдены! 🐸", text: "Флаг взят, жуки повержены. Легенда." });
            }
          }
          return;
        }
        if (state !== "play") return;

        // Время
        if (frame % 60 === 0) {
          timeLeft--;
          timeEl.textContent = timeLeft;
          if (timeLeft <= 0) return die();
        }

        // Платформы
        movers.forEach((m) => {
          const ox = m.x;
          m.pos += m.dir * m.speed;
          if (m.pos > m.range) { m.pos = m.range; m.dir = -1; }
          if (m.pos < 0) { m.pos = 0; m.dir = 1; }
          m.x = m.x0 + m.pos;
          m.dx = m.x - ox;
        });

        // Игрок: разгон, трение, прыжок
        const dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
        const accel = p.ground ? 0.32 : 0.22;
        if (dir) { p.vx += dir * accel; p.face = dir; } else if (p.ground) p.vx *= 0.78; else p.vx *= 0.96;
        p.vx = Math.max(-2.3, Math.min(2.3, p.vx));
        if (Math.abs(p.vx) < 0.05) p.vx = 0;
        if (jumpBuf > 0) jumpBuf--;
        if (p.ground) p.coyote = 6; else if (p.coyote > 0) p.coyote--;
        if (jumpBuf > 0 && p.coyote > 0) {
          p.vy = -JUMP; p.ground = false; p.coyote = 0; jumpBuf = 0; p.on = null;
          ctx.sfx("jump");
        }
        if (!keys.jump && p.vy < -3) p.vy = -3; // отпустил кнопку — прыжок ниже
        p.vy = Math.min(7, p.vy + GRAV);

        if (p.on) moveX(p, p.on.dx); // платформа везёт лягушку
        moveX(p, p.vx) && (p.vx = 0);
        const prevBottom = p.y + p.h;
        const hy = moveY(p, p.vy);
        p.ground = false; p.on = null;
        if (hy && hy.dir === 1) { p.vy = 0; p.ground = true; }
        if (hy && hy.dir === -1) { p.vy = 0.5; bump(hy.tx, hy.ty); }
        // Приземление на движущуюся платформу
        for (const m of movers) {
          if (p.vy >= 0 && prevBottom <= m.y + 2 && p.y + p.h >= m.y && p.x + p.w > m.x && p.x < m.x + m.w) {
            p.y = m.y - p.h; p.vy = 0; p.ground = true; p.on = m;
          }
        }
        if (p.inv > 0) p.inv--;
        p.anim += Math.abs(p.vx) * 0.12;

        // Камера
        cam = Math.max(0, Math.min(LW * T - viewW, p.x + p.w / 2 - viewW * 0.42));

        // Клетки, которых касается лягушка: монеты, шипы, чекпоинт, флаг
        const x0 = Math.floor(p.x / T), x1 = Math.floor((p.x + p.w - 0.01) / T);
        const y0 = Math.floor(p.y / T), y1 = Math.floor((p.y + p.h - 0.01) / T);
        for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) {
          const t = tileAt(tx, ty);
          if (t === "o") {
            grid[ty][tx] = ".";
            coins++; coinsEl.textContent = coins;
            addScore(50);
            ctx.sfx("pop");
            if (coins % 50 === 0) { lives++; hudLives(); ctx.sfx("win"); pops.push({ x: p.x, y: p.y - 12, t: 0, txt: "+1 ❤" }); }
          } else if (t === "^") {
            if (overlap(p, { x: tx * T + 2, y: ty * T + 7, w: 12, h: 9 })) hurt();
          } else if (t === "C" && (!checkpoint || checkpoint.x < tx * T)) {
            checkpoint = { x: tx * T, y: 13 * T - 13 };
            grid[ty][tx] = "c";
            ctx.sfx("flag");
            pops.push({ x: tx * T, y: ty * T - 10, t: 0, txt: "чекпоинт" });
          }
        }
        if (p.x + p.w >= L.flagX * T + 6 && (!L.boss || bossDead)) return clearLevel();
        if (p.y > H * T + 10) return die();

        // Бонус-щит
        items.forEach((it) => {
          if (it.rise > 0) { it.y -= 1; it.rise--; }
          if (!it.got && overlap(p, it)) {
            it.got = true; shield = true; hudLives();
            addScore(200, it.x, it.y - 4);
            ctx.sfx("clear");
          }
        });
        items = items.filter((it) => !it.got);

        // Жуки
        for (const e of enemies) {
          if (!e.alive) { if (e.squash > 0) e.squash--; continue; }
          if (!e.active) { if (e.x < cam + viewW + 24) e.active = true; else continue; }
          if (e.fly) {
            // Летучий жук плавает вверх-вниз на месте
            e.y = e.by + Math.sin(frame * 0.045 + e.ph) * e.amp * T * 0.5;
            if (overlap(p, e)) {
              if (p.vy > 0 && prevBottom <= e.y + 6) { kill(e); p.vy = keys.jump ? -8 : -5; } else hurt();
            }
            continue;
          }
          e.vy = Math.min(7, e.vy + 0.45);
          const hy2 = moveY(e, e.vy);
          const grounded = hy2 && hy2.dir === 1;
          if (grounded) e.vy = 0;
          if (moveX(e, e.vx)) e.vx = -e.vx;
          else if (grounded) {
            // Не падаем с края — разворачиваемся
            const fx = e.vx > 0 ? Math.floor((e.x + e.w + 1) / T) : Math.floor((e.x - 1) / T);
            const fy = Math.floor((e.y + e.h + 1) / T);
            if (!solidAt(fx, fy)) e.vx = -e.vx;
          }
          if (e.y > H * T) { e.alive = false; continue; }
          if (overlap(p, e)) {
            if (p.vy > 0 && prevBottom <= e.y + 5) {
              kill(e);
              p.vy = keys.jump ? -8 : -5; // прыгнул сверху — отскок
            } else hurt();
          }
        }

        // Босс: ходит, прыгает, выпускает жуков. 5 прыжков на голову — и он повержен
        if (boss) {
          const b = boss;
          if (!b.active && b.x < cam + viewW) { b.active = true; banner = 0; pops.push({ x: b.x + 22, y: b.y - 14, t: -20, txt: "КОРОЛЬ ЖУКОВ!" }); ctx.sfx("boom"); }
          if (b.active && b.hp > 0) {
            b.t++;
            if (b.inv > 0) b.inv--;
            b.vy = Math.min(7, b.vy + 0.45);
            const by = moveY(b, b.vy);
            const onGround = by && by.dir === 1;
            if (onGround) b.vy = 0;
            if (moveX(b, b.vx)) b.vx = -b.vx;
            // Прыжок и разворот к лягушке
            if (onGround && b.t % 150 === 0) { b.vy = -7.5; b.vx = Math.sign(p.x - b.x || 1) * Math.abs(b.vx); }
            // Выпускает маленьких жуков
            if (b.t % 240 === 120 && enemies.filter((e) => e.alive).length < 3) {
              enemies.push({ x: b.x + 15, y: b.y + 10, w: 14, h: 8, vx: Math.sign(p.x - b.x || 1) * 0.6, vy: -3, alive: true, squash: 0, active: true, fly: false });
              ctx.sfx("pop");
            }
            if (overlap(p, b)) {
              if (p.vy > 0 && prevBottom <= b.y + 8) {
                p.vy = -8.5;
                if (b.inv === 0) {
                  b.hp--; b.inv = 50;
                  b.vx = Math.sign(b.vx || -1) * Math.min(2, Math.abs(b.vx) + 0.25); // злится — быстрее
                  addScore(300, b.x + 22, b.y - 6);
                  ctx.sfx("boom"); ctx.vibe([40, 30, 40]);
                  if (b.hp <= 0) {
                    bossDead = true;
                    b.dead = 90;
                    enemies.forEach((e) => { if (e.alive) kill(e); });
                    addScore(2000, b.x + 22, b.y - 20);
                    ctx.sfx("win"); ctx.confetti(100);
                    pops.push({ x: b.x + 22, y: b.y - 30, t: -30, txt: "РЕШЁТКА ОТКРЫТА →" });
                  }
                }
              } else if (b.inv === 0) hurt();
            }
          } else if (b.hp <= 0 && b.dead > 0) b.dead--;
        }
      }

      /* ---------- Рисование ---------- */
      function tile(t, x, y, tx, ty) {
        switch (t) {
          case "#": {
            const th = TH();
            const top = tileAt(tx, ty - 1) !== "#";
            g.fillStyle = th.ground; g.fillRect(x, y, T, T);
            g.fillStyle = th.dot;
            if ((tx + ty) % 2) g.fillRect(x + 3, y + 6, 2, 2); else g.fillRect(x + 10, y + 11, 2, 2);
            if (top) { g.fillStyle = th.top; g.fillRect(x, y, T, 3); g.fillStyle = th.topD; g.fillRect(x, y + 3, T, 2); }
            break;
          }
          case "G":
            if (bossDead) break;
            g.fillStyle = "#ff3d6e";
            g.fillRect(x + 2, y, 3, T); g.fillRect(x + 7, y, 3, T); g.fillRect(x + 12, y, 3, T);
            if (ty === 3 || ty === 12) g.fillRect(x, y + (ty === 3 ? 0 : 13), T, 3);
            break;
          case "B":
            g.fillStyle = "#5b1a6e"; g.fillRect(x, y, T, T);
            g.fillStyle = "#ff3df2";
            g.fillRect(x, y, T, 1); g.fillRect(x, y + 7, T, 1); g.fillRect(x, y + 15, T, 1);
            g.fillRect(x + 7, y, 1, 7); g.fillRect(x + 3, y + 8, 1, 7); g.fillRect(x + 12, y + 8, 1, 7);
            break;
          case "?": case "S": {
            const sh = (frame >> 4) % 4 === 0;
            g.fillStyle = sh ? "#ffe53d" : "#ffb13d"; g.fillRect(x, y, T, T);
            g.fillStyle = "#7a3d00"; g.fillRect(x, y + 15, T, 1); g.fillRect(x + 15, y, 1, T);
            g.fillStyle = "#ffffff";
            // Пиксельный «?»
            g.fillRect(x + 5, y + 3, 6, 2); g.fillRect(x + 10, y + 4, 2, 4); g.fillRect(x + 7, y + 7, 4, 2); g.fillRect(x + 7, y + 9, 2, 2); g.fillRect(x + 7, y + 12, 2, 2);
            break;
          }
          case "u":
            g.fillStyle = "#4a3a5a"; g.fillRect(x, y, T, T);
            g.fillStyle = "#2a2036"; g.fillRect(x, y + 15, T, 1); g.fillRect(x + 15, y, 1, T);
            g.fillStyle = "#6a5a7a"; g.fillRect(x + 2, y + 2, 2, 2); g.fillRect(x + 12, y + 2, 2, 2); g.fillRect(x + 2, y + 12, 2, 2); g.fillRect(x + 12, y + 12, 2, 2);
            break;
          case "^":
            g.fillStyle = "#ff3d6e";
            for (let k = 0; k < 2; k++) for (let r = 0; r < 8; r++) g.fillRect(x + k * 8 + 4 - (r >> 1), y + 8 + r, 1 + (r >> 1) * 2, 1);
            g.fillStyle = "#ffffff"; g.fillRect(x + 4, y + 8, 1, 1); g.fillRect(x + 12, y + 8, 1, 1);
            break;
          case "o": {
            const k = Math.abs(Math.cos(frame * 0.08 + tx));
            const w = Math.max(2, Math.round(8 * k));
            g.drawImage(COIN, x + 4 + (8 - w) / 2, y + 4, w, 8);
            break;
          }
          case "C": case "c":
            g.fillStyle = "#a99bc9"; g.fillRect(x + 7, y, 2, T);
            g.fillStyle = t === "c" ? "#3dff9c" : "#ff9a3d"; g.fillRect(x + 9, y + 1, 6, 5);
            break;
          case "F":
            g.fillStyle = "#e8e0ff"; g.fillRect(x + 7, y, 2, T);
            if (ty === 3) {
              g.fillStyle = "#ffe53d"; g.fillRect(x + 6, y - 3, 4, 4);
              const wave = (frame >> 3) % 2;
              g.fillStyle = "#3dff9c"; g.fillRect(x - 9, y + 2 + wave, 16, 9);
              g.fillStyle = "#0b0614"; g.fillRect(x - 5, y + 5 + wave, 2, 2); g.fillRect(x + 1, y + 5 + wave, 2, 2);
            }
            break;
        }
      }

      function draw() {
        if (!L) { g.fillStyle = "#12062a"; g.fillRect(0, 0, cvs.width, cvs.height); return; }
        g.setTransform(ps, 0, 0, ps, 0, 0);
        g.imageSmoothingEnabled = false;
        const cx = Math.round(cam * ps) / ps;
        const VW = Math.ceil(viewW);
        // Небо
        const th = TH();
        const sky = g.createLinearGradient(0, 0, 0, H * T);
        sky.addColorStop(0, th.sky[0]); sky.addColorStop(0.7, th.sky[1]); sky.addColorStop(1, th.sky[2]);
        g.fillStyle = sky; g.fillRect(0, 0, VW, H * T);
        // Звёзды и неоновое солнце
        g.fillStyle = "#ffffff";
        for (const s of stars) {
          const sx = ((Math.round(s.x - cx * 0.1) % 400) + 400) % 400; // звёзды повторяются каждые 400px
          if (sx < VW) { g.globalAlpha = 0.3 + s.b * 0.6; g.fillRect(sx, Math.round(s.y), 1, 1); }
        }
        g.globalAlpha = 1;
        const sunX = Math.round(VW * 0.7 - cx * 0.05);
        g.fillStyle = th.sun; g.globalAlpha = 0.35;
        for (let r = 0; r < 26; r++) {
          if (r > 14 && r % 3 === 0) continue;
          const half = Math.round(Math.sqrt(26 * 26 - (26 - r) * (26 - r)));
          g.fillRect(sunX - half, 60 + r, half * 2, 1);
        }
        g.globalAlpha = 1;
        // Горы в два слоя (дальние медленнее)
        [[0.25, th.far, 0], [0.5, th.near, 1]].forEach(([k, col, idx]) => {
          g.fillStyle = col;
          const off = cx * k;
          for (let sx = 0; sx < VW; sx += 4) {
            const wx = Math.floor((sx + off) / 4) % mountains.length;
            const hgt = Math.round(mountains[(wx + mountains.length) % mountains.length][idx] + (idx ? 10 : 30));
            g.fillRect(sx, H * T - 32 - hgt, 4, hgt + 32);
            if (idx) { g.fillStyle = th.edge; g.fillRect(sx, H * T - 32 - hgt, 4, 1); g.fillStyle = col; }
          }
        });
        // Клетки
        const tx0 = Math.max(0, Math.floor(cx / T)), tx1 = Math.min(LW - 1, Math.floor((cx + VW) / T));
        for (let ty = 0; ty < H; ty++) for (let tx = tx0; tx <= tx1; tx++) {
          const t = grid[ty][tx];
          if (t === ".") continue;
          const b = bumps.get(tx + "," + ty);
          const dy = b ? -Math.round(Math.sin((b / 10) * Math.PI) * 4) : 0;
          tile(t, Math.round(tx * T - cx), ty * T + dy, tx, ty);
        }
        // Платформы
        movers.forEach((m) => {
          const x = Math.round(m.x - cx);
          g.fillStyle = "#3de0ff"; g.fillRect(x, m.y, m.w, 5);
          g.fillStyle = "#1a6a8a"; g.fillRect(x, m.y + 5, m.w, 3);
          g.fillStyle = "#ffffff"; for (let k = 2; k < m.w; k += 8) g.fillRect(x + k, m.y + 1, 2, 1);
        });
        // Бонус-щит: кристалл
        items.forEach((it) => {
          const x = Math.round(it.x - cx), y = Math.round(it.y + Math.sin(frame * 0.15) * 1.5);
          g.fillStyle = "#3de0ff";
          for (let r = 0; r < 10; r++) { const hw = r < 5 ? r + 1 : 10 - r; g.fillRect(x + 5 - hw, y + r, hw * 2, 1); }
          g.fillStyle = "#ffffff"; g.fillRect(x + 4, y + 3, 2, 2);
        });
        // Жуки
        enemies.forEach((e) => {
          const x = Math.round(e.x - cx - 1);
          if (x < -20 || x > VW + 20) return;
          if (e.alive) {
            if (e.fly) {
              // Крылышки машут
              const up = (frame >> 2) % 2;
              g.fillStyle = "rgba(255,255,255,.85)";
              g.fillRect(x + 2, Math.round(e.y) - (up ? 4 : 2), 5, up ? 4 : 2);
              g.fillRect(x + 9, Math.round(e.y) - (up ? 4 : 2), 5, up ? 4 : 2);
            }
            g.drawImage(BUG[(frame >> 3) % 2], x, Math.round(e.y));
          } else if (e.squash > 0) g.drawImage(BUG_FLAT, x, Math.round(e.y + 5));
        });
        // Король жуков: большой жук в короне
        if (boss && (boss.hp > 0 || boss.dead > 0)) {
          const b = boss;
          const x = Math.round(b.x - cx - 2), y = Math.round(b.y - 2);
          if (b.hp > 0) {
            if (!(b.inv > 0 && (frame >> 2) % 2)) {
              g.drawImage(BUG[(frame >> 3) % 2], x, y, 48, 24);
              // Корона
              g.fillStyle = "#ffe53d";
              g.fillRect(x + 14, y - 6, 20, 4);
              g.fillRect(x + 14, y - 10, 4, 4); g.fillRect(x + 22, y - 12, 4, 6); g.fillRect(x + 30, y - 10, 4, 4);
              g.fillStyle = "#ff3d6e"; g.fillRect(x + 23, y - 9, 2, 2);
              // Злые брови
              g.fillStyle = "#0b0614";
              g.fillRect(x + 10, y + 6, 8, 2); g.fillRect(x + 30, y + 6, 8, 2);
            }
          } else {
            g.globalAlpha = b.dead / 90;
            g.drawImage(BUG_FLAT, x, y + 15, 48, 9);
            g.globalAlpha = 1;
          }
        }
        // Лягушка (мигает, когда неуязвима)
        if (p && !(p.inv > 0 && (frame >> 2) % 2 && state === "play")) {
          const fr = state === "dead" || !p.ground ? FROG.jump : Math.abs(p.vx) > 0.3 && Math.floor(p.anim) % 2 ? FROG.run : FROG.stand;
          const img = p.face < 0 ? fr.l : fr.r;
          const x = Math.round(p.x - cx - 2), y = Math.round(p.y - 1);
          if (state === "dead") { g.save(); g.translate(x + 8, y + 7); g.scale(1, -1); g.drawImage(img, -8, -7); g.restore(); }
          else g.drawImage(img, x, y);
          if (shield && state === "play") {
            g.strokeStyle = (frame >> 3) % 2 ? "#3de0ff" : "#ffffff";
            g.lineWidth = 1;
            g.beginPath(); g.arc(x + 8, y + 7, 11, 0, Math.PI * 2); g.stroke();
          }
        }
        // Всплывающие очки
        g.textAlign = "center"; g.textBaseline = "middle";
        g.font = "8px 'Russo One', sans-serif";
        pops.forEach((q) => {
          if (q.t < 0) return;
          const x = Math.round(q.x - cx), y = Math.round(q.y - q.t * 0.6);
          g.globalAlpha = Math.max(0, 1 - q.t / 45);
          if (q.coin) g.drawImage(COIN, x, y - q.t * 0.8);
          else { g.fillStyle = "#ffffff"; g.fillText(q.txt, x, y); }
        });
        g.globalAlpha = 1;
        // Надписи по центру
        const center = (txt, sub) => {
          g.fillStyle = "rgba(7,4,15,.55)"; g.fillRect(0, 70, VW, sub ? 46 : 32);
          g.fillStyle = "#3dff9c"; g.font = "14px 'Russo One', sans-serif";
          g.fillText(txt, VW / 2, 87);
          if (sub) { g.fillStyle = "#ffffff"; g.font = "8px 'Russo One', sans-serif"; g.fillText(sub, VW / 2, 105); }
        };
        if (state === "clear") center("УРОВЕНЬ ПРОЙДЕН!", lvl + 1 < LEVELS.length ? "дальше — мир " + (lvl + 2) : "это был последний 🏁");
        else if (banner > 0 && state === "play") center("МИР " + (lvl + 1), NAMES[lvl]);
        // Полоска здоровья босса
        if (boss && boss.active && boss.hp > 0) {
          const bw = 80, bx = Math.round(VW / 2 - bw / 2);
          g.fillStyle = "rgba(7,4,15,.7)"; g.fillRect(bx - 4, 6, bw + 8, 20);
          g.fillStyle = "#ffffff"; g.font = "7px 'Russo One', sans-serif";
          g.fillText("КОРОЛЬ ЖУКОВ", VW / 2, 12);
          g.fillStyle = "#3a0c18"; g.fillRect(bx, 18, bw, 5);
          g.fillStyle = "#ff3d6e"; g.fillRect(bx, 18, Math.round((bw * boss.hp) / 5), 5);
        }
      }

      /* ---------- Цикл ---------- */
      function loop(now) {
        acc += Math.min(100, now - last);
        last = now;
        while (acc >= 1000 / 60) { step(); acc -= 1000 / 60; }
        draw();
        raf = requestAnimationFrame(loop);
      }
      function run() { cancelAnimationFrame(raf); last = performance.now(); acc = 0; raf = requestAnimationFrame(loop); }

      /* ---------- Управление ---------- */
      ctx.controls.querySelectorAll(".kbtn").forEach((b) => {
        const k = b.dataset.k;
        const on = (e) => { e.preventDefault(); keys[k] = true; if (k === "jump") jumpBuf = 8; b.classList.add("down"); };
        const off = () => { keys[k] = false; b.classList.remove("down"); };
        b.addEventListener("pointerdown", on);
        ["pointerup", "pointercancel", "pointerleave"].forEach((ev) => b.addEventListener(ev, off));
      });
      const KEYMAP = { ArrowLeft: "left", a: "left", ф: "left", ArrowRight: "right", d: "right", в: "right", " ": "jump", ArrowUp: "jump", w: "jump", ц: "jump" };
      const onKeyUp = (e) => { const k = KEYMAP[e.key] || KEYMAP[e.key.toLowerCase()]; if (k) keys[k] = false; };
      addEventListener("keyup", onKeyUp);
      const onBlur = () => { keys.left = keys.right = keys.jump = false; };
      addEventListener("blur", onBlur);

      fit();
      loadLevel(0);
      state = "idle";
      draw();

      return {
        start(mode) {
          score = 0; coins = 0; lives = 3; shield = false; checkpoint = null;
          loadLevel(mode === "cont" ? Math.min(LEVELS.length, ctx.store.get("pr-reached", 1)) - 1 : 0);
          state = "play";
          keys.left = keys.right = keys.jump = false;
          hudAll();
          run();
          if (musicOn) music.start();
        },
        pause() { cancelAnimationFrame(raf); music.stop(); onBlur(); },
        resume() { run(); if (musicOn && state === "play") music.start(); },
        key(e) {
          if (e.key === "m" || e.key === "ь") { musBtn.click(); return true; }
          const k = KEYMAP[e.key] || KEYMAP[e.key.toLowerCase()];
          if (!k) return false;
          if (k === "jump" && !e.repeat) jumpBuf = 8;
          keys[k] = true;
          return true;
        },
        resize: fit,
        destroy() { cancelAnimationFrame(raf); music.stop(); removeEventListener("keyup", onKeyUp); removeEventListener("blur", onBlur); },
      };
    },
  });
})();
