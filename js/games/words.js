/* =====================================================================
   СЛОВА — угадай слово из 5 букв за 6 попыток.
   🟩 буква на месте, 🟨 есть в слове, но не тут, ⬛ нет в слове.
   Своя экранная клавиатура ЙЦУКЕН; на компе можно печатать (и в английской раскладке).
   ===================================================================== */
(() => {
  // Загаданные слова: обычные существительные из 5 букв (Ё считаем как Е)
  const RAW = `абзац автор адрес акула алмаз ангел арбуз астра атлас багаж банан барон басня башня бегун белка берег бетон билет
    бисер блеск блюдо бобёр бокал бочка бутон вагон валет вальс ведро венок верба весло ветер вечер вилка вишня вывод выход
    газон гараж герой гений глина голос гонка горох гость груша губка дождь доска дудка дымок дятел жажда жабры жетон живот
    жираф завод загар залив замок запах заряд зверь звено зебра земля зерно игрок икона индюк искра кабан какао камин канал
    капля карта каток кефир киоск класс клоун книга кобра козёл кокос комар конёк конус копьё корка крыша кубик кузов кулак
    купол лампа лапша ласка лента лимон линия лодка ложка локон лотос магия майка малыш манго маска масло мачта мелок метро
    мираж мишка молот мороз мотор мусор мысль мышка мячик наука носок обман образ овраг огонь океан олень опера орган осень
    отдых отряд пакет палец палка панда парус пачка пенал пепел перец песня песок пирог пламя племя плита повар полёт поезд
    поиск полка порог почта пульт пушка пчела пятно радар радио рамка ребус роман ручей рыбак рынок салат сапог свеча север
    семья серия сироп скала склад слива слово смесь совет сосна спина спорт среда старт стена стиль судно сумка сцена тайна
    танец тапок театр текст тесто товар толпа топор точка трава тропа туман уголь удача улица успех факел фасад ферма финал
    фишка форма фронт фрукт халат холод хомяк хорёк цапля центр цифра чайка чашка шайба шалаш шапка шарик шашка шляпа шорох
    шпага шторм шутка щенок эпоха ягода якорь пицца робот пират вирус бонус квест катка стрим лобби`;
  const norm = (w) => w.toLowerCase().replace(/ё/g, "е");
  const WORDS = [...new Set(RAW.split(/\s+/).map(norm).filter((w) => /^[а-я]{5}$/.test(w)))];
  const ROWS = ["йцукенгшщзхъ", "фывапролджэ", "ячсмитьбю"];
  // Английская раскладка → русские буквы (если на компе не переключили язык)
  const LAT = { q: "й", w: "ц", e: "у", r: "к", t: "е", y: "н", u: "г", i: "ш", o: "щ", p: "з", "[": "х", "]": "ъ", a: "ф", s: "ы", d: "в", f: "а", g: "п", h: "р", j: "о", k: "л", l: "д", ";": "ж", "'": "э", z: "я", x: "ч", c: "с", v: "м", b: "и", n: "т", m: "ь", ",": "б", ".": "ю", "`": "е" };

  // Оценка попытки с учётом повторяющихся букв
  function score(guess, ans) {
    const res = Array(5).fill("no"), left = {};
    for (let i = 0; i < 5; i++) {
      if (guess[i] === ans[i]) res[i] = "ok";
      else left[ans[i]] = (left[ans[i]] || 0) + 1;
    }
    for (let i = 0; i < 5; i++) {
      if (res[i] === "ok") continue;
      if (left[guess[i]]) { res[i] = "in"; left[guess[i]]--; }
    }
    return res;
  }
  const RANK = { no: 1, in: 2, ok: 3 };

  Arcade.add({
    id: "words", name: "Слова", emoji: "🔤", color: "#b6ff3d", scoreIcon: "🔥", noBest: true,
    desc: "Угадай слово из 5 букв",
    how: "Угадай слово из 5 букв за 6 попыток. 🟩 — буква на своём месте, 🟨 — есть в слове, но в другом месте, ⬛ — такой буквы нет. Ё пиши как Е.",
    keys: "Печатай буквами (можно и в английской раскладке) · <kbd>Enter</kbd> — проверить · <kbd>Backspace</kbd> — стереть · <kbd>?</kbd> — подсказка",
    tips: ["Начни со слова с разными частыми буквами: О, А, Е, Р, Т, Н, К.", "Жёлтую букву переставляй на другое место в следующей попытке.", "Не используй буквы, которые стали тёмными.", "Есть 2 подсказки на слово — кнопка 💡 откроет букву."],
    cardInfo(store) {
      const s = store.get("words-stat", null);
      return s && s.played ? `побед ${s.won} из ${s.played} · серия ${s.streak}` : "ещё не играл";
    },

    create(ctx) {
      const gridEl = document.createElement("div");
      gridEl.className = "wd-grid";
      const toast = document.createElement("div");
      toast.className = "wd-toast";
      ctx.root.append(gridEl, toast);
      const kb = document.createElement("div");
      kb.className = "wd-kb";
      // Подсказка: открывает одну букву на её месте (2 раза за слово)
      const hintRow = document.createElement("div");
      hintRow.className = "wd-hintrow";
      hintRow.innerHTML = `<button class="hint-btn wd-hint" type="button">💡 Подсказка <b>2</b></button><span class="wd-mask"></span>`;
      ctx.controls.append(hintRow, kb);
      const hintBtn = hintRow.querySelector(".wd-hint"), maskEl = hintRow.querySelector(".wd-mask");
      let hintsLeft = 2, shown = [];
      function hint() {
        if (done || !ctx.running || !hintsLeft) return;
        // Позиции, которые ещё не угаданы зелёным и не открыты подсказкой
        const known = new Set(shown);
        for (let r = 0; r < row; r++) for (let c = 0; c < 5; c++) if (tiles[r][c].classList.contains("ok")) known.add(c);
        const free = [0, 1, 2, 3, 4].filter((c) => !known.has(c));
        if (!free.length) { say("Все буквы уже известны!"); return; }
        const c = free[(Math.random() * free.length) | 0];
        shown.push(c);
        hintsLeft--;
        renderHint();
        say(`Буква №${c + 1} — ${ans[c].toUpperCase()}`);
        ctx.sfx("flag");
      }
      function renderHint() {
        hintBtn.querySelector("b").textContent = hintsLeft;
        hintBtn.disabled = !hintsLeft;
        maskEl.textContent = shown.length ? [0, 1, 2, 3, 4].map((c) => (shown.includes(c) ? ans[c].toUpperCase() : "_")).join(" ") : "";
      }
      hintBtn.addEventListener("click", hint);

      const tiles = [];
      for (let r = 0; r < 6; r++) {
        const row = document.createElement("div");
        row.className = "wd-row";
        tiles[r] = [];
        for (let c = 0; c < 5; c++) {
          const t = document.createElement("div");
          t.className = "wd-tile";
          row.append(t);
          tiles[r].push(t);
        }
        gridEl.append(row);
      }
      const keyEls = {};
      ROWS.forEach((letters, i) => {
        const row = document.createElement("div");
        row.className = "wd-krow";
        if (i === 2) row.append(makeKey("enter", "✓", "wide"));
        [...letters].forEach((ch) => row.append(makeKey(ch, ch)));
        if (i === 2) row.append(makeKey("back", "⌫", "wide"));
        kb.append(row);
      });
      function makeKey(k, label, cls) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "wd-key" + (cls ? " " + cls : "");
        b.textContent = label;
        b.addEventListener("pointerdown", (e) => { e.preventDefault(); input(k); });
        if (k.length === 1) keyEls[k] = b;
        return b;
      }

      let ans = "", row = 0, cur = "", done = true, keyState = {}, toastT = 0;
      let stat = ctx.store.get("words-stat", { played: 0, won: 0, streak: 0, best: 0 });

      function fit() {
        const { w, h } = ctx.size();
        const s = Math.floor(Math.min((w - 4 * 6) / 5, (h - 5 * 6) / 6, 64));
        gridEl.style.setProperty("--ts", Math.max(34, s) + "px");
      }
      function say(txt) {
        toast.textContent = txt;
        toast.classList.add("on");
        clearTimeout(toastT);
        toastT = setTimeout(() => toast.classList.remove("on"), 1600);
      }
      function paintRow() {
        for (let c = 0; c < 5; c++) {
          const t = tiles[row][c];
          t.textContent = cur[c] || "";
          t.classList.toggle("fill", !!cur[c]);
        }
      }

      function input(k) {
        if (done || !ctx.running) return;
        if (k === "back") { cur = cur.slice(0, -1); paintRow(); return; }
        if (k === "enter") return submit();
        if (cur.length < 5) {
          cur += k;
          paintRow();
          const t = tiles[row][cur.length - 1];
          t.classList.remove("pop"); void t.offsetWidth; t.classList.add("pop");
          ctx.sfx("tap");
        }
      }

      function submit() {
        if (cur.length < 5) {
          say("Нужно 5 букв");
          const r = tiles[row][0].parentNode;
          r.classList.remove("shake"); void r.offsetWidth; r.classList.add("shake");
          ctx.vibe(40);
          return;
        }
        const res = score(cur, ans);
        const r0 = row, guess = cur;
        res.forEach((s, i) => {
          const t = tiles[r0][i];
          setTimeout(() => {
            t.classList.add("flip", s);
            ctx.sfx(s === "ok" ? "pop" : "move");
          }, i * 180);
          const ch = guess[i];
          if (!keyState[ch] || RANK[s] > RANK[keyState[ch]]) keyState[ch] = s;
        });
        setTimeout(() => {
          Object.entries(keyState).forEach(([ch, s]) => { if (keyEls[ch]) keyEls[ch].className = "wd-key " + s; });
        }, 5 * 180);
        const win = guess === ans;
        row++;
        cur = "";
        if (win || row >= 6) {
          done = true;
          stat.played++;
          if (win) { stat.won++; stat.streak++; stat.best = Math.max(stat.best, stat.streak); } else stat.streak = 0;
          ctx.store.set("words-stat", stat);
          ctx.score(stat.streak);
          const phrase = ["Гений! 🤯", "Невероятно! 🔥", "Отлично! 💪", "Хорошо! 👍", "Неплохо 🙂", "Фух, успел 😅"][r0];
          ctx.over({
            title: win ? phrase : "Не угадал 😔",
            text: `Слово: <b class="wd-ans">${ans.toUpperCase()}</b><br>Побед ${stat.won} из ${stat.played} · серия ${stat.streak} · лучшая ${stat.best}`,
            win, noRecord: true, again: "Новое слово", delay: 5 * 180 + 500,
          });
        }
      }

      fit();

      return {
        start() {
          // Новое слово, но не то же, что в прошлый раз
          const prev = ctx.store.get("words-last", "");
          do ans = WORDS[(Math.random() * WORDS.length) | 0]; while (ans === prev && WORDS.length > 1);
          ctx.store.set("words-last", ans);
          row = 0; cur = ""; done = false; keyState = {};
          hintsLeft = 2; shown = []; renderHint();
          tiles.flat().forEach((t) => { t.className = "wd-tile"; t.textContent = ""; });
          Object.values(keyEls).forEach((b) => { b.className = "wd-key"; });
          ctx.score(stat.streak);
        },
        key(e) {
          if (e.key === "Enter") { input("enter"); return true; }
          if (e.key === "Backspace") { input("back"); return true; }
          if (e.key === "?") { hint(); return true; }
          let k = e.key.toLowerCase();
          if (k === "ё") k = "е";
          if (LAT[k]) k = LAT[k];
          if (/^[а-я]$/.test(k)) { input(k); return true; }
          return false;
        },
        resize: fit,
        destroy() { clearTimeout(toastT); },
      };
    },
  });
})();
