/* =====================================================================
   РАСКРАСКА ПО НОМЕРАМ — пиксельные картинки 16×16.
   Выбираешь цвет с номером внизу и закрашиваешь клетки с этим номером
   (можно вести пальцем). Прогресс каждой картинки сохраняется.
   ===================================================================== */
(() => {
  // Картинки: строки 16×16, каждая буква — цвет из палитры
  const PICS = [
    {
      id: "heart", name: "Сердечко", pal: { ".": "#fff0f6", a: "#ff3d6e", b: "#ffb3cc", c: "#9a1040" },
      rows: [
        "................", "................", "...ccc....ccc...", "..caaac..caaac..",
        ".cabbaaccaaaaac.", ".cabaaaaaaaaaac.", ".caaaaaaaaaaaac.", ".caaaaaaaaaaaac.",
        "..caaaaaaaaaac..", "...caaaaaaaac...", "....caaaaaac....", ".....caaaac.....",
        "......caac......", ".......cc.......", "................", "................",
      ],
    },
    {
      id: "frog", name: "Лягушка", pal: { ".": "#d9f7ff", g: "#3dff9c", d: "#14a35c", w: "#ffffff", k: "#0b0614", p: "#ff7ab8" },
      rows: [
        "................", "..www......www..", ".wwwww....wwwww.", ".wwkkw....wkkww.",
        ".wwkkwggggwkkww.", ".gwwwggggggwwwg.", "gggggggggggggggg", "gppggggggggggppg",
        "gggggggggggggggg", "ggdggggggggggdgg", "gggddddddddddggg", ".gggggggggggggg.",
        "..gggggggggggg..", "...dddd..dddd...", "................", "................",
      ],
    },
    {
      id: "cat", name: "Котик", pal: { ".": "#e8dcff", o: "#ff9a3d", y: "#ffd9a0", k: "#0b0614", w: "#ffffff", p: "#ff7ab8" },
      rows: [
        "................", ".o............o.", ".oo..........oo.", ".ooo........ooo.",
        ".oooooooooooooo.", ".oooooooooooooo.", ".ooowkoooowkooo.", ".ooowkoooowkooo.",
        ".oooooooooooooo.", ".ooyyyyppyyyyoo.", ".ooyyyykkyyyyoo.", "..ooyyyyyyyyoo..",
        "...oooooooooo...", "................", "................", "................",
      ],
    },
    {
      id: "rocket", name: "Ракета", pal: { ".": "#160a33", w: "#f4eeff", r: "#ff3d6e", b: "#3de0ff", y: "#ffe53d", o: "#ff9a3d", g: "#8a7fa6", s: "#ffffff" },
      rows: [
        ".......rr.......", "......rrrr......", ".....wwwwww.....", ".....wwwwww.....",
        ".....wwbbww.....", ".s...wbbbbw.....", ".....wwbbww.....", ".....wwwwww...s.",
        ".....wwwwww.....", "....rwwwwwwr....", "...rrwwwwwwrr...", "...rr.gggg.rr...",
        "......oyyo......", "..s...oyyo......", ".......oo.......", "................",
      ],
    },
    {
      id: "ice", name: "Мороженое", pal: { ".": "#d9f7ff", p: "#ff7ab8", w: "#fff4e0", c: "#7a3d1a", y: "#e0a040", d: "#b07020", r: "#ff3d6e" },
      rows: [
        ".......r........", ".......r........", ".....pppppp.....", "....pppppppp....",
        "...ppwppppwppp..", "...pppppppppp...", "...wwwwwwwwww...", "..wwccwwwwccww..",
        "..wwwwwwwwwwww..", "...yydyydyydy...", "....ydyydyyd....", "....yyydyyyy....",
        ".....ydyydy.....", "......yyyy......", ".......yy.......", "................",
      ],
    },
    {
      id: "melon", name: "Арбуз", pal: { ".": "#fff6d0", r: "#ff3d6e", k: "#0b0614", w: "#fff4e0", g: "#3dff9c", d: "#14a35c" },
      rows: [
        "................", "................", "................", "................",
        ".rrrrrrrrrrrrrr.", ".rrrkrrrrrkrrrr.", "..rrrrrkrrrrrr..", "..rrkrrrrrrkrr..",
        "...rrrrrrrrrr...", "...wrrrkrrrrw...", "....wwrrrrww....", "....gwwwwwwg....",
        "....ddggggdd....", "......dddd......", "................", "................",
      ],
    },
    {
      id: "sunset", name: "Закат", pal: { v: "#a855ff", p: "#ff3df2", o: "#ff9a3d", y: "#ffe53d", b: "#3de0ff", n: "#1d3a8a" },
      rows: [
        "vvvvvvvvvvvvvvvv", "vvvvvvvvvvvvvvvv", "vvvvvvvvvvvvvvvv", "ppppppyyyypppppp",
        "pppppyyyyyyppppp", "ppppyyyyyyyypppp", "ooooyyyyyyyyoooo", "oooyyyyyyyyyyooo",
        "bbbbbbbbbbbbbbbb", "bbbyyyyyyyyyybbb", "nnnnyyyyyyyynnnn", "nnnnnnyyyynnnnnn",
        "bbbbbbbbbbbbbbbb", "nnnnnnnnnnnnnnnn", "nnbbnnnnnnbbnnnn", "nnnnnnnnnnnnnnnn",
      ],
    },
    {
      id: "fish", name: "Рыбка", pal: { ".": "#3de0ff", o: "#ff9a3d", y: "#ffe53d", w: "#ffffff", k: "#0b0614", s: "#ffd27a" },
      rows: [
        "................", "..w.............", "................", ".....oooo.......",
        "....oooooo....oo", "..ooooooooooo.oo", ".oowkoyoyoyoooo.", "ooowwoyoyoyooooo",
        ".oooooyoyoyoooo.", "..ooooooooooo.oo", "....oooooo....oo", ".....oooo.......",
        "...........w....", "................", "ssssssssssssssss", "ssssssssssssssss",
      ],
    },
  ];
  // Подготовка: номера цветов (по частоте — самый частый = 1)
  PICS.forEach((pic) => {
    pic.rows = pic.rows.map((r) => (r + "................").slice(0, 16));
    const cnt = {};
    pic.rows.join("").split("").forEach((ch) => { cnt[ch] = (cnt[ch] || 0) + 1; });
    pic.keys = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]);
    pic.cells = pic.rows.join("").split("").map((ch) => pic.keys.indexOf(ch));
    pic.colors = pic.keys.map((k) => pic.pal[k] || "#ffffff");
  });
  const N = 16;
  const loadDone = (store, pic) => {
    const s = store.get("paint-" + pic.id, "");
    return typeof s === "string" && s.length === N * N ? s.split("").map((c) => c === "1") : Array(N * N).fill(false);
  };
  // Светлый ли цвет (чтобы номер на нём был тёмным)
  const light = (hex) => { const v = parseInt(hex.slice(1), 16); return ((v >> 16) * 299 + ((v >> 8) & 255) * 587 + (v & 255) * 114) / 1000 > 150; };

  Arcade.add({
    id: "paint", name: "Раскраска", emoji: "🎨", color: "#ff7ab8", scoreIcon: "🖌", noBest: true,
    desc: "Раскрашивай картинки по номерам",
    how: "Выбери цвет с номером внизу и закрашивай клетки с таким же номером — можно вести пальцем. Нужные клетки подсвечены. Прогресс сохраняется.",
    keys: "<kbd>1</kbd>…<kbd>9</kbd> — выбрать цвет · мышью — зажми и веди",
    tips: ["Веди пальцем без отрыва — закрашиваются только клетки выбранного номера.", "Когда цвет закончился, игра сама переключится на следующий."],
    get modes() {
      return PICS.map((pic) => {
        const d = loadDone(Arcade.store, pic);
        const n = d.filter(Boolean).length;
        return { id: pic.id, label: pic.name, sub: n === N * N ? "✅ готово" : n ? Math.floor((n / (N * N)) * 100) + "%" : "не начата" };
      });
    },
    cardInfo(store) {
      const n = PICS.filter((p) => loadDone(store, p).every(Boolean)).length;
      return n ? `готово ${n} из ${PICS.length}` : `${PICS.length} картинок`;
    },

    create(ctx) {
      const cvs = document.createElement("canvas");
      cvs.className = "pt-cvs";
      ctx.root.append(cvs);
      const g = cvs.getContext("2d");
      const pal = document.createElement("div");
      pal.className = "pt-pal";
      ctx.controls.append(pal);

      let pic = PICS[0], done = loadDone(ctx.store, pic), sel = 0, cs = 22, dpr = 1, finished = false;

      function fit() {
        const { w, h } = ctx.size();
        cs = Math.max(14, Math.floor(Math.min(w, h, 640) / N));
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        cvs.width = cvs.height = cs * N * dpr;
        cvs.style.width = cvs.style.height = cs * N + "px";
        g.setTransform(dpr, 0, 0, dpr, 0, 0);
        draw();
      }

      function left(ci) { let n = 0; pic.cells.forEach((c, i) => { if (c === ci && !done[i]) n++; }); return n; }
      function progress() { return Math.floor((done.filter(Boolean).length / (N * N)) * 100); }

      function draw() {
        g.clearRect(0, 0, cs * N, cs * N);
        g.textAlign = "center"; g.textBaseline = "middle";
        g.font = `800 ${Math.round(cs * 0.48)}px Nunito, sans-serif`;
        for (let i = 0; i < N * N; i++) {
          const x = (i % N) * cs, y = ((i / N) | 0) * cs, c = pic.cells[i];
          if (done[i]) {
            g.fillStyle = pic.colors[c];
            g.fillRect(x, y, cs, cs);
            continue;
          }
          // Не закрашено: светлая клетка с номером, нужные сейчас — подсвечены
          const hot = c === sel && !finished;
          g.fillStyle = hot ? "#d6c8ff" : "#f4f0fa";
          g.fillRect(x, y, cs, cs);
          g.strokeStyle = "rgba(60,40,100,.18)";
          g.strokeRect(x + 0.5, y + 0.5, cs - 1, cs - 1);
          g.fillStyle = hot ? "#3a1a6e" : "#9a8fb6";
          g.fillText(c + 1, x + cs / 2, y + cs / 2 + 1);
        }
      }

      function buildPalette() {
        pal.innerHTML = "";
        pic.colors.forEach((col, ci) => {
          const b = document.createElement("button");
          b.type = "button";
          b.className = "pt-sw" + (ci === sel ? " on" : "") + (left(ci) ? "" : " ok");
          b.style.setProperty("--k", col);
          b.style.color = light(col) ? "#0b0614" : "#ffffff";
          b.innerHTML = left(ci) ? ci + 1 : "✓";
          b.setAttribute("aria-label", "Цвет " + (ci + 1));
          b.addEventListener("click", () => { sel = ci; ctx.sfx("tap"); buildPalette(); draw(); });
          pal.append(b);
        });
      }

      function save() { ctx.store.set("paint-" + pic.id, done.map((d) => (d ? "1" : "0")).join("")); }

      // Закрашиваем клетку, если номер совпал с выбранным цветом
      let lastI = -1, changed = false;
      function paintAt(e) {
        const r = cvs.getBoundingClientRect();
        const cx = Math.floor((e.clientX - r.left) / cs), cy = Math.floor((e.clientY - r.top) / cs);
        if (cx < 0 || cy < 0 || cx >= N || cy >= N) return;
        const i = cy * N + cx;
        if (i === lastI) return;
        lastI = i;
        if (done[i] || pic.cells[i] !== sel) return;
        done[i] = true;
        changed = true;
        const x = cx * cs, y = cy * cs;
        g.fillStyle = pic.colors[sel];
        g.fillRect(x, y, cs, cs);
        ctx.sfx("move");
        ctx.vibe(4);
      }
      function endStroke() {
        lastI = -1;
        if (!changed) return;
        changed = false;
        save();
        ctx.score(progress() + "%");
        if (!left(sel)) {
          // Цвет закончился — сами переходим к следующему незакрашенному
          const next = pic.colors.findIndex((_, ci) => left(ci) > 0);
          if (next >= 0) sel = next;
          ctx.sfx("clear");
        }
        buildPalette();
        draw();
        if (done.every(Boolean)) {
          finished = true;
          draw();
          ctx.confetti(140);
          ctx.over({ title: `${pic.name} готово! 🎨`, text: "Картина раскрашена целиком. Красота!", win: true, noRecord: true, again: "Раскрасить заново", delay: 700 });
        }
      }

      let down = false;
      cvs.addEventListener("pointerdown", (e) => {
        if (!ctx.running) return;
        down = true;
        try { cvs.setPointerCapture(e.pointerId); } catch (_) { /* не критично */ }
        paintAt(e);
      });
      cvs.addEventListener("pointermove", (e) => { if (down) paintAt(e); });
      const up = () => { if (down) { down = false; endStroke(); } };
      cvs.addEventListener("pointerup", up);
      cvs.addEventListener("pointercancel", up);

      fit();

      return {
        start(id) {
          pic = PICS.find((p) => p.id === id) || PICS[0];
          done = loadDone(ctx.store, pic);
          if (done.every(Boolean)) { done = Array(N * N).fill(false); save(); } // готовую — раскрашиваем заново
          finished = false;
          sel = Math.max(0, pic.colors.findIndex((_, ci) => left(ci) > 0));
          ctx.score(progress() + "%");
          buildPalette();
          draw();
        },
        key(e) {
          const n = parseInt(e.key, 10);
          if (n >= 1 && n <= pic.colors.length) { sel = n - 1; buildPalette(); draw(); return true; }
          return false;
        },
        resize: fit,
        destroy() {},
      };
    },
  });
})();
