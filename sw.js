/*
 * sw.js - service worker for the Mewgenics web port on static hosts without COOP/COEP headers.
 *
 * It only re-serves same-origin GET/HEAD responses through fetch() and adds the two headers the
 * wasm64 pthread runtime needs:
 *   Cross-Origin-Opener-Policy: same-origin
 *   Cross-Origin-Embedder-Policy: require-corp
 * For cross-origin archive chunks (jsDelivr, ...) the responses are left untouched (fetch CORS
 * mode 'cors' + COEP require-corp works because jsDelivr sends Access-Control-Allow-Origin: *).
 * The worker never caches game content; "refetch after" is handled by the page's own block cache.
 */
const SW_VER = 'mew-coi-v2';
self.addEventListener('install', (e) => { self.skipWaiting(); });
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' && req.method !== 'HEAD') return;
  let url;
  try { url = new URL(req.url); } catch (err) { return; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;
  const sameOrigin = (url.origin === self.location.origin);
  // 19.8 MB archive chunks are immutable: let the browser HTTP cache keep them so a reload or a
  // second worker asking for the same part does not hit the network again. Small files (html/js/
  // manifests) stay no-store so updates are picked up immediately.
  const big = /\.part\d+$/i.test(url.pathname);
  // Let the browser fetch 19.8 MB archive chunks directly (no SW rewriting): parts need no COOP/
  // COEP headers, they are fetched with fetch()/XHR (CORS mode for cross-origin jsDelivr), and
  // bypassing the SW avoids a pointless proxy hop, lets the HTTP cache work normally and keeps
  // transient network errors visible to the retrying fetch code in vfs.js/glue.js.
  if (big) return;
  if (sameOrigin) {
    e.respondWith((async () => {
      try {
        const r = await fetch(req, { credentials: 'same-origin', cache: big ? 'default' : 'no-store' });
        if (!r.ok && r.status !== 206) return r;
        const h = new Headers(r.headers);
        h.set('Cross-Origin-Opener-Policy', 'same-origin');
        h.set('Cross-Origin-Embedder-Policy', 'require-corp');
        h.set('Cross-Origin-Resource-Policy', 'same-origin');
        // Keep Content-Range/Content-Length/Accept-Ranges intact for range requests.
        return new Response(r.body, { status: r.status, statusText: r.statusText, headers: h });
      } catch (err) {
        return new Response('service worker fetch failed: ' + err, { status: 502 });
      }
    })());
  } else {
    // Cross-origin (e.g. jsDelivr chunks): pass through in CORS mode so COEP can validate.
    if (req.mode === 'no-cors') return;
    e.respondWith((async () => {
      try {
        return await fetch(req, { mode: 'cors', credentials: 'omit', cache: big ? 'default' : 'no-store' });
      } catch (err) {
        return fetch(req);
      }
    })());
  }
});
