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
  const newPeer = (id) => (id ? new window.Peer(id, { config: ICE }) : new window.Peer({ config: ICE }));
  const WAIT = 25000; // сколько ждём соединения — через посредника бывает дольше
  const NO_LINK = "Не получилось соединиться: сеть одного из вас не пускает прямое соединение. Попробуйте другую сеть (Wi-Fi ↔ мобильный интернет).";

  let libP = null;
  function loadLib() {
    if (window.Peer) return Promise.resolve();
    if (!libP) {
      libP = new Promise((res, rej) => {
        const tryLoad = (i) => {
          if (i >= LIBS.length) { libP = null; return rej(new Error("lib")); }
          const s = document.createElement("script");
          s.src = LIBS[i];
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
