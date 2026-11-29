// Phase 5 — PWA (Rohit: aakhri phase). Koi bahari package nahi: build ke waqt app ki saari files ki list ke saath
// sw.js (service worker) aur manifest.webmanifest banta hai. Phone par "Install" → icon, poori screen, net band ho tab bhi app khule.
// Firestore / photo / Google ki calls service worker nahi chhoota — unka offline Firestore khud sambhalta hai.
import type { Plugin } from "vite";

export function pwa(): Plugin {
  let live = false;
  return {
    name: "bpmc-pwa",
    apply: "build",
    configResolved(c) {
      live = c.mode === "live";
    },
    generateBundle(_opts, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith(".map")).map((f) => `/${f}`);
      const precache = ["/", "/index.html", "/manifest.webmanifest", "/bpmc-logo-192.png", "/bpmc-logo.png", ...files.filter((f) => f !== "/index.html")];
      const version = `${live ? "live" : "test"}-${Date.now().toString(36)}`;
      this.emitFile({ type: "asset", fileName: "sw.js", source: serviceWorker(version, precache) });
      this.emitFile({
        type: "asset",
        fileName: "manifest.webmanifest",
        source: JSON.stringify(
          {
            name: live ? "BPMC Site" : "BPMC Site (TEST)",
            short_name: live ? "BPMC" : "BPMC TEST",
            description: "B.P. Mishra & Co. — site entries, hisab and daily report",
            start_url: "/",
            scope: "/",
            display: "standalone",
            orientation: "portrait",
            background_color: "#0b2545",
            theme_color: "#0b2545",
            icons: [
              { src: "/bpmc-logo-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
              { src: "/bpmc-logo.png", sizes: "512x512", type: "image/png", purpose: "any" },
            ],
          },
          null,
          2,
        ),
      });
    },
  };
}

function serviceWorker(version: string, precache: string[]): string {
  return `// AUTO-GENERATED (apps/web/pwa.ts) — haath se mat badlo
const CACHE = "bpmc-${version}";
const PRECACHE = ${JSON.stringify(precache)};

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("bpmc-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // Sirf apni site ki files — Firestore, photo server, Google login ko kabhi nahi chhoona
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    // Net ho to naya index.html (naya version turant), na ho to rakha hua
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put("/index.html", copy));
          return res;
        })
        .catch(() => caches.match("/index.html")),
    );
    return;
  }
  // JS / CSS / logo: rakha hua turant (naam mein hash hai, badalta nahi), na ho to net se laao aur rakh lo
  e.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
    ),
  );
});
`;
}
