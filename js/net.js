/* =====================================================================
   СЕТЬ — игра вдвоём по коду комнаты.
   Телефоны соединяются напрямую (WebRTC через библиотеку PeerJS),
   бесплатный сервер PeerJS нужен только чтобы они нашли друг друга.
   Библиотека грузится, только когда выбрали «По сети».
   ===================================================================== */
(() => {
  const LIBS = ["https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js", "https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js"];
  const ABC = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // без похожих O/0 и I/1
  const newCode = () => Array.from({ length: 4 }, () => ABC[(Math.random() * ABC.length) | 0]).join("");
  const peerId = (game, code) => `neon-arcade-${game}-${code}`;

  /* Настройки связи.
     STUN — помогают телефонам узнать свой внешний адрес и соединиться напрямую.
     TURN — посредник: через него идёт игра, если напрямую нельзя (другая страна,
     мобильный интернет, строгий Wi-Fi). Сюда вставляются данные TURN-сервера,
     например: { urls: ["turn:АДРЕС:80", "turn:АДРЕС:443?transport=tcp"], username: "ЛОГИН", credential: "ПАРОЛЬ" } */
  // Посредник Metered (бесплатный тариф, ключ «arcade»; заменить — в кабинете metered.ca → TURN Server → Credentials)
  const T_USER = "bec7271c1b391454ddd9650e", T_PASS = "WhZiS14sG6Gudh4k";
  const TURN = [
    { urls: "stun:stun.relay.metered.ca:80" },
    {
      urls: [
        "turn:global.relay.metered.ca:80",
        "turn:global.relay.metered.ca:80?transport=tcp",
        "turn:global.relay.metered.ca:443",
        "turns:global.relay.metered.ca:443?transport=tcp",
      ],
      username: T_USER,
      credential: T_PASS,
    },
  ];
  const ICE = {
    iceServers: [
      { urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] },
      { urls: "stun:stun.cloudflare.com:3478" },
      ...TURN,
    ],
  };
  const WAIT = 40000; // сколько ждём соединения — с запасным каналом и посредником бывает дольше
  const NO_LINK = "Не получилось соединиться: сеть одного из вас не пускает прямое соединение. Попробуйте другую сеть (Wi-Fi ↔ мобильный интернет).";

  /* ---------- Запасной «сервер знакомства» — публичные MQTT-брокеры ----------
     Сервер PeerJS стоит за Cloudflare, а его в некоторых странах (Россия) режут.
     Поэтому комната регистрируется ещё и на нескольких MQTT-брокерах (разные хостинги).
     Через них игроки только обмениваются «визитками» WebRTC, сама игра идёт напрямую
     или через посредника TURN — как и раньше. */
  const BROKERS = [
    "wss://broker.emqx.io:8084/mqtt",
    "wss://broker.hivemq.com:8884/mqtt",
    "wss://test.mosquitto.org:8081/mqtt",
  ];
  const TOPIC = "neon-arcade-v1/";
  const rnd = () => Math.random().toString(36).slice(2, 10);
  const later = (ms, f) => setTimeout(f, ms);
  const flag = (k) => !!(window.Arcade && Arcade.Net && Arcade.Net[k]); // для проверок: отключить один из каналов

  // Маленький MQTT-клиент поверх WebSocket (MQTT 3.1.1, только QoS 0 — нам хватает)
  const enc = new TextEncoder(), dec = new TextDecoder();
  const mStr = (s) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; };
  const mLen = (n) => { const o = []; do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; o.push(d); } while (n); return o; };
  const mPkt = (h, body) => new Uint8Array([h, ...mLen(body.length), ...body]);
  function mqtt(url, onReady, onFail) {
    const subs = new Map();
    let ws = null, dead = false, ready = false, pid = 1, buf = new Uint8Array(0), ping = 0;
    const c = {
      onLost: null,
      sub(topic, fn) { subs.set(topic, fn); raw(mPkt(0x82, [pid >> 8, pid & 255, ...mStr(topic), 0])); pid = (pid % 60000) + 1; },
      pub(topic, obj) { raw(mPkt(0x30, [...mStr(topic), ...enc.encode(JSON.stringify(obj))])); },
      close() { dead = true; clearTimeout(timer); clearInterval(ping); try { ws.close(); } catch (e) { /* ничего */ } },
    };
    const raw = (b) => { try { if (ws && ws.readyState === 1) ws.send(b); } catch (e) { /* связь пропала */ } };
    const fail = () => {
      if (dead) return;
      c.close();
      if (ready) { if (c.onLost) c.onLost(); } else onFail();
    };
    const timer = later(8000, fail); // брокер молчит — считаем недоступным
    try { ws = new WebSocket(url, ["mqtt"]); } catch (e) { later(0, fail); return c; }
    ws.binaryType = "arraybuffer";
    ws.onopen = () => raw(mPkt(0x10, [...mStr("MQTT"), 4, 2, 0, 60, ...mStr("na-" + rnd())])); // CONNECT, чистая сессия, keepalive 60 с
    ws.onclose = fail;
    ws.onerror = fail;
    ws.onmessage = (ev) => {
      const add = new Uint8Array(ev.data), nb = new Uint8Array(buf.length + add.length);
      nb.set(buf); nb.set(add, buf.length); buf = nb;
      // В одном кадре может быть несколько пакетов — разбираем по очереди
      while (buf.length >= 2) {
        let rem = 0, mul = 1, i = 1, b;
        do { if (i >= buf.length) return; b = buf[i++]; rem += (b & 127) * mul; mul *= 128; } while (b & 128);
        if (buf.length < i + rem) return;
        const head = buf[0], body = buf.subarray(i, i + rem);
        buf = buf.slice(i + rem);
        const type = head >> 4;
        if (type === 2) { // CONNACK
          if (body[1] !== 0) return fail();
          ready = true; clearTimeout(timer);
          ping = setInterval(() => raw(new Uint8Array([0xc0, 0])), 30000);
          onReady(c);
        } else if (type === 3) { // PUBLISH
          const tl = (body[0] << 8) | body[1], topic = dec.decode(body.subarray(2, 2 + tl));
          const off = 2 + tl + ((head >> 1) & 3 ? 2 : 0);
          let m = null;
          try { m = JSON.parse(dec.decode(body.subarray(off))); } catch (e) { /* чужой мусор */ }
          const fn = subs.get(topic);
          if (m && fn) fn(m);
        }
      }
    };
    return c;
  }

  // Ждём, пока WebRTC соберёт свои адреса (не дольше 3 с), — шлём «визитку» одним сообщением
  const gathered = (pc) => new Promise((res) => {
    if (pc.iceGatheringState === "complete") return res();
    const t = later(3000, res);
    pc.addEventListener("icegatheringstatechange", () => { if (pc.iceGatheringState === "complete") { clearTimeout(t); res(); } });
  });

  // Соединение через запасной канал — с теми же методами, что у соединения PeerJS
  function rtcConn(pc, peer) {
    const ev = {};
    const emit = (k, a) => (ev[k] || []).slice().forEach((f) => f(a));
    let dc = null, closed = false;
    const c = {
      peer, open: false,
      on(k, f) { (ev[k] = ev[k] || []).push(f); return c; },
      send(m) { if (dc && dc.readyState === "open") dc.send(JSON.stringify(m)); },
      close() {
        if (closed) return;
        closed = true; c.open = false;
        try { if (dc) dc.close(); pc.close(); } catch (e) { /* ничего */ }
        emit("close");
      },
      attach(ch) {
        dc = ch;
        ch.onopen = () => { if (!closed) { c.open = true; emit("open"); } };
        ch.onmessage = (e) => { let m; try { m = JSON.parse(e.data); } catch (er) { return; } emit("data", m); };
        ch.onclose = () => c.close();
      },
    };
    pc.addEventListener("connectionstatechange", () => { if (pc.connectionState === "failed" || pc.connectionState === "closed") c.close(); });
    return c;
  }

  /* «Двойной» Peer: снаружи выглядит как Peer из PeerJS (on / connect / destroy),
     внутри — PeerJS плюс MQTT-брокеры. Хозяин слушает везде сразу.
     Гость сначала пробует PeerJS, а если там комнаты нет или сервер недоступен — MQTT.
     Пробуем по очереди, чтобы у хозяина не появлялось двух соединений от одного гостя. */
  function newPeer(id) {
    const ev = {};
    const emit = (k, a) => (ev[k] || []).slice().forEach((f) => f(a));
    const me = id || "g-" + rnd();
    let opened = false, destroyed = false, pj = null, pjOk = false, pjDead = true, mqTrying = 0;
    const mq = [], pending = [], conns = new Set(), seen = new Set();
    const hp = {
      id: me,
      get destroyed() { return destroyed; },
      on(k, f) { (ev[k] = ev[k] || []).push(f); return hp; },
      reconnect() { /* переподключение делаем сами */ },
      connect,
      destroy() {
        if (destroyed) return;
        destroyed = true;
        try { if (pj) pj.destroy(); } catch (e) { /* ничего */ }
        mq.forEach((c) => c.close());
        pending.slice().forEach((p) => p.close());
        conns.forEach((c) => c.close());
      },
    };
    const open = () => { if (!opened && !destroyed) { opened = true; emit("open", me); } };
    const check = () => {
      pending.slice().forEach((p) => p.check());
      if (!opened && !destroyed && pjDead && !mq.length && !mqTrying) emit("error", { type: "network" });
    };

    // --- PeerJS ---
    if (window.Peer && !flag("noPeerJs")) {
      try {
        pj = id ? new window.Peer(id, { config: ICE }) : new window.Peer({ config: ICE });
        pjDead = false;
        later(7000, () => { if (!pjOk && !destroyed && !pjDead) { pjDead = true; check(); pending.slice().forEach((p) => p.pjNo()); } }); // сервер молчит — не ждём
        pj.on("open", () => { if (destroyed) return; pjOk = true; pjDead = false; open(); pending.slice().forEach((p) => p.go()); });
        pj.on("connection", (c) => { if (!destroyed) emit("connection", c); });
        pj.on("disconnected", () => { if (!destroyed) try { pj.reconnect(); } catch (e) { /* не вышло */ } });
        pj.on("error", (e) => {
          if (destroyed) return;
          if (e.type === "unavailable-id") return emit("error", e); // код занят — пусть возьмут другой
          if (e.type === "peer-unavailable") { pending.slice().forEach((p) => p.pjNo()); return; }
          if (!pjOk && !pjDead) { pjDead = true; check(); pending.slice().forEach((p) => p.pjNo()); } // сервер PeerJS недоступен
        });
      } catch (e) { pjDead = true; pj = null; }
    }

    // --- MQTT ---
    const onSig = (m) => {
      if (m.t === "offer" && id && m.cid && m.from && !seen.has(m.cid)) { seen.add(m.cid); answer(m); }
      else if (m.t === "answer") pending.slice().forEach((p) => p.answer(m));
    };
    const startBroker = (url) => {
      mqTrying++;
      const c = mqtt(url, () => {
        mqTrying--;
        if (destroyed) return c.close();
        mq.push(c);
        c.sub(TOPIC + me, onSig);
        open();
        pending.slice().forEach((p) => p.go());
      }, () => { mqTrying--; check(); });
      c.onLost = () => {
        const i = mq.indexOf(c);
        if (i >= 0) mq.splice(i, 1);
        if (id) later(3000, () => { if (!destroyed) startBroker(url); }); // хозяин переподключается
      };
    };
    if (window.RTCPeerConnection && window.WebSocket && !flag("noMqtt")) BROKERS.forEach(startBroker);
    later(0, check); // если вообще ничего не запустилось

    // Хозяин: пришла «визитка» гостя — отвечаем своей
    async function answer(m) {
      const pc = new RTCPeerConnection(ICE);
      const conn = rtcConn(pc, m.from);
      conns.add(conn);
      conn.on("close", () => conns.delete(conn));
      pc.ondatachannel = (e) => conn.attach(e.channel);
      try {
        await pc.setRemoteDescription({ type: "offer", sdp: m.sdp });
        await pc.setLocalDescription(await pc.createAnswer());
        await gathered(pc);
        if (destroyed) return conn.close();
        const msg = { t: "answer", cid: m.cid, sdp: pc.localDescription.sdp };
        mq.forEach((c) => c.pub(TOPIC + m.from, msg));
      } catch (e) { return conn.close(); }
      emit("connection", conn);
      later(WAIT, () => { if (!conn.open) conn.close(); }); // гость так и не дошёл
    }

    // Гость: соединение с хозяином
    function connect(target, opts) {
      const hev = {};
      const hemit = (k, a) => (hev[k] || []).slice().forEach((f) => f(a));
      let stage = flag("noPeerJs") ? "mq" : "pj", cur = null, won = null, done = false, pjTimer = 0, mqTimer = 0, answered = false, sent = false, pc = null, offer = null;
      const cid = rnd();
      const h = {
        peer: target,
        get open() { return !!(won && won.open); },
        on(k, f) { (hev[k] = hev[k] || []).push(f); return h; },
        send(m) { if (won) won.send(m); },
        close() { stop(); if (won) won.close(); else if (cur) try { cur.close(); } catch (e) { /* ничего */ } },
      };
      const stop = () => { done = true; clearTimeout(pjTimer); clearTimeout(mqTimer); const i = pending.indexOf(h); if (i >= 0) pending.splice(i, 1); };
      const win = (c) => {
        if (done || won) return;
        won = c; stop();
        c.on("data", (d) => hemit("data", d));
        c.on("close", () => hemit("close"));
        c.on("error", (e) => hemit("error", e));
        hemit("open");
      };
      const toMq = () => {
        if (stage !== "pj" || done) return;
        stage = "mq"; clearTimeout(pjTimer);
        if (cur) { const c = cur; cur = null; try { c.close(); } catch (e) { /* ничего */ } }
        h.go(); h.check();
      };
      h.pjNo = () => { if (stage === "pj") toMq(); };
      h.go = () => {
        if (done || won) return;
        if (stage === "pj") {
          if (pjDead) return toMq();
          if (!pjOk || cur) return;
          const my = (cur = pj.connect(target, opts));
          my.on("open", () => { if (cur === my) win(my); else my.close(); });
          my.on("error", () => { if (cur === my) toMq(); });
          pjTimer = later(12000, toMq); // нашлась, но не соединилась — пробуем другой путь
          return;
        }
        if (stage !== "mq" || !mq.length) return;
        if (!pc) {
          pc = new RTCPeerConnection(ICE);
          const my = (cur = rtcConn(pc, target));
          conns.add(my);
          my.attach(pc.createDataChannel("arcade", { ordered: true }));
          my.on("open", () => win(my));
          pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => gathered(pc)).then(() => {
            if (done) return;
            offer = { t: "offer", cid, from: me, sdp: pc.localDescription.sdp };
            h.go();
          }).catch(() => { if (!done) { stop(); emit("error", { type: "webrtc" }); } });
          return;
        }
        if (!offer || answered) return;
        mq.forEach((c) => c.pub(TOPIC + target, offer)); // на все брокеры — хозяин отсеет повторы
        if (!sent) { sent = true; mqTimer = later(10000, () => { if (!answered) { stage = "none"; h.check(); } }); }
      };
      h.answer = (m) => {
        if (m.cid !== cid || answered || !pc || done) return;
        answered = true; clearTimeout(mqTimer);
        pc.setRemoteDescription({ type: "answer", sdp: m.sdp }).catch(() => { /* ничего */ });
      };
      h.check = () => {
        if (done || won) return;
        // Комнаты нет ни в одном канале (или каналы недоступны)
        if (stage === "none" || (stage === "mq" && !mq.length && !mqTrying)) {
          stop();
          if (cur) cur.close();
          emit("error", { type: "peer-unavailable" });
        }
      };
      pending.push(h);
      later(0, () => h.go());
      return h;
    }

    return hp;
  }

  const LOCAL_LIB = "js/vendor/peerjs.min.js?v=1.5.4"; // своя копия — не зависим от CDN
  let libP = null;
  // Грузит PeerJS. Если не вышло — не страшно: остаётся запасной канал MQTT
  function loadLib() {
    if (window.Peer) return Promise.resolve();
    if (!libP) {
      const all = [LOCAL_LIB, ...LIBS];
      libP = new Promise((res) => {
        const tryLoad = (i) => {
          if (i >= all.length) { libP = null; return res(); }
          const s = document.createElement("script");
          s.src = all[i];
          s.onload = () => res();
          s.onerror = () => { s.remove(); tryLoad(i + 1); };
          document.head.append(s);
        };
        tryLoad(0);
      });
    }
    return libP;
  }

  // Обёртка над соединением: send / onData / onClose / close
  function wrap(peer, conn, role, ownsPeer = true) {
    const dataFns = [], closeFns = [];
    let closed = false;
    const fireClose = () => { if (closed) return; closed = true; closeFns.forEach((f) => f()); if (ownsPeer) try { peer.destroy(); } catch (e) { /* уже закрыт */ } };
    conn.on("data", (m) => dataFns.forEach((f) => f(m)));
    conn.on("close", fireClose);
    conn.on("error", fireClose);
    peer.on("disconnected", () => { try { peer.reconnect(); } catch (e) { /* не вышло */ } });
    // Пинг: если соперник закрыл вкладку, браузер может долго не замечать
    let lastSeen = Date.now();
    dataFns.push(() => { lastSeen = Date.now(); });
    const ping = setInterval(() => {
      if (closed) return clearInterval(ping);
      try { conn.send({ t: "ping" }); } catch (e) { /* ничего */ }
      if (Date.now() - lastSeen > 15000) fireClose();
    }, 4000);
    return {
      role,
      send: (m) => { try { conn.open && conn.send(m); } catch (e) { /* связь пропала */ } },
      onData: (f) => dataFns.push((m) => { if (m && m.t !== "ping") f(m); }),
      onClose: (f) => closeFns.push(f),
      close: () => { closeFns.length = 0; clearInterval(ping); closed = true; try { conn.close(); if (ownsPeer) peer.destroy(); } catch (e) { /* ничего */ } },
    };
  }

  // Показывает окна «создать / войти», возвращает соединение или null (если отменили)
  function connect(ctx, game) {
    return new Promise((resolve) => {
      let peer = null, timer = 0, hostTries = 0;
      const cleanup = () => { clearTimeout(timer); if (peer) { try { peer.destroy(); } catch (e) { /* ничего */ } peer = null; } };
      const cancel = () => { cleanup(); resolve(null); ctx.intro(); };
      const fail = (txt) => {
        cleanup();
        ctx.overlay({ title: "Не получилось 😕", text: txt, buttons: [{ label: "Попробовать снова", onClick: menu }, { label: "Назад", ghost: true, onClick: cancel }] });
      };
      const loading = (txt) => ctx.overlay({ title: "Подключаюсь… 📡", text: txt, buttons: [{ label: "Отмена", ghost: true, onClick: cancel }] });

      function menu() {
        cleanup();
        ctx.overlay({
          title: "Игра по сети 🌐",
          text: "Один создаёт комнату и говорит код другу, второй вводит этот код у себя. Можно с разных телефонов и из разных мест.",
          buttons: [
            { label: "Создать комнату", sub: "я дам код другу", onClick: host },
            { label: "Войти по коду", sub: "друг дал мне код", onClick: joinForm },
            { label: "Назад", ghost: true, onClick: cancel },
          ],
        });
      }

      async function host() {
        loading("Создаю комнату…");
        try { await loadLib(); } catch (e) { return fail("Не загрузилась сетевая библиотека. Проверь интернет."); }
        const code = newCode();
        peer = newPeer(peerId(game, code));
        peer.on("open", () => {
          ctx.overlay({
            title: "Комната создана",
            html: `<p class="net-code">${code}</p><p class="net-wait">Скажи этот код другу.<br>Ждём, пока он подключится…</p>`,
            buttons: [{ label: "Отмена", ghost: true, onClick: cancel }],
          });
        });
        peer.on("connection", (conn) => {
          conn.on("open", () => {
            const p = peer;
            peer = null; // теперь им управляет соединение
            resolve(wrap(p, conn, "host"));
          });
        });
        peer.on("error", (e) => {
          if (e.type === "unavailable-id") { cleanup(); host(); } // код занят — берём другой
          else if (peer && hostTries++ < 2) { cleanup(); setTimeout(host, 1000); } // сервер моргнул — пробуем ещё
          else if (peer) fail("Сервер связи не отвечает. Попробуй ещё раз через минуту.");
        });
      }

      function joinForm() {
        cleanup();
        ctx.overlay({
          title: "Введи код комнаты",
          html: `<input class="net-input" maxlength="4" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="КОД">`,
          buttons: [
            { label: "Войти", onClick: () => join(document.querySelector(".net-input").value) },
            { label: "Назад", ghost: true, onClick: menu },
          ],
        });
        const inp = document.querySelector(".net-input");
        inp.addEventListener("input", () => { inp.value = inp.value.toUpperCase().replace(/[^A-Z0-9]/g, ""); });
        inp.addEventListener("keydown", (e) => { if (e.key === "Enter") join(inp.value); });
        setTimeout(() => inp.focus(), 50);
      }

      async function join(raw) {
        const code = (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
        if (code.length !== 4) return;
        loading("Ищу комнату " + code + "…");
        try { await loadLib(); } catch (e) { return fail("Не загрузилась сетевая библиотека. Проверь интернет."); }
        peer = newPeer();
        peer.on("open", () => {
          const conn = peer.connect(peerId(game, code), { reliable: true, serialization: "json" });
          conn.on("open", () => {
            clearTimeout(timer);
            const p = peer;
            peer = null;
            resolve(wrap(p, conn, "guest"));
          });
          timer = setTimeout(() => fail(`Комната ${code} нашлась, но соединиться не вышло. ${NO_LINK}`), WAIT);
        });
        peer.on("error", (e) => {
          if (!peer) return;
          if (e.type === "peer-unavailable") fail(`Комнаты ${code} нет. Проверь код — может, друг ещё не создал её.`);
          else fail("Сервер связи не отвечает. Попробуй ещё раз через минуту.");
        });
      }

      menu();
    });
  }

  Arcade.Net = { connect, lib: loadLib, peerId, wrap, newPeer, WAIT, NO_LINK, ICE };
})();
