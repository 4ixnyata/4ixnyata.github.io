/* =====================================================================
   НЕОН-САЛОН — маникюр, педикюр, макияж и причёски.
   Клиентки приходят с заказом, ты проходишь шаги (смыть, подпилить, покрасить,
   украсить, высушить) и получаешь звёзды и монетки. Или свободное творчество.
   Всё рисуется на холсте 600×800 «условных точек»; объём — за счёт света,
   бликов и теней, которые сдвигаются, если наклонить телефон или повести мышкой.
   Красить можно по-настоящему: каждый ноготь/веко/губы/волосы — свой слой.
   ===================================================================== */
(() => {
  const W = 600, H = 800;
  const EMO = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

  /* ---------- Цвета, наклейки, наборы ---------- */
  const BASE_COLORS = [
    { n: "красный", c: "#e8263a" }, { n: "розовый", c: "#ff6fb0" }, { n: "малиновый", c: "#c2185b" },
    { n: "фиолетовый", c: "#8e44ff" }, { n: "голубой", c: "#3da9ff" }, { n: "мятный", c: "#3fe0b0" },
    { n: "жёлтый", c: "#ffd23d" }, { n: "оранжевый", c: "#ff8a3d" }, { n: "белый", c: "#ffffff" },
    { n: "чёрный", c: "#1d1a26" }, { n: "бежевый", c: "#e8c4a8" }, { n: "бордовый", c: "#7a1030" },
  ];
  const COLOR_PACKS = [
    { id: "neon", name: "Неон", price: 15, list: ["#ff2bd6", "#39ff14", "#00f0ff", "#fff200", "#ff6a00"].map((c) => ({ n: "неон", c })) },
    { id: "pastel", name: "Пастель", price: 20, list: ["#ffc8dd", "#bde0fe", "#cdb4db", "#caffbf", "#fdffb6"].map((c) => ({ n: "пастель", c })) },
    { id: "metal", name: "Металлик", price: 30, list: [{ n: "золото", c: "#d4af37", metal: 1 }, { n: "серебро", c: "#c4c4cf", metal: 1 }, { n: "розовое золото", c: "#e6a19a", metal: 1 }, { n: "бронза", c: "#b0703a", metal: 1 }] },
  ];
  const BASE_STICKERS = ["💎", "⭐", "❤️", "🌸", "✨"];
  const STICKER_PACKS = [
    { id: "cute", name: "Милые", price: 15, list: ["🦋", "🍓", "🐱", "🌈", "🍒"] },
    { id: "royal", name: "Королевские", price: 25, list: ["👑", "💍", "🎀", "🌙", "🔥"] },
  ];
  const HAIR_STICKERS = ["🎀", "🌸", "⭐", "💎", "🌼"];
  const SKINS = [
    { base: "#f6d2b8", sh: "#d9a585" }, { base: "#eebf9c", sh: "#c98d68" }, { base: "#d9a077", sh: "#b0754f" },
    { base: "#b97b52", sh: "#8f5634" }, { base: "#8a5634", sh: "#643a20" },
  ];
  const HAIRC = ["#3a2418", "#6b4226", "#1c1412", "#c9a063", "#8a3b1e"];
  const EYES = ["#5a3a1a", "#2f6fb5", "#3f8a4a", "#6b4a2a"];
  const NAMES = ["Аня", "Лиза", "Соня", "Мила", "Вика", "Даша", "Алина", "Ева", "Катя", "Полина", "Кира", "Яна"];
  const AVA = ["👩🏻", "👩🏼", "👩🏽", "👩🏾", "👱‍♀️", "👩‍🦰", "👩‍🦱", "🧕🏻"];

  const rnd = (a) => a[(Math.random() * a.length) | 0];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const hex2 = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const mix = (h, k, to = 255) => "#" + hex2(h).map((v) => Math.round(v + (to - v) * k).toString(16).padStart(2, "0")).join("");
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const hitCtx = document.createElement("canvas").getContext("2d");
  const M = (x = 0, y = 0, deg = 0) => new DOMMatrix().translate(x, y).rotate(deg);

  /* ---------- Зона, которую можно красить (свой слой) ---------- */
  function zone(id, path, m, box, res = 3) {
    const c = document.createElement("canvas");
    c.width = Math.ceil(box.w * res); c.height = Math.ceil(box.h * res);
    return { id, path, m, inv: m.inverse(), box, res, c, g: c.getContext("2d"), base: false, top: false };
  }
  const local = (z, x, y) => { const p = z.inv.transformPoint(new DOMPoint(x, y)); return [p.x, p.y]; };
  const inZone = (z, x, y) => { const [a, b] = local(z, x, y); return hitCtx.isPointInPath(z.path, a, b); };
  function onLayer(z, fn) {
    const g = z.g;
    g.save();
    g.setTransform(z.res, 0, 0, z.res, -z.box.x * z.res, -z.box.y * z.res);
    g.clip(z.path);
    fn(g, z.box);
    g.restore();
  }
  // Средний цвет и сколько закрашено (для оценки заказа)
  function stats(z) {
    if (!z.maskN) {
      const t = document.createElement("canvas"); t.width = z.c.width; t.height = z.c.height;
      const g = t.getContext("2d");
      g.setTransform(z.res, 0, 0, z.res, -z.box.x * z.res, -z.box.y * z.res);
      g.fill(z.path);
      const d = g.getImageData(0, 0, t.width, t.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 16) if (d[i] > 128) n++;
      z.maskN = n || 1;
    }
    const d = z.g.getImageData(0, 0, z.c.width, z.c.height).data;
    let n = 0, r = 0, gg = 0, b = 0;
    for (let i = 0; i < d.length; i += 16) if (d[i + 3] > 128) { n++; r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
    return { cov: n / z.maskN, rgb: n ? [r / n, gg / n, b / n] : null };
  }
  function drawLayer(ctx, V, z, clip = z.path) {
    ctx.save();
    ctx.setTransform(V.multiply(z.m));
    ctx.clip(clip);
    ctx.drawImage(z.c, z.box.x, z.box.y, z.box.w, z.box.h);
    ctx.restore();
  }

  /* ---------- Узоры для заливки ---------- */
  const PATTERNS = {
    solid: { label: "Сплошной", ic: "🟥" }, ombre: { label: "Омбре", ic: "🌅" }, french: { label: "Френч", ic: "💅" },
    dots: { label: "Горошек", ic: "⚪" }, stripes: { label: "Полоски", ic: "🦓" }, glitter: { label: "Блёстки", ic: "✨" },
    streaks: { label: "Пряди", ic: "🌊" },
  };
  function fillPattern(z, pat, col) {
    onLayer(z, (g, b) => {
      const c = col.c;
      const solid = () => {
        if (col.metal) {
          const gr = g.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
          gr.addColorStop(0, mix(c, 0.15, 0)); gr.addColorStop(0.35, mix(c, 0.55)); gr.addColorStop(0.5, c); gr.addColorStop(0.75, mix(c, 0.3, 0)); gr.addColorStop(1, mix(c, 0.4));
          g.fillStyle = gr;
        } else g.fillStyle = c;
        g.fillRect(b.x, b.y, b.w, b.h);
      };
      if (pat === "solid") solid();
      else if (pat === "ombre") {
        const down = z.ombre === "down";
        const gr = g.createLinearGradient(0, b.y, 0, b.y + b.h);
        if (down) { gr.addColorStop(0, "rgba(0,0,0,0)"); gr.addColorStop(0.45, mix(c, 0.2) + "66"); gr.addColorStop(1, c); }
        else { gr.addColorStop(0, c); gr.addColorStop(0.55, mix(c, 0.45)); gr.addColorStop(1, "#ffe6ee"); }
        g.fillStyle = gr; g.fillRect(b.x, b.y, b.w, b.h);
      } else if (pat === "french") {
        g.fillStyle = "#f7d8d2"; g.fillRect(b.x, b.y, b.w, b.h);
        g.fillStyle = c; g.fillRect(b.x, b.y, b.w, (z.tipY ?? b.y + b.h * 0.3) - b.y);
      } else if (pat === "dots") {
        g.fillStyle = c;
        const st = z.small ? 7 : 16;
        for (let y = b.y; y < b.y + b.h; y += st) for (let x = b.x + ((y / st) % 2 ? st / 2 : 0); x < b.x + b.w; x += st) { g.beginPath(); g.arc(x, y, st * 0.27, 0, 7); g.fill(); }
      } else if (pat === "stripes") {
        g.strokeStyle = c; g.lineWidth = z.small ? 2.4 : 6;
        const st = z.small ? 8 : 20;
        for (let k = -b.h; k < b.w + b.h; k += st) { g.beginPath(); g.moveTo(b.x + k, b.y); g.lineTo(b.x + k - b.h, b.y + b.h); g.stroke(); }
      } else if (pat === "glitter") {
        const n = Math.round((b.w * b.h) / (z.small ? 9 : 40));
        for (let i = 0; i < n; i++) {
          g.fillStyle = rnd([c, c, "#ffffff", "#ffe27a", mix(c, 0.5)]);
          g.globalAlpha = 0.6 + Math.random() * 0.4;
          const r = (z.small ? 0.5 : 1.2) + Math.random() * (z.small ? 1.1 : 2.4);
          g.beginPath(); g.arc(b.x + Math.random() * b.w, b.y + Math.random() * b.h, r, 0, 7); g.fill();
        }
        g.globalAlpha = 1;
      } else if (pat === "streaks") {
        g.strokeStyle = c; g.lineCap = "round";
        for (let i = 0; i < 26; i++) {
          const x = b.x + Math.random() * b.w;
          g.globalAlpha = 0.35 + Math.random() * 0.35; g.lineWidth = 5 + Math.random() * 10;
          g.beginPath(); g.moveTo(x, b.y); g.bezierCurveTo(x + 30, b.y + b.h * 0.3, x - 30, b.y + b.h * 0.6, x + 10, b.y + b.h); g.stroke();
        }
        g.globalAlpha = 1;
      }
    });
  }

  /* ---------- Ногти: форма свободного края ---------- */
  const SHAPES = {
    short: { label: "Короткие", ic: "⚪", ext: 6 },
    square: { label: "Квадрат", ic: "⬜", ext: 18 },
    oval: { label: "Овал", ic: "🥚", ext: 22 },
    almond: { label: "Миндаль", ic: "🌰", ext: 32 },
    stiletto: { label: "Стилет", ic: "🔺", ext: 48 },
  };
  function nailPath(nw, nl, shape, k = 1) {
    const p = new Path2D(), h = nw / 2, e = SHAPES[shape].ext * k, top = 4, cu = top + nl * 0.78;
    p.moveTo(-h, top);
    if (shape === "square") { p.lineTo(-h, top - e + 4); p.quadraticCurveTo(-h, top - e, -h + 4, top - e); p.lineTo(h - 4, top - e); p.quadraticCurveTo(h, top - e, h, top - e + 4); }
    else if (shape === "almond") { p.bezierCurveTo(-h, top - e * 0.6, -nw * 0.15, top - e, 0, top - e); p.bezierCurveTo(nw * 0.15, top - e, h, top - e * 0.6, h, top); }
    else if (shape === "stiletto") { p.bezierCurveTo(-h, top - e * 0.4, -2, top - e * 0.9, 0, top - e); p.bezierCurveTo(2, top - e * 0.9, h, top - e * 0.4, h, top); }
    else p.bezierCurveTo(-h, top - e * 1.33, h, top - e * 1.33, h, top);
    p.lineTo(h, cu);
    p.bezierCurveTo(h, top + nl + 7, -h, top + nl + 7, -h, cu);
    p.closePath();
    return p;
  }

  /* =====================================================================
     СЦЕНА «РУКА / СТОПА» (маникюр и педикюр)
     ===================================================================== */
  function buildLimb(kind, cl) {
    const foot = kind === "foot";
    const sk = cl.skin;
    const DIG = foot
      ? [{ x: 215, y: 440, a: -6, l: 120, w: 80 }, { x: 287, y: 418, a: -1, l: 112, w: 52 }, { x: 340, y: 428, a: 5, l: 102, w: 48 }, { x: 386, y: 448, a: 11, l: 90, w: 44 }, { x: 426, y: 478, a: 19, l: 76, w: 40 }]
      : [{ x: 178, y: 650, a: -38, l: 190, w: 66 }, { x: 205, y: 540, a: -8, l: 300, w: 60 }, { x: 270, y: 520, a: -2, l: 340, w: 64 }, { x: 336, y: 525, a: 4, l: 312, w: 60 }, { x: 398, y: 555, a: 11, l: 240, w: 50 }];
    const digits = DIG.map((d) => {
      const r = (d.a * Math.PI) / 180;
      const tip = [d.x + d.l * Math.sin(r), d.y - d.l * Math.cos(r)];
      return { ...d, tip, m: M(tip[0], tip[1], d.a) };
    });
    const palm = new Path2D(foot
      ? "M 168 430 C 160 330 450 340 455 440 C 470 530 440 610 430 700 C 425 760 420 830 418 900 L 212 900 C 208 830 200 760 192 700 C 178 610 150 530 168 430 Z"
      : "M 150 525 C 150 470 460 470 455 525 L 470 700 C 470 760 430 830 420 900 L 190 900 C 180 830 140 760 140 690 Z");
    const sc = { kind, shape: foot ? "square" : "oval", stickers: [], fx: null };
    sc.zones = digits.map((d, i) => {
      const nw = d.w * (foot ? 0.74 : 0.74), nl = d.w * (foot ? 0.72 : 0.95);
      const box = { x: -nw / 2 - 2, y: -56, w: nw + 4, h: nl + 72 };
      const z = zone("n" + i, nailPath(nw, nl, sc.shape, foot ? 0.5 : 1), d.m, box, 4);
      Object.assign(z, { nw, nl, d, small: true, tipY: 4 });
      return z;
    });
    sc.setOpt = (k, v) => {
      if (k !== "shape") return;
      sc.shape = v;
      sc.zones.forEach((z) => { z.path = nailPath(z.nw, z.nl, v, foot ? 0.5 : 1); z.maskN = 0; });
    };
    // Тень руки на полотенце — рисуем один раз
    const shadow = document.createElement("canvas");
    shadow.width = W; shadow.height = H;
    {
      const g = shadow.getContext("2d");
      g.filter = "blur(16px)";
      g.fillStyle = "rgba(20,0,30,.45)";
      g.fill(palm);
      digits.forEach((d) => { g.setTransform(d.m); g.beginPath(); g.roundRect(-d.w / 2, 0, d.w, d.l + 40, d.w / 2); g.fill(); });
    }
    // Старый лак (смывать)
    sc.dirt = document.createElement("canvas");
    sc.dirt.width = W; sc.dirt.height = H;
    {
      const g = sc.dirt.getContext("2d");
      const old = rnd(["#b0122e", "#6a1bb0", "#1d1a26", "#ff7a00", "#2b6dd8"]);
      sc.zones.forEach((z) => {
        g.save(); g.setTransform(z.m); g.clip(z.path); g.fillStyle = old; g.fillRect(-40, -60, 80, 140);
        g.globalCompositeOperation = "destination-out";
        for (let k = 0; k < 5; k++) { g.beginPath(); g.arc((Math.random() - 0.5) * z.nw, -10 + Math.random() * 30, 3 + Math.random() * 6, 0, 7); g.fill(); }
        g.restore();
      });
    }

    sc.draw = (ctx, V, t, opt = {}) => {
      ctx.setTransform(V);
      // Полотенце и стол
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#2a1245"); bg.addColorStop(1, "#160a28");
      ctx.fillStyle = bg; ctx.fillRect(-200, -200, W + 400, H + 400);
      ctx.fillStyle = "#ff9fd2"; ctx.beginPath(); ctx.roundRect(60, 120, 480, 760, 40); ctx.fill();
      ctx.fillStyle = "#ffb8de";
      for (let y = 150; y < 880; y += 46) ctx.fillRect(60, y, 480, 14);
      ctx.drawImage(shadow, t.x * 16, 16 + t.y * 12);
      // Кожа: ладонь/стопа и пальцы с объёмом
      const skinGrad = (x0, x1) => { const g = ctx.createLinearGradient(x0, 0, x1, 0); g.addColorStop(0, sk.sh); g.addColorStop(0.28 - t.x * 0.08, sk.base); g.addColorStop(0.55 - t.x * 0.1, mix(sk.base, 0.22)); g.addColorStop(1, sk.sh); return g; };
      ctx.setTransform(V);
      ctx.fillStyle = skinGrad(140, 470);
      ctx.fill(palm);
      const order = foot ? [4, 3, 2, 1, 0] : [4, 3, 2, 1, 0];
      for (const i of order) {
        const d = digits[i];
        ctx.setTransform(V.multiply(d.m));
        ctx.fillStyle = skinGrad(-d.w / 2, d.w / 2);
        ctx.beginPath(); ctx.roundRect(-d.w / 2, 0, d.w, d.l + 50, [d.w / 2, d.w / 2, foot ? d.w / 2 : 8, foot ? d.w / 2 : 8]); ctx.fill();
        // Складочки
        ctx.strokeStyle = "rgba(90,40,30,.18)"; ctx.lineWidth = 2;
        const cr = foot ? [0.62] : [0.46, 0.72];
        cr.forEach((f) => { ctx.beginPath(); ctx.moveTo(-d.w * 0.25, d.l * f); ctx.quadraticCurveTo(0, d.l * f + 5, d.w * 0.25, d.l * f); ctx.stroke(); });
      }
      // Ногти
      sc.zones.forEach((z) => {
        ctx.setTransform(V.multiply(z.m));
        const ng = ctx.createLinearGradient(0, -40, 0, z.nl);
        ng.addColorStop(0, "#fff4f0"); ng.addColorStop(0.35, "#f6cfc9"); ng.addColorStop(1, "#eeb3ac");
        ctx.fillStyle = ng; ctx.fill(z.path);
        if (z.base) { ctx.fillStyle = "rgba(255,255,255,.22)"; ctx.fill(z.path); }
        drawLayer(ctx, V, z);
      });
      ctx.setTransform(V);
      if (!opt.clean) ctx.drawImage(sc.dirt, 0, 0);
      // Объём и блики на ногтях
      sc.zones.forEach((z) => {
        ctx.setTransform(V.multiply(z.m));
        ctx.save(); ctx.clip(z.path);
        const sh = ctx.createLinearGradient(-z.nw / 2, 0, z.nw / 2, 0);
        sh.addColorStop(0, "rgba(60,0,40,.28)"); sh.addColorStop(0.3, "rgba(0,0,0,0)"); sh.addColorStop(0.75, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(60,0,40,.3)");
        ctx.fillStyle = sh; ctx.fillRect(-z.nw, -60, z.nw * 2, z.nl + 80);
        const hx = -z.nw * 0.18 + t.x * z.nw * 0.22, hy = z.nl * 0.3 + t.y * 6;
        const gl = ctx.createRadialGradient(hx, hy, 0, hx, hy, z.nw * 0.45);
        gl.addColorStop(0, `rgba(255,255,255,${z.top ? 0.85 : 0.4})`); gl.addColorStop(1, "rgba(255,255,255,0)");
        ctx.fillStyle = gl;
        ctx.beginPath(); ctx.ellipse(hx, hy, z.nw * 0.14, z.nl * 0.36, 0, 0, 7); ctx.fill();
        if (z.top) {
          ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 1.6;
          ctx.beginPath(); ctx.moveTo(z.nw * 0.22 + t.x * 3, z.nl * 0.15); ctx.quadraticCurveTo(z.nw * 0.3 + t.x * 3, z.nl * 0.4, z.nw * 0.2 + t.x * 3, z.nl * 0.62); ctx.stroke();
        }
        ctx.restore();
        ctx.strokeStyle = "rgba(120,40,40,.25)"; ctx.lineWidth = 1.2; ctx.stroke(z.path);
      });
      drawStickers(ctx, V, sc.stickers, t);
      drawFx(ctx, V, sc, t);
    };
    sc.hitZones = () => sc.zones;
    sc.focus = foot ? [310, 420] : [290, 330];
    return sc;
  }

  /* =====================================================================
     СЦЕНА «ЛИЦО» (макияж и причёски)
     ===================================================================== */
  const FACE = new Path2D("M 142 360 C 140 205 460 205 458 360 C 458 480 385 588 300 594 C 215 588 142 480 142 360 Z");
  const EYE_L = [235, 382], EYE_R = [365, 382];
  const eyePath = (x, y) => new Path2D(`M ${x - 37} ${y} C ${x - 20} ${y - 24} ${x + 20} ${y - 24} ${x + 37} ${y} C ${x + 20} ${y + 18} ${x - 20} ${y + 18} ${x - 37} ${y} Z`);
  const lidPath = (x, y) => new Path2D(`M ${x - 46} ${y + 2} C ${x - 42} ${y - 54} ${x + 42} ${y - 54} ${x + 48} ${y + 2} C ${x + 20} ${y - 22} ${x - 20} ${y - 22} ${x - 46} ${y + 2} Z`);
  const LIPS = (() => {
    const p = new Path2D("M 252 506 C 268 490 284 484 300 495 C 316 484 332 490 348 506 C 326 510 274 510 252 506 Z");
    p.addPath(new Path2D("M 252 506 C 274 512 326 512 348 506 C 336 534 264 534 252 506 Z"));
    return p;
  })();
  const LASHES = { none: { label: "Без", ic: "🙂" }, natural: { label: "Натуральные", ic: "👁️" }, long: { label: "Длинные", ic: "🦋" }, doll: { label: "Кукольные", ic: "🎎" }, liner: { label: "Стрелки", ic: "😼" } };
  const STYLES = { long: { label: "Длинные", ic: "💁‍♀️" }, bob: { label: "Каре", ic: "👩" }, curly: { label: "Кудри", ic: "👩‍🦱" }, pony: { label: "Хвост", ic: "🐴" }, bun: { label: "Пучок", ic: "🍩" }, braids: { label: "Косички", ic: "🥨" } };

  function hairPaths(style) {
    const back = new Path2D(), front = new Path2D();
    const cap = "M 138 360 C 128 170 472 170 462 360 C 430 270 370 248 300 252 C 230 248 170 270 138 360 Z";
    if (style === "long") {
      back.addPath(new Path2D("M 128 340 C 112 165 488 165 472 340 L 505 710 C 420 748 180 748 95 710 Z"));
      front.addPath(new Path2D(cap));
    } else if (style === "bob") {
      back.addPath(new Path2D("M 128 340 C 112 165 488 165 472 340 L 488 525 C 440 552 160 552 112 525 Z"));
      front.addPath(new Path2D("M 138 380 C 128 170 472 170 462 380 L 455 330 C 420 302 380 300 300 300 C 220 300 180 302 145 330 Z"));
    } else if (style === "curly") {
      for (let a = -200; a <= 20; a += 14) {
        const r = (a * Math.PI) / 180, cx = 300 + 190 * Math.cos(r), cy = 380 + 235 * Math.sin(r);
        back.moveTo(cx + 58, cy); back.arc(cx, cy, 58, 0, Math.PI * 2);
      }
      back.addPath(new Path2D("M 120 380 C 110 160 490 160 480 380 L 470 620 L 130 620 Z"));
      for (let a = -165; a <= -15; a += 18) {
        const r = (a * Math.PI) / 180, cx = 300 + 150 * Math.cos(r), cy = 330 + 110 * Math.sin(r);
        front.moveTo(cx + 30, cy); front.arc(cx, cy, 30, 0, Math.PI * 2);
      }
    } else if (style === "pony") {
      back.addPath(new Path2D("M 430 230 C 540 240 560 420 520 560 C 500 620 470 600 480 540 C 500 430 480 320 420 270 Z"));
      front.addPath(new Path2D("M 140 350 C 135 180 465 180 460 350 C 420 266 380 256 300 256 C 220 256 180 266 140 350 Z"));
    } else if (style === "bun") {
      front.addPath(new Path2D("M 140 350 C 135 180 465 180 460 350 C 420 266 380 256 300 256 C 220 256 180 266 140 350 Z"));
      front.moveTo(370, 150); front.arc(300, 150, 70, 0, Math.PI * 2);
    } else if (style === "braids") {
      front.addPath(new Path2D("M 140 360 C 135 180 465 180 460 360 C 420 266 380 256 300 256 C 220 256 180 266 140 360 Z"));
      for (const x of [142, 458]) for (let k = 0; k < 8; k++) { const y = 390 + k * 42, w = 30 - k * 1.5; front.moveTo(x + w, y); front.ellipse(x, y, w, 26, 0, 0, Math.PI * 2); }
    }
    const all = new Path2D(); all.addPath(back); all.addPath(front);
    return { back, front, all };
  }

  function buildFace(kind, cl) {
    const hairMode = kind === "hair";
    const sk = cl.skin;
    const sc = { kind, stickers: [], fx: null, lashes: "none", style: cl.style || "long" };
    const ID = new DOMMatrix();
    const mk = (id, path, box, res = 2.5) => { const z = zone(id, path, ID, box, res); z.small = false; return z; };
    if (hairMode) {
      sc.hp = hairPaths(sc.style);
      sc.hair = mk("hair", sc.hp.all, { x: 60, y: 60, w: 480, h: 720 }, 1.4);
      sc.hair.ombre = "down";
      sc.zones = [sc.hair];
    } else {
      sc.hp = hairPaths("long");
      sc.lids = [mk("lidL", lidPath(...EYE_L), { x: EYE_L[0] - 50, y: EYE_L[1] - 50, w: 100, h: 56 }, 4), mk("lidR", lidPath(...EYE_R), { x: EYE_R[0] - 50, y: EYE_R[1] - 50, w: 100, h: 56 }, 4)];
      sc.cheeks = [210, 390].map((x, i) => { const p = new Path2D(); p.arc(x, 458, 52, 0, 7); return mk("ch" + i, p, { x: x - 54, y: 404, w: 108, h: 108 }, 2.5); });
      sc.lips = mk("lips", LIPS, { x: 248, y: 480, w: 104, h: 56 }, 4);
      sc.face = mk("face", FACE, { x: 138, y: 200, w: 324, h: 400 }, 1.5);
      sc.zones = [...sc.lids, ...sc.cheeks, sc.lips, sc.face];
    }
    sc.setOpt = (k, v) => {
      if (k === "lashes") sc.lashes = v;
      if (k === "style") { sc.style = v; sc.hp = hairPaths(v); sc.hair.path = sc.hp.all; sc.hair.maskN = 0; sc.hair.g.clearRect(0, 0, sc.hair.c.width, sc.hair.c.height); }
    };
    // Что смывать: маска на лице или пена на волосах
    sc.dirt = document.createElement("canvas");
    sc.dirt.width = W; sc.dirt.height = H;
    {
      const g = sc.dirt.getContext("2d");
      if (hairMode) {
        g.save(); g.clip(hairPaths(sc.style).all);
        for (let i = 0; i < 260; i++) {
          const x = 90 + Math.random() * 420, y = 120 + Math.random() * 600, r = 8 + Math.random() * 22;
          const gr = g.createRadialGradient(x - r / 3, y - r / 3, 1, x, y, r);
          gr.addColorStop(0, "#ffffff"); gr.addColorStop(1, "#d9ecff");
          g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
        }
        g.restore();
      } else {
        g.save(); g.clip(FACE);
        g.fillStyle = "#8fcf8a"; g.fillRect(130, 200, 340, 400);
        g.globalCompositeOperation = "destination-out";
        g.fill(eyePath(EYE_L[0], EYE_L[1])); g.fill(eyePath(EYE_R[0], EYE_R[1]));
        g.beginPath(); g.ellipse(300, 508, 56, 26, 0, 0, 7); g.fill();
        g.globalCompositeOperation = "source-over";
        g.fillStyle = "rgba(60,120,60,.35)";
        for (let i = 0; i < 40; i++) { g.beginPath(); g.arc(150 + Math.random() * 300, 230 + Math.random() * 340, 3 + Math.random() * 8, 0, 7); g.fill(); }
        g.restore();
      }
    }

    function drawHairPart(ctx, V, t, part) {
      ctx.save();
      ctx.setTransform(V);
      ctx.clip(part);
      const base = cl.hair;
      ctx.fillStyle = base; ctx.fillRect(40, 40, 520, 760);
      if (hairMode) { ctx.restore(); drawLayer(ctx, V, sc.hair, part); ctx.save(); ctx.setTransform(V); ctx.clip(part); }
      // Пряди и блеск — объём
      ctx.strokeStyle = "rgba(0,0,0,.18)"; ctx.lineWidth = 2.2;
      for (let i = 0; i < 34; i++) {
        const x = 110 + i * 11.5;
        ctx.beginPath(); ctx.moveTo(300 + (x - 300) * 0.2, 170); ctx.bezierCurveTo(x - 20, 320, x + 25, 520, x + (x - 300) * 0.12, 780); ctx.stroke();
      }
      const hx = 250 + t.x * 60, hy = 250 + t.y * 40;
      const gl = ctx.createRadialGradient(hx, hy, 10, hx, hy, 170);
      gl.addColorStop(0, "rgba(255,255,255,.32)"); gl.addColorStop(0.5, "rgba(255,255,255,.08)"); gl.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gl; ctx.fillRect(40, 40, 520, 760);
      const sh = ctx.createLinearGradient(0, 300, 0, 780);
      sh.addColorStop(0, "rgba(0,0,0,0)"); sh.addColorStop(1, "rgba(0,0,0,.35)");
      ctx.fillStyle = sh; ctx.fillRect(40, 300, 520, 500);
      ctx.restore();
    }
    function lashLine(ctx, x, y, dir) {
      // Верхнее веко: кривая от внутреннего угла к внешнему
      const pt = (u) => {
        const a = [x - 37 * dir, y], b = [x - 20 * dir, y - 24], c = [x + 20 * dir, y - 24], d = [x + 37 * dir, y];
        const q = (i) => (1 - u) ** 3 * a[i] + 3 * (1 - u) ** 2 * u * b[i] + 3 * (1 - u) * u * u * c[i] + u ** 3 * d[i];
        return [q(0), q(1)];
      };
      const st = sc.lashes;
      ctx.strokeStyle = "#1b1020"; ctx.lineCap = "round";
      ctx.lineWidth = st === "liner" ? 4.5 : 2.2;
      ctx.beginPath(); ctx.moveTo(x - 37 * dir, y); ctx.bezierCurveTo(x - 20 * dir, y - 24, x + 20 * dir, y - 24, x + 37 * dir, y); ctx.stroke();
      if (st === "liner") { ctx.beginPath(); ctx.moveTo(x + 30 * dir, y - 8); ctx.lineTo(x + 54 * dir, y - 18); ctx.lineTo(x + 36 * dir, y - 1); ctx.fillStyle = "#1b1020"; ctx.fill(); }
      const len = { none: 0, natural: 7, long: 13, doll: 17, liner: 8 }[st];
      if (!len) return;
      ctx.lineWidth = 1.8;
      for (let u = 0.12; u <= 0.98; u += 0.08) {
        const [px, py] = pt(u), L = len * (0.6 + u * 0.6);
        ctx.beginPath(); ctx.moveTo(px, py); ctx.quadraticCurveTo(px + dir * L * 0.2, py - L * 0.8, px + dir * L * (0.25 + u * 0.5), py - L); ctx.stroke();
      }
      if (st === "doll") for (let u = 0.25; u <= 0.95; u += 0.14) { const px = x - 30 * dir + 60 * dir * u, py = y + 13 - Math.sin(u * Math.PI) * 3; ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px + dir * 2, py + 7); ctx.stroke(); }
    }

    sc.draw = (ctx, V, t, opt = {}) => {
      ctx.setTransform(V);
      // Фон: зеркало с лампочками
      const bg = ctx.createLinearGradient(0, 0, 0, H);
      bg.addColorStop(0, "#3a1660"); bg.addColorStop(1, "#1a0b2e");
      ctx.fillStyle = bg; ctx.fillRect(-200, -200, W + 400, H + 400);
      ctx.fillStyle = "#2a0f45"; ctx.beginPath(); ctx.roundRect(40, 40, 520, 740, 260); ctx.fill();
      for (let a = 0; a < 15; a++) {
        const r = Math.PI + (a / 14) * Math.PI, x = 300 + 270 * Math.cos(r), y = 300 + 270 * Math.sin(r);
        const g = ctx.createRadialGradient(x, y, 1, x, y, 16);
        g.addColorStop(0, "#fff7d6"); g.addColorStop(0.4, "#ffe08a"); g.addColorStop(1, "rgba(255,200,80,0)");
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 16, 0, 7); ctx.fill();
      }
      drawHairPart(ctx, V, t, sc.hp.back);
      ctx.setTransform(V);
      // Шея, плечи, уши
      ctx.fillStyle = sk.sh; ctx.fillRect(252, 520, 96, 200);
      const top = ctx.createLinearGradient(0, 640, 0, 800);
      top.addColorStop(0, cl.top); top.addColorStop(1, mix(cl.top, 0.4, 0));
      ctx.fillStyle = top; ctx.beginPath(); ctx.ellipse(300, 820, 230, 150, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = sk.base;
      [140, 460].forEach((x) => { ctx.beginPath(); ctx.ellipse(x, 388, 22, 38, 0, 0, 7); ctx.fill(); });
      // Лицо с объёмом
      ctx.fillStyle = sk.base; ctx.fill(FACE);
      ctx.save(); ctx.clip(FACE);
      const lx = 285 + t.x * 30, ly = 350 + t.y * 24;
      const lg = ctx.createRadialGradient(lx, ly, 20, 300, 390, 240);
      lg.addColorStop(0, "rgba(255,255,255,.22)"); lg.addColorStop(0.55, "rgba(255,255,255,0)"); lg.addColorStop(1, "rgba(90,30,20,.35)");
      ctx.fillStyle = lg; ctx.fillRect(130, 190, 340, 420);
      ctx.restore();
      if (!hairMode) {
        drawLayer(ctx, V, sc.face);
        sc.cheeks.forEach((z) => drawLayer(ctx, V, z));
        sc.lids.forEach((z) => drawLayer(ctx, V, z));
      }
      ctx.setTransform(V);
      // Глаза
      [[EYE_L, -1], [EYE_R, 1]].forEach(([[x, y], dir]) => {
        ctx.fillStyle = "#fbf9ff"; ctx.fill(eyePath(x, y));
        ctx.save(); ctx.clip(eyePath(x, y));
        const ix = x + t.x * 5, iy = y - 2 + t.y * 3;
        ctx.fillStyle = cl.eye; ctx.beginPath(); ctx.arc(ix, iy, 15, 0, 7); ctx.fill();
        ctx.fillStyle = "#120a10"; ctx.beginPath(); ctx.arc(ix, iy, 7, 0, 7); ctx.fill();
        ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(ix - 5, iy - 6, 4, 0, 7); ctx.fill();
        ctx.fillStyle = "rgba(0,0,0,.12)"; ctx.fillRect(x - 40, y - 26, 80, 10);
        ctx.restore();
        lashLine(ctx, x, y, -dir);
        // Брови
        ctx.strokeStyle = mix(cl.hair, 0.1, 0); ctx.lineWidth = 7; ctx.lineCap = "round";
        ctx.beginPath(); ctx.moveTo(x + 40 * dir * -1, y - 50); ctx.quadraticCurveTo(x - 8 * dir, y - 74, x + 42 * dir, y - 58); ctx.stroke();
      });
      // Нос
      ctx.strokeStyle = "rgba(90,40,30,.28)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(287, 462); ctx.quadraticCurveTo(300, 474, 313, 462); ctx.stroke();
      ctx.fillStyle = "rgba(255,255,255,.25)"; ctx.beginPath(); ctx.ellipse(300 + t.x * 4, 440, 5, 18, 0, 0, 7); ctx.fill();
      // Губы
      ctx.fillStyle = mix(sk.sh, 0.25); ctx.fill(LIPS);
      if (!hairMode) drawLayer(ctx, V, sc.lips);
      ctx.setTransform(V);
      ctx.save(); ctx.clip(LIPS);
      ctx.fillStyle = "rgba(0,0,0,.18)"; ctx.fillRect(248, 503, 104, 4);
      const gx = 290 + t.x * 14, gy = 516 + t.y * 4;
      const gg = ctx.createRadialGradient(gx, gy, 0, gx, gy, 18);
      gg.addColorStop(0, `rgba(255,255,255,${sc.gloss ? 0.9 : 0.35})`); gg.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = gg; ctx.fillRect(248, 480, 104, 56);
      ctx.restore();
      if (!opt.clean) { ctx.setTransform(V); ctx.drawImage(sc.dirt, 0, 0); }
      drawHairPart(ctx, V, t, sc.hp.front);
      drawStickers(ctx, V, sc.stickers, t);
      drawFx(ctx, V, sc, t);
    };
    sc.focus = hairMode ? [300, 360] : [300, 420];
    return sc;
  }

  /* ---------- Наклейки и эффекты ---------- */
  function drawStickers(ctx, V, list, t) {
    ctx.setTransform(V);
    list.forEach((s) => {
      ctx.save();
      ctx.translate(s.x, s.y); ctx.rotate(s.r);
      ctx.font = `${s.s}px ${EMO}`; ctx.textAlign = "center"; ctx.textBaseline = "middle";
      ctx.shadowColor = "rgba(0,0,0,.45)"; ctx.shadowBlur = s.s * 0.2; ctx.shadowOffsetX = t.x * 3; ctx.shadowOffsetY = 2 + t.y * 2;
      ctx.fillText(s.e, 0, 0);
      ctx.restore();
    });
  }
  function drawFx(ctx, V, sc, t) {
    const f = sc.fx;
    if (!f) return;
    ctx.setTransform(V);
    if ((f.kind === "lamp" || f.kind === "fan") && !f.done) {
      const g = ctx.createRadialGradient(sc.focus[0], sc.focus[1], 20, sc.focus[0], sc.focus[1], 380);
      g.addColorStop(0, f.kind === "lamp" ? `rgba(170,90,255,${0.15 + f.p * 0.35})` : `rgba(140,220,255,${0.1 + f.p * 0.2})`);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.font = `90px ${EMO}`; ctx.textAlign = "center";
      ctx.fillText(f.kind === "lamp" ? "💡" : "🌬️", 300 + Math.sin(f.p * 30) * 3, 110);
    }
    if (f.kind === "spray" || f.done) {
      (f.sp = f.sp || Array.from({ length: 60 }, () => [Math.random() * W, Math.random() * H * 0.8, Math.random()])).forEach((p) => {
        const a = (Math.sin(performance.now() / 300 + p[2] * 9) + 1) / 2;
        ctx.fillStyle = `rgba(255,255,255,${a * (f.done ? 0.9 : f.p)})`;
        ctx.beginPath(); ctx.arc(p[0], p[1], 1.5 + p[2] * 2.5, 0, 7); ctx.fill();
      });
    }
  }

  /* =====================================================================
     РЕЖИМЫ: шаги, заказы, оценка
     ===================================================================== */
  const cover = (zs) => zs.map(stats);
  const avgColor = (st) => { const ok = st.filter((s) => s.rgb && s.cov > 0.4); if (!ok.length) return null; return [0, 1, 2].map((i) => ok.reduce((a, s) => a + s.rgb[i], 0) / ok.length); };
  const close = (rgb, hex) => rgb && dist(rgb, hex2(hex)) < 95;
  const onZones = (sc, zs) => sc.stickers.filter((s) => zs.some((z) => inZone(z, s.x, s.y))).length;

  const MODES = {
    manicure: {
      label: "Маникюр", emoji: "💅",
      build: (cl) => buildLimb("hand", cl),
      steps: [
        { kind: "rub", t: "Сними старый лак", h: "Три ногти пальцем 👆" },
        { kind: "opts", key: "shape", list: ["short", "square", "oval", "almond", "stiletto"], src: SHAPES, t: "Подпили форму", h: "Выбери форму ногтей" },
        { kind: "coat", flag: "base", t: "Нанеси базу", h: "Нажми на каждый ноготь" },
        { kind: "paint", pats: ["solid", "ombre", "french", "dots", "stripes", "glitter"], t: "Покрась ногти", h: "Заливка — нажми на ноготь, кисть — рисуй. 🔍 — приблизить" },
        { kind: "stickers", t: "Укрась", h: "Нажми, куда приклеить" },
        { kind: "coat", flag: "top", t: "Покрой топом", h: "Нажми на каждый ноготь — будет блестеть" },
        { kind: "hold", fx: "lamp", t: "Высуши под лампой", h: "Держи кнопку, пока не высохнет", btn: "💡 Держи — сушим" },
      ],
      order() {
        const col = rnd(BASE_COLORS.filter((c) => c.n !== "белый"));
        return { shape: rnd(Object.keys(SHAPES)), col, decor: Math.random() < 0.6 };
      },
      text: (o) => `${SHAPES[o.shape].label} · ${o.col.n}${o.decor ? " · с украшениями" : ""}`,
      judge(sc, o) {
        const st = cover(sc.zones), c = avgColor(st), painted = st.filter((s) => s.cov > 0.5).length;
        const r = [
          ["Форма", sc.shape === o.shape],
          ["Цвет", painted >= 4 && close(c, o.col.c)],
          [o.decor ? "Украшения" : "Без украшений", o.decor ? onZones(sc, sc.zones) >= 2 : onZones(sc, sc.zones) === 0],
        ];
        const bonus = sc.zones.every((z) => z.base) && sc.zones.every((z) => z.top);
        return { r, bonus };
      },
    },
    pedicure: {
      label: "Педикюр", emoji: "🦶",
      build: (cl) => buildLimb("foot", cl),
      steps: [
        { kind: "rub", t: "Смой старый лак", h: "Три ноготки пальцем 👆" },
        { kind: "opts", key: "shape", list: ["short", "square", "oval"], src: SHAPES, t: "Подпили форму", h: "Выбери форму" },
        { kind: "coat", flag: "base", t: "Нанеси базу", h: "Нажми на каждый ноготок" },
        { kind: "paint", pats: ["solid", "ombre", "french", "dots", "stripes", "glitter"], t: "Покрась", h: "Заливка — нажми на ноготь, кисть — рисуй. 🔍 — приблизить" },
        { kind: "stickers", t: "Укрась", h: "Нажми, куда приклеить" },
        { kind: "coat", flag: "top", t: "Покрой топом", h: "Нажми на каждый ноготок" },
        { kind: "hold", fx: "fan", t: "Подсуши", h: "Держи кнопку", btn: "🌬️ Держи — сушим" },
      ],
      order() { return { shape: rnd(["short", "square", "oval"]), col: rnd(BASE_COLORS.filter((c) => c.n !== "белый")), decor: Math.random() < 0.5 }; },
      text: (o) => `${SHAPES[o.shape].label} · ${o.col.n}${o.decor ? " · с украшениями" : ""}`,
      judge(sc, o) { return MODES.manicure.judge(sc, o); },
    },
    makeup: {
      label: "Макияж", emoji: "💄",
      build: (cl) => buildFace("makeup", cl),
      steps: [
        { kind: "rub", t: "Смой маску", h: "Три лицо пальцем 👆" },
        { kind: "paint", zones: "lids", soft: true, pats: [], t: "Тени для век", h: "Води кистью над глазами" },
        { kind: "opts", key: "lashes", list: Object.keys(LASHES), src: LASHES, t: "Ресницы и стрелки", h: "Выбери ресницы" },
        { kind: "paint", zones: "cheeks", soft: true, pats: [], t: "Румяна", h: "Води кистью по щекам", palette: ["#ff6fb0", "#ff8a7a", "#e8263a", "#c2185b", "#ffb38a"] },
        { kind: "paint", zones: "lips", pats: ["solid", "ombre", "glitter"], gloss: true, t: "Помада", h: "Нажми на губы или рисуй кистью" },
        { kind: "stickers", t: "Блёстки и стразы", h: "Укрась лицо" },
        { kind: "hold", fx: "spray", t: "Зафиксируй спреем", h: "Держи кнопку", btn: "✨ Держи — пшшш" },
      ],
      order() { return { lips: rnd(["красный", "розовый", "малиновый", "бордовый", "оранжевый"]), lids: rnd(["фиолетовый", "голубой", "розовый", "мятный", "жёлтый"]), lashes: rnd(["natural", "long", "doll", "liner"]) }; },
      text: (o) => `помада ${o.lips} · тени ${o.lids} · ресницы: ${LASHES[o.lashes].label.toLowerCase()}`,
      judge(sc, o) {
        const col = (n) => BASE_COLORS.find((c) => c.n === n).c;
        const lips = stats(sc.lips), lids = cover(sc.lids);
        const lidC = avgColor(lids.map((s) => ({ ...s, cov: s.cov * 2 })));
        return {
          r: [["Помада", lips.cov > 0.5 && close(lips.rgb, col(o.lips))], ["Тени", lids.every((s) => s.cov > 0.2) && close(lidC, col(o.lids))], ["Ресницы", sc.lashes === o.lashes]],
          bonus: cover(sc.cheeks).every((s) => s.cov > 0.15),
        };
      },
    },
    hair: {
      label: "Причёски", emoji: "💇‍♀️",
      build: (cl) => buildFace("hair", cl),
      steps: [
        { kind: "rub", t: "Помой голову", h: "Смывай пену пальцем 👆" },
        { kind: "opts", key: "style", list: Object.keys(STYLES), src: STYLES, t: "Укладка", h: "Выбери причёску" },
        { kind: "paint", zones: "hair", pats: ["solid", "ombre", "streaks", "glitter"], t: "Окрашивание", h: "Нажми на волосы — покрасить, кисть — пряди" },
        { kind: "stickers", hair: true, t: "Украшения", h: "Заколки и бантики — нажми, куда" },
        { kind: "hold", fx: "spray", t: "Лак для волос", h: "Держи кнопку", btn: "✨ Держи — пшшш" },
      ],
      order() { return { style: rnd(Object.keys(STYLES)), col: rnd(BASE_COLORS.filter((c) => !["белый", "бежевый"].includes(c.n))), decor: Math.random() < 0.7 }; },
      text: (o) => `${STYLES[o.style].label.toLowerCase()} · цвет ${o.col.n}${o.decor ? " · с украшениями" : ""}`,
      judge(sc, o) {
        const h = stats(sc.hair);
        return { r: [["Причёска", sc.style === o.style], ["Цвет", h.cov > 0.45 && close(h.rgb, o.col.c)], [o.decor ? "Украшения" : "Без украшений", o.decor ? sc.stickers.length >= 1 : !sc.stickers.length]], bonus: h.cov > 0.85 };
      },
    },
  };

  Arcade.add({
    id: "salon", name: "Неон-салон", emoji: "💅", color: "#ff6fb0", scoreIcon: "💰", noBest: true,
    desc: "Маникюр, макияж, причёски",
    how: "Ты — мастер салона! Клиентки приходят с заказом: смой, подпили, покрась, укрась и высуши. Чем точнее — тем больше звёзд и монеток 💰. За монетки открываются новые цвета и наклейки. Наклони телефон — увидишь блики ✨",
    keys: "мышка — красить и тереть · движение мышки — наклон и блики",
    tips: ["Сначала смотри на заказ сверху — там форма, цвет и украшения.", "🔍 приближает — так удобно рисовать кисточкой.", "↩ отменяет последнее действие.", "База и топ дают бонусные монетки!"],
    modes: Object.entries(MODES).map(([id, m]) => ({ id, label: `${m.emoji} ${m.label}`, sub: "клиентки или творчество" })),
    cardInfo(store) { const d = store.get("salon", { coins: 0 }); return d.coins ? `💰 ${d.coins}` : "ещё не играл"; },

    create(ctx) {
      const data = Object.assign({ coins: 0, packs: [], done: 0 }, ctx.store.get("salon", {}));
      const save = () => ctx.store.set("salon", data);
      const wrap = document.createElement("div");
      wrap.className = "sl-wrap";
      wrap.innerHTML = `<div class="sl-top"><div class="sl-client"></div><div class="sl-step"><b></b><small></small><div class="sl-dots"></div></div></div>
        <div class="sl-stage"><canvas class="sl-cv"></canvas><div class="sl-toast" hidden></div></div>
        <div class="sl-panel"></div>
        <div class="sl-nav"><button type="button" class="sl-ib sl-undo" aria-label="Отменить">↩</button><button type="button" class="sl-ib sl-zoom" aria-label="Приблизить">🔍</button><button type="button" class="btn sl-next">Дальше ➜</button></div>`;
      ctx.root.append(wrap);
      const $ = (s) => wrap.querySelector(s);
      const cv = $(".sl-cv"), g = cv.getContext("2d"), stageEl = $(".sl-stage"), panel = $(".sl-panel");
      const clientEl = $(".sl-client"), stepEl = $(".sl-step"), toastEl = $(".sl-toast");

      let mode = "", M0 = null, sc = null, order = null, client = null, step = 0, free = false, finished = false;
      let tool = "fill", pat = "solid", color = BASE_COLORS[1], size = 1, sticker = "💎", stBig = false;
      let undo = [], dirty = true, raf = 0, rubN0 = 0, rubLast = 0, holdP = 0, holding = false;
      const tilt = { x: 0, y: 0 }, tiltT = { x: 0, y: 0 };
      const view = { z: 1, x: W / 2, y: H / 2, tz: 1, tx: W / 2, ty: H / 2 };
      let zoomArm = false, cw = 300, ch = 400, dpr = 1, lastInput = 0;

      const colors = () => [...BASE_COLORS, ...COLOR_PACKS.filter((p) => data.packs.includes(p.id)).flatMap((p) => p.list)];
      const stickersAll = () => [...(MODES[mode] && M0.steps[step] && M0.steps[step].hair ? HAIR_STICKERS : BASE_STICKERS), ...STICKER_PACKS.filter((p) => data.packs.includes(p.id)).flatMap((p) => p.list)];
      const cur = () => M0.steps[step];
      const toast = (t) => { toastEl.textContent = t; toastEl.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => { toastEl.hidden = true; }, 1600); };
      const zonesNow = () => { const s = cur(); if (!s || !sc) return []; return s.zones ? [].concat(sc[s.zones]) : sc.zones.filter((z) => z.id !== "face" || s.kind === "stickers"); };

      /* ---------- Размер и вид ---------- */
      function fit() {
        const w = stageEl.clientWidth, h = stageEl.clientHeight;
        let cssW = Math.min(w, h * 0.75), cssH = cssW / 0.75;
        dpr = Math.min(2, window.devicePixelRatio || 1);
        cv.style.width = cssW + "px"; cv.style.height = cssH + "px";
        cw = cv.width = Math.round(cssW * dpr); ch = cv.height = Math.round(cssH * dpr);
        dirty = true;
      }
      const V = () => new DOMMatrix().translate(cw / 2, ch / 2).scale((cw / W) * view.z).translate(-view.x, -view.y);
      const toScene = (e) => { const r = cv.getBoundingClientRect(); const p = V().inverse().transformPoint(new DOMPoint((e.clientX - r.left) * dpr, (e.clientY - r.top) * dpr)); return [p.x, p.y]; };
      function zoomTo(x, y, z) { view.tz = z; view.tx = z > 1 ? clamp(x, W / 2 / z, W - W / 2 / z) : W / 2; view.ty = z > 1 ? clamp(y, H / 2 / z, H - H / 2 / z) : H / 2; $(".sl-zoom").classList.toggle("on", z > 1); }

      function loop() {
        raf = requestAnimationFrame(loop);
        // На итоговом экране рука/лицо слегка покачиваются — видно блики
        if (finished && performance.now() - lastInput > 2500) { const k = performance.now() / 1400; tiltT.x = Math.sin(k) * 0.7; tiltT.y = Math.cos(k * 0.8) * 0.4; }
        const ox = tilt.x, oy = tilt.y;
        tilt.x += (tiltT.x - tilt.x) * 0.12; tilt.y += (tiltT.y - tilt.y) * 0.12;
        if (Math.abs(tilt.x - ox) + Math.abs(tilt.y - oy) > 0.002) dirty = true;
        for (const k of ["z", "x", "y"]) { const tk = "t" + k, d = view[tk] - view[k]; if (Math.abs(d) > 0.002) { view[k] += d * 0.2; dirty = true; } else view[k] = view[tk]; }
        if (sc && sc.fx) dirty = true;
        if (holding && sc) {
          holdP = Math.min(1, holdP + 1 / 150);
          sc.fx.p = holdP;
          const bar = panel.querySelector(".sl-hold i"); if (bar) bar.style.width = holdP * 100 + "%";
          if (holdP >= 1) { holding = false; sc.fx.done = true; ctx.sfx("win"); setTimeout(finish, 500); }
        }
        if (!dirty || !sc) return;
        dirty = false;
        g.setTransform(1, 0, 0, 1, 0, 0);
        g.clearRect(0, 0, cw, ch);
        sc.draw(g, V(), tilt);
      }

      /* ---------- Начало: клиентка ---------- */
      function newClient() {
        client = { name: rnd(NAMES), ava: rnd(AVA), skin: rnd(SKINS), hair: rnd(HAIRC), eye: rnd(EYES), top: rnd(["#ff3df2", "#3de0ff", "#8e44ff", "#3dff9c", "#ffd23d"]), style: rnd(["long", "bob", "curly"]) };
        sc = M0.build(client);
        order = free ? null : M0.order();
        undo = []; step = 0; finished = false; holdP = 0; holding = false;
        rubN0 = countDirt();
        zoomTo(0, 0, 1);
        view.z = 1; view.x = W / 2; view.y = H / 2;
        clientEl.innerHTML = free ? `<span class="sl-ava">🎨</span><div><b>Свободное творчество</b><small>делай как нравится</small></div>`
          : `<span class="sl-ava">${client.ava}</span><div><b>${client.name}</b><small>хочет: ${M0.text(order)}</small></div>`;
        clientEl.classList.remove("done");
        goStep(0);
        ctx.score(data.coins);
        dirty = true;
      }
      function countDirt() {
        if (!sc || !sc.dirt) return 0;
        const t = countDirt.c || (countDirt.c = document.createElement("canvas"));
        t.width = 150; t.height = 200;
        const tg = t.getContext("2d");
        tg.clearRect(0, 0, 150, 200); tg.drawImage(sc.dirt, 0, 0, 150, 200);
        const d = tg.getImageData(0, 0, 150, 200).data;
        let n = 0;
        for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++;
        return n;
      }

      /* ---------- Шаги ---------- */
      function goStep(i) {
        step = i;
        const s = cur();
        if (!s) return finish();
        zoomArm = false;
        if (s.kind !== "paint") zoomTo(0, 0, 1);
        if (s.kind === "paint") { tool = "fill"; pat = s.pats.length ? "solid" : ""; if (s.soft) tool = "brush"; if (s.palette) color = { n: "", c: s.palette[0] }; else if (!colors().includes(color)) color = BASE_COLORS[1]; }
        if (s.kind === "stickers") { tool = "sticker"; sticker = stickersAll()[0]; }
        if (s.kind === "hold") { sc.fx = { kind: s.fx, p: 0 }; holdP = 0; }
        else if (sc.fx && !sc.fx.done) sc.fx = null;
        stepEl.querySelector("b").textContent = `${i + 1}. ${s.t}`;
        stepEl.querySelector("small").textContent = s.h;
        stepEl.querySelector(".sl-dots").innerHTML = M0.steps.map((_, k) => `<i class="${k < i ? "ok" : k === i ? "on" : ""}"></i>`).join("");
        $(".sl-next").textContent = i === M0.steps.length - 1 ? "Готово ✨" : "Дальше ➜";
        $(".sl-zoom").hidden = s.kind !== "paint" && s.kind !== "stickers";
        $(".sl-undo").hidden = !(s.kind === "paint" || s.kind === "stickers");
        drawPanel();
        dirty = true;
      }
      function drawPanel() {
        const s = cur();
        let h = "";
        if (s.kind === "rub") h = `<div class="sl-hint">${s.h}</div><div class="sl-bar"><i style="width:${Math.round(rubDone() * 100)}%"></i></div>`;
        else if (s.kind === "opts") {
          const val = s.key === "shape" ? sc.shape : s.key === "lashes" ? sc.lashes : sc.style;
          h = `<div class="sl-row sl-opts">${s.list.map((k) => `<button type="button" data-opt="${k}" class="${val === k ? "on" : ""}"><span>${s.src[k].ic}</span>${s.src[k].label}</button>`).join("")}</div>`;
        } else if (s.kind === "coat") h = `<div class="sl-hint">${s.h}</div><div class="sl-row"><button type="button" class="sl-chip" data-act="coatAll">🖌️ На все сразу</button></div>`;
        else if (s.kind === "paint") {
          const tools = s.soft ? [["brush", "🖌️ Кисть"], ["erase", "🧽 Стереть"]] : [["fill", "🪣 Заливка"], ["brush", "🖌️ Кисть"], ["erase", "🧽 Стереть"]];
          h += `<div class="sl-row">${tools.map(([k, l]) => `<button type="button" class="sl-chip${tool === k ? " on" : ""}" data-tool="${k}">${l}</button>`).join("")}`;
          if (tool !== "fill") h += [0, 1, 2].map((k) => `<button type="button" class="sl-size${size === k ? " on" : ""}" data-size="${k}"><i style="--d:${6 + k * 6}px"></i></button>`).join("");
          if (s.gloss) h += `<button type="button" class="sl-chip${sc.gloss ? " on" : ""}" data-act="gloss">💧 Блеск</button>`;
          h += `</div>`;
          if (tool === "fill" && s.pats.length) h += `<div class="sl-row sl-scroll">${s.pats.map((k) => `<button type="button" class="sl-chip${pat === k ? " on" : ""}" data-pat="${k}">${PATTERNS[k].ic} ${PATTERNS[k].label}</button>`).join("")}</div>`;
          if (tool !== "erase") {
            const list = s.palette ? s.palette.map((c) => ({ n: "", c })) : colors();
            h += `<div class="sl-row sl-scroll">${list.map((c, k) => `<button type="button" class="sl-sw${c.c === color.c ? " on" : ""}${c.metal ? " metal" : ""}" data-col="${k}" style="--sw:${c.c}" aria-label="${c.n}"></button>`).join("")}`;
            if (!s.palette) h += COLOR_PACKS.filter((p) => !data.packs.includes(p.id)).map((p) => `<button type="button" class="sl-lock" data-buy="${p.id}" style="--sw:${p.list[0].c}">🔒 ${p.name}<small>${p.price} 💰</small></button>`).join("");
            h += `</div>`;
          }
        } else if (s.kind === "stickers") {
          h = `<div class="sl-row"><button type="button" class="sl-chip${tool === "sticker" ? " on" : ""}" data-tool="sticker">➕ Клеить</button><button type="button" class="sl-chip${tool === "unsticker" ? " on" : ""}" data-tool="unsticker">🧽 Убрать</button><button type="button" class="sl-chip${stBig ? " on" : ""}" data-act="big">${stBig ? "🔷 Крупные" : "🔹 Мелкие"}</button></div>
            <div class="sl-row sl-scroll">${stickersAll().map((e) => `<button type="button" class="sl-st${e === sticker ? " on" : ""}" data-st="${e}">${e}</button>`).join("")}${STICKER_PACKS.filter((p) => !data.packs.includes(p.id)).map((p) => `<button type="button" class="sl-lock" data-buy="${p.id}">🔒 ${p.list[0]} ${p.name}<small>${p.price} 💰</small></button>`).join("")}</div>`;
        } else if (s.kind === "hold") h = `<button type="button" class="btn sl-holdbtn">${s.btn}</button><div class="sl-bar sl-hold"><i style="width:${holdP * 100}%"></i></div>`;
        panel.innerHTML = h;
        const hb = panel.querySelector(".sl-holdbtn");
        if (hb) {
          const on = (e) => { e.preventDefault(); if (!finished) holding = true; };
          const off = () => { holding = false; };
          hb.addEventListener("pointerdown", on); hb.addEventListener("pointerup", off); hb.addEventListener("pointerleave", off); hb.addEventListener("pointercancel", off);
          hb.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") holding = true; });
          hb.addEventListener("keyup", off);
        }
      }
      const rubDone = () => (rubN0 ? clamp(1 - countDirt() / rubN0, 0, 1) : 1);

      panel.addEventListener("click", (e) => {
        const b = e.target.closest("button");
        if (!b || !sc) return;
        const s = cur();
        ctx.sfx("tap");
        if (b.dataset.opt) {
          sc.setOpt(s.key, b.dataset.opt);
          if (s.key === "shape") ctx.sfx("move");
          dirty = true;
        } else if (b.dataset.tool) { tool = b.dataset.tool; zoomArm = false; }
        else if (b.dataset.size) size = +b.dataset.size;
        else if (b.dataset.pat) pat = b.dataset.pat;
        else if (b.dataset.col) { const list = s.palette ? s.palette.map((c) => ({ n: "", c })) : colors(); color = list[+b.dataset.col]; if (tool === "erase") tool = s.soft ? "brush" : "fill"; }
        else if (b.dataset.st) { sticker = b.dataset.st; tool = "sticker"; }
        else if (b.dataset.buy) {
          const p = [...COLOR_PACKS, ...STICKER_PACKS].find((x) => x.id === b.dataset.buy);
          if (data.coins >= p.price) { data.coins -= p.price; data.packs.push(p.id); save(); ctx.score(data.coins); ctx.sfx("win"); toast(`Открыто: ${p.name}! 🎉`); }
          else toast(`Нужно ещё ${p.price - data.coins} 💰 — обслужи клиенток`);
        } else if (b.dataset.act === "coatAll") { sc.zones.forEach((z) => { z[s.flag] = true; }); dirty = true; ctx.sfx("clear"); setTimeout(() => { if (cur() === s) goStep(step + 1); }, 500); return; }
        else if (b.dataset.act === "gloss") { sc.gloss = !sc.gloss; dirty = true; }
        else if (b.dataset.act === "big") stBig = !stBig;
        drawPanel();
      });
      $(".sl-next").addEventListener("click", () => { if (!sc || finished) return; ctx.sfx("tap"); if (cur().kind === "hold") { finish(); return; } goStep(step + 1); });
      $(".sl-zoom").addEventListener("click", () => {
        ctx.sfx("tap");
        if (view.tz > 1) { zoomTo(0, 0, 1); zoomArm = false; return; }
        zoomArm = true;
        toast("Нажми, что приблизить 🔍");
      });
      $(".sl-undo").addEventListener("click", () => {
        const u = undo.pop();
        if (!u) { toast("Нечего отменять"); return; }
        ctx.sfx("tap");
        if (u.stickers) sc.stickers = u.stickers;
        else { u.z.g.clearRect(0, 0, u.z.c.width, u.z.c.height); u.z.g.drawImage(u.img, 0, 0); }
        dirty = true;
      });
      const snap = (z) => { const c = document.createElement("canvas"); c.width = z.c.width; c.height = z.c.height; c.getContext("2d").drawImage(z.c, 0, 0); undo.push({ z, img: c }); if (undo.length > 20) undo.shift(); };

      /* ---------- Пальцем по холсту ---------- */
      let drag = null;
      cv.addEventListener("pointerdown", (e) => {
        if (!sc || finished || !ctx.running) return;
        const [x, y] = toScene(e), s = cur();
        try { cv.setPointerCapture(e.pointerId); } catch (er) { /* ничего */ }
        if (zoomArm) { zoomArm = false; zoomTo(x, y, 2.6); ctx.sfx("tap"); return; }
        if (s.kind === "rub") { drag = { kind: "rub", x, y }; rub(x, y, x, y); return; }
        const z = zonesNow().find((zz) => inZone(zz, x, y));
        if (s.kind === "coat") {
          if (z && !z[s.flag]) {
            z[s.flag] = true; ctx.sfx("place"); ctx.vibe(10); dirty = true;
            if (sc.zones.every((q) => q[s.flag])) setTimeout(() => { if (cur() === s) goStep(step + 1); }, 450);
          }
          return;
        }
        if (s.kind === "paint") {
          if (!z) return;
          snap(z);
          if (tool === "fill") { fillPattern(z, pat, color); ctx.sfx("pop"); ctx.vibe(10); dirty = true; return; }
          drag = { kind: "brush", z, x, y };
          stroke(z, x, y, x, y);
          return;
        }
        if (s.kind === "stickers") {
          if (tool === "unsticker") {
            let best = -1, bd = 40;
            sc.stickers.forEach((st, k) => { const d = Math.hypot(st.x - x, st.y - y); if (d < bd) { bd = d; best = k; } });
            if (best >= 0) { undo.push({ stickers: sc.stickers.slice() }); sc.stickers.splice(best, 1); ctx.sfx("pop"); dirty = true; }
            return;
          }
          const small = mode === "manicure" || mode === "pedicure";
          undo.push({ stickers: sc.stickers.slice() });
          sc.stickers = sc.stickers.concat({ e: sticker, x, y, s: (small ? 24 : 36) * (stBig ? 1.6 : 1), r: (Math.random() - 0.5) * 0.5 });
          ctx.sfx("pop"); ctx.vibe(10); dirty = true;
        }
      });
      cv.addEventListener("pointermove", (e) => {
        if (!drag) {
          // Мышка без нажатия — «наклон» для бликов
          if (e.pointerType === "mouse") { lastInput = performance.now(); const r = cv.getBoundingClientRect(); tiltT.x = clamp(((e.clientX - r.left) / r.width - 0.5) * 2, -1, 1); tiltT.y = clamp(((e.clientY - r.top) / r.height - 0.5) * 2, -1, 1); }
          return;
        }
        const [x, y] = toScene(e);
        if (drag.kind === "rub") rub(drag.x, drag.y, x, y);
        else stroke(drag.z, drag.x, drag.y, x, y);
        if (drag) { drag.x = x; drag.y = y; }
      });
      const up = () => { if (drag && drag.kind === "rub") { rubLast = 0; rub(drag.x, drag.y, drag.x, drag.y); } drag = null; };
      cv.addEventListener("pointerup", up);
      cv.addEventListener("pointercancel", up);

      function stroke(z, x0, y0, x1, y1) {
        const s = cur();
        const [a, b] = local(z, x0, y0), [c, d] = local(z, x1, y1);
        const sizes = s.soft ? [14, 22, 32] : z.small ? [2.5, 5, 9] : [6, 12, 22];
        const r = sizes[size];
        onLayer(z, (lg) => {
          if (tool === "erase") lg.globalCompositeOperation = "destination-out";
          if (s.soft && tool !== "erase") {
            const n = Math.max(1, Math.ceil(Math.hypot(c - a, d - b) / (r / 3)));
            for (let k = 0; k <= n; k++) {
              const px = a + ((c - a) * k) / n, py = b + ((d - b) * k) / n;
              const gr = lg.createRadialGradient(px, py, 0, px, py, r);
              gr.addColorStop(0, color.c + "30"); gr.addColorStop(1, color.c + "00");
              lg.fillStyle = gr; lg.beginPath(); lg.arc(px, py, r, 0, 7); lg.fill();
            }
          } else {
            lg.strokeStyle = tool === "erase" ? "#000" : color.c; lg.lineWidth = tool === "erase" ? r * 1.6 : r; lg.lineCap = "round"; lg.lineJoin = "round";
            lg.beginPath(); lg.moveTo(a, b); lg.lineTo(c + 0.01, d); lg.stroke();
          }
        });
        dirty = true;
      }
      function rub(x0, y0, x1, y1) {
        const dg = sc.dirt.getContext("2d");
        dg.save();
        dg.globalCompositeOperation = "destination-out";
        dg.lineCap = "round"; dg.lineWidth = mode === "hair" ? 70 : 46;
        dg.beginPath(); dg.moveTo(x0, y0); dg.lineTo(x1 + 0.01, y1); dg.stroke();
        dg.restore();
        dirty = true;
        const now = performance.now();
        if (now - rubLast > 160) {
          rubLast = now;
          const p = rubDone();
          const bar = panel.querySelector(".sl-bar i"); if (bar) bar.style.width = Math.round(p * 100) + "%";
          if (Math.random() < 0.3) ctx.sfx("move");
          if (p > 0.9 && cur().kind === "rub") {
            sc.dirt.getContext("2d").clearRect(0, 0, W, H);
            drag = null;
            ctx.sfx("clear"); ctx.vibe(20);
            goStep(step + 1);
          }
        }
      }

      /* ---------- Итог ---------- */
      function finish() {
        if (finished) return;
        finished = true; holding = false;
        zoomTo(0, 0, 1);
        if (sc.fx) sc.fx.done = true; else sc.fx = { kind: "none", p: 1, done: true };
        let html, coins = 0;
        if (free) html = `<div class="sl-res"><b>Готово! ✨</b><span>Красота! Сохрани картинку себе.</span></div>`;
        else {
          const j = M0.judge(sc, order);
          const stars = j.r.filter((x) => x[1]).length;
          coins = stars * 6 + (j.bonus ? 4 : 0) + (rubDone() > 0.85 ? 2 : 0);
          data.coins += coins; data.done++; save();
          ctx.score(data.coins);
          const say = ["Не то, что я просила 😕", "Ну… нормально 🙂", "Красиво! 😊", "Обожаю! 😍 Приду ещё!"][stars];
          html = `<div class="sl-res"><b>${"⭐".repeat(stars)}${"☆".repeat(3 - stars)}</b><span>${client.ava} «${say}»</span><span class="sl-check">${j.r.map(([n, ok]) => `${ok ? "✅" : "❌"} ${n}`).join(" · ")}${j.bonus ? " · ✨ бонус" : ""}</span><span>+${coins} 💰</span></div>`;
          if (stars === 3) ctx.confetti && ctx.confetti();
          ctx.sfx(stars >= 2 ? "win" : "over");
        }
        clientEl.classList.add("done");
        stepEl.querySelector("b").textContent = free ? "Готово!" : "Работа готова!";
        stepEl.querySelector("small").textContent = "Наклони телефон — полюбуйся бликами ✨";
        stepEl.querySelector(".sl-dots").innerHTML = "";
        panel.innerHTML = html + `<div class="sl-row sl-end"><button type="button" class="btn" data-end="next">${free ? "Ещё раз 🎨" : "Следующая клиентка ➜"}</button><button type="button" class="btn ghost" data-end="save">💾 Сохранить</button><button type="button" class="btn ghost" data-end="menu">Другой салон</button></div>`;
        $(".sl-next").hidden = true; $(".sl-undo").hidden = true; $(".sl-zoom").hidden = true;
        cv.classList.add("sl-show");
        setTimeout(() => cv.classList.remove("sl-show"), 2200);
        panel.querySelector('[data-end="next"]').addEventListener("click", () => { ctx.sfx("tap"); $(".sl-next").hidden = false; newClient(); });
        panel.querySelector('[data-end="save"]').addEventListener("click", savePic);
        panel.querySelector('[data-end="menu"]').addEventListener("click", () => ctx.intro());
        dirty = true;
      }
      function savePic() {
        const c = document.createElement("canvas");
        c.width = 1200; c.height = 1600;
        sc.draw(c.getContext("2d"), new DOMMatrix().scale(2), { x: -0.3, y: -0.3 }, { clean: true });
        c.toBlob((b) => {
          if (!b) return;
          const a = document.createElement("a");
          a.href = URL.createObjectURL(b);
          a.download = `neon-salon-${mode}.png`;
          document.body.append(a); a.click(); a.remove();
          setTimeout(() => URL.revokeObjectURL(a.href), 4000);
          toast("Картинка сохранена 💾");
        }, "image/png");
      }

      // Наклон телефона → блики
      const onOri = (e) => { if (e.gamma == null) return; lastInput = performance.now(); tiltT.x = clamp(e.gamma / 25, -1, 1); tiltT.y = clamp((e.beta - 45) / 25, -1, 1); };
      addEventListener("deviceorientation", onOri);
      fit();
      loop();
      // Тест-доступ для автопроверок
      cv.__t = { get sc() { return sc; }, toClient(x, y) { const p = V().transformPoint(new DOMPoint(x, y)); const r = cv.getBoundingClientRect(); return [r.left + p.x / dpr, r.top + p.y / dpr]; }, local };

      return {
        start(m) {
          mode = m; M0 = MODES[m];
          ctx.overlay({
            title: `${M0.emoji} ${M0.label}`, text: "Как будем работать?",
            buttons: [
              { label: "👩 Клиентки", sub: "заказы, звёзды и монетки", onClick: () => { free = false; ctx.hide(); newClient(); } },
              { label: "🎨 Свободное творчество", sub: "без заказа — как хочешь", onClick: () => { free = true; ctx.hide(); newClient(); } },
              { label: "Назад", ghost: true, onClick: () => ctx.intro() },
            ],
          });
          sc = null;
          $(".sl-next").hidden = false;
          ctx.score(data.coins);
        },
        pause() { holding = false; },
        resize: fit,
        destroy() { cancelAnimationFrame(raf); removeEventListener("deviceorientation", onOri); },
      };
    },
  });
})();
