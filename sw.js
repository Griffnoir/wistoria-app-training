const CACHE_NAME = "wistoria-training-v14";
const APP_SHELL = [
  "./",
  "./js/nav.js",
  "./css/nav.css",
  "./css/unify.css",
  "./css/app.css",
  "./js/main.js",
  "./css/theme.css",
  "./js/ondoc.js",
  "./activity.html",
  "./assets/icons/icon.svg",
  "./assets/images/martial-flow.svg",
  "./assets/images/stretch-hips.svg",
  "./assets/images/stretch-split.svg",
  "./assets/leaflet/images/marker-icon-2x.png",
  "./assets/leaflet/images/marker-icon.png",
  "./assets/leaflet/images/marker-shadow.png",
  "./assets/leaflet/leaflet.css",
  "./assets/leaflet/leaflet.js",
  "./assets/leaflet/marker-icon-2x.png",
  "./assets/leaflet/marker-icon.png",
  "./assets/leaflet/marker-shadow.png",
  "./calendar.html",
  "./css/activity.css",
  "./css/animations.css",
  "./css/dashboard.css",
  "./css/manual.css",
  "./css/music.css",
  "./css/responsive.css",
  "./css/run.css",
  "./css/style.css",
  "./css/workout.css",
  "./dashboard.html",
  "./index.html",
  "./js/activity.js",
  "./js/animation.js",
  "./js/app.js",
  "./js/calendar.js",
  "./js/escape.js",
  "./js/manual.js",
  "./js/music.js",
  "./js/notifications.js",
  "./js/run.js",
  "./js/sound.js",
  "./js/statistics.js",
  "./js/storage.js",
  "./js/timer.js",
  "./js/vendor/chart.umd.min.js",
  "./js/workout.js",
  "./manifest.json",
  "./manual.html",
  "./music.html",
  "./privacy.html",
  "./session.html",
  "./settings.html",
  "./statistics.html",
  "./workout.html",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/maskable-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL)));
});
self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Réseau d'abord, cache si hors ligne. Les services tiers ne sont jamais mis en cache.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET" || new URL(request.url).origin !== location.origin) return;
  event.respondWith(
    fetch(request).then((response) => {
      if (response.status === 200) {
        const clone = response.clone();
        event.waitUntil(caches.open(CACHE_NAME).then((c) => c.put(request, clone)));
      }
      return response;
    }).catch(async () =>
      (await caches.match(request, { ignoreSearch: true })) ||
      (request.mode === "navigate" ? caches.match("./index.html") : Response.error()))
  );
});
self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
});
