// Guarda os arquivos do app para abrir sem internet. Busca de livros sempre vai à rede.
const CACHE = "estante-v9";
const SHELL = ["./", "index.html", "style.css?v=10", "app.js?v=10", "vendor/zxing-0.21.3.min.js", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // Rede primeiro (para receber atualizações), cache se estiver sem internet
  e.respondWith(
    // no-cache: sempre confere com o servidor se há versão nova (o GitHub Pages deixa arquivos em cache por 10 min)
    fetch(e.request.url, { cache: "no-cache" }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then(r => r || caches.match("index.html")))
  );
});
