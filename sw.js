/* Service worker: сайт открывается и игры работают без интернета.
   Страница — сначала из сети (чтобы обновления приходили сразу),
   скрипты/стили/картинки — из кэша (у них в адресе ?v=, новая версия = новый адрес).
   Музыка, Audius и Firebase — всегда напрямую из сети. */
const CACHE = "arcade-v14";
const CORE = [
    "./",
    "index.html",
    "manifest.webmanifest",
    "icons/icon-192.png",
    "icons/icon-512.png",
    "js/vendor/peerjs.min.js?v=1.5.4",
    "css/style.css?v=18",
    "js/core.js?v=15",
    "js/net.js?v=12",
    "js/games/pixelrun.js?v=8",
    "js/games/snake.js?v=8",
    "js/games/mines.js?v=8",
    "js/games/blocks.js?v=8",
    "js/games/g2048.js?v=8",
    "js/games/match3.js?v=8",
    "js/games/fruit.js?v=8",
    "js/games/breakout.js?v=8",
    "js/games/runner.js?v=8",
    "js/games/space.js?v=8",
    "js/games/tower.js?v=8",
    "js/games/stack.js?v=8",
    "js/games/jump.js?v=8",
    "js/games/hockey.js?v=8",
    "js/games/four.js?v=8",
    "js/games/sort.js?v=8",
    "js/games/words.js?v=8",
    "js/games/paint.js?v=8",
    "js/games/ttt.js?v=8",
    "js/games/piano.js?v=9",
    "js/cards.js?v=13",
    "js/games/durak.js?v=9",
    "js/games/raduga.js?v=9",
    "js/games/blackjack.js?v=9",
    "js/board.js?v=1",
    "js/games/chess.js?v=1",
    "js/games/checkers.js?v=1",
    "js/games/nardy.js?v=1",
    "js/games/salon.js?v=1",
    "js/cloud.js?v=6",
    "js/app.js?v=9",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).catch(() => {}));
  self.skipWaiting();
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const r = e.request;
  if (r.method !== "GET") return;
  const u = new URL(r.url);
  // Чужие сайты (Audius, Firebase, брокеры) и аудио — не трогаем
  if (u.origin !== location.origin && !/fonts\.(googleapis|gstatic)\.com$/.test(u.hostname)) return;
  if (r.destination === "audio" || r.headers.has("range") || /\.(mp3|m4a|ogg|wav)$/i.test(u.pathname)) return;

  // Страница: сеть → кэш
  if (r.mode === "navigate") {
    // cache: "no-cache" — всегда сверяемся с сервером, иначе браузер до 10 минут показывает старую версию
    e.respondWith(fetch(r, { cache: "no-cache" }).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put("index.html", copy));
      return res;
    }).catch(() => caches.match("index.html").then((m) => m || caches.match("./"))));
    return;
  }
  // Остальное: кэш → сеть (и кладём в кэш)
  e.respondWith(caches.match(r).then((m) => m || fetch(r).then((res) => {
    if (res.ok || res.type === "opaque") { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(r, copy)); }
    return res;
  })));
});
