// Application installable. Rien n'est mis en cache : les messages restent privés et toujours à jour.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (event) => {
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>LIVE CONNEX</title><body style="font-family:sans-serif;text-align:center;padding:4rem 1rem"><h1 style="color:#cf3a0e">LIVE CONNEX</h1><p>Pas de connexion Internet.</p><button onclick="location.reload()" style="padding:.8rem 1.5rem;border:0;border-radius:999px;background:#cf3a0e;color:#fff">Réessayer</button>',
          { headers: { "Content-Type": "text/html; charset=utf-8" } },
        ),
    ),
  );
});
