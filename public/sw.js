// Service worker da CobbleDex: abre offline e carrega mais rápido na segunda visita.
// - páginas: rede primeiro (sempre a versão nova), cache se estiver sem internet;
// - /assets (arquivos com hash do build): cache primeiro;
// - /data/*.json e /img: cache primeiro (os JSON levam ?v=<build>), meta.json sempre da rede;
// - Supabase e outros domínios: nunca passam por aqui (a Arena é sempre ao vivo).
const PAGES = "cdx-pages-v1", STATIC = "cdx-static-v1", DATA = "cdx-data-v1";
const KEEP = [PAGES, STATIC, DATA];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.addAll(["/", "/manifest.webmanifest", "/assets/img/icon.svg"])).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => !KEEP.includes(k)).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function trim(name, max) {
  const c = await caches.open(name);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - max; i++) await c.delete(keys[i]);
}
async function cacheFirst(req, name, max) {
  const c = await caches.open(name);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok && res.type === "basic") { c.put(req, res.clone()); trim(name, max); }
  return res;
}
async function networkFirst(req) {
  const c = await caches.open(PAGES);
  try {
    const res = await fetch(req);
    if (res.ok) c.put("/", res.clone());
    return res;
  } catch {
    return (await c.match("/")) || Response.error();
  }
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  if (req.mode === "navigate") { e.respondWith(networkFirst(req)); return; }
  const p = url.pathname;
  if (p === "/data/meta.json" || p === "/sw.js") return;
  if (p.startsWith("/data/models/") || p.startsWith("/data/tex/")) return; // modelos 3D: grandes, ficam só no cache HTTP
  if (p.startsWith("/assets/")) { e.respondWith(cacheFirst(req, STATIC, 300)); return; }
  if (p.startsWith("/data/") || p.startsWith("/img/") || p.startsWith("/icons/")) { e.respondWith(cacheFirst(req, DATA, 2500)); }
});
