// Runs inside the service worker. On 2026-12-23 an update taken mid-rollout saved the home page in place of the app's
// code, which left a white screen. If the saved app is broken like that, do not wait for a tap: switch and reload.
// Looks only at saved files from before that fix (the old cache name). Later ones are checked against their hashes.
let broken = false;
const isBroken = async () => {
  for (const name of (await caches.keys()).filter((n) => n.startsWith('workbox-precache-'))) {
    const cache = await caches.open(name);
    const page = await cache.match('/index.html', { ignoreSearch: true });
    if (!page) continue;
    for (const [, file] of (await page.text()).matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)) {
      const saved = await cache.match(file);
      if (!saved || (saved.headers.get('content-type') ?? '').includes('text/html')) return true;
    }
  }
  return false;
};
const check = isBroken().catch(() => false); // before the new files are saved
self.addEventListener('install', (e) => e.waitUntil(check.then((b) => { broken = b; if (b) return self.skipWaiting(); })));
self.addEventListener('activate', (e) => {
  if (broken) e.waitUntil(self.clients.matchAll({ type: 'window' }).then((all) => { for (const c of all) c.navigate(c.url).catch(() => {}); }));
});
