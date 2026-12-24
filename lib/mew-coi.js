/*
 * mew-coi.js - cross-origin isolation shim for the Mewgenics web port.
 *
 * The wasm64 runtime is built with pthreads + SharedArrayBuffer, which browsers only allow in a
 * cross-origin isolated context (COOP: same-origin + COEP: require-corp response headers). Local
 * servers such as serve.py send those headers, but plain static hosts (GitHub Pages, jsDelivr,
 * raw GitHub, ...) do not. A static page cannot add response headers, so:
 *
 *  1. If the page is already crossOriginIsolated, do nothing.
 *  2. If it is served from a host that allows us to send the headers - GitHub Pages can be told
 *     to via _headers (Netlify/Cloudflare Pages) or _headers/_worker.js - the headers will be
 *     present and step 1 applies.
 *  3. On GitHub Pages without headers the page itself is not isolated, so create a tiny service
 *     worker (sw.js, shipped next to index.html) that re-serves every same-origin response with
 *     COOP/COEP added, then reload once (a sessionStorage guard prevents reload loops).
 *
 * The page also accepts ?coi=0 to disable this shim (for hosts that already isolate the page).
 */
(function () {
  'use strict';
  var G = window;
  if (G.crossOriginIsolated) return;
  var q = String(G.location.search || '');
  if (/[?&]coi=0\b/.test(q)) return;
  if (!('serviceWorker' in navigator) || !G.isSecureContext) return;
  try {
    if (sessionStorage.getItem('mew-coi-tried') === '1') {
      // One reload already happened and isolation is still off: do not loop.
      console.warn('[mew-coi] page is not cross-origin isolated; SharedArrayBuffer may be unavailable.');
      return;
    }
  } catch (e) {}
  // Load the same page under a URL with ?coi=0 once? No: service worker scope is the directory;
  // register it, then reload so the first navigation is answered with the headers.
  var swUrl = new URL('sw.js', "https://cdn.jsdelivr.net/gh/jamesbutcher39/Mewgenics-Port/").href;
  var reloaded = false;
  function reloadOnce() {
    if (reloaded) return;
    reloaded = true;
    try { sessionStorage.setItem('mew-coi-tried', '1'); } catch (e) {}
    G.location.reload();
  }
  if (navigator.serviceWorker.controller) {
    // Controller is active but isolation is off: this happens on the very first load under it.
    reloadOnce();
    return;
  }
  navigator.serviceWorker.register(swUrl, { scope: new URL('./', "https://cdn.jsdelivr.net/gh/jamesbutcher39/Mewgenics-Port/").pathname }).then(function () {
    return navigator.serviceWorker.ready;
  }).then(function () {
    reloadOnce();
  }).catch(function (e) {
    console.warn('[mew-coi] service worker unavailable: ' + (e && e.message));
  });
  // If another tab already controls this scope (new SW version), reload when it activates.
  navigator.serviceWorker.addEventListener('controllerchange', reloadOnce);
})();
