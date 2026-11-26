/* =====================================================================
   ПИАНИНО — играй сам или учи мелодию по подсвеченным клавишам.
   Звук синтезируется в Web Audio (без файлов). Можно несколькими пальцами
   и вести пальцем по клавишам. На ПК — клавиатура компьютера.
   ===================================================================== */
(() => {
  const NAMES = ["До", "До#", "Ре", "Ре#", "Ми", "Фа", "Фа#", "Соль", "Соль#", "Ля", "Ля#", "Си"];
  const freq = (m) => 440 * Math.pow(2, (m - 69) / 12); // m — номер ноты MIDI (60 = до первой октавы)
  const isBlack = (m) => [1, 3, 6, 8, 10].includes(m % 12);

  // Мелодии (народные и классика — свободные от прав). [нота, длительность в долях]
  const N = (s) => s.trim().split(/\s+/).map((t) => { const [n, d] = t.split(":"); return [+n, +(d || 1)]; });
  const SONGS = [
    { id: "twinkle", name: "Ночная звёздочка", sub: "самая простая", bpm: 100,
      notes: N("60 60 67 67 69 69 67:2 65 65 64 64 62 62 60:2 67 67 65 65 64 64 62:2 67 67 65 65 64 64 62:2 60 60 67 67 69 69 67:2 65 65 64 64 62 62 60:2") },
    { id: "elka", name: "В лесу родилась ёлочка", sub: "новогодняя", bpm: 120,
      notes: N("60 69 69 67 69 65 60 60 60 69 69 70 67 72:3 72 62 62 70 70 69 67 65 60 69 69 67 69 65:3") },
    { id: "joy", name: "Ода к радости", sub: "Бетховен", bpm: 110,
      notes: N("64 64 65 67 67 65 64 62 60 60 62 64 64:1.5 62:0.5 62:2 64 64 65 67 67 65 64 62 60 60 62 64 62:1.5 60:0.5 60:2") },
    { id: "bday", name: "С днём рождения", sub: "для праздника", bpm: 100,
      notes: N("60:0.75 60:0.25 62 60 65 64:2 60:0.75 60:0.25 62 60 67 65:2 60:0.75 60:0.25 72 69 65 64 62:2 70:0.75 70:0.25 69 65 67 65:2") },
    { id: "jingle", name: "Бубенцы", sub: "зимняя", bpm: 130,
      notes: N("64 64 64:2 64 64 64:2 64 67 60:1.5 62:0.5 64:4 65 65 65:1.5 65:0.5 65 64 64 64:0.5 64:0.5 64 62 62 64 62:2 67:2") },
  ];

  // Клавиши компьютера: нижний ряд — белые, верхний — чёрные
  // Клавиши компьютера (как в музыкальных программах): два ряда — две октавы.
  // Нижний ряд Z X C V B N M — белые первой октавы, S D G H J — чёрные.
  // Верхний ряд Q W E R T Y U I O P — белые второй октавы, 2 3 5 6 7 9 0 — чёрные.
  // Число — сколько полутонов от самой левой «до».
  const KEYMAP = {
    KeyZ: 0, KeyS: 1, KeyX: 2, KeyD: 3, KeyC: 4, KeyV: 5, KeyG: 6, KeyB: 7, KeyH: 8, KeyN: 9, KeyJ: 10, KeyM: 11,
    KeyQ: 12, Digit2: 13, KeyW: 14, Digit3: 15, KeyE: 16, KeyR: 17, Digit5: 18, KeyT: 19, Digit6: 20, KeyY: 21, Digit7: 22, KeyU: 23,
    KeyI: 24, Digit9: 25, KeyO: 26, Digit0: 27, KeyP: 28,
  };
  // Подпись на клавише: какая буква её играет
  const KEYLABEL = {};
  Object.entries(KEYMAP).forEach(([code, n]) => { KEYLABEL[n] = code.replace(/^(Key|Digit)/, ""); });
  const SIZES = [7, 10, 12, 15, 17, 22, 29]; // сколько белых клавиш можно выбрать
  // Названия октав, как в музыкальной школе (по номеру нижней «до»)
  const OCT = { 1: "субконтроктава", 2: "контроктава", 3: "большая окт.", 4: "малая окт.", 5: "первая окт.", 6: "вторая окт.", 7: "третья окт.", 8: "четвёртая окт.", 9: "пятая окт." };
  const SHORT = ["До", "", "Ре", "", "Ми", "Фа", "", "Соль", "", "Ля", "", "Си"];

  Arcade.add({
    id: "piano", name: "Пианино", emoji: "🎹", color: "#ffd23d", scoreIcon: "🎵", noBest: true,
    desc: "Играй сам или выучи мелодию",
    how: "Белые клавиши — ноты До Ре Ми Фа Соль Ля Си, чёрные — полутона между ними. Жми несколькими пальцами или веди пальцем по клавишам. «− 🎹 +» — меньше или больше клавиш (до 4 октав, удобно повернуть телефон боком). ◀ ▶ — ниже или выше. В «Учим мелодию» нажимай подсвеченную клавишу. ❓ — подсказка во время игры.",
    keys: "<kbd>Z X C V B N M</kbd> — белые первой октавы, <kbd>S D G H J</kbd> — чёрные · <kbd>Q W E R T Y U I O P</kbd> — белые второй октавы, <kbd>2 3 5 6 7 9 0</kbd> — чёрные · <kbd>←</kbd> <kbd>→</kbd> — октава · <kbd>−</kbd> <kbd>+</kbd> — число клавиш · буквы подписаны на клавишах",
    tips: ["Не спеши — в режиме обучения клавиша ждёт тебя.", "Нажми «Послушать», чтобы услышать, как звучит мелодия.", "Включи звук 🔊, если ничего не слышно."],
    get modes() {
      return [{ id: "", label: "🎹 Свободная игра", sub: "просто играй" }].concat(SONGS.map((s) => ({ id: s.id, label: "🎵 " + s.name, sub: "учим мелодию · " + s.sub })));
    },
    cardInfo: () => "свободно и 5 мелодий",

    create(ctx) {
      const wrap = document.createElement("div");
      wrap.className = "pn-wrap";
      wrap.innerHTML = `<div class="pn-top"><div class="pn-song"></div><div class="pn-note">🎹</div><div class="pn-prog"><i></i></div></div><div class="pn-keys"></div>`;
      ctx.root.append(wrap);
      const keysEl = wrap.querySelector(".pn-keys"), noteEl = wrap.querySelector(".pn-note");
      const songEl = wrap.querySelector(".pn-song"), progEl = wrap.querySelector(".pn-prog i");
      const ctl = document.createElement("div");
      ctl.className = "pn-ctl";
      ctl.innerHTML = `<button type="button" class="cg-btn pn-less" title="Меньше клавиш">−</button><span class="pn-size"></span><button type="button" class="cg-btn pn-more" title="Больше клавиш">+</button>
        <button type="button" class="cg-btn pn-down" title="Ниже">◀</button><span class="pn-oct"></span><button type="button" class="cg-btn pn-up" title="Выше">▶</button>
        <button type="button" class="cg-btn pn-help" title="Как играть">❓</button><button type="button" class="cg-btn pn-listen">▶ Послушать</button>`;
      ctx.controls.append(ctl);
      const listenBtn = ctl.querySelector(".pn-listen");

      let base = 60;        // самая левая белая клавиша (до первой октавы)
      let whites = 10;      // сколько белых клавиш сейчас
      let size = ctx.store.get("piano-size", 0); // выбор игрока (0 — по ширине экрана)
      let song = null, pos = 0, played = 0, demoT = [];
      const keyEls = new Map(); // номер ноты → элемент
      const voices = new Map(); // номер ноты → звучащий голос

      /* ---------- Звук: «фортепианный» тон с затуханием ---------- */
      function noteOn(m) {
        const a = Arcade.Sound.audio();
        if (!a) { noteEl.textContent = "🔇 Включи звук"; return; }
        noteOff(m, true);
        const t = a.currentTime, f = freq(m);
        const g = a.createGain(), out = a.createGain();
        out.gain.value = 0.22;
        // Основной тон + обертоны: так звук ближе к пианино, чем голая синусоида
        const parts = [[1, "triangle", 1], [2, "sine", 0.35], [3, "sine", 0.12]].map(([k, type, v]) => {
          const o = a.createOscillator(), og = a.createGain();
          o.type = type; o.frequency.value = f * k; og.gain.value = v;
          o.connect(og).connect(g); o.start(t);
          return o;
        });
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(1, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.35, t + 0.25);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6 - Math.min(1.4, (m - 48) / 40));
        g.connect(out).connect(a.destination);
        voices.set(m, { a, g, parts });
        setTimeout(() => { if (voices.get(m) && voices.get(m).parts === parts) voices.delete(m); }, 3000);
      }
      function noteOff(m, now) {
        const v = voices.get(m);
        if (!v) return;
        voices.delete(m);
        const t = v.a.currentTime, rel = now ? 0.02 : 0.35;
        v.g.gain.cancelScheduledValues(t);
        v.g.gain.setValueAtTime(Math.max(0.0001, v.g.gain.value), t);
        v.g.gain.exponentialRampToValueAtTime(0.0001, t + rel);
        v.parts.forEach((o) => o.stop(t + rel + 0.02));
      }

      /* ---------- Клавиатура ---------- */
      function build() {
        const W = keysEl.clientWidth || 360;
        whites = size || (W < 420 ? 10 : W < 640 ? 12 : 15);
        keysEl.classList.toggle("narrow", W / whites < 30); // узкие клавиши — подписи мельче
        keysEl.innerHTML = "";
        keyEls.clear();
        let m = base, wi = 0;
        const ww = 100 / whites;
        while (wi < whites) {
          if (!isBlack(m)) {
            const k = document.createElement("div");
            k.className = "pn-w";
            k.style.left = wi * ww + "%"; k.style.width = ww + "%";
            k.dataset.m = m;
            k.innerHTML = `<span>${SHORT[m % 12]}${m % 12 === 0 ? "<sub>" + (Math.floor(m / 12) - 1) + "</sub>" : ""}</span>${label(m)}`;
            keysEl.append(k); keyEls.set(m, k);
            wi++;
          } else {
            const k = document.createElement("div");
            k.className = "pn-b";
            k.style.left = (wi - 0.32) * ww + "%"; k.style.width = ww * 0.64 + "%";
            k.dataset.m = m;
            k.innerHTML = label(m);
            keysEl.append(k); keyEls.set(m, k);
          }
          m++;
        }
        ctl.querySelector(".pn-oct").textContent = OCT[Math.floor(base / 12)] || "";
        ctl.querySelector(".pn-size").textContent = `🎹 ${whites}`;
        mark();
      }
      const lastNote = () => { let m = base, wi = 0; while (true) { if (!isBlack(m)) { wi++; if (wi === whites) return m; } m++; } };
      function shift(d) {
        const nb = base + d * 12;
        if (nb < 24 || nb + Math.ceil(whites / 7) * 12 > 120) return;
        base = nb; build();
      }

      function press(m, src) {
        const el = keyEls.get(m);
        if (el) el.classList.add("down");
        noteOn(m);
        noteEl.textContent = NAMES[m % 12];
        ctx.vibe(8);
        if (src === "demo") return;
        played++;
        if (!song) { ctx.score(played); return; }
        // Учим мелодию: засчитываем только нужную ноту
        if (m === song.notes[pos][0]) {
          pos++;
          ctx.score(pos);
          if (pos >= song.notes.length) {
            mark();
            setTimeout(() => ctx.over({ title: "Мелодия сыграна! 🎉", text: `«${song.name}» — все ${song.notes.length} нот.`, win: true, noRecord: true, again: "Сыграть ещё раз" }), 700);
            return;
          }
          mark();
        } else {
          el && el.classList.add("miss");
          setTimeout(() => el && el.classList.remove("miss"), 250);
        }
      }
      function release(m) {
        const el = keyEls.get(m);
        if (el) el.classList.remove("down");
        noteOff(m);
      }
      // Подсветка нужной клавиши; если она за краем — сдвигаем октаву
      function mark() {
        keyEls.forEach((el) => el.classList.remove("next"));
        if (!song || pos >= song.notes.length) { progEl.style.width = song ? "100%" : "0"; return; }
        const m = song.notes[pos][0];
        if (m < base || m > lastNote()) { base = m < base ? base - 12 : base + 12; build(); return; }
        keyEls.get(m).classList.add("next");
        progEl.style.width = (pos / song.notes.length) * 100 + "%";
      }

      // Касания: у каждого пальца своя нота, можно вести по клавишам
      const fingers = new Map();
      const keyAt = (x, y) => { const el = document.elementFromPoint(x, y); return el && el.closest && el.closest(".pn-w, .pn-b"); };
      keysEl.addEventListener("pointerdown", (e) => {
        if (!ctx.running) return;
        e.preventDefault();
        const k = keyAt(e.clientX, e.clientY);
        if (!k) return;
        try { keysEl.setPointerCapture(e.pointerId); } catch (er) { /* не важно */ }
        fingers.set(e.pointerId, +k.dataset.m);
        press(+k.dataset.m);
      });
      keysEl.addEventListener("pointermove", (e) => {
        if (!fingers.has(e.pointerId)) return;
        const k = keyAt(e.clientX, e.clientY), m = k ? +k.dataset.m : null, old = fingers.get(e.pointerId);
        if (m === old) return;
        if (old != null) release(old);
        fingers.set(e.pointerId, m);
        if (m != null) press(m);
      });
      const up = (e) => { if (!fingers.has(e.pointerId)) return; const m = fingers.get(e.pointerId); fingers.delete(e.pointerId); if (m != null) release(m); };
      keysEl.addEventListener("pointerup", up);
      keysEl.addEventListener("pointercancel", up);

      // Буква клавиатуры на клавише (видна только на ПК)
      function label(m) { const l = KEYLABEL[m - base]; return l ? `<em class="pc-only">${l}</em>` : ""; }
      // С какой «до» начинать: чем длиннее клавиатура, тем левее, чтобы середина пианино была в центре
      function startBase() {
        const w = size || (keysEl.clientWidth < 420 ? 10 : keysEl.clientWidth < 640 ? 12 : 15);
        return 60 - 12 * Math.floor((Math.ceil(w / 7) - 1) / 2);
      }
      // Больше / меньше клавиш
      function resize(d) {
        let i = SIZES.indexOf(whites);
        if (i < 0) i = d > 0 ? SIZES.findIndex((s) => s > whites) - 1 : SIZES.findIndex((s) => s > whites);
        const ni = Math.max(0, Math.min(SIZES.length - 1, i + d));
        size = SIZES[ni];
        ctx.store.set("piano-size", size);
        base = startBase();
        build();
      }
      function help() {
        stopDemo();
        ctx.overlay({
          title: "🎹 Как играть",
          html: `<ul class="pn-help-list">
            <li><b>Белые</b> клавиши — ноты До, Ре, Ми, Фа, Соль, Ля, Си. <b>Чёрные</b> — полутона между ними (диезы).</li>
            <li>Можно жать <b>несколькими пальцами</b> — получатся аккорды — и <b>вести пальцем</b> по клавишам.</li>
            <li><b>− 🎹 +</b> — меньше или больше клавиш, до 29 белых (4 октавы). Удобнее, если повернуть телефон боком.</li>
            <li><b>◀ ▶</b> — сдвинуть клавиатуру ниже или выше («первая» октава — середина пианино, её «До» подписано До4).</li>
            <li><b>Учим мелодию:</b> жми клавишу, которая светится голубым. «▶ Послушать» — сыграет мелодию сам.</li>
            <li class="pc-only"><b>На компьютере:</b> нижний ряд <kbd>Z X C V B N M</kbd> — белые, <kbd>S D G H J</kbd> — чёрные; верхний ряд <kbd>Q W E R T Y U I O P</kbd> — белые следующей октавы, <kbd>2 3 5 6 7 9 0</kbd> — чёрные. Буквы подписаны прямо на клавишах. <kbd>←</kbd> <kbd>→</kbd> — октава, <kbd>−</kbd> <kbd>+</kbd> — число клавиш, <kbd>?</kbd> — эта подсказка.</li>
          </ul>`,
          buttons: [{ label: "Понятно", onClick: () => ctx.hide() }],
        });
      }
      ctl.querySelector(".pn-less").addEventListener("click", () => resize(-1));
      ctl.querySelector(".pn-more").addEventListener("click", () => resize(1));
      ctl.querySelector(".pn-help").addEventListener("click", help);
      ctl.querySelector(".pn-down").addEventListener("click", () => shift(-1));
      ctl.querySelector(".pn-up").addEventListener("click", () => shift(1));
      listenBtn.addEventListener("click", () => (demoT.length ? stopDemo() : demo()));

      // «Послушать»: проигрываем мелодию с подсветкой клавиш
      function demo() {
        if (!song) return;
        stopDemo();
        const beat = 60000 / song.bpm;
        let t = 0;
        const from = pos >= song.notes.length ? 0 : pos;
        song.notes.slice(from).forEach(([m, d]) => {
          demoT.push(setTimeout(() => {
            if (m < base || m > lastNote()) { base = m < base ? base - 12 : base + 12; build(); }
            press(m, "demo");
            demoT.push(setTimeout(() => release(m), beat * d * 0.85));
          }, t));
          t += beat * d;
        });
        demoT.push(setTimeout(() => { demoT = []; listenBtn.textContent = "▶ Послушать"; mark(); }, t + 200));
        listenBtn.textContent = "■ Стоп";
      }
      function stopDemo() {
        demoT.forEach(clearTimeout); demoT = [];
        keyEls.forEach((el, m) => { if (el.classList.contains("down") && !(new Set(fingers.values())).has(m)) release(m); });
        listenBtn.textContent = "▶ Послушать";
        mark();
      }

      // Клавиатура компьютера
      const held = new Set();
      // Берём физическую клавишу (e.code), чтобы работало и на русской раскладке
      const keyNote = (e) => (KEYMAP[e.code] === undefined ? null : base + KEYMAP[e.code]);
      const onKeyUp = (e) => {
        const m = keyNote(e);
        if (m != null && held.has(m)) { held.delete(m); release(m); }
      };
      window.addEventListener("keyup", onKeyUp);

      window.addEventListener("resize", build);
      return {
        start(mode) {
          stopDemo();
          song = SONGS.find((s) => s.id === mode) || null;
          pos = 0; played = 0;
          base = startBase();
          ctx.score(0);
          songEl.innerHTML = song ? `🎵 ${song.name}<small>жми подсвеченную клавишу</small>` : "Свободная игра";
          noteEl.textContent = song ? "👇" : "🎹";
          listenBtn.hidden = !song;
          wrap.querySelector(".pn-prog").hidden = !song;
          build();
          Arcade.Sound.unlock();
        },
        pause() { stopDemo(); },
        key(e) {
          if (e.repeat) return true;
          if (e.key === "ArrowLeft") { shift(-1); return true; }
          if (e.key === "ArrowRight") { shift(1); return true; }
          if (e.code === "Minus" || e.code === "NumpadSubtract") { resize(-1); return true; }
          if (e.code === "Equal" || e.code === "NumpadAdd") { resize(1); return true; }
          if (e.code === "Slash" || e.key === "?") { help(); return true; }
          const m = keyNote(e);
          if (m == null) return false;
          if (!keyEls.has(m)) { held.add(m); noteOn(m); return true; } // за краем экрана — звучит без подсветки
          held.add(m);
          press(m);
          return true;
        },
        resize: build,
        destroy() { stopDemo(); voices.forEach((v, m) => noteOff(m, true)); window.removeEventListener("keyup", onKeyUp); window.removeEventListener("resize", build); },
      };
    },
  });
})();
