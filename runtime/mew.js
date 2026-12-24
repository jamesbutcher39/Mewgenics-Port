// This code implements the `-sMODULARIZE` settings by taking the generated
// JS program code (INNER_JS_CODE) and wrapping it in a factory function.

// Single threaded MINIMAL_RUNTIME programs do not need access to
// document.currentScript, so a simple export declaration is enough.
var MEWGENICS_MODULE_FACTORY = (() => {
  // When MODULARIZE this JS may be executed later,
  // after document.currentScript is gone, so we save it.
  // In EXPORT_ES6 mode we can just use 'import.meta.url'.
  var _scriptName = globalThis.document?.currentScript?.src;
  return async function(moduleArg = {}) {
    var Module = moduleArg;
// include: shell.js
// include: minimum_runtime_check.js
(function() {
  // "30.0.0" -> 300000
  function humanReadableVersionToPacked(str) {
    str = str.split('-')[0]; // Remove any trailing part from e.g. "12.53.3-alpha"
    let vers = str.split('.').slice(0, 3);
    while(vers.length < 3) vers.push('00');
    vers = vers.map((n, i, arr) => n.padStart(2, '0'));
    return vers.join('');
  }
  // 300000 -> "30.0.0"
  const packedVersionToHumanReadable = n => [n / 10_000 | 0, (n / 100 | 0) % 100, n % 100].join('.');

  const TARGET_NOT_SUPPORTED = 2147483647;

  // Note: We use a typeof check here instead of optional chaining using
  // globalThis because older browsers might not have globalThis defined.

  // We skip the node version checking when running on Bun/Deno since the node
  // version they report doesn't seem to be useful.
  if (typeof process !== 'undefined' && !process.versions?.bun && typeof Deno === "undefined") {
    const currentNodeVersion = process.versions?.node ? humanReadableVersionToPacked(process.versions.node) : TARGET_NOT_SUPPORTED;
    if (currentNodeVersion < 240000) {
      throw new Error(`This emscripten-generated code requires node v${ packedVersionToHumanReadable(240000) } (detected v${packedVersionToHumanReadable(currentNodeVersion)})`);
    }
  }

  const userAgent = typeof navigator !== 'undefined' && navigator.userAgent;
  if (!userAgent) {
    return;
  }

  const currentSafariVersion = userAgent.includes("Safari/") && !userAgent.includes("Chrome/") && userAgent.match(/Version\/(\d+\.?\d*\.?\d*)/) ? humanReadableVersionToPacked(userAgent.match(/Version\/(\d+\.?\d*\.?\d*)/)[1]) : TARGET_NOT_SUPPORTED;
  if (currentSafariVersion < TARGET_NOT_SUPPORTED) {
    throw new Error(`This page was compiled without support for Safari browser. Pass -sMIN_SAFARI_VERSION=${currentSafariVersion} or lower to enable support for this browser.`);
  }
  if (currentSafariVersion < 2147483647) {
    throw new Error(`This emscripten-generated code requires Safari v${ packedVersionToHumanReadable(2147483647) } (detected v${currentSafariVersion})`);
  }

  const currentFirefoxVersion = userAgent.match(/Firefox\/(\d+(?:\.\d+)?)/) ? parseFloat(userAgent.match(/Firefox\/(\d+(?:\.\d+)?)/)[1]) : TARGET_NOT_SUPPORTED;
  if (currentFirefoxVersion < 153) {
    throw new Error(`This emscripten-generated code requires Firefox v153 (detected v${currentFirefoxVersion})`);
  }

  const currentChromeVersion = userAgent.match(/Chrome\/(\d+(?:\.\d+)?)/) ? parseFloat(userAgent.match(/Chrome\/(\d+(?:\.\d+)?)/)[1]) : TARGET_NOT_SUPPORTED;
  if (currentChromeVersion < 137) {
    throw new Error(`This emscripten-generated code requires Chrome v137 (detected v${currentChromeVersion})`);
  }
})();

// end include: minimum_runtime_check.js
// The Module object: Our interface to the outside world. We import
// and export values on it. There are various ways Module can be used:
// 1. Not defined. We create it here
// 2. A function parameter, function(moduleArg) => Promise<Module>
// 3. pre-run appended it, var Module = {}; ..generated code..
// 4. External script tag defines var Module.
// We need to check if Module already exists (e.g. case 3 above).
// Substitution will be replaced with actual code on later stage of the build,
// this way Closure Compiler will not mangle it (e.g. case 4. above).
// Note that if you want to run closure, and also to use Module
// after the generated code, you will need to define   var Module = {};
// before the code. Then that object will be used in the code, and you
// can continue to use Module afterwards as well.

// Determine the runtime environment we are in. You can customize this by
// setting the ENVIRONMENT setting at compile time.

// Attempt to auto-detect the environment
var ENVIRONMENT_IS_WEB = !!globalThis.window;
var ENVIRONMENT_IS_WORKER = !!globalThis.WorkerGlobalScope;
// N.b. Electron.js environment is simultaneously a NODE-environment, but
// also a web environment.
var ENVIRONMENT_IS_NODE = globalThis.process?.versions?.node && globalThis.process?.type != 'renderer';
var ENVIRONMENT_IS_SHELL = !ENVIRONMENT_IS_WEB && !ENVIRONMENT_IS_NODE && !ENVIRONMENT_IS_WORKER;

// Three configurations we can be running in:
// 1) We could be the application main() thread running in the main JS UI thread. (ENVIRONMENT_IS_WORKER == false and ENVIRONMENT_IS_PTHREAD == false)
// 2) We could be the application main() running directly in a worker. (ENVIRONMENT_IS_WORKER == true, ENVIRONMENT_IS_PTHREAD == false)
// 3) We could be an application pthread running in a worker. (ENVIRONMENT_IS_WORKER == true and ENVIRONMENT_IS_PTHREAD == true)

// The way we signal to a worker that it is hosting a pthread is to construct
// it with a specific name.
var ENVIRONMENT_IS_PTHREAD = ENVIRONMENT_IS_WORKER && globalThis.name?.startsWith('em-pthread')

if (ENVIRONMENT_IS_PTHREAD) {
  assert(!globalThis.moduleLoaded, 'module should only be loaded once on each pthread worker');
  globalThis.moduleLoaded = true;
}

if (ENVIRONMENT_IS_NODE) {

  var worker_threads = require('node:worker_threads');
  globalThis.Worker = worker_threads.Worker;
  ENVIRONMENT_IS_WORKER = !worker_threads.isMainThread;
  // Under node we set `workerData` to `em-pthread` to signal that the worker
  // is hosting a pthread.
  ENVIRONMENT_IS_PTHREAD = ENVIRONMENT_IS_WORKER && worker_threads.workerData == 'em-pthread'
}

// --pre-jses are emitted after the Module integration code, so that they can
// refer to Module (if they choose; they can also define Module)
// include: A:\WebPorts\Mewgenics Web Port\web\lib\vfs.js
/*
 * vfs.js - read-only virtual filesystem view of the game install dir for the Mewgenics web port.
 *
 * The guest (the recompiled Mewgenics.exe) sees its install directory as /game. Its installer
 * files are NEVER copied into the web port: the page reads them from the user's own game
 * folder over HTTP (web/serve.py):
 *
 *   /game/resources.gpak             served with HTTP Range support; the guest reads it
 *                                    through Range requests (only the byte ranges it asks for)
 *   /game/resources.gpak.index.json  archive table (name -> offset, size) built by serve.py
 *   /game/<other file>               any other file of the install folder (loose files)
 *
 * Reads are served from an aligned block cache: the guest reads big archive members through
 * 4 KB buffered reads, so a plain per-request Range fetch would be one HTTP round trip per
 * 4 KB. Instead every miss fetches a large aligned block (read-ahead), and later reads inside
 * that block come from memory. The cache is bounded (LRU over blocks).
 *
 * Saves and settings are normal Emscripten MEMFS/IDBFS files and never reach this bridge.
 */
(function (G) {
  'use strict';
  if (G.mewVfs) return;

  // ------------------------------------------------------------------ shared gpak cache (SAB)
  // The page creates a SharedArrayBuffer cache (window.mewLoad.createPartCache) and hands it to
  // vfs.js here and, via postMessage ({__mewSpc: sab}), to every pthread worker running this module.
  // Nothing is prefetched: a unit is fetched the first time the guest reads bytes from it.
  // Hosts with HTTP Range support get 2 MiB archive blocks fetched with Range requests (only the
  // requested slice of a .partNNN file is downloaded); plain static hosts without Range support get
  // whole 19.8 MB parts. Both modes share the same slot cache between the page and all workers.
  // Layout (Int32 words, mirrored in web/index.html createPartCache):
  //   [0] magic 0x4d435053  [1] mode (0 part slots, 1 block slots)  [2] slots  [3] hdrBytes
  //   [4] slotSize  [5] maskBase  [6] maskWords  [7] seq  [8] claimLock  [9] nParts
  //   [10] nUnits  [11] blockSize  [12] storeSize lo  [13] storeSize hi  [14] dlBytes (monotonic diagnostics)
  //   slot table at word 24: key, state(0 free,1 loading,2 ready,3 evicting), refs, stamp
  //   monotonic done mask at maskBase (one bit per unit: part index or block index)
  //   per-slot in-flight needed-byte counter after the mask
  const SPC = { MAGIC: 0x4d435053, SEQ: 7, LOCK: 8, SLOTB: 24, SW: 4,
                HDR_MODE: 1, HDR_SLOTS: 2, HDR_HDRB: 3, HDR_SLOTSZ: 4, HDR_MASKB: 5, HDR_MASKW: 6,
                HDR_NPARTS: 9, HDR_NUNITS: 10, HDR_BLOCKSZ: 11, HDR_STORESZ_LO: 12, HDR_STORESZ_HI: 13, HDR_DLB: 14 };
  let gSpc = null;          // attached shared cache descriptor
  let spcParts = null;      // page side: [{url, offset, size}]

  if (typeof importScripts === 'function' && typeof window === 'undefined') {
    try {
      self.addEventListener('message', function (ev) {
        const d = ev.data;
        if (d && d.__mewSpc && !gSpc) { try { attachSpc(d.__mewSpc); } catch (e) {} }
      });
    } catch (e) {}
  }

  function mkCfg() {
    let base = null;
    try { base = new URL('.', G.location.href).href; } catch (e) { base = ''; }
    let u = null;
    try { u = new URL('../game/', base.replace(/lib\/$/, '')).href; } catch (e) { u = '../game/'; }
    // page: the config (window.MEWGENICS_WEB_CONFIG) is set by index.html before mew.js loads;
    // worker (mew.js itself is the worker script, location = .../web/mew.js): defaults.
    const c = (G.MEWGENICS_WEB_CONFIG || {});
    return {
      gpakUrl: c.gpakUrl || new URL('../game/resources.gpak', base).href,
      gameDir: c.gameDir || new URL('../game', base).href,
      exeUrl: c.exeUrl || new URL('../exe/Mewgenics.exe', base).href,
      saveRoot: c.saveRoot || '/user',
    };
  }
  let cfg = null;
  function getCfg() { if (!cfg) cfg = mkCfg(); return cfg; }

  function resolveUrl(u) { try { return new URL(u, G.location.href).href; } catch (e) { return u; } }
  // Optional explicit URLs from the page config (cross-origin static hosting: e.g. the page lives
  // on GitHub Pages and the large archive on jsDelivr; workers also need absolute URLs because
  // their location may be a blob: URL).
  function indexUrl() {
    const c = getCfg();
    if (c.gpakIndexUrl) { try { return new URL(c.gpakIndexUrl, G.location.href).href; } catch (e) { return c.gpakIndexUrl; } }
    return resolveUrl(c.gpakUrl) + '.index.json';
  }
  function manifestUrl() {
    const c = getCfg();
    if (c.gpakManifestUrl) { try { return new URL(c.gpakManifestUrl, G.location.href).href; } catch (e) { return c.gpakManifestUrl; } }
    return resolveUrl(c.gpakUrl) + '.manifest.json';
  }
  function gameDirUrl() {
    const c = getCfg();
    if (c.gameDirUrl) { try { return new URL(c.gameDirUrl, G.location.href).href; } catch (e) { return c.gameDirUrl; } }
    return resolveUrl(c.gameDir);
  }

  const gpak = { size: 0, tableEnd: 0, files: new Map(), byLower: new Map(), payloadEnd: 0, audio: null };
  // gpak read traffic per file (disabled unless profStart() / profiling build is enabled)
  const PROF = { on: false, files: new Map(), nread: 0, total: 0, last: 0, dumps: 0 };
  function profAdd(rel, len) {
    PROF.nread++; PROF.total += len;
    const e = PROF.files.get(rel);
    if (e) { e.bytes += len; e.n++; } else PROF.files.set(rel, { bytes: len, n: 1 });
  }
  function profDump() {
    const arr = Array.from(PROF.files.entries()).sort((a, b) => b[1].bytes - a[1].bytes);
    let SWF = 0, AUD = 0;
    for (const [k, v] of arr) { if (/\.swf$/i.test(k)) SWF += v.bytes; else if (/^audio\//i.test(k)) AUD += v.bytes; }
    wlog('PROF total MB ' + (PROF.total / 1048576).toFixed(1) + ' uniq ' + arr.length + ' reads ' + PROF.nread + ' swf MB ' + (SWF / 1048576).toFixed(1) + ' audio MB ' + (AUD / 1048576).toFixed(1));
    for (let i = 0; i < Math.min(50, arr.length); i++)
      wlog('PROF ' + (arr[i][1].bytes / 1048576).toFixed(1) + ' MB n=' + arr[i][1].n + ' ' + arr[i][0]);
    PROF.files.clear();
  }
  let tablePromise = null;
  let gamedir = '/game';
  const looseCache = new Map();

  // ------------------------------------------------------------------ block cache
  const BLOCK = 1 << 21;                    // 2 MiB aligned read-ahead blocks
  const CACHE_BUDGET = 192 << 20;           // max bytes of cached gpak blocks
  const cache = new Map();                  // blockIndex -> { buf: Uint8Array|null, size, pending }
  let cacheBytes = 0;

  function cacheEvict() {
    if (cacheBytes <= CACHE_BUDGET) return;
    for (const [k, e] of cache) {
      if (cacheBytes <= CACHE_BUDGET * 0.75) break;
      if (e.buf && !e.pending) { cacheBytes -= e.buf.length; cache.delete(k); }
    }
  }

  async function fetchRange(url, start, end) {
    const ps = await ensureParts();
    if (ps && ps.length) {
      const out = new Uint8Array(end - start + 1);
      let done = 0;
      const useSpc = !!(gSpc && !gSpc.bad && spcUsable(ps));
      if (useSpc) {
        if (!spcParts) spcParts = ps.map(p => ({ url: p.name, offset: p.offset, size: p.size }));
        if (gSpc.mode === 1) {
          let cur = start;
          while (cur <= end) {
            const bi = Math.floor(cur / gSpc.blockSize);
            const bo = cur - bi * gSpc.blockSize;
            const blen = Math.min(gSpc.blockSize, gSpc.storeSize - bi * gSpc.blockSize);
            const take = Math.min(end - cur + 1, blen - bo);
            const b = await spcReadRangeAsync(bi, bo, take);
            out.set(b, cur - start);
            done += take;
            cur += take;
          }
        } else {
          for (let pi = 0; pi < ps.length; pi++) {
            const p = ps[pi];
            const lo = Math.max(start, p.offset), hi = Math.min(end + 1, p.offset + p.size);
            if (hi <= lo) continue;
            const b = await spcReadRangeAsync(pi, lo - p.offset, hi - lo);
            out.set(b, lo - start);
            done += hi - lo;
          }
        }
        if (done !== out.length) throw new Error('short chunked range');
        return out;
      }
      for (const p of ps) {
        const pEnd = p.offset + p.size;
        const lo = Math.max(start, p.offset), hi = Math.min(end + 1, pEnd);
        if (hi <= lo) continue;
        const partUrl = new URL(p.name, url).href;
        const r = await fetch(partUrl, { headers: { Range: 'bytes=' + (lo - p.offset) + '-' + (hi - p.offset - 1) } });
        if (!r.ok && r.status !== 206) throw new Error('range fetch ' + partUrl + ' ' + r.status);
        let buf = new Uint8Array(await r.arrayBuffer());
        if (r.status === 200) {
          if (buf.length < p.size) throw new Error('short part ' + partUrl + ' ' + buf.length + ' < ' + p.size);
          buf = buf.subarray(lo - p.offset, hi - p.offset);
        }
        out.set(buf.subarray(0, hi - lo), lo - start);
        done += hi - lo;
      }
      if (done !== out.length) throw new Error('short chunked range');
      return out;
    }
    const r = await fetch(url, { headers: { Range: 'bytes=' + start + '-' + end } });
    if (!r.ok && r.status !== 206) throw new Error('range fetch ' + url + ' ' + r.status);
    return new Uint8Array(await r.arrayBuffer());
  }

  function getBlock(bi, fileSize) {
    let e = cache.get(bi);
    if (e && e.buf) {
      // refresh LRU position
      cache.delete(bi); cache.set(bi, e);
      return Promise.resolve(e.buf);
    }
    if (e && e.pend) return e.pend;
    const start = bi * BLOCK;
    const end = Math.min(start + BLOCK, fileSize) - 1;
    e = e || { buf: null, pend: null };
    cache.set(bi, e);
    e.pend = (async () => {
      try {
        const buf = await (async () => {
          const ps = await ensureParts();
          if (ps && ps.length) return fetchRange(resolveUrl(getCfg().gpakUrl), start, end);
          return fetchRange(resolveUrl(getCfg().gpakUrl), start, end);
        })();
        if (buf.length === 0) throw new Error('empty block');
        e.buf = buf; cacheBytes += buf.length; cacheEvict();
      } finally { e.pend = null; }
      return e.buf;
    })();
    return e.pend;
  }

  async function readGpak(off, len, fileSize) {
    const out = new Uint8Array(len);
    let done = 0;
    while (done < len) {
      const cur = off + done;
      const bi = Math.floor(cur / BLOCK);
      const bo = cur - bi * BLOCK;
      const buf = await getBlock(bi, fileSize);
      const take = Math.min(len - done, buf.length - bo);
      if (take <= 0) throw new Error('short block');
      out.set(buf.subarray(bo, bo + take), done);
      done += take;
    }
    return out;
  }

  // ------------------------------------------------------------------ gpak index
  function parseTable(u8) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    const count = dv.getUint32(0, true);
    let p = 4;
    const dec = new TextDecoder();
    const files = [];
    for (let i = 0; i < count; i++) {
      if (p + 2 > u8.length) throw new Error('gpak table truncated');
      const nl = dv.getUint16(p, true); p += 2;
      if (p + nl + 4 > u8.length) throw new Error('gpak table truncated');
      const name = dec.decode(u8.subarray(p, p + nl)); p += nl;
      const size = dv.getUint32(p, true); p += 4;
      files.push([name, size]);
    }
    gpak.tableEnd = p;
    return files;
  }
  // Index entry forms:
  //   [name, off, size]                     original logical layout (off == stored offset)
  //   [name, origOff, origSize, storeOff, storeSize]  compressed archive: the guest sees the
  //                                         original table (logical offsets/sizes), the stored
  //                                         bytes live elsewhere (audio re-encoded, or all packed)
  function applyIndex(files, tableEnd, indexSize, audioMap, storeSize) {
    gpak.files.clear(); gpak.byLower.clear(); gpak.byOff = null;
    let off = tableEnd;
    let stored = !!audioMap || files.length > 0 && files[0].length >= 5;
    gpak.store = stored;
    for (const ent of files) {
      const name = ent[0];
      let e;
      if (ent.length >= 5) {
        e = { name, off: ent[1], size: ent[2], soff: ent[3], ssize: ent[4] };
      } else if (ent.length >= 3) {
        e = { name, off: ent[1], size: ent[2], soff: ent[1], ssize: ent[2] };
      } else {
        e = { name, off, size: ent[1], soff: off, ssize: ent[1] };
        off = e.off + e.size;
      }
      gpak.files.set(name, e);
      gpak.byLower.set(name.toLowerCase(), e);
    }
    gpak.tableEnd = tableEnd;
    gpak.payloadEnd = files.length ? gpak.files.get(files[files.length - 1][0]).off + gpak.files.get(files[files.length - 1][0]).size : tableEnd;
    if (indexSize) gpak.size = indexSize; else if (!gpak.size) gpak.size = gpak.payloadEnd;
    gpak.storeSize = storeSize || indexSize || gpak.size;
    if (audioMap) gpak.audio = audioMap;
  }
  function lookup(rel) {
    if (gpak.files.has(rel)) return gpak.files.get(rel);
    return gpak.byLower.get(rel.toLowerCase()) || null;
  }

  function ensureGpak() {
    if (tablePromise) return tablePromise;
    const url = resolveUrl(getCfg().gpakUrl);
    tablePromise = (async () => {
      try {
        const r = await fetch(indexUrl());
        if (r.ok) {
          const j = await r.json();
          if (j && j.files && j.files.length) {
            applyIndex(j.files, j.tableEnd, j.size, j.audio || null, j.storeSize);
            gpak.size = j.size;
            return gpak;
          }
        }
      } catch (e) {
        console.warn('mewVfs: gpak index unavailable: ' + (e && e.message));
      }
      // Chunked archive without an index JSON: read the name/size table through the manifest parts.
      try {
        const ps = await ensureParts();
        if (ps && ps.length) {
          const head = await fetchRange(url, 0, Math.min(ps[ps.length - 1].offset + ps[ps.length - 1].size, 8 << 20) - 1);
          const files = parseTable(head);
          let total = ps[ps.length - 1].offset + ps[ps.length - 1].size;
          applyIndex(files, gpak.tableEnd, total);
          gpak.size = total;
          return gpak;
        }
      } catch (e) {
        console.warn('mewVfs: gpak manifest table unavailable: ' + (e && e.message));
      }
      try {
        // Fallback: read the archive header (count + name/size table) with one Range request.
        const head = await fetchRange(url, 0, (1 << 20) - 1);
        const count = new DataView(head.buffer, head.byteOffset, 4).getUint32(0, true);
        const need = 4 + count * (2 + 4) + count * 64;
        let u8 = head;
        if (head.length < need) u8 = await fetchRange(url, 0, need - 1);
        const files = parseTable(u8);
        applyIndex(files, gpak.tableEnd, 0);
        const hr = await fetch(url, { headers: { Range: 'bytes=0-0' } });
        const cr = hr.headers.get('Content-Range');
        if (cr) { const m = /\/(\d+)$/.exec(cr); if (m) gpak.size = Number(m[1]); }
      } catch (e) {
        console.warn('mewVfs: gpak table unavailable: ' + (e && e.message));
      }
      return gpak;
    })();
    return tablePromise;
  }

  function stripGamedir(p) {
    if (p === gamedir) return '';
    if (p.startsWith(gamedir + '/')) return p.slice(gamedir.length + 1);
    return null;
  }
  function encPath(rel) { return rel.split('/').map(encodeURIComponent).join('/'); }

  // ------------------------------------------------------------------ chunked archive (jsDelivr 20MB limit)
  let _parts = null, _partsPromise = null;
  function ensureParts() {
    if (_partsPromise) return _partsPromise;
    _partsPromise = (async () => {
      for (const mu of [manifestUrl(), resolveUrl(gameDirUrl().replace(/\/$/, '') + '/manifest.json')]) {
        try {
          const r = await fetch(mu);
          if (!r.ok) continue;
          const j = await r.json();
          const base = resolveUrl(getCfg().gpakUrl);
          for (const f of (j.files || [])) {
            if (/(^|\/)resources\.gpak$/i.test(f.path)) {
              _parts = (f.chunks || []).map(ch => ({ name: new URL(ch.name, base).href, offset: ch.offset, size: ch.size }));
              _parts.sort((a, b) => a.offset - b.offset);
              return _parts;
            }
          }
          if (j.chunks) {
            _parts = j.chunks.map(ch => ({ name: new URL(ch.name, base).href, offset: ch.offset, size: ch.size }));
            _parts.sort((a, b) => a.offset - b.offset);
            return _parts;
          }
        } catch (e) { /* try the next location / single file */ }
      }
      return null;
    })();
    return _partsPromise;
  }

  // ------------------------------------------------------------------ worker-synchronous access
  // The guest's file-loader pthreads run in Worker scopes. Synchronous XMLHttpRequest is allowed
  // there, so they read the archive directly with a private aligned block cache instead of going
  // through the main thread (whose proxied-call queue stops being serviced once the game's JSPI
  // frame loop owns the main thread). The URL layout is the same as on the page: the worker's
  // script lives in web/ next to index.html, so '../game/resources.gpak' resolves identically.
  function wlog(s) {
    try { console.log(String(s)); } catch (e) {}
  }

  // ------------------------------------------------------------------ shared cache helpers
  function attachSpc(sab) {
    if (gSpc || !sab) return false;
    try {
      const H = new Int32Array(sab);
      if (Atomics.load(H, 0) !== SPC.MAGIC) return false;
      const mode = H[SPC.HDR_MODE], slots = H[SPC.HDR_SLOTS], hdrBytes = H[SPC.HDR_HDRB],
            slotSize = H[SPC.HDR_SLOTSZ], maskBase = H[SPC.HDR_MASKB], maskWords = H[SPC.HDR_MASKW];
      const nParts = H[SPC.HDR_NPARTS], nUnits = H[SPC.HDR_NUNITS],
            blockSize = H[SPC.HDR_BLOCKSZ], storeSize = (H[SPC.HDR_STORESZ_LO] >>> 0) + H[SPC.HDR_STORESZ_HI] * 4294967296;
      if (!(slots > 0) || !(slotSize > 0) || hdrBytes < 128 || !(nParts > 0) || !(nUnits > 0)) return false;
      if (mode === 1 && !(blockSize > 0 && storeSize > 0)) return false;
      gSpc = { sab: sab, H: H, mode: mode, slots: slots, hdrBytes: hdrBytes, slotSize: slotSize,
               maskBase: maskBase, maskWords: maskWords, nParts: nParts, nUnits: nUnits,
               blockSize: blockSize, storeSize: storeSize, progBase: maskBase + maskWords };
      try {
        if (typeof window === 'undefined') wlog('[spc] worker attached mode=' + (mode ? 'range' : 'part') + ' nParts=' + nParts + ' slots=' + slots);
      } catch (e) {}
      return true;
    } catch (e) { return false; }
  }
  function spcSlotWord(s, f) { return SPC.SLOTB + s * SPC.SW + f; }
  function spcNotify() { const H = gSpc.H; Atomics.add(H, SPC.SEQ, 1); Atomics.notify(H, SPC.SEQ); }
  function spcDlAdd(n) { if (n > 0) { try { Atomics.add(gSpc.H, SPC.HDR_DLB, n); } catch (e) {} } }
  function spcMaskHas(k) {
    return (Atomics.load(gSpc.H, gSpc.maskBase + (k >> 5)) & (1 << (k & 31))) !== 0;
  }
  function spcMaskSet(k) {
    const H = gSpc.H, w = gSpc.maskBase + (k >> 5), bit = 1 << (k & 31);
    if (!(Atomics.load(H, w) & bit)) Atomics.or(H, w, bit);
  }
  function spcPinReady(k) {
    const H = gSpc.H, S = gSpc.slots;
    for (let s = 0; s < S; s++) {
      const po = spcSlotWord(s, 0), so = spcSlotWord(s, 1), ro = spcSlotWord(s, 2);
      if (Atomics.load(H, po) !== k || Atomics.load(H, so) !== 2) continue;
      Atomics.add(H, ro, 1);
      if (Atomics.load(H, po) === k && Atomics.load(H, so) === 2) {
        Atomics.add(H, spcSlotWord(s, 3), 1);
        return s;
      }
      Atomics.sub(H, ro, 1);
      Atomics.notify(H, ro);
    }
    return -1;
  }
  function spcUnpin(s) {
    const ro = spcSlotWord(s, 2);
    Atomics.sub(gSpc.H, ro, 1);
    Atomics.notify(gSpc.H, ro);
  }
  function spcLock() {
    const H = gSpc.H;
    let spins = 0;
    while (Atomics.compareExchange(H, SPC.LOCK, 0, 1) !== 0) {
      spins++;
      if (spins > 200) {
        spins = 0;
        if (typeof window === 'undefined') { try { Atomics.wait(H, SPC.LOCK, 1, 2); } catch (e) {} }
      }
    }
  }
  function spcUnlock() { Atomics.store(gSpc.H, SPC.LOCK, 0); Atomics.notify(gSpc.H, SPC.LOCK); }
  // returns: >=0 claimed slot, -1 no slot available, -2 already loading, -3 became ready/evicted
  function spcTryClaim(k) {
    const H = gSpc.H, S = gSpc.slots;
    spcLock();
    try {
      for (let s = 0; s < S; s++) {
        const po = spcSlotWord(s, 0), so = spcSlotWord(s, 1);
        if (Atomics.load(H, po) !== k) continue;
        const st = Atomics.load(H, so);
        if (st === 1) return -2;
        if (st === 2 || st === 3) return -3;
      }
      for (let s = 0; s < S; s++) {
        const po = spcSlotWord(s, 0), so = spcSlotWord(s, 1);
        if (Atomics.load(H, so) === 0 && Atomics.load(H, po) === -1) {
          if (Atomics.compareExchange(H, so, 0, 1) === 0) {
            Atomics.store(H, po, k);
            Atomics.store(H, spcSlotWord(s, 2), 0);
            Atomics.store(H, gSpc.progBase + s, 0);
            return s;
          }
        }
      }
      let victim = -1, victimStamp = 0;
      for (let s = 0; s < S; s++) {
        if (Atomics.load(H, spcSlotWord(s, 1)) === 2 && Atomics.load(H, spcSlotWord(s, 2)) === 0) {
          const stp = Atomics.load(H, spcSlotWord(s, 3));
          if (victim < 0 || stp < victimStamp) { victim = s; victimStamp = stp; }
        }
      }
      if (victim >= 0) {
        const so = spcSlotWord(victim, 1), po = spcSlotWord(victim, 0), ro = spcSlotWord(victim, 2);
        if (Atomics.compareExchange(H, so, 2, 3) === 2) {
          if (Atomics.load(H, ro) > 0) { Atomics.store(H, so, 2); return -1; }
          Atomics.store(H, po, -1);
          Atomics.store(H, ro, 0);
          Atomics.store(H, gSpc.progBase + victim, 0);
          Atomics.store(H, po, k);
          Atomics.store(H, so, 1);
          return victim;
        }
      }
      return -1;
    } finally {
      spcUnlock();
    }
  }
  function spcReleaseClaim(s) {
    const H = gSpc.H;
    Atomics.store(H, spcSlotWord(s, 0), -1);
    Atomics.store(H, spcSlotWord(s, 1), 0);
    Atomics.store(H, gSpc.progBase + s, 0);
    spcNotify();
  }
  function spcPublish(s, k) {
    const H = gSpc.H;
    Atomics.store(H, gSpc.progBase + s, 0);
    Atomics.store(H, spcSlotWord(s, 0), k);
    Atomics.store(H, spcSlotWord(s, 1), 2);
    spcMaskSet(k);
    spcNotify();
  }
  function spcPartsTotal(parts) {
    let t = 0;
    for (let i = 0; i < parts.length; i++) {
      const e = (Number(parts[i].offset) || 0) + (Number(parts[i].size) || 0);
      if (e > t) t = e;
    }
    return t;
  }
  function spcUsable(parts) {
    if (!gSpc || !parts || parts.length !== gSpc.nParts) return false;
    if (spcPartsTotal(parts) !== gSpc.storeSize) return false;
    if (gSpc.mode === 1) return true;
    for (let i = 0; i < parts.length; i++) if ((Number(parts[i].size) || 0) > gSpc.slotSize) return false;
    return true;
  }
  function spcFindParts(parts, a, b) {
    const res = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const ps = Number(p.offset) || 0, pe = ps + (Number(p.size) || 0);
      const lo = Math.max(a, ps), hi = Math.min(b, pe);
      if (hi > lo) res.push({ i: i, p: p, lo: lo - ps, hi: hi - ps, dstOff: lo - a });
    }
    return res;
  }
  // ---- worker (synchronous) side
  let _sleepSab = null;
  function sleepSync(ms) {
    try {
      if (!_sleepSab && typeof SharedArrayBuffer !== 'undefined') _sleepSab = new Int32Array(new SharedArrayBuffer(4));
      if (_sleepSab) Atomics.wait(_sleepSab, 0, 0, ms);
    } catch (e) {}
  }
  function spcWorkerLoadPart(k, slot) {
    const p = wsync.parts[k];
    let err = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const x = new XMLHttpRequest();
        x.open('GET', p.name, false);
        x.responseType = 'arraybuffer';
        x.send();
        if (x.status !== 200 && x.status !== 206) throw new Error('sync fetch ' + x.status + ' ' + p.name);
        const b = new Uint8Array(x.response);
        if (b.length !== p.size) throw new Error('short part ' + p.name + ' ' + b.length + ' != ' + p.size);
        new Uint8Array(gSpc.sab, gSpc.hdrBytes + slot * gSpc.slotSize, p.size).set(b);
        spcDlAdd(b.length);
        spcPublish(slot, k);
        return;
      } catch (e) {
        err = e;
        if (attempt < 3) sleepSync(200 * attempt);
      }
    }
    throw err;
  }
  function spcWorkerLoadBlock(bi, slot) {
    const B = gSpc.blockSize;
    const a = bi * B, b = Math.min(a + B, gSpc.storeSize), blen = b - a;
    const dst = new Uint8Array(gSpc.sab, gSpc.hdrBytes + slot * gSpc.slotSize, blen);
    const ovs = spcFindParts(wsync.parts, a, b);
    let err = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        Atomics.store(gSpc.H, gSpc.progBase + slot, 0);
        let prog = 0;
        for (let oi = 0; oi < ovs.length; oi++) {
          const ov = ovs[oi], p = ov.p, want = ov.hi - ov.lo;
          let slice = null;
          try {
            const x = new XMLHttpRequest();
            x.open('GET', p.name, false);
            x.setRequestHeader('Range', 'bytes=' + ov.lo + '-' + (ov.hi - 1));
            x.responseType = 'arraybuffer';
            x.send();
            if (x.status === 206) {
              const r = new Uint8Array(x.response);
              if (r.length !== want) throw new Error('range length ' + r.length + ' != ' + want + ' ' + p.name);
              slice = r;
            } else if (x.status === 200) {
              const r = new Uint8Array(x.response);
              if (r.length < ov.hi) throw new Error('short part ' + p.name + ' ' + r.length + ' < ' + ov.hi);
              slice = r.subarray(ov.lo, ov.hi);
            } else {
              throw new Error('sync range ' + x.status + ' ' + p.name);
            }
          } catch (e1) {
            // Range header may be rejected (CORS) or the connection failed: retry as a plain GET.
            const x2 = new XMLHttpRequest();
            x2.open('GET', p.name, false);
            x2.responseType = 'arraybuffer';
            x2.send();
            if (x2.status !== 200 && x2.status !== 206) throw e1;
            const r2 = new Uint8Array(x2.response);
            if (r2.length < ov.hi) throw new Error('short part ' + p.name + ' ' + r2.length + ' < ' + ov.hi);
            slice = r2.subarray(ov.lo, ov.hi);
          }
          dst.set(slice, ov.dstOff);
          prog += want;
          Atomics.store(gSpc.H, gSpc.progBase + slot, prog);
        }
        spcDlAdd(blen);
        spcPublish(slot, bi);
        return;
      } catch (e) {
        err = e;
        if (attempt < 3) sleepSync(200 * attempt);
      }
    }
    throw err;
  }
  function spcCopyRangeSync(key, off, len, dst, dstOff) {
    const H = gSpc.H;
    for (;;) {
      if (spcMaskHas(key)) {
        const s = spcPinReady(key);
        if (s >= 0) {
          dst.set(new Uint8Array(gSpc.sab, gSpc.hdrBytes + s * gSpc.slotSize + off, len), dstOff);
          spcUnpin(s);
          return;
        }
      }
      const r = spcTryClaim(key);
      if (r >= 0) {
        try {
          if (gSpc.mode === 1) spcWorkerLoadBlock(key, r);
          else spcWorkerLoadPart(key, r);
        } catch (e) { spcReleaseClaim(r); throw e; }
        continue;
      }
      const seq = Atomics.load(H, SPC.SEQ);
      Atomics.wait(H, SPC.SEQ, seq, 25);
    }
  }
  // ---- page (asynchronous) side
  let spcPageLoading = new Map();   // unit key -> Promise (page-side claim in flight)
  async function spcPageLoadPart(k, slot) {
    const p = spcParts ? spcParts[k] : null;
    if (!p) { spcReleaseClaim(slot); throw new Error('no part ' + k); }
    const H = gSpc.H, dst = new Uint8Array(gSpc.sab, gSpc.hdrBytes + slot * gSpc.slotSize, p.size);
    let err = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        Atomics.store(H, gSpc.progBase + slot, 0);
        const r = await fetch(p.url);
        if (!r.ok) throw new Error('part fetch ' + r.status + ' ' + p.url);
        let off = 0;
        if (r.body && r.body.getReader) {
          const reader = r.body.getReader();
          for (;;) {
            const st = await reader.read();
            if (st.done) break;
            const v = st.value;
            if (v && v.length) {
              if (off + v.length > p.size) throw new Error('part overflow ' + p.url);
              dst.set(v, off); off += v.length;
              Atomics.store(H, gSpc.progBase + slot, off);
            }
          }
        } else {
          const b = new Uint8Array(await r.arrayBuffer());
          if (b.length > p.size) throw new Error('part too long ' + p.url);
          dst.set(b, 0); off = b.length;
          Atomics.store(H, gSpc.progBase + slot, off);
        }
        if (off !== p.size) throw new Error('short part ' + off + ' != ' + p.size + ' ' + p.url);
        spcDlAdd(off);
        spcPublish(slot, k);
        return;
      } catch (e) {
        err = e;
        if (attempt < 3) await new Promise(res => setTimeout(res, 200 * attempt));
      }
    }
    spcReleaseClaim(slot);
    throw err;
  }
  async function spcPageLoadBlock(bi, slot) {
    const B = gSpc.blockSize;
    const a = bi * B, b = Math.min(a + B, gSpc.storeSize), blen = b - a;
    const dst = new Uint8Array(gSpc.sab, gSpc.hdrBytes + slot * gSpc.slotSize, blen);
    const ovs = spcFindParts(spcParts, a, b);
    const H = gSpc.H;
    let err = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        Atomics.store(H, gSpc.progBase + slot, 0);
        let prog = 0;
        for (let oi = 0; oi < ovs.length; oi++) {
          const ov = ovs[oi], p = spcParts[ov.i], want = ov.hi - ov.lo;
          const r = await fetch(p.url, { headers: { Range: 'bytes=' + ov.lo + '-' + (ov.hi - 1) } });
          if (r.status === 206) {
            let off = 0;
            if (r.body && r.body.getReader) {
              const reader = r.body.getReader();
              for (;;) {
                const st = await reader.read();
                if (st.done) break;
                const v = st.value;
                if (v && v.length) {
                  if (off + v.length > want) throw new Error('range overflow ' + p.url);
                  dst.set(v, ov.dstOff + off); off += v.length;
                  prog += v.length;
                  Atomics.store(H, gSpc.progBase + slot, prog);
                }
              }
            } else {
              const rb = new Uint8Array(await r.arrayBuffer());
              if (rb.length !== want) throw new Error('range length ' + rb.length + ' != ' + want + ' ' + p.url);
              dst.set(rb, ov.dstOff); off = rb.length;
              prog += off;
              Atomics.store(H, gSpc.progBase + slot, prog);
            }
            if (off !== want) throw new Error('short range ' + off + ' != ' + want + ' ' + p.url);
            spcDlAdd(want);
          } else if (r.status === 200) {
            // Server ignored Range: whole part came back, slice locally.
            const rb = new Uint8Array(await r.arrayBuffer());
            if (rb.length < ov.hi) throw new Error('short part ' + p.url + ' ' + rb.length + ' < ' + ov.hi);
            dst.set(rb.subarray(ov.lo, ov.hi), ov.dstOff);
            prog += want;
            Atomics.store(H, gSpc.progBase + slot, prog);
            spcDlAdd(want);
          } else {
            throw new Error('range fetch ' + r.status + ' ' + p.url);
          }
        }
        spcPublish(slot, bi);
        return;
      } catch (e) {
        err = e;
        if (attempt < 3) await new Promise(res => setTimeout(res, 200 * attempt));
      }
    }
    spcReleaseClaim(slot);
    throw err;
  }
  function spcPageClaim(key) {
    if (spcPageLoading.has(key)) return spcPageLoading.get(key);
    const r = spcTryClaim(key);
    if (r >= 0) {
      const pr = (gSpc.mode === 1 ? spcPageLoadBlock(key, r) : spcPageLoadPart(key, r))
        .finally(() => { spcPageLoading.delete(key); });
      spcPageLoading.set(key, pr);
      return pr;
    }
    return null;
  }
  async function spcReadRangeAsync(key, off, len) {
    let fails = 0;
    for (;;) {
      if (spcMaskHas(key)) {
        const s = spcPinReady(key);
        if (s >= 0) {
          const out = new Uint8Array(len);
          out.set(new Uint8Array(gSpc.sab, gSpc.hdrBytes + s * gSpc.slotSize + off, len));
          spcUnpin(s);
          return out;
        }
      }
      const pr = spcPageClaim(key);
      if (pr) {
        try { await pr; } catch (e) {
          if (++fails > 3) throw e;
          await new Promise(r => setTimeout(r, 60));
        }
        continue;
      }
      await new Promise(r => setTimeout(r, 12));
    }
  }

  const wsync = { init: false, size: -1, parts: null, cache: new Map(), bytes: 0 };
  const WPROF = { on: false, files: new Map(), nread: 0, total: 0, dumped: 0, last: 0 };
  function wprofAdd(rel, len) {
    WPROF.nread++; WPROF.total += len;
    const e = WPROF.files.get(rel);
    if (e) { e.bytes += len; e.n++; } else WPROF.files.set(rel, { bytes: len, n: 1 });
  }
  function wprofDump() {
    const arr = Array.from(WPROF.files.entries()).sort((a, b) => b[1].bytes - a[1].bytes);
    let SWF = 0, AUD = 0;
    for (const [k, v] of arr) { if (/\.swf$/i.test(k)) SWF += v.bytes; else if (/^audio\//i.test(k)) AUD += v.bytes; }
    if (WPROF.nread < 50) { WPROF.files.clear(); WPROF.total = 0; WPROF.nread = 0; return; }
    wlog('PROF worker total MB ' + (WPROF.total / 1048576).toFixed(1) + ' uniq ' + arr.length + ' reads ' + WPROF.nread + ' swf MB ' + (SWF / 1048576).toFixed(1) + ' audio MB ' + (AUD / 1048576).toFixed(1));
    for (let i = 0; i < Math.min(40, arr.length); i++)
      wlog('PROF worker ' + (arr[i][1].bytes / 1048576).toFixed(1) + ' MB n=' + arr[i][1].n + ' ' + arr[i][0]);
    WPROF.files.clear(); WPROF.total = 0; WPROF.nread = 0;
  }
  const WBLOCK = 1 << 21;
  const WCACHE_BUDGET = 64 << 20;
  const syncPartCache = new Map();   // url -> Uint8Array (whole parts, bounded)
  let syncPartBytes = 0;
  const SYNCPART_BUDGET = 64 << 20;
  function syncFetchPart(url) {
    let b = syncPartCache.get(url);
    if (b) { syncPartCache.delete(url); syncPartCache.set(url, b); return b; }
    let err = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const x = new XMLHttpRequest();
        x.open('GET', url, false);
        x.responseType = 'arraybuffer';
        x.send();
        if (x.status !== 200 && x.status !== 206) throw new Error('sync fetch ' + x.status + ' ' + url);
        b = new Uint8Array(x.response);
        syncPartCache.set(url, b);
        syncPartBytes += b.length;
        while (syncPartBytes > SYNCPART_BUDGET && syncPartCache.size > 1) {
          const k = syncPartCache.keys().next().value;
          syncPartBytes -= syncPartCache.get(k).length;
          syncPartCache.delete(k);
        }
        return b;
      } catch (e) {
        err = e;
        if (attempt < 3) sleepSync(200 * attempt);
      }
    }
    throw err;
  }
  function wsyncGet(url, start, end, noRange) {
    try { if (!globalThis.__wgN) { globalThis.__wgN = 1; wlog('[wget] first ' + url.split('/').slice(-1)[0] + ' ' + start + '-' + end + ' isWin=' + (typeof window !== 'undefined')); } } catch (e) {}
    try { globalThis.__xhrN = (globalThis.__xhrN || 0) + 1; } catch (e) {}
    const x = new XMLHttpRequest();
    let err = null;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        x.open('GET', url, false);
        if (!noRange) x.setRequestHeader('Range', 'bytes=' + start + '-' + end);
        x.responseType = 'arraybuffer';
        x.send();
        if (x.status !== 200 && x.status !== 206) throw new Error('sync range ' + x.status);
        const buf = new Uint8Array(x.response);
        if (x.status === 200 && !noRange && buf.length >= end + 1) return buf.subarray(start, end + 1);
        return buf;
      } catch (e) {
        err = e;
        if (attempt < 3) sleepSync(200 * attempt);
      }
    }
    throw err;
  }
  function wsyncInit() {
    if (wsync.init) return;
    wsync.init = true;
    if (!gpak.files || gpak.files.size === 0) {
      try {
        var _x = new XMLHttpRequest(); _x.open('GET', indexUrl(), false); _x.send();
        if (_x.status === 200) { var _j = JSON.parse(_x.responseText); if (api.__setIdx) api.__setIdx(_j.files, _j.tableEnd, _j.audio, _j.storeSize, _j.size); if (_j.storeSize) { wsync.storeSize = _j.storeSize; wsync.logicalSize = _j.size; } }
      } catch (e) {}
    }
    wlog('[wsync] init globalThis.__x=' + (typeof globalThis.mewVfs !== 'undefined') + ' gpakLib=' + (typeof gpak !== 'undefined' ? gpak.files.size : -1) + ' wsync=' + (typeof wsync) + ' mewVfsSize=' + (globalThis.mewVfs && globalThis.mewVfs.gpak ? globalThis.mewVfs.gpak.files.size : -1));
    const base = resolveUrl(getCfg().gpakUrl);
    const gdir = resolveUrl(gameDirUrl().replace(/\/$/, '') + '/');
    for (const mu of [manifestUrl(), gdir + 'manifest.json']) {
      try {
        const x = new XMLHttpRequest(); x.open('GET', mu, false); x.send();
        if (x.status !== 200) continue;
        const j = JSON.parse(x.responseText);
        for (const f of (j.files || [])) {
          if (/(^|\/)resources\.gpak$/i.test(f.path)) {
            wsync.parts = (f.chunks || []).map(ch => ({ name: new URL(ch.name, base).href, offset: ch.offset, size: ch.size }));
            wsync.parts.sort((a, b) => a.offset - b.offset);
            const last = wsync.parts[wsync.parts.length - 1];
            wsync.size = last ? last.offset + last.size : -1;
            wsync.nameOff = (j.nameOff || null);
            if (WPROF.on) wprofDump();
            return;
          }
        }
        if (j.chunks) {
          wsync.parts = j.chunks.map(ch => ({ name: new URL(ch.name, base).href, offset: ch.offset, size: ch.size }));
          wsync.parts.sort((a, b) => a.offset - b.offset);
          const last = wsync.parts[wsync.parts.length - 1];
          wsync.size = last ? last.offset + last.size : -1;
          if (WPROF.on) wprofDump();
          return;
        }
      } catch (e) { /* try the next location / single file */ }
    }
    try {
      const x = new XMLHttpRequest(); x.open('HEAD', base, false); x.send();
      const cl = x.getResponseHeader('Content-Length');
      if ((x.status === 200 || x.status === 206) && cl) wsync.size = Number(cl);
    } catch (e) { /* leave size -1 */ }
  }
  // Main-thread (document) async part cache: sync XHR responseType='arraybuffer' is forbidden in a
  // document, so the document fetches parts with async fetch() and shares the part cache with the
  // worker-sync path (wsync.parts is only used when parts are chunk files).
  async function asyncFetchPart(url) {
    let b = syncPartCache.get(url);
    if (b) { syncPartCache.delete(url); syncPartCache.set(url, b); return b; }
    const r = await fetch(url);
    if (!r.ok) throw new Error('part fetch ' + r.status + ' ' + url);
    b = new Uint8Array(await r.arrayBuffer());
    syncPartCache.set(url, b);
    syncPartBytes += b.length;
    while (syncPartBytes > SYNCPART_BUDGET && syncPartCache.size > 1) {
      const k = syncPartCache.keys().next().value;
      syncPartBytes -= syncPartCache.get(k).length;
      syncPartCache.delete(k);
    }
    return b;
  }
  async function asyncBlockRange(start, end) {
    const base = resolveUrl(getCfg().gpakUrl);
    let buf;
    if (wsync.parts && wsync.parts.length) {
      buf = new Uint8Array(end - start + 1);
      for (const p of wsync.parts) {
        const lo = Math.max(start, p.offset), hi = Math.min(end + 1, p.offset + p.size);
        if (hi <= lo) continue;
        const b = await asyncFetchPart(p.name);
        if (b.length < p.size) throw new Error('short part ' + p.name + ' ' + b.length + ' < ' + p.size);
        buf.set(b.subarray(lo - p.offset, hi - p.offset), lo - start);
      }
    } else {
      buf = await fetchRange(base, start, end);
    }
    return buf;
  }
  function wsyncBlock(bi) {
    if (!wsync.nlog) wsync.nlog = 0;
    if (wsync.nlog < 3) { wsync.nlog++; wlog('[wsync] block ' + bi + ' size=' + wsync.size + ' parts=' + (wsync.parts ? wsync.parts.length : 0)); }
    let e = wsync.cache.get(bi);
    if (e) { wsync.cache.delete(bi); wsync.cache.set(bi, e); return e; }
    const base = resolveUrl(getCfg().gpakUrl);
    const total = wsync.storeSize || wsync.size;
    const start = bi * WBLOCK;
    const end = Math.min(start + WBLOCK, total) - 1;
    let buf;
    if (gSpc && !gSpc.wChecked) { gSpc.wChecked = true; gSpc.wOk = !gSpc.bad && !!wsync.parts && wsync.parts.length > 0 && spcUsable(wsync.parts); }
    const useSpc = !!(gSpc && gSpc.wOk);
    if (useSpc) {
      if (gSpc.mode === 1) {
        const blen = Math.min(gSpc.blockSize, gSpc.storeSize - bi * gSpc.blockSize);
        if (!(blen > 0)) throw new Error('block past end ' + bi);
        buf = new Uint8Array(blen);
        spcCopyRangeSync(bi, 0, blen, buf, 0);
      } else {
        buf = new Uint8Array(end - start + 1);
        for (let pi = 0; pi < wsync.parts.length; pi++) {
          const p = wsync.parts[pi];
          const lo = Math.max(start, p.offset), hi = Math.min(end + 1, p.offset + p.size);
          if (hi <= lo) continue;
          spcCopyRangeSync(pi, lo - p.offset, hi - lo, buf, lo - start);
        }
      }
    } else if (wsync.parts && wsync.parts.length) {
      buf = new Uint8Array(end - start + 1);
      for (const p of wsync.parts) {
        const lo = Math.max(start, p.offset), hi = Math.min(end + 1, p.offset + p.size);
        if (hi <= lo) continue;
        const partUrl = resolveUrl(new URL(p.name, base).href);
        const b = syncFetchPart(partUrl);
        if (b.length < p.size) throw new Error('short part ' + partUrl + ' ' + b.length + ' < ' + p.size);
        buf.set(b.subarray(lo - p.offset, hi - p.offset), lo - start);
      }
    } else {
      buf = wsyncGet(base, start, end);
    }
    wsync.cache.set(bi, buf);
    wsync.bytes += buf.length;
    while (wsync.bytes > WCACHE_BUDGET && wsync.cache.size > 1) {
      const k = wsync.cache.keys().next().value;
      wsync.bytes -= wsync.cache.get(k).length;
      wsync.cache.delete(k);
    }
    return buf;
  }
  function wsyncRel(p) {
    try { if (!wsync.relSent) { wsync.relSent = 1; wlog('[wrel] p=' + String(p) + ' gdir=' + getCfg().gameDir + ' gamedir=' + gamedir); } } catch (e) {}
    return stripGamedir(p);
  }

  // ------------------------------------------------------------------ worker-side audio (compressed archive)
  // The guest's file/sound pthreads read the archive synchronously (readSync). In a compressed
  // archive the audio members are Ogg Vorbis:
  //   *.ogg  the stored bytes already are an Ogg Vorbis stream -> served directly
  //   *.wav  decoded synchronously to PCM16 by a tiny stb_vorbis wasm module
  //          (vorbis_dec.wasm, loaded with a synchronous WebAssembly.Module/Instance in the
  //          worker) and wrapped in a canonical 44-byte RIFF WAVE header
  // Decoded members are cached (bounded LRU) per worker.
  const wAudioCache = new Map();
  let wAudioBytes = 0;
  const WAUDIO_BUDGET = 32 << 20;
  let wVdec = null;
  function wAudioUrls() {
    const c = getCfg();
    const out = [];
    if (c.vdecUrl) { try { out.push(new URL(c.vdecUrl, G.location.href).href); } catch (e) {} }
    let base = null;
    try { base = new URL('.', G.location.href).href; } catch (e) { base = ''; }
    for (const rel of ['../lib/vorbis_dec.wasm', 'lib/vorbis_dec.wasm', '../web/lib/vorbis_dec.wasm']) {
      try { out.push(new URL(rel, base).href); } catch (e) {}
    }
    return out;
  }
  function wVdecInit() {
    if (wVdec) return wVdec;
    let bytes = null;
    for (const u of wAudioUrls()) {
      try {
        const x = new XMLHttpRequest(); x.open('GET', u, false); x.responseType = 'arraybuffer'; x.send();
        if ((x.status === 200 || x.status === 206) && x.response && x.response.byteLength > 1000) { bytes = x.response; break; }
      } catch (e) {}
    }
    if (!bytes) throw new Error('vorbis_dec.wasm not available');
    const mod = new WebAssembly.Module(bytes);
    const noop = function () {};
    const inst = new WebAssembly.Instance(mod, {
      env: { emscripten_notify_memory_growth: noop },
      wasi_snapshot_preview1: { fd_close: function () { return 0; }, fd_write: function () { return 0; }, fd_seek: function () { return 0; } },
    });
    const ex = inst.exports;
    if (ex._initialize) ex._initialize();
    wVdec = ex;
    return ex;
  }
  // synchronous read of stored bytes [soff, soff+len) (worker block cache)
  function wReadStored(soff, len) {
    const out = new Uint8Array(len);
    let done = 0;
    while (done < len) {
      const cur = soff + done;
      const bi = Math.floor(cur / WBLOCK);
      const bo = cur - bi * WBLOCK;
      const buf = wsyncBlock(bi);
      const take = Math.min(len - done, buf.length - bo);
      if (take <= 0) throw new Error('stored read past end');
      out.set(buf.subarray(bo, bo + take), done);
      done += take;
    }
    return out;
  }
  function wAudioGet(name, info) {
    const hit = wAudioCache.get(name);
    if (hit) { wAudioCache.delete(name); wAudioCache.set(name, hit); return hit; }
    const e = lookup(name);
    if (!e) throw new Error('audio member missing: ' + name);
    let out;
    if (info.kind === 'ogg') {
      out = wReadStored(e.soff, e.ssize);
    } else {
      const ex = wVdecInit();
      const enc = wReadStored(e.soff, e.ssize);
      const pIn = ex.malloc(enc.length) >>> 0;
      if (!pIn) throw new Error('vdec malloc failed');
      new Uint8Array(ex.memory.buffer).set(enc, pIn);
      const r = ex.vdec_decode(pIn, enc.length);
      ex.free(pIn);
      if (r !== 0) throw new Error('vorbis decode failed: ' + name);
      const sr = info.sr || ex.vdec_sr(), ch = info.ch || ex.vdec_ch();
      const samples = ex.vdec_samples(), dch = ex.vdec_ch();
      if (dch !== ch) { ex.vdec_free(); throw new Error('channel mismatch for ' + name + ' (' + dch + ' != ' + ch + ')'); }
      const pcmBytes = samples * dch * 2;
      const pPcm = ex.vdec_pcm() >>> 0;
      const hdr = wavHeader(pcmBytes, sr, ch);
      out = new Uint8Array(hdr.length + pcmBytes);
      out.set(hdr, 0);
      out.set(new Uint8Array(ex.memory.buffer, pPcm, pcmBytes), hdr.length);
      ex.vdec_free();
    }
    wAudioCache.set(name, out);
    wAudioBytes += out.length;
    while (wAudioBytes > WAUDIO_BUDGET && wAudioCache.size > 1) {
      const k = wAudioCache.keys().next().value;
      wAudioBytes -= wAudioCache.get(k).length;
      wAudioCache.delete(k);
    }
    return out;
  }

  function lookupByOffset(off, len) {
    if (!gpak.byOff || !gpak.byOff.length) {
      const arr = Array.from(gpak.files.values()).sort((a, b) => a.off - b.off);
      gpak.byOff = arr;
      gpak.offMax = arr.length ? arr[arr.length - 1].off : 0;
    }
    const arr = gpak.byOff;
    let lo = 0, hi = arr.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (arr[m].off <= off) lo = m; else hi = m - 1; }
    return arr.length ? arr[lo] : null;
  }
  function lookupW(off) {
    // synchronous binary search over the gpak index table (served as gpakUrl.index.json)
    if (wsync.names === undefined) {
      wsync.names = null;
      try {
        const x = new XMLHttpRequest(); x.open('GET', indexUrl(), false); x.send();
        if (x.status === 200) {
          const j = JSON.parse(x.responseText);
          const names = []; const offs = new Uint32Array(j.files.length + 1);
          let o = j.tableEnd || 0;
          for (let i = 0; i < j.files.length; i++) {
            names.push(j.files[i][0]);
            offs[i] = j.files[i].length >= 3 ? j.files[i][1] : o;
            o = offs[i] + (j.files[i].length >= 3 ? j.files[i][2] : j.files[i][1]);
          }
          offs[j.files.length] = o;
          wsync.names = names; wsync.offs = offs;
        }
      } catch (e) { wsync.names = null; }
    }
    if (!wsync.names) return null;
    const arr = wsync.offs;
    let lo = 0, hi = arr.length - 2;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (arr[m] <= off) lo = m + 1; else hi = m - 1; }
    if (hi < 0) return null;
    return { name: wsync.names[hi] };
  }
  // ------------------------------------------------------------------ compressed audio (Vorbis in the gpak)
  // The archive stores audio re-encoded as Ogg Vorbis. For *.ogg members the guest's own Vorbis
  // decoder plays the bytes directly. For *.wav members the guest (SDL_LoadWAV / its own RIFF
  // parser) needs a real RIFF WAVE file, so the encoded member is decoded once and a canonical
  // 44-byte PCM16 WAVE with the original sample rate / channel count is synthesised. Both are
  // cached (LRU, bounded) and shared across reads of the same member.
  const audioCache = new Map();            // name -> Uint8Array (guest bytes)
  let audioCacheBytes = 0;
  const AUDIO_CACHE_BUDGET = 48 << 20;
  const audioPending = new Map();          // name -> Promise<Uint8Array>

  function audioEvict() {
    if (audioCacheBytes <= AUDIO_CACHE_BUDGET) return;
    for (const [k, b] of audioCache) {
      if (audioCacheBytes <= AUDIO_CACHE_BUDGET * 0.75) break;
      if (!audioPending.has(k)) { audioCacheBytes -= b.length; audioCache.delete(k); }
    }
  }
  function wavHeader(pcmBytes, sr, ch) {
    const h = new Uint8Array(44);
    const dv = new DataView(h.buffer);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) h[o + i] = s.charCodeAt(i); };
    w(0, 'RIFF'); dv.setUint32(4, 36 + pcmBytes, true); w(8, 'WAVE');
    w(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true);
    dv.setUint32(24, sr, true); dv.setUint32(28, sr * ch * 2, true); dv.setUint16(32, ch * 2, true);
    dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, pcmBytes, true);
    return h;
  }
  async function audioDecodeMember(name, info) {
    const e = lookup(name);
    if (!e) throw new Error('audio member missing: ' + name);
    const enc = await readGpak(e.soff, e.ssize, gpak.storeSize || gpak.size);
    if (info.kind === 'ogg') return enc;
    // WAV: decode to PCM16 at the original rate / channels.
    const sr = info.sr || 48000, ch = info.ch || 1;
    const AC = G.OfflineAudioContext || G.webkitOfflineAudioContext;
    if (!AC) throw new Error('no OfflineAudioContext for WAV synthesis');
    const ac = new AC(Math.max(1, ch), 1, sr);
    const buf = await ac.decodeAudioData(enc.buffer.slice(enc.byteOffset, enc.byteOffset + enc.byteLength));
    const nch = Math.max(1, Math.min(ch, buf.numberOfChannels));
    const n = buf.length;
    const pcm = new Uint8Array(n * nch * 2);
    const dv = new DataView(pcm.buffer);
    const chans = [];
    for (let c = 0; c < nch; c++) chans.push(buf.getChannelData(c));
    let p = 0;
    for (let i = 0; i < n; i++) {
      for (let c = 0; c < nch; c++) {
        let s = chans[c][i];
        s = s < -1 ? -1 : s > 1 ? 1 : s;
        dv.setInt16(p, s < 0 ? s * 0x8000 : s * 0x7fff, true); p += 2;
      }
    }
    const hdr = wavHeader(pcm.length, sr, nch);
    const out = new Uint8Array(hdr.length + pcm.length);
    out.set(hdr, 0); out.set(pcm, hdr.length);
    return out;
  }
  function audioGet(name) {
    const info = gpak.audio && gpak.audio[name];
    if (!info) return null;
    const hit = audioCache.get(name);
    if (hit) { audioCache.delete(name); audioCache.set(name, hit); return Promise.resolve(hit); }
    let p = audioPending.get(name);
    if (!p) {
      p = audioDecodeMember(name, info).then(b => {
        audioPending.delete(name);
        audioCache.set(name, b); audioCacheBytes += b.length; audioEvict();
        return b;
      }, err => { audioPending.delete(name); throw err; });
      audioPending.set(name, p);
    }
    return p;
  }
  // Read [off, off+len) of the LOGICAL gpak (offsets the guest computes from the archive table),
  // transparently expanding compressed audio members and mapping to the stored layout.
  async function readGuest(off, len, fileSize) {
    if (!gpak.store) return readGpak(off, len, fileSize);
    const out = new Uint8Array(len);
    const storeSize = gpak.storeSize || fileSize;
    let done = 0;
    while (done < len) {
      const cur = off + done;
      const e = lookupByOffset(cur);
      if (!e) throw new Error('offset outside index: ' + cur);
      const eEnd = e.off + e.size;
      const take = Math.min(len - done, eEnd - cur);
      if (take <= 0) throw new Error('bad member span');
      const rel = cur - e.off;
      if (gpak.audio && gpak.audio[e.name]) {
        const b = await audioGet(e.name);
        if (rel < b.length) {
          const n = Math.min(take, b.length - rel);
          out.set(b.subarray(rel, rel + n), done);
        }
        // beyond the decoded length: zero-fill (padding of the original file)
      } else if (e.soff === e.off && e.ssize === e.size) {
        const raw = await readGpak(cur, take, storeSize);
        out.set(raw, done);
      } else {
        const raw = await readGpak(e.soff + rel, take, storeSize);
        out.set(raw, done);
      }
      done += take;
    }
    return out;
  }
  const api = {
    gpak,
    ensureGpak,
    setGameDir: function (s) { gamedir = s || '/game'; },
    getGameDir: function () { return gamedir; },
    stats: function () { return { cachedBytes: cacheBytes, blocks: cache.size }; },
    profStart: function () { PROF.on = true; PROF.files.clear(); PROF.total = 0; PROF.nread = 0; },
    profDump: profDump,
    countRead: function (p, off, len) {
      if (!PROF.on) return;
      const rel = stripGamedir(p);
      if (rel !== null && /^resources\.gpak$/i.test(rel)) {
        const e = lookupByOffset(off, len);
        profAdd(e ? e.name : '?off' + off, len);
      } else profAdd(rel === null ? '?' : rel, len);
      const _pnow = Date.now(); if (_pnow - PROF.last > 15000 && PROF.nread > 50) { PROF.last = _pnow; if (PROF.dumps++ < 12) profDump(); PROF.files.clear(); PROF.total = 0; PROF.nread = 0; }
    },
    // synchronous probe/read for pthread workers (sync XHR)
    existsSync: function (p) {
      const rel = wsyncRel(p);
      if (rel === null) return 0;
      if (!/^resources\.gpak$/i.test(rel)) return 0;
      wsyncInit();
      return wsync.size > 0 ? 1 : 0;
    },
    sizeSync: function (p) {
      const rel = wsyncRel(p);
      if (rel === null) return -1;
      if (!/^resources\.gpak$/i.test(rel)) return -1;
      wsyncInit();
      const sz = wsync.logicalSize || wsync.size;
      return sz > 0 ? sz : -1;
    },
    profStart: function () { WPROF.on = true; WPROF.dumped = false; WPROF.files.clear(); WPROF.total = 0; WPROF.nread = 0; },
    profDump: wprofDump,
    readSync: function (p, off, len, dstPtr, heap) {
      const rel = wsyncRel(p);
      if (rel === null) return -1;
      if (len === 0) return 0;
      if (!/^resources\.gpak$/i.test(rel)) return -4;
      wsyncInit();
      if (wsync.size <= 0) return -1;
      const logicalSize = wsync.logicalSize || wsync.size;
      if (off < 0) off = 0;
      if (off >= logicalSize) return 0;
      if (off + len > logicalSize) len = logicalSize - off;
      if (WPROF.on) {
        let e = null;
        if (lookupW) e = lookupW(off);
        wprofAdd(e ? e.name : '?off' + off, len);
        const _wnow = Date.now(); if (_wnow - WPROF.last > 15000) { WPROF.last = _wnow; wprofDump(); }
      }
      let done = 0;
      try {
        while (done < len) {
          const cur = off + done;
          let srcOff = cur;
          if (gpak.store) {
            // stored layout: map logical offset -> member -> stored offset
            const e = lookupByOffset(cur);
            if (!e) throw new Error('offset outside index ' + cur);
            const rel0 = cur - e.off;
            const take0 = Math.min(len - done, e.off + e.size - cur);
            if (gpak.audio && gpak.audio[e.name]) {
              // compressed audio: serve the decoded (or stored Ogg Vorbis) bytes from the cached member
              const b = wAudioGet(e.name, gpak.audio[e.name]);
              if (rel0 < b.length) {
                const n = Math.min(take0, b.length - rel0);
                heap.set(b.subarray(rel0, rel0 + n), dstPtr + done);
                if (n < take0) heap.fill(0, dstPtr + done + n, dstPtr + done + take0);
              } else {
                heap.fill(0, dstPtr + done, dstPtr + done + take0);
              }
              done += take0;
              continue;
            }
            srcOff = e.soff + rel0;
            const bi = Math.floor(srcOff / WBLOCK);
            const bo = srcOff - bi * WBLOCK;
            const buf = wsyncBlock(bi);
            const take = Math.min(take0, buf.length - bo);
            if (take <= 0) return -5;
            heap.set(buf.subarray(bo, bo + take), dstPtr + done);
            done += take;
            continue;
          }
          const bi = Math.floor(cur / WBLOCK);
          const bo = cur - bi * WBLOCK;
          const buf = wsyncBlock(bi);
          const take = Math.min(len - done, buf.length - bo);
          if (take <= 0) return -5;
          heap.set(buf.subarray(bo, bo + take), dstPtr + done);
          done += take;
        }
      } catch (e) {
        console.warn('mewVfs: worker gpak read failed: ' + (e && e.message));
        return -5;
      }
      return len;
    },
    exists: function (p) {
      const rel = stripGamedir(p);
      if (rel === null) return 0;
      if (/^resources\.gpak$/i.test(rel)) return gpak.size > 0 ? 1 : 0;
      /* Only files that really exist on the server count. The install folder holds just
       * resources.gpak (and the game must see the rest of its directory as empty, e.g.
       * it probes optional override files such as resource_location.txt). */
      return 0;
    },
    size: function (p) {
      const rel = stripGamedir(p);
      if (rel === null) return -1;
      if (/^resources\.gpak$/i.test(rel)) return gpak.size > 0 ? gpak.size : -1;
      return -1;
    },
    // async read into wasm memory: dstPtr is a heap offset, heap is HEAPU8
    read: async function (p, off, len, dstPtr, heap) {
      const rel = stripGamedir(p);
      if (rel === null) return -1;
      if (len === 0) return 0;
      const c = getCfg();
      if (/^resources\.gpak$/i.test(rel)) {
        try {
          if (!gpak.size) await ensureGpak();
          const data = await readGuest(off, len, gpak.size);
          if (data.length !== len) return -3;
          heap.set(data, dstPtr);
          return len;
        } catch (e) {
          console.warn('mewVfs: gpak read failed: ' + (e && e.message));
          return -5;
        }
      }
      const key = rel.toLowerCase();
      let buf = looseCache.get(key);
      if (!buf) {
        try {
          const r = await fetch(resolveUrl(gameDirUrl().replace(/\/$/, '') + '/' + encPath(rel)));
          if (!r.ok) return -4;
          buf = new Uint8Array(await r.arrayBuffer());
          looseCache.set(key, buf);
        } catch (e) { return -4; }
      }
      if (off < 0 || off + len > buf.length) return -2;
      heap.set(buf.subarray(off, off + len), dstPtr);
      return len;
    },
    list: function (dirPtr, idx, namePtr, cap, dirStr, stringToUTF8) {
      if (idx < 0) return 0;
      const d = stripGamedir(dirStr);
      if (d === null) return 0;
      let names = [];
      const dn = d.replace(/\\/g, '/').replace(/\/+$/, '');
      if (dn === '') names = ['resources.gpak'];
      else if (/^resources\.gpak$/i.test(dn)) names = Array.from(gpak.files.keys());
      if (idx >= names.length) return 0;
      stringToUTF8(names[idx], namePtr, cap);
      return 1;
    },
  };
  api.attachSpc = attachSpc;
  api.setPartCache = function (desc) {
    if (!desc || !desc.sab) return false;
    if (!attachSpc(desc.sab)) return false;
    spcParts = (desc.parts || []).map(p => ({ url: String(p.url), offset: Number(p.offset) || 0, size: Number(p.size) || 0 }));
    spcParts.sort((a, b) => a.offset - b.offset);
    if (!spcUsable(spcParts)) { gSpc.bad = true; return false; }
    return true;
  };
  api.spcState = function () {
    if (!gSpc) return null;
    const H = gSpc.H;
    const out = { mode: gSpc.mode ? 'range' : 'part', nParts: gSpc.nParts, nUnits: gSpc.nUnits, slots: gSpc.slots,
                  dlBytes: H[SPC.HDR_DLB] >>> 0, slotsInfo: [] };
    let done = 0;
    for (let k = 0; k < gSpc.nUnits; k++) if (spcMaskHas(k)) done++;
    out.doneUnits = done;
    for (let s = 0; s < gSpc.slots; s++) out.slotsInfo.push([H[spcSlotWord(s, 0)], H[spcSlotWord(s, 1)], H[spcSlotWord(s, 2)], H[spcSlotWord(s, 3)]]);
    return out;
  };
  api.__dbg = { G: G, gamedir: function () { return gamedir; }, wsync: function () { return wsync; }, wsyncInit: wsyncInit, spc: function () { return gSpc; } };
  api.__setIdx = function (files, tableEnd, audioMap, storeSize, logicalSize) {
    try {
      gpak.tableEnd = tableEnd || 0; gpak.files.clear(); gpak.byLower.clear(); gpak.byOff = null;
      gpak.store = !!(audioMap || (files.length && files[0].length >= 5));
      var off = gpak.tableEnd;
      for (var i = 0; i < files.length; i++) {
        var e = files[i]; var n = e[0];
        var ent;
        if (e.length >= 5) ent = { name: n, off: e[1], size: e[2], soff: e[3], ssize: e[4] };
        else if (e.length >= 3) ent = { name: n, off: e[1], size: e[2], soff: e[1], ssize: e[2] };
        else { ent = { name: n, off: off, size: e[1], soff: off, ssize: e[1] }; off += e[1]; }
        gpak.files.set(n, ent); gpak.byLower.set(n.toLowerCase(), ent);
      }
      if (audioMap) gpak.audio = audioMap;
      gpak.storeSize = storeSize || logicalSize || 0;
      if (logicalSize) gpak.size = logicalSize; else if (gpak.store) gpak.size = 0;
      gpak.payloadEnd = gpak.tableEnd;
    } catch (e) {}
  };
  G.mewVfs = api;
})(typeof globalThis !== 'undefined' ? globalThis : self);

// end include: A:\WebPorts\Mewgenics Web Port\web\lib\vfs.js


var programArgs = [];
var thisProgram = './this.program';
var quit_ = (status, toThrow) => {
  throw toThrow;
};

if (typeof __filename !== 'undefined') { // Node
  _scriptName = __filename;
} else
if (ENVIRONMENT_IS_WORKER) {
  _scriptName = self.location.href;
}

// `/` should be present at the end if `scriptDirectory` is not empty
var scriptDirectory = '';
function locateFile(path) {
  if (Module['locateFile']) {
    return Module['locateFile'](path, scriptDirectory);
  }
  if (!scriptDirectory) {
    try {
      var _base = Module['mewScriptUrl'] || globalThis.__mewModuleScriptUrl || (typeof self !== 'undefined' ? self.location.href : '');
      if (_base && !/^blob:/.test(_base)) {
        return new URL(path, _base.replace(/[^/]*$/, '')).href;
      }
    } catch (e) {}
  }
  return scriptDirectory + path;
}

// Hooks that are implemented differently in different runtime environments.
var readAsync, readBinary;

if (ENVIRONMENT_IS_NODE) {
  const isNode = globalThis.process?.versions?.node && globalThis.process?.type != 'renderer';
  if (!isNode) throw new Error('not compiled for this environment (did you build to HTML and try to run it not on the web, or set ENVIRONMENT to something - like node - and run it someplace else - like on the web?)');

  // These modules will usually be used on Node.js. Load them eagerly to avoid
  // the complexity of lazy-loading.
  var fs = require('node:fs');

  scriptDirectory = __dirname + '/';

// include: node_shell_read.js
readBinary = (filename) => {
  // We need to re-wrap `file://` strings to URLs.
  filename = isFileURI(filename) ? new URL(filename) : filename;
  var ret = fs.readFileSync(filename);
  assert(Buffer.isBuffer(ret));
  return ret;
};

readAsync = async (filename, binary = true) => {
  // See the comment in the `readBinary` function.
  filename = isFileURI(filename) ? new URL(filename) : filename;
  var ret = fs.readFileSync(filename, binary ? undefined : 'utf8');
  assert(binary ? Buffer.isBuffer(ret) : typeof ret === 'string');
  return ret;
};
// end include: node_shell_read.js
  if (process.argv.length > 1) {
    thisProgram = process.argv[1].replace(/\\/g, '/');
  }

  programArgs = process.argv.slice(2);

  quit_ = (status, toThrow) => {
    process.exitCode = status;
    throw toThrow;
  };

} else
if (ENVIRONMENT_IS_SHELL) {

} else

// Note that this includes Node.js workers when relevant (pthreads is enabled).
// Node.js workers are detected as a combination of ENVIRONMENT_IS_WORKER and
// ENVIRONMENT_IS_NODE.
if (ENVIRONMENT_IS_WEB || ENVIRONMENT_IS_WORKER) {
  try {
    scriptDirectory = new URL('.', _scriptName).href; // includes trailing slash
  } catch {
    // Must be a `blob:` or `data:` URL (e.g. `blob:http://site.com/etc/etc`), we cannot
    // infer anything from them.
  }

  if (!(globalThis.window || globalThis.WorkerGlobalScope)) throw new Error('not compiled for this environment (did you build to HTML and try to run it not on the web, or set ENVIRONMENT to something - like node - and run it someplace else - like on the web?)');

  // Differentiate the Web Worker from the Node Worker case, as reading must
  // be done differently.
  if (!ENVIRONMENT_IS_NODE)
  {
// include: web_or_worker_shell_read.js
if (ENVIRONMENT_IS_WORKER) {
    readBinary = (url) => {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', url, false);
      xhr.responseType = 'arraybuffer';
      xhr.send(null);
      return new Uint8Array(/** @type{!ArrayBuffer} */(xhr.response));
    };
  }

  readAsync = async (url) => {
    assert(!isFileURI(url), "readAsync does not work with file:// URLs");
    var response = await fetch(url, { credentials: 'same-origin' });
    if (response.ok) {
      return response.arrayBuffer();
    }
    throw new Error(response.status + ' : ' + response.url);
  };
// end include: web_or_worker_shell_read.js
  }
} else
{
  throw new Error('environment detection error');
}

// Set up the out() and err() hooks, which are how we can print to stdout or
// stderr, respectively.
// Normally just binding console.log/console.error here works fine, but
// under node (with workers) we see missing/out-of-order messages so route
// directly to stdout and stderr.
// See https://github.com/emscripten-core/emscripten/issues/14804
var defaultPrint = console.log.bind(console);
var defaultPrintErr = console.error.bind(console);
if (ENVIRONMENT_IS_NODE) {
  var utils = require('node:util');
  var stringify = (a) => typeof a === 'object' ? utils.inspect(a) : a;
  defaultPrint = (...args) => fs.writeSync(1, args.map(stringify).join(' ') + '\n');
  defaultPrintErr = (...args) => fs.writeSync(2, args.map(stringify).join(' ') + '\n');
}
var out = defaultPrint;
var err = defaultPrintErr;


var PROXYFS = 'PROXYFS is no longer included by default; build with -lproxyfs.js';
var WORKERFS = 'WORKERFS is no longer included by default; build with -lworkerfs.js';
var FETCHFS = 'FETCHFS is no longer included by default; build with -lfetchfs.js';
var ICASEFS = 'ICASEFS is no longer included by default; build with -licasefs.js';
var JSFILEFS = 'JSFILEFS is no longer included by default; build with -ljsfilefs.js';
var OPFS = 'OPFS is no longer included by default; build with -lopfs.js';

var NODEFS = 'NODEFS is no longer included by default; build with -lnodefs.js';

// perform assertions in shell.js after we set up out() and err(), as otherwise
// if an assertion fails it cannot print the message
assert(
  ENVIRONMENT_IS_WEB || ENVIRONMENT_IS_WORKER || ENVIRONMENT_IS_NODE, 'pthreads do not work in this environment yet (need Web Workers, or an alternative to them)');

assert(!ENVIRONMENT_IS_SHELL, 'shell environment detected but not enabled at build time (add `shell` to `-sENVIRONMENT` to enable)');

// end include: shell.js

// include: preamble.js
// === Preamble library stuff ===

// Documentation for the public APIs defined in this file must be updated in:
//    site/source/docs/api_reference/preamble.js.rst
// A prebuilt local version of the documentation is available at:
//    site/build/text/docs/api_reference/preamble.js.txt
// You can also build docs locally as HTML or other formats in site/
// An online HTML version (which may be of a different version of Emscripten)
//    is up at https://emscripten.org/docs/api_reference/preamble.js.html

var wasmBinary;

if (!globalThis.WebAssembly) {
  err('no native wasm support detected');
}

// Wasm globals

var wasmModule;

//========================================
// Runtime essentials
//========================================

// whether we are quitting the application. no code should run after this.
// set in exit() and abort()
var ABORT = false;

// set by exit() and abort().  Passed to 'onExit' handler.
// NOTE: This is also used as the process return code in shell environments
// but only when noExitRuntime is false.
var EXITSTATUS;

// In STRICT mode, we only define assert() when ASSERTIONS is set.  i.e. we
// don't define it at all in release modes.  This matches the behaviour of
// MINIMAL_RUNTIME.
// TODO(sbc): Make this the default even without STRICT enabled.
/** @type {function(*, string=)} */
function assert(condition, text) {
  if (!condition) {
    abort('Assertion failed' + (text ? ': ' + text : ''));
  }
}

// We used to include malloc/free by default in the past. Show a helpful error in
// builds with assertions.

/**
 * Indicates whether filename is delivered via file protocol (as opposed to http/https)
 * @noinline
 */
var isFileURI = (filename) => filename.startsWith('file://');

// include: runtime_common.js
// include: runtime_exceptions.js
// end include: runtime_exceptions.js
// include: runtime_debug.js
var runtimeDebug = true; // Switch to false at runtime to disable logging at the right times

// Used by XXXXX_DEBUG settings to output debug messages.
function dbg(...args) {
  if (!runtimeDebug && typeof runtimeDebug !== 'undefined') return;
  // Avoid using the console for debugging in multi-threaded node applications
  // See https://github.com/emscripten-core/emscripten/issues/14804
  if (ENVIRONMENT_IS_NODE) {
    // TODO(sbc): Unify with err/out implementation in shell.sh.
    const fs = require('node:fs');
    const utils = require('node:util');
    function stringify(a) {
      switch (typeof a) {
        case 'object': return utils.inspect(a);
        case 'undefined': return 'undefined';
      }
      return a;
    }
    fs.writeSync(2, args.map(stringify).join(' ') + '\n');
  } else
  // TODO(sbc): Make this configurable somehow.  Its not always convenient for
  // logging to show up as warnings.
  console.warn(...args);
}

// Endianness check
(() => {
  const h16 = new Int16Array(1);
  const h8 = new Int8Array(h16.buffer);
  h16[0] = 0x6373;
  if (h8[0] !== 0x73 || h8[1] !== 0x63) abort('Runtime error: expected the system to be little-endian! (Run with -sSUPPORT_BIG_ENDIAN to bypass)');
})();

function consumedModuleProp(prop) {
  let value = Module[prop];
  const msg = `Attempt to modify \`Module.${prop}\` after it has already been processed.  This can happen, for example, when code is injected via '--post-js' rather than '--pre-js'`;
  if (Array.isArray(value)) {
    value = new Proxy(value, {
      set(target, key, val) {
        abort(msg);
        return false;
      },
      defineProperty(target, key, descriptor) {
        abort(msg);
        return false;
      },
      deleteProperty(target, key) {
        abort(msg);
        return false;
      }
    });
  }
  Object.defineProperty(Module, prop, {
    configurable: true,
    get() { return value; },
    set() {
      abort(msg);
    }
  });
}

function makeInvalidEarlyAccess(name) {
  return () => assert(false, `call to '${name}' via reference taken before Wasm module initialization`);

}

function ignoredModuleProp(prop) {
  if (Object.getOwnPropertyDescriptor(Module, prop)) {
    abort(`\`Module.${prop}\` was supplied but \`${prop}\` not included in INCOMING_MODULE_JS_API`);
  }
}

// forcing the filesystem exports a few things by default
function isExportedByForceFilesystem(name) {
  return name === 'FS_createPath' ||
         name === 'FS_createDataFile' ||
         name === 'FS_createPreloadedFile' ||
         name === 'FS_preloadFile' ||
         name === 'FS_unlink' ||
         name === 'addRunDependency' ||
         // The old FS has some functionality that WasmFS lacks.
         name === 'FS_createLazyFile' ||
         name === 'FS_createDevice' ||
         name === 'removeRunDependency';
}

function missingLibrarySymbol(sym) {

  // Any symbol that is not included from the JS library is also (by definition)
  // not exported on the Module object.
  unexportedRuntimeSymbol(sym);
}

function unexportedRuntimeSymbol(sym) {
  if (ENVIRONMENT_IS_PTHREAD) {
    return;
  }
  if (!Object.getOwnPropertyDescriptor(Module, sym)) {
    Object.defineProperty(Module, sym, {
      configurable: true,
      get() {
        let msg = `'${sym}' was not exported. add it to EXPORTED_RUNTIME_METHODS (see the Emscripten FAQ)`;
        if (isExportedByForceFilesystem(sym)) {
          msg += '. Alternatively, forcing filesystem support (-sFORCE_FILESYSTEM) can export this for you';
        }
        abort(msg);
      },
    });
  }
}

// Unique ID of the current pthread worker (zero on non-pthread-workers
// including the main thread).
var workerID = 0;

/**
 * Override `err`/`out`/`dbg` to report thread / worker information
 */
function initWorkerLogging() {
  function getLogPrefix() {
    let t = 0;
    if (runtimeInitialized && typeof _pthread_self !== 'undefined'
    ) {
      t = _pthread_self();
    }
    return `w:${workerID},t:${ptrToString(t)}:`;
  }

  // Prefix all dbg() messages with the calling thread info.
  const origDbg = dbg;
  dbg = (...args) => origDbg(getLogPrefix(), ...args);
}

initWorkerLogging();

// end include: runtime_debug.js
// include: runtime_stack_check.js
const stackCookie1 = 0x02135467;
const stackCookie2 = 0x89BACDFE;

// Initializes the stack cookie. Called at the startup of main and at the startup of each thread in pthreads mode.
function writeStackCookie() {
  let max = _emscripten_stack_get_end();
  assert((max & 3) == 0);
  // If the stack ends at address zero we write our cookies 4 bytes into the
  // stack.  This prevents interference with SAFE_HEAP and ASAN which also
  // monitor writes to address zero.
  if (max == 0) {
    max += 4;
  }
  // The stack grow downwards towards _emscripten_stack_get_end.
  // We write cookies to the final two words in the stack and detect if they are
  // ever overwritten.
  HEAPU32[((max)/4)] = stackCookie1;
  HEAPU32[(((max)+(4))/4)] = stackCookie2;
  // Also test the global address 0 for integrity.
  HEAPU32[((0)/4)] = 1668509029;
}

function u32ToHexString(num) {
  return '0x' + (num >>> 0).toString(16).padStart(8, '0');
}

function checkStackCookie() {
  if (ABORT) return;
  let max = _emscripten_stack_get_end();
  // See writeStackCookie().
  if (max == 0) {
    max += 4;
  }
  const val1 = HEAPU32[((max)/4)];
  const val2 = HEAPU32[(((max)+(4))/4)];
  if (val1 != stackCookie1 || val2 != stackCookie2) {
    abort(`Stack overflow! Stack cookie has been overwritten at ${ptrToString(max)}, expected hex dwords ${u32ToHexString(stackCookie2)} and ${u32ToHexString(stackCookie1)}, but received ${u32ToHexString(val2)} ${u32ToHexString(val1)}`);
  }
  // Also test the global address 0 for integrity.
  if (HEAPU32[((0)/4)] != 0x63736d65 /* 'emsc' */) {
    abort('Runtime error: The application has corrupted its heap memory area (address zero)!');
  }
}
// end include: runtime_stack_check.js
if (ENVIRONMENT_IS_NODE && (ENVIRONMENT_IS_PTHREAD)) {
  // Create as web-worker-like an environment as we can.
  globalThis.self = globalThis;
  var parentPort = worker_threads.parentPort;
  // Deno and Bun already have `postMessage` defined on the global scope and
  // deliver messages to `globalThis.onmessage`, so we must not duplicate that
  // behavior here if `postMessage` is already present.
  if (!globalThis.postMessage) {
    parentPort.on('message', (msg) => globalThis.onmessage?.({ data: msg }));
    globalThis.postMessage = (msg) => parentPort.postMessage(msg);
  }
  // Node.js Workers do not pass postMessage()s and uncaught exception events to the parent
  // thread necessarily in the same order where they were generated in sequential program order.
  // See https://github.com/nodejs/node/issues/59617
  // To remedy this, capture all uncaughtExceptions in the Worker, and sequentialize those over
  // to the same postMessage pipe that other messages use.
  process.on("uncaughtException", (err) => {
    postMessage({ cmd: CMD_UNCAUGHT_EXN, error: err });
    // Also shut down the Worker to match the same semantics as if this uncaughtException
    // handler was not registered.
    // (n.b. this will not shut down the whole Node.js app process, but just the Worker)
    process.exit(1);
  });
}

// Memory management

var runtimeInitialized = false;



function updateMemoryViews() {
  // When memory growth is disabled this function should be called exactly once.
  assert(!HEAP8, 'updateMemoryViews should only be called once when ALLOW_MEMORY_GROWTH=0');
  var b = wasmMemory.buffer;
  HEAP8 = new Int8Array(b);
  HEAP16 = new Int16Array(b);
  Module['HEAPU8'] = HEAPU8 = new Uint8Array(b);
  HEAPU16 = new Uint16Array(b);
  Module['HEAP32'] = HEAP32 = new Int32Array(b);
  Module['HEAPU32'] = HEAPU32 = new Uint32Array(b);
  Module['HEAPF32'] = HEAPF32 = new Float32Array(b);
  HEAPF64 = new Float64Array(b);
  HEAP64 = new BigInt64Array(b);
  Module['HEAPU64'] = HEAPU64 = new BigUint64Array(b);
}

// In non-standalone/normal mode, we create the memory here.
// include: runtime_init_memory.js
// Create the wasm memory. (Note: this only applies if IMPORTED_MEMORY is defined)

function initMemory() {

  if ((ENVIRONMENT_IS_PTHREAD)) { return }

  {
    var INITIAL_MEMORY = 17179869184;

    assert(INITIAL_MEMORY >= 33554432, `INITIAL_MEMORY should be larger than STACK_SIZE, was ${INITIAL_MEMORY}! (STACK_SIZE=33554432)`);
    /** @suppress {checkTypes} */
    wasmMemory = new WebAssembly.Memory({
      'initial': BigInt(INITIAL_MEMORY / 65536),
      'maximum': BigInt(INITIAL_MEMORY / 65536),
      'shared': true,
      'address': 'i64',
    });
  }

  updateMemoryViews();
}

// end include: runtime_init_memory.js

// include: memoryprofiler.js
// end include: memoryprofiler.js
// end include: runtime_common.js
assert(globalThis.Int32Array && globalThis.Float64Array && Int32Array.prototype.subarray && Int32Array.prototype.set,
       'JS engine does not provide full typed array support');

function preRun() {
  assert(!ENVIRONMENT_IS_PTHREAD); // PThreads reuse the runtime from the main thread.
  var preRun = Module['preRun'];
  if (preRun) {
    if (typeof preRun === 'function') preRun = [preRun];
    onPreRuns.push(...preRun);
  }
  consumedModuleProp('preRun');
  // Begin ATPRERUNS hooks
  callRuntimeCallbacks(onPreRuns);
  // End ATPRERUNS hooks
}

function initRuntime() {
  assert(!runtimeInitialized);
  runtimeInitialized = true;

  if (ENVIRONMENT_IS_PTHREAD) return;

  checkStackCookie();

  // Begin ATINITS hooks
  if (!Module['noFSInit'] && !FS.initialized) FS.init();
TTY.init();
  // End ATINITS hooks

  wasmExports['__wasm_call_ctors']();

  // Begin ATPOSTCTORS hooks
  FS.ignorePermissions = false;
  // End ATPOSTCTORS hooks

  checkStackCookie();
}

function postRun() {
  checkStackCookie();

  var postRun = Module['postRun'];
  if (postRun) {
    if (typeof postRun === 'function') postRun = [postRun];
    onPostRuns.push(...postRun);
  }
  consumedModuleProp('postRun');

  // Begin ATPOSTRUNS hooks
  callRuntimeCallbacks(onPostRuns);
  // End ATPOSTRUNS hooks
}

/**
 * @param {string|number=} what
 */
function abort(what) {
  Module['onAbort']?.(what);

  what = `Aborted(${what})`;
  // TODO(sbc): Should we remove printing and leave it up to whoever
  // catches the exception?
  err(what);

  ABORT = true;

  // Use a wasm runtime error, because a JS error might be seen as a foreign
  // exception, which means we'd run destructors on it. We need the error to
  // simply make the program stop.
  // FIXME This approach does not work in Wasm EH because it currently does not assume
  // all RuntimeErrors are from traps; it decides whether a RuntimeError is from
  // a trap or not based on a hidden field within the object. So at the moment
  // we don't have a way of throwing a wasm trap from JS. TODO Make a JS API that
  // allows this in the wasm spec.
  // See above, in the meantime, we resort to wasm code for trapping.
  //
  // In case abort() is called before the module is initialized, wasmExports
  // and its exported '__trap' function is not available, in which case we throw
  // a RuntimeError.
  //
  // We trap instead of throwing RuntimeError to prevent infinite-looping in
  // Wasm EH code (because RuntimeError is considered as a foreign exception and
  // caught by 'catch_all'), but in case throwing RuntimeError is fine because
  // the module has not even been instantiated, even less running.
  if (runtimeInitialized) {
    ___trap();
  }
  throw new WebAssembly.RuntimeError(what);
}

function createExportWrapper(name, func, nargs) {
  assert(func);
  return (...args) => {
    assert(runtimeInitialized, `native function \`${name}\` called before runtime initialization`);
    // Only assert for too many arguments. Too few can be valid since the missing arguments will be zero filled.
    assert(args.length <= nargs, `native function \`${name}\` called with ${args.length} args but expects ${nargs}`);
    return func(...args);
  };
}

var wasmBinaryFile;

function findWasmBinary() {
  return locateFile('mew.wasm');
}

function getBinarySync(file) {
  /* mew-static-patch v1: chunk-assembled or page-supplied wasmBinary */
  if (Module['wasmBinary']) return Module['wasmBinary'];
  if (wasmBinary) return wasmBinary;
  if (readBinary) {
    return readBinary(file);
  }
  // Throwing a plain string here, even though it not normally advisable since
  // this gets turning into an `abort` in instantiateArrayBuffer.
  throw 'both async and sync fetching of the wasm failed';
}

async function getWasmBinary(binaryFile) {
  // If we don't have the binary yet, load it asynchronously using readAsync.
  if (!wasmBinary) {
    // Fetch the binary using readAsync
    try {
      // Await so a rejection is caught and falls back to getBinarySync.
      return await readAsync(binaryFile);
    } catch {
      // Fall back to getBinarySync below;
    }
  }

  // Otherwise, getBinarySync should be able to get it synchronously
  return getBinarySync(binaryFile);
}

async function instantiateArrayBuffer(binaryFile, imports) {
  try {
    var binary = await getWasmBinary(binaryFile);
    var instance = await WebAssembly.instantiate(binary, imports);
    return instance;
  } catch (reason) {
    err(`failed to asynchronously prepare wasm: ${reason}`);

    // Warn on some common problems.
    if (isFileURI(binaryFile)) {
      err(`warning: Loading from a file URI (${binaryFile}) is not supported in most browsers. See https://emscripten.org/docs/getting_started/FAQ.html#how-do-i-run-a-local-webserver-for-testing-why-does-my-program-stall-in-downloading-or-preparing`);
    }
    abort(reason);
  }
}

async function instantiateAsync(binary, binaryFile, imports) {
  if (!binary
      // Avoid using instantiateStreaming() on Node.js since the `fetch()` API
      // does not support `file://` URLs.
      // See: https://github.com/emscripten-core/emscripten/pull/16917
      && !ENVIRONMENT_IS_NODE
     ) {
    try {
      var response = fetch(binaryFile, { credentials: 'same-origin' });
      var instantiationResult = await WebAssembly.instantiateStreaming(response, imports);
      return instantiationResult;
    } catch (reason) {
      // We expect the most common failure cause to be a bad MIME type for the binary,
      // in which case falling back to ArrayBuffer instantiation should work.
      err(`wasm streaming compile failed: ${reason}`);
      err('falling back to ArrayBuffer instantiation');
      // fall back of instantiateArrayBuffer below
    };
  }
  return instantiateArrayBuffer(binaryFile, imports);
}

function getWasmImports() {
  assignWasmImports();
  // instrumenting imports is used in asyncify in two ways: to add assertions
  // that check for proper import use, and for JSPI we use them to set up
  // the Promise API on the import side.
  // In pthreads builds getWasmImports is called more than once but we only
  // and the instrument the imports once.
  if (!wasmImports.__instrumented) {
    wasmImports.__instrumented = true;
    Asyncify.instrumentWasmImports(wasmImports);
  }
  // prepare imports
  var imports = {
    'env': wasmImports,
    'wasi_snapshot_preview1': wasmImports,
  };
  return imports;
}

// Create the wasm instance.
// Receives the wasm imports, returns the exports.
async function createWasm() {
  // Load the wasm module and create an instance of using native support in the JS engine.
  // handle a generated wasm instance, receiving its exports and
  // performing other necessary setup
  function receiveInstance(instance) {
    wasmExports = instance.exports;

    wasmExports = Asyncify.instrumentWasmExports(wasmExports);

    wasmExports = applySignatureConversions(wasmExports);

    registerTLSInit(wasmExports['_emscripten_tls_init']);

    assignWasmExports(wasmExports);

    return wasmExports;
  }

  // Async compilation can be confusing when an error on the page overwrites Module
  // (for example, if the order of elements is wrong, and the one defining Module is
  // later), so we save Module and check it later.
  var trueModule = Module;

  var info = getWasmImports();

  // User shell pages can write their own Module.instantiateWasm = function(imports, successCallback) callback
  // to manually instantiate the Wasm module themselves. This allows pages to
  // run the instantiation parallel to any other async startup actions they are
  // performing.
  // Also pthreads and wasm workers initialize the wasm instance through this
  // path.
  var instantiateWasm = Module['instantiateWasm'];
  if (instantiateWasm) {
    return new Promise((resolve) => {
      try {
        instantiateWasm(info, (inst, mod) => {
          wasmModule = mod;
          resolve(receiveInstance(inst));
        });
      } catch(e) {
        err(`Module.instantiateWasm callback failed with error: ${e}`);
        throw e;
      }
    });
  }

  if ((ENVIRONMENT_IS_PTHREAD)) {
    // Instantiate from the module that was received via postMessage from
    // the main thread. We can just use sync instantiation in the worker.
    assert(wasmModule, "wasmModule should have been received via postMessage");
    var instance = new WebAssembly.Instance(wasmModule, getWasmImports());
    return receiveInstance(instance);
  }

  wasmBinaryFile ??= findWasmBinary();
  var result = await instantiateAsync(wasmBinary, wasmBinaryFile, info);
  assert(Module === trueModule, 'the Module object should not be replaced during async compilation - perhaps the order of HTML elements is wrong?');
  trueModule = null;
  wasmModule = result.module;
  return receiveInstance(result.instance);
}

// end include: preamble.js

// Begin JS library code

  const CMD_CALL_HANDLER = 9;
  const CMD_CHECK_MAILBOX = 4;
  const CMD_LOAD = 1;
  const CMD_LOADED = 3;
  const CMD_RUN = 2;
  const CMD_UNCAUGHT_EXN = 8;
  class ExitStatus {
      name = 'ExitStatus';
      constructor(status) {
        this.message = `Program terminated with exit(${status})`;
        this.status = status;
      }
    }
  /** @type {!Int32Array} */
  var HEAP32;
  /** @type {!Int8Array} */
  var HEAP8;
  /** @type {!Uint32Array} */
  var HEAPU32;
  const CMD_CLEANUP_THREAD = 6;
  const CMD_SPAWN_THREAD = 5;
  var callRuntimeCallbacks = (callbacks) => {
      while (callbacks.length > 0) {
        // Pass the module as the first argument.
        callbacks.shift()(Module);
      }
    };
  var onPreRuns = [];
  var addOnPreRun = (cb) => onPreRuns.push(cb);
  var dependenciesPromise = null;
  var dependenciesPromiseResolve = null;
  var resolveRunDependencies = async () => dependenciesPromise;
  var runDependencies = 0;
  var runDependencyTracking = {
  };
  var runDependencyWatcher = null;
  var removeRunDependency = (id) => {
      runDependencies--;
  
      Module['monitorRunDependencies']?.(runDependencies);
  
      assert(id, 'removeRunDependency requires an ID');
      assert(runDependencyTracking[id]);
      delete runDependencyTracking[id];
      if (!runDependencies) {
        if (runDependencyWatcher !== null) {
          clearInterval(runDependencyWatcher);
          runDependencyWatcher = null;
        }
        dependenciesPromiseResolve();
      }
    };
  var addRunDependency = (id) => {
      if (!runDependencies) {
        dependenciesPromise = new Promise((resolve) => dependenciesPromiseResolve = resolve);
      }
      runDependencies++;
  
      Module['monitorRunDependencies']?.(runDependencies);
  
      assert(id, 'addRunDependency requires an ID')
      assert(!runDependencyTracking[id]);
      runDependencyTracking[id] = 1;
      if (!runDependencyWatcher && globalThis.setInterval) {
        // Check for missing dependencies every few seconds
        runDependencyWatcher = setInterval(() => {
          if (ABORT) {
            clearInterval(runDependencyWatcher);
            runDependencyWatcher = null;
            return;
          }
          var shown = false;
          for (var dep in runDependencyTracking) {
            if (!shown) {
              shown = true;
              err('still waiting on run dependencies:');
            }
            err(`dependency: ${dep}`);
          }
          if (shown) {
            err('(end of list)');
          }
        }, 10_000);
        // Prevent this timer from keeping the runtime alive if nothing
        // else is.
        runDependencyWatcher.unref?.()
      }
    };
  var handleException = (e) => {
      // Certain exception types we do not treat as errors since they are used for
      // internal control flow.
      // 1. ExitStatus, which is thrown by exit()
      // 2. "unwind", which is thrown by emscripten_unwind_to_js_event_loop() and others
      //    that wish to return to JS event loop.
      if (e instanceof ExitStatus || e == 'unwind') {
        return EXITSTATUS;
      }
      checkStackCookie();
      if (e instanceof WebAssembly.RuntimeError) {
        if (_emscripten_stack_get_current() <= 0) {
          err('Stack overflow detected.  You can try increasing -sSTACK_SIZE (currently set to 33554432)');
        }
      }
      quit_(1, e);
    };
  var runtimeKeepaliveCounter = 0;
  var keepRuntimeAlive = () => noExitRuntime || runtimeKeepaliveCounter > 0;
  /** not-@type {!BigInt64Array} */
  var HEAP64;
  /** @type {!Float64Array} */
  var HEAPF64;
  var stackAlloc = (sz) => __emscripten_stack_alloc(sz);
  var serializeProxiedArgs = (callArgs) => {
      var bufSize = 8 * callArgs.length * 2;
      var args = stackAlloc(bufSize);
      var b = ((args)/8);
      for (var arg of callArgs) {
        if (typeof arg === 'bigint') {
          // The prefix is non-zero to indicate a bigint.
          HEAP64[b++] = 1n;
          HEAP64[b++] = arg;
        } else {
          // The prefix is zero to indicate a JS Number.
          HEAP64[b++] = 0n;
          HEAPF64[b++] = arg;
        }
      }
      return [args, bufSize];
    };
  var stackRestore = (val) => __emscripten_stack_restore(val);
  var stackSave = () => _emscripten_stack_get_current();
  var withStackSave = (f) => {
      var stack = stackSave();
      var ret = f();
      stackRestore(stack);
      return ret;
    };
  /** @type{function(number, (number|boolean), ...number)} */
  var proxyToMainThread = (funcIndex, emAsmAddr, proxyMode, ...callArgs) => withStackSave(() => {
      var [bufPtr, bufSize] = serializeProxiedArgs(callArgs);
      return __emscripten_run_js_on_main_thread(funcIndex, emAsmAddr, bufSize, bufPtr, proxyMode);
    });
  
  function exitOnMainThread(returnCode) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(0, 0, 0, returnCode);
  
      _exit(returnCode);
    
  }
  
  
  function _proc_exit(code) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(1, 0, 1, code);
  
      EXITSTATUS = code;
      if (!keepRuntimeAlive()) {
        PThread.terminateAllThreads();
        Module['onExit']?.(code);
        ABORT = true;
      }
      quit_(code, new ExitStatus(code));
    
  }
  
  /** @param {boolean|number=} implicit */
  var exitJS = (status, implicit) => {
      EXITSTATUS = status;
  
      checkUnflushedContent();
  
      if (ENVIRONMENT_IS_PTHREAD) {
        // implicit exit can never happen on a pthread
        assert(!implicit);
        // When running in a pthread we propagate the exit back to the main thread
        // where it can decide if the whole process should be shut down or not.
        // The pthread may have decided not to exit its own runtime, for example
        // because it runs a main loop, but that doesn't affect the main thread.
        exitOnMainThread(status);
        throw 'unwind';
      }
  
      // if exit() was called explicitly, warn the user if the runtime isn't actually being shut down
      if (keepRuntimeAlive() && !implicit) {
        var msg = `program exited (with status: ${status}), but keepRuntimeAlive() is set (counter=${runtimeKeepaliveCounter}) due to an async operation, so halting execution but not exiting the runtime or preventing further async execution (you can use emscripten_force_exit, if you want to force a true shutdown)`;
        err(msg);
      }
  
      _proc_exit(status);
    };
  var maybeExit = () => {
      if (!keepRuntimeAlive()) {
        try {
          if (ENVIRONMENT_IS_PTHREAD) {
            // exit the current thread, but only if there is one active.
            // TODO(https://github.com/emscripten-core/emscripten/issues/25076):
            // Unify this check with the runtimeExited check above
            if (_pthread_self()) __emscripten_thread_exit(EXITSTATUS);
            return;
          }
          _exit(EXITSTATUS);
        } catch (e) {
          handleException(e);
        }
      }
    };
  var callUserCallback = (func, ...args) => {
      if (ABORT) {
        err('user callback triggered after runtime exited or application aborted.  Ignoring.');
        return;
      }
      try {
        return func(...args);
      } catch (e) {
        handleException(e);
      } finally {
        maybeExit();
      }
    };
  const INT53_MAX = 9007199254740992;
  const INT53_MIN = -9007199254740992;
  var bigintToI53Checked = (num) => (num < INT53_MIN || num > INT53_MAX) ? NaN : Number(num);
  var waitAsyncPolyfilled = false;
  function __emscripten_thread_mailbox_await(pthread_ptr) {
    pthread_ptr = bigintToI53Checked(pthread_ptr);
  
  
      if (!waitAsyncPolyfilled) {
        // Wait on the pthread's initial self-pointer field because it is easy and
        // safe to access from sending threads that need to notify the waiting
        // thread.
        // Note: Under wasm64 only the low 32-bit of the pthread_ptr are
        // read/compared here, but we don't actually care about the exact values
        // here as long as they match.
        var wait = Atomics.waitAsync(HEAP32, ((pthread_ptr)/4), pthread_ptr);
        assert(wait.async);
        wait.value.then(checkMailbox);
        var waitingAsync = pthread_ptr + 260;
        Atomics.store(HEAP32, ((waitingAsync)/4), 1);
      }
      // If `Atomics.waitAsync` is not implemented, then we will always fall back
      // to postMessage and there is no need to do anything here.
    ;
  }
  var checkMailbox = () => {
      // checkMailbox can be called after the pthread has shut down. See
      // Pthread.terminateRuntime().
      // In this case we return silently without re-registering using waitAsync.
      // Perhaps there is a more universal way we can detect runtime has exited.
      // TODO(https://github.com/emscripten-core/emscripten/issues/25076)
      var pthread_ptr = _pthread_self();
      if (!pthread_ptr) return;
      callUserCallback(() => {
        // If we are using Atomics.waitAsync as our notification mechanism, wait
        // for a notification before processing the mailbox to avoid missing any
        // work that could otherwise arrive after we've finished processing the
        // mailbox and before we're ready for the next notification.
        __emscripten_thread_mailbox_await(pthread_ptr);
        __emscripten_check_mailbox();
      });
    };
  var cleanupThread = (pthread_ptr) => {
      assert(!ENVIRONMENT_IS_PTHREAD, 'cleanupThread() should only be called from the main thread');
      assert(pthread_ptr, 'null pthread_ptr passed to cleanupThread');
      var worker = PThread.pthreads[pthread_ptr];
      assert(worker);
      PThread.returnWorkerToPool(worker);
    };
  function ptrToString(ptr) {
      assert(typeof ptr === 'number', `ptrToString expects a number, got ${typeof ptr}`);
      // Convert to 64-bit unsigned value.  We need to use BigInt here since
      // Number cannot represent the full 64-bit range.
      if (ptr < 0) ptr = 2n**64n + BigInt(ptr);
      return '0x' + ptr.toString(16).padStart(16, '0');
    }
  const EAGAIN = 6;
  var spawnThread = (threadParams) => {
      assert(!ENVIRONMENT_IS_PTHREAD, 'spawnThread() should only be called from the main thread');
      assert(threadParams.pthread_ptr, 'spawnThread called with null pthread ptr');
  
      var worker = PThread.getNewWorker();
      if (!worker) {
        // No available workers in the PThread pool.
        return EAGAIN;
      }
      assert(!worker.pthread_ptr);
  
      // Add to pthreads map
      PThread.pthreads[threadParams.pthread_ptr] = worker;
  
      worker.pthread_ptr = threadParams.pthread_ptr;
      var msg = {
          cmd: CMD_RUN,
          start_routine: threadParams.startRoutine,
          arg: threadParams.arg,
          pthread_ptr: threadParams.pthread_ptr,
      };
      // Ask the worker to start executing its pthread entry point function.
      worker.postMessage(msg, threadParams.transferList);
      return 0;
    };
  var terminateWorker = (worker) => {
      worker.terminate();
      // terminate() can be asynchronous, so in theory the worker can continue
      // to run for some amount of time after termination.  However from our POV
      // the worker is now dead and we don't want to hear from it again, so we stub
      // out its message handler here.  This avoids having to check in each of
      // the onmessage handlers if the message was coming from a valid worker.
      worker.onmessage = (e) => {
        var cmd = e.data.cmd;
        err(`received "${cmd}" command from terminated worker: ${worker.workerID}`);
      };
    };
  var wasmMemory;
  var PThread = {
  unusedWorkers:[],
  tlsInitFunctions:[],
  pthreads:{
  },
  nextWorkerID:1,
  init() {
        if ((!(ENVIRONMENT_IS_PTHREAD))) {
          PThread.initMainThread();
        }
      },
  initMainThread() {
        var pthreadPoolSize = 8;
        // Start loading up the Worker pool, if requested.
        while (pthreadPoolSize--) {
          PThread.allocateUnusedWorker();
        }
        // MINIMAL_RUNTIME takes care of calling loadWasmModuleToAllWorkers
        // in postamble_minimal.js
        addOnPreRun(async () => {
          var pthreadPoolReady = PThread.loadWasmModuleToAllWorkers();
          addRunDependency('loading-workers');
          await pthreadPoolReady;
          removeRunDependency('loading-workers');
        });
      },
  terminateAllThreads:() => {
        assert(!ENVIRONMENT_IS_PTHREAD, 'terminateAllThreads() should only be called from the main thread');
        // Attempt to kill all workers.  Sadly (at least on the web) there is no
        // way to terminate a worker synchronously, or to be notified when a
        // worker is actually terminated.  This means there is some risk that
        // pthreads will continue to be executing after `worker.terminate` has
        // returned.  For this reason, we don't call `returnWorkerToPool` here or
        // free the underlying pthread data structures.
        for (var worker of Object.values(PThread.pthreads)) {
          terminateWorker(worker);
        }
        for (var worker of PThread.unusedWorkers) {
          terminateWorker(worker);
        }
        PThread.unusedWorkers = [];
        PThread.pthreads = {};
      },
  clearMailboxAwait:(pthread_ptr) => {
        if (!waitAsyncPolyfilled) {
          Atomics.notify(HEAP32, ((pthread_ptr)/4));
        }
      },
  terminateRuntime:() => {
        assert(!ENVIRONMENT_IS_PTHREAD, 'terminateRuntime() should only be called from the main thread');
        PThread.terminateAllThreads();
        var pthread_ptr = _pthread_self();
        ___set_thread_state(0, 0, 0, 1);
        PThread.clearMailboxAwait(pthread_ptr);
      },
  returnWorkerToPool:(worker) => {
        // We don't want to run main thread queued calls here, since we are doing
        // some operations that leave the worker queue in an invalid state until
        // we are completely done (it would be bad if free() ends up calling a
        // queued pthread_create which looks at the global data structures we are
        // modifying). To achieve that, defer the free() until the very end, when
        // we are all done.
        var pthread_ptr = worker.pthread_ptr;
        delete PThread.pthreads[pthread_ptr];
        // Note: worker is intentionally not terminated so the pool can
        // dynamically grow.
        PThread.unusedWorkers.push(worker);
        // Not a running Worker anymore
        // Detach the worker from the pthread object, and return it to the
        // worker pool as an unused worker.
        worker.pthread_ptr = 0;
  
        // Clear any pending waitAsync waiter armed on this thread's struct
        // BEFORE freeing the memory so that memory recycled by malloc in another
        // thread will not have a window where a stale async waiter is still active.
        PThread.clearMailboxAwait(pthread_ptr);
  
        // Finally, free the underlying (and now-unused) pthread structure in
        // linear memory.
        __emscripten_thread_free_data(pthread_ptr);
      },
  threadInitTLS() {
        // Call thread init functions (these are the _emscripten_tls_init for each
        // module loaded.
        PThread.tlsInitFunctions.forEach((f) => f());
      },
  loadWasmModuleToWorker:(worker) => new Promise((onFinishedLoading) => {
        worker.onmessage = ({data: d}) => {
          var cmd = d.cmd;
  
          // If this message is intended to a recipient that is not the main
          // thread, forward it to the target thread. This is currently only
          // used by `CMD_CHECK_MAILBOX`.
          if (d.targetThread && d.targetThread != _pthread_self()) {
            var targetWorker = PThread.pthreads[d.targetThread];
            if (!targetWorker) err(`worker sent message (${cmd}) to pthread (${d.targetThread}) that no longer exists`);
            targetWorker?.postMessage(d);
            return;
          }
  
          if (d === 'setimmediate' || d === '_si') {
            // Worker wants to postMessage() to itself to implement setImmediate()
            // emulation.
            worker.postMessage(d);
            return;
          }
  
          switch (cmd) {
            case CMD_CHECK_MAILBOX:
              checkMailbox();
              break;
            case CMD_SPAWN_THREAD:
              spawnThread(d);
              break;
            case CMD_CLEANUP_THREAD:
              // cleanupThread needs to be run via callUserCallback since it calls
              // back into user code to free thread data. Without this it's possible
              // the unwind or ExitStatus exception could escape here.
              callUserCallback(() => cleanupThread(d.thread));
              break;
            case CMD_LOADED:
              if (ENVIRONMENT_IS_NODE && !worker.strongref) {
                // Once worker is loaded & idle, mark it as weakly referenced,
                // so that mere existence of a Worker in the pool does not prevent
                // Node.js from exiting the app.
                worker.unref();
              }
              onFinishedLoading(worker);
              break;
            case CMD_UNCAUGHT_EXN:
              // Message handler for Node.js specific out-of-order behavior:
              // https://github.com/nodejs/node/issues/59617
              // A pthread sent an uncaught exception event. Re-raise it on the main thread.
              worker.onerror(d.error);
              break;
            case CMD_CALL_HANDLER:
              Module[d.handler](...d.args);
              break;
            default:
              // The received message looks like something that should be handled by this message
              // handler, (since there is a e.data.cmd field present), but is not one of the
              // recognized commands:
              if (cmd) err(`worker sent an unknown command ${cmd}`);
          }
        };
  
        worker.onerror = (e) => {
          var message = 'worker sent an error!';
          if (worker.pthread_ptr) {
            message = `Pthread ${ptrToString(worker.pthread_ptr)} sent an error!`;
          }
          err(`${message} ${e.filename}:${e.lineno}: ${e.message}`);
          throw e;
        };
  
        if (ENVIRONMENT_IS_NODE) {
          worker.on('message', (data) => worker.onmessage({ data: data }));
          worker.on('error', (e) => worker.onerror(e));
  
        }
  
        assert(wasmMemory instanceof WebAssembly.Memory, 'wasmMemory should have been loaded by now');
        assert(wasmModule instanceof WebAssembly.Module, 'wasmModule should have been loaded by now');
  
        // When running on a pthread, none of the incoming parameters on the module
        // object are present. Proxy known handlers back to the main thread if specified.
        var handlers = [];
        var knownHandlers = [
          'onExit',
          'onAbort',
          'print',
          'printErr',
        ];
        for (var handler of knownHandlers) {
          if (Module.propertyIsEnumerable(handler)) {
            handlers.push(handler);
          }
        }
  
        // Ask the new worker to load up the Emscripten-compiled page. This is a heavy operation.
        worker.postMessage({
          cmd: CMD_LOAD,
          handlers: handlers,
          wasmMemory,
          wasmModule,
          workerID: worker.workerID,
        });
      }),
  async loadWasmModuleToAllWorkers() {
        // Instantiation is synchronous in pthreads.
        if (
          ENVIRONMENT_IS_PTHREAD
        ) {
          return;
        }
  
        let pthreadPoolReady = Promise.all(PThread.unusedWorkers.map(PThread.loadWasmModuleToWorker));
        return pthreadPoolReady;
      },
  allocateUnusedWorker() {
        var worker;
        var pthreadMainJs = _scriptName;
        var _wopts = {
          // This is the way that we signal to the node worker that it is hosting
          // a pthread.
          'workerData': 'em-pthread',
          // This is the way that we signal to the Web Worker that it is hosting
          // a pthread.
          'name': 'em-pthread-' + PThread.nextWorkerID,
  };
        /* mew-static-patch v1: cross-origin / blob-safe worker bootstrap */
        var _sameOrigin = true;
        try {
          var _cu = new URL(pthreadMainJs, self.location.href);
          _sameOrigin = (_cu.origin === self.location.origin && _cu.protocol !== 'blob:');
          pthreadMainJs = _cu.href;
        } catch (e) {}
        var _bootCode = 'var _mu=' + JSON.stringify(pthreadMainJs) + ';'
          + 'var _wr=null;'
          + 'try{self.__mewWorkerScriptUrl=_mu;if(typeof WorkerGlobalScope!==\'undefined\'){var _o=WorkerGlobalScope.prototype.__lookupGetter__(\'location\');if(_o&&!_o.__mewWrapped){Object.defineProperty(WorkerGlobalScope.prototype,\'location\',{configurable:true,get:function(){try{return _o.call(this);}catch(_e){return new URL(this.__mewWorkerScriptUrl);}}});WorkerGlobalScope.prototype.__mewWrapped=true;}}}catch(_e){}'
          + 'var _q=_mu.indexOf("?")>=0?"&":"?";'
          + 'var _qu=_mu+_q+"mewworker="+encodeURIComponent(_mu);'
          + 'try{importScripts(_qu);}'
          + 'catch(_e){var _h=new XMLHttpRequest();_h.open("GET",_qu,false);_h.send();(0,eval)(_h.responseText);}';
        if (_sameOrigin) {
          try { worker = new Worker(pthreadMainJs, _wopts); } catch (e) { worker = null; }
        }
        if (!worker) {
          var _mk = (code) => {
            var blob = new Blob([code], { type: 'text/javascript' });
            return new Worker(URL.createObjectURL(blob), _wopts);
          };
          try { worker = _mk(_bootCode); }
          catch (e) {
            try {
              var _x = new XMLHttpRequest(); _x.open('GET', pthreadMainJs, false); _x.send();
              worker = _mk(_x.responseText);
            } catch (e2) { throw e; }
          }
        }
        try {
          (globalThis.__mewWorkers = globalThis.__mewWorkers || []).push(worker);
          if (globalThis.mewSpcSab) { try { worker.postMessage({ __mewSpc: globalThis.mewSpcSab }); } catch (_e) {} }
        } catch (_e) {}
        worker.workerID = PThread.nextWorkerID++;
        PThread.unusedWorkers.push(worker);
        return worker;
      },
  getNewWorker() {
        if (PThread.unusedWorkers.length == 0) {
  // PTHREAD_POOL_SIZE_STRICT should show a warning and, if set to level `2`, return from the function.
          var newWorker = PThread.allocateUnusedWorker();
          PThread.loadWasmModuleToWorker(newWorker);
        }
        return PThread.unusedWorkers.pop();
      },
  };
  var onPostRuns = [];
  var addOnPostRun = (cb) => onPostRuns.push(cb);


  /** not-@type {!BigUint64Array} */
  var HEAPU64;
  function establishStackSpace(pthread_ptr) {
      var stackHigh = Number(HEAPU64[(((pthread_ptr)+(80))/8)]);
      var stackSize = Number(HEAPU64[(((pthread_ptr)+(88))/8)]);
      var stackLow = stackHigh - stackSize;
      assert(stackHigh != 0);
      assert(stackLow != 0);
      assert(stackHigh > stackLow, 'stackHigh must be higher then stackLow');
      // Set stack limits used by `emscripten/stack.h` function.  These limits are
      // cached in wasm-side globals to make checks as fast as possible.
      _emscripten_stack_set_limits(stackHigh, stackLow);
  
      // Call inside wasm module to set up the stack frame for this pthread in wasm module scope
      stackRestore(stackHigh);
  
      // Write the stack cookie last, after we have set up the proper bounds and
      // current position of the stack.
      writeStackCookie();
    }
  var runtimeKeepalivePop = () => {
      assert(runtimeKeepaliveCounter > 0);
      runtimeKeepaliveCounter -= 1;
    };
  var runtimeKeepalivePush = () => {
      runtimeKeepaliveCounter += 1;
    };
  var Asyncify = {
  instrumentWasmImports(imports) {
        assert('Suspending' in WebAssembly, 'JSPI not supported by current environment. Perhaps it needs to be enabled via flags?');
        var importPattern = /^(invoke_.*|__asyncjs__.*)$/;
  
        for (let [x, original] of Object.entries(imports)) {
          if (typeof original === 'function') {
            let isAsyncifyImport = original.isAsync || importPattern.test(x);
            // Wrap async imports with a suspending WebAssembly function.
            if (isAsyncifyImport) {
              imports[x] = original = new WebAssembly.Suspending(original);
            }
          }
        }
      },
  instrumentWasmExports(exports) {
        var exportPattern = /^(mew_start|main|__main_argc_argv)$/;
        Asyncify.asyncExports = new Set();
        var ret = {};
        for (let [x, original] of Object.entries(exports)) {
          if (typeof original === 'function') {
            // Wrap all exports with a promising WebAssembly function.
            let isAsyncifyExport = exportPattern.test(x);
            if (isAsyncifyExport) {
              Asyncify.asyncExports.add(original);
              original = Asyncify.makeAsyncFunction(original);
            }
            ret[x] = original;
          } else {
            ret[x] = original;
          }
        }
        return ret;
      },
  asyncExports:null,
  isAsyncExport(func) {
        return Asyncify.asyncExports?.has(func);
      },
  handleAsync:async (startAsync) => {
        runtimeKeepalivePush();
        try {
          return await startAsync();
        } finally {
          runtimeKeepalivePop();
        }
      },
  handleSleep:(startAsync) => Asyncify.handleAsync(() => new Promise(startAsync)),
  makeAsyncFunction(original) {
        return WebAssembly.promising(original);
      },
  };
  var wasmTableMirror = [];
  var getWasmTableEntry = (funcPtr) => {
      // Function pointers should show up as numbers, even under wasm64, but
      // we still have some places where bigint values can flow here.
      // https://github.com/emscripten-core/emscripten/issues/18200
      funcPtr = Number(funcPtr);
      var func = wasmTableMirror[funcPtr];
      if (!func) {
        /** @suppress {checkTypes} */
        wasmTableMirror[funcPtr] = func = wasmTable.get(BigInt(funcPtr));
        if (Asyncify.isAsyncExport(func)) {
          wasmTableMirror[funcPtr] = func = Asyncify.makeAsyncFunction(func);
        }
      }
      return func;
    };
  var invokeEntryPoint = async (ptr, arg) => {
      // An old thread on this worker may have been canceled without returning the
      // `runtimeKeepaliveCounter` to zero. Reset it now so the new thread won't
      // be affected.
      runtimeKeepaliveCounter = 0;
  
      // Same for noExitRuntime.  The default for pthreads should always be false
      // otherwise pthreads would never complete and attempts to pthread_join to
      // them would block forever.
      // pthreads can still choose to set `noExitRuntime` explicitly, or
      // call emscripten_unwind_to_js_event_loop to extend their lifetime beyond
      // their main function.  See comment in src/runtime_pthread.js for more.
      noExitRuntime = 0;
  
      // pthread entry points are always of signature 'void *ThreadMain(void *arg)'
      // Native codebases sometimes spawn threads with other thread entry point
      // signatures, such as void ThreadMain(void *arg), void *ThreadMain(), or
      // void ThreadMain().  That is not acceptable per C/C++ specification, but
      // x86 compiler ABI extensions enable that to work. If you find the
      // following line to crash, either change the signature to "proper" void
      // *ThreadMain(void *arg) form, or try linking with the Emscripten linker
      // flag -sEMULATE_FUNCTION_POINTER_CASTS to add in emulation for this x86
      // ABI extension.
  
      var result = ((a1) => Asyncify.makeAsyncFunction(getWasmTableEntry(ptr)).call(null, BigInt(a1)).then(Number))(arg);
  
      checkStackCookie();
      function finish(result) {
        // In MINIMAL_RUNTIME the noExitRuntime concept does not apply to
        // pthreads. To exit a pthread with live runtime, use the function
        // emscripten_unwind_to_js_event_loop() in the pthread body.
        if (keepRuntimeAlive()) {
          EXITSTATUS = result;
          return;
        }
        __emscripten_thread_exit(result);
      }
      result = await result;
      finish(result);
    };
  var noExitRuntime = true;

  var registerTLSInit = (tlsInitFunc) => PThread.tlsInitFunctions.push(tlsInitFunc);
  var warnOnce = (text) => {
      warnOnce.shown ||= {};
      if (!warnOnce.shown[text]) {
        warnOnce.shown[text] = 1;
        if (ENVIRONMENT_IS_NODE) text = 'warning: ' + text;
        err(text);
      }
    };

  /** @type {!Uint8Array} */
  var HEAPU8;
  var UTF8Decoder = globalThis.TextDecoder && new TextDecoder();
  
    /**
   * heapOrArray is either a regular array, or a JavaScript typed array view.
   * @param {number} idx
   * @param {number=} maxBytesToRead
   * @param {boolean=} ignoreNul
   * @return {number}
   */
  var findStringEnd = (heapOrArray, idx, maxBytesToRead, ignoreNul) => {
      var maxIdx = idx + maxBytesToRead;
      if (ignoreNul) return maxIdx;
      // TextDecoder needs to know the byte length in advance, it doesn't stop on
      // null terminator by itself.
      // As a tiny code save trick, compare idx against maxIdx using a negation,
      // so that maxBytesToRead=undefined/NaN means Infinity.
      while (heapOrArray[idx] && !(idx >= maxIdx)) ++idx;
      return idx;
    };
  
    /**
   * Given a pointer 'idx' to a null-terminated UTF8-encoded string in the given
   * array that contains uint8 values, returns a copy of that string as a
   * Javascript String object.
   * heapOrArray is either a regular array, or a JavaScript typed array view.
   * @param {number=} idx
   * @param {number=} maxBytesToRead
   * @param {boolean=} ignoreNul - If true, the function will not stop on a NUL character.
   * @return {string}
   */
  var UTF8ArrayToString = (heapOrArray, idx = 0, maxBytesToRead, ignoreNul) => {
  
      var endPtr = findStringEnd(heapOrArray, idx, maxBytesToRead, ignoreNul);
  
      // When using conditional TextDecoder, skip it for short strings as the overhead of the native call is not worth it.
      if (endPtr - idx > 16 && heapOrArray.buffer && UTF8Decoder) {
        return UTF8Decoder.decode(heapOrArray.buffer instanceof ArrayBuffer ? heapOrArray.subarray(idx, endPtr) : heapOrArray.slice(idx, endPtr));
      }
      var str = '';
      while (idx < endPtr) {
        // For UTF8 byte structure, see:
        // http://en.wikipedia.org/wiki/UTF-8#Description
        // https://www.ietf.org/rfc/rfc2279.txt
        // https://tools.ietf.org/html/rfc3629
        var u0 = heapOrArray[idx++];
        if (!(u0 & 0x80)) { str += String.fromCharCode(u0); continue; }
        var u1 = heapOrArray[idx++] & 63;
        if ((u0 & 0xE0) == 0xC0) { str += String.fromCharCode(((u0 & 31) << 6) | u1); continue; }
        var u2 = heapOrArray[idx++] & 63;
        if ((u0 & 0xF0) == 0xE0) {
          u0 = ((u0 & 15) << 12) | (u1 << 6) | u2;
        } else {
          if ((u0 & 0xF8) != 0xF0) warnOnce(`Invalid UTF-8 leading byte ${ptrToString(u0)} encountered when deserializing a UTF-8 string in wasm memory to a JS string!`);
          u0 = ((u0 & 7) << 18) | (u1 << 12) | (u2 << 6) | (heapOrArray[idx++] & 63);
        }
  
        if (u0 < 0x10000) {
          str += String.fromCharCode(u0);
        } else {
          var ch = u0 - 0x10000;
          str += String.fromCharCode(0xD800 | (ch >> 10), 0xDC00 | (ch & 0x3FF));
        }
      }
      return str;
    };
  var UTF8ToString_cache = {
  };
  
    /**
   * Given a pointer 'ptr' to a null-terminated UTF8-encoded string in the
   * emscripten HEAP, returns a copy of that string as a Javascript String object.
   *
   * @param {number} ptr
   * @param {number=} maxBytesToRead - An optional length that specifies the
   *   maximum number of bytes to read. You can omit this parameter to scan the
   *   string until the first 0 byte. If maxBytesToRead is passed, and the string
   *   at [ptr, ptr+maxBytesToReadr[ contains a null byte in the middle, then the
   *   string will cut short at that byte index.
   * @param {boolean=} ignoreNul - If true, the function will not stop on a NUL character.
   * @return {string}
   */
  var UTF8ToString = (ptr, maxBytesToRead, ignoreNul) => {
      assert(typeof ptr === 'number', `UTF8ToString expects a number (got ${typeof ptr})`);
  
      // Only cache full string reads (when maxBytesToRead is omitted).
      // We use `== null` here since its shorter than `=== undefined`
      var useCache = maxBytesToRead == null && ptr >= 33554432 && ptr < 35477528;
      if (useCache) {
        var rtn = UTF8ToString_cache[ptr];
        if (rtn != null) {
          return rtn;
        }
      }
  
      var rtn = ptr ? UTF8ArrayToString(HEAPU8, ptr, maxBytesToRead, ignoreNul) : '';
  
      if (useCache) {
        UTF8ToString_cache[ptr] = rtn;
      }
  
      return rtn;
    };
  function ___assert_fail(condition, filename, line, func) {
    condition = bigintToI53Checked(condition);
    filename = bigintToI53Checked(filename);
    func = bigintToI53Checked(func);
  
  return abort(`Assertion failed: ${UTF8ToString(condition)}, at: ` + [filename ? UTF8ToString(filename) : 'unknown filename', line, func ? UTF8ToString(func) : 'unknown function']);
  }
  function ___call_sighandler(fp, sig) {
    fp = bigintToI53Checked(fp);
  
  return getWasmTableEntry(fp)(sig);
  }
  
  function pthreadCreateProxied(pthread_ptr, attr, startRoutine, arg) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(2, 0, 1, pthread_ptr, attr, startRoutine, arg);
  return ___pthread_create_js(pthread_ptr, attr, startRoutine, arg)
  }
  
  var _emscripten_has_threading_support = () => !!globalThis.SharedArrayBuffer;
  function ___pthread_create_js(pthread_ptr, attr, startRoutine, arg) {
    pthread_ptr = bigintToI53Checked(pthread_ptr);
    attr = bigintToI53Checked(attr);
    startRoutine = bigintToI53Checked(startRoutine);
    arg = bigintToI53Checked(arg);
  
  
      if (!_emscripten_has_threading_support()) {
        dbg('pthread_create: environment does not support SharedArrayBuffer, pthreads are not available');
        return EAGAIN;
      }
  
      // List of JS objects that will transfer ownership to the Worker hosting the thread
      var transferList = [];
      var error = 0;
  
      // Synchronously proxy the thread creation to main thread if possible. If we
      // need to transfer ownership of objects, then proxy asynchronously via
      // postMessage.
      if (ENVIRONMENT_IS_PTHREAD && (!transferList.length || error)) {
        return pthreadCreateProxied(pthread_ptr, attr, startRoutine, arg);
      }
  
      // If on the main thread, and accessing Canvas/OffscreenCanvas failed, abort
      // with the detected error.
      if (error) return error;
  
      var threadParams = {
        startRoutine,
        pthread_ptr,
        arg,
        transferList,
      };
  
      if (ENVIRONMENT_IS_PTHREAD) {
        // The prepopulated pool of web workers that can host pthreads is stored
        // in the main JS thread. Therefore if a pthread is attempting to spawn a
        // new thread, the thread creation must be deferred to the main JS thread.
        threadParams.cmd = CMD_SPAWN_THREAD;
        postMessage(threadParams, transferList);
        // When we defer thread creation this way, we have no way to detect thread
        // creation synchronously today, so we have to assume success and return 0.
        return 0;
      }
  
      // We are the main thread, so we have the pthread warmup pool in this
      // thread and can fire off JS thread creation directly ourselves.
      return spawnThread(threadParams);
    ;
  }
  const AT_EACCESS = 512;
  const EACCES = 2;
  const EINVAL = 28;
  const ENOENT = 44;
  const EBADF = 8;
  const EBUSY = 10;
  const EEXIST = 20;
  const EFBIG = 22;
  const EIO = 29;
  const EISDIR = 31;
  const ELOOP = 32;
  const EMFILE = 33;
  const EMLINK = 34;
  const ENODEV = 43;
  const ENOMEM = 48;
  const ENOSYS = 52;
  const ENOTDIR = 54;
  const ENOTEMPTY = 55;
  const ENOTTY = 59;
  const EPERM = 63;
  var ERRNO_CODES = {
      'EPERM': 63,
      'ENOENT': 44,
      'ESRCH': 71,
      'EINTR': 27,
      'EIO': 29,
      'ENXIO': 60,
      'E2BIG': 1,
      'ENOEXEC': 45,
      'EBADF': 8,
      'ECHILD': 12,
      'EAGAIN': 6,
      'EWOULDBLOCK': 6,
      'ENOMEM': 48,
      'EACCES': 2,
      'EFAULT': 21,
      'ENOTBLK': 105,
      'EBUSY': 10,
      'EEXIST': 20,
      'EXDEV': 75,
      'ENODEV': 43,
      'ENOTDIR': 54,
      'EISDIR': 31,
      'EINVAL': 28,
      'ENFILE': 41,
      'EMFILE': 33,
      'ENOTTY': 59,
      'ETXTBSY': 74,
      'EFBIG': 22,
      'ENOSPC': 51,
      'ESPIPE': 70,
      'EROFS': 69,
      'EMLINK': 34,
      'EPIPE': 64,
      'EDOM': 18,
      'ERANGE': 68,
      'ENOMSG': 49,
      'EIDRM': 24,
      'ECHRNG': 106,
      'EL2NSYNC': 156,
      'EL3HLT': 107,
      'EL3RST': 108,
      'ELNRNG': 109,
      'EUNATCH': 110,
      'ENOCSI': 111,
      'EL2HLT': 112,
      'EDEADLK': 16,
      'ENOLCK': 46,
      'EBADE': 113,
      'EBADR': 114,
      'EXFULL': 115,
      'ENOANO': 104,
      'EBADRQC': 103,
      'EBADSLT': 102,
      'EDEADLOCK': 16,
      'EBFONT': 101,
      'ENOSTR': 100,
      'ENODATA': 116,
      'ETIME': 117,
      'ENOSR': 118,
      'ENONET': 119,
      'ENOPKG': 120,
      'EREMOTE': 121,
      'ENOLINK': 47,
      'EADV': 122,
      'ESRMNT': 123,
      'ECOMM': 124,
      'EPROTO': 65,
      'EMULTIHOP': 36,
      'EDOTDOT': 125,
      'EBADMSG': 9,
      'ENOTUNIQ': 126,
      'EBADFD': 127,
      'EREMCHG': 128,
      'ELIBACC': 129,
      'ELIBBAD': 130,
      'ELIBSCN': 131,
      'ELIBMAX': 132,
      'ELIBEXEC': 133,
      'ENOSYS': 52,
      'ENOTEMPTY': 55,
      'ENAMETOOLONG': 37,
      'ELOOP': 32,
      'EOPNOTSUPP': 138,
      'EPFNOSUPPORT': 139,
      'ECONNRESET': 15,
      'ENOBUFS': 42,
      'EAFNOSUPPORT': 5,
      'EPROTOTYPE': 67,
      'ENOTSOCK': 57,
      'ENOPROTOOPT': 50,
      'ESHUTDOWN': 140,
      'ECONNREFUSED': 14,
      'EADDRINUSE': 3,
      'ECONNABORTED': 13,
      'ENETUNREACH': 40,
      'ENETDOWN': 38,
      'ETIMEDOUT': 73,
      'EHOSTDOWN': 142,
      'EHOSTUNREACH': 23,
      'EINPROGRESS': 26,
      'EALREADY': 7,
      'EDESTADDRREQ': 17,
      'EMSGSIZE': 35,
      'EPROTONOSUPPORT': 66,
      'ESOCKTNOSUPPORT': 137,
      'EADDRNOTAVAIL': 4,
      'ENETRESET': 39,
      'EISCONN': 30,
      'ENOTCONN': 53,
      'ETOOMANYREFS': 141,
      'EUSERS': 136,
      'EDQUOT': 19,
      'ESTALE': 72,
      'ENOTSUP': 138,
      'ENOMEDIUM': 148,
      'EILSEQ': 25,
      'EOVERFLOW': 61,
      'ECANCELED': 11,
      'ENOTRECOVERABLE': 56,
      'EOWNERDEAD': 62,
      'ESTRPIPE': 135,
    };
  const ESPIPE = 70;
  const EXDEV = 75;
  const FS_MAX_OPEN_FDS = 4096;
  var FS_createDataFile = (...args) => FS.createDataFile(...args);
  var preloadPlugins = [];
  var FS_handledByPreloadPlugin = async (byteArray, fullname) => {
      // Ensure plugins are ready.
      if (typeof Browser !== 'undefined') Browser.init();
  
      for (var plugin of preloadPlugins) {
        if (plugin['canHandle'](fullname)) {
          assert(plugin['handle'].constructor.name === 'AsyncFunction', 'Filesystem plugin handlers must be async functions (See #24914)')
          return plugin['handle'](byteArray, fullname);
        }
      }
      // If no plugin handled this file then return the original/unmodified
      // byteArray.
      return byteArray;
    };
  var PATH = {
  isAbs:(path) => path.charAt(0) === '/',
  splitPath:(filename) => {
        var splitPathRe = /^(\/?|)([\s\S]*?)((?:\.{1,2}|[^\/]+?|)(\.[^.\/]*|))(?:[\/]*)$/;
        return splitPathRe.exec(filename).slice(1);
      },
  normalizeArray:(parts, allowAboveRoot) => {
        // if the path tries to go above the root, `up` ends up > 0
        var up = 0;
        for (var i = parts.length - 1; i >= 0; i--) {
          var last = parts[i];
          if (last === '.') {
            parts.splice(i, 1);
          } else if (last === '..') {
            parts.splice(i, 1);
            up++;
          } else if (up) {
            parts.splice(i, 1);
            up--;
          }
        }
        // if the path is allowed to go above the root, restore leading ..s
        if (allowAboveRoot) {
          for (; up; up--) {
            parts.unshift('..');
          }
        }
        return parts;
      },
  normalize:(path) => {
        var isAbsolute = PATH.isAbs(path),
            trailingSlash = path.slice(-1) === '/';
        // Normalize the path
        path = PATH.normalizeArray(path.split('/').filter((p) => !!p), !isAbsolute).join('/');
        if (!path && !isAbsolute) {
          path = '.';
        }
        if (path && trailingSlash) {
          path += '/';
        }
        return (isAbsolute ? '/' : '') + path;
      },
  dirname:(path) => {
        var result = PATH.splitPath(path),
            root = result[0],
            dir = result[1];
        if (!root && !dir) {
          // No dirname whatsoever
          return '.';
        }
        if (dir) {
          // It has a dirname, strip trailing slash
          dir = dir.slice(0, -1);
        }
        return root + dir;
      },
  basename:(path) => path && path.match(/([^\/]+|\/)\/*$/)[1],
join:(...paths) => PATH.normalize(paths.join('/')),
join2:(l, r) => PATH.normalize(l + '/' + r),
};
var PATH_FS = {
resolve:(...args) => {
      var resolvedPath = '',
        resolvedAbsolute = false;
      for (var i = args.length - 1; i >= -1 && !resolvedAbsolute; i--) {
        var path = (i >= 0) ? args[i] : FS.cwd();
        // Skip empty and invalid entries
        if (typeof path !== 'string') {
          throw new TypeError('Arguments to path.resolve must be strings');
        } else if (!path) {
          return ''; // an invalid portion invalidates the whole thing
        }
        resolvedPath = path + '/' + resolvedPath;
        resolvedAbsolute = PATH.isAbs(path);
      }
      // At this point the path should be resolved to a full absolute path, but
      // handle relative paths to be safe (might happen when process.cwd() fails)
      resolvedPath = PATH.normalizeArray(resolvedPath.split('/').filter((p) => !!p), !resolvedAbsolute).join('/');
      return ((resolvedAbsolute ? '/' : '') + resolvedPath) || '.';
    },
relative:(from, to) => {
      from = PATH_FS.resolve(from).slice(1);
      to = PATH_FS.resolve(to).slice(1);
      function trim(arr) {
        var start = 0;
        for (; start < arr.length; start++) {
          if (arr[start] !== '') break;
        }
        var end = arr.length - 1;
        for (; end >= 0; end--) {
          if (arr[end] !== '') break;
        }
        if (start > end) return [];
        return arr.slice(start, end - start + 1);
      }
      var fromParts = trim(from.split('/'));
      var toParts = trim(to.split('/'));
      var length = Math.min(fromParts.length, toParts.length);
      var samePartsLength = length;
      for (var i = 0; i < length; i++) {
        if (fromParts[i] !== toParts[i]) {
          samePartsLength = i;
          break;
        }
      }
      var outputParts = [];
      for (var i = samePartsLength; i < fromParts.length; i++) {
        outputParts.push('..');
      }
      outputParts = outputParts.concat(toParts.slice(samePartsLength));
      return outputParts.join('/');
    },
};
var asyncLoad = async (url) => {
    var arrayBuffer = await readAsync(url);
    assert(arrayBuffer, `Loading data file "${url}" failed (no arrayBuffer).`);
    return new Uint8Array(arrayBuffer);
  };
var getUniqueRunDependency = (id) => {
    var orig = id;
    while (1) {
      if (!runDependencyTracking[id]) return id;
      id = orig + Math.random();
    }
  };
var FS_preloadFile = async (parent, name, url, canRead = undefined, canWrite = undefined, dontCreateFile = undefined, canOwn = undefined, preFinish = undefined) => {
    // TODO we should allow people to just pass in a complete filename instead
    // of parent and name being that we just join them anyways
    var fullname = name ? PATH_FS.resolve(PATH.join2(parent, name)) : parent;
    var dep = getUniqueRunDependency(`cp ${fullname}`); // might have several active requests for the same fullname
    addRunDependency(dep);

    try {
      var byteArray = url;
      if (typeof url === 'string') {
        byteArray = await asyncLoad(url);
      }

      byteArray = await FS_handledByPreloadPlugin(byteArray, fullname);
      preFinish?.();
      if (!dontCreateFile) {
        FS_createDataFile(parent, name, byteArray, canRead, canWrite, canOwn);
      }
    } finally {
      removeRunDependency(dep);
    }
  };
var FS_createPreloadedFile = (parent, name, url, canRead = undefined, canWrite = undefined, onload = undefined, onerror = undefined, dontCreateFile = undefined, canOwn = undefined, preFinish = undefined) => {
    FS_preloadFile(parent, name, url, canRead, canWrite, dontCreateFile, canOwn, preFinish).then(onload).catch(onerror);
  };
var lengthBytesUTF8 = (str) => {
    var len = 0;
    for (var i = 0; i < str.length; ++i) {
      var u = str.codePointAt(i);
      if (u <= 0x7F) {
        len++;
      } else if (u <= 0x7FF) {
        len += 2;
      } else if (u <= 0xFFFF) {
        len += 3;
      } else {
        len += 4;
        // Gotcha: if codePoint is over 0xFFFF, it is represented as a surrogate pair in UTF-16.
        // We need to manually skip over the second code unit for correct iteration.
        i++;
      }
    }
    return len;
  };
var stringToUTF8Array = (str, heap, outIdx, maxBytesToWrite) => {
    assert(typeof str === 'string', `stringToUTF8Array expects a string (got ${typeof str})`);
    // Parameter maxBytesToWrite is not optional. Negative values, 0, null,
    // undefined and false each don't write out any bytes.
    if (!(maxBytesToWrite > 0))
      return 0;

    var startIdx = outIdx;
    var endIdx = outIdx + maxBytesToWrite - 1; // -1 for string null terminator.
    for (var i = 0; i < str.length; ++i) {
      // For UTF8 byte structure, see http://en.wikipedia.org/wiki/UTF-8#Description
      // and https://www.ietf.org/rfc/rfc2279.txt
      // and https://tools.ietf.org/html/rfc3629
      var u = str.codePointAt(i);
      if (u <= 0x7F) {
        if (outIdx >= endIdx) break;
        heap[outIdx++] = u;
      } else if (u <= 0x7FF) {
        if (outIdx + 1 >= endIdx) break;
        heap[outIdx++] = 0xC0 | (u >> 6);
        heap[outIdx++] = 0x80 | (u & 63);
      } else if (u <= 0xFFFF) {
        if (outIdx + 2 >= endIdx) break;
        heap[outIdx++] = 0xE0 | (u >> 12);
        heap[outIdx++] = 0x80 | ((u >> 6) & 63);
        heap[outIdx++] = 0x80 | (u & 63);
      } else {
        if (outIdx + 3 >= endIdx) break;
        if (u > 0x10FFFF) warnOnce(`Invalid Unicode code point ${ptrToString(u)} encountered when serializing a JS string to a UTF-8 string in wasm memory! (Valid unicode code points should be in range 0-0x10FFFF).`);
        heap[outIdx++] = 0xF0 | (u >> 18);
        heap[outIdx++] = 0x80 | ((u >> 12) & 63);
        heap[outIdx++] = 0x80 | ((u >> 6) & 63);
        heap[outIdx++] = 0x80 | (u & 63);
        // Gotcha: if codePoint is over 0xFFFF, it is represented as a surrogate pair in UTF-16.
        // We need to manually skip over the second code unit for correct iteration.
        i++;
      }
    }
    // Null-terminate the pointer to the buffer.
    heap[outIdx] = 0;
    return outIdx - startIdx;
  };
/** @type {function(string, boolean=, number=)} */
  var intArrayFromString = (stringy, dontAddNull, length) => {
      var len = length > 0 ? length : lengthBytesUTF8(stringy)+1;
      var u8array = new Array(len);
      var numBytesWritten = stringToUTF8Array(stringy, u8array, 0, u8array.length);
      if (dontAddNull) u8array.length = numBytesWritten;
      return u8array;
    };
  var FS_fileDataToTypedArray = (data) => {
      if (typeof data === 'string') {
        data = intArrayFromString(data, true);
      }
      if (!data.subarray) {
        data = new Uint8Array(data);
      }
      return data;
    };
  const S_IRUGO = 292;
  const S_IWUGO = 146;
  const S_IXUGO = 73;
  var FS_getMode = (canRead, canWrite) => {
      var mode = 0;
      if (canRead) mode |= S_IRUGO | S_IXUGO;
      if (canWrite) mode |= S_IWUGO;
      return mode;
    };
  const O_APPEND = 1024;
  const O_CREAT = 64;
  const O_RDONLY = 0;
  const O_RDWR = 2;
  const O_TRUNC = 512;
  const O_WRONLY = 1;
  var FS_modeStringToFlags = (str) => {
      if (typeof str !== 'string') return str;
      var flagModes = {
        'r': O_RDONLY,
        'r+': O_RDWR,
        'w': O_TRUNC | O_CREAT | O_WRONLY,
        'w+': O_TRUNC | O_CREAT | O_RDWR,
        'a': O_APPEND | O_CREAT | O_WRONLY,
        'a+': O_APPEND | O_CREAT | O_RDWR,
      };
      var flags = flagModes[str];
      if (typeof flags === 'undefined') {
        throw new Error(`Unknown file open mode: ${str}`);
      }
      return flags;
    };
  const IDBFS_DB_STORE_NAME = "FILE_DATA";
  const IDBFS_DB_VERSION = 21;
  const MAP_PRIVATE = 2;
  const SEEK_CUR = 1;
  const SEEK_END = 2;
  const S_IFDIR = 16384;
  const S_IFLNK = 40960;
  const S_IRWXUGO = 511;
  var alignMemory = (size, alignment) => {
      assert(alignment, 'alignment argument is required');
      return Math.ceil(size / alignment) * alignment;
    };
  var zeroMemory = (ptr, size) => HEAPU8.fill(0, ptr, ptr + size);
  var mmapAlloc = (size) => {
      size = alignMemory(size, 65536);
      var ptr = _emscripten_builtin_memalign(65536, size);
      if (ptr) zeroMemory(ptr, size);
      return ptr;
    };
  var MEMFS = {
  ops_table:null,
  mount(mount) {
        return MEMFS.createNode(null, '/', S_IFDIR | S_IRWXUGO, 0);
      },
  createNode(parent, name, mode, dev = undefined) {
        if (FS.isBlkdev(mode) || FS.isFIFO(mode)) {
          // not supported
          throw new FS.ErrnoError(EPERM);
        }
        MEMFS.ops_table ||= {
          dir: {
            node: {
              getattr: MEMFS.node_ops.getattr,
              setattr: MEMFS.node_ops.setattr,
              lookup: MEMFS.node_ops.lookup,
              mknod: MEMFS.node_ops.mknod,
              rename: MEMFS.node_ops.rename,
              unlink: MEMFS.node_ops.unlink,
              rmdir: MEMFS.node_ops.rmdir,
              readdir: MEMFS.node_ops.readdir,
              symlink: MEMFS.node_ops.symlink
            },
            stream: {
              llseek: MEMFS.stream_ops.llseek
            }
          },
          file: {
            node: {
              getattr: MEMFS.node_ops.getattr,
              setattr: MEMFS.node_ops.setattr
            },
            stream: {
              llseek: MEMFS.stream_ops.llseek,
              read: MEMFS.stream_ops.read,
              write: MEMFS.stream_ops.write,
              mmap: MEMFS.stream_ops.mmap,
              msync: MEMFS.stream_ops.msync
            }
          },
          link: {
            node: {
              getattr: MEMFS.node_ops.getattr,
              setattr: MEMFS.node_ops.setattr,
              readlink: MEMFS.node_ops.readlink
            },
            stream: {}
          },
          chrdev: {
            node: {
              getattr: MEMFS.node_ops.getattr,
              setattr: MEMFS.node_ops.setattr
            },
            stream: FS.chrdev_stream_ops
          }
        };
        var node = FS.createNode(parent, name, mode, dev);
        if (FS.isDir(node.mode)) {
          node.node_ops = MEMFS.ops_table.dir.node;
          node.stream_ops = MEMFS.ops_table.dir.stream;
          node.contents = {};
        } else if (FS.isFile(node.mode)) {
          node.node_ops = MEMFS.ops_table.file.node;
          node.stream_ops = MEMFS.ops_table.file.stream;
          // The actual number of bytes used in the typed array, as opposed to
          // contents.length which gives the whole capacity.
          node.usedBytes = 0;
          // The byte data of the file is stored in a typed array.
          // Note: typed arrays are not resizable like normal JS arrays are, so
          // there is a small penalty involved for appending file writes that
          // continuously grow a file similar to std::vector capacity vs used.
          node.contents = MEMFS.emptyFileContents ??= new Uint8Array(0);
        } else if (FS.isLink(node.mode)) {
          node.node_ops = MEMFS.ops_table.link.node;
          node.stream_ops = MEMFS.ops_table.link.stream;
        } else if (FS.isChrdev(node.mode)) {
          node.node_ops = MEMFS.ops_table.chrdev.node;
          node.stream_ops = MEMFS.ops_table.chrdev.stream;
        }
        node.atime = node.mtime = node.ctime = Date.now();
        // add the new node to the parent
        if (parent) {
          parent.contents[name] = node;
          parent.atime = parent.mtime = parent.ctime = node.atime;
        }
        return node;
      },
  getFileDataAsTypedArray(node) {
        assert(FS.isFile(node.mode), 'getFileDataAsTypedArray called on non-file');
        return node.contents.subarray(0, node.usedBytes); // Make sure to not return excess unused bytes.
      },
  expandFileStorage(node, newCapacity) {
        var prevCapacity = node.contents.length;
        if (prevCapacity >= newCapacity) return; // No need to expand, the storage was already large enough.
        // Don't expand strictly to the given requested limit if it's only a very
        // small increase, but instead geometrically grow capacity.
        // For small filesizes (<1MB), perform size*2 geometric increase, but for
        // large sizes, do a much more conservative size*1.125 increase to avoid
        // overshooting the allocation cap by a very large margin.
        const CAPACITY_DOUBLING_MAX = 1024 * 1024;
        newCapacity = Math.max(newCapacity, (prevCapacity * (prevCapacity < CAPACITY_DOUBLING_MAX ? 2.0 : 1.125)) >>> 0);
        if (prevCapacity) newCapacity = Math.max(newCapacity, 256); // At minimum allocate 256b for each file when expanding.
        var oldContents = MEMFS.getFileDataAsTypedArray(node);
        node.contents = new Uint8Array(newCapacity); // Allocate new storage.
        node.contents.set(oldContents);
      },
  resizeFileStorage(node, newSize) {
        if (node.usedBytes == newSize) return;
        var oldContents = node.contents;
        node.contents = new Uint8Array(newSize); // Allocate new storage.
        node.contents.set(oldContents.subarray(0, Math.min(newSize, node.usedBytes))); // Copy old data over to the new storage.
        node.usedBytes = newSize;
      },
  node_ops:{
  getattr(node) {
          var attr = {};
          // device numbers reuse inode numbers.
          attr.dev = FS.isChrdev(node.mode) ? node.id : 1;
          attr.ino = node.id;
          attr.mode = node.mode;
          attr.nlink = 1;
          attr.uid = 0;
          attr.gid = 0;
          attr.rdev = node.rdev;
          if (FS.isDir(node.mode)) {
            attr.size = 4096;
          } else if (FS.isFile(node.mode)) {
            attr.size = node.usedBytes;
          } else if (FS.isLink(node.mode)) {
            attr.size = node.link.length;
          } else {
            attr.size = 0;
          }
          attr.atime = new Date(node.atime);
          attr.mtime = new Date(node.mtime);
          attr.ctime = new Date(node.ctime);
          // NOTE: In our implementation, st_blocks = Math.ceil(st_size/st_blksize),
          //       but this is not required by the standard.
          attr.blksize = 4096;
          attr.blocks = Math.ceil(attr.size / attr.blksize);
          return attr;
        },
  setattr(node, attr) {
          for (const key of ['mode', 'atime', 'mtime', 'ctime']) {
            if (attr[key] != null) {
              node[key] = attr[key];
            }
          }
          if (attr.size !== undefined) {
            MEMFS.resizeFileStorage(node, attr.size);
          }
        },
  lookup(parent, name) {
          throw new FS.ErrnoError(ENOENT);
        },
  mknod(parent, name, mode, dev = undefined) {
          return MEMFS.createNode(parent, name, mode, dev);
        },
  rename(old_node, new_dir, new_name) {
          var new_node;
          try {
            new_node = FS.lookupNode(new_dir, new_name);
          } catch (e) {}
          if (new_node && FS.isDir(old_node.mode)) {
            // if we're overwriting a directory at new_name, make sure it's empty.
            for (var i in new_node.contents) {
              throw new FS.ErrnoError(ENOTEMPTY);
            }
          }
          // do the internal rewiring
          delete old_node.parent.contents[old_node.name];
          new_dir.contents[new_name] = old_node;
          old_node.name = new_name;
          new_dir.ctime = new_dir.mtime = old_node.parent.ctime = old_node.parent.mtime = Date.now();
        },
  unlink(parent, name) {
          delete parent.contents[name];
          parent.ctime = parent.mtime = Date.now();
        },
  rmdir(parent, name) {
          var node = FS.lookupNode(parent, name);
          for (var i in node.contents) {
            throw new FS.ErrnoError(ENOTEMPTY);
          }
          delete parent.contents[name];
          parent.ctime = parent.mtime = Date.now();
        },
  readdir(node) {
          return ['.', '..', ...Object.keys(node.contents)];
        },
  symlink(parent, newname, oldpath) {
          var node = MEMFS.createNode(parent, newname, S_IRWXUGO | S_IFLNK, 0);
          node.link = oldpath;
          return node;
        },
  readlink(node) {
          if (!FS.isLink(node.mode)) {
            throw new FS.ErrnoError(EINVAL);
          }
          return node.link;
        },
  },
  stream_ops:{
  read(stream, buffer, offset, length, position) {
          var contents = stream.node.contents;
          if (position >= stream.node.usedBytes) return 0;
          var size = Math.min(stream.node.usedBytes - position, length);
          assert(size >= 0);
          buffer.set(contents.subarray(position, position + size), offset);
          return size;
        },
  write(stream, buffer, offset, length, position, canOwn) {
          assert(buffer.subarray, 'FS.write expects a TypedArray');
  
          if (!length) return 0;
          var node = stream.node;
          node.mtime = node.ctime = Date.now();
  
          if (canOwn) {
            assert(!position, 'canOwn must imply no weird position inside the file');
            node.contents = buffer.subarray(offset, offset + length);
            node.usedBytes = length;
          } else if (!node.usedBytes && !position) { // If this is a simple first write to an empty file, do a fast set since we don't need to care about old data.
            node.contents = buffer.slice(offset, offset + length);
            node.usedBytes = length;
          } else {
            MEMFS.expandFileStorage(node, position+length);
            // Use typed array write which is available.
            node.contents.set(buffer.subarray(offset, offset + length), position);
            node.usedBytes = Math.max(node.usedBytes, position + length);
          }
          return length;
        },
  llseek(stream, offset, whence) {
          var position = offset;
          if (whence === SEEK_CUR) {
            position += stream.position;
          } else if (whence === SEEK_END) {
            if (FS.isFile(stream.node.mode)) {
              position += stream.node.usedBytes;
            }
          }
          if (position < 0) {
            throw new FS.ErrnoError(EINVAL);
          }
          return position;
        },
  mmap(stream, length, position, prot, flags) {
          if (!FS.isFile(stream.node.mode)) {
            throw new FS.ErrnoError(ENODEV);
          }
          var ptr;
          var allocated;
          var contents = stream.node.contents;
          // Only make a new copy when MAP_PRIVATE is specified.
          if (!(flags & MAP_PRIVATE) && contents.buffer === HEAP8.buffer) {
            // We can't emulate MAP_SHARED when the file is not backed by the
            // buffer we're mapping to (e.g. the HEAP buffer).
            allocated = false;
            ptr = contents.byteOffset;
          } else {
            allocated = true;
            ptr = mmapAlloc(length);
            if (!ptr) {
              throw new FS.ErrnoError(ENOMEM);
            }
            if (contents) {
              // Try to avoid unnecessary slices.
              if (position > 0 || position + length < contents.length) {
                if (contents.subarray) {
                  contents = contents.subarray(position, position + length);
                } else {
                  contents = contents.slice(position, position + length);
                }
              }
              HEAP8.set(contents, ptr);
            }
          }
          return { ptr, allocated };
        },
  msync(stream, buffer, offset, length, mmapFlags) {
          MEMFS.stream_ops.write(stream, buffer, 0, length, offset, false);
          // should we check if bytesWritten and length are the same?
          return 0;
        },
  },
  };
  var IDBFS = {
  dbs:new Map,
  indexedDB:() => {
        assert(typeof indexedDB !== 'undefined', 'IDBFS used, but indexedDB not supported');
        return indexedDB;
      },
  queuePersist:(mount) => {
        function onPersistComplete() {
          if (mount.idbPersistState === 'again') startPersist(); // If a new sync request has appeared in between, kick off a new sync
          else {
            mount.idbPersistState = 0; // Otherwise reset sync state back to idle to wait for a new sync later
            IDBFS.onAutoPersistStateChanged?.(false);
          }
        }
        function startPersist() {
          mount.idbPersistState = 'idb'; // Mark that we are currently running a sync operation
          IDBFS.onAutoPersistStateChanged?.(true);
          IDBFS.syncfs(mount, /*populate:*/false, onPersistComplete);
        }
  
        if (!mount.idbPersistState) {
          // Programs typically write/copy/move multiple files in the in-memory
          // filesystem within a single app frame, so when a filesystem sync
          // command is triggered, do not start it immediately, but only after
          // the current frame is finished. This way all the modified files
          // inside the main loop tick will be batched up to the same sync.
          mount.idbPersistState = setTimeout(startPersist, 0);
        } else if (mount.idbPersistState === 'idb') {
          // There is an active IndexedDB sync operation in-flight, but we now
          // have accumulated more files to sync. We should therefore queue up
          // a new sync after the current one finishes so that all writes
          // will be properly persisted.
          mount.idbPersistState = 'again';
        }
      },
  mount:(mount) => {
        // reuse core MEMFS functionality
        var mnt = MEMFS.mount(mount);
        // If the automatic IDBFS persistence option has been selected, then automatically persist
        // all modifications to the filesystem as they occur.
        if (mount?.opts?.autoPersist) {
          mount.idbPersistState = 0; // IndexedDB sync starts in idle state
          var memfs_node_ops = mnt.node_ops;
          mnt.node_ops = {...mnt.node_ops}; // Clone node_ops to inject write tracking
          mnt.node_ops.mknod = (parent, name, mode, dev) => {
            var node = memfs_node_ops.mknod(parent, name, mode, dev);
            // Propagate injected node_ops to the newly created child node
            node.node_ops = mnt.node_ops;
            // Remember for each IDBFS node which IDBFS mount point they came from so we know which mount to persist on modification.
            node.idbfs_mount = mnt.mount;
            // Remember original MEMFS stream_ops for this node
            node.memfs_stream_ops = node.stream_ops;
            // Clone stream_ops to inject write tracking
            node.stream_ops = {...node.stream_ops};
  
            // Track all file writes
            node.stream_ops.write = (stream, buffer, offset, length, position, canOwn) => {
              // This file has been modified, we must persist IndexedDB when this file closes
              stream.node.isModified = true;
              return node.memfs_stream_ops.write(stream, buffer, offset, length, position, canOwn);
            };
  
            // Persist IndexedDB on file close
            node.stream_ops.close = (stream) => {
              var n = stream.node;
              if (n.isModified) {
                IDBFS.queuePersist(n.idbfs_mount);
                n.isModified = false;
              }
              if (n.memfs_stream_ops.close) return n.memfs_stream_ops.close(stream);
            };
  
            // Persist the node we just created to IndexedDB
            IDBFS.queuePersist(mnt.mount);
  
            return node;
          };
          // Also kick off persisting the filesystem on other operations that modify the filesystem.
          mnt.node_ops.rmdir   = (...args) => (IDBFS.queuePersist(mnt.mount), memfs_node_ops.rmdir(...args));
          mnt.node_ops.symlink = (...args) => (IDBFS.queuePersist(mnt.mount), memfs_node_ops.symlink(...args));
          mnt.node_ops.unlink  = (...args) => (IDBFS.queuePersist(mnt.mount), memfs_node_ops.unlink(...args));
          mnt.node_ops.rename  = (...args) => (IDBFS.queuePersist(mnt.mount), memfs_node_ops.rename(...args));
        }
        return mnt;
      },
  syncfs:(mount, populate, callback) => {
        IDBFS.getLocalSet(mount, (err, local) => {
          if (err) return callback(err);
  
          IDBFS.getRemoteSet(mount, (err, remote) => {
            if (err) return callback(err);
  
            var src = populate ? remote : local;
            var dst = populate ? local : remote;
  
            IDBFS.reconcile(src, dst, callback);
          });
        });
      },
  quit:() => {
        for (var value of IDBFS.dbs.values()) {
          value.close();
        }
        IDBFS.dbs.clear();
      },
  getDB:(name, callback) => {
        // check the cache first
        var db = IDBFS.dbs.get(name);
        if (db) {
          return callback(null, db);
        }
  
        var req;
        try {
          req = IDBFS.indexedDB().open(name, IDBFS_DB_VERSION);
        } catch (e) {
          return callback(e);
        }
        if (!req) {
          return callback('Unable to connect to IndexedDB');
        }
        req.onupgradeneeded = (e) => {
          var db = /** @type {IDBDatabase} */ (e.target.result);
          var transaction = e.target.transaction;
  
          var fileStore;
  
          if (db.objectStoreNames.contains(IDBFS_DB_STORE_NAME)) {
            fileStore = transaction.objectStore(IDBFS_DB_STORE_NAME);
          } else {
            fileStore = db.createObjectStore(IDBFS_DB_STORE_NAME);
          }
  
          if (!fileStore.indexNames.contains('timestamp')) {
            fileStore.createIndex('timestamp', 'timestamp', { unique: false });
          }
        };
        req.onsuccess = () => {
          db = /** @type {IDBDatabase} */ (req.result);
  
          // add to the cache
          IDBFS.dbs.set(name, db);
          callback(null, db);
        };
        req.onerror = (e) => {
          callback(e.target.error);
          e.preventDefault();
        };
      },
  getLocalSet:(mount, callback) => {
        var entries = new Map();
  
        function isRealDir(p) {
          return p !== '.' && p !== '..';
        };
        function toAbsolute(root) {
          return (p) => PATH.join2(root, p);
        };
  
        var check = FS.readdir(mount.mountpoint).filter(isRealDir).map(toAbsolute(mount.mountpoint));
  
        while (check.length) {
          var path = check.pop();
          var stat;
  
          try {
            stat = FS.lstat(path);
          } catch (e) {
            return callback(e);
          }
  
          if (FS.isDir(stat.mode)) {
            check.push(...FS.readdir(path).filter(isRealDir).map(toAbsolute(path)));
          }
  
          entries.set(path, { 'timestamp': stat.mtime });
        }
  
        return callback(null, { type: 'local', entries });
      },
  getRemoteSet:(mount, callback) => {
        var entries = new Map();
  
        IDBFS.getDB(mount.mountpoint, (err, db) => {
          if (err) return callback(err);
  
          try {
            var transaction = db.transaction([IDBFS_DB_STORE_NAME], 'readonly');
            transaction.onerror = (e) => {
              callback(e.target.error);
              e.preventDefault();
            };
  
            var store = transaction.objectStore(IDBFS_DB_STORE_NAME);
            var index = store.index('timestamp');
  
            index.openKeyCursor().onsuccess = (event) => {
              var cursor = event.target.result;
  
              if (!cursor) {
                return callback(null, { type: 'remote', db, entries });
              }
  
              entries.set(cursor.primaryKey, { 'timestamp': cursor.key });
  
              cursor.continue();
            };
          } catch (e) {
            return callback(e);
          }
        });
      },
  loadLocalEntry:(path, callback) => {
        var stat, node;
  
        try {
          var lookup = FS.lookupPath(path);
          node = lookup.node;
          stat = FS.lstat(path);
        } catch (e) {
          return callback(e);
        }
  
        if (FS.isDir(stat.mode)) {
          return callback(null, { 'timestamp': stat.mtime, 'mode': stat.mode });
        } else if (FS.isLink(stat.mode)) {
          return callback(null, { 'timestamp': stat.mtime, 'mode': stat.mode, 'link': node.link, });
        } else if (FS.isFile(stat.mode)) {
          // Performance consideration: storing a normal JavaScript array to a IndexedDB is much slower than storing a typed array.
          // Therefore always convert the file contents to a typed array first before writing the data to IndexedDB.
          node.contents = MEMFS.getFileDataAsTypedArray(node);
          return callback(null, { 'timestamp': stat.mtime, 'mode': stat.mode, 'contents': node.contents });
        } else {
          return callback(new Error('node type not supported'));
        }
      },
  storeLocalEntry:(path, entry, callback) => {
        try {
          if (FS.isDir(entry['mode'])) {
            FS.mkdirTree(path, entry['mode']);
          } else if (FS.isLink(entry['mode'])) {
            FS.symlink(entry['link'], path);
          } else if (FS.isFile(entry['mode'])) {
            FS.writeFile(path, entry['contents'], { canOwn: true });
          } else {
            return callback(new Error('node type not supported'));
          }
  
          FS.chmod(path, entry['mode']);
          FS.utime(path, entry['timestamp'], entry['timestamp']);
        } catch (e) {
          return callback(e);
        }
  
        callback(null);
      },
  removeLocalEntry:(path, callback) => {
        try {
          var stat = FS.lstat(path);
  
          if (FS.isDir(stat.mode)) {
            FS.rmdir(path);
          } else {
            FS.unlink(path);
          }
        } catch (e) {
          return callback(e);
        }
  
        callback(null);
      },
  loadRemoteEntry:(store, path, callback) => {
        var req = store.get(path);
        req.onsuccess = (event) => callback(null, event.target.result);
        req.onerror = (e) => {
          callback(e.target.error);
          e.preventDefault();
        };
      },
  storeRemoteEntry:(store, path, entry, callback) => {
        try {
          var req = store.put(entry, path);
        } catch (e) {
          callback(e);
          return;
        }
        req.onsuccess = (event) => callback();
        req.onerror = (e) => {
          callback(e.target.error);
          e.preventDefault();
        };
      },
  removeRemoteEntry:(store, path, callback) => {
        var req = store.delete(path);
        req.onsuccess = (event) => callback();
        req.onerror = (e) => {
          callback(e.target.error);
          e.preventDefault();
        };
      },
  reconcile:(src, dst, callback) => {
        var total = 0;
  
        var create = [];
        for (var [key, e] of src.entries) {
          var e2 = dst.entries.get(key);
          if (!e2 || e['timestamp'].getTime() != e2['timestamp'].getTime()) {
            create.push(key);
            total++;
          }
        }
  
        var remove = [];
        for (var key of dst.entries.keys()) {
          if (!src.entries.has(key)) {
            remove.push(key);
            total++;
          }
        }
  
        if (!total) {
          return callback(null);
        }
  
        var errored = false;
        var db = src.type === 'remote' ? src.db : dst.db;
        var transaction = db.transaction([IDBFS_DB_STORE_NAME], 'readwrite');
        var store = transaction.objectStore(IDBFS_DB_STORE_NAME);
  
        function done(err) {
          if (err && !errored) {
            errored = true;
            return callback(err);
          }
        };
  
        // transaction may abort if (for example) there is a QuotaExceededError
        transaction.onerror = transaction.onabort = (e) => {
          done(e.target.error);
          e.preventDefault();
        };
  
        transaction.oncomplete = (e) => {
          if (!errored) {
            callback(null);
          }
        };
  
        // sort paths in ascending order so directory entries are created
        // before the files inside them
        for (const path of create.sort()) {
          if (dst.type === 'local') {
            IDBFS.loadRemoteEntry(store, path, (err, entry) => {
              if (err) return done(err);
              IDBFS.storeLocalEntry(path, entry, done);
            });
          } else {
            IDBFS.loadLocalEntry(path, (err, entry) => {
              if (err) return done(err);
              IDBFS.storeRemoteEntry(store, path, entry, done);
            });
          }
        }
  
        // sort paths in descending order so files are deleted before their
        // parent directories
        for (var path of remove.sort().reverse()) {
          if (dst.type === 'local') {
            IDBFS.removeLocalEntry(path, done);
          } else {
            IDBFS.removeRemoteEntry(store, path, done);
          }
        }
      },
  };
  const NAME_MAX = 255;
  const O_ACCMODE = 2097155;
  const O_DIRECTORY = 65536;
  const O_EXCL = 128;
  const O_NOFOLLOW = 131072;
  const POLLNVAL = 32;
  const PROT_WRITE = 2;
  const SEEK_SET = 0;
  const SYMLOOP_MAX = 40;
  const S_IALLUGO = 4095;
  const S_IFBLK = 24576;
  const S_IFCHR = 8192;
  const S_IFIFO = 4096;
  const S_IFMT = 61440;
  const S_IFREG = 32768;
  const S_IFSOCK = 49152;
  const S_ISVTX = 512;
  const B38400 = 15;
  const CREAD = 128;
  const CSIZE = 48;
  const ECHO = 8;
  const ECHOCTL = 512;
  const ECHOE = 16;
  const ECHOK = 32;
  const ECHOKE = 2048;
  const ENXIO = 60;
  var FS_stdin_getChar_buffer = [];
  var FS_stdin_getChar = () => {
      if (!FS_stdin_getChar_buffer.length) {
        var result = null;
        if (ENVIRONMENT_IS_NODE) {
          // we will read data by chunks of BUFSIZE
          var BUFSIZE = 256;
          var buf = Buffer.alloc(BUFSIZE);
          var bytesRead = 0;
  
          try {
            bytesRead = fs.readSync(process.stdin.fd, buf, 0, BUFSIZE);
          } catch(e) {
            // Cross-platform differences: on Windows, reading EOF throws an
            // exception, but on other OSes, reading EOF returns 0. Uniformize
            // behavior by treating the EOF exception to return 0.
            if (e.toString().includes('EOF')) bytesRead = 0;
            else throw e;
          }
  
          if (bytesRead > 0) {
            result = buf.toString('utf-8', 0, bytesRead);
          }
        } else
        if (globalThis.window?.prompt) {
          // Browser.
          result = window.prompt('Input: ');  // returns null on cancel
          if (result !== null) {
            result += '\n';
          }
        } else
        {}
        if (!result) {
          return null;
        }
        FS_stdin_getChar_buffer = intArrayFromString(result, true);
      }
      return FS_stdin_getChar_buffer.shift();
    };
  const ICANON = 2;
  const ICRNL = 256;
  const IEXTEN = 32768;
  const IMAXBEL = 8192;
  const ISIG = 1;
  const IUTF8 = 16384;
  const IXON = 1024;
  const ONLCR = 4;
  const OPOST = 1;
  var TTY = {
  ttys:[],
  init() {
        // https://github.com/emscripten-core/emscripten/pull/1555
        // if (ENVIRONMENT_IS_NODE) {
        //   // currently, FS.init does not distinguish if process.stdin is a file or TTY
        //   // device, it always assumes it's a TTY device. because of this, we're forcing
        //   // process.stdin to UTF8 encoding to at least make stdin reading compatible
        //   // with text files until FS.init can be refactored.
        //   process.stdin.setEncoding('utf8');
        // }
      },
  shutdown() {
        // https://github.com/emscripten-core/emscripten/pull/1555
        // if (ENVIRONMENT_IS_NODE) {
        //   // inolen: any idea as to why node -e 'process.stdin.read()' wouldn't exit immediately (with process.stdin being a tty)?
        //   // isaacs: because now it's reading from the stream, you've expressed interest in it, so that read() kicks off a _read() which creates a ReadReq operation
        //   // inolen: I thought read() in that case was a synchronous operation that just grabbed some amount of buffered data if it exists?
        //   // isaacs: it is. but it also triggers a _read() call, which calls readStart() on the handle
        //   // isaacs: do process.stdin.pause() and i'd think it'd probably close the pending call
        //   process.stdin.pause();
        // }
      },
  register(dev, ops) {
        TTY.ttys[dev] = { input: [], output: [], ops: ops };
        FS.registerDevice(dev, TTY.stream_ops);
      },
  stream_ops:{
  open(stream) {
          var tty = TTY.ttys[stream.node.rdev];
          if (!tty) {
            throw new FS.ErrnoError(ENODEV);
          }
          stream.tty = tty;
          stream.seekable = false;
        },
  close(stream) {
          // flush any pending line data
          stream.tty.ops.fsync(stream.tty);
        },
  fsync(stream) {
          stream.tty.ops.fsync(stream.tty);
        },
  read(stream, buffer, offset, length, pos /* ignored */) {
          if (!stream.tty || !stream.tty.ops.get_char) {
            throw new FS.ErrnoError(ENXIO);
          }
          var bytesRead = 0;
          for (var i = 0; i < length; i++) {
            var result;
            try {
              result = stream.tty.ops.get_char(stream.tty);
            } catch (e) {
              throw new FS.ErrnoError(EIO);
            }
            if (result === undefined && !bytesRead) {
              throw new FS.ErrnoError(EAGAIN);
            }
            if (result === null || result === undefined) break;
            bytesRead++;
            buffer[offset+i] = result;
            // We currently only support canonical mode (ICANON), where
            // read(2) returns as soon as a line delimiter is read.
            if (result === 10) break;
          }
          if (bytesRead) {
            stream.node.atime = Date.now();
          }
          return bytesRead;
        },
  write(stream, buffer, offset, length, pos) {
          if (!stream.tty || !stream.tty.ops.put_char) {
            throw new FS.ErrnoError(ENXIO);
          }
          try {
            for (var i = 0; i < length; i++) {
              stream.tty.ops.put_char(stream.tty, buffer[offset+i]);
            }
          } catch (e) {
            throw new FS.ErrnoError(EIO);
          }
          if (length) {
            stream.node.mtime = stream.node.ctime = Date.now();
          }
          return i;
        },
  },
  default_tty_ops:{
  get_char(tty) {
          return FS_stdin_getChar();
        },
  put_char(tty, val) {
          if (val === null || val === 10) {
            out(UTF8ArrayToString(tty.output));
            tty.output = [];
          } else {
            if (val != 0) tty.output.push(val); // val == 0 would cut text output off in the middle.
          }
        },
  fsync(tty) {
          if (tty.output?.length > 0) {
            out(UTF8ArrayToString(tty.output));
            tty.output = [];
          }
        },
  ioctl_tcgets(tty) {
          // typical setting
          return {
            c_iflag: ICRNL | IXON | IMAXBEL | IUTF8,
            c_oflag: OPOST | ONLCR,
            c_cflag: B38400 | CSIZE | CREAD,
            c_lflag: ISIG | ICANON | ECHO | ECHOE | ECHOK | ECHOCTL | ECHOKE | IEXTEN,
            c_cc: [
              0x03, 0x1c, 0x7f, 0x15, 0x04, 0x00, 0x01, 0x00, 0x11, 0x13, 0x1a, 0x00,
              0x12, 0x0f, 0x17, 0x16, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
              0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00,
            ]
          };
        },
  ioctl_tcsets(tty, optional_actions, data) {
          // currently just ignore
          return 0;
        },
  ioctl_tiocgwinsz(tty) {
          return [24, 80];
        },
  },
  default_tty1_ops:{
  put_char(tty, val) {
          if (val === null || val === 10) {
            err(UTF8ArrayToString(tty.output));
            tty.output = [];
          } else {
            if (val != 0) tty.output.push(val);
          }
        },
  fsync(tty) {
          if (tty.output?.length > 0) {
            err(UTF8ArrayToString(tty.output));
            tty.output = [];
          }
        },
  },
  };
  var initRandomFill = () => {
  
      // like with most Web APIs, we can't use Web Crypto API directly on shared or resizable memory,
      // so we need to create an intermediate buffer and copy it to the destination
      return (view) => (view.set(crypto.getRandomValues(new Uint8Array(view.byteLength))), 0);
    };
  var randomFill = (view) => (randomFill = initRandomFill())(view);
  var strError = (errno) => UTF8ToString(_strerror(errno));
  var FS = {
  root:null,
  mounts:[],
  devices:{
  },
  streams:[],
  nextInode:1,
  nameTable:[],
  currentPath:"/",
  initialized:false,
  ignorePermissions:true,
  syncFSRequests:0,
  ErrnoError:class extends Error {
        name = 'ErrnoError';
        // We set the `name` property to be able to identify `FS.ErrnoError`
        // - the `name` is a standard ECMA-262 property of error objects. Kind of good to have it anyway.
        // - when using PROXYFS, an error can come from an underlying FS
        // as different FS objects have their own FS.ErrnoError each,
        // the test `err instanceof FS.ErrnoError` won't detect an error coming from another filesystem, causing bugs.
        // we'll use the reliable test `err.name == "ErrnoError"` instead
        constructor(errno) {
          super(runtimeInitialized ? strError(errno) : '');
          this.errno = errno;
          for (var key in ERRNO_CODES) {
            if (ERRNO_CODES[key] === errno) {
              this.code = key;
              break;
            }
          }
        }
      },
  FSStream:class {
        shared = {};
        get object() {
          return this.node;
        }
        set object(val) {
          this.node = val;
        }
        get isRead() {
          return (this.flags & O_ACCMODE) !== O_WRONLY;
        }
        get isWrite() {
          return (this.flags & O_ACCMODE) !== O_RDONLY;
        }
        get isAppend() {
          return (this.flags & O_APPEND);
        }
        get flags() {
          return this.shared.flags;
        }
        set flags(val) {
          this.shared.flags = val;
        }
        get position() {
          return this.shared.position;
        }
        set position(val) {
          this.shared.position = val;
        }
      },
  FSNode:class {
        node_ops = {};
        stream_ops = {};
        readMode = S_IRUGO | S_IXUGO;
        writeMode = S_IWUGO;
        mounted = null;
        constructor(parent, name, mode, rdev) {
          if (!parent) {
            parent = this;  // root node sets parent to itself
          }
          this.parent = parent;
          this.mount = parent.mount;
          this.id = FS.nextInode++;
          this.name = name;
          this.mode = mode;
          this.rdev = rdev;
          this.atime = this.mtime = this.ctime = Date.now();
        }
        get read() {
          return (this.mode & this.readMode) === this.readMode;
        }
        set read(val) {
          val ? this.mode |= this.readMode : this.mode &= ~this.readMode;
        }
        get write() {
          return (this.mode & this.writeMode) === this.writeMode;
        }
        set write(val) {
          val ? this.mode |= this.writeMode : this.mode &= ~this.writeMode;
        }
        get isFolder() {
          return FS.isDir(this.mode);
        }
        get isDevice() {
          return FS.isChrdev(this.mode);
        }
        // The per-inode readiness wait-queue. The node carries a Set of listener
        // entries {cb}; producers (SOCKFS, PIPEFS) call notifyListeners on a
        // readiness transition, and poll()/epoll consume it. It lives on the node
        // (not the fd) so dup'd fds share one queue. Only nodes that derive real
        // readiness (sockets, pipes, and an epoll's own node) ever use this -
        // always-ready types (regular files, ttys) never register or notify.
        addListener(cb, exclusive = false) {
          var entry = {cb, exclusive};
          var listeners = (this.listeners ??= new Set());
          listeners.add(entry);
          return {listeners, entry};
        }
        notifyListeners(flags) {
          // Iterates the set without copying, which is safe ONLY under a
          // load-bearing contract that every internal listener must honour:
          //   1. A listener must not run user code synchronously (a poll waiter only
          //      resolves a Promise; an epoll registration only re-lists +
          //      re-notifies; the epoll callback only schedules a tick). User code
          //      runs on a later tick, never inside this loop.
          //   2. A listener may delete entries only from ITS OWN waiter, never from
          //      a sibling node's set that may be mid-iteration. (Deleting an entry
          //      of the set being iterated here is fine - a Set tolerates removal of
          //      a not-yet-visited entry mid-iteration; mutating a *different* node's
          //      set is fine because that set is not being iterated.)
          // Violating either gives silently skipped wakeups that are near-impossible
          // to reproduce. Any new producer/listener must preserve it.
          if (!this.listeners) return;
          // Fire every non-exclusive listener. Among EPOLLEXCLUSIVE registrations
          // (one fd watched by several epolls) wake only one, rotating round-robin
          // per node, to avoid a thundering herd. (Only epoll registrations are ever
          // exclusive; poll waiters and a node's own consumers are not.)
          var excl;
          for (var entry of this.listeners) {
            if (entry.exclusive) (excl ||= []).push(entry);
            else entry.cb(flags);
          }
          if (excl) {
            var i = (this.exclTurn || 0) % excl.length;
            this.exclTurn = i + 1;
            excl[i].cb(flags);
          }
        }
      },
  lookupPath(path, opts = {}) {
        assert(!ENVIRONMENT_IS_PTHREAD, 'FS is only available on the main thread');
        if (!path) {
          throw new FS.ErrnoError(ENOENT);
        }
        opts.follow_mount ??= true
  
        if (!PATH.isAbs(path)) {
          path = FS.cwd() + '/' + path;
        }
  
        // limit max consecutive symlinks to SYMLOOP_MAX.
        linkloop: for (var nlinks = 0; nlinks < SYMLOOP_MAX; nlinks++) {
          // split the absolute path
          var parts = path.split('/').filter((p) => !!p);
  
          // start at the root
          var current = FS.root;
          var current_path = '/';
  
          for (var i = 0; i < parts.length; i++) {
            var islast = (i === parts.length-1);
            if (islast && opts.parent) {
              // stop resolving
              break;
            }
  
            if (parts[i] === '.') {
              continue;
            }
  
            if (parts[i] === '..') {
              current_path = PATH.dirname(current_path);
              if (FS.isRoot(current)) {
                path = current_path + '/' + parts.slice(i + 1).join('/');
                // We're making progress here, don't let many consecutive ..'s
                // lead to ELOOP
                nlinks--;
                continue linkloop;
              } else {
                current = current.parent;
              }
              continue;
            }
  
            current_path = PATH.join2(current_path, parts[i]);
            try {
              current = FS.lookupNode(current, parts[i]);
            } catch (e) {
              // if noent_okay is true, suppress a ENOENT in the last component
              // and return an object with an undefined node. This is needed for
              // resolving symlinks in the path when creating a file.
              if ((e?.errno === ENOENT) && islast && opts.noent_okay) {
                return { path: current_path };
              }
              throw e;
            }
  
            // jump to the mount's root node if this is a mountpoint
            if (FS.isMountpoint(current) && (!islast || opts.follow_mount)) {
              current = current.mounted.root;
            }
  
            // by default, lookupPath will not follow a symlink if it is the final path component.
            // setting opts.follow = true will override this behavior.
            if (FS.isLink(current.mode) && (!islast || opts.follow)) {
              if (!current.node_ops.readlink) {
                throw new FS.ErrnoError(ENOSYS);
              }
              var link = current.node_ops.readlink(current);
              if (!PATH.isAbs(link)) {
                link = PATH.dirname(current_path) + '/' + link;
              }
              path = link + '/' + parts.slice(i + 1).join('/');
              continue linkloop;
            }
          }
          return { path: current_path, node: current };
        }
        throw new FS.ErrnoError(ELOOP);
      },
  getPath(node) {
        var path;
        while (true) {
          if (FS.isRoot(node)) {
            var mount = node.mount.mountpoint;
            if (!path) return mount;
            return mount[mount.length-1] !== '/' ? `${mount}/${path}` : mount + path;
          }
          path = path ? `${node.name}/${path}` : node.name;
          node = node.parent;
        }
      },
  hashName(parentid, name) {
        var hash = 0;
  
        for (var i = 0; i < name.length; i++) {
          hash = ((hash << 5) - hash + name.charCodeAt(i)) | 0;
        }
        return ((parentid + hash) >>> 0) % FS.nameTable.length;
      },
  hashAddNode(node) {
        var hash = FS.hashName(node.parent.id, node.name);
        node.name_next = FS.nameTable[hash];
        FS.nameTable[hash] = node;
      },
  hashRemoveNode(node) {
        var hash = FS.hashName(node.parent.id, node.name);
        if (FS.nameTable[hash] === node) {
          FS.nameTable[hash] = node.name_next;
        } else {
          var current = FS.nameTable[hash];
          while (current) {
            if (current.name_next === node) {
              current.name_next = node.name_next;
              break;
            }
            current = current.name_next;
          }
        }
      },
  lookupNode(parent, name) {
        var errCode = FS.mayLookup(parent);
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        var hash = FS.hashName(parent.id, name);
        for (var node = FS.nameTable[hash]; node; node = node.name_next) {
          var nodeName = node.name;
          if (node.parent.id === parent.id && nodeName === name) {
            return node;
          }
        }
        // if we failed to find it in the cache, call into the VFS
        return FS.lookup(parent, name);
      },
  createNode(parent, name, mode, rdev = undefined) {
        assert(typeof parent === 'object')
        var node = new FS.FSNode(parent, name, mode, rdev);
  
        FS.hashAddNode(node);
  
        return node;
      },
  destroyNode(node) {
        FS.hashRemoveNode(node);
      },
  isRoot(node) {
        return node === node.parent;
      },
  isMountpoint(node) {
        return !!node.mounted;
      },
  isFile(mode) {
        return (mode & S_IFMT) === S_IFREG;
      },
  isDir(mode) {
        return (mode & S_IFMT) === S_IFDIR;
      },
  isLink(mode) {
        return (mode & S_IFMT) === S_IFLNK;
      },
  isChrdev(mode) {
        return (mode & S_IFMT) === S_IFCHR;
      },
  isBlkdev(mode) {
        return (mode & S_IFMT) === S_IFBLK;
      },
  isFIFO(mode) {
        return (mode & S_IFMT) === S_IFIFO;
      },
  isSocket(mode) {
        return (mode & S_IFSOCK) === S_IFSOCK;
      },
  flagsToPermissionString(flag) {
        var perms = ['r', 'w', 'rw'][flag & 3];
        if ((flag & O_TRUNC)) {
          perms += 'w';
        }
        return perms;
      },
  nodePermissions(node, perms) {
        if (FS.ignorePermissions) {
          return 0;
        }
        // return 0 if any user, group or owner bits are set.
        if (perms.includes('r') && !(node.mode & S_IRUGO)) {
          return EACCES;
        }
        if (perms.includes('w') && !(node.mode & S_IWUGO)) {
          return EACCES;
        }
        if (perms.includes('x') && !(node.mode & S_IXUGO)) {
          return EACCES;
        }
        return 0;
      },
  mayLookup(dir) {
        if (!FS.isDir(dir.mode)) return ENOTDIR;
        var errCode = FS.nodePermissions(dir, 'x');
        if (errCode) return errCode;
        if (!dir.node_ops.lookup) return EACCES;
        return 0;
      },
  mayCreate(dir, name) {
        if (!FS.isDir(dir.mode)) {
          return ENOTDIR;
        }
        try {
          var node = FS.lookupNode(dir, name);
          return EEXIST;
        } catch (e) {
        }
        return FS.nodePermissions(dir, 'wx');
      },
  mayDelete(dir, name, isdir) {
        var node;
        try {
          node = FS.lookupNode(dir, name);
        } catch (e) {
          return e.errno;
        }
        var errCode = FS.nodePermissions(dir, 'wx');
        if (errCode) {
          return errCode;
        }
        if (isdir) {
          if (!FS.isDir(node.mode)) {
            return ENOTDIR;
          }
          if (FS.isRoot(node) || FS.getPath(node) === FS.cwd()) {
            return EBUSY;
          }
        } else if (FS.isDir(node.mode)) {
          return EISDIR;
        }
        return 0;
      },
  mayOpen(node, flags) {
        if (!node) {
          return ENOENT;
        }
        if (FS.isLink(node.mode)) {
          return ELOOP;
        }
        var mode = FS.flagsToPermissionString(flags);
        if (FS.isDir(node.mode)) {
          // opening for write
          // TODO: check for O_SEARCH? (== search for dir only)
          if (mode !== 'r' || (flags & (O_TRUNC | O_CREAT))) {
            return EISDIR;
          }
        }
        return FS.nodePermissions(node, mode);
      },
  checkOpExists(op, err) {
        if (!op) {
          throw new FS.ErrnoError(err);
        }
        return op;
      },
  nextfd() {
        for (var fd = 0; fd <= FS_MAX_OPEN_FDS; fd++) {
          if (!FS.streams[fd]) {
            return fd;
          }
        }
        throw new FS.ErrnoError(EMFILE);
      },
  getStreamChecked(fd) {
        var stream = FS.getStream(fd);
        if (!stream) {
          throw new FS.ErrnoError(EBADF);
        }
        return stream;
      },
  getStream:(fd) => FS.streams[fd],
  createStream(stream, fd = -1) {
        assert(fd >= -1);
  
        // clone it, so we can return an instance of FSStream
        stream = Object.assign(new FS.FSStream(), stream);
        if (fd == -1) {
          fd = FS.nextfd();
        }
        stream.fd = fd;
        FS.streams[fd] = stream;
        return stream;
      },
  closeStream(fd) {
        FS.streams[fd] = null;
      },
  dupStream(origStream, fd = -1) {
        var stream = FS.createStream(origStream, fd);
        stream.stream_ops?.dup?.(stream);
        return stream;
      },
  doSetAttr(stream, node, attr) {
        var setattr = stream?.stream_ops.setattr;
        var arg = setattr ? stream : node;
        setattr ??= node.node_ops.setattr;
        FS.checkOpExists(setattr, EPERM)
        try {
          setattr(arg, attr);
        } catch (e) {
          if (e instanceof RangeError) {
            throw new FS.ErrnoError(EFBIG);
          }
          throw e;
        }
      },
  chrdev_stream_ops:{
  open(stream) {
          var device = FS.getDevice(stream.node.rdev);
          // override node's stream ops with the device's
          stream.stream_ops = device.stream_ops;
          // forward the open call
          stream.stream_ops.open?.(stream);
        },
  llseek() {
          throw new FS.ErrnoError(ESPIPE);
        },
  },
  major:(dev) => ((dev) >> 8),
  minor:(dev) => ((dev) & 0xff),
  makedev:(ma, mi) => ((ma) << 8 | (mi)),
  registerDevice(dev, ops) {
        FS.devices[dev] = { stream_ops: ops };
      },
  getDevice:(dev) => FS.devices[dev],
  getMounts(mount) {
        var mounts = [];
        var check = [mount];
  
        while (check.length) {
          var m = check.pop();
  
          mounts.push(m);
  
          check.push(...m.mounts);
        }
  
        return mounts;
      },
  syncfs(populate, callback) {
        if (typeof populate === 'function') {
          callback = populate;
          populate = false;
        }
  
        FS.syncFSRequests++;
  
        if (FS.syncFSRequests > 1) {
          err(`warning: ${FS.syncFSRequests} FS.syncfs operations in flight at once, probably just doing extra work`);
        }
  
        var mounts = FS.getMounts(FS.root.mount);
        var completed = 0;
  
        function doCallback(errCode) {
          assert(FS.syncFSRequests > 0);
          FS.syncFSRequests--;
          return callback(errCode);
        }
  
        function done(errCode) {
          if (errCode) {
            if (!done.errored) {
              done.errored = true;
              return doCallback(errCode);
            }
            return;
          }
          if (++completed >= mounts.length) {
            doCallback(null);
          }
        };
  
        // sync all mounts
        for (var mount of mounts) {
          if (mount.type.syncfs) {
            mount.type.syncfs(mount, populate, done);
          } else {
            done(null);
          }
        }
      },
  mount(type, opts, mountpoint) {
        if (typeof type === 'string') {
          // The filesystem was not included, and instead we have an error
          // message stored in the variable.
          throw type;
        }
        var root = mountpoint === '/';
        var pseudo = !mountpoint;
        var node;
  
        if (root && FS.root) {
          throw new FS.ErrnoError(EBUSY);
        } else if (!root && !pseudo) {
          var lookup = FS.lookupPath(mountpoint, { follow_mount: false });
  
          mountpoint = lookup.path;  // use the absolute path
          node = lookup.node;
  
          if (FS.isMountpoint(node)) {
            throw new FS.ErrnoError(EBUSY);
          }
  
          if (!FS.isDir(node.mode)) {
            throw new FS.ErrnoError(ENOTDIR);
          }
        }
  
        var mount = {
          type,
          opts,
          mountpoint,
          mounts: []
        };
  
        // create a root node for the fs
        var mountRoot = type.mount(mount);
        mountRoot.mount = mount;
        mount.root = mountRoot;
  
        if (root) {
          FS.root = mountRoot;
        } else if (node) {
          // set as a mountpoint
          node.mounted = mount;
  
          // add the new mount to the current mount's children
          if (node.mount) {
            node.mount.mounts.push(mount);
          }
        }
  
        return mountRoot;
      },
  unmount(mountpoint) {
        var lookup = FS.lookupPath(mountpoint, { follow_mount: false });
  
        if (!FS.isMountpoint(lookup.node)) {
          throw new FS.ErrnoError(EINVAL);
        }
  
        // destroy the nodes for this mount, and all its child mounts
        var node = lookup.node;
        var mount = node.mounted;
        var mounts = FS.getMounts(mount);
  
        for (var [hash, current] of Object.entries(FS.nameTable)) {
          while (current) {
            var next = current.name_next;
  
            if (mounts.includes(current.mount)) {
              FS.destroyNode(current);
            }
  
            current = next;
          }
        }
  
        // no longer a mountpoint
        node.mounted = null;
  
        // remove this mount from the child mounts
        var idx = node.mount.mounts.indexOf(mount);
        assert(idx !== -1);
        node.mount.mounts.splice(idx, 1);
      },
  lookup(parent, name) {
        return parent.node_ops.lookup(parent, name);
      },
  mknod(path, mode, dev) {
        var lookup = FS.lookupPath(path, { parent: true });
        var parent = lookup.node;
        var name = PATH.basename(path);
        if (!name) {
          throw new FS.ErrnoError(EINVAL);
        }
        if (name === '.' || name === '..') {
          throw new FS.ErrnoError(EEXIST);
        }
        var errCode = FS.mayCreate(parent, name);
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        if (!parent.node_ops.mknod) {
          throw new FS.ErrnoError(EPERM);
        }
        return parent.node_ops.mknod(parent, name, mode, dev);
      },
  statfs(path) {
        return FS.statfsNode(FS.lookupPath(path, {follow: true}).node);
      },
  statfsStream(stream) {
        // We keep a separate statfsStream function because noderawfs overrides
        // it. In noderawfs, stream.node is sometimes null. Instead, we need to
        // look at stream.path.
        return FS.statfsNode(stream.node);
      },
  statfsNode(node) {
        // NOTE: None of the defaults here are true. We're just returning safe and
        //       sane values. Currently nodefs and rawfs replace these defaults,
        //       other file systems leave them alone.
        var rtn = {
          bsize: 4096,
          frsize: 4096,
          blocks: 1_000_000,
          bfree: 500_000,
          bavail: 500_000,
          files: FS.nextInode,
          ffree: FS.nextInode - 1,
          fsid: 42,
          flags: 2,
          namelen: NAME_MAX,
        };
  
        if (node.node_ops.statfs) {
          Object.assign(rtn, node.node_ops.statfs(node.mount.opts.root));
        }
        return rtn;
      },
  create(path, mode = S_IRUGO | S_IWUGO) {
        mode &= S_IALLUGO;
        mode |= S_IFREG;
        return FS.mknod(path, mode, 0);
      },
  mkdir(path, mode = S_IRWXUGO) {
        mode &= S_IRWXUGO | S_ISVTX;
        mode |= S_IFDIR;
        return FS.mknod(path, mode, 0);
      },
  mkdirTree(path, mode = S_IRWXUGO) {
        var dirs = path.split('/');
        var d = '';
        for (var dir of dirs) {
          if (!dir) continue;
          if (d || PATH.isAbs(path)) d += '/';
          d += dir;
          try {
            FS.mkdir(d, mode);
          } catch(e) {
            if (e.errno != EEXIST) throw e;
          }
        }
      },
  mkdev(path, mode, dev = undefined) {
        if (typeof dev === 'undefined') {
          dev = mode;
          mode = S_IRUGO | S_IWUGO;
        }
        mode |= S_IFCHR;
        return FS.mknod(path, mode, dev);
      },
  symlink(oldpath, newpath) {
        if (!PATH_FS.resolve(oldpath)) {
          throw new FS.ErrnoError(ENOENT);
        }
        var lookup = FS.lookupPath(newpath, { parent: true });
        var parent = lookup.node;
        if (!parent) {
          throw new FS.ErrnoError(ENOENT);
        }
        var newname = PATH.basename(newpath);
        var errCode = FS.mayCreate(parent, newname);
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        if (!parent.node_ops.symlink) {
          throw new FS.ErrnoError(EPERM);
        }
        return parent.node_ops.symlink(parent, newname, oldpath);
      },
  link(oldpath, newpath, flags) {
        var lookup = FS.lookupPath(newpath, { parent: true });
        var parent = lookup.node;
        if (!parent) {
          throw new FS.ErrnoError(ENOENT);
        }
        var newname = PATH.basename(newpath);
        var errCode = FS.mayCreate(parent, newname);
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        // Hardlinks are only supported by filesystem backends that provide a
        // `link` node op (e.g. NODERAWFS backed by the host). NODEFS omits it:
        // a host hardlink cannot be confined to the mount root.
        if (!parent.node_ops.link) {
          throw new FS.ErrnoError(EMLINK);
        }
        return parent.node_ops.link(parent, newname, oldpath, flags);
      },
  rename(old_path, new_path) {
        var old_dirname = PATH.dirname(old_path);
        var new_dirname = PATH.dirname(new_path);
        var old_name = PATH.basename(old_path);
        var new_name = PATH.basename(new_path);
        // parents must exist
        var lookup, old_dir, new_dir;
  
        // let the errors from non existent directories percolate up
        lookup = FS.lookupPath(old_path, { parent: true });
        old_dir = lookup.node;
        lookup = FS.lookupPath(new_path, { parent: true });
        new_dir = lookup.node;
  
        if (!old_dir || !new_dir) throw new FS.ErrnoError(ENOENT);
        // need to be part of the same mount
        if (old_dir.mount !== new_dir.mount) {
          throw new FS.ErrnoError(EXDEV);
        }
        // source must exist
        var old_node = FS.lookupNode(old_dir, old_name);
        // old path should not be an ancestor of the new path
        var relative = PATH_FS.relative(old_path, new_dirname);
        if (relative.charAt(0) !== '.') {
          throw new FS.ErrnoError(EINVAL);
        }
        // new path should not be an ancestor of the old path
        relative = PATH_FS.relative(new_path, old_dirname);
        if (relative.charAt(0) !== '.') {
          throw new FS.ErrnoError(ENOTEMPTY);
        }
        // see if the new path already exists
        var new_node;
        try {
          new_node = FS.lookupNode(new_dir, new_name);
        } catch (e) {
          // not fatal
        }
        // early out if nothing needs to change
        if (old_node === new_node) {
          return;
        }
        // we'll need to delete the old entry
        var isdir = FS.isDir(old_node.mode);
        var errCode = FS.mayDelete(old_dir, old_name, isdir);
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        // need delete permissions if we'll be overwriting.
        // need create permissions if new doesn't already exist.
        errCode = new_node ?
          FS.mayDelete(new_dir, new_name, isdir) :
          FS.mayCreate(new_dir, new_name);
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        if (!old_dir.node_ops.rename) {
          throw new FS.ErrnoError(EPERM);
        }
        if (FS.isMountpoint(old_node) || (new_node && FS.isMountpoint(new_node))) {
          throw new FS.ErrnoError(EBUSY);
        }
        // if we are going to change the parent, check write permissions
        if (new_dir !== old_dir) {
          errCode = FS.nodePermissions(old_dir, 'w');
          if (errCode) {
            throw new FS.ErrnoError(errCode);
          }
        }
        // remove the node from the lookup hash
        FS.hashRemoveNode(old_node);
        // do the underlying fs rename
        try {
          old_dir.node_ops.rename(old_node, new_dir, new_name);
          // The replaced node is stale now. Evict it only after the rename
          // succeeded: backends like NODEFS report node.id as st_ino.
          if (new_node) {
            FS.hashRemoveNode(new_node);
          }
          // update old node (we do this here to avoid each backend
          // needing to)
          old_node.parent = new_dir;
        } catch (e) {
          throw e;
        } finally {
          // add the node back to the hash (in case node_ops.rename
          // changed its name)
          FS.hashAddNode(old_node);
        }
      },
  rmdir(path) {
        var lookup = FS.lookupPath(path, { parent: true });
        var parent = lookup.node;
        var name = PATH.basename(path);
        var node = FS.lookupNode(parent, name);
        var errCode = FS.mayDelete(parent, name, true);
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        if (!parent.node_ops.rmdir) {
          throw new FS.ErrnoError(EPERM);
        }
        if (FS.isMountpoint(node)) {
          throw new FS.ErrnoError(EBUSY);
        }
        parent.node_ops.rmdir(parent, name);
        FS.destroyNode(node);
      },
  readdir(path) {
        var lookup = FS.lookupPath(path, { follow: true });
        var node = lookup.node;
        var readdir = FS.checkOpExists(node.node_ops.readdir, ENOTDIR);
        return readdir(node);
      },
  unlink(path) {
        var lookup = FS.lookupPath(path, { parent: true });
        var parent = lookup.node;
        if (!parent) {
          throw new FS.ErrnoError(ENOENT);
        }
        var name = PATH.basename(path);
        var node = FS.lookupNode(parent, name);
        var errCode = FS.mayDelete(parent, name, false);
        if (errCode) {
          // According to POSIX, we should map EISDIR to EPERM, but
          // we instead do what Linux does (and we must, as we use
          // the musl linux libc).
          throw new FS.ErrnoError(errCode);
        }
        if (!parent.node_ops.unlink) {
          throw new FS.ErrnoError(EPERM);
        }
        if (FS.isMountpoint(node)) {
          throw new FS.ErrnoError(EBUSY);
        }
        parent.node_ops.unlink(parent, name);
        FS.destroyNode(node);
      },
  readlink(path) {
        var lookup = FS.lookupPath(path);
        var link = lookup.node;
        if (!link) {
          throw new FS.ErrnoError(ENOENT);
        }
        if (!link.node_ops.readlink) {
          throw new FS.ErrnoError(EINVAL);
        }
        return link.node_ops.readlink(link);
      },
  stat(path, dontFollow = false) {
        var lookup = FS.lookupPath(path, { follow: !dontFollow });
        var node = lookup.node;
        var getattr = FS.checkOpExists(node.node_ops.getattr, EPERM);
        return getattr(node);
      },
  fstat(fd) {
        var stream = FS.getStreamChecked(fd);
        var node = stream.node;
        var getattr = stream.stream_ops.getattr;
        var arg = getattr ? stream : node;
        getattr ??= node.node_ops.getattr;
        FS.checkOpExists(getattr, EPERM)
        return getattr(arg);
      },
  lstat(path) {
        return FS.stat(path, true);
      },
  doChmod(stream, node, mode, dontFollow = false) {
        FS.doSetAttr(stream, node, {
          mode: (mode & S_IALLUGO) | (node.mode & ~S_IALLUGO),
          ctime: Date.now(),
          dontFollow
        });
      },
  chmod(path, mode, dontFollow = false) {
        var node;
        if (typeof path === 'string') {
          var lookup = FS.lookupPath(path, { follow: !dontFollow });
          node = lookup.node;
        } else {
          node = path;
        }
        FS.doChmod(null, node, mode, dontFollow);
      },
  lchmod(path, mode) {
        FS.chmod(path, mode, true);
      },
  fchmod(fd, mode) {
        var stream = FS.getStreamChecked(fd);
        FS.doChmod(stream, stream.node, mode, false);
      },
  doChown(stream, node, dontFollow = false) {
        FS.doSetAttr(stream, node, {
          timestamp: Date.now(),
          dontFollow
          // we ignore the uid / gid for now
        });
      },
  chown(path, uid, gid, dontFollow = false) {
        var node;
        if (typeof path === 'string') {
          var lookup = FS.lookupPath(path, { follow: !dontFollow });
          node = lookup.node;
        } else {
          node = path;
        }
        FS.doChown(null, node, dontFollow);
      },
  lchown(path, uid, gid) {
        FS.chown(path, uid, gid, true);
      },
  fchown(fd, uid, gid) {
        var stream = FS.getStreamChecked(fd);
        FS.doChown(stream, stream.node, false);
      },
  doTruncate(stream, node, len) {
        if (FS.isDir(node.mode)) {
          throw new FS.ErrnoError(EISDIR);
        }
        if (!FS.isFile(node.mode)) {
          throw new FS.ErrnoError(EINVAL);
        }
        var errCode = FS.nodePermissions(node, 'w');
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        FS.doSetAttr(stream, node, {
          size: len,
          timestamp: Date.now()
        });
      },
  truncate(path, len) {
        if (len < 0) {
          throw new FS.ErrnoError(EINVAL);
        }
        var node;
        if (typeof path === 'string') {
          var lookup = FS.lookupPath(path, { follow: true });
          node = lookup.node;
        } else {
          node = path;
        }
        FS.doTruncate(null, node, len);
      },
  ftruncate(fd, len) {
        var stream = FS.getStreamChecked(fd);
        if (len < 0 || (stream.flags & O_ACCMODE) === O_RDONLY) {
          throw new FS.ErrnoError(EINVAL);
        }
        FS.doTruncate(stream, stream.node, len);
      },
  utime(path, atime, mtime, dontFollow = false) {
        var lookup = FS.lookupPath(path, { follow: !dontFollow });
        FS.doSetAttr(null, lookup.node, {
          atime: atime,
          mtime: mtime,
          dontFollow
        });
      },
  open(path, flags, mode = S_IRUGO | S_IWUGO) {
        if (path === '') {
          throw new FS.ErrnoError(ENOENT);
        }
        flags = FS_modeStringToFlags(flags);
        if ((flags & O_CREAT)) {
          mode = (mode & S_IALLUGO) | S_IFREG;
        } else {
          mode = 0;
        }
        var node;
        var isDirPath;
        if (typeof path === 'object') {
          node = path;
        } else {
          isDirPath = path.endsWith('/');
          // noent_okay makes it so that if the final component of the path
          // doesn't exist, lookupPath returns `node: undefined`. `path` will be
          // updated to point to the target of all symlinks.
          ({node, path} = FS.lookupPath(path, {
            follow: !(flags & O_NOFOLLOW),
            noent_okay: true
          }));
        }
        // perhaps we need to create the node
        var created = false;
        if ((flags & O_CREAT)) {
          if (node) {
            // if O_CREAT and O_EXCL are set, error out if the node already exists
            if ((flags & O_EXCL)) {
              throw new FS.ErrnoError(EEXIST);
            }
          } else if (isDirPath) {
            throw new FS.ErrnoError(EISDIR);
          } else {
            // node doesn't exist, try to create it
            // Ignore the permission bits here to ensure we can `open` this new
            // file below. We use chmod below to apply the permissions once the
            // file is open.
            node = FS.mknod(path, mode | S_IRWXUGO, 0);
            created = true;
          }
        }
        if (!node) {
          throw new FS.ErrnoError(ENOENT);
        }
        // can't truncate a device
        if (FS.isChrdev(node.mode)) {
          flags &= ~O_TRUNC;
        }
        // if asked only for a directory, then this must be one
        if ((flags & O_DIRECTORY) && !FS.isDir(node.mode)) {
          throw new FS.ErrnoError(ENOTDIR);
        }
        // check permissions, if this is not a file we just created now (it is ok to
        // create and write to a file with read-only permissions; it is read-only
        // for later use)
        if (!created) {
          var errCode = FS.mayOpen(node, flags);
          if (errCode) {
            throw new FS.ErrnoError(errCode);
          }
        }
        // do truncation if necessary
        if ((flags & O_TRUNC) && !created) {
          FS.truncate(node, 0);
        }
        // we've already handled these, don't pass down to the underlying vfs
        flags &= ~(O_EXCL | O_TRUNC | O_NOFOLLOW);
  
        // register the stream with the filesystem
        var stream = FS.createStream({
          node,
          path: FS.getPath(node),  // we want the absolute path to the node
          flags,
          seekable: true,
          position: 0,
          stream_ops: node.stream_ops,
          // used by the file family libc calls (fopen, fwrite, ferror, etc.)
          ungotten: [],
          error: false
        });
        // call the new stream's open function
        if (stream.stream_ops.open) {
          stream.stream_ops.open(stream);
        }
        if (created) {
          FS.chmod(node, mode & S_IRWXUGO);
        }
        return stream;
      },
  close(stream) {
        if (FS.isClosed(stream)) {
          throw new FS.ErrnoError(EBADF);
        }
        if (stream.getdents) stream.getdents = null; // free readdir state
        // The fd is going away: wake anything waiting on it (poll/epoll) with
        // POLLNVAL so a blocking wait unblocks and an epoll registration is evicted
        // on its next derive. Only sockets/pipes/epoll ever carry a wait-queue, so
        // for every other stream (incl. nodeless noderawfs stdio) this is a no-op.
        stream.node?.notifyListeners(POLLNVAL);
        try {
          if (stream.stream_ops.close) {
            stream.stream_ops.close(stream);
          }
        } catch (e) {
          throw e;
        } finally {
          FS.closeStream(stream.fd);
        }
        stream.fd = null;
      },
  isClosed(stream) {
        return stream.fd === null;
      },
  llseek(stream, offset, whence) {
        if (FS.isClosed(stream)) {
          throw new FS.ErrnoError(EBADF);
        }
        if (!stream.seekable || !stream.stream_ops.llseek) {
          throw new FS.ErrnoError(ESPIPE);
        }
        if (whence != SEEK_SET && whence != SEEK_CUR && whence != SEEK_END) {
          throw new FS.ErrnoError(EINVAL);
        }
        stream.position = stream.stream_ops.llseek(stream, offset, whence);
        stream.ungotten = [];
        return stream.position;
      },
  read(stream, buffer, offset, length, position = undefined) {
        assert(offset >= 0);
        if (length < 0 || position < 0) {
          throw new FS.ErrnoError(EINVAL);
        }
        if (FS.isClosed(stream)) {
          throw new FS.ErrnoError(EBADF);
        }
        if ((stream.flags & O_ACCMODE) === O_WRONLY) {
          throw new FS.ErrnoError(EBADF);
        }
        if (FS.isDir(stream.node.mode)) {
          throw new FS.ErrnoError(EISDIR);
        }
        if (!stream.stream_ops.read) {
          throw new FS.ErrnoError(EINVAL);
        }
        var seeking = typeof position !== 'undefined';
        if (!seeking) {
          position = stream.position;
        } else if (!stream.seekable) {
          throw new FS.ErrnoError(ESPIPE);
        }
        var bytesRead = stream.stream_ops.read(stream, buffer, offset, length, position);
        if (!seeking) stream.position += bytesRead;
        return bytesRead;
      },
  write(stream, buffer, offset, length, position = undefined, canOwn = undefined) {
        assert(offset >= 0);
        assert(buffer.subarray, 'FS.write expects a TypedArray');
        if (length < 0 || position < 0) {
          throw new FS.ErrnoError(EINVAL);
        }
        if (FS.isClosed(stream)) {
          throw new FS.ErrnoError(EBADF);
        }
        if ((stream.flags & O_ACCMODE) === O_RDONLY) {
          throw new FS.ErrnoError(EBADF);
        }
        if (FS.isDir(stream.node.mode)) {
          throw new FS.ErrnoError(EISDIR);
        }
        if (!stream.stream_ops.write) {
          throw new FS.ErrnoError(EINVAL);
        }
        if (stream.seekable && stream.flags & O_APPEND) {
          // seek to the end before writing in append mode
          FS.llseek(stream, 0, SEEK_END);
        }
        var seeking = typeof position !== 'undefined';
        if (!seeking) {
          position = stream.position;
        } else if (!stream.seekable) {
          throw new FS.ErrnoError(ESPIPE);
        }
        var bytesWritten = stream.stream_ops.write(stream, buffer, offset, length, position, canOwn);
        if (!seeking) stream.position += bytesWritten;
        return bytesWritten;
      },
  mmap(stream, length, position, prot, flags) {
        // User requests writing to file (prot & PROT_WRITE != 0).
        // Checking if we have permissions to write to the file unless
        // MAP_PRIVATE flag is set. According to POSIX spec it is possible
        // to write to file opened in read-only mode with MAP_PRIVATE flag,
        // as all modifications will be visible only in the memory of
        // the current process.
        if ((prot & PROT_WRITE)
            && !(flags & MAP_PRIVATE)
            && (stream.flags & O_ACCMODE) !== O_RDWR) {
          throw new FS.ErrnoError(EACCES);
        }
        if ((stream.flags & O_ACCMODE) === O_WRONLY) {
          throw new FS.ErrnoError(EACCES);
        }
        if (!stream.stream_ops.mmap) {
          throw new FS.ErrnoError(ENODEV);
        }
        if (!length) {
          throw new FS.ErrnoError(EINVAL);
        }
        return stream.stream_ops.mmap(stream, length, position, prot, flags);
      },
  msync(stream, buffer, offset, length, mmapFlags) {
        assert(offset >= 0);
        if (!stream.stream_ops.msync) {
          return 0;
        }
        return stream.stream_ops.msync(stream, buffer, offset, length, mmapFlags);
      },
  ioctl(stream, cmd, arg) {
        if (!stream.stream_ops.ioctl) {
          throw new FS.ErrnoError(ENOTTY);
        }
        return stream.stream_ops.ioctl(stream, cmd, arg);
      },
  readFile(path, opts = {}) {
        opts.flags ??= O_RDONLY;
        opts.encoding ??= 'binary';
        if (opts.encoding !== 'utf8' && opts.encoding !== 'binary') {
          abort(`Invalid encoding type "${opts.encoding}"`);
        }
        var stream = FS.open(path, opts.flags);
        var stat = FS.stat(path);
        var length = stat.size;
        var buf = new Uint8Array(length);
        FS.read(stream, buf, 0, length, 0);
        if (opts.encoding === 'utf8') {
          buf = UTF8ArrayToString(buf);
        }
        FS.close(stream);
        return buf;
      },
  writeFile(path, data, opts = {}) {
        opts.flags ??= O_TRUNC | O_CREAT | O_WRONLY;
        var stream = FS.open(path, opts.flags, opts.mode);
        data = FS_fileDataToTypedArray(data);
        FS.write(stream, data, 0, data.byteLength, undefined, opts.canOwn);
        FS.close(stream);
      },
  cwd:() => FS.currentPath,
  chdir(path) {
        var lookup = FS.lookupPath(path, { follow: true });
        if (lookup.node === null) {
          throw new FS.ErrnoError(ENOENT);
        }
        if (!FS.isDir(lookup.node.mode)) {
          throw new FS.ErrnoError(ENOTDIR);
        }
        var errCode = FS.nodePermissions(lookup.node, 'x');
        if (errCode) {
          throw new FS.ErrnoError(errCode);
        }
        FS.currentPath = lookup.path;
      },
  createDefaultDirectories() {
        FS.mkdir('/tmp');
        FS.mkdir('/home');
        FS.mkdir('/home/web_user');
      },
  createDefaultDevices() {
        // create /dev
        FS.mkdir('/dev');
        // setup /dev/null
        FS.registerDevice(FS.makedev(1, 3), {
          read: () => 0,
          write: (stream, buffer, offset, length, pos) => length,
          llseek: () => 0,
        });
        FS.mkdev('/dev/null', FS.makedev(1, 3));
        // setup /dev/tty and /dev/tty1
        // stderr needs to print output using err() rather than out()
        // so we register a second tty just for it.
        TTY.register(FS.makedev(5, 0), TTY.default_tty_ops);
        TTY.register(FS.makedev(6, 0), TTY.default_tty1_ops);
        FS.mkdev('/dev/tty', FS.makedev(5, 0));
        FS.mkdev('/dev/tty1', FS.makedev(6, 0));
        // setup /dev/[u]random
        // use a buffer to avoid overhead of individual crypto calls per byte
        var randomBuffer = new Uint8Array(1024), randomLeft = 0;
        var randomByte = () => {
          if (!randomLeft) {
            randomFill(randomBuffer);
            randomLeft = randomBuffer.byteLength;
          }
          return randomBuffer[--randomLeft];
        };
        FS.createDevice('/dev', 'random', randomByte);
        FS.createDevice('/dev', 'urandom', randomByte);
        // we're not going to emulate the actual shm device,
        // just create the tmp dirs that reside in it commonly
        FS.mkdir('/dev/shm');
        FS.mkdir('/dev/shm/tmp');
      },
  createSpecialDirectories() {
        // create /proc/self/fd which allows /proc/self/fd/6 => readlink gives the
        // name of the stream for fd 6 (see test_unistd_ttyname)
        FS.mkdir('/proc');
        var proc_self = FS.mkdir('/proc/self');
        FS.mkdir('/proc/self/fd');
        FS.mount({
          mount() {
            var node = FS.createNode(proc_self, 'fd', S_IFDIR | S_IRWXUGO, S_IXUGO);
            node.stream_ops = {
              llseek: MEMFS.stream_ops.llseek,
            };
            node.node_ops = {
              lookup(parent, name) {
                var fd = +name;
                var stream = FS.getStreamChecked(fd);
                var ret = {
                  parent: null,
                  mount: { mountpoint: 'fake' },
                  node_ops: { readlink: () => stream.path },
                  id: fd + 1,
                };
                ret.parent = ret; // make it look like a simple root node
                return ret;
              },
              readdir() {
                return Array.from(FS.streams.entries())
                  .filter(([k, v]) => v)
                  .map(([k, v]) => k.toString());
              }
            };
            return node;
          }
        }, {}, '/proc/self/fd');
      },
  createStandardStreams(input, output, error) {
        // TODO deprecate the old functionality of a single
        // input / output callback and that utilizes FS.createDevice
        // and instead require a unique set of stream ops
  
        // by default, we symlink the standard streams to the
        // default tty devices. however, if the standard streams
        // have been overwritten we create a unique device for
        // them instead.
        if (input) {
          FS.createDevice('/dev', 'stdin', input);
        } else {
          FS.symlink('/dev/tty', '/dev/stdin');
        }
        if (output) {
          FS.createDevice('/dev', 'stdout', null, output);
        } else {
          FS.symlink('/dev/tty', '/dev/stdout');
        }
        if (error) {
          FS.createDevice('/dev', 'stderr', null, error);
        } else {
          FS.symlink('/dev/tty1', '/dev/stderr');
        }
  
        // open default streams for the stdin, stdout and stderr devices
        var stdin = FS.open('/dev/stdin', O_RDONLY);
        var stdout = FS.open('/dev/stdout', O_WRONLY);
        var stderr = FS.open('/dev/stderr', O_WRONLY);
        assert(stdin.fd === 0, `invalid handle for stdin (${stdin.fd})`);
        assert(stdout.fd === 1, `invalid handle for stdout (${stdout.fd})`);
        assert(stderr.fd === 2, `invalid handle for stderr (${stderr.fd})`);
      },
  staticInit() {
        assert(!ENVIRONMENT_IS_PTHREAD, 'FS is only available on the main thread');
        FS.nameTable.length = 4096;
  
        FS.mount(MEMFS, {}, '/');
  
        FS.createDefaultDirectories();
        FS.createDefaultDevices();
        FS.createSpecialDirectories();
      },
  init(input = undefined, output = undefined, error = undefined) {
        assert(!ENVIRONMENT_IS_PTHREAD, 'FS is only available on the main thread');
        assert(!FS.initialized, 'FS.init was previously called. If you want to initialize later with custom parameters, remove any earlier calls (note that one is automatically added to the generated code)');
        FS.initialized = true;
  
        // Allow Module.stdin etc. to provide defaults, if none explicitly passed to us here
        input ??= Module['stdin'];
        output ??= Module['stdout'];
        error ??= Module['stderr'];
  
        FS.createStandardStreams(input, output, error);
      },
  quit() {
        FS.initialized = false;
        // force-flush all streams, so we get musl std streams printed out
        _fflush(0);
        // close all of our streams
        for (var stream of FS.streams) {
          if (stream) {
            FS.close(stream);
          }
        }
      },
  analyzePath(path, dontResolveLastLink = false) {
        warnOnce('FS.analyzePath is deprecated; use FS.lookupPath or FS.stat instead');
        // operate from within the context of the symlink's target
        try {
          var lookup = FS.lookupPath(path, { follow: !dontResolveLastLink });
          path = lookup.path;
        } catch (e) {
        }
        var ret = {
          isRoot: false, exists: false, error: 0, name: null, path: null, object: null,
          parentExists: false, parentPath: null, parentObject: null
        };
        try {
          var lookup = FS.lookupPath(path, { parent: true });
          ret.parentExists = true;
          ret.parentPath = lookup.path;
          ret.parentObject = lookup.node;
          ret.name = PATH.basename(path);
          lookup = FS.lookupPath(path, { follow: !dontResolveLastLink });
          ret.exists = true;
          ret.path = lookup.path;
          ret.object = lookup.node;
          ret.name = lookup.node.name;
          ret.isRoot = lookup.path === '/';
        } catch (e) {
          ret.error = e.errno;
        };
        return ret;
      },
  createPath(parent, path, canRead = undefined, canWrite = undefined) {
        parent = typeof parent === 'string' ? parent : FS.getPath(parent);
        var parts = path.split('/').reverse();
        while (parts.length) {
          var part = parts.pop();
          if (!part) continue;
          var current = PATH.join2(parent, part);
          try {
            FS.mkdir(current);
          } catch (e) {
            if (e.errno != EEXIST) throw e;
          }
          parent = current;
        }
        return current;
      },
  createFile(parent, name, properties, canRead = undefined, canWrite = undefined) {
        var path = PATH.join2(typeof parent === 'string' ? parent : FS.getPath(parent), name);
        var mode = FS_getMode(canRead, canWrite);
        return FS.create(path, mode);
      },
  createDataFile(parent, name, data = undefined, canRead = undefined, canWrite = undefined, canOwn = undefined) {
        var path = name;
        if (parent) {
          parent = typeof parent === 'string' ? parent : FS.getPath(parent);
          path = name ? PATH.join2(parent, name) : parent;
        }
        var mode = FS_getMode(canRead, canWrite);
        var node = FS.create(path, mode);
        if (data) {
          data = FS_fileDataToTypedArray(data);
          // make sure we can write to the file
          FS.chmod(node, mode | S_IWUGO);
          var stream = FS.open(node, O_TRUNC | O_CREAT | O_WRONLY);
          FS.write(stream, data, 0, data.length, 0, canOwn);
          FS.close(stream);
          FS.chmod(node, mode);
        }
      },
  createDevice(parent, name, input = undefined, output = undefined) {
        var path = PATH.join2(typeof parent === 'string' ? parent : FS.getPath(parent), name);
        var mode = FS_getMode(!!input, !!output);
        FS.createDevice.major ??= 64;
        var dev = FS.makedev(FS.createDevice.major++, 0);
        // Create a fake device that a set of stream ops to emulate
        // the old behavior.
        FS.registerDevice(dev, {
          open(stream) {
            stream.seekable = false;
          },
          close(stream) {
            // flush any pending line data
            if (output?.buffer?.length) {
              output(10);
            }
          },
          read(stream, buffer, offset, length, pos /* ignored */) {
            var bytesRead = 0;
            for (var i = 0; i < length; i++) {
              var result;
              try {
                result = input();
              } catch (e) {
                throw new FS.ErrnoError(EIO);
              }
              if (result === undefined && !bytesRead) {
                throw new FS.ErrnoError(EAGAIN);
              }
              if (result === null || result === undefined) break;
              bytesRead++;
              buffer[offset+i] = result;
            }
            if (bytesRead) {
              stream.node.atime = Date.now();
            }
            return bytesRead;
          },
          write(stream, buffer, offset, length, pos) {
            for (var i = 0; i < length; i++) {
              try {
                output(buffer[offset+i]);
              } catch (e) {
                throw new FS.ErrnoError(EIO);
              }
            }
            if (length) {
              stream.node.mtime = stream.node.ctime = Date.now();
            }
            return i;
          }
        });
        return FS.mkdev(path, mode, dev);
      },
  forceLoadFile(obj) {
        if (obj.isDevice || obj.isFolder || obj.link || obj.contents) return true;
        if (globalThis.XMLHttpRequest) {
          abort('Lazy loading should have been performed (contents set) in createLazyFile, but it was not. Lazy loading only works in web workers. Use --embed-file or --preload-file in emcc on the main thread.');
        } else { // Command-line.
          try {
            obj.contents = readBinary(obj.url);
          } catch (e) {
            throw new FS.ErrnoError(EIO);
          }
        }
      },
  createLazyFile(parent, name, url, canRead = undefined, canWrite = undefined) {
        // Lazy chunked Uint8Array (implements get and length from Uint8Array).
        // Actual getting is abstracted away for eventual reuse.
        class LazyUint8Array {
          lengthKnown = false;
          chunks = []; // Loaded chunks. Index is the chunk number
          get(idx) {
            if (idx > this.length-1 || idx < 0) {
              return undefined;
            }
            var chunkOffset = idx % this.chunkSize;
            var chunkNum = (idx / this.chunkSize)|0;
            return this.getter(chunkNum)[chunkOffset];
          }
          setDataGetter(getter) {
            this.getter = getter;
          }
          cacheLength() {
            // Find length
            var xhr = new XMLHttpRequest();
            xhr.open('HEAD', url, false);
            xhr.send(null);
            if (!(xhr.status >= 200 && xhr.status < 300 || xhr.status === 304)) abort(`Couldn't load ${url}. Status: ${xhr.status}`);
            var datalength = Number(xhr.getResponseHeader('Content-length'));
            var header;
            var hasByteServing = (header = xhr.getResponseHeader('Accept-Ranges')) && header === 'bytes';
            var usesGzip = (header = xhr.getResponseHeader('Content-Encoding')) && header === 'gzip';
  
            var chunkSize = 1024*1024; // Chunk size in bytes
  
            if (!hasByteServing) chunkSize = datalength;
  
            // Function to get a range from the remote URL.
            var doXHR = (from, to) => {
              if (from > to) abort(`invalid range (${from}, ${to}) or no bytes requested!`);
              if (to > datalength-1) abort(`only ${datalength} bytes available! programmer error!`);
  
              // TODO: Use mozResponseArrayBuffer, responseStream, etc. if available.
              var xhr = new XMLHttpRequest();
              xhr.open('GET', url, false);
              if (datalength !== chunkSize) xhr.setRequestHeader('Range', `bytes=${from}-${to}`);
  
              // Some hints to the browser that we want binary data.
              xhr.responseType = 'arraybuffer';
              if (xhr.overrideMimeType) {
                xhr.overrideMimeType('text/plain; charset=x-user-defined');
              }
  
              xhr.send(null);
              if (!(xhr.status >= 200 && xhr.status < 300 || xhr.status === 304)) abort(`Couldn't load ${url}. Status: ${xhr.status}`);
              if (xhr.response !== undefined) {
                return new Uint8Array(/** @type{Array<number>} */(xhr.response || []));
              }
              return intArrayFromString(xhr.responseText ?? '', true);
            };
            var lazyArray = this;
            lazyArray.setDataGetter((chunkNum) => {
              var start = chunkNum * chunkSize;
              var end = (chunkNum+1) * chunkSize - 1; // including this byte
              end = Math.min(end, datalength-1); // if datalength-1 is selected, this is the last block
              if (typeof lazyArray.chunks[chunkNum] === 'undefined') {
                lazyArray.chunks[chunkNum] = doXHR(start, end);
              }
              if (typeof lazyArray.chunks[chunkNum] === 'undefined') abort('doXHR failed!');
              return lazyArray.chunks[chunkNum];
            });
  
            if (usesGzip || !datalength) {
              // if the server uses gzip or doesn't supply the length, we have to download the whole file to get the (uncompressed) length
              chunkSize = datalength = 1; // this will force getter(0)/doXHR do download the whole file
              datalength = this.getter(0).length;
              chunkSize = datalength;
              out('LazyFiles on gzip forces download of the whole file when length is accessed');
            }
  
            this._length = datalength;
            this._chunkSize = chunkSize;
            this.lengthKnown = true;
          }
          get length() {
            if (!this.lengthKnown) {
              this.cacheLength();
            }
            return this._length;
          }
          get chunkSize() {
            if (!this.lengthKnown) {
              this.cacheLength();
            }
            return this._chunkSize;
          }
        }
  
        if (globalThis.XMLHttpRequest) {
          if (!ENVIRONMENT_IS_WORKER) abort('Cannot do synchronous binary XHRs outside webworkers in modern browsers. Use --embed-file or --preload-file in emcc');
          var lazyArray = new LazyUint8Array();
          var properties = { isDevice: false, contents: lazyArray };
        } else {
          var properties = { isDevice: false, url: url };
        }
  
        var node = FS.createFile(parent, name, properties, canRead, canWrite);
        // This is a total hack, but I want to get this lazy file code out of the
        // core of MEMFS. If we want to keep this lazy file concept I feel it should
        // be its own thin LAZYFS proxying calls to MEMFS.
        if (properties.contents) {
          node.contents = properties.contents;
        } else if (properties.url) {
          node.contents = null;
          node.url = properties.url;
        }
        // Add a function that defers querying the file size until it is asked the first time.
        Object.defineProperties(node, {
          usedBytes: {
            get: function() { return this.contents.length; }
          }
        });
        // override each stream op with one that tries to force load the lazy file first
        var stream_ops = {};
        for (const [key, fn] of Object.entries(node.stream_ops)) {
          stream_ops[key] = (...args) => {
            FS.forceLoadFile(node);
            return fn(...args);
          };
        }
        function writeChunks(stream, buffer, offset, length, position) {
          var contents = stream.node.contents;
          if (position >= contents.length)
            return 0;
          var size = Math.min(contents.length - position, length);
          assert(size >= 0);
          if (contents.slice) { // normal array
            for (var i = 0; i < size; i++) {
              buffer[offset + i] = contents[position + i];
            }
          } else {
            for (var i = 0; i < size; i++) { // LazyUint8Array from sync binary XHR
              buffer[offset + i] = contents.get(position + i);
            }
          }
          return size;
        }
        // use a custom read function
        stream_ops.read = (stream, buffer, offset, length, position) => {
          FS.forceLoadFile(node);
          return writeChunks(stream, buffer, offset, length, position)
        };
        // use a custom mmap function
        stream_ops.mmap = (stream, length, position, prot, flags) => {
          FS.forceLoadFile(node);
          var ptr = mmapAlloc(length);
          if (!ptr) {
            throw new FS.ErrnoError(ENOMEM);
          }
          writeChunks(stream, HEAP8, ptr, length, position);
          return { ptr, allocated: true };
        };
        node.stream_ops = stream_ops;
        return node;
      },
  };
  const R_OK = 4;
  const AT_FDCWD = -100;
  var SYSCALLS = {
  currentUmask:18,
  calculateAt(dirfd, path, allowEmpty = false) {
        if (PATH.isAbs(path)) {
          return path;
        }
        // relative path
        var dir;
        if (dirfd === AT_FDCWD) {
          dir = FS.cwd();
        } else {
          var dirstream = SYSCALLS.getStreamFromFD(dirfd);
          dir = dirstream.path;
        }
        if (path.length == 0) {
          if (!allowEmpty) {
            throw new FS.ErrnoError(ENOENT);;
          }
          return dir;
        }
        return dir + '/' + path;
      },
  writeStat(buf, stat) {
        HEAPU32[((buf)/4)] = stat.dev;
        HEAPU32[(((buf)+(4))/4)] = stat.mode;
        HEAPU64[(((buf)+(8))/8)] = BigInt(stat.nlink);
        HEAPU32[(((buf)+(16))/4)] = stat.uid;
        HEAPU32[(((buf)+(20))/4)] = stat.gid;
        HEAPU32[(((buf)+(24))/4)] = stat.rdev;
        HEAP64[(((buf)+(32))/8)] = BigInt(stat.size);
        HEAP32[(((buf)+(40))/4)] = 4096;
        HEAP32[(((buf)+(44))/4)] = stat.blocks;
        var atime = stat.atime.getTime();
        var mtime = stat.mtime.getTime();
        var ctime = stat.ctime.getTime();
        HEAP64[(((buf)+(48))/8)] = BigInt(Math.floor(atime / 1000));
        HEAPU64[(((buf)+(56))/8)] = BigInt((atime % 1000) * 1000 * 1000);
        HEAP64[(((buf)+(64))/8)] = BigInt(Math.floor(mtime / 1000));
        HEAPU64[(((buf)+(72))/8)] = BigInt((mtime % 1000) * 1000 * 1000);
        HEAP64[(((buf)+(80))/8)] = BigInt(Math.floor(ctime / 1000));
        HEAPU64[(((buf)+(88))/8)] = BigInt((ctime % 1000) * 1000 * 1000);
        HEAP64[(((buf)+(96))/8)] = BigInt(stat.ino);
        return 0;
      },
  writeStatFs(buf, stats) {
        HEAPU32[(((buf)+(8))/4)] = stats.bsize;
        HEAPU32[(((buf)+(72))/4)] = stats.bsize;
        HEAP64[(((buf)+(16))/8)] = BigInt(stats.blocks);
        HEAP64[(((buf)+(24))/8)] = BigInt(stats.bfree);
        HEAP64[(((buf)+(32))/8)] = BigInt(stats.bavail);
        HEAP64[(((buf)+(40))/8)] = BigInt(stats.files);
        HEAP64[(((buf)+(48))/8)] = BigInt(stats.ffree);
        HEAPU32[(((buf)+(56))/4)] = stats.fsid;
        HEAPU32[(((buf)+(80))/4)] = stats.flags;  // ST_NOSUID
        HEAPU32[(((buf)+(64))/4)] = stats.namelen;
      },
  doMsync(addr, stream, len, flags, offset) {
        if (!FS.isFile(stream.node.mode)) {
          throw new FS.ErrnoError(ENODEV);
        }
        if (flags & MAP_PRIVATE) {
          // MAP_PRIVATE calls need not to be synced back to underlying fs
          return 0;
        }
        var buffer = HEAPU8.subarray(addr, addr + len);
        FS.msync(stream, buffer, offset, len, flags);
      },
  getStreamFromFD(fd) {
        var stream = FS.getStreamChecked(fd);
        return stream;
      },
  varargs:undefined,
  getStr(ptr) {
        var ret = UTF8ToString(ptr);
        return ret;
      },
  };
  const S_IRWXO = 7;
  const W_OK = 2;
  const X_OK = 1;
  
  function ___syscall_faccessat(dirfd, path, amode, flags) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(3, 0, 1, dirfd, path, amode, flags);
  
    path = bigintToI53Checked(path);
  
  
  try {
  
      path = SYSCALLS.getStr(path);
      assert(!flags || flags == AT_EACCESS);
      path = SYSCALLS.calculateAt(dirfd, path);
      if (amode & ~S_IRWXO) {
        // need a valid mode
        return -EINVAL;
      }
      var lookup = FS.lookupPath(path, { follow: true });
      var node = lookup.node;
      if (!node) {
        return -ENOENT;
      }
      var perms = '';
      if (amode & R_OK) perms += 'r';
      if (amode & W_OK) perms += 'w';
      if (amode & X_OK) perms += 'x';
      if (perms /* otherwise, they've just passed F_OK */ && FS.nodePermissions(node, perms)) {
        return -EACCES;
      }
      return 0;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  
  }
  
  const F_DUPFD = 0;
  const F_GETFD = 1;
  const F_GETFL = 3;
  const F_GETLK = 5;
  const F_SETFD = 2;
  const F_SETFL = 4;
  const F_SETLK = 6;
  const F_SETLKW = 7;
  const F_UNLCK = 2;
  /** @type {!Int16Array} */
  var HEAP16;
  const O_ASYNC = 8192;
  const O_DIRECT = 16384;
  const O_NOATIME = 262144;
  const O_NONBLOCK = 2048;
  var syscallGetVarargI = () => {
      assert(SYSCALLS.varargs != undefined);
      // the `+` prepended here is necessary to convince the JSCompiler that varargs is indeed a number.
      var ret = HEAP32[((+SYSCALLS.varargs)/4)];
      SYSCALLS.varargs += 4;
      return ret;
    };
  var syscallGetVarargP = () => {
      assert(SYSCALLS.varargs != undefined);
      var ret = Number(HEAPU64[((SYSCALLS.varargs)/8)]);
      SYSCALLS.varargs += 8;
      return ret;
    };
  
  function ___syscall_fcntl64(fd, cmd, varargs) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(4, 0, 1, fd, cmd, varargs);
  
    varargs = bigintToI53Checked(varargs);
  
  
  SYSCALLS.varargs = varargs;
  try {
  
      var stream = SYSCALLS.getStreamFromFD(fd);
      switch (cmd) {
        case F_DUPFD: {
          var arg = syscallGetVarargI();
          if (arg < 0) {
            return -EINVAL;
          }
          while (FS.streams[arg]) {
            arg++;
          }
          var newStream;
          newStream = FS.dupStream(stream, arg);
          return newStream.fd;
        }
        case F_GETFD:
        case F_SETFD:
          return 0;  // FD_CLOEXEC makes no sense for a single process.
        case F_GETFL:
          return stream.flags;
        case F_SETFL: {
          var arg = syscallGetVarargI();
          var mask = O_APPEND | O_ASYNC | O_DIRECT | O_NOATIME | O_NONBLOCK;
          stream.flags = (stream.flags & ~mask) | (arg & mask);
          return 0;
        }
        case F_GETLK: {
          var arg = syscallGetVarargP();
          var offset = 0;
          // We're always unlocked.
          HEAP16[(((arg)+(offset))/2)] = F_UNLCK;
          return 0;
        }
        case F_SETLK:
        case F_SETLKW:
          // Pretend that the locking is successful. These are process-level locks,
          // and Emscripten programs are a single process. If we supported linking a
          // filesystem between programs, we'd need to do more here.
          // See https://github.com/emscripten-core/emscripten/issues/23697
          return 0;
      }
      return -EINVAL;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  
  }
  
  
  function ___syscall_fdatasync(fd) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(5, 0, 1, fd);
  
  try {
  
      var stream = SYSCALLS.getStreamFromFD(fd);
      return 0; // we can't do anything synchronously; the in-memory FS is already synced to
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  
  }
  
  
  function ___syscall_fstat64(fd, buf) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(6, 0, 1, fd, buf);
  
    buf = bigintToI53Checked(buf);
  
  
  try {
  
      return SYSCALLS.writeStat(buf, FS.fstat(fd));
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  
  }
  
  
  function ___syscall_ftruncate64(fd, length) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(7, 0, 1, fd, length);
  
    length = bigintToI53Checked(length);
  
  
  try {
  
      if (isNaN(length)) return -EFBIG;
      FS.ftruncate(fd, length);
      return 0;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  
  }
  
  const ERANGE = 68;
  var stringToUTF8 = (str, outPtr, maxBytesToWrite) => {
      assert(typeof maxBytesToWrite === 'number', 'stringToUTF8 requires a third parameter that specifies the length of the output buffer');
      return stringToUTF8Array(str, HEAPU8, outPtr, maxBytesToWrite);
    };
  
  function ___syscall_getcwd(buf, size) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(8, 0, 1, buf, size);
  
    buf = bigintToI53Checked(buf);
    size = bigintToI53Checked(size);
  
  
  try {
  
      if (!size) return -EINVAL;
      var cwd = FS.cwd();
      var cwdLengthInBytes = lengthBytesUTF8(cwd) + 1;
      if (size < cwdLengthInBytes) return -ERANGE;
      stringToUTF8(cwd, buf, size);
      return cwdLengthInBytes;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  
  }
  
  const DT_CHR = 2;
  const DT_DIR = 4;
  const DT_LNK = 10;
  const DT_REG = 8;
  
  function ___syscall_getdents64(fd, dirp, count) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(9, 0, 1, fd, dirp, count);
  
    dirp = bigintToI53Checked(dirp);
    count = bigintToI53Checked(count);
  
  
  try {
  
      var stream = SYSCALLS.getStreamFromFD(fd)
      stream.getdents ||= FS.readdir(stream.path);
  
      var struct_size = 280;
      var pos = 0;
      var off = FS.llseek(stream, 0, SEEK_CUR);
  
      var startIdx = Math.floor(off / struct_size);
      var endIdx = Math.min(stream.getdents.length, startIdx + Math.floor(count/struct_size))
      for (var idx = startIdx; idx < endIdx; idx++) {
        var id;
        var type;
        var name = stream.getdents[idx];
        if (name === '.') {
          id = stream.node.id;
          type = DT_DIR;
        }
        else if (name === '..') {
          var lookup = FS.lookupPath(stream.path, { parent: true });
          id = lookup.node.id;
          type = DT_DIR;
        }
        else {
          var child;
          try {
            child = FS.lookupNode(stream.node, name);
          } catch (e) {
            // If the entry is not a directory, file, or symlink, nodefs
            // lookupNode will raise EINVAL. Skip these and continue.
            if (e?.errno === EINVAL) {
              continue;
            }
            throw e;
          }
          id = child.id;
          type = FS.isChrdev(child.mode) ? DT_CHR : // character device.
                 FS.isDir(child.mode) ? DT_DIR :    // directory
                 FS.isLink(child.mode) ? DT_LNK :   // symbolic link.
                 DT_REG;                            // regular file.
        }
        assert(id);
        HEAP64[((dirp + pos)/8)] = BigInt(id);
        HEAP64[(((dirp + pos)+(8))/8)] = BigInt((idx + 1) * struct_size);
        HEAP16[(((dirp + pos)+(16))/2)] = 280;
        HEAP8[(dirp + pos)+(18)] = type;
        stringToUTF8(name, dirp + pos + 19, NAME_MAX + 1);
        pos += struct_size;
      }
      FS.llseek(stream, idx * struct_size, SEEK_SET);
      return pos;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  
  }
  
  var ___syscall_getegid32 = () => 0;
  var ___syscall_geteuid32 = () => 0;
  var ___syscall_getgid32 = () => 0;
  var ___syscall_getuid32 = () => 0;
  const FIONBIO = 21537;
  const FIONREAD = 21531;
  const NCCS = 32;
  const TCFLSH = 21515;
  const TCGETA = 21509;
  const TCGETS = 21505;
  const TCSETA = 21510;
  const TCSETAF = 21512;
  const TCSETAW = 21511;
  const TCSETS = 21506;
  const TCSETSF = 21508;
  const TCSETSW = 21507;
  const TIOCGPGRP = 21519;
  const TIOCGWINSZ = 21523;
  const TIOCSPGRP = 21520;
  const TIOCSWINSZ = 21524;
  
  function ___syscall_ioctl(fd, op, varargs) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(10, 0, 1, fd, op, varargs);
  
    varargs = bigintToI53Checked(varargs);
  
  
  SYSCALLS.varargs = varargs;
  try {
  
      var stream = SYSCALLS.getStreamFromFD(fd);
      switch (op) {
        case TCGETA: {
          if (!stream.tty) return -ENOTTY;
          return 0;
        }
        case TCGETS: {
          if (!stream.tty) return -ENOTTY;
          if (stream.tty.ops.ioctl_tcgets) {
            var termios = stream.tty.ops.ioctl_tcgets(stream);
            var argp = syscallGetVarargP();
            HEAP32[((argp)/4)] = termios.c_iflag || 0;
            HEAP32[(((argp)+(4))/4)] = termios.c_oflag || 0;
            HEAP32[(((argp)+(8))/4)] = termios.c_cflag || 0;
            HEAP32[(((argp)+(12))/4)] = termios.c_lflag || 0;
            for (var i = 0; i < NCCS; i++) {
              HEAP8[(argp + i)+(17)] = termios.c_cc[i] || 0;
            }
            return 0;
          }
          return 0;
        }
        case TCSETA:
        case TCSETAW:
        case TCSETAF: {
          if (!stream.tty) return -ENOTTY;
          return 0; // no-op, not actually adjusting terminal settings
        }
        case TCSETS:
        case TCSETSW:
        case TCSETSF: {
          if (!stream.tty) return -ENOTTY;
          if (stream.tty.ops.ioctl_tcsets) {
            var argp = syscallGetVarargP();
            var c_iflag = HEAP32[((argp)/4)];
            var c_oflag = HEAP32[(((argp)+(4))/4)];
            var c_cflag = HEAP32[(((argp)+(8))/4)];
            var c_lflag = HEAP32[(((argp)+(12))/4)];
            var c_cc = []
            for (var i = 0; i < NCCS; i++) {
              c_cc.push(HEAP8[(argp + i)+(17)]);
            }
            return stream.tty.ops.ioctl_tcsets(stream.tty, op, { c_iflag, c_oflag, c_cflag, c_lflag, c_cc });
          }
          return 0; // no-op, not actually adjusting terminal settings
        }
        case TIOCGPGRP: {
          if (!stream.tty) return -ENOTTY;
          var argp = syscallGetVarargP();
          HEAP32[((argp)/4)] = 0;
          return 0;
        }
        case TIOCSPGRP: {
          if (!stream.tty) return -ENOTTY;
          return -EINVAL; // not supported
        }
        case FIONBIO:
        case FIONREAD: {
          var argp = syscallGetVarargP();
          return FS.ioctl(stream, op, argp);
        }
        case TIOCGWINSZ: {
          // TODO: in theory we should write to the winsize struct that gets
          // passed in, but for now musl doesn't read anything on it
          if (!stream.tty) return -ENOTTY;
          if (stream.tty.ops.ioctl_tiocgwinsz) {
            var winsize = stream.tty.ops.ioctl_tiocgwinsz(stream.tty);
            var argp = syscallGetVarargP();
            HEAP16[((argp)/2)] = winsize[0];
            HEAP16[(((argp)+(2))/2)] = winsize[1];
          }
          return 0;
        }
        case TIOCSWINSZ: {
          // TODO: technically, this ioctl call should change the window size.
          // but, since emscripten doesn't have any concept of a terminal window
          // yet, we'll just silently throw it away as we do TIOCGWINSZ
          if (!stream.tty) return -ENOTTY;
          return 0;
        }
        case TCFLSH: {
          if (!stream.tty) return -ENOTTY;
          return 0;
        }
        default: return -EINVAL; // not supported
      }
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  
  }
  
  
  function ___syscall_lstat64(path, buf) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(11, 0, 1, path, buf);
  
    path = bigintToI53Checked(path);
    buf = bigintToI53Checked(buf);
  
  
  try {
  
      path = SYSCALLS.getStr(path);
      return SYSCALLS.writeStat(buf, FS.lstat(path));
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  
  }
  
  
  function ___syscall_mkdirat(dirfd, path, mode) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(12, 0, 1, dirfd, path, mode);
  
    path = bigintToI53Checked(path);
  
  
  try {
  
      path = SYSCALLS.getStr(path);
      path = SYSCALLS.calculateAt(dirfd, path);
      mode &= ~SYSCALLS.currentUmask;
      FS.mkdir(path, mode);
      return 0;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  
  }
  
  const AT_EMPTY_PATH = 4096;
  const AT_NO_AUTOMOUNT = 2048;
  const AT_SYMLINK_NOFOLLOW = 256;
  
  function ___syscall_newfstatat(dirfd, path, buf, flags) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(13, 0, 1, dirfd, path, buf, flags);
  
    path = bigintToI53Checked(path);
    buf = bigintToI53Checked(buf);
  
  
  try {
  
      path = SYSCALLS.getStr(path);
      var nofollow = flags & AT_SYMLINK_NOFOLLOW;
      var allowEmpty = flags & AT_EMPTY_PATH;
      flags = flags & (~(AT_SYMLINK_NOFOLLOW | AT_EMPTY_PATH | AT_NO_AUTOMOUNT));
      assert(!flags, `unknown flags in __syscall_newfstatat: ${flags}`);
      path = SYSCALLS.calculateAt(dirfd, path, allowEmpty);
      return SYSCALLS.writeStat(buf, nofollow ? FS.lstat(path) : FS.stat(path));
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  
  }
  
  
  function ___syscall_openat(dirfd, path, flags, varargs) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(14, 0, 1, dirfd, path, flags, varargs);
  
    path = bigintToI53Checked(path);
    varargs = bigintToI53Checked(varargs);
  
  
  SYSCALLS.varargs = varargs;
  try {
  
      path = SYSCALLS.getStr(path);
      path = SYSCALLS.calculateAt(dirfd, path);
      var mode = varargs ? syscallGetVarargI() : 0;
      if (flags & O_CREAT) {
        mode &= ~SYSCALLS.currentUmask;
      }
      return FS.open(path, flags, mode).fd;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  
  }
  
  
  function ___syscall_renameat(olddirfd, oldpath, newdirfd, newpath) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(15, 0, 1, olddirfd, oldpath, newdirfd, newpath);
  
    oldpath = bigintToI53Checked(oldpath);
    newpath = bigintToI53Checked(newpath);
  
  
  try {
  
      oldpath = SYSCALLS.getStr(oldpath);
      newpath = SYSCALLS.getStr(newpath);
      oldpath = SYSCALLS.calculateAt(olddirfd, oldpath);
      newpath = SYSCALLS.calculateAt(newdirfd, newpath);
      FS.rename(oldpath, newpath);
      return 0;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  
  }
  
  
  function ___syscall_rmdir(path) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(16, 0, 1, path);
  
    path = bigintToI53Checked(path);
  
  
  try {
  
      path = SYSCALLS.getStr(path);
      FS.rmdir(path);
      return 0;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  
  }
  
  
  function ___syscall_stat64(path, buf) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(17, 0, 1, path, buf);
  
    path = bigintToI53Checked(path);
    buf = bigintToI53Checked(buf);
  
  
  try {
  
      path = SYSCALLS.getStr(path);
      return SYSCALLS.writeStat(buf, FS.stat(path));
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  
  }
  
  const AT_REMOVEDIR = 512;
  
  function ___syscall_unlinkat(dirfd, path, flags) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(18, 0, 1, dirfd, path, flags);
  
    path = bigintToI53Checked(path);
  
  
  try {
  
      path = SYSCALLS.getStr(path);
      path = SYSCALLS.calculateAt(dirfd, path);
      if (!flags) {
        FS.unlink(path);
      } else if (flags === AT_REMOVEDIR) {
        FS.rmdir(path);
      } else {
        return -EINVAL;
      }
      return 0;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  
  }
  
  var getCppExceptionTag = () => ___cpp_exception;
  var getCppExceptionThrownObjectFromWebAssemblyException = (ex) => {
      // In Wasm EH, the value extracted from WebAssembly.Exception is a pointer
      // to the unwind header. Convert it to the actual thrown value.
      var unwind_header = ex.getArg(getCppExceptionTag(), 0);
      return ___thrown_object_from_unwind_exception(unwind_header);
    };
  var decrementExceptionRefcount = (ex) => {
      var ptr = getCppExceptionThrownObjectFromWebAssemblyException(ex);
      ___cxa_decrement_exception_refcount(ptr);
    };
  var getExceptionMessageCommon = (ptr) => {
      var sp = stackSave();
      var type_addr_addr = stackAlloc(8);
      var message_addr_addr = stackAlloc(8);
      ___get_exception_message(ptr, type_addr_addr, message_addr_addr);
      var type_addr = Number(HEAPU64[((type_addr_addr)/8)]);
      var message_addr = Number(HEAPU64[((message_addr_addr)/8)]);
      var type = UTF8ToString(type_addr);
      _free(type_addr);
      var message;
      if (message_addr) {
        message = UTF8ToString(message_addr);
        _free(message_addr);
      }
      stackRestore(sp);
      return [type, message];
    };
  var getExceptionMessage = (ex) => {
      var ptr = getCppExceptionThrownObjectFromWebAssemblyException(ex);
      return getExceptionMessageCommon(ptr);
    };
  var incrementExceptionRefcount = (ex) => {
      var ptr = getCppExceptionThrownObjectFromWebAssemblyException(ex);
      ___cxa_increment_exception_refcount(ptr);
    };
  var ___throw_exception_with_stack_trace = (ex) => {
      var e = new WebAssembly.Exception(getCppExceptionTag(), [ex], {traceStack: true});
      e.message = getExceptionMessage(e);
      throw e;
    };
  var __abort_js = () =>
      abort('native code called abort()');
  function __emscripten_init_main_thread_js(tb) {
    tb = bigintToI53Checked(tb);
  
  
      var can_block = !ENVIRONMENT_IS_WEB;
      // Feature detect whether the main thread can block.
      try {
        Atomics.wait(HEAP32, 0, 0, 0)
        can_block = true;
      } catch (e) {}
      // Pass the thread address to the native code where they are stored in wasm
      // globals which act as a form of TLS. Global constructors trying
      // to access this value will read the wrong value, but that is UB anyway.
      __emscripten_thread_init(
        tb,
        /*is_main=*/!ENVIRONMENT_IS_WORKER,
        /*is_runtime=*/1,
        can_block,
        /*default_stacksize=*/8388608,
        /*start_profiling=*/false,
      );
      PThread.threadInitTLS();
    ;
  }
  function __emscripten_notify_mailbox_postmessage(targetThread, currThreadId) {
    targetThread = bigintToI53Checked(targetThread);
    currThreadId = bigintToI53Checked(currThreadId);
  
  
      if (targetThread == currThreadId) {
        setTimeout(checkMailbox);
      } else if (ENVIRONMENT_IS_PTHREAD) {
        postMessage({targetThread, cmd: CMD_CHECK_MAILBOX});
      } else {
        var worker = PThread.pthreads[targetThread];
        if (!worker) {
          err(`Cannot send message to thread with ID ${targetThread}, unknown thread ID!`);
          return;
        }
        worker.postMessage({cmd: CMD_CHECK_MAILBOX});
      }
    ;
  }
  var proxiedJSCallArgs = [];
  function __emscripten_receive_on_main_thread_js(funcIndex, emAsmAddr, callingThread, bufSize, args, ctx, ctxArgs) {
    emAsmAddr = bigintToI53Checked(emAsmAddr);
    callingThread = bigintToI53Checked(callingThread);
    args = bigintToI53Checked(args);
    ctx = bigintToI53Checked(ctx);
    ctxArgs = bigintToI53Checked(ctxArgs);
  
  
      // Sometimes we need to backproxy events to the calling thread (e.g.
      // HTML5 DOM events handlers such as
      // emscripten_set_mousemove_callback()), so keep track in a globally
      // accessible variable about the thread that initiated the proxying.
      proxiedJSCallArgs.length = 0;
      var b = ((args)/8);
      var end = ((args + bufSize)/8);
      while (b < end) {
        var arg;
        if (HEAP64[b++]) {
          // It's a BigInt.
          arg = HEAP64[b++];
        } else {
          // It's a Number.
          arg = HEAPF64[b++];
        }
        proxiedJSCallArgs.push(arg);
      }
      // Proxied JS library funcs use funcIndex and EM_ASM functions use emAsmAddr
      var func = emAsmAddr ? ASM_CONSTS[emAsmAddr] : proxiedFunctionTable[funcIndex];
      assert(!(funcIndex && emAsmAddr));
      assert(func.length == proxiedJSCallArgs.length, 'Call args mismatch in _emscripten_receive_on_main_thread_js');
      PThread.currentProxiedOperationCallerThread = callingThread;
      var rtn = func(...proxiedJSCallArgs);
      PThread.currentProxiedOperationCallerThread = 0;
      // In memory64 mode some proxied functions return bigint/pointer but
      // our return type is i53/double.
      var coerceRtn = (rtn) => typeof rtn === 'bigint' ? bigintToI53Checked(rtn) : rtn;
      if (ctx) {
        // A PROXY_SYNC_ASYNC / PROXY_PROMISE function may complete synchronously
        // with a plain value, so we cannot just do `rtn.then(..)` here.
        Promise.resolve(rtn).then(
          (resolvedRtn) => __emscripten_run_js_on_main_thread_done(ctx, ctxArgs, coerceRtn(resolvedRtn), true),
          () => __emscripten_run_js_on_main_thread_done(ctx, ctxArgs, 0, false));
        return;
      }
      rtn = coerceRtn(rtn);
      // Proxied functions can return any type except bigint.  All other types
      // coerce to f64/double (the return type of this function in C) but not
      // bigint.
      assert(typeof rtn !== 'bigint');
      return rtn;
    ;
  }
  var __emscripten_runtime_keepalive_clear = () => {
      noExitRuntime = false;
      runtimeKeepaliveCounter = 0;
    };
  function __emscripten_thread_cleanup(thread) {
    thread = bigintToI53Checked(thread);
  
  
      // Called when a thread needs to be cleaned up so it can be reused.
      // A thread is considered reusable when it either returns from its
      // entry point, calls pthread_exit, or acts upon a cancellation.
      // Detached threads are responsible for calling this themselves,
      // otherwise pthread_join is responsible for calling this.
      if (!ENVIRONMENT_IS_PTHREAD) cleanupThread(thread);
      else postMessage({ cmd: CMD_CLEANUP_THREAD, thread });
    ;
  }

  function __emscripten_thread_set_strongref(thread) {
    thread = bigintToI53Checked(thread);
  
  
      // Called when a thread needs to be strongly referenced.
      // Currently only used for:
      // - keeping the "main" thread alive in PROXY_TO_PTHREAD mode;
      // - crashed threads that need to propagate the uncaught exception
      //   back to the main thread.
      if (ENVIRONMENT_IS_NODE) {
        var worker = PThread.pthreads[thread];
        worker.ref();
        // Also, record that we called strongref, in case this function is called
        // bafore the 'loaded' callback from the thread (where we would normally
        // `unref` it.
        worker.strongref = 1;
      }
    ;
  }
  function __gmtime_js(time, tmPtr) {
    time = bigintToI53Checked(time);
    tmPtr = bigintToI53Checked(tmPtr);
  
  
      var date = new Date(time * 1000);
      if (isNaN(date.getTime())) {
        return 1;
      }
      HEAP32[((tmPtr)/4)] = date.getUTCSeconds();
      HEAP32[(((tmPtr)+(4))/4)] = date.getUTCMinutes();
      HEAP32[(((tmPtr)+(8))/4)] = date.getUTCHours();
      HEAP32[(((tmPtr)+(12))/4)] = date.getUTCDate();
      HEAP32[(((tmPtr)+(16))/4)] = date.getUTCMonth();
      HEAP32[(((tmPtr)+(20))/4)] = date.getUTCFullYear()-1900;
      HEAP32[(((tmPtr)+(24))/4)] = date.getUTCDay();
      var start = Date.UTC(date.getUTCFullYear(), 0, 1, 0, 0, 0, 0);
      var yday = ((date.getTime() - start) / (1000 * 60 * 60 * 24))|0;
      HEAP32[(((tmPtr)+(28))/4)] = yday;
      return 0;
    ;
  }
  var MONTH_DAYS_LEAP_CUMULATIVE = [0,31,60,91,121,152,182,213,244,274,305,335];
  var MONTH_DAYS_REGULAR_CUMULATIVE = [0,31,59,90,120,151,181,212,243,273,304,334];
  var isLeapYear = (year) => year%4 === 0 && (year%100 !== 0 || year%400 === 0);
  var ydayFromDate = (date) => {
      var leap = isLeapYear(date.getFullYear());
      var monthDaysCumulative = (leap ? MONTH_DAYS_LEAP_CUMULATIVE : MONTH_DAYS_REGULAR_CUMULATIVE);
      var yday = monthDaysCumulative[date.getMonth()] + date.getDate() - 1; // -1 since it's days since Jan 1
  
      return yday;
    };
  function __localtime_js(time, tmPtr) {
    time = bigintToI53Checked(time);
    tmPtr = bigintToI53Checked(tmPtr);
  
  
      var date = new Date(time*1000);
      if (isNaN(date.getTime())) {
        return 1;
      }
      HEAP32[((tmPtr)/4)] = date.getSeconds();
      HEAP32[(((tmPtr)+(4))/4)] = date.getMinutes();
      HEAP32[(((tmPtr)+(8))/4)] = date.getHours();
      HEAP32[(((tmPtr)+(12))/4)] = date.getDate();
      HEAP32[(((tmPtr)+(16))/4)] = date.getMonth();
      HEAP32[(((tmPtr)+(20))/4)] = date.getFullYear()-1900;
      HEAP32[(((tmPtr)+(24))/4)] = date.getDay();
  
      var yday = ydayFromDate(date)|0;
      HEAP32[(((tmPtr)+(28))/4)] = yday;
      HEAP64[(((tmPtr)+(40))/8)] = BigInt(-(date.getTimezoneOffset() * 60));
  
      // Attention: DST is in December in South, and some regions don't have DST at all.
      var start = new Date(date.getFullYear(), 0, 1);
      var summerOffset = new Date(date.getFullYear(), 6, 1).getTimezoneOffset();
      var winterOffset = start.getTimezoneOffset();
      var dst = (summerOffset != winterOffset && date.getTimezoneOffset() == Math.min(winterOffset, summerOffset))|0;
      HEAP32[(((tmPtr)+(32))/4)] = dst;
      return 0;
    ;
  }
  
  function __mmap_js(len, prot, flags, fd, offset, allocated, addr) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(19, 0, 1, len, prot, flags, fd, offset, allocated, addr);
  
    len = bigintToI53Checked(len);
    offset = bigintToI53Checked(offset);
    allocated = bigintToI53Checked(allocated);
    addr = bigintToI53Checked(addr);
  
  
  try {
  
      // musl's mmap doesn't allow values over a certain limit
      // see OFF_MASK in mmap.c.
      assert(!isNaN(offset));
      var stream = SYSCALLS.getStreamFromFD(fd);
      var res = FS.mmap(stream, len, offset, prot, flags);
      var ptr = res.ptr;
      HEAP32[((allocated)/4)] = res.allocated;
      HEAPU64[((addr)/8)] = BigInt(ptr);
      return 0;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return -e.errno;
  }
  ;
  
  }
  
  function __timegm_js(tmPtr) {
    tmPtr = bigintToI53Checked(tmPtr);
  
  var ret = (() => { 
      var time = Date.UTC(HEAP32[(((tmPtr)+(20))/4)] + 1900,
                          HEAP32[(((tmPtr)+(16))/4)],
                          HEAP32[(((tmPtr)+(12))/4)],
                          HEAP32[(((tmPtr)+(8))/4)],
                          HEAP32[(((tmPtr)+(4))/4)],
                          HEAP32[((tmPtr)/4)],
                          0);
      var date = new Date(time);
      if (isNaN(date.getTime())) {
        return -1;
      }
  
      HEAP32[(((tmPtr)+(24))/4)] = date.getUTCDay();
      var start = Date.UTC(date.getUTCFullYear(), 0, 1, 0, 0, 0, 0);
      var yday = ((date.getTime() - start) / (1000 * 60 * 60 * 24))|0;
      HEAP32[(((tmPtr)+(28))/4)] = yday;
  
      return date.getTime() / 1000;
     })();
  return BigInt(ret);
  }
  const TZNAME_MAX = 16;
  function __tzset_js(timezone, daylight, std_name, dst_name) {
    timezone = bigintToI53Checked(timezone);
    daylight = bigintToI53Checked(daylight);
    std_name = bigintToI53Checked(std_name);
    dst_name = bigintToI53Checked(dst_name);
  
  
      // TODO: Use (malleable) environment variables instead of system settings.
      var currentYear = new Date().getFullYear();
      var winter = new Date(currentYear, 0, 1);
      var summer = new Date(currentYear, 6, 1);
      var winterOffset = winter.getTimezoneOffset();
      var summerOffset = summer.getTimezoneOffset();
  
      // Local standard timezone offset. Local standard time is not adjusted for
      // daylight savings.  This code uses the fact that getTimezoneOffset returns
      // a greater value during Standard Time versus Daylight Saving Time (DST).
      // Thus it determines the expected output during Standard Time, and it
      // compares whether the output of the given date the same (Standard) or less
      // (DST).
      var stdTimezoneOffset = Math.max(winterOffset, summerOffset);
  
      // timezone is specified as seconds west of UTC ("The external variable
      // `timezone` shall be set to the difference, in seconds, between
      // Coordinated Universal Time (UTC) and local standard time."), the same
      // as returned by stdTimezoneOffset.
      // See http://pubs.opengroup.org/onlinepubs/009695399/functions/tzset.html
      HEAPU64[((timezone)/8)] = BigInt(stdTimezoneOffset * 60);
  
      HEAP32[((daylight)/4)] = Number(winterOffset != summerOffset);
  
      var extractZone = (timezoneOffset) => {
        // Why inverse sign?
        // Read here https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Date/getTimezoneOffset
        var sign = timezoneOffset >= 0 ? '-' : '+';
  
        var absOffset = Math.abs(timezoneOffset)
        var hours = String(Math.floor(absOffset / 60)).padStart(2, '0');
        var minutes = String(absOffset % 60).padStart(2, '0');
  
        return `UTC${sign}${hours}${minutes}`;
      }
  
      var winterName = extractZone(winterOffset);
      var summerName = extractZone(summerOffset);
      assert(winterName);
      assert(summerName);
      assert(lengthBytesUTF8(winterName) <= TZNAME_MAX, `timezone name truncated to fit in TZNAME_MAX (${winterName})`);
      assert(lengthBytesUTF8(summerName) <= TZNAME_MAX, `timezone name truncated to fit in TZNAME_MAX (${summerName})`);
      if (summerOffset < winterOffset) {
        // Northern hemisphere
        stringToUTF8(winterName, std_name, TZNAME_MAX + 1);
        stringToUTF8(summerName, dst_name, TZNAME_MAX + 1);
      } else {
        stringToUTF8(winterName, dst_name, TZNAME_MAX + 1);
        stringToUTF8(summerName, std_name, TZNAME_MAX + 1);
      }
    ;
  }
  const __WASI_CLOCKID_REALTIME = 0;
  const __WASI_CLOCKID_THREAD_CPUTIME_ID = 3;
  var checkWasiClock = (clock_id) => clock_id >= __WASI_CLOCKID_REALTIME && clock_id <= __WASI_CLOCKID_THREAD_CPUTIME_ID;
  const nowIsMonotonic = 1;
  var _emscripten_date_now = () => Date.now();
  var timeOrigin = performance.timeOrigin;
  var _emscripten_get_now = () => timeOrigin + performance.now();
  function _clock_time_get(clk_id, ignored_precision, ptime) {
    ignored_precision = bigintToI53Checked(ignored_precision);
    ptime = bigintToI53Checked(ptime);
  
  
      if (!checkWasiClock(clk_id)) {
        return EINVAL;
      }
      var now;
      // all wasi clocks but realtime are monotonic
      if (clk_id === __WASI_CLOCKID_REALTIME) {
        now = _emscripten_date_now();
      } else if (nowIsMonotonic) {
        now = _emscripten_get_now();
      } else {
        return ENOSYS;
      }
      // "now" is in ms, and wasi times are in ns.
      var nsec = Math.round(now * 1_000_000);
      HEAP64[((ptime)/8)] = BigInt(nsec);
      return 0;
    ;
  }
  /** @type {function(?, ?): boolean} */
  var hasOwn = Object.hasOwn;
  const STACK_ALIGN = 16;
  var readEmAsmArgsArray = [];
  var readEmAsmArgs = (sigPtr, buf) => {
      // Nobody should have mutated _readEmAsmArgsArray underneath us to be something else than an array.
      assert(Array.isArray(readEmAsmArgsArray));
      // The input buffer is allocated on the stack, so it must be stack-aligned.
      assert(buf % STACK_ALIGN == 0);
      readEmAsmArgsArray.length = 0;
      var ch;
      // Most arguments are i32s, so shift the buffer pointer so it is a plain
      // index into HEAP32.
      while (ch = HEAPU8[sigPtr++]) {
        var chr = String.fromCharCode(ch);
        var validChars = ['d', 'f', 'i', 'p'];
        // In WASM_BIGINT mode we support passing i64 values as bigint.
        validChars.push('j');
        assert(validChars.includes(chr), `Invalid character ${ch}("${chr}") in readEmAsmArgs! Use only [${validChars}], and do not specify "v" for void return argument.`);
        // Floats are always passed as doubles, so all types except for 'i'
        // are 8 bytes and require alignment.
        var wide = (ch != 105);
        buf += wide && (buf % 8) ? 4 : 0;
        readEmAsmArgsArray.push(
          // Special case for pointers under wasm64 or CAN_ADDRESS_2GB mode.
          ch == 112 ? Number(HEAPU64[((buf)/8)]) :
          ch == 106 ? HEAP64[((buf)/8)] :
          ch == 105 ?
            HEAP32[((buf)/4)] :
            HEAPF64[((buf)/8)]
        );
        buf += wide ? 8 : 4;
      }
      return readEmAsmArgsArray;
    };
  var runMainThreadEmAsm = (emAsmAddr, sigPtr, argbuf, sync) => {
      var args = readEmAsmArgs(sigPtr, argbuf);
      if (ENVIRONMENT_IS_PTHREAD) {
        // EM_ASM functions are variadic, receiving the actual arguments as a buffer
        // in memory. the last parameter (argBuf) points to that data. We need to
        // always un-variadify that, *before proxying*, as in the async case this
        // is a stack allocation that LLVM made, which may go away before the main
        // thread gets the message. For that reason we handle proxying *after* the
        // call to readEmAsmArgs, and therefore we do that manually here instead
        // of using __proxy. (And for simplicity, do the same in the sync
        // case as well, even though it's not strictly necessary, to keep the two
        // code paths as similar as possible on both sides.)
        return proxyToMainThread(0, emAsmAddr, sync, ...args);
      }
      assert(hasOwn(ASM_CONSTS, emAsmAddr), `No EM_ASM constant found at address ${emAsmAddr}.  The loaded WebAssembly file is likely out of sync with the generated JavaScript.`);
      return ASM_CONSTS[emAsmAddr](...args);
    };
  function _emscripten_asm_const_int_sync_on_main_thread(emAsmAddr, sigPtr, argbuf) {
    emAsmAddr = bigintToI53Checked(emAsmAddr);
    sigPtr = bigintToI53Checked(sigPtr);
    argbuf = bigintToI53Checked(argbuf);
  
  return runMainThreadEmAsm(emAsmAddr, sigPtr, argbuf, 1);
  }
  function _emscripten_asm_const_double_sync_on_main_thread(a1,a2,a3) {
    a1 = bigintToI53Checked(a1);
    a2 = bigintToI53Checked(a2);
    a3 = bigintToI53Checked(a3);
  
  return _emscripten_asm_const_int_sync_on_main_thread(a1,a2,a3);
  }
  var runEmAsmFunction = (code, sigPtr, argbuf) => {
      var args = readEmAsmArgs(sigPtr, argbuf);
      assert(hasOwn(ASM_CONSTS, code), `No EM_ASM constant found at address ${code}.  The loaded WebAssembly file is likely out of sync with the generated JavaScript.`);
      return ASM_CONSTS[code](...args);
    };
  function _emscripten_asm_const_int(code, sigPtr, argbuf) {
    code = bigintToI53Checked(code);
    sigPtr = bigintToI53Checked(sigPtr);
    argbuf = bigintToI53Checked(argbuf);
  
  
      return runEmAsmFunction(code, sigPtr, argbuf);
    ;
  }

  var _emscripten_asm_const_ptr_sync_on_main_thread = (emAsmAddr, sigPtr, argbuf) => {
    emAsmAddr = bigintToI53Checked(emAsmAddr);
    sigPtr = bigintToI53Checked(sigPtr);
    argbuf = bigintToI53Checked(argbuf);
  
  var ret = runMainThreadEmAsm(emAsmAddr, sigPtr, argbuf, 1);
  return BigInt(ret);
  };
  var _emscripten_check_blocking_allowed = () => {
      if (ENVIRONMENT_IS_NODE) return;
  
      if (ENVIRONMENT_IS_WORKER) return; // Blocking in a worker/pthread is fine.
  
      warnOnce('Blocking on the main thread is very dangerous, see https://emscripten.org/docs/porting/pthreads.html#blocking-on-the-main-browser-thread');
  
    };
  /** @param {number=} timeout */
  var safeSetTimeout = (func, timeout) => {
      runtimeKeepalivePush();
      var id = safeSetTimeout.nextId++;
      safeSetTimeout.pending.set(id, setTimeout(() => {
        safeSetTimeout.pending.delete(id);
        runtimeKeepalivePop();
        callUserCallback(func);
      }, timeout));
      return id;
    };
  var safeClearTimeout = (id) => {
      var handle = safeSetTimeout.pending.get(id);
      if (!handle) return;
      safeSetTimeout.pending.delete(id);
      clearTimeout(handle);
      runtimeKeepalivePop();
    };

  function _emscripten_err(str) {
    str = bigintToI53Checked(str);
  
  return err(UTF8ToString(str));
  }
  const EMSCRIPTEN_EVENT_TARGET_DOCUMENT = 1;
  const EMSCRIPTEN_RESULT_NOT_SUPPORTED = -1;
  const EMSCRIPTEN_RESULT_SUCCESS = 0;
  const EMSCRIPTEN_RESULT_INVALID_PARAM = -5;
  const EMSCRIPTEN_RESULT_UNKNOWN_TARGET = -4;
  const EM_CALLBACK_THREAD_CONTEXT_CALLING_THREAD = 2;
  const EM_CALLBACK_THREAD_CONTEXT_MAIN_RUNTIME_THREAD = 1;
  var JSEvents = {
  removeAllEventListeners() {
        while (JSEvents.eventHandlers.length) {
          JSEvents._removeHandler(JSEvents.eventHandlers.length - 1);
        }
        JSEvents.deferredCalls = [];
      },
  inEventHandler:0,
  deferredCalls:[],
  deferCall(targetFunction, precedence, argsList) {
        function arraysHaveEqualContent(arrA, arrB) {
          if (arrA.length != arrB.length) return false;
  
          for (var i = 0; i < arrA.length; i++) {
            if (arrA[i] != arrB[i]) return false;
          }
          return true;
        }
        // Test if the given call was already queued, and if so, don't add it again.
        for (var call of JSEvents.deferredCalls) {
          if (call.targetFunction == targetFunction && arraysHaveEqualContent(call.argsList, argsList)) {
            return;
          }
        }
        JSEvents.deferredCalls.push({
          targetFunction,
          precedence,
          argsList
        });
  
        JSEvents.deferredCalls.sort((x,y) => x.precedence - y.precedence);
      },
  removeDeferredCalls(targetFunction) {
        JSEvents.deferredCalls = JSEvents.deferredCalls.filter((call) => call.targetFunction != targetFunction);
      },
  canPerformEventHandlerRequests() {
        // Browsers that support navigator.userActivation.isActive: https://developer.mozilla.org/en-US/docs/Web/API/UserActivation/isActive
        // We are targeting modern browsers where navigator.userActivation.isActive is unconditionally supported.
        return navigator.userActivation.isActive;
      },
  runDeferredCalls() {
        if (!JSEvents.canPerformEventHandlerRequests()) {
          return;
        }
        var deferredCalls = JSEvents.deferredCalls;
        JSEvents.deferredCalls = [];
        for (var call of deferredCalls) {
          call.targetFunction(...call.argsList);
        }
      },
  eventHandlers:[],
  removeAllHandlersOnTarget:(target, eventTypeString = undefined) => {
        for (var i = 0; i < JSEvents.eventHandlers.length; ++i) {
          if (JSEvents.eventHandlers[i].target == target &&
            (!eventTypeString || eventTypeString == JSEvents.eventHandlers[i].eventTypeString)) {
             JSEvents._removeHandler(i--);
           }
        }
      },
  _removeHandler(i) {
        var h = JSEvents.eventHandlers[i];
        h.target.removeEventListener(h.eventTypeString, h.eventListenerFunc, h.useCapture);
        JSEvents.eventHandlers.splice(i, 1);
      },
  registerOrRemoveHandler(eventHandler) {
        if (!eventHandler.target) {
          err('registerOrRemoveHandler: the target element for event handler registration does not exist, when processing the following event handler registration:');
          console.dir(eventHandler);
          return EMSCRIPTEN_RESULT_UNKNOWN_TARGET;
        }
        if (eventHandler.callbackfunc) {
          eventHandler.eventListenerFunc = function(event) {
            // Increment nesting count for the event handler.
            ++JSEvents.inEventHandler;
            JSEvents.currentEventHandler = eventHandler;
            // Process any old deferred calls the user has placed.
            JSEvents.runDeferredCalls();
            // Process the actual event, calls back to user C code handler.
            eventHandler.handlerFunc(event);
            // Process any new deferred calls that were placed right now from this event handler.
            JSEvents.runDeferredCalls();
            // Out of event handler - restore nesting count.
            --JSEvents.inEventHandler;
          };
  
          eventHandler.target.addEventListener(eventHandler.eventTypeString,
                                               eventHandler.eventListenerFunc,
                                               eventHandler.useCapture);
          JSEvents.eventHandlers.push(eventHandler);
        } else {
          for (var i = 0; i < JSEvents.eventHandlers.length; ++i) {
            if (JSEvents.eventHandlers[i].target == eventHandler.target
             && JSEvents.eventHandlers[i].eventTypeString == eventHandler.eventTypeString) {
               JSEvents._removeHandler(i--);
             }
          }
        }
        return EMSCRIPTEN_RESULT_SUCCESS;
      },
  removeSingleHandler(eventHandler) {
        let success = false;
        for (let i = 0; i < JSEvents.eventHandlers.length; ++i) {
          const handler = JSEvents.eventHandlers[i];
          if (handler.target === eventHandler.target
            && handler.eventTypeId === eventHandler.eventTypeId
            && handler.callbackfunc === eventHandler.callbackfunc
            && handler.userData === eventHandler.userData) {
            // in some very rare cases (ex: Safari / fullscreen events), there is more than 1 handler (eventTypeString is different)
            JSEvents._removeHandler(i--);
            success = true;
          }
        }
        return success ? EMSCRIPTEN_RESULT_SUCCESS : EMSCRIPTEN_RESULT_INVALID_PARAM;
      },
  getTargetThreadForEventCallback(targetThread = undefined) {
        switch (targetThread) {
          case EM_CALLBACK_THREAD_CONTEXT_MAIN_RUNTIME_THREAD:
            // The event callback for the current event should be called on the
            // main browser thread. (0 == don't proxy)
            return 0;
          case EM_CALLBACK_THREAD_CONTEXT_CALLING_THREAD:
            // The event callback for the current event should be backproxied to
            // the thread that is registering the event.
            // This can be 0 in the case that the caller uses
            // EM_CALLBACK_THREAD_CONTEXT_CALLING_THREAD but on the main thread
            // itself.
            return PThread.currentProxiedOperationCallerThread;
          default:
            // The event callback for the current event should be proxied to the
            // given specific thread.
            return targetThread;
        }
      },
  getNodeNameForTarget(target) {
        if (target == window) return '#window';
        if (target == screen) return '#screen';
        return target?.nodeName ?? '';
      },
  fullscreenEnabled() {
        return document.fullscreenEnabled
         ;
      },
  };
  const EMSCRIPTEN_FULLSCREEN_CANVAS_SCALE_NONE = 0;
  const EMSCRIPTEN_FULLSCREEN_SCALE_DEFAULT = 0;
  const EMSCRIPTEN_RESULT_INVALID_TARGET = -3;
  const EMSCRIPTEN_FULLSCREEN_CANVAS_SCALE_HIDEF = 2;
  const EMSCRIPTEN_FULLSCREEN_FILTERING_NEAREST = 1;
  const EMSCRIPTEN_FULLSCREEN_SCALE_ASPECT = 2;
  const EMSCRIPTEN_FULLSCREEN_SCALE_CENTER = 3;
  /** @type {Object} */
  var specialHTMLTargets = [0, globalThis.document ?? 0, globalThis.window ?? 0];
  var getBoundingClientRect = (e) => specialHTMLTargets.includes(e) ? {'left':0,'top':0} : e.getBoundingClientRect();
  var stringToUTF8OnStack = (str) => {
      var size = lengthBytesUTF8(str) + 1;
      var ret = stackAlloc(size);
      stringToUTF8(str, ret, size);
      return ret;
    };
  const EMSCRIPTEN_EVENT_TARGET_WINDOW = 2;
  var maybeCStringToJsString = (cString) => {
      // 'cString > EMSCRIPTEN_EVENT_TARGET_WINDOW' checks if the input is a
      // pointer, and isn't of the special values we accept here,
      // EMSCRIPTEN_EVENT_TARGET_* (which map to 0, 1, 2).
      // In other words, if cString > EMSCRIPTEN_EVENT_TARGET_WINDOW then it's a
      // pointer to a valid place in memory, and points to a C string.
      return cString > EMSCRIPTEN_EVENT_TARGET_WINDOW ? UTF8ToString(cString) : cString;
    };
  var findEventTarget = (target) => {
      target = maybeCStringToJsString(target);
      var domElement = specialHTMLTargets[target] || globalThis.document?.querySelector(target);
      return domElement;
    };
  var getCanvasSizeCallingThread = (target, width, height) => {
      var canvas = findCanvasEventTarget(target);
      if (!canvas) return EMSCRIPTEN_RESULT_UNKNOWN_TARGET;
  
      if (!canvas.controlTransferredOffscreen) {
        HEAP32[((width)/4)] = canvas.width;
        HEAP32[((height)/4)] = canvas.height;
      } else {
        return EMSCRIPTEN_RESULT_UNKNOWN_TARGET;
      }
      return EMSCRIPTEN_RESULT_SUCCESS;
    };
  
  function getCanvasSizeMainThread(target, width, height) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(21, 0, 1, target, width, height);
  return getCanvasSizeCallingThread(target, width, height)
  }
  
  function _emscripten_get_canvas_element_size(target, width, height) {
    target = bigintToI53Checked(target);
    width = bigintToI53Checked(width);
    height = bigintToI53Checked(height);
  
  
      var canvas = findCanvasEventTarget(target);
      if (canvas) {
        return getCanvasSizeCallingThread(target, width, height);
      }
      return getCanvasSizeMainThread(target, width, height);
    ;
  }
  var getCanvasElementSize = (target) => {
      var sp = stackSave();
      var w = stackAlloc(8);
      var h = w + 4;
  
      var targetInt = stringToUTF8OnStack(target.id);
      _emscripten_get_canvas_element_size(targetInt, w, h);
      var size = [HEAP32[((w)/4)], HEAP32[((h)/4)]];
      stackRestore(sp);
      return size;
    };
  const EMSCRIPTEN_EVENT_CANVASRESIZED = 37;
  var callCanvasResizedCallback = (strategy) => {
      if (strategy.canvasResizedCallback) {
        if (strategy.canvasResizedCallbackTargetThread) __emscripten_run_callback_on_thread(strategy.canvasResizedCallbackTargetThread, strategy.canvasResizedCallback, EMSCRIPTEN_EVENT_CANVASRESIZED, 0, 0, strategy.canvasResizedCallbackUserData);
        else
        ((a1, a2, a3) => getWasmTableEntry(strategy.canvasResizedCallback).call(null, a1, BigInt(a2), BigInt(a3)))(EMSCRIPTEN_EVENT_CANVASRESIZED, 0, strategy.canvasResizedCallbackUserData);
      }
    };
  var currentFullscreenStrategy = 0;
  function getFullscreenElement() {
      return document.fullscreenElement
             ;
    }
  const GL_VIEWPORT = 2978;
  var setCanvasElementSizeCallingThread = (target, width, height) => {
      var canvas = findCanvasEventTarget(target);
      if (!canvas) return EMSCRIPTEN_RESULT_UNKNOWN_TARGET;
  
      if (!canvas.controlTransferredOffscreen) {
        var autoResizeViewport = false;
        if (canvas.GLctxObject?.GLctx) {
          var prevViewport = canvas.GLctxObject.GLctx.getParameter(GL_VIEWPORT);
          // TODO: Perhaps autoResizeViewport should only be true if FBO 0 is currently active?
          autoResizeViewport = (!prevViewport[0] && !prevViewport[1] && prevViewport[2] === canvas.width && prevViewport[3] === canvas.height);
        }
        canvas.width = width;
        canvas.height = height;
        if (autoResizeViewport) {
          // TODO: Add -sCANVAS_RESIZE_SETS_GL_VIEWPORT=0/1 option (default=1). This is commonly
          // done and several graphics engines depend on this, but this can be quite disruptive.
          canvas.GLctxObject.GLctx.viewport(0, 0, width, height);
        }
      } else {
        return EMSCRIPTEN_RESULT_UNKNOWN_TARGET;
      }
      return EMSCRIPTEN_RESULT_SUCCESS;
    };
  
  function setCanvasElementSizeMainThread(target, width, height) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(22, 0, 1, target, width, height);
  return setCanvasElementSizeCallingThread(target, width, height)
  }
  
  function _emscripten_set_canvas_element_size(target, width, height) {
    target = bigintToI53Checked(target);
  
  
      var canvas = findCanvasEventTarget(target);
      if (canvas) {
        return setCanvasElementSizeCallingThread(target, width, height);
      }
      return setCanvasElementSizeMainThread(target, width, height);
    ;
  }
  var setCanvasElementSize = (target, width, height) => {
      if (!target.controlTransferredOffscreen) {
        target.width = width;
        target.height = height;
      } else {
        // This function is being called from high-level JavaScript code instead of asm.js/Wasm,
        // and it needs to synchronously proxy over to another thread, so marshal the string onto the heap to do the call.
        var sp = stackSave();
        var targetInt = stringToUTF8OnStack(target.id);
        _emscripten_set_canvas_element_size(targetInt, width, height);
        stackRestore(sp);
      }
    };
  var registerRestoreOldStyle = (canvas) => {
      var canvasSize = getCanvasElementSize(canvas);
      var oldWidth = canvasSize[0];
      var oldHeight = canvasSize[1];
      var oldCssWidth = canvas.style.width;
      var oldCssHeight = canvas.style.height;
      var oldBackgroundColor = canvas.style.backgroundColor; // Chrome reads color from here.
      var oldDocumentBackgroundColor = document.body.style.backgroundColor; // IE11 reads color from here.
      // Firefox always has black background color.
      var oldPaddingLeft = canvas.style.paddingLeft; // Chrome, FF, Safari
      var oldPaddingRight = canvas.style.paddingRight;
      var oldPaddingTop = canvas.style.paddingTop;
      var oldPaddingBottom = canvas.style.paddingBottom;
      var oldMarginLeft = canvas.style.marginLeft; // IE11
      var oldMarginRight = canvas.style.marginRight;
      var oldMarginTop = canvas.style.marginTop;
      var oldMarginBottom = canvas.style.marginBottom;
      var oldDocumentBodyMargin = document.body.style.margin;
      var oldDocumentOverflow = document.documentElement.style.overflow; // Chrome, Firefox
      var oldDocumentScroll = document.body.scroll; // IE
      var oldImageRendering = canvas.style.imageRendering;
  
      function restoreOldStyle() {
        if (!getFullscreenElement()) {
          document.removeEventListener('fullscreenchange', restoreOldStyle);
  
          setCanvasElementSize(canvas, oldWidth, oldHeight);
  
          canvas.style.width = oldCssWidth;
          canvas.style.height = oldCssHeight;
          canvas.style.backgroundColor = oldBackgroundColor; // Chrome
          // IE11 hack: assigning 'undefined' or an empty string to document.body.style.backgroundColor
          // has no effect, so first assign back the default color before setting the undefined value.
          // Setting undefined value is also important, or otherwise we would later treat that as
          // something that the user had explicitly set so subsequent fullscreen transitions would not
          // set background color properly.
          if (!oldDocumentBackgroundColor) document.body.style.backgroundColor = 'white';
          document.body.style.backgroundColor = oldDocumentBackgroundColor; // IE11
          canvas.style.paddingLeft = oldPaddingLeft; // Chrome, FF, Safari
          canvas.style.paddingRight = oldPaddingRight;
          canvas.style.paddingTop = oldPaddingTop;
          canvas.style.paddingBottom = oldPaddingBottom;
          canvas.style.marginLeft = oldMarginLeft; // IE11
          canvas.style.marginRight = oldMarginRight;
          canvas.style.marginTop = oldMarginTop;
          canvas.style.marginBottom = oldMarginBottom;
          document.body.style.margin = oldDocumentBodyMargin;
          document.documentElement.style.overflow = oldDocumentOverflow; // Chrome, Firefox
          document.body.scroll = oldDocumentScroll; // IE
          canvas.style.imageRendering = oldImageRendering;
          canvas.GLctxObject?.GLctx.viewport(0, 0, oldWidth, oldHeight);
  
          callCanvasResizedCallback(currentFullscreenStrategy);
        }
      }
      document.addEventListener('fullscreenchange', restoreOldStyle);
      return restoreOldStyle;
    };
  var setLetterbox = (element, topBottom, leftRight) => {
      // Cannot use margin to specify letterboxes in FF or Chrome, since those ignore margins in fullscreen mode.
      element.style.paddingLeft = element.style.paddingRight = leftRight + 'px';
      element.style.paddingTop = element.style.paddingBottom = topBottom + 'px';
    };
  var JSEvents_resizeCanvasForFullscreen = (target, strategy) => {
      var restoreOldStyle = registerRestoreOldStyle(target);
      var cssWidth = strategy.softFullscreen ? innerWidth : screen.width;
      var cssHeight = strategy.softFullscreen ? innerHeight : screen.height;
      var rect = getBoundingClientRect(target);
      var windowedCssWidth = rect.width;
      var windowedCssHeight = rect.height;
      var canvasSize = getCanvasElementSize(target);
      var windowedRttWidth = canvasSize[0];
      var windowedRttHeight = canvasSize[1];
  
      if (strategy.scaleMode == EMSCRIPTEN_FULLSCREEN_SCALE_CENTER) {
        setLetterbox(target, (cssHeight - windowedCssHeight) / 2, (cssWidth - windowedCssWidth) / 2);
        cssWidth = windowedCssWidth;
        cssHeight = windowedCssHeight;
      } else if (strategy.scaleMode == EMSCRIPTEN_FULLSCREEN_SCALE_ASPECT) {
        if (cssWidth*windowedRttHeight < windowedRttWidth*cssHeight) {
          var desiredCssHeight = windowedRttHeight * cssWidth / windowedRttWidth;
          setLetterbox(target, (cssHeight - desiredCssHeight) / 2, 0);
          cssHeight = desiredCssHeight;
        } else {
          var desiredCssWidth = windowedRttWidth * cssHeight / windowedRttHeight;
          setLetterbox(target, 0, (cssWidth - desiredCssWidth) / 2);
          cssWidth = desiredCssWidth;
        }
      }
  
      // If we are adding padding, must choose a background color or otherwise Chrome will give the
      // padding a default white color. Do it only if user has not customized their own background color.
      target.style.backgroundColor ||= 'black';
      // IE11 does the same, but requires the color to be set in the document body.
      document.body.style.backgroundColor ||= 'black'; // IE11
      // Firefox always shows black letterboxes independent of style color.
  
      target.style.width = cssWidth + 'px';
      target.style.height = cssHeight + 'px';
  
      if (strategy.filteringMode == EMSCRIPTEN_FULLSCREEN_FILTERING_NEAREST) {
        target.style.imageRendering = 'optimizeSpeed';
        target.style.imageRendering = '-moz-crisp-edges';
        target.style.imageRendering = '-o-crisp-edges';
        target.style.imageRendering = '-webkit-optimize-contrast';
        target.style.imageRendering = 'optimize-contrast';
        target.style.imageRendering = 'crisp-edges';
        target.style.imageRendering = 'pixelated';
      }
  
      var dpiScale = (strategy.canvasResolutionScaleMode == EMSCRIPTEN_FULLSCREEN_CANVAS_SCALE_HIDEF) ? devicePixelRatio : 1;
      if (strategy.canvasResolutionScaleMode != EMSCRIPTEN_FULLSCREEN_CANVAS_SCALE_NONE) {
        var newWidth = (cssWidth * dpiScale)|0;
        var newHeight = (cssHeight * dpiScale)|0;
        setCanvasElementSize(target, newWidth, newHeight);
        target.GLctxObject?.GLctx.viewport(0, 0, newWidth, newHeight);
      }
      return restoreOldStyle;
    };
  var JSEvents_requestFullscreen = (target, strategy) => {
      // EMSCRIPTEN_FULLSCREEN_SCALE_DEFAULT + EMSCRIPTEN_FULLSCREEN_CANVAS_SCALE_NONE is a mode where no extra logic is performed to the DOM elements.
      if (strategy.scaleMode != EMSCRIPTEN_FULLSCREEN_SCALE_DEFAULT || strategy.canvasResolutionScaleMode != EMSCRIPTEN_FULLSCREEN_CANVAS_SCALE_NONE) {
        JSEvents_resizeCanvasForFullscreen(target, strategy);
      }
  
      if (target.requestFullscreen) {
        target.requestFullscreen();
      } else {
        return JSEvents.fullscreenEnabled() ? EMSCRIPTEN_RESULT_INVALID_TARGET : EMSCRIPTEN_RESULT_NOT_SUPPORTED;
      }
  
      currentFullscreenStrategy = strategy;
      callCanvasResizedCallback(strategy);
      return EMSCRIPTEN_RESULT_SUCCESS;
    };
  
  function _emscripten_exit_fullscreen() {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(20, 0, 1);
  
      if (!JSEvents.fullscreenEnabled()) return EMSCRIPTEN_RESULT_NOT_SUPPORTED;
      // Make sure no queued up calls will fire after this.
      JSEvents.removeDeferredCalls(JSEvents_requestFullscreen);
  
      var d = specialHTMLTargets[EMSCRIPTEN_EVENT_TARGET_DOCUMENT];
      if (d.exitFullscreen) {
        d.fullscreenElement && d.exitFullscreen();
      } else {
        return EMSCRIPTEN_RESULT_NOT_SUPPORTED;
      }
  
      return EMSCRIPTEN_RESULT_SUCCESS;
    
  }
  
  var requestPointerLock = (target) => {
      if (target.requestPointerLock) {
        target.requestPointerLock();
      } else {
        // document.body is known to accept pointer lock, so use that to differentiate if the user passed a bad element,
        // or if the whole browser just doesn't support the feature.
        if (document.body.requestPointerLock) {
          return EMSCRIPTEN_RESULT_INVALID_TARGET;
        }
        return EMSCRIPTEN_RESULT_NOT_SUPPORTED;
      }
      return EMSCRIPTEN_RESULT_SUCCESS;
    };
  
  function _emscripten_exit_pointerlock() {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(23, 0, 1);
  
      // Make sure no queued up calls will fire after this.
      JSEvents.removeDeferredCalls(requestPointerLock);
      if (!document.exitPointerLock) return EMSCRIPTEN_RESULT_NOT_SUPPORTED;
      document.exitPointerLock();
      return EMSCRIPTEN_RESULT_SUCCESS;
    
  }
  
  var _emscripten_exit_with_live_runtime = () => {
      runtimeKeepalivePush();
      throw 'unwind';
    };
  const EMSCRIPTEN_RESULT_NO_DATA = -7;
  var batteryManager;
  var fillBatteryEventData = (eventStruct, battery) => {
      HEAPF64[((eventStruct)/8)] = battery.chargingTime;
      HEAPF64[(((eventStruct)+(8))/8)] = battery.dischargingTime;
      HEAPF64[(((eventStruct)+(16))/8)] = battery.level;
      HEAP8[(eventStruct)+(24)] = battery.charging;
    };
  var hasBatteryAPI = () => globalThis.navigator?.getBattery;
  
  function _emscripten_get_battery_status(batteryState) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(24, 0, 1, batteryState);
  
    batteryState = bigintToI53Checked(batteryState);
  
  
      if (!hasBatteryAPI()) return EMSCRIPTEN_RESULT_NOT_SUPPORTED;
      if (!batteryManager) {
        navigator.getBattery().then((b) => {
          batteryManager = b;
        });
        return EMSCRIPTEN_RESULT_NO_DATA;
      }
      fillBatteryEventData(batteryState, batteryManager);
      return EMSCRIPTEN_RESULT_SUCCESS;
    ;
  
  }
  
  
  function _emscripten_get_device_pixel_ratio() {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(25, 0, 1);
  
      return globalThis.devicePixelRatio ?? 1.0;
    
  }
  
  
  function _emscripten_get_element_css_size(target, width, height) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(26, 0, 1, target, width, height);
  
    target = bigintToI53Checked(target);
    width = bigintToI53Checked(width);
    height = bigintToI53Checked(height);
  
  
      target = findEventTarget(target);
      if (!target) return EMSCRIPTEN_RESULT_UNKNOWN_TARGET;
  
      var rect = getBoundingClientRect(target);
      HEAPF64[((width)/8)] = rect.width;
      HEAPF64[((height)/8)] = rect.height;
  
      return EMSCRIPTEN_RESULT_SUCCESS;
    ;
  
  }
  
  const EM_HTML5_LONG_STRING_LEN_BYTES = 128;
  var fillFullscreenChangeEventData = (eventStruct) => {
      var fullscreenElement = getFullscreenElement();
      var isFullscreen = !!fullscreenElement;
      // Assigning a boolean to HEAP32 with expected type coercion.
      /** @suppress{checkTypes} */
      HEAP8[eventStruct] = isFullscreen;
      HEAP8[(eventStruct)+(1)] = JSEvents.fullscreenEnabled();
      // If transitioning to fullscreen, report info about the element that is now fullscreen.
      // If transitioning to windowed mode, report info about the element that just was fullscreen.
      var reportedElement = isFullscreen ? fullscreenElement : JSEvents.previousFullscreenElement;
      var nodeName = JSEvents.getNodeNameForTarget(reportedElement);
      var id = reportedElement?.id ?? '';
      stringToUTF8(nodeName, eventStruct + 2, EM_HTML5_LONG_STRING_LEN_BYTES);
      stringToUTF8(id, eventStruct + 130, EM_HTML5_LONG_STRING_LEN_BYTES);
      HEAP32[(((eventStruct)+(260))/4)] = reportedElement?.clientWidth ?? 0;
      HEAP32[(((eventStruct)+(264))/4)] = reportedElement?.clientHeight ?? 0;
      HEAP32[(((eventStruct)+(268))/4)] = screen.width;
      HEAP32[(((eventStruct)+(272))/4)] = screen.height;
      if (isFullscreen) {
        JSEvents.previousFullscreenElement = fullscreenElement;
      }
    };
  
  function _emscripten_get_fullscreen_status(fullscreenStatus) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(27, 0, 1, fullscreenStatus);
  
    fullscreenStatus = bigintToI53Checked(fullscreenStatus);
  
  
      if (!JSEvents.fullscreenEnabled()) return EMSCRIPTEN_RESULT_NOT_SUPPORTED;
      fillFullscreenChangeEventData(fullscreenStatus);
      return EMSCRIPTEN_RESULT_SUCCESS;
    ;
  
  }
  
  const EM_HTML5_MEDIUM_STRING_LEN_BYTES = 64;
  var fillGamepadEventData = (eventStruct, e) => {
      HEAPF64[((eventStruct)/8)] = e.timestamp;
      for (var i = 0; i < e.axes.length; ++i) {
        HEAPF64[(((eventStruct+i*8)+(16))/8)] = e.axes[i];
      }
      for (var i = 0; i < e.buttons.length; ++i) {
        HEAP8[(eventStruct+i)+(1040)] = e.buttons[i].pressed;
        HEAPF64[(((eventStruct+i*8)+(528))/8)] = e.buttons[i].value;
      }
      HEAP8[(eventStruct)+(1104)] = e.connected;
      HEAP32[(((eventStruct)+(1108))/4)] = e.index;
      HEAP32[(((eventStruct)+(8))/4)] = e.axes.length;
      HEAP32[(((eventStruct)+(12))/4)] = e.buttons.length;
      stringToUTF8(e.id, eventStruct + 1112, EM_HTML5_MEDIUM_STRING_LEN_BYTES);
      stringToUTF8(e.mapping, eventStruct + 1176, EM_HTML5_MEDIUM_STRING_LEN_BYTES);
    };
  
  function _emscripten_get_gamepad_status(index, gamepadState) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(28, 0, 1, index, gamepadState);
  
    gamepadState = bigintToI53Checked(gamepadState);
  
  
      assert(JSEvents.lastGamepadState, 'emscripten_get_gamepad_status() called before emscripten_sample_gamepad_data()');
      // INVALID_PARAM is returned on a Gamepad index that never was there.
      if (index < 0 || index >= JSEvents.lastGamepadState.length) return EMSCRIPTEN_RESULT_INVALID_PARAM;
  
      // NO_DATA is returned on a Gamepad index that was removed.
      // For previously disconnected gamepads there should be an empty slot (null/undefined/false) at the index.
      // This is because gamepads must keep their original position in the array.
      // For example, removing the first of two gamepads produces [null/undefined/false, gamepad].
      if (!JSEvents.lastGamepadState[index]) return EMSCRIPTEN_RESULT_NO_DATA;
  
      fillGamepadEventData(gamepadState, JSEvents.lastGamepadState[index]);
      return EMSCRIPTEN_RESULT_SUCCESS;
    ;
  
  }
  
  var getHeapMax = () =>
      HEAPU8.length;
  var _emscripten_get_heap_max = () => BigInt(getHeapMax());;
  const EM_TIMING_RAF = 1;
  const EM_TIMING_SETTIMEOUT = 0;
  const EM_TIMING_SETIMMEDIATE = 2;
  var _emscripten_set_main_loop_timing = (mode, value) => {
      MainLoop.timingMode = mode;
      MainLoop.timingValue = value;
  
      if (!MainLoop.func) {
        err('emscripten_set_main_loop_timing: Cannot set timing mode for main loop since a main loop does not exist! Call emscripten_set_main_loop first to set one up.');
        return 1; // Return non-zero on failure, can't set timing mode when there is no main loop.
      }
  
      // If there is no existing scheduler then we are transitioning from
      // inactive to active and we add to runtime keepalive counter.
      if (!MainLoop.scheduler) {
        runtimeKeepalivePush();
      }
      if (mode == EM_TIMING_SETTIMEOUT) {
        if (!MainLoop.scheduler) {
          MainLoop.tickStartTime = _emscripten_get_now();
        }
        MainLoop.scheduler = function MainLoop_scheduler_setTimeout() {
          // Node.js warns if a negative timeout would be passed.
          var timeUntilNextTick = Math.max(0, MainLoop.tickStartTime + value - _emscripten_get_now())|0;
          setTimeout(MainLoop.runner, timeUntilNextTick); // doing this each time means that on exception, we stop
        };
      } else if (mode == EM_TIMING_RAF) {
        MainLoop.scheduler = function MainLoop_scheduler_rAF() {
          MainLoop.requestAnimationFrame(MainLoop.runner);
        };
      } else {
        assert(mode == EM_TIMING_SETIMMEDIATE);
        if (!MainLoop.setImmediate) {
          if (globalThis.scheduler) {
            // Some modern browsers implement scheduler.postTask, but not all.
            MainLoop.setImmediate = scheduler.postTask.bind(scheduler);
          } else if (globalThis.setImmediate) {
            MainLoop.setImmediate = setImmediate;
          } else {
            // Emulate setImmediate. (note: not a complete polyfill, we don't emulate clearImmediate() to keep code size to minimum, since not needed)
            var setImmediates = [];
            var emscriptenMainLoopMessageId = 'setimmediate';
            /** @param {Event} event */
            var MainLoop_setImmediate_messageHandler = (event) => {
              if (event.data === emscriptenMainLoopMessageId) {
                event.stopPropagation();
                setImmediates.shift()();
              }
            };
            addEventListener('message', MainLoop_setImmediate_messageHandler, true);
            MainLoop.setImmediate = /** @type{function(function(): ?, ...?): number} */((func) => {
              setImmediates.push(func);
              if (ENVIRONMENT_IS_WORKER) {
                // The postMessge API in a Worker, sends message to the main
                // thread and does not support the `targetOrigin` (*) argument.
                postMessage(emscriptenMainLoopMessageId);
              } else {
                postMessage(emscriptenMainLoopMessageId, '*');
              }
            });
          }
        }
        MainLoop.scheduler = function MainLoop_scheduler_setImmediate() {
          MainLoop.setImmediate(MainLoop.runner);
        };
      }
      return 0;
    };
  
    /**
   * @param {number=} arg
   * @param {boolean=} noSetTiming
   */
  var setMainLoop = (iterFunc, fps, simulateInfiniteLoop, arg, noSetTiming) => {
      assert(!MainLoop.func, 'emscripten_set_main_loop: there can only be one main loop function at once')
      MainLoop.func = iterFunc;
      MainLoop.arg = arg;
  
      var thisMainLoopId = MainLoop.currentlyRunningMainloop;
      // We create the loop runner here but it is not actually running until
      // _emscripten_set_main_loop_timing is called (which might happen at a
      // later time).
      MainLoop.runner = () => { MainLoop.tick(thisMainLoopId); };
  
      if (!noSetTiming) {
        if (fps > 0) {
          _emscripten_set_main_loop_timing(EM_TIMING_SETTIMEOUT, 1000.0 / fps);
        } else {
          // Do rAF by rendering each frame (no decimating)
          _emscripten_set_main_loop_timing(EM_TIMING_RAF, 1);
        }
  
        MainLoop.scheduler();
      }
  
      if (simulateInfiniteLoop) {
        throw 'unwind';
      }
    };
  var MainLoop = {
  func:null,
  scheduler:null,
  currentlyRunningMainloop:0,
  arg:0,
  timingMode:0,
  timingValue:0,
  currentFrameNumber:0,
  queue:[],
  preMainLoop:[],
  postMainLoop:[],
  pause() {
        if (MainLoop.scheduler) {
          MainLoop.scheduler = null;
          // Incrementing this signals the previous main loop that it's now become old, and it must return.
          MainLoop.currentlyRunningMainloop++;
          runtimeKeepalivePop();
        }
      },
  resume() {
        MainLoop.currentlyRunningMainloop++;
        const {timingMode, timingValue, func, arg} = MainLoop;
        MainLoop.func = null;
        // do not set timing and call scheduler, we will do it on the next lines
        setMainLoop(func, 0, false, arg, true);
        _emscripten_set_main_loop_timing(timingMode, timingValue);
        MainLoop.scheduler();
      },
  updateStatus() {
        if (Module['setStatus']) {
          var message = Module['statusMessage'] || 'Please wait...';
          var remaining = MainLoop.remainingBlockers ?? 0;
          var expected = MainLoop.expectedBlockers ?? 0;
          if (remaining) {
            if (remaining < expected) {
              Module['setStatus'](`${message} (${expected - remaining}/${expected})`);
            } else {
              Module['setStatus'](message);
            }
          } else {
            Module['setStatus']('');
          }
        }
      },
  init() {
      },
  runIter(func) {
        if (ABORT) return;
        for (var pre of MainLoop.preMainLoop) {
          if (pre() === false) {
            return; // |return false| skips a frame
          }
        }
        callUserCallback(func);
        for (var post of MainLoop.postMainLoop) {
          post();
        }
        checkStackCookie();
      },
  nextRAF:0,
  fakeRequestAnimationFrame(func) {
        // try to keep 60fps between calls to here
        var now = Date.now();
        if (!MainLoop.nextRAF) {
          MainLoop.nextRAF = now + 1000/60;
        } else {
          while (now + 2 >= MainLoop.nextRAF) { // fudge a little, to avoid timer jitter causing us to do lots of delay:0
            MainLoop.nextRAF += 1000/60;
          }
        }
        var delay = Math.max(MainLoop.nextRAF - now, 0);
        setTimeout(func, delay);
      },
  requestAnimationFrame(func) {
        if (globalThis.requestAnimationFrame) {
          requestAnimationFrame(func);
        } else {
          MainLoop.fakeRequestAnimationFrame(func);
        }
      },
  checkIsRunning(mainLoopId) {
        if (mainLoopId < MainLoop.currentlyRunningMainloop) {
          maybeExit();
          return false;
        }
        return true;
      },
  tick(mainLoopId) {
        if (ABORT) return;
        if (MainLoop.queue.length > 0) {
          var start = Date.now();
          var blocker = MainLoop.queue.shift();
          blocker.func(blocker.arg);
          if (MainLoop.remainingBlockers) {
            var remaining = MainLoop.remainingBlockers;
            var next = remaining % 1 == 0 ? remaining - 1 : Math.floor(remaining);
            if (blocker.counted) {
              MainLoop.remainingBlockers = next;
            } else {
              // not counted, but move the progress along a tiny bit
              next = next + 0.5; // do not steal all the next one's progress
              MainLoop.remainingBlockers = (8*remaining + next)/9;
            }
          }
          MainLoop.updateStatus();
  
          // catches pause/resume main loop from blocker execution
          if (!MainLoop.checkIsRunning(mainLoopId)) return;
  
          setTimeout(MainLoop.runner, 0);
          return;
        }
  
        // catch pauses from non-main loop sources
        if (!MainLoop.checkIsRunning(mainLoopId)) return;
  
        // Implement very basic swap interval control
        MainLoop.currentFrameNumber = MainLoop.currentFrameNumber + 1 | 0;
        if (MainLoop.timingMode == EM_TIMING_RAF && MainLoop.timingValue > 1 && MainLoop.currentFrameNumber % MainLoop.timingValue != 0) {
          // Not the scheduled time to render this frame - skip.
          MainLoop.scheduler();
          return;
        } else if (MainLoop.timingMode == EM_TIMING_SETTIMEOUT) {
          MainLoop.tickStartTime = _emscripten_get_now();
          if (Module['ctx']) {
            warnOnce('Looks like you are rendering without using requestAnimationFrame for the main loop. You should use 0 for the frame rate in emscripten_set_main_loop in order to use requestAnimationFrame, as that can greatly improve your frame rates!');
          }
        }
  
        MainLoop.runIter(MainLoop.func);
  
        // catch pauses from the main loop itself
        if (!MainLoop.checkIsRunning(mainLoopId)) return;
  
        MainLoop.scheduler();
      },
  };
  function _emscripten_get_main_loop_timing(mode, value) {
    mode = bigintToI53Checked(mode);
    value = bigintToI53Checked(value);
  
  
      if (mode) HEAP32[((mode)/4)] = MainLoop.timingMode;
      if (value) HEAP32[((value)/4)] = MainLoop.timingValue;
    ;
  }

  
  function _emscripten_get_num_gamepads() {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(29, 0, 1);
  
      assert(JSEvents.lastGamepadState, 'emscripten_get_num_gamepads() called before emscripten_sample_gamepad_data()');
      // N.B. Do not call emscripten_get_num_gamepads() unless having first called
      // emscripten_sample_gamepad_data(), and that has returned EMSCRIPTEN_RESULT_SUCCESS.
      // Otherwise the following line will throw an exception.
      return JSEvents.lastGamepadState.length;
    
  }
  
  
  function _emscripten_get_screen_size(width, height) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(30, 0, 1, width, height);
  
    width = bigintToI53Checked(width);
    height = bigintToI53Checked(height);
  
  
      HEAP32[((width)/4)] = screen.width;
      HEAP32[((height)/4)] = screen.height;
    ;
  
  }
  
  const GL_INVALID_OPERATION = 1282;
  var getEmscriptenSupportedExtensions = (ctx) => {
      // Restrict the list of advertised extensions to those that we actually
      // support.
      var supportedExtensions = [
        // WebGL 2 extensions
        'EXT_color_buffer_float',
        'EXT_conservative_depth',
        'EXT_disjoint_timer_query_webgl2',
        'EXT_render_snorm',
        'EXT_texture_norm16',
        'NV_shader_noperspective_interpolation',
        'OES_sample_variables',
        'OES_shader_multisample_interpolation',
        'WEBGL_clip_cull_distance',
        'WEBGL_draw_instanced_base_vertex_base_instance',
        'WEBGL_multi_draw_instanced_base_vertex_base_instance',
        'WEBGL_render_shared_exponent',
        'WEBGL_stencil_texturing',
        // WebGL 1 and WebGL 2 extensions
        'EXT_clip_control',
        'EXT_color_buffer_half_float',
        'EXT_depth_clamp',
        'EXT_float_blend',
        'EXT_polygon_offset_clamp',
        'EXT_texture_compression_bptc',
        'EXT_texture_compression_rgtc',
        'EXT_texture_filter_anisotropic',
        'EXT_texture_mirror_clamp_to_edge',
        'KHR_parallel_shader_compile',
        'OES_texture_float_linear',
        'WEBGL_blend_func_extended',
        'WEBGL_compressed_texture_astc',
        'WEBGL_compressed_texture_etc',
        'WEBGL_compressed_texture_etc1',
        'WEBGL_compressed_texture_pvrtc',
        'WEBGL_compressed_texture_s3tc',
        'WEBGL_compressed_texture_s3tc_srgb',
        'WEBGL_debug_renderer_info',
        'WEBGL_debug_shaders',
        'WEBGL_lose_context',
        'WEBGL_multi_draw',
        'WEBGL_polygon_mode'
      ];
      // .getSupportedExtensions() can return null if context is lost, so coerce to empty array.
      return ctx.getSupportedExtensions()?.filter(ext => supportedExtensions.includes(ext)) ?? [];
    };
  var webgl_enable_EXT_clip_control = (ctx) =>
      !!(ctx.extClipControl = ctx.getExtension('EXT_clip_control'));
  var webgl_enable_EXT_polygon_offset_clamp = (ctx) =>
      !!(ctx.extPolygonOffsetClamp = ctx.getExtension('EXT_polygon_offset_clamp'));
  var webgl_enable_WEBGL_draw_instanced_base_vertex_base_instance = (ctx) =>
      // Closure is expected to be allowed to minify the '.dibvbi' property, so not accessing it quoted.
      !!(ctx.dibvbi = ctx.getExtension('WEBGL_draw_instanced_base_vertex_base_instance'));
  var webgl_enable_WEBGL_multi_draw = (ctx) =>
      // Closure is expected to be allowed to minify the '.multiDrawWebgl' property, so not accessing it quoted.
      !!(ctx.multiDrawWebgl = ctx.getExtension('WEBGL_multi_draw'));
  var webgl_enable_WEBGL_multi_draw_instanced_base_vertex_base_instance = (ctx) => {
      // Closure is expected to be allowed to minify the '.mdibvbi' property, so not accessing it quoted.
      return !!(ctx.mdibvbi = ctx.getExtension('WEBGL_multi_draw_instanced_base_vertex_base_instance'));
    };
  var webgl_enable_WEBGL_polygon_mode = (ctx) =>
      !!(ctx.webglPolygonMode = ctx.getExtension('WEBGL_polygon_mode'));
  var GL = {
  counter:1,
  buffers:[],
  programs:[],
  framebuffers:[],
  renderbuffers:[],
  textures:[],
  shaders:[],
  vaos:[],
  contexts:{
  },
  offscreenCanvases:{
  },
  queries:[],
  samplers:[],
  transformFeedbacks:[],
  syncs:[],
  stringCache:{
  },
  stringiCache:{
  },
  unpackAlignment:4,
  unpackRowLength:0,
  recordError:(errorCode) => {
        if (!GL.lastError) {
          GL.lastError = errorCode;
        }
      },
  getNewId:(table) => {
        var ret = GL.counter++;
        for (var i = table.length; i < ret; i++) {
          table[i] = null;
        }
        return ret;
      },
  genObject:(n, buffers, createFunction, objectTable
        ) => {
        for (var i = 0; i < n; i++) {
          var buffer = GLctx[createFunction]();
          var id = buffer && GL.getNewId(objectTable);
          if (buffer) {
            buffer.name = id;
            objectTable[id] = buffer;
          } else {
            GL.recordError(GL_INVALID_OPERATION);
          }
          HEAP32[(((buffers)+(i*4))/4)] = id;
        }
      },
  getSource:(shader, count, string, length) => {
        var source = '';
        for (var i = 0; i < count; ++i) {
          var len = length ? Number(HEAPU64[(((length)+(i*8))/8)]) : undefined;
          source += UTF8ToString(Number(HEAPU64[(((string)+(i*8))/8)]), len);
        }
        return source;
      },
  createContext:(/** @type {HTMLCanvasElement} */ canvas, webGLContextAttributes) => {
  
        var ctx = canvas.getContext('webgl2', webGLContextAttributes);
  
        if (!ctx) return 0;
  
        var handle = GL.registerContext(ctx, webGLContextAttributes);
  
        return handle;
      },
  registerContext:(ctx, webGLContextAttributes) => {
        // with pthreads a context is a location in memory with some synchronized
        // data between threads
        var handle = _malloc(16);
        HEAPU64[(((handle)+(8))/8)] = BigInt(_pthread_self()); // the thread pointer of the thread that owns the control of the context
  
        var context = {
          handle,
          attributes: webGLContextAttributes,
          version: webGLContextAttributes.majorVersion,
          GLctx: ctx
        };
  
        // Store the created context object so that we can access the context
        // given a canvas without having to pass the parameters again.
        if (ctx.canvas) ctx.canvas.GLctxObject = context;
        GL.contexts[handle] = context;
        if (typeof webGLContextAttributes.enableExtensionsByDefault === 'undefined' || webGLContextAttributes.enableExtensionsByDefault) {
          GL.initExtensions(context);
        }
  
        return handle;
      },
  makeContextCurrent:(contextHandle) => {
  
        // Active Emscripten GL layer context object.
        GL.currentContext = GL.contexts[contextHandle];
        // Active WebGL context object.
        Module['ctx'] = GLctx = GL.currentContext?.GLctx;
        return !(contextHandle && !GLctx);
      },
  getContext:(contextHandle) => {
        return GL.contexts[contextHandle];
      },
  deleteContext:(contextHandle) => {
        if (GL.currentContext === GL.contexts[contextHandle]) {
          GL.currentContext = null;
        }
        if (typeof JSEvents === 'object') {
          // Release all JS event handlers on the DOM element that the GL context is
          // associated with since the context is now deleted.
          JSEvents.removeAllHandlersOnTarget(GL.contexts[contextHandle].GLctx.canvas);
        }
        // Make sure the canvas object no longer refers to the context object so
        // there are no GC surprises.
        if (GL.contexts[contextHandle]?.GLctx.canvas) {
          GL.contexts[contextHandle].GLctx.canvas.GLctxObject = undefined;
        }
        _free(GL.contexts[contextHandle].handle);
        GL.contexts[contextHandle] = null;
      },
  initExtensions:(context) => {
        // If this function is called without a specific context object, init the
        // extensions of the currently active context.
        context ||= GL.currentContext;
  
        if (context.initExtensionsDone) return;
        context.initExtensionsDone = true;
  
        var gl = context.GLctx;
  
        // Detect the presence of a few extensions manually, since the GL interop
        // layer itself will need to know if they exist.
  
        // Extensions that are available in both WebGL 1 and WebGL 2
        webgl_enable_WEBGL_multi_draw(gl);
        webgl_enable_EXT_polygon_offset_clamp(gl);
        webgl_enable_EXT_clip_control(gl);
        webgl_enable_WEBGL_polygon_mode(gl);
        // Extensions that are available from WebGL >= 2 (no-op if called on a WebGL 1 context active)
        webgl_enable_WEBGL_draw_instanced_base_vertex_base_instance(gl);
        webgl_enable_WEBGL_multi_draw_instanced_base_vertex_base_instance(gl);
  
        // On WebGL 2, EXT_disjoint_timer_query is replaced with an alternative
        // that's based on core APIs, and exposes only the queryCounterEXT()
        // entrypoint.
        if (context.version >= 2) {
          gl.disjointTimerQueryExt = gl.getExtension('EXT_disjoint_timer_query_webgl2');
        }
  
        // However, Firefox exposes the WebGL 1 version on WebGL 2 as well and
        // thus we look for the WebGL 1 version again if the WebGL 2 version
        // isn't present. https://bugzil.la/1328882
        if (context.version < 2 || !gl.disjointTimerQueryExt)
        {
          gl.disjointTimerQueryExt = gl.getExtension('EXT_disjoint_timer_query');
        }
  
        for (var ext of getEmscriptenSupportedExtensions(gl)) {
          // WEBGL_lose_context, WEBGL_debug_renderer_info and WEBGL_debug_shaders
          // are not enabled by default.
          if (!ext.includes('lose_context') && !ext.includes('debug')) {
            // Call .getExtension() to enable that extension permanently.
            gl.getExtension(ext);
          }
        }
      },
  };
  var GLctx;
  var _emscripten_glActiveTexture = (x0) => GLctx.activeTexture(x0);
  var _emscripten_glAttachShader = (program, shader) => {
      GLctx.attachShader(GL.programs[program], GL.shaders[shader]);
    };
  var _emscripten_glBeginQuery = (target, id) => {
      GLctx.beginQuery(target, GL.queries[id]);
    };
  var _emscripten_glBeginQueryEXT = (target, id) => {
      GLctx.disjointTimerQueryExt['beginQueryEXT'](target, GL.queries[id]);
    };
  var _emscripten_glBeginTransformFeedback = (x0) => GLctx.beginTransformFeedback(x0);
  function _emscripten_glBindAttribLocation(program, index, name) {
    name = bigintToI53Checked(name);
  
  
      GLctx.bindAttribLocation(GL.programs[program], index, UTF8ToString(name));
    ;
  }
  const GL_PIXEL_PACK_BUFFER = 35051;
  const GL_PIXEL_UNPACK_BUFFER = 35052;
  var _emscripten_glBindBuffer = (target, buffer) => {
  
      if (target == GL_PIXEL_PACK_BUFFER) {
        // In WebGL 2 glReadPixels entry point, we need to use a different WebGL 2
        // API function call when a buffer is bound to
        // GL_PIXEL_PACK_BUFFER_BINDING point, so must keep track whether that
        // binding point is non-null to know what is the proper API function to
        // call.
        GLctx.currentPixelPackBufferBinding = buffer;
      } else if (target == GL_PIXEL_UNPACK_BUFFER) {
        // In WebGL 2 gl(Compressed)Tex(Sub)Image[23]D entry points, we need to
        // use a different WebGL 2 API function call when a buffer is bound to
        // GL_PIXEL_UNPACK_BUFFER_BINDING point, so must keep track whether that
        // binding point is non-null to know what is the proper API function to
        // call.
        GLctx.currentPixelUnpackBufferBinding = buffer;
      }
      GLctx.bindBuffer(target, GL.buffers[buffer]);
    };
  var _emscripten_glBindBufferBase = (target, index, buffer) => {
      GLctx.bindBufferBase(target, index, GL.buffers[buffer]);
    };
  function _emscripten_glBindBufferRange(target, index, buffer, offset, ptrsize) {
    offset = bigintToI53Checked(offset);
    ptrsize = bigintToI53Checked(ptrsize);
  
  
      GLctx.bindBufferRange(target, index, GL.buffers[buffer], offset, ptrsize);
    ;
  }
  var _emscripten_glBindFramebuffer = (target, framebuffer) => {
  
      GLctx.bindFramebuffer(target, GL.framebuffers[framebuffer]);
  
    };
  var _emscripten_glBindRenderbuffer = (target, renderbuffer) => {
      GLctx.bindRenderbuffer(target, GL.renderbuffers[renderbuffer]);
    };
  var _emscripten_glBindSampler = (unit, sampler) => {
      GLctx.bindSampler(unit, GL.samplers[sampler]);
    };
  var _emscripten_glBindTexture = (target, texture) => {
      GLctx.bindTexture(target, GL.textures[texture]);
    };
  var _emscripten_glBindTransformFeedback = (target, id) => {
      GLctx.bindTransformFeedback(target, GL.transformFeedbacks[id]);
    };
  var _emscripten_glBindVertexArray = (vao) => {
      GLctx.bindVertexArray(GL.vaos[vao]);
    };

  var _emscripten_glBlendColor = (x0, x1, x2, x3) => GLctx.blendColor(x0, x1, x2, x3);
  var _emscripten_glBlendEquation = (x0) => GLctx.blendEquation(x0);
  var _emscripten_glBlendEquationSeparate = (x0, x1) => GLctx.blendEquationSeparate(x0, x1);
  var _emscripten_glBlendFunc = (x0, x1) => GLctx.blendFunc(x0, x1);
  var _emscripten_glBlendFuncSeparate = (x0, x1, x2, x3) => GLctx.blendFuncSeparate(x0, x1, x2, x3);
  var _emscripten_glBlitFramebuffer = (x0, x1, x2, x3, x4, x5, x6, x7, x8, x9) => GLctx.blitFramebuffer(x0, x1, x2, x3, x4, x5, x6, x7, x8, x9);
  function _emscripten_glBufferData(target, size, data, usage) {
    size = bigintToI53Checked(size);
    data = bigintToI53Checked(data);
  
  
  
      if (true) {
        // If size is zero, WebGL would interpret uploading the whole input
        // arraybuffer (starting from given offset), which would not make sense in
        // WebAssembly, so avoid uploading if size is zero. However we must still
        // call bufferData to establish a backing storage of zero bytes.
        if (data && size) {
          GLctx.bufferData(target, HEAPU8.subarray(data, data + size), usage);
        } else {
          GLctx.bufferData(target, size, usage);
        }
        return;
      }
    ;
  }
  var webglBufferSubData = (target, offset, size, data, src = HEAPU8) => {
      if (true) {
        size && GLctx.bufferSubData(target, offset, src.subarray(data, data + size));
        return;
      }
    };
  function _emscripten_glBufferSubData(target, offset, size, data) {
    offset = bigintToI53Checked(offset);
    size = bigintToI53Checked(size);
    data = bigintToI53Checked(data);
  
  return webglBufferSubData(target, offset, size, data);
  }
  var _emscripten_glCheckFramebufferStatus = (x0) => GLctx.checkFramebufferStatus(x0);
  var _emscripten_glClear = (x0) => GLctx.clear(x0);
  var _emscripten_glClearBufferfi = (x0, x1, x2, x3) => GLctx.clearBufferfi(x0, x1, x2, x3);
  /** @type {!Float32Array} */
  var HEAPF32;
  function _emscripten_glClearBufferfv(buffer, drawbuffer, value) {
    value = bigintToI53Checked(value);
  
  
  
      GLctx.clearBufferfv(buffer, drawbuffer, HEAPF32.subarray(((value)/4), ((value)/4) + 4));
    ;
  }
  function _emscripten_glClearBufferiv(buffer, drawbuffer, value) {
    value = bigintToI53Checked(value);
  
  
  
      GLctx.clearBufferiv(buffer, drawbuffer, HEAP32.subarray(((value)/4), ((value)/4) + 4));
    ;
  }
  function _emscripten_glClearBufferuiv(buffer, drawbuffer, value) {
    value = bigintToI53Checked(value);
  
  
  
      GLctx.clearBufferuiv(buffer, drawbuffer, HEAPU32.subarray(((value)/4), ((value)/4) + 4));
    ;
  }
  var _emscripten_glClearColor = (x0, x1, x2, x3) => GLctx.clearColor(x0, x1, x2, x3);
  var _emscripten_glClearDepthf = (x0) => GLctx.clearDepth(x0);
  var _emscripten_glClearStencil = (x0) => GLctx.clearStencil(x0);
  function _emscripten_glClientWaitSync(sync, flags, timeout) {
    sync = bigintToI53Checked(sync);
  
  
      // WebGL2 vs GLES3 differences: in GLES3, the timeout parameter is a uint64, where 0xFFFFFFFFFFFFFFFFULL means GL_TIMEOUT_IGNORED.
      // In JS, there's no 64-bit value types, so instead timeout is taken to be signed, and GL_TIMEOUT_IGNORED is given value -1.
      // Inherently the value accepted in the timeout is lossy, and can't take in arbitrary u64 bit pattern (but most likely doesn't matter)
      // See https://registry.khronos.org/webgl/specs/latest/2.0/#5.15
      timeout = Number(timeout);
      return GLctx.clientWaitSync(GL.syncs[sync], flags, timeout);
    ;
  }
  var _emscripten_glClipControlEXT = (origin, depth) => {
      GLctx.extClipControl['clipControlEXT'](origin, depth);
    };
  var _emscripten_glColorMask = (red, green, blue, alpha) => {
      GLctx.colorMask(!!red, !!green, !!blue, !!alpha);
    };
  var _emscripten_glCompileShader = (shader) => {
      GLctx.compileShader(GL.shaders[shader]);
    };
  function _emscripten_glCompressedTexImage2D(target, level, internalFormat, width, height, border, imageSize, data) {
    data = bigintToI53Checked(data);
  
  
      // `data` may be null here, which means "allocate uninitialized space but
      // don't upload" in GLES parlance, but `compressedTexImage2D` requires the
      // final data parameter, so we simply pass a heap view starting at zero
      // effectively uploading whatever happens to be near address zero.  See
      // https://github.com/emscripten-core/emscripten/issues/19300.
      if (true) {
        if (GLctx.currentPixelUnpackBufferBinding || !imageSize) {
          GLctx.compressedTexImage2D(target, level, internalFormat, width, height, border, imageSize, data);
          return;
        }
        GLctx.compressedTexImage2D(target, level, internalFormat, width, height, border, HEAPU8.subarray(data, data + imageSize));
        return;
      }
    ;
  }
  function _emscripten_glCompressedTexImage3D(target, level, internalFormat, width, height, depth, border, imageSize, data) {
    data = bigintToI53Checked(data);
  
  
      if (GLctx.currentPixelUnpackBufferBinding) {
        GLctx.compressedTexImage3D(target, level, internalFormat, width, height, depth, border, imageSize, data);
      } else {
        GLctx.compressedTexImage3D(target, level, internalFormat, width, height, depth, border, HEAPU8.subarray(data, data + imageSize));
      }
    ;
  }
  function _emscripten_glCompressedTexSubImage2D(target, level, xoffset, yoffset, width, height, format, imageSize, data) {
    data = bigintToI53Checked(data);
  
  
      if (true) {
        if (GLctx.currentPixelUnpackBufferBinding || !imageSize) {
          GLctx.compressedTexSubImage2D(target, level, xoffset, yoffset, width, height, format, imageSize, data);
          return;
        }
        GLctx.compressedTexSubImage2D(target, level, xoffset, yoffset, width, height, format, HEAPU8.subarray(data, data + imageSize));
        return;
      }
    ;
  }
  function _emscripten_glCompressedTexSubImage3D(target, level, xoffset, yoffset, zoffset, width, height, depth, format, imageSize, data) {
    data = bigintToI53Checked(data);
  
  
      if (GLctx.currentPixelUnpackBufferBinding) {
        GLctx.compressedTexSubImage3D(target, level, xoffset, yoffset, zoffset, width, height, depth, format, imageSize, data);
      } else {
        GLctx.compressedTexSubImage3D(target, level, xoffset, yoffset, zoffset, width, height, depth, format, HEAPU8.subarray(data, data + imageSize));
      }
    ;
  }
  function _emscripten_glCopyBufferSubData(x0, x1, x2, x3, x4) {
    x2 = bigintToI53Checked(x2);
    x3 = bigintToI53Checked(x3);
    x4 = bigintToI53Checked(x4);
  
  return GLctx.copyBufferSubData(x0, x1, x2, x3, x4);
  }
  var _emscripten_glCopyTexImage2D = (x0, x1, x2, x3, x4, x5, x6, x7) => GLctx.copyTexImage2D(x0, x1, x2, x3, x4, x5, x6, x7);
  var _emscripten_glCopyTexSubImage2D = (x0, x1, x2, x3, x4, x5, x6, x7) => GLctx.copyTexSubImage2D(x0, x1, x2, x3, x4, x5, x6, x7);
  var _emscripten_glCopyTexSubImage3D = (x0, x1, x2, x3, x4, x5, x6, x7, x8) => GLctx.copyTexSubImage3D(x0, x1, x2, x3, x4, x5, x6, x7, x8);
  var _emscripten_glCreateProgram = () => {
      var id = GL.getNewId(GL.programs);
      var program = GLctx.createProgram();
      // Store additional information needed for each shader program:
      program.name = id;
      // Lazy cache results of
      // glGetProgramiv(GL_ACTIVE_UNIFORM_MAX_LENGTH/GL_ACTIVE_ATTRIBUTE_MAX_LENGTH/GL_ACTIVE_UNIFORM_BLOCK_MAX_NAME_LENGTH)
      program.maxUniformLength = program.maxAttributeLength = program.maxUniformBlockNameLength = 0;
      program.uniformIdCounter = 1;
      GL.programs[id] = program;
      return id;
    };
  var _emscripten_glCreateShader = (shaderType) => {
      var id = GL.getNewId(GL.shaders);
      GL.shaders[id] = GLctx.createShader(shaderType);
  
      return id;
    };
  var _emscripten_glCullFace = (x0) => GLctx.cullFace(x0);
  function _emscripten_glDeleteBuffers(n, buffers) {
    buffers = bigintToI53Checked(buffers);
  
  
      for (var i = 0; i < n; i++) {
        var id = HEAP32[(((buffers)+(i*4))/4)];
        var buffer = GL.buffers[id];
  
        // From spec: "glDeleteBuffers silently ignores 0's and names that do not
        // correspond to existing buffer objects."
        if (!buffer) continue;
  
        GLctx.deleteBuffer(buffer);
        buffer.name = 0;
        GL.buffers[id] = null;
  
        if (id == GLctx.currentPixelPackBufferBinding) GLctx.currentPixelPackBufferBinding = 0;
        if (id == GLctx.currentPixelUnpackBufferBinding) GLctx.currentPixelUnpackBufferBinding = 0;
      }
    ;
  }
  function _emscripten_glDeleteFramebuffers(n, framebuffers) {
    framebuffers = bigintToI53Checked(framebuffers);
  
  
      for (var i = 0; i < n; ++i) {
        var id = HEAP32[(((framebuffers)+(i*4))/4)];
        var framebuffer = GL.framebuffers[id];
        if (!framebuffer) continue; // GL spec: "glDeleteFramebuffers silently ignores 0s and names that do not correspond to existing framebuffer objects".
        GLctx.deleteFramebuffer(framebuffer);
        framebuffer.name = 0;
        GL.framebuffers[id] = null;
      }
    ;
  }
  const GL_INVALID_VALUE = 1281;
  var _emscripten_glDeleteProgram = (id) => {
      if (!id) return;
      var program = GL.programs[id];
      if (!program) {
        // glDeleteProgram actually signals an error when deleting a nonexisting
        // object, unlike some other GL delete functions.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      GLctx.deleteProgram(program);
      program.name = 0;
      GL.programs[id] = null;
    };
  function _emscripten_glDeleteQueries(n, ids) {
    ids = bigintToI53Checked(ids);
  
  
      for (var i = 0; i < n; i++) {
        var id = HEAP32[(((ids)+(i*4))/4)];
        var query = GL.queries[id];
        if (!query) continue; // GL spec: "unused names in ids are ignored, as is the name zero."
        GLctx.deleteQuery(query);
        GL.queries[id] = null;
      }
    ;
  }
  function _emscripten_glDeleteQueriesEXT(n, ids) {
    ids = bigintToI53Checked(ids);
  
  
      for (var i = 0; i < n; i++) {
        var id = HEAP32[(((ids)+(i*4))/4)];
        var query = GL.queries[id];
        if (!query) continue; // GL spec: "unused names in ids are ignored, as is the name zero."
        GLctx.disjointTimerQueryExt['deleteQueryEXT'](query);
        GL.queries[id] = null;
      }
    ;
  }
  function _emscripten_glDeleteRenderbuffers(n, renderbuffers) {
    renderbuffers = bigintToI53Checked(renderbuffers);
  
  
      for (var i = 0; i < n; i++) {
        var id = HEAP32[(((renderbuffers)+(i*4))/4)];
        var renderbuffer = GL.renderbuffers[id];
        if (!renderbuffer) continue; // GL spec: "glDeleteRenderbuffers silently ignores 0s and names that do not correspond to existing renderbuffer objects".
        GLctx.deleteRenderbuffer(renderbuffer);
        renderbuffer.name = 0;
        GL.renderbuffers[id] = null;
      }
    ;
  }
  function _emscripten_glDeleteSamplers(n, samplers) {
    samplers = bigintToI53Checked(samplers);
  
  
      for (var i = 0; i < n; i++) {
        var id = HEAP32[(((samplers)+(i*4))/4)];
        var sampler = GL.samplers[id];
        if (!sampler) continue;
        GLctx.deleteSampler(sampler);
        sampler.name = 0;
        GL.samplers[id] = null;
      }
    ;
  }
  var _emscripten_glDeleteShader = (id) => {
      if (!id) return;
      var shader = GL.shaders[id];
      if (!shader) {
        // glDeleteShader actually signals an error when deleting a nonexisting
        // object, unlike some other GL delete functions.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      GLctx.deleteShader(shader);
      GL.shaders[id] = null;
    };
  function _emscripten_glDeleteSync(id) {
    id = bigintToI53Checked(id);
  
  
      if (!id) return;
      var sync = GL.syncs[id];
      if (!sync) { // glDeleteSync signals an error when deleting a nonexisting object, unlike some other GL delete functions.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      GLctx.deleteSync(sync);
      sync.name = 0;
      GL.syncs[id] = null;
    ;
  }
  function _emscripten_glDeleteTextures(n, textures) {
    textures = bigintToI53Checked(textures);
  
  
      for (var i = 0; i < n; i++) {
        var id = HEAP32[(((textures)+(i*4))/4)];
        var texture = GL.textures[id];
        // GL spec: "glDeleteTextures silently ignores 0s and names that do not
        // correspond to existing textures".
        if (!texture) continue;
        GLctx.deleteTexture(texture);
        texture.name = 0;
        GL.textures[id] = null;
      }
    ;
  }
  function _emscripten_glDeleteTransformFeedbacks(n, ids) {
    ids = bigintToI53Checked(ids);
  
  
      for (var i = 0; i < n; i++) {
        var id = HEAP32[(((ids)+(i*4))/4)];
        var transformFeedback = GL.transformFeedbacks[id];
        if (!transformFeedback) continue; // GL spec: "unused names in ids are ignored, as is the name zero."
        GLctx.deleteTransformFeedback(transformFeedback);
        transformFeedback.name = 0;
        GL.transformFeedbacks[id] = null;
      }
    ;
  }
  function _emscripten_glDeleteVertexArrays(n, vaos) {
    vaos = bigintToI53Checked(vaos);
  
  
      for (var i = 0; i < n; i++) {
        var id = HEAP32[(((vaos)+(i*4))/4)];
        GLctx.deleteVertexArray(GL.vaos[id]);
        GL.vaos[id] = null;
      }
    ;
  }

  var _emscripten_glDepthFunc = (x0) => GLctx.depthFunc(x0);
  var _emscripten_glDepthMask = (flag) => {
      GLctx.depthMask(!!flag);
    };
  var _emscripten_glDepthRangef = (x0, x1) => GLctx.depthRange(x0, x1);
  var _emscripten_glDetachShader = (program, shader) => {
      GLctx.detachShader(GL.programs[program], GL.shaders[shader]);
    };
  var _emscripten_glDisable = (x0) => GLctx.disable(x0);
  var _emscripten_glDisableVertexAttribArray = (index) => {
      GLctx.disableVertexAttribArray(index);
    };
  var _emscripten_glDrawArrays = (mode, first, count) => {
  
      GLctx.drawArrays(mode, first, count);
  
    };
  var _emscripten_glDrawArraysInstanced = (mode, first, count, primcount) => {
      GLctx.drawArraysInstanced(mode, first, count, primcount);
    };




  var tempFixedLengthArray = [];
  function _emscripten_glDrawBuffers(n, bufs) {
    bufs = bigintToI53Checked(bufs);
  
  
  
      var bufArray = tempFixedLengthArray[n];
      for (var i = 0; i < n; i++) {
        bufArray[i] = HEAP32[(((bufs)+(i*4))/4)];
      }
  
      GLctx.drawBuffers(bufArray);
    ;
  }


  function _emscripten_glDrawElements(mode, count, type, indices) {
    indices = bigintToI53Checked(indices);
  
  
  
      GLctx.drawElements(mode, count, type, indices);
  
    ;
  }
  function _emscripten_glDrawElementsInstanced(mode, count, type, indices, primcount) {
    indices = bigintToI53Checked(indices);
  
  
      GLctx.drawElementsInstanced(mode, count, type, indices, primcount);
    ;
  }




  function _emscripten_glDrawRangeElements(mode, start, end, count, type, indices) {
    indices = bigintToI53Checked(indices);
  
  
      // TODO: This should be a trivial pass-through function registered at the bottom of this page as
      // glFuncs[6][1] += ' drawRangeElements';
      // but due to https://bugzil.la/1202427,
      // we work around by ignoring the range.
      _glDrawElements(mode, count, type, indices);
    ;
  }
  var _emscripten_glEnable = (x0) => GLctx.enable(x0);
  var _emscripten_glEnableVertexAttribArray = (index) => {
      GLctx.enableVertexAttribArray(index);
    };
  var _emscripten_glEndQuery = (x0) => GLctx.endQuery(x0);
  var _emscripten_glEndQueryEXT = (target) => {
      GLctx.disjointTimerQueryExt['endQueryEXT'](target);
    };
  var _emscripten_glEndTransformFeedback = () => GLctx.endTransformFeedback();
  function _emscripten_glFenceSync(condition, flags) {
  
  var ret = (() => { 
      var sync = GLctx.fenceSync(condition, flags);
      if (sync) {
        var id = GL.getNewId(GL.syncs);
        sync.name = id;
        GL.syncs[id] = sync;
        return id;
      }
      return 0; // Failed to create a sync object
     })();
  return BigInt(ret);
  }
  var _emscripten_glFinish = () => GLctx.finish();
  var _emscripten_glFlush = () => GLctx.flush();
  var _emscripten_glFramebufferRenderbuffer = (target, attachment, renderbuffertarget, renderbuffer) => {
      GLctx.framebufferRenderbuffer(target, attachment, renderbuffertarget,
                                         GL.renderbuffers[renderbuffer]);
    };
  var _emscripten_glFramebufferTexture2D = (target, attachment, textarget, texture, level) => {
      GLctx.framebufferTexture2D(target, attachment, textarget,
                                      GL.textures[texture], level);
    };
  var _emscripten_glFramebufferTextureLayer = (target, attachment, texture, level, layer) => {
      GLctx.framebufferTextureLayer(target, attachment, GL.textures[texture], level, layer);
    };
  var _emscripten_glFrontFace = (x0) => GLctx.frontFace(x0);
  function _emscripten_glGenBuffers(n, buffers) {
    buffers = bigintToI53Checked(buffers);
  
  
      GL.genObject(n, buffers, 'createBuffer', GL.buffers
        );
    ;
  }
  function _emscripten_glGenFramebuffers(n, ids) {
    ids = bigintToI53Checked(ids);
  
  
      GL.genObject(n, ids, 'createFramebuffer', GL.framebuffers
        );
    ;
  }
  function _emscripten_glGenQueries(n, ids) {
    ids = bigintToI53Checked(ids);
  
  
      GL.genObject(n, ids, 'createQuery', GL.queries
        );
    ;
  }
  function _emscripten_glGenQueriesEXT(n, ids) {
    ids = bigintToI53Checked(ids);
  
  
      for (var i = 0; i < n; i++) {
        var query = GLctx.disjointTimerQueryExt['createQueryEXT']();
        if (!query) {
          GL.recordError(GL_INVALID_OPERATION);
          while (i < n) HEAP32[(((ids)+(i++*4))/4)] = 0;
          return;
        }
        var id = GL.getNewId(GL.queries);
        query.name = id;
        GL.queries[id] = query;
        HEAP32[(((ids)+(i*4))/4)] = id;
      }
    ;
  }
  function _emscripten_glGenRenderbuffers(n, renderbuffers) {
    renderbuffers = bigintToI53Checked(renderbuffers);
  
  
      GL.genObject(n, renderbuffers, 'createRenderbuffer', GL.renderbuffers
        );
    ;
  }
  function _emscripten_glGenSamplers(n, samplers) {
    samplers = bigintToI53Checked(samplers);
  
  
      GL.genObject(n, samplers, 'createSampler', GL.samplers
        );
    ;
  }
  function _emscripten_glGenTextures(n, textures) {
    textures = bigintToI53Checked(textures);
  
  
      GL.genObject(n, textures, 'createTexture', GL.textures
        );
    ;
  }
  function _emscripten_glGenTransformFeedbacks(n, ids) {
    ids = bigintToI53Checked(ids);
  
  
      GL.genObject(n, ids, 'createTransformFeedback', GL.transformFeedbacks
        );
    ;
  }
  function _emscripten_glGenVertexArrays(n, arrays) {
    arrays = bigintToI53Checked(arrays);
  
  
      GL.genObject(n, arrays, 'createVertexArray', GL.vaos
        );
    ;
  }

  var _emscripten_glGenerateMipmap = (x0) => GLctx.generateMipmap(x0);
  var __glGetActiveAttribOrUniform = (funcName, program, index, bufSize, length, size, type, name) => {
      program = GL.programs[program];
      var info = GLctx[funcName](program, index);
      if (info) {
        // If an error occurs, nothing will be written to length, size and type and name.
        var numBytesWrittenExclNull = name && stringToUTF8(info.name, name, bufSize);
        if (length) HEAP32[((length)/4)] = numBytesWrittenExclNull;
        if (size) HEAP32[((size)/4)] = info.size;
        if (type) HEAP32[((type)/4)] = info.type;
      }
    };
  function _emscripten_glGetActiveAttrib(program, index, bufSize, length, size, type, name) {
    length = bigintToI53Checked(length);
    size = bigintToI53Checked(size);
    type = bigintToI53Checked(type);
    name = bigintToI53Checked(name);
  
  return __glGetActiveAttribOrUniform('getActiveAttrib', program, index, bufSize, length, size, type, name);
  }
  function _emscripten_glGetActiveUniform(program, index, bufSize, length, size, type, name) {
    length = bigintToI53Checked(length);
    size = bigintToI53Checked(size);
    type = bigintToI53Checked(type);
    name = bigintToI53Checked(name);
  
  return __glGetActiveAttribOrUniform('getActiveUniform', program, index, bufSize, length, size, type, name);
  }
  function _emscripten_glGetActiveUniformBlockName(program, uniformBlockIndex, bufSize, length, uniformBlockName) {
    length = bigintToI53Checked(length);
    uniformBlockName = bigintToI53Checked(uniformBlockName);
  
  
      program = GL.programs[program];
  
      var result = GLctx.getActiveUniformBlockName(program, uniformBlockIndex);
      if (!result) return; // If an error occurs, nothing will be written to uniformBlockName or length.
      if (uniformBlockName && bufSize > 0) {
        var numBytesWrittenExclNull = stringToUTF8(result, uniformBlockName, bufSize);
        if (length) HEAP32[((length)/4)] = numBytesWrittenExclNull;
      } else {
        if (length) HEAP32[((length)/4)] = 0;
      }
    ;
  }
  const GL_UNIFORM_BLOCK_ACTIVE_UNIFORM_INDICES = 35395;
  const GL_UNIFORM_BLOCK_NAME_LENGTH = 35393;
  function _emscripten_glGetActiveUniformBlockiv(program, uniformBlockIndex, pname, params) {
    params = bigintToI53Checked(params);
  
  
      if (!params) {
        // GLES2 specification does not specify how to behave if params is a null pointer. Since calling this function does not make sense
        // if params == null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      program = GL.programs[program];
  
      if (pname == GL_UNIFORM_BLOCK_NAME_LENGTH) {
        var name = GLctx.getActiveUniformBlockName(program, uniformBlockIndex);
        HEAP32[((params)/4)] = name.length+1;
        return;
      }
  
      var result = GLctx.getActiveUniformBlockParameter(program, uniformBlockIndex, pname);
      if (result === null) return; // If an error occurs, nothing should be written to params.
      if (pname == GL_UNIFORM_BLOCK_ACTIVE_UNIFORM_INDICES) {
        for (var i = 0; i < result.length; i++) {
          HEAP32[(((params)+(i*4))/4)] = result[i];
        }
      } else {
        HEAP32[((params)/4)] = result;
      }
    ;
  }
  function _emscripten_glGetActiveUniformsiv(program, uniformCount, uniformIndices, pname, params) {
    uniformIndices = bigintToI53Checked(uniformIndices);
    params = bigintToI53Checked(params);
  
  
      if (!params) {
        // GLES2 specification does not specify how to behave if params is a null pointer. Since calling this function does not make sense
        // if params == null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      if (uniformCount > 0 && uniformIndices == 0) {
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      program = GL.programs[program];
      var ids = [];
      for (var i = 0; i < uniformCount; i++) {
        ids.push(HEAP32[(((uniformIndices)+(i*4))/4)]);
      }
  
      var result = GLctx.getActiveUniforms(program, ids, pname);
      if (!result) return; // GL spec: If an error is generated, nothing is written out to params.
  
      var len = result.length;
      for (var i = 0; i < len; i++) {
        HEAP32[(((params)+(i*4))/4)] = result[i];
      }
    ;
  }
  function _emscripten_glGetAttachedShaders(program, maxCount, count, shaders) {
    count = bigintToI53Checked(count);
    shaders = bigintToI53Checked(shaders);
  
  
      var result = GLctx.getAttachedShaders(GL.programs[program]);
      var len = result.length;
      if (len > maxCount) {
        len = maxCount;
      }
      HEAP32[((count)/4)] = len;
      for (var i = 0; i < len; ++i) {
        var id = GL.shaders.indexOf(result[i]);
        HEAP32[(((shaders)+(i*4))/4)] = id;
      }
    ;
  }
  function _emscripten_glGetAttribLocation(program, name) {
    name = bigintToI53Checked(name);
  
  return GLctx.getAttribLocation(GL.programs[program], UTF8ToString(name));
  }
  const EM_FUNC_SIG_PARAM_B = 4;
  const EM_FUNC_SIG_PARAM_F = 2;
  const EM_FUNC_SIG_PARAM_I = 0;
  const EM_FUNC_SIG_PARAM_J = 1;
  const GL_ARRAY_BUFFER_BINDING = 34964;
  const GL_COMPRESSED_TEXTURE_FORMATS = 34467;
  const GL_COPY_READ_BUFFER_BINDING = 36662;
  const GL_COPY_WRITE_BUFFER_BINDING = 36663;
  const GL_CURRENT_PROGRAM = 35725;
  const GL_ELEMENT_ARRAY_BUFFER_BINDING = 34965;
  const GL_FRAMEBUFFER_BINDING = 36006;
  const GL_INVALID_ENUM = 1280;
  const GL_MAJOR_VERSION = 33307;
  const GL_MINOR_VERSION = 33308;
  const GL_NUM_COMPRESSED_TEXTURE_FORMATS = 34466;
  const GL_NUM_EXTENSIONS = 33309;
  const GL_NUM_PROGRAM_BINARY_FORMATS = 34814;
  const GL_NUM_SHADER_BINARY_FORMATS = 36345;
  const GL_PIXEL_PACK_BUFFER_BINDING = 35053;
  const GL_PIXEL_UNPACK_BUFFER_BINDING = 35055;
  const GL_READ_FRAMEBUFFER_BINDING = 36010;
  const GL_RENDERBUFFER_BINDING = 36007;
  const GL_SAMPLER_BINDING = 35097;
  const GL_SHADER_BINARY_FORMATS = 36344;
  const GL_SHADER_COMPILER = 36346;
  const GL_TEXTURE_BINDING_2D = 32873;
  const GL_TEXTURE_BINDING_2D_ARRAY = 35869;
  const GL_TEXTURE_BINDING_3D = 32874;
  const GL_TEXTURE_BINDING_CUBE_MAP = 34068;
  const GL_TRANSFORM_FEEDBACK_BINDING = 36389;
  const GL_TRANSFORM_FEEDBACK_BUFFER_BINDING = 35983;
  const GL_UNIFORM_BUFFER_BINDING = 35368;
  const GL_VERTEX_ARRAY_BINDING = 34229;
  var webglGetExtensions = () => {
      var exts = getEmscriptenSupportedExtensions(GLctx);
      exts = exts.concat(exts.map((e) => 'GL_' + e));
      return exts;
    };
  var readI53FromI64 = (ptr) => {
      return HEAPU32[((ptr)/4)] + HEAP32[(((ptr)+(4))/4)] * 4294967296;
    };
  var readI53FromU64 = (ptr) => {
      return HEAPU32[((ptr)/4)] + HEAPU32[(((ptr)+(4))/4)] * 4294967296;
    };
  var writeI53ToI64 = (ptr, num) => {
      HEAPU32[((ptr)/4)] = num;
      var lower = HEAPU32[((ptr)/4)];
      HEAPU32[(((ptr)+(4))/4)] = (num - lower)/4294967296;
      var deserialized = (num >= 0) ? readI53FromU64(ptr) : readI53FromI64(ptr);
      var offset = ((ptr)/4);
      if (deserialized != num) warnOnce(`writeI53ToI64() out of range: serialized JS Number ${num} to Wasm heap as bytes lo=${ptrToString(HEAPU32[offset])}, hi=${ptrToString(HEAPU32[offset+1])}, which deserializes back to ${deserialized} instead!`);
    };
  var emscriptenWebGLGet = (name_, p, type) => {
      // Guard against user passing a null pointer.
      // Note that GLES2 spec does not say anything about how passing a null
      // pointer should be treated.  Testing on desktop core GL 3, the application
      // crashes on glGetIntegerv to a null pointer, but better to report an error
      // instead of doing anything random.
      if (!p) {
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      var ret = undefined;
      switch (name_) { // Handle a few trivial GLES values
        case GL_SHADER_COMPILER:
          ret = 1;
          break;
        case GL_SHADER_BINARY_FORMATS:
          if (type != EM_FUNC_SIG_PARAM_I && type != EM_FUNC_SIG_PARAM_J) {
            GL.recordError(GL_INVALID_ENUM);
          }
          // Do not write anything to the out pointer, since no binary formats are
          // supported.
          return;
        case GL_NUM_PROGRAM_BINARY_FORMATS:
        case GL_NUM_SHADER_BINARY_FORMATS:
          ret = 0;
          break;
        case GL_NUM_COMPRESSED_TEXTURE_FORMATS:
          // WebGL doesn't have GL_NUM_COMPRESSED_TEXTURE_FORMATS (it's obsolete
          // since GL_COMPRESSED_TEXTURE_FORMATS returns a JS array that can be
          // queried for length), so implement it ourselves to allow C++ GLES2
          // code to get the length.
          var formats = GLctx.getParameter(GL_COMPRESSED_TEXTURE_FORMATS);
          ret = formats ? formats.length : 0;
          break;
  
        case GL_NUM_EXTENSIONS:
          if (GL.currentContext.version < 2) {
            // Calling GLES3/WebGL2 function with a GLES2/WebGL1 context
            GL.recordError(GL_INVALID_OPERATION);
            return;
          }
          ret = webglGetExtensions().length;
          break;
        case GL_MAJOR_VERSION:
        case GL_MINOR_VERSION:
          if (GL.currentContext.version < 2) {
            GL.recordError(GL_INVALID_ENUM);
            return;
          }
          ret = name_ == GL_MAJOR_VERSION ? 3 : 0; // return version 3.0
          break;
      }
  
      if (ret === undefined) {
        var result = GLctx.getParameter(name_);
        switch (typeof result) {
          case 'number':
            ret = result;
            break;
          case 'boolean':
            ret = result ? 1 : 0;
            break;
          case 'string':
            GL.recordError(GL_INVALID_ENUM);
            return;
          case 'object':
            if (result === null) {
              // null is a valid result for some (e.g., which buffer is bound -
              // perhaps nothing is bound), but otherwise can mean an invalid
              // name_, which we need to report as an error
              switch (name_) {
                case GL_ARRAY_BUFFER_BINDING:
                case GL_CURRENT_PROGRAM:
                case GL_ELEMENT_ARRAY_BUFFER_BINDING:
                case GL_FRAMEBUFFER_BINDING: // or GL_DRAW_FRAMEBUFFER_BINDING
                case GL_RENDERBUFFER_BINDING:
                case GL_TEXTURE_BINDING_2D:
                case GL_VERTEX_ARRAY_BINDING: // or WebGL 1 extension OES_vertex_array_object GL_VERTEX_ARRAY_BINDING_OES
                case GL_COPY_READ_BUFFER_BINDING: // or GL_COPY_READ_BUFFER
                case GL_COPY_WRITE_BUFFER_BINDING: // or GL_COPY_WRITE_BUFFER
                case GL_PIXEL_PACK_BUFFER_BINDING:
                case GL_PIXEL_UNPACK_BUFFER_BINDING:
                case GL_READ_FRAMEBUFFER_BINDING:
                case GL_SAMPLER_BINDING:
                case GL_TEXTURE_BINDING_2D_ARRAY:
                case GL_TEXTURE_BINDING_3D:
                case GL_TRANSFORM_FEEDBACK_BINDING:
                case GL_TRANSFORM_FEEDBACK_BUFFER_BINDING:
                case GL_UNIFORM_BUFFER_BINDING:
                case GL_TEXTURE_BINDING_CUBE_MAP: {
                  ret = 0;
                  break;
                }
                default: {
                  GL.recordError(GL_INVALID_ENUM);
                  return;
                }
              }
            } else if (result instanceof Float32Array ||
                       result instanceof Uint32Array ||
                       result instanceof Int32Array ||
                       result instanceof Array) {
              for (var i = 0; i < result.length; ++i) {
                switch (type) {
                  case EM_FUNC_SIG_PARAM_I: HEAP32[(((p)+(i*4))/4)] = result[i]; break;
                  case EM_FUNC_SIG_PARAM_F: HEAPF32[(((p)+(i*4))/4)] = result[i]; break;
                  case EM_FUNC_SIG_PARAM_B: HEAP8[(p)+(i)] = result[i] ? 1 : 0; break;
                }
              }
              return;
            } else {
              try {
                ret = result.name | 0;
              } catch(e) {
                GL.recordError(GL_INVALID_ENUM);
                err(`GL_INVALID_ENUM in glGet${type}v: Unknown object returned from WebGL getParameter(${name_})! (error: ${e})`);
                return;
              }
            }
            break;
          default:
            GL.recordError(GL_INVALID_ENUM);
            err(`GL_INVALID_ENUM in glGet${type}v: Native code calling glGet${type}v(${name_}) and it returns ${result} of type ${typeof(result)}!`);
            return;
        }
      }
  
      switch (type) {
        case EM_FUNC_SIG_PARAM_J: writeI53ToI64(p, ret); break;
        case EM_FUNC_SIG_PARAM_I: HEAP32[((p)/4)] = ret; break;
        case EM_FUNC_SIG_PARAM_F:   HEAPF32[((p)/4)] = ret; break;
        case EM_FUNC_SIG_PARAM_B: HEAP8[p] = ret ? 1 : 0; break;
      }
    };
  function _emscripten_glGetBooleanv(name_, p) {
    p = bigintToI53Checked(p);
  
  return emscriptenWebGLGet(name_, p, EM_FUNC_SIG_PARAM_B);
  }
  function _emscripten_glGetBufferParameteri64v(target, value, data) {
    data = bigintToI53Checked(data);
  
  
      if (!data) {
        // GLES2 specification does not specify how to behave if data is a null pointer. Since calling this function does not make sense
        // if data == null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      writeI53ToI64(data, GLctx.getBufferParameter(target, value));
    ;
  }
  function _emscripten_glGetBufferParameteriv(target, value, data) {
    data = bigintToI53Checked(data);
  
  
      if (!data) {
        // GLES2 specification does not specify how to behave if data is a null
        // pointer. Since calling this function does not make sense if data ==
        // null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      HEAP32[((data)/4)] = GLctx.getBufferParameter(target, value);
    ;
  }
  const GL_NO_ERROR = 0;
  var _emscripten_glGetError = () => {
      var error = GLctx.getError() || GL.lastError;
      GL.lastError = GL_NO_ERROR;
      return error;
    };
  function _emscripten_glGetFloatv(name_, p) {
    p = bigintToI53Checked(p);
  
  return emscriptenWebGLGet(name_, p, EM_FUNC_SIG_PARAM_F);
  }
  function _emscripten_glGetFragDataLocation(program, name) {
    name = bigintToI53Checked(name);
  
  
      return GLctx.getFragDataLocation(GL.programs[program], UTF8ToString(name));
    ;
  }
  function _emscripten_glGetFramebufferAttachmentParameteriv(target, attachment, pname, params) {
    params = bigintToI53Checked(params);
  
  
      var result = GLctx.getFramebufferAttachmentParameter(target, attachment, pname);
      if (result instanceof WebGLRenderbuffer ||
          result instanceof WebGLTexture) {
        result = result.name | 0;
      }
      HEAP32[((params)/4)] = result;
    ;
  }
  var emscriptenWebGLGetIndexed = (target, index, data, type) => {
      if (!data) {
        // GLES2 specification does not specify how to behave if data is a null pointer. Since calling this function does not make sense
        // if data == null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      var result = GLctx.getIndexedParameter(target, index);
      var ret;
      switch (typeof result) {
        case 'boolean':
          ret = result ? 1 : 0;
          break;
        case 'number':
          ret = result;
          break;
        case 'object':
          if (result === null) {
            switch (target) {
              case GL_TRANSFORM_FEEDBACK_BUFFER_BINDING:
              case GL_UNIFORM_BUFFER_BINDING:
                ret = 0;
                break;
              default: {
                GL.recordError(GL_INVALID_ENUM);
                return;
              }
            }
          } else if (result instanceof WebGLBuffer) {
            ret = result.name | 0;
          } else {
            GL.recordError(GL_INVALID_ENUM);
            return;
          }
          break;
        default:
          GL.recordError(GL_INVALID_ENUM);
          return;
      }
  
      switch (type) {
        case EM_FUNC_SIG_PARAM_J: writeI53ToI64(data, ret); break;
        case EM_FUNC_SIG_PARAM_I: HEAP32[((data)/4)] = ret; break;
        case EM_FUNC_SIG_PARAM_F: HEAPF32[((data)/4)] = ret; break;
        case EM_FUNC_SIG_PARAM_B: HEAP8[data] = ret ? 1 : 0; break;
        default: abort('internal emscriptenWebGLGetIndexed() error, bad type: ' + type);
      }
    };
  function _emscripten_glGetInteger64i_v(target, index, data) {
    data = bigintToI53Checked(data);
  
  return emscriptenWebGLGetIndexed(target, index, data, EM_FUNC_SIG_PARAM_J);
  }
  function _emscripten_glGetInteger64v(name_, p) {
    p = bigintToI53Checked(p);
  
  
      emscriptenWebGLGet(name_, p, EM_FUNC_SIG_PARAM_J);
    ;
  }
  function _emscripten_glGetIntegeri_v(target, index, data) {
    data = bigintToI53Checked(data);
  
  return emscriptenWebGLGetIndexed(target, index, data, EM_FUNC_SIG_PARAM_I);
  }
  function _emscripten_glGetIntegerv(name_, p) {
    p = bigintToI53Checked(p);
  
  return emscriptenWebGLGet(name_, p, EM_FUNC_SIG_PARAM_I);
  }
  function _emscripten_glGetInternalformativ(target, internalformat, pname, bufSize, params) {
    params = bigintToI53Checked(params);
  
  
      if (bufSize < 0) {
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      if (!params) {
        // GLES3 specification does not specify how to behave if values is a null pointer. Since calling this function does not make sense
        // if values == null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      var ret = GLctx.getInternalformatParameter(target, internalformat, pname);
      if (ret === null) return;
      for (var i = 0; i < ret.length && i < bufSize; ++i) {
        HEAP32[(((params)+(i*4))/4)] = ret[i];
      }
    ;
  }
  function _emscripten_glGetProgramBinary(program, bufSize, length, binaryFormat, binary) {
    length = bigintToI53Checked(length);
    binaryFormat = bigintToI53Checked(binaryFormat);
    binary = bigintToI53Checked(binary);
  
  
      GL.recordError(GL_INVALID_OPERATION);
    ;
  }
  function _emscripten_glGetProgramInfoLog(program, maxLength, length, infoLog) {
    length = bigintToI53Checked(length);
    infoLog = bigintToI53Checked(infoLog);
  
  
      var log = GLctx.getProgramInfoLog(GL.programs[program]);
      if (log === null) log = '(unknown error)';
      var numBytesWrittenExclNull = (maxLength > 0 && infoLog) ? stringToUTF8(log, infoLog, maxLength) : 0;
      if (length) HEAP32[((length)/4)] = numBytesWrittenExclNull;
    ;
  }
  const GL_ACTIVE_ATTRIBUTES = 35721;
  const GL_ACTIVE_ATTRIBUTE_MAX_LENGTH = 35722;
  const GL_ACTIVE_UNIFORMS = 35718;
  const GL_ACTIVE_UNIFORM_BLOCKS = 35382;
  const GL_ACTIVE_UNIFORM_BLOCK_MAX_NAME_LENGTH = 35381;
  const GL_ACTIVE_UNIFORM_MAX_LENGTH = 35719;
  const GL_INFO_LOG_LENGTH = 35716;
  function _emscripten_glGetProgramiv(program, pname, p) {
    p = bigintToI53Checked(p);
  
  
      if (!p) {
        // GLES2 specification does not specify how to behave if p is a null
        // pointer. Since calling this function does not make sense if p == null,
        // issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
  
      if (program >= GL.counter) {
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
  
      program = GL.programs[program];
  
      if (pname == GL_INFO_LOG_LENGTH) {
        var log = GLctx.getProgramInfoLog(program);
        if (log === null) log = '(unknown error)';
        HEAP32[((p)/4)] = log.length + 1;
      } else if (pname == GL_ACTIVE_UNIFORM_MAX_LENGTH) {
        if (!program.maxUniformLength) {
          var numActiveUniforms = GLctx.getProgramParameter(program, GL_ACTIVE_UNIFORMS);
          for (var i = 0; i < numActiveUniforms; ++i) {
            program.maxUniformLength = Math.max(program.maxUniformLength, GLctx.getActiveUniform(program, i).name.length+1);
          }
        }
        HEAP32[((p)/4)] = program.maxUniformLength;
      } else if (pname == GL_ACTIVE_ATTRIBUTE_MAX_LENGTH) {
        if (!program.maxAttributeLength) {
          var numActiveAttributes = GLctx.getProgramParameter(program, GL_ACTIVE_ATTRIBUTES);
          for (var i = 0; i < numActiveAttributes; ++i) {
            program.maxAttributeLength = Math.max(program.maxAttributeLength, GLctx.getActiveAttrib(program, i).name.length+1);
          }
        }
        HEAP32[((p)/4)] = program.maxAttributeLength;
      } else if (pname == GL_ACTIVE_UNIFORM_BLOCK_MAX_NAME_LENGTH) {
        if (!program.maxUniformBlockNameLength) {
          var numActiveUniformBlocks = GLctx.getProgramParameter(program, GL_ACTIVE_UNIFORM_BLOCKS);
          for (var i = 0; i < numActiveUniformBlocks; ++i) {
            program.maxUniformBlockNameLength = Math.max(program.maxUniformBlockNameLength, GLctx.getActiveUniformBlockName(program, i).length+1);
          }
        }
        HEAP32[((p)/4)] = program.maxUniformBlockNameLength;
      } else {
        HEAP32[((p)/4)] = GLctx.getProgramParameter(program, pname);
      }
    ;
  }
  function _emscripten_glGetQueryObjecti64vEXT(id, pname, params) {
    params = bigintToI53Checked(params);
  
  
      if (!params) {
        // GLES2 specification does not specify how to behave if params is a null pointer. Since calling this function does not make sense
        // if p == null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      var query = GL.queries[id];
      var param;
      if (GL.currentContext.version < 2)
      {
        param = GLctx.disjointTimerQueryExt['getQueryObjectEXT'](query, pname);
      }
      else {
        param = GLctx.getQueryParameter(query, pname);
      }
      var ret;
      if (typeof param === 'boolean') {
        ret = param ? 1 : 0;
      } else {
        ret = param;
      }
      writeI53ToI64(params, ret);
    ;
  }
  function _emscripten_glGetQueryObjectivEXT(id, pname, params) {
    params = bigintToI53Checked(params);
  
  
      if (!params) {
        // GLES2 specification does not specify how to behave if params is a null pointer. Since calling this function does not make sense
        // if p == null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      var query = GL.queries[id];
      var param = GLctx.disjointTimerQueryExt['getQueryObjectEXT'](query, pname);
      var ret;
      if (typeof param === 'boolean') {
        ret = param ? 1 : 0;
      } else {
        ret = param;
      }
      HEAP32[((params)/4)] = ret;
    ;
  }

  function _emscripten_glGetQueryObjectuiv(id, pname, params) {
    params = bigintToI53Checked(params);
  
  
      if (!params) {
        // GLES2 specification does not specify how to behave if params is a null pointer. Since calling this function does not make sense
        // if p == null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      var query = GL.queries[id];
      var param = GLctx.getQueryParameter(query, pname);
      var ret;
      if (typeof param === 'boolean') {
        ret = param ? 1 : 0;
      } else {
        ret = param;
      }
      HEAP32[((params)/4)] = ret;
    ;
  }

  function _emscripten_glGetQueryiv(target, pname, params) {
    params = bigintToI53Checked(params);
  
  
      if (!params) {
        // GLES2 specification does not specify how to behave if params is a null pointer. Since calling this function does not make sense
        // if p == null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      HEAP32[((params)/4)] = GLctx.getQuery(target, pname);
    ;
  }
  function _emscripten_glGetQueryivEXT(target, pname, params) {
    params = bigintToI53Checked(params);
  
  
      if (!params) {
        // GLES2 specification does not specify how to behave if params is a null pointer. Since calling this function does not make sense
        // if p == null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      HEAP32[((params)/4)] = GLctx.disjointTimerQueryExt['getQueryEXT'](target, pname);
    ;
  }
  function _emscripten_glGetRenderbufferParameteriv(target, pname, params) {
    params = bigintToI53Checked(params);
  
  
      if (!params) {
        // GLES2 specification does not specify how to behave if params is a null pointer. Since calling this function does not make sense
        // if params == null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      HEAP32[((params)/4)] = GLctx.getRenderbufferParameter(target, pname);
    ;
  }
  function _emscripten_glGetSamplerParameterfv(sampler, pname, params) {
    params = bigintToI53Checked(params);
  
  
      if (!params) {
        // GLES3 specification does not specify how to behave if params is a null pointer. Since calling this function does not make sense
        // if p == null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      HEAPF32[((params)/4)] = GLctx.getSamplerParameter(GL.samplers[sampler], pname);
    ;
  }
  function _emscripten_glGetSamplerParameteriv(sampler, pname, params) {
    params = bigintToI53Checked(params);
  
  
      if (!params) {
        // GLES3 specification does not specify how to behave if params is a null pointer. Since calling this function does not make sense
        // if p == null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      HEAP32[((params)/4)] = GLctx.getSamplerParameter(GL.samplers[sampler], pname);
    ;
  }
  function _emscripten_glGetShaderInfoLog(shader, maxLength, length, infoLog) {
    length = bigintToI53Checked(length);
    infoLog = bigintToI53Checked(infoLog);
  
  
      var log = GLctx.getShaderInfoLog(GL.shaders[shader]);
      if (log === null) log = '(unknown error)';
      var numBytesWrittenExclNull = (maxLength > 0 && infoLog) ? stringToUTF8(log, infoLog, maxLength) : 0;
      if (length) HEAP32[((length)/4)] = numBytesWrittenExclNull;
    ;
  }
  function _emscripten_glGetShaderPrecisionFormat(shaderType, precisionType, range, precision) {
    range = bigintToI53Checked(range);
    precision = bigintToI53Checked(precision);
  
  
      var result = GLctx.getShaderPrecisionFormat(shaderType, precisionType);
      HEAP32[((range)/4)] = result.rangeMin;
      HEAP32[(((range)+(4))/4)] = result.rangeMax;
      HEAP32[((precision)/4)] = result.precision;
    ;
  }
  function _emscripten_glGetShaderSource(shader, bufSize, length, source) {
    length = bigintToI53Checked(length);
    source = bigintToI53Checked(source);
  
  
      var result = GLctx.getShaderSource(GL.shaders[shader]);
      if (!result) return; // If an error occurs, nothing will be written to length or source.
      var numBytesWrittenExclNull = (bufSize > 0 && source) ? stringToUTF8(result, source, bufSize) : 0;
      if (length) HEAP32[((length)/4)] = numBytesWrittenExclNull;
    ;
  }
  const GL_SHADER_SOURCE_LENGTH = 35720;
  function _emscripten_glGetShaderiv(shader, pname, p) {
    p = bigintToI53Checked(p);
  
  
      if (!p) {
        // GLES2 specification does not specify how to behave if p is a null
        // pointer. Since calling this function does not make sense if p == null,
        // issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      if (pname == GL_INFO_LOG_LENGTH) {
        var log = GLctx.getShaderInfoLog(GL.shaders[shader]);
        if (log === null) log = '(unknown error)';
        // The GLES2 specification says that if the shader has an empty info log,
        // a value of 0 is returned. Otherwise the log has a null char appended.
        // (An empty string is falsey, so we can just check that instead of
        // looking at log.length.)
        var logLength = log ? log.length + 1 : 0;
        HEAP32[((p)/4)] = logLength;
      } else if (pname == GL_SHADER_SOURCE_LENGTH) {
        var source = GLctx.getShaderSource(GL.shaders[shader]);
        // source may be a null, or the empty string, both of which are falsey
        // values that we report a 0 length for.
        var sourceLength = source ? source.length + 1 : 0;
        HEAP32[((p)/4)] = sourceLength;
      } else {
        HEAP32[((p)/4)] = GLctx.getShaderParameter(GL.shaders[shader], pname);
      }
    ;
  }
  const GL_EXTENSIONS = 7939;
  const GL_RENDERER = 7937;
  const GL_SHADING_LANGUAGE_VERSION = 35724;
  const GL_UNMASKED_RENDERER_WEBGL = 37446;
  const GL_UNMASKED_VENDOR_WEBGL = 37445;
  const GL_VENDOR = 7936;
  const GL_VERSION = 7938;
  var stringToNewUTF8 = (str) => {
      var size = lengthBytesUTF8(str) + 1;
      var ret = _malloc(size);
      if (ret) stringToUTF8(str, ret, size);
      return ret;
    };
  function _emscripten_glGetString(name_) {
  
  var ret = (() => { 
      var ret = GL.stringCache[name_];
      if (!ret) {
        switch (name_) {
          case GL_EXTENSIONS:
            ret = stringToNewUTF8(webglGetExtensions().join(' '));
            break;
          case GL_VENDOR:
          case GL_RENDERER:
          case GL_UNMASKED_VENDOR_WEBGL:
          case GL_UNMASKED_RENDERER_WEBGL:
            var s = GLctx.getParameter(name_);
            if (!s) {
              GL.recordError(GL_INVALID_ENUM);
            }
            ret = s ? stringToNewUTF8(s) : 0;
            break;
  
          case GL_VERSION:
            var webGLVersion = GLctx.getParameter(GL_VERSION);
            // return GLES version string corresponding to the version of the WebGL context
            var glVersion = `OpenGL ES 2.0 (${webGLVersion})`;
            if (true) glVersion = `OpenGL ES 3.0 (${webGLVersion})`;
            ret = stringToNewUTF8(glVersion);
            break;
          case GL_SHADING_LANGUAGE_VERSION:
            var glslVersion = GLctx.getParameter(GL_SHADING_LANGUAGE_VERSION);
            // extract the version number 'N.M' from the string 'WebGL GLSL ES N.M ...'
            var ver_re = /^WebGL GLSL ES ([0-9]\.[0-9][0-9]?)(?:$| .*)/;
            var ver_num = glslVersion.match(ver_re);
            if (ver_num !== null) {
              if (ver_num[1].length == 3) ver_num[1] = ver_num[1] + '0'; // ensure minor version has 2 digits
              glslVersion = `OpenGL ES GLSL ES ${ver_num[1]} (${glslVersion})`;
            }
            ret = stringToNewUTF8(glslVersion);
            break;
          default:
            GL.recordError(GL_INVALID_ENUM);
            // fall through
        }
        GL.stringCache[name_] = ret;
      }
      return ret;
     })();
  return BigInt(ret);
  }
  function _emscripten_glGetStringi(name, index) {
  
  var ret = (() => { 
      if (GL.currentContext.version < 2) {
        GL.recordError(GL_INVALID_OPERATION); // Calling GLES3/WebGL2 function with a GLES2/WebGL1 context
        return 0;
      }
      var stringiCache = GL.stringiCache[name];
      if (stringiCache) {
        if (index < 0 || index >= stringiCache.length) {
          GL.recordError(GL_INVALID_VALUE);
          return 0;
        }
        return stringiCache[index];
      }
      switch (name) {
        case GL_EXTENSIONS:
          var exts = webglGetExtensions().map(stringToNewUTF8);
          stringiCache = GL.stringiCache[name] = exts;
          if (index < 0 || index >= stringiCache.length) {
            GL.recordError(GL_INVALID_VALUE);
            return 0;
          }
          return stringiCache[index];
        default:
          GL.recordError(GL_INVALID_ENUM);
          return 0;
      }
     })();
  return BigInt(ret);
  }
  function _emscripten_glGetSynciv(sync, pname, bufSize, length, values) {
    sync = bigintToI53Checked(sync);
    length = bigintToI53Checked(length);
    values = bigintToI53Checked(values);
  
  
      if (bufSize < 0) {
        // GLES3 specification does not specify how to behave if bufSize < 0, however in the spec wording for glGetInternalformativ, it does say that GL_INVALID_VALUE should be raised,
        // so raise GL_INVALID_VALUE here as well.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      if (!values) {
        // GLES3 specification does not specify how to behave if values is a null pointer. Since calling this function does not make sense
        // if values == null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      var ret = GLctx.getSyncParameter(GL.syncs[sync], pname);
      if (ret !== null) {
        HEAP32[((values)/4)] = ret;
        if (length) HEAP32[((length)/4)] = 1; // Report a single value outputted.
      }
    ;
  }
  function _emscripten_glGetTexParameterfv(target, pname, params) {
    params = bigintToI53Checked(params);
  
  
      if (!params) {
        // GLES2 specification does not specify how to behave if params is a null
        // pointer. Since calling this function does not make sense if p == null,
        // issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      HEAPF32[((params)/4)] = GLctx.getTexParameter(target, pname);
    ;
  }
  function _emscripten_glGetTexParameteriv(target, pname, params) {
    params = bigintToI53Checked(params);
  
  
      if (!params) {
        // GLES2 specification does not specify how to behave if params is a null
        // pointer. Since calling this function does not make sense if p == null,
        // issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      HEAP32[((params)/4)] = GLctx.getTexParameter(target, pname);
    ;
  }
  function _emscripten_glGetTransformFeedbackVarying(program, index, bufSize, length, size, type, name) {
    length = bigintToI53Checked(length);
    size = bigintToI53Checked(size);
    type = bigintToI53Checked(type);
    name = bigintToI53Checked(name);
  
  
      program = GL.programs[program];
      var info = GLctx.getTransformFeedbackVarying(program, index);
      if (!info) return; // If an error occurred, the return parameters length, size, type and name will be unmodified.
  
      if (name && bufSize > 0) {
        var numBytesWrittenExclNull = stringToUTF8(info.name, name, bufSize);
        if (length) HEAP32[((length)/4)] = numBytesWrittenExclNull;
      } else {
        if (length) HEAP32[((length)/4)] = 0;
      }
  
      if (size) HEAP32[((size)/4)] = info.size;
      if (type) HEAP32[((type)/4)] = info.type;
    ;
  }
  function _emscripten_glGetUniformBlockIndex(program, uniformBlockName) {
    uniformBlockName = bigintToI53Checked(uniformBlockName);
  
  
      return GLctx.getUniformBlockIndex(GL.programs[program], UTF8ToString(uniformBlockName));
    ;
  }
  function _emscripten_glGetUniformIndices(program, uniformCount, uniformNames, uniformIndices) {
    uniformNames = bigintToI53Checked(uniformNames);
    uniformIndices = bigintToI53Checked(uniformIndices);
  
  
      if (!uniformIndices) {
        // GLES2 specification does not specify how to behave if uniformIndices is a null pointer. Since calling this function does not make sense
        // if uniformIndices == null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      if (uniformCount > 0 && (uniformNames == 0 || uniformIndices == 0)) {
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      program = GL.programs[program];
      var names = [];
      for (var i = 0; i < uniformCount; i++)
        names.push(UTF8ToString(Number(HEAPU64[(((uniformNames)+(i*8))/8)])));
  
      var result = GLctx.getUniformIndices(program, names);
      if (!result) return; // GL spec: If an error is generated, nothing is written out to uniformIndices.
  
      var len = result.length;
      for (var i = 0; i < len; i++) {
        HEAP32[(((uniformIndices)+(i*4))/4)] = result[i];
      }
    ;
  }
  /** @suppress {checkTypes} */
  var jstoi_q = (str) => parseInt(str);
  /** @noinline */
  var webglGetLeftBracePos = (name) => name.slice(-1) == ']' && name.lastIndexOf('[');
  var webglPrepareUniformLocationsBeforeFirstUse = (program) => {
      var uniformLocsById = program.uniformLocsById, // Maps GLuint -> WebGLUniformLocation
        uniformSizeAndIdsByName = program.uniformSizeAndIdsByName, // Maps name -> [uniform array length, GLuint]
        i, j;
  
      // On the first time invocation of glGetUniformLocation on this shader program:
      // initialize cache data structures and discover which uniforms are arrays.
      if (!uniformLocsById) {
        // maps GLint integer locations to WebGLUniformLocations
        program.uniformLocsById = uniformLocsById = {};
        // maps integer locations back to uniform name strings, so that we can lazily fetch uniform array locations
        program.uniformArrayNamesById = {};
  
        var numActiveUniforms = GLctx.getProgramParameter(program, GL_ACTIVE_UNIFORMS);
        for (i = 0; i < numActiveUniforms; ++i) {
          var u = GLctx.getActiveUniform(program, i);
          var nm = u.name;
          var sz = u.size;
          var lb = webglGetLeftBracePos(nm);
          var arrayName = lb > 0 ? nm.slice(0, lb) : nm;
  
          // Assign a new location.
          var id = program.uniformIdCounter;
          program.uniformIdCounter += sz;
          // Eagerly get the location of the uniformArray[0] base element.
          // The remaining indices >0 will be left for lazy evaluation to
          // improve performance. Those may never be needed to fetch, if the
          // application fills arrays always in full starting from the first
          // element of the array.
          uniformSizeAndIdsByName[arrayName] = [sz, id];
  
          // Store placeholder integers in place that highlight that these
          // >0 index locations are array indices pending population.
          for (j = 0; j < sz; ++j) {
            uniformLocsById[id] = j;
            program.uniformArrayNamesById[id++] = arrayName;
          }
        }
      }
    };
  function _emscripten_glGetUniformLocation(program, name) {
    name = bigintToI53Checked(name);
  
  
  
      name = UTF8ToString(name);
  
      if (program = GL.programs[program]) {
        webglPrepareUniformLocationsBeforeFirstUse(program);
        var uniformLocsById = program.uniformLocsById; // Maps GLuint -> WebGLUniformLocation
        var arrayIndex = 0;
        var uniformBaseName = name;
  
        // Invariant: when populating integer IDs for uniform locations, we must
        // maintain the precondition that arrays reside in contiguous addresses,
        // i.e. for a 'vec4 colors[10];', colors[4] must be at location
        // colors[0]+4.  However, user might call glGetUniformLocation(program,
        // "colors") for an array, so we cannot discover based on the user input
        // arguments whether the uniform we are dealing with is an array. The only
        // way to discover which uniforms are arrays is to enumerate over all the
        // active uniforms in the program.
        var leftBrace = webglGetLeftBracePos(name);
  
        // If user passed an array accessor "[index]", parse the array index off the accessor.
        if (leftBrace > 0) {
          arrayIndex = jstoi_q(name.slice(leftBrace + 1)) >>> 0; // "index]", coerce parseInt(']') with >>>0 to treat "foo[]" as "foo[0]" and foo[-1] as unsigned out-of-bounds.
          uniformBaseName = name.slice(0, leftBrace);
        }
  
        // Have we cached the location of this uniform before?
        // A pair [array length, GLint of the uniform location]
        var sizeAndId = program.uniformSizeAndIdsByName[uniformBaseName];
  
        // If a uniform with this name exists, and if its index is within the
        // array limits (if it's even an array), query the WebGLlocation, or
        // return an existing cached location.
        if (sizeAndId && arrayIndex < sizeAndId[0]) {
          arrayIndex += sizeAndId[1]; // Add the base location of the uniform to the array index offset.
          if ((uniformLocsById[arrayIndex] = uniformLocsById[arrayIndex] || GLctx.getUniformLocation(program, name))) {
            return arrayIndex;
          }
        }
      }
      else {
        // N.b. we are currently unable to distinguish between GL program IDs that
        // never existed vs GL program IDs that have been deleted, so report
        // GL_INVALID_VALUE in both cases.
        GL.recordError(GL_INVALID_VALUE);
      }
      return -1;
    ;
  }
  var webglGetProgramUniformLocation = (program, location) => {
  
      if (program) {
        var webglLoc = program.uniformLocsById[location];
        // program.uniformLocsById[location] stores either an integer, or a
        // WebGLUniformLocation.
        // If an integer, we have not yet bound the location, so do it now. The
        // integer value specifies the array index we should bind to.
        if (typeof webglLoc === 'number') {
          program.uniformLocsById[location] = webglLoc = GLctx.getUniformLocation(program, program.uniformArrayNamesById[location] + (webglLoc > 0 ? `[${webglLoc}]` : ''));
        }
        // Else an already cached WebGLUniformLocation, return it.
        // In GLES, calling glUniform*() with a location that is neither -1 nor a
        // valid uniform location of the program generates GL_INVALID_OPERATION.
        // WebGL API would silently ignore null/undefined locations (those would
        // be the same scenario as -1 in native GLES), so we must manually raise
        // the error here. 
        // However, we cannot enable this when -sGL_EXPLICIT_UNIFORM_LOCATION is used,
        // since explicit locations of a uniform that the linker deemed inactive must
        // be silently ignored, and the locations taken up by inactive uniforms are
        // currently not being tracked.
        if (!webglLoc && location != -1) GL.recordError(GL_INVALID_OPERATION);
        return webglLoc;
      } else {
        GL.recordError(GL_INVALID_OPERATION);
      }
    };
  /** @suppress{checkTypes} */
  var emscriptenWebGLGetUniform = (program, location, params, type) => {
      if (!params) {
        // GLES2 specification does not specify how to behave if params is a null
        // pointer. Since calling this function does not make sense if params ==
        // null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      program = GL.programs[program];
      webglPrepareUniformLocationsBeforeFirstUse(program);
      var data = GLctx.getUniform(program, webglGetProgramUniformLocation(program, location));
      if (typeof data === 'number' || typeof data === 'boolean') {
        switch (type) {
          case EM_FUNC_SIG_PARAM_I: HEAP32[((params)/4)] = data; break;
          case EM_FUNC_SIG_PARAM_F: HEAPF32[((params)/4)] = data; break;
        }
      } else {
        for (var i = 0; i < data.length; i++) {
          switch (type) {
            case EM_FUNC_SIG_PARAM_I: HEAP32[(((params)+(i*4))/4)] = data[i]; break;
            case EM_FUNC_SIG_PARAM_F: HEAPF32[(((params)+(i*4))/4)] = data[i]; break;
          }
        }
      }
    };
  function _emscripten_glGetUniformfv(program, location, params) {
    params = bigintToI53Checked(params);
  
  
      emscriptenWebGLGetUniform(program, location, params, EM_FUNC_SIG_PARAM_F);
    ;
  }
  function _emscripten_glGetUniformiv(program, location, params) {
    params = bigintToI53Checked(params);
  
  
      emscriptenWebGLGetUniform(program, location, params, EM_FUNC_SIG_PARAM_I);
    ;
  }
  function _emscripten_glGetUniformuiv(program, location, params) {
    params = bigintToI53Checked(params);
  
  return emscriptenWebGLGetUniform(program, location, params, EM_FUNC_SIG_PARAM_I);
  }
  const EM_FUNC_SIG_PARAM_F2I = 5;
  const GL_VERTEX_ATTRIB_ARRAY_BUFFER_BINDING = 34975;
  /** @suppress{checkTypes} */
  var emscriptenWebGLGetVertexAttrib = (index, pname, params, type) => {
      if (!params) {
        // GLES2 specification does not specify how to behave if params is a null
        // pointer. Since calling this function does not make sense if params ==
        // null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      var data = GLctx.getVertexAttrib(index, pname);
      if (pname == GL_VERTEX_ATTRIB_ARRAY_BUFFER_BINDING) {
        HEAP32[((params)/4)] = data && data["name"];
      } else if (typeof data === 'number' || typeof data === 'boolean') {
        switch (type) {
          case EM_FUNC_SIG_PARAM_I: HEAP32[((params)/4)] = data; break;
          case EM_FUNC_SIG_PARAM_F: HEAPF32[((params)/4)] = data; break;
          case EM_FUNC_SIG_PARAM_F2I: HEAP32[((params)/4)] = Math.fround(data); break;
        }
      } else {
        for (var i = 0; i < data.length; i++) {
          switch (type) {
            case EM_FUNC_SIG_PARAM_I: HEAP32[(((params)+(i*4))/4)] = data[i]; break;
            case EM_FUNC_SIG_PARAM_F: HEAPF32[(((params)+(i*4))/4)] = data[i]; break;
            case EM_FUNC_SIG_PARAM_F2I: HEAP32[(((params)+(i*4))/4)] = Math.fround(data[i]); break;
          }
        }
      }
    };
  function _emscripten_glGetVertexAttribIiv(index, pname, params) {
    params = bigintToI53Checked(params);
  
  
      // N.B. This function may only be called if the vertex attribute was specified using the function glVertexAttribI4iv(),
      // otherwise the results are undefined. (GLES3 spec 6.1.12)
      emscriptenWebGLGetVertexAttrib(index, pname, params, EM_FUNC_SIG_PARAM_I);
    ;
  }

  function _emscripten_glGetVertexAttribPointerv(index, pname, pointer) {
    pointer = bigintToI53Checked(pointer);
  
  
      if (!pointer) {
        // GLES2 specification does not specify how to behave if pointer is a null
        // pointer. Since calling this function does not make sense if pointer ==
        // null, issue a GL error to notify user about it.
        GL.recordError(GL_INVALID_VALUE);
        return;
      }
      HEAP32[((pointer)/4)] = GLctx.getVertexAttribOffset(index, pname);
    ;
  }
  function _emscripten_glGetVertexAttribfv(index, pname, params) {
    params = bigintToI53Checked(params);
  
  
      // N.B. This function may only be called if the vertex attribute was
      // specified using the function glVertexAttrib*f(), otherwise the results
      // are undefined. (GLES3 spec 6.1.12)
      emscriptenWebGLGetVertexAttrib(index, pname, params, EM_FUNC_SIG_PARAM_F);
    ;
  }
  function _emscripten_glGetVertexAttribiv(index, pname, params) {
    params = bigintToI53Checked(params);
  
  
      // N.B. This function may only be called if the vertex attribute was
      // specified using the function glVertexAttrib*f(), otherwise the results
      // are undefined. (GLES3 spec 6.1.12)
      emscriptenWebGLGetVertexAttrib(index, pname, params, EM_FUNC_SIG_PARAM_F2I);
    ;
  }
  var _emscripten_glHint = (x0, x1) => GLctx.hint(x0, x1);
  function _emscripten_glInvalidateFramebuffer(target, numAttachments, attachments) {
    attachments = bigintToI53Checked(attachments);
  
  
      var list = tempFixedLengthArray[numAttachments];
      for (var i = 0; i < numAttachments; i++) {
        list[i] = HEAP32[(((attachments)+(i*4))/4)];
      }
  
      GLctx.invalidateFramebuffer(target, list);
    ;
  }
  function _emscripten_glInvalidateSubFramebuffer(target, numAttachments, attachments, x, y, width, height) {
    attachments = bigintToI53Checked(attachments);
  
  
      var list = tempFixedLengthArray[numAttachments];
      for (var i = 0; i < numAttachments; i++) {
        list[i] = HEAP32[(((attachments)+(i*4))/4)];
      }
  
      GLctx.invalidateSubFramebuffer(target, list, x, y, width, height);
    ;
  }
  var _emscripten_glIsBuffer = (buffer) => {
      var b = GL.buffers[buffer];
      if (!b) return 0;
      return GLctx.isBuffer(b);
    };
  var _emscripten_glIsEnabled = (x0) => GLctx.isEnabled(x0);
  var _emscripten_glIsFramebuffer = (framebuffer) => {
      var fb = GL.framebuffers[framebuffer];
      if (!fb) return 0;
      return GLctx.isFramebuffer(fb);
    };
  var _emscripten_glIsProgram = (program) => {
      program = GL.programs[program];
      if (!program) return 0;
      return GLctx.isProgram(program);
    };
  var _emscripten_glIsQuery = (id) => {
      var query = GL.queries[id];
      if (!query) return 0;
      return GLctx.isQuery(query);
    };
  var _emscripten_glIsQueryEXT = (id) => {
      var query = GL.queries[id];
      if (!query) return 0;
      return GLctx.disjointTimerQueryExt['isQueryEXT'](query);
    };
  var _emscripten_glIsRenderbuffer = (renderbuffer) => {
      var rb = GL.renderbuffers[renderbuffer];
      if (!rb) return 0;
      return GLctx.isRenderbuffer(rb);
    };
  var _emscripten_glIsSampler = (id) => {
      var sampler = GL.samplers[id];
      if (!sampler) return 0;
      return GLctx.isSampler(sampler);
    };
  var _emscripten_glIsShader = (shader) => {
      var s = GL.shaders[shader];
      if (!s) return 0;
      return GLctx.isShader(s);
    };
  function _emscripten_glIsSync(sync) {
    sync = bigintToI53Checked(sync);
  
  return GLctx.isSync(GL.syncs[sync]);
  }
  var _emscripten_glIsTexture = (id) => {
      var texture = GL.textures[id];
      if (!texture) return 0;
      return GLctx.isTexture(texture);
    };
  var _emscripten_glIsTransformFeedback = (id) => GLctx.isTransformFeedback(GL.transformFeedbacks[id]);
  var _emscripten_glIsVertexArray = (array) => {
  
      var vao = GL.vaos[array];
      if (!vao) return 0;
      return GLctx.isVertexArray(vao);
    };

  var _emscripten_glLineWidth = (x0) => GLctx.lineWidth(x0);
  var _emscripten_glLinkProgram = (program) => {
      program = GL.programs[program];
      GLctx.linkProgram(program);
      // Invalidate earlier computed uniform->ID mappings, those have now become stale
      program.uniformLocsById = 0; // Mark as null-like so that glGetUniformLocation() knows to populate this again.
      program.uniformSizeAndIdsByName = {};
  
    };
  var _emscripten_glPauseTransformFeedback = () => GLctx.pauseTransformFeedback();
  const GL_UNPACK_ALIGNMENT = 3317;
  const GL_UNPACK_ROW_LENGTH = 3314;
  var _emscripten_glPixelStorei = (pname, param) => {
      if (pname == GL_UNPACK_ALIGNMENT) {
        GL.unpackAlignment = param;
      } else if (pname == GL_UNPACK_ROW_LENGTH) {
        GL.unpackRowLength = param;
      }
      GLctx.pixelStorei(pname, param);
    };
  var _emscripten_glPolygonModeWEBGL = (face, mode) => {
      GLctx.webglPolygonMode['polygonModeWEBGL'](face, mode);
    };
  var _emscripten_glPolygonOffset = (x0, x1) => GLctx.polygonOffset(x0, x1);
  var _emscripten_glPolygonOffsetClampEXT = (factor, units, clamp) => {
      GLctx.extPolygonOffsetClamp['polygonOffsetClampEXT'](factor, units, clamp);
    };
  function _emscripten_glProgramBinary(program, binaryFormat, binary, length) {
    binary = bigintToI53Checked(binary);
  
  
      GL.recordError(GL_INVALID_ENUM);
    ;
  }
  var _emscripten_glProgramParameteri = (program, pname, value) => {
      GL.recordError(GL_INVALID_ENUM);
    };
  var _emscripten_glQueryCounterEXT = (id, target) => {
      GLctx.disjointTimerQueryExt['queryCounterEXT'](GL.queries[id], target);
    };
  var _emscripten_glReadBuffer = (x0) => GLctx.readBuffer(x0);
  const GL_BYTE = 5120;
  const GL_FLOAT = 5126;
  const GL_INT = 5124;
  const GL_SHORT = 5122;
  const GL_UNSIGNED_BYTE = 5121;
  const GL_UNSIGNED_INT = 5125;
  const GL_UNSIGNED_INT_10F_11F_11F_REV = 35899;
  const GL_UNSIGNED_INT_24_8 = 34042;
  const GL_UNSIGNED_INT_2_10_10_10_REV = 33640;
  const GL_UNSIGNED_INT_5_9_9_9_REV = 35902;
  /** @type {!Uint16Array} */
  var HEAPU16;
  var heapObjectForWebGLType = (type) => {
      // Micro-optimization for size: Subtract lowest GL enum number (0x1400/* GL_BYTE */) from type to compare
      // smaller values for the heap, for shorter generated code size.
      // Also the type HEAPU16 is not tested for explicitly, but any unrecognized type will return out HEAPU16.
      // (since most types are HEAPU16)
      type -= GL_BYTE;
      if (type == GL_BYTE - GL_BYTE) return HEAP8;
  
      if (type == GL_UNSIGNED_BYTE - GL_BYTE) return HEAPU8;
  
      if (type == GL_SHORT - GL_BYTE) return HEAP16;
  
      if (type == GL_INT - GL_BYTE) return HEAP32;
  
      if (type == GL_FLOAT - GL_BYTE) return HEAPF32;
  
      if (type == GL_UNSIGNED_INT - GL_BYTE
        || type == GL_UNSIGNED_INT_24_8 - GL_BYTE /* GL_UNSIGNED_INT_24_8_WEBGL */
        || type == GL_UNSIGNED_INT_2_10_10_10_REV - GL_BYTE
        || type == GL_UNSIGNED_INT_10F_11F_11F_REV - GL_BYTE
        || type == GL_UNSIGNED_INT_5_9_9_9_REV - GL_BYTE
        )
        return HEAPU32;
  
      return HEAPU16;
    };
  var toTypedArrayIndex = (pointer, heap) =>
      pointer / heap.BYTES_PER_ELEMENT;
  function _emscripten_glReadPixels(x, y, width, height, format, type, pixels) {
    pixels = bigintToI53Checked(pixels);
  
  
      if (true) {
        if (GLctx.currentPixelPackBufferBinding) {
          GLctx.readPixels(x, y, width, height, format, type, pixels);
          return;
        }
        var heap = heapObjectForWebGLType(type);
        var target = toTypedArrayIndex(pixels, heap);
        GLctx.readPixels(x, y, width, height, format, type, heap.subarray(target, target + (computeUnpackAlignedImageSize(width, height, colorChannelsInGlTextureFormat(format) * heap.BYTES_PER_ELEMENT) / heap.BYTES_PER_ELEMENT)));
        return;
      }
    ;
  }
  var _emscripten_glReleaseShaderCompiler = () => {
      // NOP (as allowed by GLES 2.0 spec)
    };
  var _emscripten_glRenderbufferStorage = (x0, x1, x2, x3) => GLctx.renderbufferStorage(x0, x1, x2, x3);
  var _emscripten_glRenderbufferStorageMultisample = (x0, x1, x2, x3, x4) => GLctx.renderbufferStorageMultisample(x0, x1, x2, x3, x4);
  var _emscripten_glResumeTransformFeedback = () => GLctx.resumeTransformFeedback();
  var _emscripten_glSampleCoverage = (value, invert) => {
      GLctx.sampleCoverage(value, !!invert);
    };
  var _emscripten_glSamplerParameterf = (sampler, pname, param) => {
      GLctx.samplerParameterf(GL.samplers[sampler], pname, param);
    };
  function _emscripten_glSamplerParameterfv(sampler, pname, params) {
    params = bigintToI53Checked(params);
  
  
      var param = HEAPF32[((params)/4)];
      GLctx.samplerParameterf(GL.samplers[sampler], pname, param);
    ;
  }
  var _emscripten_glSamplerParameteri = (sampler, pname, param) => {
      GLctx.samplerParameteri(GL.samplers[sampler], pname, param);
    };
  function _emscripten_glSamplerParameteriv(sampler, pname, params) {
    params = bigintToI53Checked(params);
  
  
      var param = HEAP32[((params)/4)];
      GLctx.samplerParameteri(GL.samplers[sampler], pname, param);
    ;
  }
  var _emscripten_glScissor = (x0, x1, x2, x3) => GLctx.scissor(x0, x1, x2, x3);
  function _emscripten_glShaderBinary(count, shaders, binaryformat, binary, length) {
    shaders = bigintToI53Checked(shaders);
    binary = bigintToI53Checked(binary);
  
  
      GL.recordError(GL_INVALID_ENUM);
    ;
  }
  function _emscripten_glShaderSource(shader, count, string, length) {
    string = bigintToI53Checked(string);
    length = bigintToI53Checked(length);
  
  
      var source = GL.getSource(shader, count, string, length);
  
      GLctx.shaderSource(GL.shaders[shader], source);
    ;
  }
  var _emscripten_glStencilFunc = (x0, x1, x2) => GLctx.stencilFunc(x0, x1, x2);
  var _emscripten_glStencilFuncSeparate = (x0, x1, x2, x3) => GLctx.stencilFuncSeparate(x0, x1, x2, x3);
  var _emscripten_glStencilMask = (x0) => GLctx.stencilMask(x0);
  var _emscripten_glStencilMaskSeparate = (x0, x1) => GLctx.stencilMaskSeparate(x0, x1);
  var _emscripten_glStencilOp = (x0, x1, x2) => GLctx.stencilOp(x0, x1, x2);
  var _emscripten_glStencilOpSeparate = (x0, x1, x2, x3) => GLctx.stencilOpSeparate(x0, x1, x2, x3);
  const GL_DEPTH_COMPONENT = 6402;
  var colorChannelsInGlTextureFormat = (format) => {
      // Micro-optimizations for size: map format to size by subtracting smallest
      // enum value (0x1902) from all values first.  Also omit the most common
      // size value (1) from the list, which is assumed by formats not on the
      // list.
      var colorChannels = {
        // [GL_DEPTH_COMPONENT - GL_DEPTH_COMPONENT]: 1,
        // [GL_ALPHA - GL_DEPTH_COMPONENT]: 1,
        5: 3,
        6: 4,
        // [GL_LUMINANCE - GL_DEPTH_COMPONENT]: 1,
        8: 2,
        29502: 3,
        29504: 4,
        // [GL_RED - GL_DEPTH_COMPONENT]: 1,
        26917: 2,
        26918: 2,
        // [GL_RED_INTEGER - GL_DEPTH_COMPONENT]: 1,
        29846: 3,
        29847: 4,
      };
      return colorChannels[format - GL_DEPTH_COMPONENT]||1;
    };
  var computeUnpackAlignedImageSize = (width, height, sizePerPixel) => {
      function roundedToNextMultipleOf(x, y) {
        return (x + y - 1) & -y;
      }
      var plainRowSize = (GL.unpackRowLength || width) * sizePerPixel;
      var alignedRowSize = roundedToNextMultipleOf(plainRowSize, GL.unpackAlignment);
      return height * alignedRowSize;
    };
  var emscriptenWebGLGetTexPixelData = (type, format, width, height, pixels) => {
      var heap = heapObjectForWebGLType(type);
      var sizePerPixel = colorChannelsInGlTextureFormat(format) * heap.BYTES_PER_ELEMENT;
      var bytes = computeUnpackAlignedImageSize(width, height, sizePerPixel);
      return heap.subarray(toTypedArrayIndex(pixels, heap), toTypedArrayIndex(pixels + bytes, heap));
    };
  function _emscripten_glTexImage2D(target, level, internalFormat, width, height, border, format, type, pixels) {
    pixels = bigintToI53Checked(pixels);
  
  
      if (true) {
        if (GLctx.currentPixelUnpackBufferBinding) {
          GLctx.texImage2D(target, level, internalFormat, width, height, border, format, type, pixels);
          return;
        }
      }
      var pixelData = pixels ? emscriptenWebGLGetTexPixelData(type, format, width, height, pixels) : null;
      GLctx.texImage2D(target, level, internalFormat, width, height, border, format, type, pixelData);
    ;
  }
  function _emscripten_glTexImage3D(target, level, internalFormat, width, height, depth, border, format, type, pixels) {
    pixels = bigintToI53Checked(pixels);
  
  
      if (GLctx.currentPixelUnpackBufferBinding) {
        GLctx.texImage3D(target, level, internalFormat, width, height, depth, border, format, type, pixels);
      } else if (pixels) {
        var heap = heapObjectForWebGLType(type);
        { var __i = toTypedArrayIndex(pixels, heap); var __n = (computeUnpackAlignedImageSize(width, height, colorChannelsInGlTextureFormat(format) * heap.BYTES_PER_ELEMENT) * depth) / heap.BYTES_PER_ELEMENT; GLctx.texImage3D(target, level, internalFormat, width, height, depth, border, format, type, heap.subarray(__i, __i + __n)); }
      } else {
        GLctx.texImage3D(target, level, internalFormat, width, height, depth, border, format, type, null);
      }
    ;
  }
  var _emscripten_glTexParameterf = (x0, x1, x2) => GLctx.texParameterf(x0, x1, x2);
  function _emscripten_glTexParameterfv(target, pname, params) {
    params = bigintToI53Checked(params);
  
  
      var param = HEAPF32[((params)/4)];
      GLctx.texParameterf(target, pname, param);
    ;
  }
  var _emscripten_glTexParameteri = (x0, x1, x2) => GLctx.texParameteri(x0, x1, x2);
  function _emscripten_glTexParameteriv(target, pname, params) {
    params = bigintToI53Checked(params);
  
  
      var param = HEAP32[((params)/4)];
      GLctx.texParameteri(target, pname, param);
    ;
  }
  var _emscripten_glTexStorage2D = (x0, x1, x2, x3, x4) => GLctx.texStorage2D(x0, x1, x2, x3, x4);
  var _emscripten_glTexStorage3D = (x0, x1, x2, x3, x4, x5) => GLctx.texStorage3D(x0, x1, x2, x3, x4, x5);
  function _emscripten_glTexSubImage2D(target, level, xoffset, yoffset, width, height, format, type, pixels) {
    pixels = bigintToI53Checked(pixels);
  
  
      if (true) {
        if (GLctx.currentPixelUnpackBufferBinding) {
          GLctx.texSubImage2D(target, level, xoffset, yoffset, width, height, format, type, pixels);
          return;
        }
      }
      var pixelData = pixels ? emscriptenWebGLGetTexPixelData(type, format, width, height, pixels) : null;
      GLctx.texSubImage2D(target, level, xoffset, yoffset, width, height, format, type, pixelData);
    ;
  }
  function _emscripten_glTexSubImage3D(target, level, xoffset, yoffset, zoffset, width, height, depth, format, type, pixels) {
    pixels = bigintToI53Checked(pixels);
  
  
      if (GLctx.currentPixelUnpackBufferBinding) {
        GLctx.texSubImage3D(target, level, xoffset, yoffset, zoffset, width, height, depth, format, type, pixels);
      } else if (pixels) {
        var heap = heapObjectForWebGLType(type);
        { var __i = toTypedArrayIndex(pixels, heap); var __n = (computeUnpackAlignedImageSize(width, height, colorChannelsInGlTextureFormat(format) * heap.BYTES_PER_ELEMENT) * depth) / heap.BYTES_PER_ELEMENT; GLctx.texSubImage3D(target, level, xoffset, yoffset, zoffset, width, height, depth, format, type, heap.subarray(__i, __i + __n)); }
      } else {
        GLctx.texSubImage3D(target, level, xoffset, yoffset, zoffset, width, height, depth, format, type, null);
      }
    ;
  }
  function _emscripten_glTransformFeedbackVaryings(program, count, varyings, bufferMode) {
    varyings = bigintToI53Checked(varyings);
  
  
      program = GL.programs[program];
      var vars = [];
      for (var i = 0; i < count; i++)
        vars.push(UTF8ToString(Number(HEAPU64[(((varyings)+(i*8))/8)])));
  
      GLctx.transformFeedbackVaryings(program, vars, bufferMode);
    ;
  }
  var webglGetUniformLocation = (location) => {
  
      return webglGetProgramUniformLocation(GLctx.currentProgram, location);
    };
  var _emscripten_glUniform1f = (location, v0) => {
      GLctx.uniform1f(webglGetUniformLocation(location), v0);
    };
  function _emscripten_glUniform1fv(location, count, value) {
    value = bigintToI53Checked(value);
  
  
  
      count && GLctx.uniform1fv(webglGetUniformLocation(location), HEAPF32.subarray(((value)/4), ((value)/4) + (count)));
    ;
  }
  var _emscripten_glUniform1i = (location, v0) => {
      GLctx.uniform1i(webglGetUniformLocation(location), v0);
    };
  function _emscripten_glUniform1iv(location, count, value) {
    value = bigintToI53Checked(value);
  
  
  
      count && GLctx.uniform1iv(webglGetUniformLocation(location), HEAP32.subarray(((value)/4), ((value)/4) + (count)));
    ;
  }
  var _emscripten_glUniform1ui = (location, v0) => {
      GLctx.uniform1ui(webglGetUniformLocation(location), v0);
    };
  function _emscripten_glUniform1uiv(location, count, value) {
    value = bigintToI53Checked(value);
  
  
      count && GLctx.uniform1uiv(webglGetUniformLocation(location), HEAPU32.subarray(((value)/4), ((value)/4) + (count)));
    ;
  }
  var _emscripten_glUniform2f = (location, v0, v1) => {
      GLctx.uniform2f(webglGetUniformLocation(location), v0, v1);
    };
  function _emscripten_glUniform2fv(location, count, value) {
    value = bigintToI53Checked(value);
  
  
  
      count && GLctx.uniform2fv(webglGetUniformLocation(location), HEAPF32.subarray(((value)/4), ((value)/4) + (count*2)));
    ;
  }
  var _emscripten_glUniform2i = (location, v0, v1) => {
      GLctx.uniform2i(webglGetUniformLocation(location), v0, v1);
    };
  function _emscripten_glUniform2iv(location, count, value) {
    value = bigintToI53Checked(value);
  
  
  
      count && GLctx.uniform2iv(webglGetUniformLocation(location), HEAP32.subarray(((value)/4), ((value)/4) + (count*2)));
    ;
  }
  var _emscripten_glUniform2ui = (location, v0, v1) => {
      GLctx.uniform2ui(webglGetUniformLocation(location), v0, v1);
    };
  function _emscripten_glUniform2uiv(location, count, value) {
    value = bigintToI53Checked(value);
  
  
      count && GLctx.uniform2uiv(webglGetUniformLocation(location), HEAPU32.subarray(((value)/4), ((value)/4) + (count*2)));
    ;
  }
  var _emscripten_glUniform3f = (location, v0, v1, v2) => {
      GLctx.uniform3f(webglGetUniformLocation(location), v0, v1, v2);
    };
  function _emscripten_glUniform3fv(location, count, value) {
    value = bigintToI53Checked(value);
  
  
  
      count && GLctx.uniform3fv(webglGetUniformLocation(location), HEAPF32.subarray(((value)/4), ((value)/4) + (count*3)));
    ;
  }
  var _emscripten_glUniform3i = (location, v0, v1, v2) => {
      GLctx.uniform3i(webglGetUniformLocation(location), v0, v1, v2);
    };
  function _emscripten_glUniform3iv(location, count, value) {
    value = bigintToI53Checked(value);
  
  
  
      count && GLctx.uniform3iv(webglGetUniformLocation(location), HEAP32.subarray(((value)/4), ((value)/4) + (count*3)));
    ;
  }
  var _emscripten_glUniform3ui = (location, v0, v1, v2) => {
      GLctx.uniform3ui(webglGetUniformLocation(location), v0, v1, v2);
    };
  function _emscripten_glUniform3uiv(location, count, value) {
    value = bigintToI53Checked(value);
  
  
      count && GLctx.uniform3uiv(webglGetUniformLocation(location), HEAPU32.subarray(((value)/4), ((value)/4) + (count*3)));
    ;
  }
  var _emscripten_glUniform4f = (location, v0, v1, v2, v3) => {
      GLctx.uniform4f(webglGetUniformLocation(location), v0, v1, v2, v3);
    };
  function _emscripten_glUniform4fv(location, count, value) {
    value = bigintToI53Checked(value);
  
  
  
      count && GLctx.uniform4fv(webglGetUniformLocation(location), HEAPF32.subarray(((value)/4), ((value)/4) + (count*4)));
    ;
  }
  var _emscripten_glUniform4i = (location, v0, v1, v2, v3) => {
      GLctx.uniform4i(webglGetUniformLocation(location), v0, v1, v2, v3);
    };
  function _emscripten_glUniform4iv(location, count, value) {
    value = bigintToI53Checked(value);
  
  
  
      count && GLctx.uniform4iv(webglGetUniformLocation(location), HEAP32.subarray(((value)/4), ((value)/4) + (count*4)));
    ;
  }
  var _emscripten_glUniform4ui = (location, v0, v1, v2, v3) => {
      GLctx.uniform4ui(webglGetUniformLocation(location), v0, v1, v2, v3);
    };
  function _emscripten_glUniform4uiv(location, count, value) {
    value = bigintToI53Checked(value);
  
  
      count && GLctx.uniform4uiv(webglGetUniformLocation(location), HEAPU32.subarray(((value)/4), ((value)/4) + (count*4)));
    ;
  }
  var _emscripten_glUniformBlockBinding = (program, uniformBlockIndex, uniformBlockBinding) => {
      program = GL.programs[program];
  
      GLctx.uniformBlockBinding(program, uniformBlockIndex, uniformBlockBinding);
    };
  function _emscripten_glUniformMatrix2fv(location, count, transpose, value) {
    value = bigintToI53Checked(value);
  
  
  
      count && GLctx.uniformMatrix2fv(webglGetUniformLocation(location), !!transpose, HEAPF32.subarray(((value)/4), ((value)/4) + (count*4)));
    ;
  }
  function _emscripten_glUniformMatrix2x3fv(location, count, transpose, value) {
    value = bigintToI53Checked(value);
  
  
      count && GLctx.uniformMatrix2x3fv(webglGetUniformLocation(location), !!transpose, HEAPF32.subarray(((value)/4), ((value)/4) + (count*6)));
    ;
  }
  function _emscripten_glUniformMatrix2x4fv(location, count, transpose, value) {
    value = bigintToI53Checked(value);
  
  
      count && GLctx.uniformMatrix2x4fv(webglGetUniformLocation(location), !!transpose, HEAPF32.subarray(((value)/4), ((value)/4) + (count*8)));
    ;
  }
  function _emscripten_glUniformMatrix3fv(location, count, transpose, value) {
    value = bigintToI53Checked(value);
  
  
  
      count && GLctx.uniformMatrix3fv(webglGetUniformLocation(location), !!transpose, HEAPF32.subarray(((value)/4), ((value)/4) + (count*9)));
    ;
  }
  function _emscripten_glUniformMatrix3x2fv(location, count, transpose, value) {
    value = bigintToI53Checked(value);
  
  
      count && GLctx.uniformMatrix3x2fv(webglGetUniformLocation(location), !!transpose, HEAPF32.subarray(((value)/4), ((value)/4) + (count*6)));
    ;
  }
  function _emscripten_glUniformMatrix3x4fv(location, count, transpose, value) {
    value = bigintToI53Checked(value);
  
  
      count && GLctx.uniformMatrix3x4fv(webglGetUniformLocation(location), !!transpose, HEAPF32.subarray(((value)/4), ((value)/4) + (count*12)));
    ;
  }
  function _emscripten_glUniformMatrix4fv(location, count, transpose, value) {
    value = bigintToI53Checked(value);
  
  
  
      count && GLctx.uniformMatrix4fv(webglGetUniformLocation(location), !!transpose, HEAPF32.subarray(((value)/4), ((value)/4) + (count*16)));
    ;
  }
  function _emscripten_glUniformMatrix4x2fv(location, count, transpose, value) {
    value = bigintToI53Checked(value);
  
  
      count && GLctx.uniformMatrix4x2fv(webglGetUniformLocation(location), !!transpose, HEAPF32.subarray(((value)/4), ((value)/4) + (count*8)));
    ;
  }
  function _emscripten_glUniformMatrix4x3fv(location, count, transpose, value) {
    value = bigintToI53Checked(value);
  
  
      count && GLctx.uniformMatrix4x3fv(webglGetUniformLocation(location), !!transpose, HEAPF32.subarray(((value)/4), ((value)/4) + (count*12)));
    ;
  }
  var _emscripten_glUseProgram = (program) => {
      program = GL.programs[program];
      GLctx.useProgram(program);
      // Record the currently active program so that we can access the uniform
      // mapping table of that program.
      GLctx.currentProgram = program;
    };
  var _emscripten_glValidateProgram = (program) => {
      GLctx.validateProgram(GL.programs[program]);
    };
  var _emscripten_glVertexAttrib1f = (x0, x1) => GLctx.vertexAttrib1f(x0, x1);
  function _emscripten_glVertexAttrib1fv(index, v) {
    v = bigintToI53Checked(v);
  
  
  
      GLctx.vertexAttrib1f(index, HEAPF32[v>>2]);
    ;
  }
  var _emscripten_glVertexAttrib2f = (x0, x1, x2) => GLctx.vertexAttrib2f(x0, x1, x2);
  function _emscripten_glVertexAttrib2fv(index, v) {
    v = bigintToI53Checked(v);
  
  
  
      GLctx.vertexAttrib2f(index, HEAPF32[v>>2], HEAPF32[v+4>>2]);
    ;
  }
  var _emscripten_glVertexAttrib3f = (x0, x1, x2, x3) => GLctx.vertexAttrib3f(x0, x1, x2, x3);
  function _emscripten_glVertexAttrib3fv(index, v) {
    v = bigintToI53Checked(v);
  
  
  
      GLctx.vertexAttrib3f(index, HEAPF32[v>>2], HEAPF32[v+4>>2], HEAPF32[v+8>>2]);
    ;
  }
  var _emscripten_glVertexAttrib4f = (x0, x1, x2, x3, x4) => GLctx.vertexAttrib4f(x0, x1, x2, x3, x4);
  function _emscripten_glVertexAttrib4fv(index, v) {
    v = bigintToI53Checked(v);
  
  
  
      GLctx.vertexAttrib4f(index, HEAPF32[v>>2], HEAPF32[v+4>>2], HEAPF32[v+8>>2], HEAPF32[v+12>>2]);
    ;
  }
  var _emscripten_glVertexAttribDivisor = (index, divisor) => {
      GLctx.vertexAttribDivisor(index, divisor);
    };




  var _emscripten_glVertexAttribI4i = (x0, x1, x2, x3, x4) => GLctx.vertexAttribI4i(x0, x1, x2, x3, x4);
  function _emscripten_glVertexAttribI4iv(index, v) {
    v = bigintToI53Checked(v);
  
  
      GLctx.vertexAttribI4i(index, HEAP32[v>>2], HEAP32[v+4>>2], HEAP32[v+8>>2], HEAP32[v+12>>2]);
    ;
  }
  var _emscripten_glVertexAttribI4ui = (x0, x1, x2, x3, x4) => GLctx.vertexAttribI4ui(x0, x1, x2, x3, x4);
  function _emscripten_glVertexAttribI4uiv(index, v) {
    v = bigintToI53Checked(v);
  
  
      GLctx.vertexAttribI4ui(index, HEAPU32[v>>2], HEAPU32[v+4>>2], HEAPU32[v+8>>2], HEAPU32[v+12>>2]);
    ;
  }
  function _emscripten_glVertexAttribIPointer(index, size, type, stride, ptr) {
    ptr = bigintToI53Checked(ptr);
  
  
      GLctx.vertexAttribIPointer(index, size, type, stride, ptr);
    ;
  }
  function _emscripten_glVertexAttribPointer(index, size, type, normalized, stride, ptr) {
    ptr = bigintToI53Checked(ptr);
  
  
      GLctx.vertexAttribPointer(index, size, type, !!normalized, stride, ptr);
    ;
  }
  var _emscripten_glViewport = (x0, x1, x2, x3) => GLctx.viewport(x0, x1, x2, x3);
  function _emscripten_glWaitSync(sync, flags, timeout) {
    sync = bigintToI53Checked(sync);
  
  
      // See WebGL2 vs GLES3 difference on GL_TIMEOUT_IGNORED above (https://registry.khronos.org/webgl/specs/latest/2.0/#5.15)
      timeout = Number(timeout);
      GLctx.waitSync(GL.syncs[sync], flags, timeout);
    ;
  }
  var _emscripten_has_asyncify = () => 2;
  var _emscripten_num_logical_cores = () =>
      ENVIRONMENT_IS_NODE ? require('node:os').cpus().length :
      navigator['hardwareConcurrency'];
  const EMSCRIPTEN_RESULT_DEFERRED = 1;
  const EMSCRIPTEN_RESULT_FAILED_NOT_DEFERRED = -2;
  var doRequestFullscreen = (target, strategy) => {
      if (!JSEvents.fullscreenEnabled()) return EMSCRIPTEN_RESULT_NOT_SUPPORTED;
      target = findEventTarget(target);
      if (!target) return EMSCRIPTEN_RESULT_UNKNOWN_TARGET;
  
      if (!target.requestFullscreen
        ) {
        return EMSCRIPTEN_RESULT_INVALID_TARGET;
      }
  
      // Queue this function call if we're not currently in an event handler and
      // the user saw it appropriate to do so.
      if (!JSEvents.canPerformEventHandlerRequests()) {
        if (strategy.deferUntilInEventHandler) {
          JSEvents.deferCall(JSEvents_requestFullscreen, 1 /* priority over pointer lock */, [target, strategy]);
          return EMSCRIPTEN_RESULT_DEFERRED;
        }
        return EMSCRIPTEN_RESULT_FAILED_NOT_DEFERRED;
      }
  
      return JSEvents_requestFullscreen(target, strategy);
    };
  
  function _emscripten_request_fullscreen_strategy(target, deferUntilInEventHandler, fullscreenStrategy) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(31, 0, 1, target, deferUntilInEventHandler, fullscreenStrategy);
  
    target = bigintToI53Checked(target);
    fullscreenStrategy = bigintToI53Checked(fullscreenStrategy);
  
  
      var strategy = {
        scaleMode: HEAP32[((fullscreenStrategy)/4)],
        canvasResolutionScaleMode: HEAP32[(((fullscreenStrategy)+(4))/4)],
        filteringMode: HEAP32[(((fullscreenStrategy)+(8))/4)],
        deferUntilInEventHandler,
        canvasResizedCallbackTargetThread: HEAP32[(((fullscreenStrategy)+(32))/4)],
        canvasResizedCallback: HEAP32[(((fullscreenStrategy)+(16))/4)],
        canvasResizedCallbackUserData: HEAP32[(((fullscreenStrategy)+(24))/4)]
      };
  
      return doRequestFullscreen(target, strategy);
    ;
  
  }
  
  
  function _emscripten_request_pointerlock(target, deferUntilInEventHandler) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(32, 0, 1, target, deferUntilInEventHandler);
  
    target = bigintToI53Checked(target);
  
  
      target = findEventTarget(target);
      if (!target) return EMSCRIPTEN_RESULT_UNKNOWN_TARGET;
      if (!target.requestPointerLock) {
        return EMSCRIPTEN_RESULT_NOT_SUPPORTED;
      }
  
      // Queue this function call if we're not currently in an event handler and
      // the user saw it appropriate to do so.
      if (!JSEvents.canPerformEventHandlerRequests()) {
        if (deferUntilInEventHandler) {
          JSEvents.deferCall(requestPointerLock, 2 /* priority below fullscreen */, [target]);
          return EMSCRIPTEN_RESULT_DEFERRED;
        }
        return EMSCRIPTEN_RESULT_FAILED_NOT_DEFERRED;
      }
  
      return requestPointerLock(target);
    ;
  
  }
  
  var abortOnCannotGrowMemory = (requestedSize) => {
      abort(`Cannot enlarge memory arrays to size ${requestedSize} bytes (OOM). Either (1) compile with -sINITIAL_MEMORY=X with X higher than the current value ${HEAP8.length}, (2) compile with -sALLOW_MEMORY_GROWTH which allows increasing the size at runtime, or (3) if you want malloc to return NULL (0) instead of this abort, compile with -sABORTING_MALLOC=0`);
    };
  function _emscripten_resize_heap(requestedSize) {
    requestedSize = bigintToI53Checked(requestedSize);
  
  
      var oldSize = HEAPU8.length;
      abortOnCannotGrowMemory(requestedSize);
    ;
  }
  /** @suppress {checkTypes} */
  
  function _emscripten_sample_gamepad_data() {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(33, 0, 1);
  
      try {
        if (navigator.getGamepads) {
          return (JSEvents.lastGamepadState = navigator.getGamepads()) ? EMSCRIPTEN_RESULT_SUCCESS : EMSCRIPTEN_RESULT_NOT_SUPPORTED;
        }
      } catch(e) {
        err(`navigator.getGamepads() exists, but failed to execute with exception ${e}. Disabling Gamepad access.`);
        navigator.getGamepads = null; // Disable getGamepads() so that it won't be attempted to be used again.
      }
      return EMSCRIPTEN_RESULT_NOT_SUPPORTED;
    
  }
  
  const EMSCRIPTEN_EVENT_BEFOREUNLOAD = 28;
  var registerBeforeUnloadEventCallback = (target, userData, useCapture, callbackfunc, eventTypeId, eventTypeString) => {
      var beforeUnloadEventHandlerFunc = (e) => {
        // Note: This is always called on the main browser thread, since it needs synchronously return a value!
        var confirmationMessage = ((a1, a2, a3) => Number(getWasmTableEntry(callbackfunc).call(null, a1, BigInt(a2), BigInt(a3))))(eventTypeId, 0, userData);
  
        if (confirmationMessage) {
          confirmationMessage = UTF8ToString(confirmationMessage);
        }
        if (confirmationMessage) {
          e.preventDefault();
          e.returnValue = confirmationMessage;
          return confirmationMessage;
        }
      };
  
      var eventHandler = {
        target: findEventTarget(target),
        eventTypeString,
        eventTypeId,
        userData,
        callbackfunc,
        handlerFunc: beforeUnloadEventHandlerFunc,
        useCapture
      };
      return JSEvents.registerOrRemoveHandler(eventHandler);
    };
  
  function _emscripten_set_beforeunload_callback_on_thread(userData, callbackfunc, targetThread) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(34, 0, 1, userData, callbackfunc, targetThread);
  
    userData = bigintToI53Checked(userData);
    callbackfunc = bigintToI53Checked(callbackfunc);
    targetThread = bigintToI53Checked(targetThread);
  
  
      if (typeof onbeforeunload === 'undefined') return EMSCRIPTEN_RESULT_NOT_SUPPORTED;
      // beforeunload callback can only be registered on the main browser thread, because the page will
      // go away immediately after returning from the handler, and there is no time to start proxying
      // it anywhere.
      if (targetThread !== EM_CALLBACK_THREAD_CONTEXT_MAIN_RUNTIME_THREAD) return EMSCRIPTEN_RESULT_INVALID_PARAM;
      return registerBeforeUnloadEventCallback(EMSCRIPTEN_EVENT_TARGET_WINDOW, userData, true, callbackfunc, EMSCRIPTEN_EVENT_BEFOREUNLOAD, 'beforeunload');
    ;
  
  }
  
  const EMSCRIPTEN_EVENT_BLUR = 12;
  var registerFocusEventCallback = (target, userData, useCapture, callbackfunc, eventTypeId, eventTypeString, targetThread) => {
      targetThread = JSEvents.getTargetThreadForEventCallback(targetThread);
      const eventSize = 256;
      JSEvents.focusEvent ||= _malloc(eventSize);
  
      var focusEventHandlerFunc = (e) => {
        var nodeName = JSEvents.getNodeNameForTarget(e.target);
        var id = e.target.id ?? '';
  
        var focusEvent = JSEvents.focusEvent;
        stringToUTF8(nodeName, focusEvent + 0, EM_HTML5_LONG_STRING_LEN_BYTES);
        stringToUTF8(id, focusEvent + 128, EM_HTML5_LONG_STRING_LEN_BYTES);
  
        if (targetThread) __emscripten_run_callback_on_thread(targetThread, callbackfunc, eventTypeId, focusEvent, eventSize, userData);
        else
        if (((a1, a2, a3) => getWasmTableEntry(callbackfunc).call(null, a1, BigInt(a2), BigInt(a3)))(eventTypeId, focusEvent, userData)) e.preventDefault();
      };
  
      var eventHandler = {
        target: findEventTarget(target),
        eventTypeString,
        eventTypeId,
        userData,
        callbackfunc,
        handlerFunc: focusEventHandlerFunc,
        useCapture
      };
      return JSEvents.registerOrRemoveHandler(eventHandler);
    };
  
  function _emscripten_set_blur_callback_on_thread(target, userData, useCapture, callbackfunc, targetThread) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(35, 0, 1, target, userData, useCapture, callbackfunc, targetThread);
  
    target = bigintToI53Checked(target);
    userData = bigintToI53Checked(userData);
    callbackfunc = bigintToI53Checked(callbackfunc);
    targetThread = bigintToI53Checked(targetThread);
  
  return registerFocusEventCallback(target, userData, useCapture, callbackfunc, EMSCRIPTEN_EVENT_BLUR, 'blur', targetThread);
  
  }
  

  
  function _emscripten_set_element_css_size(target, width, height) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(36, 0, 1, target, width, height);
  
    target = bigintToI53Checked(target);
  
  
      target = findEventTarget(target);
      if (!target) return EMSCRIPTEN_RESULT_UNKNOWN_TARGET;
  
      target.style.width = width + 'px';
      target.style.height = height + 'px';
  
      return EMSCRIPTEN_RESULT_SUCCESS;
    ;
  
  }
  
  const EMSCRIPTEN_EVENT_FOCUS = 13;
  
  function _emscripten_set_focus_callback_on_thread(target, userData, useCapture, callbackfunc, targetThread) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(37, 0, 1, target, userData, useCapture, callbackfunc, targetThread);
  
    target = bigintToI53Checked(target);
    userData = bigintToI53Checked(userData);
    callbackfunc = bigintToI53Checked(callbackfunc);
    targetThread = bigintToI53Checked(targetThread);
  
  return registerFocusEventCallback(target, userData, useCapture, callbackfunc, EMSCRIPTEN_EVENT_FOCUS, 'focus', targetThread);
  
  }
  
  const EMSCRIPTEN_EVENT_FULLSCREENCHANGE = 19;
  var registerFullscreenChangeEventCallback = (target, userData, useCapture, callbackfunc, eventTypeId, eventTypeString, targetThread) => {
      targetThread = JSEvents.getTargetThreadForEventCallback(targetThread);
      const eventSize = 276;
      JSEvents.fullscreenChangeEvent ||= _malloc(eventSize);
  
      var fullscreenChangeEventHandlerFunc = (e) => {
        var fullscreenChangeEvent = JSEvents.fullscreenChangeEvent;
        fillFullscreenChangeEventData(fullscreenChangeEvent);
  
        if (targetThread) __emscripten_run_callback_on_thread(targetThread, callbackfunc, eventTypeId, fullscreenChangeEvent, eventSize, userData);
        else
        if (((a1, a2, a3) => getWasmTableEntry(callbackfunc).call(null, a1, BigInt(a2), BigInt(a3)))(eventTypeId, fullscreenChangeEvent, userData)) e.preventDefault();
      };
  
      var eventHandler = {
        target,
        eventTypeString,
        eventTypeId,
        userData,
        callbackfunc,
        handlerFunc: fullscreenChangeEventHandlerFunc,
        useCapture
      };
      return JSEvents.registerOrRemoveHandler(eventHandler);
    };
  
  function _emscripten_set_fullscreenchange_callback_on_thread(target, userData, useCapture, callbackfunc, targetThread) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(38, 0, 1, target, userData, useCapture, callbackfunc, targetThread);
  
    target = bigintToI53Checked(target);
    userData = bigintToI53Checked(userData);
    callbackfunc = bigintToI53Checked(callbackfunc);
    targetThread = bigintToI53Checked(targetThread);
  
  
      if (!JSEvents.fullscreenEnabled()) return EMSCRIPTEN_RESULT_NOT_SUPPORTED;
      target = findEventTarget(target);
      if (!target) return EMSCRIPTEN_RESULT_UNKNOWN_TARGET;
  
      return registerFullscreenChangeEventCallback(target, userData, useCapture, callbackfunc, EMSCRIPTEN_EVENT_FULLSCREENCHANGE, 'fullscreenchange', targetThread);
    ;
  
  }
  
  const EMSCRIPTEN_EVENT_GAMEPADCONNECTED = 26;
  var registerGamepadEventCallback = (target, userData, useCapture, callbackfunc, eventTypeId, eventTypeString, targetThread) => {
      targetThread = JSEvents.getTargetThreadForEventCallback(targetThread);
      const eventSize = 1240;
      JSEvents.gamepadEvent ||= _malloc(eventSize);
  
      var gamepadEventHandlerFunc = (e) => {
        var gamepadEvent = JSEvents.gamepadEvent;
        fillGamepadEventData(gamepadEvent, e['gamepad']);
  
        if (targetThread) __emscripten_run_callback_on_thread(targetThread, callbackfunc, eventTypeId, gamepadEvent, eventSize, userData);
        else
        if (((a1, a2, a3) => getWasmTableEntry(callbackfunc).call(null, a1, BigInt(a2), BigInt(a3)))(eventTypeId, gamepadEvent, userData)) e.preventDefault();
      };
  
      var eventHandler = {
        target: findEventTarget(target),
        allowsDeferredCalls: true,
        eventTypeString,
        eventTypeId,
        userData,
        callbackfunc,
        handlerFunc: gamepadEventHandlerFunc,
        useCapture
      };
      return JSEvents.registerOrRemoveHandler(eventHandler);
    };
  
  function _emscripten_set_gamepadconnected_callback_on_thread(userData, useCapture, callbackfunc, targetThread) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(39, 0, 1, userData, useCapture, callbackfunc, targetThread);
  
    userData = bigintToI53Checked(userData);
    callbackfunc = bigintToI53Checked(callbackfunc);
    targetThread = bigintToI53Checked(targetThread);
  
  
      if (_emscripten_sample_gamepad_data()) return EMSCRIPTEN_RESULT_NOT_SUPPORTED;
      return registerGamepadEventCallback(EMSCRIPTEN_EVENT_TARGET_WINDOW, userData, useCapture, callbackfunc, EMSCRIPTEN_EVENT_GAMEPADCONNECTED, 'gamepadconnected', targetThread);
    ;
  
  }
  
  const EMSCRIPTEN_EVENT_GAMEPADDISCONNECTED = 27;
  
  function _emscripten_set_gamepaddisconnected_callback_on_thread(userData, useCapture, callbackfunc, targetThread) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(40, 0, 1, userData, useCapture, callbackfunc, targetThread);
  
    userData = bigintToI53Checked(userData);
    callbackfunc = bigintToI53Checked(callbackfunc);
    targetThread = bigintToI53Checked(targetThread);
  
  
      if (_emscripten_sample_gamepad_data()) return EMSCRIPTEN_RESULT_NOT_SUPPORTED;
      return registerGamepadEventCallback(EMSCRIPTEN_EVENT_TARGET_WINDOW, userData, useCapture, callbackfunc, EMSCRIPTEN_EVENT_GAMEPADDISCONNECTED, 'gamepaddisconnected', targetThread);
    ;
  
  }
  
  const EMSCRIPTEN_EVENT_KEYDOWN = 2;
  const EM_HTML5_SHORT_STRING_LEN_BYTES = 32;
  var registerKeyEventCallback = (target, userData, useCapture, callbackfunc, eventTypeId, eventTypeString, targetThread) => {
      targetThread = JSEvents.getTargetThreadForEventCallback(targetThread);
      const eventSize = 160;
      JSEvents.keyEvent ||= _malloc(eventSize);
  
      var keyEventHandlerFunc = (e) => {
        assert(e);
  
        var keyEventData = JSEvents.keyEvent;
        HEAPF64[((keyEventData)/8)] = e.timeStamp;
  
        var idx = ((keyEventData)/4);
  
        HEAP32[idx + 2] = e.location;
        HEAP8[keyEventData + 12] = e.ctrlKey;
        HEAP8[keyEventData + 13] = e.shiftKey;
        HEAP8[keyEventData + 14] = e.altKey;
        HEAP8[keyEventData + 15] = e.metaKey;
        HEAP8[keyEventData + 16] = e.repeat;
        HEAP32[idx + 5] = e.charCode;
        HEAP32[idx + 6] = e.keyCode;
        HEAP32[idx + 7] = e.which;
        stringToUTF8(e.key ?? '', keyEventData + 32, EM_HTML5_SHORT_STRING_LEN_BYTES);
        stringToUTF8(e.code ?? '', keyEventData + 64, EM_HTML5_SHORT_STRING_LEN_BYTES);
        stringToUTF8(e.char ?? '', keyEventData + 96, EM_HTML5_SHORT_STRING_LEN_BYTES);
        stringToUTF8(e.locale ?? '', keyEventData + 128, EM_HTML5_SHORT_STRING_LEN_BYTES);
  
        if (targetThread) __emscripten_run_callback_on_thread(targetThread, callbackfunc, eventTypeId, keyEventData, eventSize, userData);
        else
        if (((a1, a2, a3) => getWasmTableEntry(callbackfunc).call(null, a1, BigInt(a2), BigInt(a3)))(eventTypeId, keyEventData, userData)) e.preventDefault();
      };
  
      var eventHandler = {
        target: findEventTarget(target),
        eventTypeString,
        eventTypeId,
        userData,
        callbackfunc,
        handlerFunc: keyEventHandlerFunc,
        useCapture
      };
      return JSEvents.registerOrRemoveHandler(eventHandler);
    };
  
  function _emscripten_set_keydown_callback_on_thread(target, userData, useCapture, callbackfunc, targetThread) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(41, 0, 1, target, userData, useCapture, callbackfunc, targetThread);
  
    target = bigintToI53Checked(target);
    userData = bigintToI53Checked(userData);
    callbackfunc = bigintToI53Checked(callbackfunc);
    targetThread = bigintToI53Checked(targetThread);
  
  return registerKeyEventCallback(target, userData, useCapture, callbackfunc, EMSCRIPTEN_EVENT_KEYDOWN, 'keydown', targetThread);
  
  }
  
  const EMSCRIPTEN_EVENT_KEYPRESS = 1;
  
  function _emscripten_set_keypress_callback_on_thread(target, userData, useCapture, callbackfunc, targetThread) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(42, 0, 1, target, userData, useCapture, callbackfunc, targetThread);
  
    target = bigintToI53Checked(target);
    userData = bigintToI53Checked(userData);
    callbackfunc = bigintToI53Checked(callbackfunc);
    targetThread = bigintToI53Checked(targetThread);
  
  return registerKeyEventCallback(target, userData, useCapture, callbackfunc, EMSCRIPTEN_EVENT_KEYPRESS, 'keypress', targetThread);
  
  }
  
  const EMSCRIPTEN_EVENT_KEYUP = 3;
  
  function _emscripten_set_keyup_callback_on_thread(target, userData, useCapture, callbackfunc, targetThread) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(43, 0, 1, target, userData, useCapture, callbackfunc, targetThread);
  
    target = bigintToI53Checked(target);
    userData = bigintToI53Checked(userData);
    callbackfunc = bigintToI53Checked(callbackfunc);
    targetThread = bigintToI53Checked(targetThread);
  
  return registerKeyEventCallback(target, userData, useCapture, callbackfunc, EMSCRIPTEN_EVENT_KEYUP, 'keyup', targetThread);
  
  }
  

  const EMSCRIPTEN_EVENT_ORIENTATIONCHANGE = 18;
  const EMSCRIPTEN_ORIENTATION_UNSUPPORTED = 0;
  var screenOrientation = () => window.screen?.orientation;
  var fillOrientationChangeEventData = (eventStruct) => {
      // OrientationType enum
      var orientationsType1 = ['portrait-primary', 'portrait-secondary', 'landscape-primary', 'landscape-secondary'];
      // alternative selection from OrientationLockType enum
      var orientationsType2 = ['portrait',         'portrait',           'landscape',         'landscape'];
  
      var orientationIndex = EMSCRIPTEN_ORIENTATION_UNSUPPORTED;
      var orientationAngle = 0;
      var screenOrientObj  = screenOrientation();
      if (screenOrientObj) {
        orientationIndex = orientationsType1.indexOf(screenOrientObj.type);
        if (orientationIndex < 0) {
          orientationIndex = orientationsType2.indexOf(screenOrientObj.type);
        }
        if (orientationIndex >= 0) {
          orientationIndex = 1 << orientationIndex;
        }
        orientationAngle = screenOrientObj.angle;
      }
  
      HEAP32[((eventStruct)/4)] = orientationIndex;
      HEAP32[(((eventStruct)+(4))/4)] = orientationAngle;
    };
  var registerOrientationChangeEventCallback = (target, userData, useCapture, callbackfunc, eventTypeId, eventTypeString, targetThread) => {
      targetThread = JSEvents.getTargetThreadForEventCallback(targetThread);
      const eventSize = 8;
      JSEvents.orientationChangeEvent ||= _malloc(eventSize);
  
      var orientationChangeEventHandlerFunc = (e) => {
        var orientationChangeEvent = JSEvents.orientationChangeEvent;
        fillOrientationChangeEventData(orientationChangeEvent);
  
        if (targetThread) __emscripten_run_callback_on_thread(targetThread, callbackfunc, eventTypeId, orientationChangeEvent, eventSize, userData);
        else
        if (((a1, a2, a3) => getWasmTableEntry(callbackfunc).call(null, a1, BigInt(a2), BigInt(a3)))(eventTypeId, orientationChangeEvent, userData)) e.preventDefault();
      };
  
      var eventHandler = {
        target,
        eventTypeString,
        eventTypeId,
        userData,
        callbackfunc,
        handlerFunc: orientationChangeEventHandlerFunc,
        useCapture
      };
      return JSEvents.registerOrRemoveHandler(eventHandler);
    };
  
  function _emscripten_set_orientationchange_callback_on_thread(userData, useCapture, callbackfunc, targetThread) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(44, 0, 1, userData, useCapture, callbackfunc, targetThread);
  
    userData = bigintToI53Checked(userData);
    callbackfunc = bigintToI53Checked(callbackfunc);
    targetThread = bigintToI53Checked(targetThread);
  
  
      if (!window.screen?.orientation) return EMSCRIPTEN_RESULT_NOT_SUPPORTED;
      return registerOrientationChangeEventCallback(screen.orientation, userData, useCapture, callbackfunc, EMSCRIPTEN_EVENT_ORIENTATIONCHANGE, 'change', targetThread);
    ;
  
  }
  
  const EMSCRIPTEN_EVENT_POINTERLOCKCHANGE = 20;
  var fillPointerlockChangeEventData = (eventStruct) => {
      var pointerLockElement = document.pointerLockElement;
      var isPointerlocked = !!pointerLockElement;
      // Assigning a boolean to HEAP32 with expected type coercion.
      /** @suppress{checkTypes} */
      HEAP8[eventStruct] = isPointerlocked;
      var nodeName = JSEvents.getNodeNameForTarget(pointerLockElement);
      var id = pointerLockElement?.id ?? '';
      stringToUTF8(nodeName, eventStruct + 1, EM_HTML5_LONG_STRING_LEN_BYTES);
      stringToUTF8(id, eventStruct + 129, EM_HTML5_LONG_STRING_LEN_BYTES);
    };
  var registerPointerlockChangeEventCallback = (target, userData, useCapture, callbackfunc, eventTypeId, eventTypeString, targetThread) => {
      targetThread = JSEvents.getTargetThreadForEventCallback(targetThread);
      const eventSize = 257;
      JSEvents.pointerlockChangeEvent ||= _malloc(eventSize);
  
      var pointerlockChangeEventHandlerFunc = (e) => {
        var pointerlockChangeEvent = JSEvents.pointerlockChangeEvent;
        fillPointerlockChangeEventData(pointerlockChangeEvent);
  
        if (targetThread) __emscripten_run_callback_on_thread(targetThread, callbackfunc, eventTypeId, pointerlockChangeEvent, eventSize, userData);
        else
        if (((a1, a2, a3) => getWasmTableEntry(callbackfunc).call(null, a1, BigInt(a2), BigInt(a3)))(eventTypeId, pointerlockChangeEvent, userData)) e.preventDefault();
      };
  
      var eventHandler = {
        target,
        eventTypeString,
        eventTypeId,
        userData,
        callbackfunc,
        handlerFunc: pointerlockChangeEventHandlerFunc,
        useCapture
      };
      return JSEvents.registerOrRemoveHandler(eventHandler);
    };
  
  function _emscripten_set_pointerlockchange_callback_on_thread(target, userData, useCapture, callbackfunc, targetThread) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(45, 0, 1, target, userData, useCapture, callbackfunc, targetThread);
  
    target = bigintToI53Checked(target);
    userData = bigintToI53Checked(userData);
    callbackfunc = bigintToI53Checked(callbackfunc);
    targetThread = bigintToI53Checked(targetThread);
  
  
      if (!document.body?.requestPointerLock) {
        return EMSCRIPTEN_RESULT_NOT_SUPPORTED;
      }
  
      target = findEventTarget(target);
      if (!target) return EMSCRIPTEN_RESULT_UNKNOWN_TARGET;
      return registerPointerlockChangeEventCallback(target, userData, useCapture, callbackfunc, EMSCRIPTEN_EVENT_POINTERLOCKCHANGE, 'pointerlockchange', targetThread);
    ;
  
  }
  
  const EMSCRIPTEN_EVENT_RESIZE = 10;
  var registerUiEventCallback = (target, userData, useCapture, callbackfunc, eventTypeId, eventTypeString, targetThread) => {
      targetThread = JSEvents.getTargetThreadForEventCallback(targetThread);
      const eventSize = 36;
      JSEvents.uiEvent ||= _malloc(eventSize);
  
      target = findEventTarget(target);
  
      var uiEventHandlerFunc = (e) => {
        if (e.target != target) {
          // Never take ui events such as scroll via a 'bubbled' route, but always from the direct element that
          // was targeted. Otherwise e.g. if app logs a message in response to a page scroll, the Emscripten log
          // message box could cause to scroll, generating a new (bubbled) scroll message, causing a new log print,
          // causing a new scroll, etc..
          return;
        }
  
        // Take document.body to a variable, Closure compiler does not outline access to it on its own.
        var b = document.body;
        if (!b) {
          // During a page unload 'body' can be null, with "Cannot read property 'clientWidth' of null" being thrown
          return;
        }
        var uiEvent = JSEvents.uiEvent;
        HEAP32[((uiEvent)/4)] = 0; // always zero for resize and scroll
        HEAP32[(((uiEvent)+(4))/4)] = b.clientWidth;
        HEAP32[(((uiEvent)+(8))/4)] = b.clientHeight;
        HEAP32[(((uiEvent)+(12))/4)] = innerWidth;
        HEAP32[(((uiEvent)+(16))/4)] = innerHeight;
        HEAP32[(((uiEvent)+(20))/4)] = outerWidth;
        HEAP32[(((uiEvent)+(24))/4)] = outerHeight;
        HEAP32[(((uiEvent)+(28))/4)] = pageXOffset | 0; // scroll offsets are float
        HEAP32[(((uiEvent)+(32))/4)] = pageYOffset | 0;
        if (targetThread) __emscripten_run_callback_on_thread(targetThread, callbackfunc, eventTypeId, uiEvent, eventSize, userData);
        else
        if (((a1, a2, a3) => getWasmTableEntry(callbackfunc).call(null, a1, BigInt(a2), BigInt(a3)))(eventTypeId, uiEvent, userData)) e.preventDefault();
      };
  
      var eventHandler = {
        target,
        eventTypeString,
        eventTypeId,
        userData,
        callbackfunc,
        handlerFunc: uiEventHandlerFunc,
        useCapture
      };
      return JSEvents.registerOrRemoveHandler(eventHandler);
    };
  
  function _emscripten_set_resize_callback_on_thread(target, userData, useCapture, callbackfunc, targetThread) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(46, 0, 1, target, userData, useCapture, callbackfunc, targetThread);
  
    target = bigintToI53Checked(target);
    userData = bigintToI53Checked(userData);
    callbackfunc = bigintToI53Checked(callbackfunc);
    targetThread = bigintToI53Checked(targetThread);
  
  return registerUiEventCallback(target, userData, useCapture, callbackfunc, EMSCRIPTEN_EVENT_RESIZE, 'resize', targetThread);
  
  }
  
  const EMSCRIPTEN_EVENT_VISIBILITYCHANGE = 21;
  var fillVisibilityChangeEventData = (eventStruct) => {
      var visibilityStates = [ 'hidden', 'visible', 'prerender', 'unloaded' ];
      var visibilityState = visibilityStates.indexOf(document.visibilityState);
  
      // Assigning a boolean to HEAP32 with expected type coercion.
      /** @suppress{checkTypes} */
      HEAP8[eventStruct] = document.hidden;
      HEAP32[(((eventStruct)+(4))/4)] = visibilityState;
    };
  var registerVisibilityChangeEventCallback = (target, userData, useCapture, callbackfunc, eventTypeId, eventTypeString, targetThread) => {
      targetThread = JSEvents.getTargetThreadForEventCallback(targetThread);
      const eventSize = 8;
      JSEvents.visibilityChangeEvent ||= _malloc(eventSize);
  
      var visibilityChangeEventHandlerFunc = (e) => {
        var visibilityChangeEvent = JSEvents.visibilityChangeEvent;
        fillVisibilityChangeEventData(visibilityChangeEvent);
  
        if (targetThread) __emscripten_run_callback_on_thread(targetThread, callbackfunc, eventTypeId, visibilityChangeEvent, eventSize, userData);
        else
        if (((a1, a2, a3) => getWasmTableEntry(callbackfunc).call(null, a1, BigInt(a2), BigInt(a3)))(eventTypeId, visibilityChangeEvent, userData)) e.preventDefault();
      };
  
      var eventHandler = {
        target,
        eventTypeString,
        eventTypeId,
        userData,
        callbackfunc,
        handlerFunc: visibilityChangeEventHandlerFunc,
        useCapture
      };
      return JSEvents.registerOrRemoveHandler(eventHandler);
    };
  
  function _emscripten_set_visibilitychange_callback_on_thread(userData, useCapture, callbackfunc, targetThread) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(47, 0, 1, userData, useCapture, callbackfunc, targetThread);
  
    userData = bigintToI53Checked(userData);
    callbackfunc = bigintToI53Checked(callbackfunc);
    targetThread = bigintToI53Checked(targetThread);
  
  
    if (!specialHTMLTargets[EMSCRIPTEN_EVENT_TARGET_DOCUMENT]) {
      return EMSCRIPTEN_RESULT_UNKNOWN_TARGET;
    }
      return registerVisibilityChangeEventCallback(specialHTMLTargets[EMSCRIPTEN_EVENT_TARGET_DOCUMENT], userData, useCapture, callbackfunc, EMSCRIPTEN_EVENT_VISIBILITYCHANGE, 'visibilitychange', targetThread);
    ;
  
  }
  
  const EMSCRIPTEN_EVENT_WHEEL = 9;
  var fillMouseEventData = (eventStruct, e, target) => {
      assert(eventStruct % 4 == 0);
      HEAPF64[((eventStruct)/8)] = e.timeStamp;
      var idx = ((eventStruct)/4);
      HEAP32[idx + 2] = e.screenX;
      HEAP32[idx + 3] = e.screenY;
      HEAP32[idx + 4] = e.clientX;
      HEAP32[idx + 5] = e.clientY;
      HEAP8[eventStruct + 24] = e.ctrlKey;
      HEAP8[eventStruct + 25] = e.shiftKey;
      HEAP8[eventStruct + 26] = e.altKey;
      HEAP8[eventStruct + 27] = e.metaKey;
      HEAP16[idx*2 + 14] = e.button;
      HEAP16[idx*2 + 15] = e.buttons;
      HEAP32[idx + 8] = e.movementX;
      HEAP32[idx + 9] = e.movementY;
  
      // Note: rect contains doubles (truncated to placate SAFE_HEAP, which is the
      // same behaviour when writing to HEAP32 anyway)
      var rect = getBoundingClientRect(target);
      HEAP32[idx + 10] = e.clientX - (rect.left | 0);
      HEAP32[idx + 11] = e.clientY - (rect.top  | 0);
    };
  var registerWheelEventCallback = (target, userData, useCapture, callbackfunc, eventTypeId, eventTypeString, targetThread) => {
      targetThread = JSEvents.getTargetThreadForEventCallback(targetThread);
      const eventSize = 96;
      JSEvents.wheelEvent ||= _malloc(eventSize)
  
      // The DOM Level 3 events spec event 'wheel'
      var wheelHandlerFunc = (e) => {
        var wheelEvent = JSEvents.wheelEvent;
        fillMouseEventData(wheelEvent, e, target);
        HEAPF64[(((wheelEvent)+(64))/8)] = e["deltaX"];
        HEAPF64[(((wheelEvent)+(72))/8)] = e["deltaY"];
        HEAPF64[(((wheelEvent)+(80))/8)] = e["deltaZ"];
        HEAP32[(((wheelEvent)+(88))/4)] = e["deltaMode"];
        if (targetThread) __emscripten_run_callback_on_thread(targetThread, callbackfunc, eventTypeId, wheelEvent, eventSize, userData);
        else
        if (((a1, a2, a3) => getWasmTableEntry(callbackfunc).call(null, a1, BigInt(a2), BigInt(a3)))(eventTypeId, wheelEvent, userData)) e.preventDefault();
      };
  
      var eventHandler = {
        target,
        allowsDeferredCalls: true,
        eventTypeString,
        eventTypeId,
        userData,
        callbackfunc,
        handlerFunc: wheelHandlerFunc,
        useCapture
      };
      return JSEvents.registerOrRemoveHandler(eventHandler);
    };
  
  function _emscripten_set_wheel_callback_on_thread(target, userData, useCapture, callbackfunc, targetThread) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(48, 0, 1, target, userData, useCapture, callbackfunc, targetThread);
  
    target = bigintToI53Checked(target);
    userData = bigintToI53Checked(userData);
    callbackfunc = bigintToI53Checked(callbackfunc);
    targetThread = bigintToI53Checked(targetThread);
  
  
      target = findEventTarget(target);
      if (!target) return EMSCRIPTEN_RESULT_UNKNOWN_TARGET;
      if (typeof target.onwheel !== 'undefined') {
        return registerWheelEventCallback(target, userData, useCapture, callbackfunc, EMSCRIPTEN_EVENT_WHEEL, 'wheel', targetThread);
      } else {
        return EMSCRIPTEN_RESULT_NOT_SUPPORTED;
      }
    ;
  
  }
  
  
  function _emscripten_set_window_title(title) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(49, 0, 1, title);
  
    title = bigintToI53Checked(title);
  
  return document.title = UTF8ToString(title);
  
  }
  
  function _emscripten_sleep(ms) {
    let innerFunc =  () => new Promise((resolve) => setTimeout(resolve, ms));
    return Asyncify.handleAsync(innerFunc);
  }
  
  _emscripten_sleep.isAsync = true;
  var webglPowerPreferences = ["default","low-power","high-performance"];
  function __emscripten_webgl_do_create_context(target, attributes) {
    target = bigintToI53Checked(target);
    attributes = bigintToI53Checked(attributes);
  
  var ret = (() => { 
      assert(attributes);
      var attr32 = ((attributes)/4);
      var powerPreference = HEAP32[attr32 + (8>>2)];
      var contextAttributes = {
        'alpha': !!HEAP8[attributes + 0],
        'depth': !!HEAP8[attributes + 1],
        'stencil': !!HEAP8[attributes + 2],
        'antialias': !!HEAP8[attributes + 3],
        'premultipliedAlpha': !!HEAP8[attributes + 4],
        'preserveDrawingBuffer': !!HEAP8[attributes + 5],
        'powerPreference': webglPowerPreferences[powerPreference],
        'failIfMajorPerformanceCaveat': !!HEAP8[attributes + 12],
        'desynchronized': !!HEAP8[attributes + 33],
        // The following are not predefined WebGL context attributes in the WebGL specification, so the property names can be minified by Closure.
        majorVersion: HEAP32[attr32 + (16>>2)],
        minorVersion: HEAP32[attr32 + (20>>2)],
        enableExtensionsByDefault: HEAP8[attributes + 24],
        explicitSwapControl: HEAP8[attributes + 25],
        proxyContextToMainThread: HEAP32[attr32 + (28>>2)],
        renderViaOffscreenBackBuffer: HEAP8[attributes + 32]
      };
  
      //  TODO: Make these into hard errors at some point in the future
      if (contextAttributes.majorVersion !== 1 && contextAttributes.majorVersion !== 2) {
        err(`Invalid WebGL version requested: ${contextAttributes.majorVersion}`);
      }
      if (contextAttributes.majorVersion !== 2) {
        err('WebGL 1 requested but only WebGL 2 is supported (MIN_WEBGL_VERSION is 2)');
      }
  
      var canvas = findCanvasEventTarget(target);
  
      if (!canvas) {
        return 0;
      }
  
      if (contextAttributes.explicitSwapControl) {
        return 0;
      }
  
      var contextHandle = GL.createContext(canvas, contextAttributes);
      return contextHandle;
     })();
  return BigInt(ret);
  }
  function __emscripten_webgl_do_destroy_context(contextHandle) {
    contextHandle = bigintToI53Checked(contextHandle);
  
  
      if (GL.currentContext == contextHandle) GL.currentContext = 0;
      GL.deleteContext(contextHandle);
    ;
  }
  function _emscripten_webgl_make_context_current(contextHandle) {
    contextHandle = bigintToI53Checked(contextHandle);
  
  
      var success = GL.makeContextCurrent(contextHandle);
      return success ? EMSCRIPTEN_RESULT_SUCCESS : EMSCRIPTEN_RESULT_INVALID_PARAM;
    ;
  }
  var ENV = {
  };
  var getExecutableName = () => thisProgram;
  var getEnvStrings = () => {
      if (!getEnvStrings.strings) {
        // Default values.
        var lang = (globalThis.navigator?.language ?? 'C').replace('-', '_') + '.UTF-8';
        var env = {
          'USER': 'web_user',
          'LOGNAME': 'web_user',
          'PATH': '/',
          'PWD': '/',
          'HOME': '/home/web_user',
          'LANG': lang,
          '_': getExecutableName()
        };
        // Apply the user-provided values, if any.
        for (var x in ENV) {
          // x is a key in ENV; if ENV[x] is undefined, that means it was
          // explicitly set to be so. We allow user code to do that to
          // force variables with default values to remain unset.
          if (ENV[x] === undefined) delete env[x];
          else env[x] = ENV[x];
        }
        var strings = [];
        for (var x in env) {
          strings.push(`${x}=${env[x]}`);
        }
        getEnvStrings.strings = strings;
      }
      return getEnvStrings.strings;
    };
  
  function _environ_get(__environ, environ_buf) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(50, 0, 1, __environ, environ_buf);
  
    __environ = bigintToI53Checked(__environ);
    environ_buf = bigintToI53Checked(environ_buf);
  
  
      var bufSize = 0;
      var envp = 0;
      for (var string of getEnvStrings()) {
        var ptr = environ_buf + bufSize;
        HEAPU64[(((__environ)+(envp))/8)] = BigInt(ptr);
        bufSize += stringToUTF8(string, ptr, Infinity) + 1;
        envp += 8;
      }
      return 0;
    ;
  
  }
  
  
  function _environ_sizes_get(penviron_count, penviron_buf_size) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(51, 0, 1, penviron_count, penviron_buf_size);
  
    penviron_count = bigintToI53Checked(penviron_count);
    penviron_buf_size = bigintToI53Checked(penviron_buf_size);
  
  
      var strings = getEnvStrings();
      HEAPU64[((penviron_count)/8)] = BigInt(strings.length);
      var bufSize = 0;
      for (var string of strings) {
        bufSize += lengthBytesUTF8(string) + 1;
      }
      HEAPU64[((penviron_buf_size)/8)] = BigInt(bufSize);
      return 0;
    ;
  
  }
  

  
  function _fd_close(fd) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(52, 0, 1, fd);
  
  try {
  
      var stream = SYSCALLS.getStreamFromFD(fd);
      FS.close(stream);
      return 0;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
  
  }
  
  const EWOULDBLOCK = 6;
  /** @param {number=} offset */
  var doReadv = (stream, iov, iovcnt, offset) => {
      var ret = 0;
      for (var i = 0; i < iovcnt; i++) {
        var ptr = Number(HEAPU64[((iov)/8)]);
        var len = Number(HEAPU64[(((iov)+(8))/8)]);
        iov += 16;
        try {
          var curr = FS.read(stream, HEAP8, ptr, len, offset);
        } catch (e) {
          // On a non-blocking stream a subsequent read may would-block after we
          // already gathered data. POSIX readv is a single gather-read: return
          // what we have rather than failing the whole call.
          if (ret > 0 && e instanceof FS.ErrnoError &&
              (e.errno == EAGAIN || e.errno == EWOULDBLOCK)) {
            break;
          }
          throw e;
        }
        if (curr < 0) return -1;
        ret += curr;
        if (curr < len) break; // nothing more to read
        if (typeof offset !== 'undefined') {
          offset += curr;
        }
      }
      return ret;
    };
  
  function _fd_pread(fd, iov, iovcnt, offset, pnum) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(53, 0, 1, fd, iov, iovcnt, offset, pnum);
  
    iov = bigintToI53Checked(iov);
    iovcnt = bigintToI53Checked(iovcnt);
    offset = bigintToI53Checked(offset);
    pnum = bigintToI53Checked(pnum);
  
  
  try {
  
      if (isNaN(offset)) return EFBIG;
      var stream = SYSCALLS.getStreamFromFD(fd)
      var num = doReadv(stream, iov, iovcnt, offset);
      HEAPU64[((pnum)/8)] = BigInt(num);
      return 0;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
  ;
  
  }
  
  /** @param {number=} offset */
  var doWritev = (stream, iov, iovcnt, offset) => {
      // Gather all iovecs into one contiguous buffer and issue a single
      // FS.write, matching POSIX writev's single gather-write semantics (as
      // __syscall_sendmsg already does). Per-iovec writes fragment a stream
      // socket send into multiple segments, breaking stream byte semantics.
      if (iovcnt == 1) {
        // Single iovec: write directly from HEAP8, no gather buffer needed.
        return FS.write(stream, HEAP8, Number(HEAPU64[((iov)/8)]), Number(HEAPU64[(((iov)+(8))/8)]), offset);
      }
      var total = 0;
      for (var i = 0, p = iov; i < iovcnt; i++, p += 16) {
        total += Number(HEAPU64[(((p)+(8))/8)]);
      }
      var view = new Uint8Array(total);
      var voff = 0;
      for (var i = 0; i < iovcnt; i++, iov += 16) {
        var ptr = Number(HEAPU64[((iov)/8)]);
        var len = Number(HEAPU64[(((iov)+(8))/8)]);
        view.set(HEAPU8.subarray(ptr, ptr + len), voff);
        voff += len;
      }
      return FS.write(stream, view, 0, total, offset);
    };
  
  function _fd_pwrite(fd, iov, iovcnt, offset, pnum) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(54, 0, 1, fd, iov, iovcnt, offset, pnum);
  
    iov = bigintToI53Checked(iov);
    iovcnt = bigintToI53Checked(iovcnt);
    offset = bigintToI53Checked(offset);
    pnum = bigintToI53Checked(pnum);
  
  
  try {
  
      if (isNaN(offset)) return EFBIG;
      var stream = SYSCALLS.getStreamFromFD(fd)
      var num = doWritev(stream, iov, iovcnt, offset);
      HEAPU64[((pnum)/8)] = BigInt(num);
      return 0;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
  ;
  
  }
  
  
  function _fd_read(fd, iov, iovcnt, pnum) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(55, 0, 1, fd, iov, iovcnt, pnum);
  
    iov = bigintToI53Checked(iov);
    iovcnt = bigintToI53Checked(iovcnt);
    pnum = bigintToI53Checked(pnum);
  
  
  try {
  
      var stream = SYSCALLS.getStreamFromFD(fd);
      var num = doReadv(stream, iov, iovcnt);
      HEAPU64[((pnum)/8)] = BigInt(num);
      return 0;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
  ;
  
  }
  
  
  function _fd_seek(fd, offset, whence, newOffset) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(56, 0, 1, fd, offset, whence, newOffset);
  
    offset = bigintToI53Checked(offset);
    newOffset = bigintToI53Checked(newOffset);
  
  
  try {
  
      if (isNaN(offset)) return EFBIG;
      var stream = SYSCALLS.getStreamFromFD(fd);
      FS.llseek(stream, offset, whence);
      HEAP64[((newOffset)/8)] = BigInt(stream.position);
      if (stream.getdents && !offset && whence === SEEK_SET) stream.getdents = null; // reset readdir state
      return 0;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
  ;
  
  }
  
  
  function _fd_sync(fd) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(57, 0, 2, fd);
  
    let innerFunc =  () => {
  
  try {
  
      var stream = SYSCALLS.getStreamFromFD(fd);
      var rtn = stream.stream_ops?.fsync?.(stream);
      return new Promise((resolve) => {
        var mount = stream.node.mount;
        if (mount?.type.syncfs) {
          mount.type.syncfs(mount, false, (err) => resolve(err ? EIO : 0));
        } else {
          resolve(rtn);
        }
      });
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
  
  };
    return Asyncify.handleAsync(innerFunc);
  
  }
  
  _fd_sync.isAsync = true;
  
  function _fd_write(fd, iov, iovcnt, pnum) {
  if (ENVIRONMENT_IS_PTHREAD)
    return proxyToMainThread(58, 0, 1, fd, iov, iovcnt, pnum);
  
    iov = bigintToI53Checked(iov);
    iovcnt = bigintToI53Checked(iovcnt);
    pnum = bigintToI53Checked(pnum);
  
  
  try {
  
      var stream = SYSCALLS.getStreamFromFD(fd);
      var num = doWritev(stream, iov, iovcnt);
      HEAPU64[((pnum)/8)] = BigInt(num);
      return 0;
    } catch (e) {
    if (typeof FS === 'undefined' || !(e.name === 'ErrnoError')) throw e;
    return e.errno;
  }
  ;
  
  }
  
  function _mew_vfs_count_read(pathPtr, off, len) {
    pathPtr = bigintToI53Checked(pathPtr);
  
  
      if (typeof window === 'undefined') return;
      var v = globalThis.mewVfs;
      if (v && v.countRead) v.countRead(UTF8ToString(pathPtr), Number(off), Number(len));
    ;
  }
  function _mew_vfs_list2(dirPtr, idx, namePtr, cap) {
    dirPtr = bigintToI53Checked(dirPtr);
    namePtr = bigintToI53Checked(namePtr);
  
  
      if (typeof window === 'undefined') return 0;
      var v = globalThis.mewVfs;
      if (!v) return 0;
      return v.list(idx, namePtr, cap, UTF8ToString(dirPtr), stringToUTF8);
    ;
  }
  function _mew_vfs_probe2(op, pathPtr) {
    pathPtr = bigintToI53Checked(pathPtr);
  
  
      var path = UTF8ToString(pathPtr);
      if (typeof window === 'undefined') {
        var w = globalThis.mewVfs;
        if (!w) return -1;
        return op === 0 ? w.existsSync(path) : w.sizeSync(path);
      }
      var v = globalThis.mewVfs;
      if (!v) return -1;
      return op === 0 ? v.exists(path) : v.size(path);
    ;
  }
  function _mew_vfs_read2(pathPtr, off, len, dst) {
    pathPtr = bigintToI53Checked(pathPtr);
    dst = bigintToI53Checked(dst);
  
  
      var path = UTF8ToString(pathPtr);
      if (typeof window === 'undefined') {
        var w = globalThis.mewVfs;
        if (!w) return BigInt(-1);
        return BigInt(w.readSync(path, Number(off), Number(len), dst, HEAPU8));
      }
      var v = globalThis.mewVfs;
      if (!v) return BigInt(-1);
      return v.read(path, Number(off), Number(len), dst, HEAPU8).then(
        function (r) { return BigInt(r); },
        function () { return BigInt(-6); });
    ;
  }
  _mew_vfs_read2.isAsync = true;





  var autoResumeAudioContext = (ctx) => {
      for (var event of ['keydown', 'mousedown', 'touchstart']) {
        for (var element of [document, document.getElementById('canvas')]) {
          element?.addEventListener(event, () => {
            if (ctx.state === 'suspended') ctx.resume();
          }, { 'once': true });
        }
      }
    };
  var dynCall = (sig, ptr, args = [], promising = false) => {
      assert(ptr, `null function pointer in dynCall`);
      // With MEMORY64 we have an additional step to convert `p` arguments to
      // bigint. This is the runtime equivalent of the wrappers we create for wasm
      // exports in `emscripten.py:create_wasm64_wrappers`.
      for (var i = 1; i < sig.length; ++i) {
        if (sig[i] == 'p') args[i-1] = BigInt(args[i-1]);
      }
      assert(getWasmTableEntry(ptr), `missing table entry in dynCall: ${ptr}`);
      var func = getWasmTableEntry(ptr);
      if (promising) {
        func = Asyncify.makeAsyncFunction(func);
      }
      var rtn = func(...args);
  
      function convert(rtn) {
        return sig[0] == 'p' ? Number(rtn) : rtn;
      }
  
      if (promising) {
        return rtn.then(convert);
      }
      return convert(rtn);
    };



  var writeArrayToMemory = (array, buffer) => {
      assert(array.length >= 0, 'writeArrayToMemory array must have a length (should be an array or typed array)')
      HEAP8.set(array, buffer);
    };







  
    /**
   * @param {number} ptr
   * @param {number} value
   * @param {string} type
   */
  function setValue(ptr, value, type = 'i8') {
    if (type.endsWith('*')) type = '*';
    switch (type) {
      case 'i1': HEAP8[ptr] = value; break;
      case 'i8': HEAP8[ptr] = value; break;
      case 'i16': HEAP16[((ptr)/2)] = value; break;
      case 'i32': HEAP32[((ptr)/4)] = value; break;
      case 'i64': HEAP64[((ptr)/8)] = BigInt(value); break;
      case 'float': HEAPF32[((ptr)/4)] = value; break;
      case 'double': HEAPF64[((ptr)/8)] = value; break;
      case '*': HEAPU64[((ptr)/8)] = BigInt(value); break;
      default: abort(`invalid type for setValue: ${type}`);
    }
  }






























  var getCFunc = (ident) => {
      var func = Module['_' + ident]; // closure exported function
      assert(func, `Cannot call unknown function ${ident}, make sure it is exported`);
      return func;
    };
  
    /**
   * @param {string|null=} returnType
   * @param {Array=} argTypes
   * @param {Array=} args
   * @param {Object=} opts
   */
  var ccall = (ident, returnType, argTypes, args, opts) => {
      // For fast lookup of conversion functions
      var toC = {
        'pointer': (p) => BigInt(p),
        'string': (str) => {
          var ret = 0;
          if (str !== null && str !== undefined && str !== 0) { // null string
            ret = stringToUTF8OnStack(str);
          }
          return BigInt(ret);
        },
        'array': (arr) => {
          var ret = stackAlloc(arr.length);
          writeArrayToMemory(arr, ret);
          return BigInt(ret);
        }
      };
  
      function convertReturnValue(ret) {
        if (returnType === 'string') {
          return UTF8ToString(Number(ret));
        }
        if (returnType === 'pointer') return Number(ret);
        if (returnType === 'boolean') return Boolean(ret);
        return ret;
      }
  
      var func = getCFunc(ident);
      var cArgs = [];
      var stack = 0;
      assert(returnType !== 'array', 'return type should not be "array"');
      if (args) {
        for (var i = 0; i < args.length; i++) {
          var converter = toC[argTypes[i]];
          if (converter) {
            if (!stack) stack = stackSave();
            cArgs[i] = converter(args[i]);
          } else {
            cArgs[i] = args[i];
          }
        }
      }
      var ret = func(...cArgs);
      function onDone(ret) {
        if (stack) stackRestore(stack);
        return convertReturnValue(ret);
      }
    var asyncMode = opts?.async;
  
      if (asyncMode) return ret.then(onDone);
  
      ret = onDone(ret);
      return ret;
    };
  
    /**
   * @param {string=} returnType
   * @param {Array=} argTypes
   * @param {Object=} opts
   */
  var cwrap = (ident, returnType, argTypes, opts) => {
      return (...args) => ccall(ident, returnType, argTypes, args, opts);
    };



  var FS_createPath = (...args) => FS.createPath(...args);


  var FS_unlink = (...args) => FS.unlink(...args);
  var FS_createLazyFile = (...args) => FS.createLazyFile(...args);
  var FS_createDevice = (...args) => FS.createDevice(...args);


  var _exit = exitJS;
  var _emscripten_clear_timeout = safeClearTimeout;
  var findCanvasEventTarget = findEventTarget;
  var _emscripten_glBindVertexArrayOES = _emscripten_glBindVertexArray;
  var _emscripten_glDeleteVertexArraysOES = _emscripten_glDeleteVertexArrays;
  var _emscripten_glDrawArraysInstancedANGLE = _emscripten_glDrawArraysInstanced;
  var _emscripten_glDrawArraysInstancedARB = _emscripten_glDrawArraysInstanced;
  var _emscripten_glDrawArraysInstancedEXT = _emscripten_glDrawArraysInstanced;
  var _emscripten_glDrawArraysInstancedNV = _emscripten_glDrawArraysInstanced;
  var _emscripten_glDrawBuffersEXT = _emscripten_glDrawBuffers;
  var _emscripten_glDrawBuffersWEBGL = _emscripten_glDrawBuffers;
  var _emscripten_glDrawElementsInstancedANGLE = _emscripten_glDrawElementsInstanced;
  var _emscripten_glDrawElementsInstancedARB = _emscripten_glDrawElementsInstanced;
  var _emscripten_glDrawElementsInstancedEXT = _emscripten_glDrawElementsInstanced;
  var _emscripten_glDrawElementsInstancedNV = _emscripten_glDrawElementsInstanced;
  var _glDrawElements = _emscripten_glDrawElements;
  var _emscripten_glGenVertexArraysOES = _emscripten_glGenVertexArrays;
  var _emscripten_glGetQueryObjectui64vEXT = _emscripten_glGetQueryObjecti64vEXT;
  var _emscripten_glGetQueryObjectuivEXT = _emscripten_glGetQueryObjectivEXT;
  var _emscripten_glGetVertexAttribIuiv = _emscripten_glGetVertexAttribIiv;
  var _emscripten_glIsVertexArrayOES = _emscripten_glIsVertexArray;
  var _emscripten_glVertexAttribDivisorANGLE = _emscripten_glVertexAttribDivisor;
  var _emscripten_glVertexAttribDivisorARB = _emscripten_glVertexAttribDivisor;
  var _emscripten_glVertexAttribDivisorEXT = _emscripten_glVertexAttribDivisor;
  var _emscripten_glVertexAttribDivisorNV = _emscripten_glVertexAttribDivisor;
  var _emscripten_webgl_create_context = __emscripten_webgl_do_create_context;
  var _emscripten_webgl_destroy_context = __emscripten_webgl_do_destroy_context;
  PThread.init();;
  
  FS.createPreloadedFile = FS_createPreloadedFile;
  FS.preloadFile = FS_preloadFile;
  if (!ENVIRONMENT_IS_PTHREAD) {
    FS.staticInit();
  }
  ;
  safeSetTimeout.pending = new Map(); safeSetTimeout.nextId = 1;;
  
      Module['requestAnimationFrame'] = MainLoop.requestAnimationFrame;
      Module['pauseMainLoop'] = MainLoop.pause;
      Module['resumeMainLoop'] = MainLoop.resume;
      MainLoop.init();;
  for (let i = 0; i < 32; ++i) tempFixedLengthArray.push(new Array(i));;
// End JS library code

// include: postlibrary.js
// This file is included after the automatically-generated JS library code
// but before the wasm module is created.

{
  // With WASM_ESM_INTEGRATION this has to happen at the top level and not
  // delayed until processModuleArgs.
  initMemory();

  // Begin ATMODULES hooks
  if (Module['noExitRuntime']) noExitRuntime = Module['noExitRuntime'];

if (Module['print']) out = Module['print'];
if (Module['printErr']) err = Module['printErr'];
  // End ATMODULES hooks

  checkIncomingModuleAPI();

  if (Module['arguments']) programArgs = Module['arguments'];
  if (Module['thisProgram']) thisProgram = Module['thisProgram'];

  // Assertions on removed incoming Module JS APIs.
  assert(typeof Module['memoryInitializerPrefixURL'] === 'undefined', 'Module.memoryInitializerPrefixURL option was removed, use Module.locateFile instead');
  assert(typeof Module['pthreadMainPrefixURL'] === 'undefined', 'Module.pthreadMainPrefixURL option was removed, use Module.locateFile instead');
  assert(typeof Module['cdInitializerPrefixURL'] === 'undefined', 'Module.cdInitializerPrefixURL option was removed, use Module.locateFile instead');
  assert(typeof Module['filePackagePrefixURL'] === 'undefined', 'Module.filePackagePrefixURL option was removed, use Module.locateFile instead');
  assert(typeof Module['read'] === 'undefined', 'Module.read option was removed');
  assert(typeof Module['readAsync'] === 'undefined', 'Module.readAsync option was removed (modify readAsync in JS)');
  assert(typeof Module['readBinary'] === 'undefined', 'Module.readBinary option was removed (modify readBinary in JS)');
  assert(typeof Module['setWindowTitle'] === 'undefined', 'Module.setWindowTitle option was removed (modify emscripten_set_window_title in JS)');
  assert(typeof Module['TOTAL_MEMORY'] === 'undefined', 'Module.TOTAL_MEMORY has been renamed Module.INITIAL_MEMORY');
  assert(typeof Module['ENVIRONMENT'] === 'undefined', 'Module.ENVIRONMENT has been deprecated. To force the environment, use the ENVIRONMENT compile-time option (for example, -sENVIRONMENT=web or -sENVIRONMENT=node)');
  assert(typeof Module['STACK_SIZE'] === 'undefined', 'STACK_SIZE can no longer be set at runtime.  Use -sSTACK_SIZE at link time')

  var preInit = Module['preInit'];
  if (preInit) {
    if (typeof preInit === 'function') Module['preInit'] = preInit = [preInit];
    // Written as a loop so that preInit functions that themselves add more
    // preInit functions.  Is this actually needed?
    while (preInit.length > 0) {
      preInit.shift()();
    }
  }
  consumedModuleProp('preInit');
}

// Begin runtime exports
  Module['stackSave'] = stackSave;
  Module['stackRestore'] = stackRestore;
  Module['stackAlloc'] = stackAlloc;
  Module['addRunDependency'] = addRunDependency;
  Module['removeRunDependency'] = removeRunDependency;
  Module['cwrap'] = cwrap;
  Module['UTF8ToString'] = UTF8ToString;
  Module['stringToUTF8'] = stringToUTF8;
  Module['FS_preloadFile'] = FS_preloadFile;
  Module['FS_unlink'] = FS_unlink;
  Module['FS_createPath'] = FS_createPath;
  Module['FS_createDevice'] = FS_createDevice;
  Module['FS'] = FS;
  Module['FS_createDataFile'] = FS_createDataFile;
  Module['FS_createLazyFile'] = FS_createLazyFile;
  Module['IDBFS'] = IDBFS;
  var missingLibrarySymbols = [
  'writeI53ToI64Clamped',
  'writeI53ToI64Signaling',
  'writeI53ToU64Clamped',
  'writeI53ToU64Signaling',
  'convertI32PairToI53',
  'convertI32PairToI53Checked',
  'convertU32PairToI53',
  'getTempRet0',
  'setTempRet0',
  'createNamedFunction',
  'growMemory',
  'inetPton4',
  'inetNtop4',
  'inetPton6',
  'inetNtop6',
  'getDynCaller',
  'asmjsMangle',
  'HandleAllocator',
  'addOnInit',
  'addOnPostCtor',
  'addOnPreMain',
  'addOnExit',
  'STACK_SIZE',
  'POINTER_SIZE',
  'ASSERTIONS',
  'convertJsFunctionToWasm',
  'getEmptyTableSlot',
  'updateTableMap',
  'getFunctionAddress',
  'addFunction',
  'removeFunction',
  'getValue',
  'intArrayToString',
  'AsciiToString',
  'stringToAscii',
  'UTF16ToString',
  'stringToUTF16',
  'lengthBytesUTF16',
  'UTF32ToString',
  'stringToUTF32',
  'lengthBytesUTF32',
  'registerMouseEventCallback',
  'fillDeviceOrientationEventData',
  'registerDeviceOrientationEventCallback',
  'fillDeviceMotionEventData',
  'registerDeviceMotionEventCallback',
  'hideEverythingExceptGivenElement',
  'restoreHiddenElements',
  'softFullscreenResizeWebGLRenderTarget',
  'registerPointerlockErrorEventCallback',
  'registerTouchEventCallback',
  'registerBatteryEventCallback',
  'jsStackTrace',
  'getCallstack',
  'convertPCtoSourceLocation',
  'wasiRightsToMuslOFlags',
  'wasiOFlagsToMuslOFlags',
  'setImmediateWrapped',
  'safeRequestAnimationFrame',
  'clearImmediateWrapped',
  'registerPostMainLoop',
  'registerPreMainLoop',
  'getPromise',
  'makePromise',
  'addPromise',
  'idsToPromises',
  'makePromiseCallback',
  'Browser_asyncPrepareDataCounter',
  'arraySum',
  'addDays',
  'getSocketFromFD',
  'getSocketAddress',
  'FS_mkdirTree',
  '_setNetworkCallback',
  'writeGLArray',
  'registerWebGlEventCallback',
  'runAndAbortIfError',
  'writeStringToMemory',
  'writeAsciiToMemory',
  'allocateUTF8',
  'allocateUTF8OnStack',
  'demangle',
  'stackTrace',
  'getNativeTypeSize',
  'proxyToMainThreadPtr',
  'proxyToMainThreadPromise',
];
missingLibrarySymbols.forEach(missingLibrarySymbol)

  var unexportedSymbols = [
  'run',
  'out',
  'err',
  'callMain',
  'abort',
  'wasmExports',
  'writeStackCookie',
  'checkStackCookie',
  'writeI53ToI64',
  'readI53FromI64',
  'readI53FromU64',
  'INT53_MAX',
  'INT53_MIN',
  'bigintToI53Checked',
  'HEAP8',
  'HEAP16',
  'HEAPU16',
  'HEAPF64',
  'HEAP64',
  'ptrToString',
  'zeroMemory',
  'exitJS',
  'getHeapMax',
  'abortOnCannotGrowMemory',
  'ENV',
  'withStackSave',
  'ERRNO_CODES',
  'strError',
  'warnOnce',
  'readEmAsmArgsArray',
  'readEmAsmArgs',
  'runEmAsmFunction',
  'runMainThreadEmAsm',
  'jstoi_q',
  'getExecutableName',
  'autoResumeAudioContext',
  'dynCall',
  'getWasmTableEntry',
  'handleException',
  'keepRuntimeAlive',
  'runtimeKeepalivePush',
  'runtimeKeepalivePop',
  'callUserCallback',
  'maybeExit',
  'asyncLoad',
  'alignMemory',
  'mmapAlloc',
  'wasmTable',
  'wasmMemory',
  'getUniqueRunDependency',
  'noExitRuntime',
  'addOnPreRun',
  'addOnPostRun',
  'STACK_ALIGN',
  'ccall',
  'freeTableIndexes',
  'functionsInTableMap',
  'setValue',
  'PATH',
  'PATH_FS',
  'UTF8Decoder',
  'UTF8ArrayToString',
  'stringToUTF8Array',
  'lengthBytesUTF8',
  'intArrayFromString',
  'UTF16Decoder',
  'stringToNewUTF8',
  'stringToUTF8OnStack',
  'writeArrayToMemory',
  'JSEvents',
  'registerKeyEventCallback',
  'specialHTMLTargets',
  'maybeCStringToJsString',
  'findEventTarget',
  'findCanvasEventTarget',
  'getBoundingClientRect',
  'fillMouseEventData',
  'registerWheelEventCallback',
  'registerUiEventCallback',
  'registerFocusEventCallback',
  'screenOrientation',
  'fillOrientationChangeEventData',
  'registerOrientationChangeEventCallback',
  'fillFullscreenChangeEventData',
  'registerFullscreenChangeEventCallback',
  'callCanvasResizedCallback',
  'JSEvents_requestFullscreen',
  'JSEvents_resizeCanvasForFullscreen',
  'registerRestoreOldStyle',
  'setLetterbox',
  'currentFullscreenStrategy',
  'restoreOldWindowedStyle',
  'doRequestFullscreen',
  'fillPointerlockChangeEventData',
  'registerPointerlockChangeEventCallback',
  'requestPointerLock',
  'fillVisibilityChangeEventData',
  'registerVisibilityChangeEventCallback',
  'fillGamepadEventData',
  'registerGamepadEventCallback',
  'registerBeforeUnloadEventCallback',
  'fillBatteryEventData',
  'setCanvasElementSizeCallingThread',
  'setCanvasElementSizeMainThread',
  'setCanvasElementSize',
  'getCanvasSizeCallingThread',
  'getCanvasSizeMainThread',
  'getCanvasElementSize',
  'UNWIND_CACHE',
  'ExitStatus',
  'getEnvStrings',
  'checkWasiClock',
  'doReadv',
  'doWritev',
  'initRandomFill',
  'randomFill',
  'safeSetTimeout',
  'safeClearTimeout',
  'emSetImmediate',
  'emClearImmediate',
  'promiseMap',
  'getExceptionMessageCommon',
  'getCppExceptionTag',
  'getCppExceptionThrownObjectFromWebAssemblyException',
  'incrementUncaughtExceptionCount',
  'decrementUncaughtExceptionCount',
  'incrementExceptionRefcount',
  'decrementExceptionRefcount',
  'getExceptionMessage',
  'Browser',
  'requestFullscreen',
  'setCanvasSize',
  'createContext',
  'wget',
  'MONTH_DAYS_REGULAR',
  'MONTH_DAYS_LEAP',
  'MONTH_DAYS_REGULAR_CUMULATIVE',
  'MONTH_DAYS_LEAP_CUMULATIVE',
  'isLeapYear',
  'ydayFromDate',
  'SYSCALLS',
  'preloadPlugins',
  'FS_createPreloadedFile',
  'FS_modeStringToFlags',
  'FS_getMode',
  'FS_fileDataToTypedArray',
  'FS_stdin_getChar_buffer',
  'FS_stdin_getChar',
  'FS_readFile',
  'FS_lookupPath',
  'FS_getPath',
  'FS_hashName',
  'FS_hashAddNode',
  'FS_hashRemoveNode',
  'FS_lookupNode',
  'FS_createNode',
  'FS_destroyNode',
  'FS_isRoot',
  'FS_isMountpoint',
  'FS_isFile',
  'FS_isDir',
  'FS_isLink',
  'FS_isChrdev',
  'FS_isBlkdev',
  'FS_isFIFO',
  'FS_isSocket',
  'FS_flagsToPermissionString',
  'FS_nodePermissions',
  'FS_mayLookup',
  'FS_mayCreate',
  'FS_mayDelete',
  'FS_mayOpen',
  'FS_checkOpExists',
  'FS_nextfd',
  'FS_getStreamChecked',
  'FS_getStream',
  'FS_createStream',
  'FS_closeStream',
  'FS_dupStream',
  'FS_doSetAttr',
  'FS_major',
  'FS_minor',
  'FS_makedev',
  'FS_registerDevice',
  'FS_getDevice',
  'FS_getMounts',
  'FS_syncfs',
  'FS_mount',
  'FS_unmount',
  'FS_lookup',
  'FS_mknod',
  'FS_statfs',
  'FS_statfsStream',
  'FS_statfsNode',
  'FS_create',
  'FS_mkdir',
  'FS_mkdev',
  'FS_symlink',
  'FS_link',
  'FS_rename',
  'FS_rmdir',
  'FS_readdir',
  'FS_readlink',
  'FS_stat',
  'FS_fstat',
  'FS_lstat',
  'FS_doChmod',
  'FS_chmod',
  'FS_lchmod',
  'FS_fchmod',
  'FS_doChown',
  'FS_chown',
  'FS_lchown',
  'FS_fchown',
  'FS_doTruncate',
  'FS_truncate',
  'FS_ftruncate',
  'FS_utime',
  'FS_open',
  'FS_close',
  'FS_isClosed',
  'FS_llseek',
  'FS_read',
  'FS_write',
  'FS_mmap',
  'FS_msync',
  'FS_ioctl',
  'FS_writeFile',
  'FS_cwd',
  'FS_chdir',
  'FS_createDefaultDirectories',
  'FS_createDefaultDevices',
  'FS_createSpecialDirectories',
  'FS_createStandardStreams',
  'FS_staticInit',
  'FS_init',
  'FS_quit',
  'FS_analyzePath',
  'FS_createFile',
  'FS_forceLoadFile',
  'MEMFS',
  'TTY',
  'PIPEFS',
  'SOCKFS',
  'tempFixedLengthArray',
  'miniTempWebGLFloatBuffers',
  'miniTempWebGLIntBuffers',
  'heapObjectForWebGLType',
  'toTypedArrayIndex',
  'webgl_enable_WEBGL_multi_draw',
  'webgl_enable_EXT_polygon_offset_clamp',
  'webgl_enable_EXT_clip_control',
  'webgl_enable_WEBGL_polygon_mode',
  'GL',
  'emscriptenWebGLGet',
  'computeUnpackAlignedImageSize',
  'colorChannelsInGlTextureFormat',
  'emscriptenWebGLGetTexPixelData',
  'emscriptenWebGLGetUniform',
  'webglGetProgramUniformLocation',
  'webglGetUniformLocation',
  'webglPrepareUniformLocationsBeforeFirstUse',
  'webglGetLeftBracePos',
  'emscriptenWebGLGetVertexAttrib',
  '__glGetActiveAttribOrUniform',
  'AL',
  'GLUT',
  'EGL',
  'GLEW',
  'IDBStore',
  'Asyncify',
  'Fibers',
  'SDL',
  'SDL_gfx',
  'waitAsyncPolyfilled',
  'emscriptenWebGLGetIndexed',
  'webgl_enable_WEBGL_draw_instanced_base_vertex_base_instance',
  'webgl_enable_WEBGL_multi_draw_instanced_base_vertex_base_instance',
  'print',
  'printErr',
  'jstoi_s',
  'PThread',
  'terminateWorker',
  'cleanupThread',
  'registerTLSInit',
  'spawnThread',
  'exitOnMainThread',
  'proxyToMainThread',
  'proxiedJSCallArgs',
  'invokeEntryPoint',
  'checkMailbox',
];
unexportedSymbols.forEach(unexportedRuntimeSymbol);

  // End runtime exports
  // Begin JS library exports
  // End JS library exports

// end include: postlibrary.js


// proxiedFunctionTable specifies the list of functions that can be called
// either synchronously or asynchronously from other threads in postMessage()d
// or internally queued events. This way a pthread in a Worker can synchronously
// access e.g. the DOM on the main thread.
var proxiedFunctionTable = [
  exitOnMainThread,
  _proc_exit,
  pthreadCreateProxied,
  ___syscall_faccessat,
  ___syscall_fcntl64,
  ___syscall_fdatasync,
  ___syscall_fstat64,
  ___syscall_ftruncate64,
  ___syscall_getcwd,
  ___syscall_getdents64,
  ___syscall_ioctl,
  ___syscall_lstat64,
  ___syscall_mkdirat,
  ___syscall_newfstatat,
  ___syscall_openat,
  ___syscall_renameat,
  ___syscall_rmdir,
  ___syscall_stat64,
  ___syscall_unlinkat,
  __mmap_js,
  _emscripten_exit_fullscreen,
  getCanvasSizeMainThread,
  setCanvasElementSizeMainThread,
  _emscripten_exit_pointerlock,
  _emscripten_get_battery_status,
  _emscripten_get_device_pixel_ratio,
  _emscripten_get_element_css_size,
  _emscripten_get_fullscreen_status,
  _emscripten_get_gamepad_status,
  _emscripten_get_num_gamepads,
  _emscripten_get_screen_size,
  _emscripten_request_fullscreen_strategy,
  _emscripten_request_pointerlock,
  _emscripten_sample_gamepad_data,
  _emscripten_set_beforeunload_callback_on_thread,
  _emscripten_set_blur_callback_on_thread,
  _emscripten_set_element_css_size,
  _emscripten_set_focus_callback_on_thread,
  _emscripten_set_fullscreenchange_callback_on_thread,
  _emscripten_set_gamepadconnected_callback_on_thread,
  _emscripten_set_gamepaddisconnected_callback_on_thread,
  _emscripten_set_keydown_callback_on_thread,
  _emscripten_set_keypress_callback_on_thread,
  _emscripten_set_keyup_callback_on_thread,
  _emscripten_set_orientationchange_callback_on_thread,
  _emscripten_set_pointerlockchange_callback_on_thread,
  _emscripten_set_resize_callback_on_thread,
  _emscripten_set_visibilitychange_callback_on_thread,
  _emscripten_set_wheel_callback_on_thread,
  _emscripten_set_window_title,
  _environ_get,
  _environ_sizes_get,
  _fd_close,
  _fd_pread,
  _fd_pwrite,
  _fd_read,
  _fd_seek,
  _fd_sync,
  _fd_write
];

function checkIncomingModuleAPI() {
  ignoredModuleProp('fetchSettings');
  ignoredModuleProp('logReadFiles');
  ignoredModuleProp('loadSplitModule');
  ignoredModuleProp('onMalloc');
  ignoredModuleProp('onRealloc');
  ignoredModuleProp('onFree');
  ignoredModuleProp('onSbrkGrow');
  ignoredModuleProp('onCOSCacheHit');
  ignoredModuleProp('onCOSCacheMiss');
  ignoredModuleProp('onCOSStore');
  ignoredModuleProp('GL_MAX_TEXTURE_IMAGE_UNITS');
  ignoredModuleProp('SDL_canPlayWithWebAudio');
  ignoredModuleProp('SDL_numSimultaneouslyQueuedBuffers');
  ignoredModuleProp('freePreloadedMediaOnUse');
  ignoredModuleProp('preinitializedWebGLContext');
  ignoredModuleProp('keyboardListeningElement');
  ignoredModuleProp('doNotCaptureKeyboard');
  ignoredModuleProp('extraStackTrace');
  ignoredModuleProp('preloadPlugins');
  ignoredModuleProp('preMainLoop');
  ignoredModuleProp('postMainLoop');
  ignoredModuleProp('forcedAspectRatio');
  ignoredModuleProp('mainScriptUrlOrBlob');
  ignoredModuleProp('onFullScreen');
  ignoredModuleProp('INITIAL_MEMORY');
  /* static-wasmbinary-allowed */
  // wasmBinary is handled by the page (chunked wasm delivery); ignore the unknown-prop check
  // for it, mirroring how stock emscripten links with -sINCOMING_MODULE_JS_API=wasmBinary.
  // (the wasmBinary property itself is optional: main thread only)
  // ignoredModuleProp('wasmBinary');
  /* wasmBinary: accepted from Module (chunked delivery) */
}
var ASM_CONSTS = {
  35506664: ($0) => { var m = UTF8ToString(Number($0)); console.log(m); try { fetch('/__jlog?m=' + encodeURIComponent(m)).catch(function () {}); } catch (e) {} },  
 35506806: () => { return (typeof window !== 'undefined' && window.mewImageReady && window.mewImageReady()) ? 1 : 0; },  
 35506908: () => { return (typeof window !== 'undefined' && window.mewTrace) ? 1 : 0; },  
 35506979: () => { return (typeof window !== 'undefined' && window.mewWatch) ? 1 : 0; },  
 35507050: () => { if (typeof(Module['SDL3']) === 'undefined') { Module['SDL3'] = {}; } var SDL3 = Module['SDL3']; if (typeof(SDL3.JSVarToCPtr) === 'undefined') { SDL3.JSVarToCPtr = function(v) { return BigInt(v); }; } if (typeof(SDL3.CPtrToHeap32Index) === 'undefined') { SDL3.CPtrToHeap32Index = function(ptr) { return Number(ptr) >> 2; }; } },  
 35507379: ($0) => { var str = UTF8ToString($0) + '\n\n' + 'Abort/Retry/Ignore/AlwaysIgnore? [ariA] :'; var reply = window.prompt(str, "i"); if (reply === null) { reply = "i"; } return reply.length === 1 ? reply.charCodeAt(0) : -1; },  
 35507594: () => { Module['SDL3'].camera = {}; },  
 35507626: () => { return (navigator.mediaDevices === undefined) ? 0 : 1; },  
 35507685: ($0, $1, $2, $3, $4) => { const device = $0; const w = $1; const h = $2; const framerate_numerator = $3; const framerate_denominator = $4; const outcome = Module._SDLEmscriptenCameraPermissionOutcome; const iterate = Module._SDLEmscriptenThreadIterate; const constraints = {}; if ((w <= 0) || (h <= 0)) { constraints.video = true; } else { constraints.video = {}; constraints.video.width = w; constraints.video.height = h; } if ((framerate_numerator > 0) && (framerate_denominator > 0)) { var fps = framerate_numerator / framerate_denominator; constraints.video.frameRate = { ideal: fps }; } function grabNextCameraFrame() { const SDL3 = Module['SDL3']; if ((typeof(SDL3) === 'undefined') || (typeof(SDL3.camera) === 'undefined') || (typeof(SDL3.camera.stream) === 'undefined')) { return; } const nextframems = SDL3.camera.next_frame_time; const now = performance.now(); if (now >= nextframems) { iterate(device); while (SDL3.camera.next_frame_time < now) { SDL3.camera.next_frame_time += SDL3.camera.fpsincrms; } } requestAnimationFrame(grabNextCameraFrame); } navigator.mediaDevices.getUserMedia(constraints) .then((stream) => { const settings = stream.getVideoTracks()[0].getSettings(); const actualw = settings.width; const actualh = settings.height; const actualfps = settings.frameRate; console.log("Camera is opened! Actual spec: (" + actualw + "x" + actualh + "), fps=" + actualfps); if (outcome(device, 1, actualw, actualh, actualfps)) { const video = document.createElement("video"); video.width = actualw; video.height = actualh; video.style.display = 'none'; video.srcObject = stream; const canvas = document.createElement("canvas"); canvas.width = actualw; canvas.height = actualh; canvas.style.display = 'none'; const ctx2d = canvas.getContext('2d'); const SDL3 = Module['SDL3']; SDL3.camera.width = actualw; SDL3.camera.height = actualh; SDL3.camera.fps = actualfps; SDL3.camera.fpsincrms = 1000.0 / actualfps; SDL3.camera.stream = stream; SDL3.camera.video = video; SDL3.camera.canvas = canvas; SDL3.camera.ctx2d = ctx2d; SDL3.camera.next_frame_time = performance.now(); video.play(); video.addEventListener('loadedmetadata', () => { grabNextCameraFrame(); }); } }) .catch((err) => { console.error("Tried to open camera but it threw an error! " + err.name + ": " + err.message); outcome(device, 0, 0, 0, 0); }); },  
 35509991: () => { const SDL3 = Module['SDL3']; if ((typeof(SDL3) === 'undefined') || (typeof(SDL3.camera) === 'undefined') || (typeof(SDL3.camera.stream) === 'undefined')) { return; } SDL3.camera.stream.getTracks().forEach(track => track.stop()); SDL3.camera = {}; },  
 35510242: ($0, $1, $2) => { const w = $0; const h = $1; const rgba = $2; const SDL3 = Module['SDL3']; if ((typeof(SDL3) === 'undefined') || (typeof(SDL3.camera) === 'undefined') || (typeof(SDL3.camera.ctx2d) === 'undefined')) { return 0; } SDL3.camera.ctx2d.drawImage(SDL3.camera.video, 0, 0, w, h); const imgrgba = SDL3.camera.ctx2d.getImageData(0, 0, w, h).data; HEAPU8.set(imgrgba, rgba); return 1; },  
 35510620: () => { if (typeof(Module['SDL3']) !== 'undefined') { Module['SDL3'].camera = undefined; } },  
 35510707: () => { Module['SDL3'].dummy_audio = {}; Module['SDL3'].dummy_audio.timers = []; Module['SDL3'].dummy_audio.timers[0] = undefined; Module['SDL3'].dummy_audio.timers[1] = undefined; },  
 35510884: ($0, $1, $2, $3, $4) => { var a = Module['SDL3'].dummy_audio; if (a.timers[$0] !== undefined) { clearInterval(a.timers[$0]); } a.timers[$0] = setInterval(function() { dynCall('vi', $3, [$4]); }, ($1 / $2) * 1000); },  
 35511076: ($0) => { var a = Module['SDL3'].dummy_audio; if (a.timers[$0] !== undefined) { clearInterval(a.timers[$0]); } a.timers[$0] = undefined; },  
 35511207: () => { if (typeof(AudioContext) !== 'undefined') { return true; } else if (typeof(webkitAudioContext) !== 'undefined') { return true; } return false; },  
 35511354: () => { if ((typeof(navigator.mediaDevices) !== 'undefined') && (typeof(navigator.mediaDevices.getUserMedia) !== 'undefined')) { return true; } else if (typeof(navigator.webkitGetUserMedia) !== 'undefined') { return true; } return false; },  
 35511588: () => { var SDL3 = Module['SDL3']; if (typeof(SDL3.audio_playback) === 'undefined') { SDL3.audio_playback = {}; } if (typeof(SDL3.audio_recording) === 'undefined') { SDL3.audio_recording = {}; } if (!SDL3.audioContext) { if (typeof(AudioContext) !== 'undefined') { SDL3.audioContext = new AudioContext(); } else if (typeof(webkitAudioContext) !== 'undefined') { SDL3.audioContext = new webkitAudioContext(); } if (SDL3.audioContext) { if ((typeof navigator.userActivation) === 'undefined') { autoResumeAudioContext(SDL3.audioContext); } } } return (SDL3.audioContext !== undefined); },  
 35512167: () => { return Module['SDL3'].audioContext.sampleRate; },  
 35512218: ($0, $1, $2, $3) => { var SDL3 = Module['SDL3']; var have_microphone = function(stream) { if (SDL3.audio_recording.silenceTimer !== undefined) { clearInterval(SDL3.audio_recording.silenceTimer); SDL3.audio_recording.silenceTimer = undefined; SDL3.audio_recording.silenceBuffer = undefined } SDL3.audio_recording.mediaStreamNode = SDL3.audioContext.createMediaStreamSource(stream); SDL3.audio_recording.scriptProcessorNode = SDL3.audioContext.createScriptProcessor($1, $0, 1); SDL3.audio_recording.scriptProcessorNode.onaudioprocess = function(audioProcessingEvent) { if ((SDL3 === undefined) || (SDL3.audio_recording === undefined)) { return; } audioProcessingEvent.outputBuffer.getChannelData(0).fill(0.0); SDL3.audio_recording.currentRecordingBuffer = audioProcessingEvent.inputBuffer; dynCall('ip', $2, [$3]); }; SDL3.audio_recording.mediaStreamNode.connect(SDL3.audio_recording.scriptProcessorNode); SDL3.audio_recording.scriptProcessorNode.connect(SDL3.audioContext.destination); SDL3.audio_recording.stream = stream; }; var no_microphone = function(error) { }; SDL3.audio_recording.silenceBuffer = SDL3.audioContext.createBuffer($0, $1, SDL3.audioContext.sampleRate); SDL3.audio_recording.silenceBuffer.getChannelData(0).fill(0.0); var silence_callback = function() { SDL3.audio_recording.currentRecordingBuffer = SDL3.audio_recording.silenceBuffer; dynCall('ip', $2, [$3]); }; SDL3.audio_recording.silenceTimer = setInterval(silence_callback, ($1 / SDL3.audioContext.sampleRate) * 1000); if ((navigator.mediaDevices !== undefined) && (navigator.mediaDevices.getUserMedia !== undefined)) { navigator.mediaDevices.getUserMedia({ audio: true, video: false }).then(have_microphone).catch(no_microphone); } else if (navigator.webkitGetUserMedia !== undefined) { navigator.webkitGetUserMedia({ audio: true, video: false }, have_microphone, no_microphone); } },  
 35514059: ($0, $1, $2, $3) => { var SDL3 = Module['SDL3']; SDL3.audio_playback.scriptProcessorNode = SDL3.audioContext['createScriptProcessor']($1, 0, $0); SDL3.audio_playback.scriptProcessorNode['onaudioprocess'] = function (e) { if ((SDL3 === undefined) || (SDL3.audio_playback === undefined)) { return; } if (SDL3.audio_playback.silenceTimer !== undefined) { clearInterval(SDL3.audio_playback.silenceTimer); SDL3.audio_playback.silenceTimer = undefined; SDL3.audio_playback.silenceBuffer = undefined; } SDL3.audio_playback.currentPlaybackBuffer = e['outputBuffer']; dynCall('ip', $2, [$3]); }; SDL3.audio_playback.scriptProcessorNode['connect'](SDL3.audioContext['destination']); if (SDL3.audioContext.state === 'suspended') { SDL3.audio_playback.silenceBuffer = SDL3.audioContext.createBuffer($0, $1, SDL3.audioContext.sampleRate); SDL3.audio_playback.silenceBuffer.getChannelData(0).fill(0.0); var silence_callback = function() { if ((typeof navigator.userActivation) !== 'undefined') { if (navigator.userActivation.hasBeenActive) { SDL3.audioContext.resume(); } } SDL3.audio_playback.currentPlaybackBuffer = SDL3.audio_playback.silenceBuffer; dynCall('ip', $2, [$3]); SDL3.audio_playback.currentPlaybackBuffer = undefined; }; SDL3.audio_playback.silenceTimer = setInterval(silence_callback, ($1 / SDL3.audioContext.sampleRate) * 1000); } },  
 35515375: ($0) => { var SDL3 = Module['SDL3']; if ($0) { if (SDL3.audio_recording.silenceTimer !== undefined) { clearInterval(SDL3.audio_recording.silenceTimer); } if (SDL3.audio_recording.stream !== undefined) { var tracks = SDL3.audio_recording.stream.getAudioTracks(); for (var i = 0; i < tracks.length; i++) { SDL3.audio_recording.stream.removeTrack(tracks[i]); } } if (SDL3.audio_recording.scriptProcessorNode !== undefined) { SDL3.audio_recording.scriptProcessorNode.onaudioprocess = function(audioProcessingEvent) {}; SDL3.audio_recording.scriptProcessorNode.disconnect(); } if (SDL3.audio_recording.mediaStreamNode !== undefined) { SDL3.audio_recording.mediaStreamNode.disconnect(); } SDL3.audio_recording = undefined; } else { if (SDL3.audio_playback.scriptProcessorNode != undefined) { SDL3.audio_playback.scriptProcessorNode.disconnect(); } if (SDL3.audio_playback.silenceTimer !== undefined) { clearInterval(SDL3.audio_playback.silenceTimer); } SDL3.audio_playback = undefined; } if ((SDL3.audioContext !== undefined) && (SDL3.audio_playback === undefined) && (SDL3.audio_recording === undefined)) { SDL3.audioContext.close(); SDL3.audioContext = undefined; } },  
 35516531: ($0, $1) => { var SDL3 = Module['SDL3']; var buf = SDL3.CPtrToHeap32Index(typeof $0 === 'bigint' ? Number($0) : $0); var numChannels = SDL3.audio_playback.currentPlaybackBuffer['numberOfChannels']; for (var c = 0; c < numChannels; ++c) { var channelData = SDL3.audio_playback.currentPlaybackBuffer['getChannelData'](c); if (channelData.length != $1) { throw 'Web Audio playback buffer length mismatch! Destination size: ' + channelData.length + ' samples vs expected ' + $1 + ' samples!'; } for (var j = 0; j < $1; ++j) { channelData[j] = HEAPF32[buf + (j * numChannels + c)]; } } },  
 35517102: ($0, $1) => { var SDL3 = Module['SDL3']; var numChannels = SDL3.audio_recording.currentRecordingBuffer.numberOfChannels; for (var c = 0; c < numChannels; ++c) { var channelData = SDL3.audio_recording.currentRecordingBuffer.getChannelData(c); if (channelData.length != $1) { throw 'Web Audio recording buffer length mismatch! Destination size: ' + channelData.length + ' samples vs expected ' + $1 + ' samples!'; } if (numChannels == 1) { for (var j = 0; j < $1; ++j) { setValue($0 + (j * 4), channelData[j], 'float'); } } else { for (var j = 0; j < $1; ++j) { setValue($0 + (((j * numChannels) + c) * 4), channelData[j], 'float'); } } } },  
 35517729: ($0) => { let gamepads = navigator['getGamepads'](); if (!gamepads) { return 0; } let gamepad = gamepads[$0]; if (!gamepad || !gamepad['vibrationActuator']) { return 0; } return 1; },  
 35517904: ($0, $1, $2) => { let gamepads = navigator['getGamepads'](); if (!gamepads) { return 0; } let gamepad = gamepads[$0]; if (!gamepad || !gamepad['vibrationActuator']) { return 0; } gamepad['vibrationActuator']['playEffect']('dual-rumble', { 'startDelay': 0, 'duration': 3000, 'weakMagnitude': $2 / 0xFFFF, 'strongMagnitude': $1 / 0xFFFF, }); return 1; },  
 35518240: ($0, $1) => { var buf = $0; var buflen = $1; var list = undefined; if (navigator.languages && navigator.languages.length) { list = navigator.languages; } else { var oneOfThese = navigator.userLanguage || navigator.language || navigator.browserLanguage || navigator.systemLanguage; if (oneOfThese !== undefined) { list = [ oneOfThese ]; } } if (list === undefined) { return; } var str = ""; for (var i = 0; i < list.length; i++) { var item = list[i]; if ((str.length + item.length + 1) > buflen) { break; } if (str.length > 0) { str += ","; } str += item; } str = str.replace(/-/g, "_"); if (buflen > str.length) { buflen = str.length; } for (var i = 0; i < buflen; i++) { setValue(buf + i, str.charCodeAt(i), "i8"); } },  
 35518948: ($0) => { window.open(UTF8ToString($0), "_blank") },  
 35518988: ($0, $1, $2, $3) => { var w = $0; var h = $1; var pixels = $2; var canvasId = UTF8ToString($3); var canvas = document.querySelector(canvasId); var SDL3 = Module['SDL3']; if (SDL3.ctxCanvas !== canvas) { SDL3.ctx = Browser.createContext(canvas, false, true); if (!SDL3.ctx) { return false; } SDL3.ctxCanvas = canvas; } if (SDL3.w !== w || SDL3.h !== h || SDL3.imageCtx !== SDL3.ctx) { SDL3.image = SDL3.ctx.createImageData(w, h); SDL3.w = w; SDL3.h = h; SDL3.imageCtx = SDL3.ctx; } var data = SDL3.image.data; var src = pixels / 4; if (SDL3.data32Data !== data) { SDL3.data32 = new Int32Array(data.buffer); SDL3.data32Data = data; } var data32 = SDL3.data32; data32.set(HEAP32.subarray(src, src + data32.length)); SDL3.ctx.putImageData(SDL3.image, 0, 0); return true; },  
 35519737: () => { var SDL3 = Module['SDL3']; SDL3['mouse_x'] = 0; SDL3['mouse_y'] = 0; SDL3['mouse_buttons'] = []; for (var i = 0; i < 5; ++i) { SDL3['mouse_buttons'][i] = false; } document.addEventListener('mousemove', function(e) { var SDL3 = Module['SDL3']; SDL3['mouse_x'] = e.clientX; SDL3['mouse_y'] = e.clientY; }); document.addEventListener('mousedown', function(e) { var SDL3 = Module['SDL3']; if (0 <= e.button && e.button < SDL3['mouse_buttons'].length) { SDL3['mouse_buttons'][e.button] = true; } }); document.addEventListener('mouseup', function(e) { var SDL3 = Module['SDL3']; if (0 <= e.button && e.button < SDL3['mouse_buttons'].length) { SDL3['mouse_buttons'][e.button] = false; } }); },  
 35520425: ($0, $1, $2, $3, $4) => { var w = $0; var h = $1; var hot_x = $2; var hot_y = $3; var pixels = $4; var canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h; var ctx = canvas.getContext("2d"); var image = ctx.createImageData(w, h); var data = image.data; var src = pixels / 4; var data32 = new Int32Array(data.buffer); data32.set(HEAP32.subarray(src, src + data32.length)); ctx.putImageData(image, 0, 0); var url = hot_x === 0 && hot_y === 0 ? "url(" + canvas.toDataURL() + "), auto" : "url(" + canvas.toDataURL() + ") " + hot_x + " " + hot_y + ", auto"; var urlBuf = Number(_SDL_malloc(BigInt(url.length + 1))); stringToUTF8(url, urlBuf, url.length + 1); return urlBuf; },  
 35521083: ($0) => { if (Module['canvas']) { Module['canvas'].style['cursor'] = UTF8ToString($0); } },  
 35521166: () => { if (Module['canvas']) { Module['canvas'].style['cursor'] = 'none'; } },  
 35521235: () => { return Module['SDL3']['mouse_x']; },  
 35521273: () => { return Module['SDL3']['mouse_y']; },  
 35521311: ($0) => { return Module['SDL3']['mouse_buttons'][$0]; },  
 35521359: ($0) => { var data = $0; document.sdlEventHandlerLockKeysCheck = function(event) { if ((event.key != "CapsLock") && (event.key != "NumLock") && (event.key != "ScrollLock")) { _Emscripten_HandleLockKeysCheck(Module['SDL3'].JSVarToCPtr(data), event.getModifierState("CapsLock"), event.getModifierState("NumLock"), event.getModifierState("ScrollLock")); } }; document.addEventListener("keydown", document.sdlEventHandlerLockKeysCheck); },  
 35521786: () => { document.removeEventListener("keydown", document.sdlEventHandlerLockKeysCheck); },  
 35521870: ($0) => { var target = document; if (target) { target.sdlEventHandlerMouseButtonUpGlobal = function(event) { var SDL3 = Module['SDL3']; var d = SDL3.makePointerEventCStruct(0, 0, event); if (d != 0) { _Emscripten_HandleMouseButtonUpGlobal(SDL3.JSVarToCPtr($0), d); _SDL_free(d); } }; target.addEventListener("pointerup", target.sdlEventHandlerMouseButtonUpGlobal); } },  
 35522231: ($0) => { var SDL3 = Module['SDL3']; if (SDL3.makePointerEventCStruct === undefined) { SDL3.makePointerEventCStruct = function(left, top, event) { var ptrtype = 0; if (event.pointerType == "mouse") { ptrtype = 1; } else if (event.pointerType == "touch") { ptrtype = 2; } else if (event.pointerType == "pen") { ptrtype = 3; } else { return 0; } var ptr = _SDL_malloc(BigInt($0)); if (ptr != 0) { var idx = SDL3.CPtrToHeap32Index(ptr); HEAP32[idx++] = ptrtype; HEAP32[idx++] = event.pointerId; HEAP32[idx++] = (typeof(event.button) !== "undefined") ? event.button : -1; HEAP32[idx++] = event.buttons; HEAP32[idx++] = (event.type == "pointerdown") ? 1 : 0; HEAPF32[idx++] = event.movementX; HEAPF32[idx++] = event.movementY; HEAPF32[idx++] = event.clientX - left; HEAPF32[idx++] = event.clientY - top; if (ptrtype == 3) { HEAPF32[idx++] = event.pressure; HEAPF32[idx++] = event.tangentialPressure; HEAPF32[idx++] = event.tiltX; HEAPF32[idx++] = event.tiltY; HEAPF32[idx++] = event.twist; } } return ptr; }; } },  
 35523223: ($0) => { var id = UTF8ToString($0); try { var canvas = document.querySelector(id); if (canvas) { return canvas === document.activeElement; } } catch (e) { } return false; },  
 35523389: () => { return document.hasFocus(); },  
 35523421: () => { var target = document; if (target) { target.removeEventListener("pointerup", target.sdlEventHandlerMouseButtonUpGlobal); target.sdlEventHandlerMouseButtonUpGlobal = undefined; } },  
 35523603: () => { return document.body.clientWidth; },  
 35523641: () => { return document.body.clientHeight; },  
 35523680: () => { return window.innerWidth; },  
 35523710: () => { return window.innerHeight; },  
 35523741: () => { return window.outerWidth; },  
 35523771: () => { return window.outerHeight; },  
 35523802: () => { return window.pageXOffset; },  
 35523833: () => { return window.pageYOffset; },  
 35523864: ($0, $1) => { var target = document.querySelector(UTF8ToString($1)); if (target) { var SDL3 = Module['SDL3']; var data = $0; target.sdlEventHandlerPointerEnter = function(event) { var rect = target.getBoundingClientRect(); var d = SDL3.makePointerEventCStruct(rect.left, rect.top, event); if (d != 0) { _Emscripten_HandlePointerEnter(SDL3.JSVarToCPtr(data), d); _SDL_free(d); } }; target.sdlEventHandlerPointerLeave = function(event) { var rect = target.getBoundingClientRect(); var d = SDL3.makePointerEventCStruct(rect.left, rect.top, event); if (d != 0) { _Emscripten_HandlePointerLeave(SDL3.JSVarToCPtr(data), d); _SDL_free(d); } }; target.sdlEventHandlerPointerGeneric = function(event) { var rect = target.getBoundingClientRect(); var d = SDL3.makePointerEventCStruct(rect.left, rect.top, event); if (d != 0) { _Emscripten_HandlePointerGeneric(SDL3.JSVarToCPtr(data), d); _SDL_free(d); } }; target.style.touchAction = "none"; target.addEventListener("pointerenter", target.sdlEventHandlerPointerEnter); target.addEventListener("pointerleave", target.sdlEventHandlerPointerLeave); target.addEventListener("pointercancel", target.sdlEventHandlerPointerLeave); target.addEventListener("pointerdown", target.sdlEventHandlerPointerGeneric); target.addEventListener("pointermove", target.sdlEventHandlerPointerGeneric); target.addEventListener("pointerup", target.sdlEventHandlerPointerGeneric); } },  
 35525252: ($0, $1, $2) => { var target = document.querySelector(UTF8ToString($1)); if (target) { var data = $0; var SDL3 = Module['SDL3']; var makeDropEventCStruct = function(event) { var ptr = 0; ptr = _SDL_malloc(BigInt($2)); if (ptr != 0) { var idx = Number(ptr) >> 2; var rect = target.getBoundingClientRect(); HEAP32[idx++] = event.clientX - rect.left; HEAP32[idx++] = event.clientY - rect.top; } return ptr; }; SDL3.eventHandlerDropDragover = function(event) { event.preventDefault(); var d = makeDropEventCStruct(event); if (d != 0) { _Emscripten_SendDragEvent(data, d); _SDL_free(d); } }; target.addEventListener("dragover", SDL3.eventHandlerDropDragover); SDL3.drop_count = 0; try { FS.mkdir("/tmp/filedrop"); } catch (e) {} SDL3.eventHandlerDropDrop = function(event) { event.preventDefault(); if (event.dataTransfer.types.includes("text/plain")) { let plain_text = stringToNewUTF8(event.dataTransfer.getData("text/plain")); _Emscripten_SendDragTextEvent(data, plain_text); _Emscripten_force_free(plain_text); } else if (event.dataTransfer.types.includes("Files")) { let files_read = 0; const files_to_read = event.dataTransfer.files.length; for (let i = 0; i < files_to_read; i++) { const file = event.dataTransfer.files.item(i); const file_reader = new FileReader(); file_reader.readAsArrayBuffer(file); file_reader.onload = function(event) { const fs_dropdir = `/tmp/filedrop/${SDL3.drop_count}`; SDL3.drop_count += 1; const fs_filepath = `${fs_dropdir}/${file.name}`; const c_fs_filepath = stringToNewUTF8(fs_filepath); const contents_array8 = new Uint8Array(event.target.result); try { FS.mkdir(fs_dropdir); var stream = FS.open(fs_filepath, "w"); FS.write(stream, contents_array8, 0, contents_array8.length, 0); FS.close(stream); _Emscripten_SendDragFileEvent(data, c_fs_filepath); } catch (e) { } _Emscripten_force_free(c_fs_filepath); onFileRead(); }; file_reader.onerror = function(event) { onFileRead(); }; } function onFileRead() { ++files_read; if (files_read === files_to_read) { _Emscripten_SendDragCompleteEvent(data); } } } _Emscripten_SendDragCompleteEvent(data); }; target.addEventListener("drop", SDL3.eventHandlerDropDrop); SDL3.eventHandlerDropDragend = function(event) { event.preventDefault(); _Emscripten_SendDragCompleteEvent(data); }; target.addEventListener("dragend", SDL3.eventHandlerDropDragend); target.addEventListener("dragleave", SDL3.eventHandlerDropDragend); } },  
 35527619: ($0) => { var target = document.querySelector(UTF8ToString($0)); if (target) { var SDL3 = Module['SDL3']; target.removeEventListener("dragleave", SDL3.eventHandlerDropDragend); target.removeEventListener("dragend", SDL3.eventHandlerDropDragend); target.removeEventListener("drop", SDL3.eventHandlerDropDrop); SDL3.drop_count = undefined; function recursive_remove(dirpath) { FS.readdir(dirpath).forEach((filename) => { const p = `${dirpath}/${filename}`; const p_s = FS.stat(p); if (FS.isFile(p_s.mode)) { FS.unlink(p); } else if (FS.isDir(p)) { recursive_remove(p); } }); FS.rmdir(dirpath); }("/tmp/filedrop"); FS.rmdir("/tmp/filedrop"); target.removeEventListener("dragover", SDL3.eventHandlerDropDragover); SDL3.eventHandlerDropDragover = undefined; SDL3.eventHandlerDropDrop = undefined; SDL3.eventHandlerDropDragend = undefined; } },  
 35528449: ($0) => { var target = document.querySelector(UTF8ToString($0)); if (target) { target.removeEventListener("pointerenter", target.sdlEventHandlerPointerEnter); target.removeEventListener("pointerleave", target.sdlEventHandlerPointerLeave); target.removeEventListener("pointercancel", target.sdlEventHandlerPointerLeave); target.removeEventListener("pointerdown", target.sdlEventHandlerPointerGeneric); target.removeEventListener("pointermove", target.sdlEventHandlerPointerGeneric); target.removeEventListener("pointerup", target.sdlEventHandlerPointerGeneric); target.style.touchAction = ""; target.sdlEventHandlerPointerEnter = undefined; target.sdlEventHandlerPointerLeave = undefined; target.sdlEventHandlerPointerGeneric = undefined; } },  
 35529183: () => { if (!window.matchMedia) { return -1; } if (window.matchMedia('(prefers-color-scheme: light)').matches) { return 0; } if (window.matchMedia('(prefers-color-scheme: dark)').matches) { return 1; } return -1; },  
 35529392: () => { if (typeof(Module['SDL3']) !== 'undefined') { var SDL3 = Module['SDL3']; SDL3.themeChangedMatchMedia.removeEventListener('change', SDL3.eventHandlerThemeChanged); SDL3.themeChangedMatchMedia = undefined; SDL3.eventHandlerThemeChanged = undefined; } },  
 35529645: () => { return window.innerWidth; },  
 35529675: () => { return window.innerHeight; },  
 35529706: ($0) => { Module['requestFullscreen'] = function(lockPointer, resizeCanvas) { _requestFullscreenThroughSDL($0); }; },  
 35529815: ($0, $1) => { var pngData = HEAPU8.buffer instanceof ArrayBuffer ? HEAPU8.subarray($0, $0 + $1) : HEAPU8.slice($0, $0 + $1); var blob = new Blob([pngData], {type: 'image/png'}); var url = URL.createObjectURL(blob); var link = document.querySelector("link[rel~='icon']"); if (!link) { link = document.createElement('link'); link.rel = 'icon'; link.type = 'image/png'; document.head.appendChild(link); } if (link.href && link.href.startsWith('blob:')) { URL.revokeObjectURL(link.href); } link.href = url; },  
 35530308: () => { Module['requestFullscreen'] = function(lockPointer, resizeCanvas) {}; },  
 35530382: () => { return window.innerWidth; },  
 35530412: () => { return window.innerHeight; },  
 35530443: ($0) => { var canvas = document.querySelector(UTF8ToString($0)); canvas.SDL3_original_position = canvas.style.position; canvas.SDL3_original_top = canvas.style.top; canvas.SDL3_original_left = canvas.style.left; var div = document.createElement('div'); div.id = 'SDL3_fill_document_background_elements'; div.SDL3_canvas = canvas; div.SDL3_canvas_parent = canvas.parentNode; div.SDL3_canvas_nextsib = canvas.nextSibling; var children = Array.from(document.body.children); for (var child of children) { div.appendChild(child); } document.body.appendChild(div); div.style.display = 'none'; document.body.appendChild(canvas); canvas.style.position = 'fixed'; canvas.style.top = '0'; canvas.style.left = '0'; },  
 35531141: () => { var div = document.getElementById('SDL3_fill_document_background_elements'); if (div) { if (div.SDL3_canvas_nextsib) { div.SDL3_canvas_parent.insertBefore(div.SDL3_canvas, div.SDL3_canvas_nextsib); } else { div.SDL3_canvas_parent.appendChild(div.SDL3_canvas); } while (div.firstChild) { document.body.insertBefore(div.firstChild, div); } div.SDL3_canvas.style.position = div.SDL3_canvas.SDL3_original_position; div.SDL3_canvas.style.top = div.SDL3_canvas.SDL3_original_top; div.SDL3_canvas.style.left = div.SDL3_canvas.SDL3_original_left; div.remove(); } },  
 35531700: () => { if (window.matchMedia) { var SDL3 = Module['SDL3']; SDL3.eventHandlerThemeChanged = function(event) { _Emscripten_SendSystemThemeChangedEvent(); }; SDL3.themeChangedMatchMedia = window.matchMedia('(prefers-color-scheme: dark)'); SDL3.themeChangedMatchMedia.addEventListener('change', SDL3.eventHandlerThemeChanged); } },  
 35532022: ($0, $1, $2, $3, $4) => { var title = UTF8ToString($0); var message = UTF8ToString($1); var background = UTF8ToString($2); var color = UTF8ToString($3); var id = UTF8ToString($4); var dialog = document.createElement("dialog"); dialog.classList.add("SDL3_messagebox"); dialog.id = id; dialog.style.color = color; dialog.style.backgroundColor = background; document.body.append(dialog); var h1 = document.createElement("h1"); h1.innerText = title; dialog.append(h1); var p = document.createElement("p"); p.innerText = message; dialog.append(p); dialog.showModal(); },  
 35532563: ($0, $1, $2, $3, $4, $5, $6, $7) => { var dialog_id = UTF8ToString($0); var text = UTF8ToString($1); var responseId = $2; var clickOnReturn = $3; var clickOnEscape = $4; var border = UTF8ToString($5); var background = UTF8ToString($6); var hovered = UTF8ToString($7); var dialog = document.getElementById(dialog_id); if (!dialog) { return false; } var button = document.createElement("button"); button.innerText = text; button.style.borderColor = border; button.style.backgroundColor = background; dialog.addEventListener('keydown', function(e) { if (clickOnReturn && e.key === "Enter") { e.preventDefault(); button.click(); } else if (clickOnEscape && e.key === "Escape") { e.preventDefault(); button.click(); } }); dialog.addEventListener('cancel', function(e){ e.preventDefault(); }); button.onmouseenter = function(e){ button.style.backgroundColor = hovered; }; button.onmouseleave = function(e){ button.style.backgroundColor = background; }; button.onclick = function(e) { dialog.close(responseId); }; dialog.append(button); return true; },  
 35533572: ($0) => { var dialog_id = UTF8ToString($0); var dialog = document.getElementById(dialog_id); if (!dialog) { return false; } return dialog.open; },  
 35533710: ($0) => { var dialog_id = UTF8ToString($0); var dialog = document.getElementById(dialog_id); if (!dialog) { return 0; } try { return parseInt(dialog.returnValue); } catch(e) { return 0; } },  
 35533892: ($0, $1) => { alert(UTF8ToString($0) + "\n\n" + UTF8ToString($1)); }
};
function __asyncjs__em_yield_frame() { return Asyncify.handleAsync(async () => { await (window.mewYieldFrame ? window.mewYieldFrame() : new Promise(function (r) { setTimeout(r, 0); })); }); }
__asyncjs__em_yield_frame.sig = 'v';
function em_now_ms() { return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now(); }
function __asyncjs__em_spin_yield() { return Asyncify.handleAsync(async () => { await new Promise(function (r) { setTimeout(r, 0); }); }); }
__asyncjs__em_spin_yield.sig = 'v';
function em_fbdebug() { try { var q = (typeof location !== 'undefined') ? String(location.search || '') : ''; if (q.indexOf('?fbdebug=1') >= 0) return 1; if (q.indexOf('&fbdebug=1') >= 0) return 1; return 0; } catch (e) { return 0; } }
em_fbdebug.sig = 'i';
function mew_js_set_gamedir(s) { const d = UTF8ToString(Number(s)); if (globalThis.mewVfs && globalThis.mewVfs.setGameDir) globalThis.mewVfs.setGameDir(d); if (typeof window !== 'undefined' && window.mewSetGameDir) window.mewSetGameDir(d); }
mew_js_set_gamedir.sig = 'vj';
function SDL_GetEmscriptenJoystickVendor(device_index) { let gamepad = navigator['getGamepads']()[device_index]; let vendor_str = 'Vendor: '; if (gamepad['id']['indexOf'](vendor_str) > 0) { let vendor_str_index = gamepad['id']['indexOf'](vendor_str) + vendor_str['length']; return parseInt(gamepad['id']['substr'](vendor_str_index, 4), 16); } let id_split = gamepad['id']['split']('-'); if (id_split['length'] > 1 && !isNaN(parseInt(id_split[0], 16))) { return parseInt(id_split[0], 16); } return 0; }
SDL_GetEmscriptenJoystickVendor.sig = 'ii';
function SDL_GetEmscriptenJoystickProduct(device_index) { let gamepad = navigator['getGamepads']()[device_index]; let product_str = 'Product: '; if (gamepad['id']['indexOf'](product_str) > 0) { let product_str_index = gamepad['id']['indexOf'](product_str) + product_str['length']; return parseInt(gamepad['id']['substr'](product_str_index, 4), 16); } let id_split = gamepad['id']['split']('-'); if (id_split['length'] > 1 && !isNaN(parseInt(id_split[1], 16))) { return parseInt(id_split[1], 16); } return 0; }
SDL_GetEmscriptenJoystickProduct.sig = 'ii';
function SDL_IsEmscriptenJoystickXInput(device_index) { let gamepad = navigator['getGamepads']()[device_index]; return gamepad['id']['toLowerCase']()['indexOf']('xinput') >= 0; }
SDL_IsEmscriptenJoystickXInput.sig = 'ii';

// Imports from the Wasm binary.
var _fflush = makeInvalidEarlyAccess('_fflush');
var _malloc = makeInvalidEarlyAccess('_malloc');
var _free = makeInvalidEarlyAccess('_free');
var _mew_input = Module['_mew_input'] = makeInvalidEarlyAccess('_mew_input');
var _SDL_malloc = Module['_SDL_malloc'] = makeInvalidEarlyAccess('_SDL_malloc');
var _SDL_calloc = Module['_SDL_calloc'] = makeInvalidEarlyAccess('_SDL_calloc');
var _SDL_free = Module['_SDL_free'] = makeInvalidEarlyAccess('_SDL_free');
var _SDL_realloc = Module['_SDL_realloc'] = makeInvalidEarlyAccess('_SDL_realloc');
var _mew_start = Module['_mew_start'] = makeInvalidEarlyAccess('_mew_start');
var _main = Module['_main'] = makeInvalidEarlyAccess('_main');
var _SDLEmscriptenCameraPermissionOutcome = Module['_SDLEmscriptenCameraPermissionOutcome'] = makeInvalidEarlyAccess('_SDLEmscriptenCameraPermissionOutcome');
var _SDLEmscriptenThreadIterate = Module['_SDLEmscriptenThreadIterate'] = makeInvalidEarlyAccess('_SDLEmscriptenThreadIterate');
var _Emscripten_HandlePointerEnter = Module['_Emscripten_HandlePointerEnter'] = makeInvalidEarlyAccess('_Emscripten_HandlePointerEnter');
var _Emscripten_HandlePointerLeave = Module['_Emscripten_HandlePointerLeave'] = makeInvalidEarlyAccess('_Emscripten_HandlePointerLeave');
var _Emscripten_HandlePointerGeneric = Module['_Emscripten_HandlePointerGeneric'] = makeInvalidEarlyAccess('_Emscripten_HandlePointerGeneric');
var _Emscripten_HandleMouseButtonUpGlobal = Module['_Emscripten_HandleMouseButtonUpGlobal'] = makeInvalidEarlyAccess('_Emscripten_HandleMouseButtonUpGlobal');
var _Emscripten_SendDragEvent = Module['_Emscripten_SendDragEvent'] = makeInvalidEarlyAccess('_Emscripten_SendDragEvent');
var _Emscripten_SendDragCompleteEvent = Module['_Emscripten_SendDragCompleteEvent'] = makeInvalidEarlyAccess('_Emscripten_SendDragCompleteEvent');
var _Emscripten_SendDragTextEvent = Module['_Emscripten_SendDragTextEvent'] = makeInvalidEarlyAccess('_Emscripten_SendDragTextEvent');
var _Emscripten_SendDragFileEvent = Module['_Emscripten_SendDragFileEvent'] = makeInvalidEarlyAccess('_Emscripten_SendDragFileEvent');
var _Emscripten_HandleLockKeysCheck = Module['_Emscripten_HandleLockKeysCheck'] = makeInvalidEarlyAccess('_Emscripten_HandleLockKeysCheck');
var _Emscripten_SendSystemThemeChangedEvent = Module['_Emscripten_SendSystemThemeChangedEvent'] = makeInvalidEarlyAccess('_Emscripten_SendSystemThemeChangedEvent');
var _requestFullscreenThroughSDL = Module['_requestFullscreenThroughSDL'] = makeInvalidEarlyAccess('_requestFullscreenThroughSDL');
var _strerror = makeInvalidEarlyAccess('_strerror');
var _pthread_self = makeInvalidEarlyAccess('_pthread_self');
var _Emscripten_force_free = Module['_Emscripten_force_free'] = makeInvalidEarlyAccess('_Emscripten_force_free');
var __emscripten_tls_init = makeInvalidEarlyAccess('__emscripten_tls_init');
var _emscripten_builtin_memalign = makeInvalidEarlyAccess('_emscripten_builtin_memalign');
var __emscripten_run_callback_on_thread = makeInvalidEarlyAccess('__emscripten_run_callback_on_thread');
var __emscripten_thread_init = makeInvalidEarlyAccess('__emscripten_thread_init');
var ___set_thread_state = makeInvalidEarlyAccess('___set_thread_state');
var __emscripten_thread_crashed = makeInvalidEarlyAccess('__emscripten_thread_crashed');
var _emscripten_stack_get_end = makeInvalidEarlyAccess('_emscripten_stack_get_end');
var _emscripten_stack_get_base = makeInvalidEarlyAccess('_emscripten_stack_get_base');
var __emscripten_run_js_on_main_thread_done = makeInvalidEarlyAccess('__emscripten_run_js_on_main_thread_done');
var __emscripten_run_js_on_main_thread = makeInvalidEarlyAccess('__emscripten_run_js_on_main_thread');
var __emscripten_thread_free_data = makeInvalidEarlyAccess('__emscripten_thread_free_data');
var __emscripten_thread_exit = makeInvalidEarlyAccess('__emscripten_thread_exit');
var __emscripten_check_mailbox = makeInvalidEarlyAccess('__emscripten_check_mailbox');
var ___trap = makeInvalidEarlyAccess('___trap');
var _emscripten_stack_init = makeInvalidEarlyAccess('_emscripten_stack_init');
var _emscripten_stack_set_limits = makeInvalidEarlyAccess('_emscripten_stack_set_limits');
var _emscripten_stack_get_free = makeInvalidEarlyAccess('_emscripten_stack_get_free');
var __emscripten_stack_restore = makeInvalidEarlyAccess('__emscripten_stack_restore');
var __emscripten_stack_alloc = makeInvalidEarlyAccess('__emscripten_stack_alloc');
var _emscripten_stack_get_current = makeInvalidEarlyAccess('_emscripten_stack_get_current');
var ___cxa_decrement_exception_refcount = makeInvalidEarlyAccess('___cxa_decrement_exception_refcount');
var ___cxa_increment_exception_refcount = makeInvalidEarlyAccess('___cxa_increment_exception_refcount');
var ___thrown_object_from_unwind_exception = makeInvalidEarlyAccess('___thrown_object_from_unwind_exception');
var ___get_exception_message = makeInvalidEarlyAccess('___get_exception_message');
var __indirect_function_table = makeInvalidEarlyAccess('__indirect_function_table');
var ___cpp_exception = makeInvalidEarlyAccess('___cpp_exception');
var wasmTable = makeInvalidEarlyAccess('wasmTable');

function assignWasmExports(wasmExports) {
  assert(typeof wasmExports['fflush'] !== 'undefined', 'missing Wasm export: fflush');
  assert(typeof wasmExports['malloc'] !== 'undefined', 'missing Wasm export: malloc');
  assert(typeof wasmExports['free'] !== 'undefined', 'missing Wasm export: free');
  assert(typeof wasmExports['mew_input'] !== 'undefined', 'missing Wasm export: mew_input');
  assert(typeof wasmExports['SDL_malloc'] !== 'undefined', 'missing Wasm export: SDL_malloc');
  assert(typeof wasmExports['SDL_calloc'] !== 'undefined', 'missing Wasm export: SDL_calloc');
  assert(typeof wasmExports['SDL_free'] !== 'undefined', 'missing Wasm export: SDL_free');
  assert(typeof wasmExports['SDL_realloc'] !== 'undefined', 'missing Wasm export: SDL_realloc');
  assert(typeof wasmExports['mew_start'] !== 'undefined', 'missing Wasm export: mew_start');
  assert(typeof wasmExports['__main_argc_argv'] !== 'undefined', 'missing Wasm export: __main_argc_argv');
  assert(typeof wasmExports['SDLEmscriptenCameraPermissionOutcome'] !== 'undefined', 'missing Wasm export: SDLEmscriptenCameraPermissionOutcome');
  assert(typeof wasmExports['SDLEmscriptenThreadIterate'] !== 'undefined', 'missing Wasm export: SDLEmscriptenThreadIterate');
  assert(typeof wasmExports['Emscripten_HandlePointerEnter'] !== 'undefined', 'missing Wasm export: Emscripten_HandlePointerEnter');
  assert(typeof wasmExports['Emscripten_HandlePointerLeave'] !== 'undefined', 'missing Wasm export: Emscripten_HandlePointerLeave');
  assert(typeof wasmExports['Emscripten_HandlePointerGeneric'] !== 'undefined', 'missing Wasm export: Emscripten_HandlePointerGeneric');
  assert(typeof wasmExports['Emscripten_HandleMouseButtonUpGlobal'] !== 'undefined', 'missing Wasm export: Emscripten_HandleMouseButtonUpGlobal');
  assert(typeof wasmExports['Emscripten_SendDragEvent'] !== 'undefined', 'missing Wasm export: Emscripten_SendDragEvent');
  assert(typeof wasmExports['Emscripten_SendDragCompleteEvent'] !== 'undefined', 'missing Wasm export: Emscripten_SendDragCompleteEvent');
  assert(typeof wasmExports['Emscripten_SendDragTextEvent'] !== 'undefined', 'missing Wasm export: Emscripten_SendDragTextEvent');
  assert(typeof wasmExports['Emscripten_SendDragFileEvent'] !== 'undefined', 'missing Wasm export: Emscripten_SendDragFileEvent');
  assert(typeof wasmExports['Emscripten_HandleLockKeysCheck'] !== 'undefined', 'missing Wasm export: Emscripten_HandleLockKeysCheck');
  assert(typeof wasmExports['Emscripten_SendSystemThemeChangedEvent'] !== 'undefined', 'missing Wasm export: Emscripten_SendSystemThemeChangedEvent');
  assert(typeof wasmExports['requestFullscreenThroughSDL'] !== 'undefined', 'missing Wasm export: requestFullscreenThroughSDL');
  assert(typeof wasmExports['strerror'] !== 'undefined', 'missing Wasm export: strerror');
  assert(typeof wasmExports['pthread_self'] !== 'undefined', 'missing Wasm export: pthread_self');
  assert(typeof wasmExports['Emscripten_force_free'] !== 'undefined', 'missing Wasm export: Emscripten_force_free');
  assert(typeof wasmExports['_emscripten_tls_init'] !== 'undefined', 'missing Wasm export: _emscripten_tls_init');
  assert(typeof wasmExports['emscripten_builtin_memalign'] !== 'undefined', 'missing Wasm export: emscripten_builtin_memalign');
  assert(typeof wasmExports['_emscripten_run_callback_on_thread'] !== 'undefined', 'missing Wasm export: _emscripten_run_callback_on_thread');
  assert(typeof wasmExports['_emscripten_thread_init'] !== 'undefined', 'missing Wasm export: _emscripten_thread_init');
  assert(typeof wasmExports['__set_thread_state'] !== 'undefined', 'missing Wasm export: __set_thread_state');
  assert(typeof wasmExports['_emscripten_thread_crashed'] !== 'undefined', 'missing Wasm export: _emscripten_thread_crashed');
  assert(typeof wasmExports['emscripten_stack_get_end'] !== 'undefined', 'missing Wasm export: emscripten_stack_get_end');
  assert(typeof wasmExports['emscripten_stack_get_base'] !== 'undefined', 'missing Wasm export: emscripten_stack_get_base');
  assert(typeof wasmExports['_emscripten_run_js_on_main_thread_done'] !== 'undefined', 'missing Wasm export: _emscripten_run_js_on_main_thread_done');
  assert(typeof wasmExports['_emscripten_run_js_on_main_thread'] !== 'undefined', 'missing Wasm export: _emscripten_run_js_on_main_thread');
  assert(typeof wasmExports['_emscripten_thread_free_data'] !== 'undefined', 'missing Wasm export: _emscripten_thread_free_data');
  assert(typeof wasmExports['_emscripten_thread_exit'] !== 'undefined', 'missing Wasm export: _emscripten_thread_exit');
  assert(typeof wasmExports['_emscripten_check_mailbox'] !== 'undefined', 'missing Wasm export: _emscripten_check_mailbox');
  assert(typeof wasmExports['__trap'] !== 'undefined', 'missing Wasm export: __trap');
  assert(typeof wasmExports['emscripten_stack_init'] !== 'undefined', 'missing Wasm export: emscripten_stack_init');
  assert(typeof wasmExports['emscripten_stack_set_limits'] !== 'undefined', 'missing Wasm export: emscripten_stack_set_limits');
  assert(typeof wasmExports['emscripten_stack_get_free'] !== 'undefined', 'missing Wasm export: emscripten_stack_get_free');
  assert(typeof wasmExports['_emscripten_stack_restore'] !== 'undefined', 'missing Wasm export: _emscripten_stack_restore');
  assert(typeof wasmExports['_emscripten_stack_alloc'] !== 'undefined', 'missing Wasm export: _emscripten_stack_alloc');
  assert(typeof wasmExports['emscripten_stack_get_current'] !== 'undefined', 'missing Wasm export: emscripten_stack_get_current');
  assert(typeof wasmExports['__cxa_decrement_exception_refcount'] !== 'undefined', 'missing Wasm export: __cxa_decrement_exception_refcount');
  assert(typeof wasmExports['__cxa_increment_exception_refcount'] !== 'undefined', 'missing Wasm export: __cxa_increment_exception_refcount');
  assert(typeof wasmExports['__thrown_object_from_unwind_exception'] !== 'undefined', 'missing Wasm export: __thrown_object_from_unwind_exception');
  assert(typeof wasmExports['__get_exception_message'] !== 'undefined', 'missing Wasm export: __get_exception_message');
  assert(typeof wasmExports['__indirect_function_table'] !== 'undefined', 'missing Wasm export: __indirect_function_table');
  assert(typeof wasmExports['__cpp_exception'] !== 'undefined', 'missing Wasm export: __cpp_exception');
  _fflush = createExportWrapper('fflush', wasmExports['fflush'], 1);
  _malloc = createExportWrapper('malloc', wasmExports['malloc'], 1);
  _free = createExportWrapper('free', wasmExports['free'], 1);
  _mew_input = Module['_mew_input'] = createExportWrapper('mew_input', wasmExports['mew_input'], 6);
  _SDL_malloc = Module['_SDL_malloc'] = createExportWrapper('SDL_malloc', wasmExports['SDL_malloc'], 1);
  _SDL_calloc = Module['_SDL_calloc'] = createExportWrapper('SDL_calloc', wasmExports['SDL_calloc'], 2);
  _SDL_free = Module['_SDL_free'] = createExportWrapper('SDL_free', wasmExports['SDL_free'], 1);
  _SDL_realloc = Module['_SDL_realloc'] = createExportWrapper('SDL_realloc', wasmExports['SDL_realloc'], 2);
  _mew_start = Module['_mew_start'] = createExportWrapper('mew_start', wasmExports['mew_start'], 1);
  _main = Module['_main'] = createExportWrapper('__main_argc_argv', wasmExports['__main_argc_argv'], 2);
  _SDLEmscriptenCameraPermissionOutcome = Module['_SDLEmscriptenCameraPermissionOutcome'] = createExportWrapper('SDLEmscriptenCameraPermissionOutcome', wasmExports['SDLEmscriptenCameraPermissionOutcome'], 5);
  _SDLEmscriptenThreadIterate = Module['_SDLEmscriptenThreadIterate'] = createExportWrapper('SDLEmscriptenThreadIterate', wasmExports['SDLEmscriptenThreadIterate'], 1);
  _Emscripten_HandlePointerEnter = Module['_Emscripten_HandlePointerEnter'] = createExportWrapper('Emscripten_HandlePointerEnter', wasmExports['Emscripten_HandlePointerEnter'], 2);
  _Emscripten_HandlePointerLeave = Module['_Emscripten_HandlePointerLeave'] = createExportWrapper('Emscripten_HandlePointerLeave', wasmExports['Emscripten_HandlePointerLeave'], 2);
  _Emscripten_HandlePointerGeneric = Module['_Emscripten_HandlePointerGeneric'] = createExportWrapper('Emscripten_HandlePointerGeneric', wasmExports['Emscripten_HandlePointerGeneric'], 2);
  _Emscripten_HandleMouseButtonUpGlobal = Module['_Emscripten_HandleMouseButtonUpGlobal'] = createExportWrapper('Emscripten_HandleMouseButtonUpGlobal', wasmExports['Emscripten_HandleMouseButtonUpGlobal'], 2);
  _Emscripten_SendDragEvent = Module['_Emscripten_SendDragEvent'] = createExportWrapper('Emscripten_SendDragEvent', wasmExports['Emscripten_SendDragEvent'], 2);
  _Emscripten_SendDragCompleteEvent = Module['_Emscripten_SendDragCompleteEvent'] = createExportWrapper('Emscripten_SendDragCompleteEvent', wasmExports['Emscripten_SendDragCompleteEvent'], 1);
  _Emscripten_SendDragTextEvent = Module['_Emscripten_SendDragTextEvent'] = createExportWrapper('Emscripten_SendDragTextEvent', wasmExports['Emscripten_SendDragTextEvent'], 2);
  _Emscripten_SendDragFileEvent = Module['_Emscripten_SendDragFileEvent'] = createExportWrapper('Emscripten_SendDragFileEvent', wasmExports['Emscripten_SendDragFileEvent'], 2);
  _Emscripten_HandleLockKeysCheck = Module['_Emscripten_HandleLockKeysCheck'] = createExportWrapper('Emscripten_HandleLockKeysCheck', wasmExports['Emscripten_HandleLockKeysCheck'], 4);
  _Emscripten_SendSystemThemeChangedEvent = Module['_Emscripten_SendSystemThemeChangedEvent'] = createExportWrapper('Emscripten_SendSystemThemeChangedEvent', wasmExports['Emscripten_SendSystemThemeChangedEvent'], 0);
  _requestFullscreenThroughSDL = Module['_requestFullscreenThroughSDL'] = createExportWrapper('requestFullscreenThroughSDL', wasmExports['requestFullscreenThroughSDL'], 1);
  _strerror = createExportWrapper('strerror', wasmExports['strerror'], 1);
  _pthread_self = wasmExports['pthread_self'];
  _Emscripten_force_free = Module['_Emscripten_force_free'] = createExportWrapper('Emscripten_force_free', wasmExports['Emscripten_force_free'], 1);
  __emscripten_tls_init = createExportWrapper('_emscripten_tls_init', wasmExports['_emscripten_tls_init'], 0);
  _emscripten_builtin_memalign = createExportWrapper('emscripten_builtin_memalign', wasmExports['emscripten_builtin_memalign'], 2);
  __emscripten_run_callback_on_thread = createExportWrapper('_emscripten_run_callback_on_thread', wasmExports['_emscripten_run_callback_on_thread'], 6);
  __emscripten_thread_init = createExportWrapper('_emscripten_thread_init', wasmExports['_emscripten_thread_init'], 6);
  ___set_thread_state = createExportWrapper('__set_thread_state', wasmExports['__set_thread_state'], 4);
  __emscripten_thread_crashed = createExportWrapper('_emscripten_thread_crashed', wasmExports['_emscripten_thread_crashed'], 0);
  _emscripten_stack_get_end = wasmExports['emscripten_stack_get_end'];
  _emscripten_stack_get_base = wasmExports['emscripten_stack_get_base'];
  __emscripten_run_js_on_main_thread_done = createExportWrapper('_emscripten_run_js_on_main_thread_done', wasmExports['_emscripten_run_js_on_main_thread_done'], 4);
  __emscripten_run_js_on_main_thread = createExportWrapper('_emscripten_run_js_on_main_thread', wasmExports['_emscripten_run_js_on_main_thread'], 5);
  __emscripten_thread_free_data = createExportWrapper('_emscripten_thread_free_data', wasmExports['_emscripten_thread_free_data'], 1);
  __emscripten_thread_exit = createExportWrapper('_emscripten_thread_exit', wasmExports['_emscripten_thread_exit'], 1);
  __emscripten_check_mailbox = createExportWrapper('_emscripten_check_mailbox', wasmExports['_emscripten_check_mailbox'], 0);
  ___trap = wasmExports['__trap'];
  _emscripten_stack_init = wasmExports['emscripten_stack_init'];
  _emscripten_stack_set_limits = wasmExports['emscripten_stack_set_limits'];
  _emscripten_stack_get_free = wasmExports['emscripten_stack_get_free'];
  __emscripten_stack_restore = wasmExports['_emscripten_stack_restore'];
  __emscripten_stack_alloc = wasmExports['_emscripten_stack_alloc'];
  _emscripten_stack_get_current = wasmExports['emscripten_stack_get_current'];
  ___cxa_decrement_exception_refcount = createExportWrapper('__cxa_decrement_exception_refcount', wasmExports['__cxa_decrement_exception_refcount'], 1);
  ___cxa_increment_exception_refcount = createExportWrapper('__cxa_increment_exception_refcount', wasmExports['__cxa_increment_exception_refcount'], 1);
  ___thrown_object_from_unwind_exception = createExportWrapper('__thrown_object_from_unwind_exception', wasmExports['__thrown_object_from_unwind_exception'], 1);
  ___get_exception_message = createExportWrapper('__get_exception_message', wasmExports['__get_exception_message'], 3);
  __indirect_function_table = wasmTable = wasmExports['__indirect_function_table'];
  ___cpp_exception = wasmExports['__cpp_exception'];
}

  var wasmImports;
  function assignWasmImports() {
    wasmImports = {
    /** @export */
    SDL_GetEmscriptenJoystickProduct,
    /** @export */
    SDL_GetEmscriptenJoystickVendor,
    /** @export */
    SDL_IsEmscriptenJoystickXInput,
    /** @export */
    __assert_fail: ___assert_fail,
    /** @export */
    __asyncjs__em_spin_yield,
    /** @export */
    __asyncjs__em_yield_frame,
    /** @export */
    __call_sighandler: ___call_sighandler,
    /** @export */
    __pthread_create_js: ___pthread_create_js,
    /** @export */
    __syscall_faccessat: ___syscall_faccessat,
    /** @export */
    __syscall_fcntl64: ___syscall_fcntl64,
    /** @export */
    __syscall_fdatasync: ___syscall_fdatasync,
    /** @export */
    __syscall_fstat64: ___syscall_fstat64,
    /** @export */
    __syscall_ftruncate64: ___syscall_ftruncate64,
    /** @export */
    __syscall_getcwd: ___syscall_getcwd,
    /** @export */
    __syscall_getdents64: ___syscall_getdents64,
    /** @export */
    __syscall_getegid32: ___syscall_getegid32,
    /** @export */
    __syscall_geteuid32: ___syscall_geteuid32,
    /** @export */
    __syscall_getgid32: ___syscall_getgid32,
    /** @export */
    __syscall_getuid32: ___syscall_getuid32,
    /** @export */
    __syscall_ioctl: ___syscall_ioctl,
    /** @export */
    __syscall_lstat64: ___syscall_lstat64,
    /** @export */
    __syscall_mkdirat: ___syscall_mkdirat,
    /** @export */
    __syscall_newfstatat: ___syscall_newfstatat,
    /** @export */
    __syscall_openat: ___syscall_openat,
    /** @export */
    __syscall_renameat: ___syscall_renameat,
    /** @export */
    __syscall_rmdir: ___syscall_rmdir,
    /** @export */
    __syscall_stat64: ___syscall_stat64,
    /** @export */
    __syscall_unlinkat: ___syscall_unlinkat,
    /** @export */
    __throw_exception_with_stack_trace: ___throw_exception_with_stack_trace,
    /** @export */
    _abort_js: __abort_js,
    /** @export */
    _emscripten_init_main_thread_js: __emscripten_init_main_thread_js,
    /** @export */
    _emscripten_notify_mailbox_postmessage: __emscripten_notify_mailbox_postmessage,
    /** @export */
    _emscripten_receive_on_main_thread_js: __emscripten_receive_on_main_thread_js,
    /** @export */
    _emscripten_runtime_keepalive_clear: __emscripten_runtime_keepalive_clear,
    /** @export */
    _emscripten_thread_cleanup: __emscripten_thread_cleanup,
    /** @export */
    _emscripten_thread_mailbox_await: __emscripten_thread_mailbox_await,
    /** @export */
    _emscripten_thread_set_strongref: __emscripten_thread_set_strongref,
    /** @export */
    _gmtime_js: __gmtime_js,
    /** @export */
    _localtime_js: __localtime_js,
    /** @export */
    _mmap_js: __mmap_js,
    /** @export */
    _timegm_js: __timegm_js,
    /** @export */
    _tzset_js: __tzset_js,
    /** @export */
    clock_time_get: _clock_time_get,
    /** @export */
    em_fbdebug,
    /** @export */
    emscripten_asm_const_double_sync_on_main_thread: _emscripten_asm_const_double_sync_on_main_thread,
    /** @export */
    emscripten_asm_const_int: _emscripten_asm_const_int,
    /** @export */
    emscripten_asm_const_int_sync_on_main_thread: _emscripten_asm_const_int_sync_on_main_thread,
    /** @export */
    emscripten_asm_const_ptr_sync_on_main_thread: _emscripten_asm_const_ptr_sync_on_main_thread,
    /** @export */
    emscripten_check_blocking_allowed: _emscripten_check_blocking_allowed,
    /** @export */
    emscripten_clear_timeout: _emscripten_clear_timeout,
    /** @export */
    emscripten_date_now: _emscripten_date_now,
    /** @export */
    emscripten_err: _emscripten_err,
    /** @export */
    emscripten_exit_fullscreen: _emscripten_exit_fullscreen,
    /** @export */
    emscripten_exit_pointerlock: _emscripten_exit_pointerlock,
    /** @export */
    emscripten_exit_with_live_runtime: _emscripten_exit_with_live_runtime,
    /** @export */
    emscripten_get_battery_status: _emscripten_get_battery_status,
    /** @export */
    emscripten_get_device_pixel_ratio: _emscripten_get_device_pixel_ratio,
    /** @export */
    emscripten_get_element_css_size: _emscripten_get_element_css_size,
    /** @export */
    emscripten_get_fullscreen_status: _emscripten_get_fullscreen_status,
    /** @export */
    emscripten_get_gamepad_status: _emscripten_get_gamepad_status,
    /** @export */
    emscripten_get_heap_max: _emscripten_get_heap_max,
    /** @export */
    emscripten_get_main_loop_timing: _emscripten_get_main_loop_timing,
    /** @export */
    emscripten_get_now: _emscripten_get_now,
    /** @export */
    emscripten_get_num_gamepads: _emscripten_get_num_gamepads,
    /** @export */
    emscripten_get_screen_size: _emscripten_get_screen_size,
    /** @export */
    emscripten_glActiveTexture: _emscripten_glActiveTexture,
    /** @export */
    emscripten_glAttachShader: _emscripten_glAttachShader,
    /** @export */
    emscripten_glBeginQuery: _emscripten_glBeginQuery,
    /** @export */
    emscripten_glBeginQueryEXT: _emscripten_glBeginQueryEXT,
    /** @export */
    emscripten_glBeginTransformFeedback: _emscripten_glBeginTransformFeedback,
    /** @export */
    emscripten_glBindAttribLocation: _emscripten_glBindAttribLocation,
    /** @export */
    emscripten_glBindBuffer: _emscripten_glBindBuffer,
    /** @export */
    emscripten_glBindBufferBase: _emscripten_glBindBufferBase,
    /** @export */
    emscripten_glBindBufferRange: _emscripten_glBindBufferRange,
    /** @export */
    emscripten_glBindFramebuffer: _emscripten_glBindFramebuffer,
    /** @export */
    emscripten_glBindRenderbuffer: _emscripten_glBindRenderbuffer,
    /** @export */
    emscripten_glBindSampler: _emscripten_glBindSampler,
    /** @export */
    emscripten_glBindTexture: _emscripten_glBindTexture,
    /** @export */
    emscripten_glBindTransformFeedback: _emscripten_glBindTransformFeedback,
    /** @export */
    emscripten_glBindVertexArray: _emscripten_glBindVertexArray,
    /** @export */
    emscripten_glBindVertexArrayOES: _emscripten_glBindVertexArrayOES,
    /** @export */
    emscripten_glBlendColor: _emscripten_glBlendColor,
    /** @export */
    emscripten_glBlendEquation: _emscripten_glBlendEquation,
    /** @export */
    emscripten_glBlendEquationSeparate: _emscripten_glBlendEquationSeparate,
    /** @export */
    emscripten_glBlendFunc: _emscripten_glBlendFunc,
    /** @export */
    emscripten_glBlendFuncSeparate: _emscripten_glBlendFuncSeparate,
    /** @export */
    emscripten_glBlitFramebuffer: _emscripten_glBlitFramebuffer,
    /** @export */
    emscripten_glBufferData: _emscripten_glBufferData,
    /** @export */
    emscripten_glBufferSubData: _emscripten_glBufferSubData,
    /** @export */
    emscripten_glCheckFramebufferStatus: _emscripten_glCheckFramebufferStatus,
    /** @export */
    emscripten_glClear: _emscripten_glClear,
    /** @export */
    emscripten_glClearBufferfi: _emscripten_glClearBufferfi,
    /** @export */
    emscripten_glClearBufferfv: _emscripten_glClearBufferfv,
    /** @export */
    emscripten_glClearBufferiv: _emscripten_glClearBufferiv,
    /** @export */
    emscripten_glClearBufferuiv: _emscripten_glClearBufferuiv,
    /** @export */
    emscripten_glClearColor: _emscripten_glClearColor,
    /** @export */
    emscripten_glClearDepthf: _emscripten_glClearDepthf,
    /** @export */
    emscripten_glClearStencil: _emscripten_glClearStencil,
    /** @export */
    emscripten_glClientWaitSync: _emscripten_glClientWaitSync,
    /** @export */
    emscripten_glClipControlEXT: _emscripten_glClipControlEXT,
    /** @export */
    emscripten_glColorMask: _emscripten_glColorMask,
    /** @export */
    emscripten_glCompileShader: _emscripten_glCompileShader,
    /** @export */
    emscripten_glCompressedTexImage2D: _emscripten_glCompressedTexImage2D,
    /** @export */
    emscripten_glCompressedTexImage3D: _emscripten_glCompressedTexImage3D,
    /** @export */
    emscripten_glCompressedTexSubImage2D: _emscripten_glCompressedTexSubImage2D,
    /** @export */
    emscripten_glCompressedTexSubImage3D: _emscripten_glCompressedTexSubImage3D,
    /** @export */
    emscripten_glCopyBufferSubData: _emscripten_glCopyBufferSubData,
    /** @export */
    emscripten_glCopyTexImage2D: _emscripten_glCopyTexImage2D,
    /** @export */
    emscripten_glCopyTexSubImage2D: _emscripten_glCopyTexSubImage2D,
    /** @export */
    emscripten_glCopyTexSubImage3D: _emscripten_glCopyTexSubImage3D,
    /** @export */
    emscripten_glCreateProgram: _emscripten_glCreateProgram,
    /** @export */
    emscripten_glCreateShader: _emscripten_glCreateShader,
    /** @export */
    emscripten_glCullFace: _emscripten_glCullFace,
    /** @export */
    emscripten_glDeleteBuffers: _emscripten_glDeleteBuffers,
    /** @export */
    emscripten_glDeleteFramebuffers: _emscripten_glDeleteFramebuffers,
    /** @export */
    emscripten_glDeleteProgram: _emscripten_glDeleteProgram,
    /** @export */
    emscripten_glDeleteQueries: _emscripten_glDeleteQueries,
    /** @export */
    emscripten_glDeleteQueriesEXT: _emscripten_glDeleteQueriesEXT,
    /** @export */
    emscripten_glDeleteRenderbuffers: _emscripten_glDeleteRenderbuffers,
    /** @export */
    emscripten_glDeleteSamplers: _emscripten_glDeleteSamplers,
    /** @export */
    emscripten_glDeleteShader: _emscripten_glDeleteShader,
    /** @export */
    emscripten_glDeleteSync: _emscripten_glDeleteSync,
    /** @export */
    emscripten_glDeleteTextures: _emscripten_glDeleteTextures,
    /** @export */
    emscripten_glDeleteTransformFeedbacks: _emscripten_glDeleteTransformFeedbacks,
    /** @export */
    emscripten_glDeleteVertexArrays: _emscripten_glDeleteVertexArrays,
    /** @export */
    emscripten_glDeleteVertexArraysOES: _emscripten_glDeleteVertexArraysOES,
    /** @export */
    emscripten_glDepthFunc: _emscripten_glDepthFunc,
    /** @export */
    emscripten_glDepthMask: _emscripten_glDepthMask,
    /** @export */
    emscripten_glDepthRangef: _emscripten_glDepthRangef,
    /** @export */
    emscripten_glDetachShader: _emscripten_glDetachShader,
    /** @export */
    emscripten_glDisable: _emscripten_glDisable,
    /** @export */
    emscripten_glDisableVertexAttribArray: _emscripten_glDisableVertexAttribArray,
    /** @export */
    emscripten_glDrawArrays: _emscripten_glDrawArrays,
    /** @export */
    emscripten_glDrawArraysInstanced: _emscripten_glDrawArraysInstanced,
    /** @export */
    emscripten_glDrawArraysInstancedANGLE: _emscripten_glDrawArraysInstancedANGLE,
    /** @export */
    emscripten_glDrawArraysInstancedARB: _emscripten_glDrawArraysInstancedARB,
    /** @export */
    emscripten_glDrawArraysInstancedEXT: _emscripten_glDrawArraysInstancedEXT,
    /** @export */
    emscripten_glDrawArraysInstancedNV: _emscripten_glDrawArraysInstancedNV,
    /** @export */
    emscripten_glDrawBuffers: _emscripten_glDrawBuffers,
    /** @export */
    emscripten_glDrawBuffersEXT: _emscripten_glDrawBuffersEXT,
    /** @export */
    emscripten_glDrawBuffersWEBGL: _emscripten_glDrawBuffersWEBGL,
    /** @export */
    emscripten_glDrawElements: _emscripten_glDrawElements,
    /** @export */
    emscripten_glDrawElementsInstanced: _emscripten_glDrawElementsInstanced,
    /** @export */
    emscripten_glDrawElementsInstancedANGLE: _emscripten_glDrawElementsInstancedANGLE,
    /** @export */
    emscripten_glDrawElementsInstancedARB: _emscripten_glDrawElementsInstancedARB,
    /** @export */
    emscripten_glDrawElementsInstancedEXT: _emscripten_glDrawElementsInstancedEXT,
    /** @export */
    emscripten_glDrawElementsInstancedNV: _emscripten_glDrawElementsInstancedNV,
    /** @export */
    emscripten_glDrawRangeElements: _emscripten_glDrawRangeElements,
    /** @export */
    emscripten_glEnable: _emscripten_glEnable,
    /** @export */
    emscripten_glEnableVertexAttribArray: _emscripten_glEnableVertexAttribArray,
    /** @export */
    emscripten_glEndQuery: _emscripten_glEndQuery,
    /** @export */
    emscripten_glEndQueryEXT: _emscripten_glEndQueryEXT,
    /** @export */
    emscripten_glEndTransformFeedback: _emscripten_glEndTransformFeedback,
    /** @export */
    emscripten_glFenceSync: _emscripten_glFenceSync,
    /** @export */
    emscripten_glFinish: _emscripten_glFinish,
    /** @export */
    emscripten_glFlush: _emscripten_glFlush,
    /** @export */
    emscripten_glFramebufferRenderbuffer: _emscripten_glFramebufferRenderbuffer,
    /** @export */
    emscripten_glFramebufferTexture2D: _emscripten_glFramebufferTexture2D,
    /** @export */
    emscripten_glFramebufferTextureLayer: _emscripten_glFramebufferTextureLayer,
    /** @export */
    emscripten_glFrontFace: _emscripten_glFrontFace,
    /** @export */
    emscripten_glGenBuffers: _emscripten_glGenBuffers,
    /** @export */
    emscripten_glGenFramebuffers: _emscripten_glGenFramebuffers,
    /** @export */
    emscripten_glGenQueries: _emscripten_glGenQueries,
    /** @export */
    emscripten_glGenQueriesEXT: _emscripten_glGenQueriesEXT,
    /** @export */
    emscripten_glGenRenderbuffers: _emscripten_glGenRenderbuffers,
    /** @export */
    emscripten_glGenSamplers: _emscripten_glGenSamplers,
    /** @export */
    emscripten_glGenTextures: _emscripten_glGenTextures,
    /** @export */
    emscripten_glGenTransformFeedbacks: _emscripten_glGenTransformFeedbacks,
    /** @export */
    emscripten_glGenVertexArrays: _emscripten_glGenVertexArrays,
    /** @export */
    emscripten_glGenVertexArraysOES: _emscripten_glGenVertexArraysOES,
    /** @export */
    emscripten_glGenerateMipmap: _emscripten_glGenerateMipmap,
    /** @export */
    emscripten_glGetActiveAttrib: _emscripten_glGetActiveAttrib,
    /** @export */
    emscripten_glGetActiveUniform: _emscripten_glGetActiveUniform,
    /** @export */
    emscripten_glGetActiveUniformBlockName: _emscripten_glGetActiveUniformBlockName,
    /** @export */
    emscripten_glGetActiveUniformBlockiv: _emscripten_glGetActiveUniformBlockiv,
    /** @export */
    emscripten_glGetActiveUniformsiv: _emscripten_glGetActiveUniformsiv,
    /** @export */
    emscripten_glGetAttachedShaders: _emscripten_glGetAttachedShaders,
    /** @export */
    emscripten_glGetAttribLocation: _emscripten_glGetAttribLocation,
    /** @export */
    emscripten_glGetBooleanv: _emscripten_glGetBooleanv,
    /** @export */
    emscripten_glGetBufferParameteri64v: _emscripten_glGetBufferParameteri64v,
    /** @export */
    emscripten_glGetBufferParameteriv: _emscripten_glGetBufferParameteriv,
    /** @export */
    emscripten_glGetError: _emscripten_glGetError,
    /** @export */
    emscripten_glGetFloatv: _emscripten_glGetFloatv,
    /** @export */
    emscripten_glGetFragDataLocation: _emscripten_glGetFragDataLocation,
    /** @export */
    emscripten_glGetFramebufferAttachmentParameteriv: _emscripten_glGetFramebufferAttachmentParameteriv,
    /** @export */
    emscripten_glGetInteger64i_v: _emscripten_glGetInteger64i_v,
    /** @export */
    emscripten_glGetInteger64v: _emscripten_glGetInteger64v,
    /** @export */
    emscripten_glGetIntegeri_v: _emscripten_glGetIntegeri_v,
    /** @export */
    emscripten_glGetIntegerv: _emscripten_glGetIntegerv,
    /** @export */
    emscripten_glGetInternalformativ: _emscripten_glGetInternalformativ,
    /** @export */
    emscripten_glGetProgramBinary: _emscripten_glGetProgramBinary,
    /** @export */
    emscripten_glGetProgramInfoLog: _emscripten_glGetProgramInfoLog,
    /** @export */
    emscripten_glGetProgramiv: _emscripten_glGetProgramiv,
    /** @export */
    emscripten_glGetQueryObjecti64vEXT: _emscripten_glGetQueryObjecti64vEXT,
    /** @export */
    emscripten_glGetQueryObjectivEXT: _emscripten_glGetQueryObjectivEXT,
    /** @export */
    emscripten_glGetQueryObjectui64vEXT: _emscripten_glGetQueryObjectui64vEXT,
    /** @export */
    emscripten_glGetQueryObjectuiv: _emscripten_glGetQueryObjectuiv,
    /** @export */
    emscripten_glGetQueryObjectuivEXT: _emscripten_glGetQueryObjectuivEXT,
    /** @export */
    emscripten_glGetQueryiv: _emscripten_glGetQueryiv,
    /** @export */
    emscripten_glGetQueryivEXT: _emscripten_glGetQueryivEXT,
    /** @export */
    emscripten_glGetRenderbufferParameteriv: _emscripten_glGetRenderbufferParameteriv,
    /** @export */
    emscripten_glGetSamplerParameterfv: _emscripten_glGetSamplerParameterfv,
    /** @export */
    emscripten_glGetSamplerParameteriv: _emscripten_glGetSamplerParameteriv,
    /** @export */
    emscripten_glGetShaderInfoLog: _emscripten_glGetShaderInfoLog,
    /** @export */
    emscripten_glGetShaderPrecisionFormat: _emscripten_glGetShaderPrecisionFormat,
    /** @export */
    emscripten_glGetShaderSource: _emscripten_glGetShaderSource,
    /** @export */
    emscripten_glGetShaderiv: _emscripten_glGetShaderiv,
    /** @export */
    emscripten_glGetString: _emscripten_glGetString,
    /** @export */
    emscripten_glGetStringi: _emscripten_glGetStringi,
    /** @export */
    emscripten_glGetSynciv: _emscripten_glGetSynciv,
    /** @export */
    emscripten_glGetTexParameterfv: _emscripten_glGetTexParameterfv,
    /** @export */
    emscripten_glGetTexParameteriv: _emscripten_glGetTexParameteriv,
    /** @export */
    emscripten_glGetTransformFeedbackVarying: _emscripten_glGetTransformFeedbackVarying,
    /** @export */
    emscripten_glGetUniformBlockIndex: _emscripten_glGetUniformBlockIndex,
    /** @export */
    emscripten_glGetUniformIndices: _emscripten_glGetUniformIndices,
    /** @export */
    emscripten_glGetUniformLocation: _emscripten_glGetUniformLocation,
    /** @export */
    emscripten_glGetUniformfv: _emscripten_glGetUniformfv,
    /** @export */
    emscripten_glGetUniformiv: _emscripten_glGetUniformiv,
    /** @export */
    emscripten_glGetUniformuiv: _emscripten_glGetUniformuiv,
    /** @export */
    emscripten_glGetVertexAttribIiv: _emscripten_glGetVertexAttribIiv,
    /** @export */
    emscripten_glGetVertexAttribIuiv: _emscripten_glGetVertexAttribIuiv,
    /** @export */
    emscripten_glGetVertexAttribPointerv: _emscripten_glGetVertexAttribPointerv,
    /** @export */
    emscripten_glGetVertexAttribfv: _emscripten_glGetVertexAttribfv,
    /** @export */
    emscripten_glGetVertexAttribiv: _emscripten_glGetVertexAttribiv,
    /** @export */
    emscripten_glHint: _emscripten_glHint,
    /** @export */
    emscripten_glInvalidateFramebuffer: _emscripten_glInvalidateFramebuffer,
    /** @export */
    emscripten_glInvalidateSubFramebuffer: _emscripten_glInvalidateSubFramebuffer,
    /** @export */
    emscripten_glIsBuffer: _emscripten_glIsBuffer,
    /** @export */
    emscripten_glIsEnabled: _emscripten_glIsEnabled,
    /** @export */
    emscripten_glIsFramebuffer: _emscripten_glIsFramebuffer,
    /** @export */
    emscripten_glIsProgram: _emscripten_glIsProgram,
    /** @export */
    emscripten_glIsQuery: _emscripten_glIsQuery,
    /** @export */
    emscripten_glIsQueryEXT: _emscripten_glIsQueryEXT,
    /** @export */
    emscripten_glIsRenderbuffer: _emscripten_glIsRenderbuffer,
    /** @export */
    emscripten_glIsSampler: _emscripten_glIsSampler,
    /** @export */
    emscripten_glIsShader: _emscripten_glIsShader,
    /** @export */
    emscripten_glIsSync: _emscripten_glIsSync,
    /** @export */
    emscripten_glIsTexture: _emscripten_glIsTexture,
    /** @export */
    emscripten_glIsTransformFeedback: _emscripten_glIsTransformFeedback,
    /** @export */
    emscripten_glIsVertexArray: _emscripten_glIsVertexArray,
    /** @export */
    emscripten_glIsVertexArrayOES: _emscripten_glIsVertexArrayOES,
    /** @export */
    emscripten_glLineWidth: _emscripten_glLineWidth,
    /** @export */
    emscripten_glLinkProgram: _emscripten_glLinkProgram,
    /** @export */
    emscripten_glPauseTransformFeedback: _emscripten_glPauseTransformFeedback,
    /** @export */
    emscripten_glPixelStorei: _emscripten_glPixelStorei,
    /** @export */
    emscripten_glPolygonModeWEBGL: _emscripten_glPolygonModeWEBGL,
    /** @export */
    emscripten_glPolygonOffset: _emscripten_glPolygonOffset,
    /** @export */
    emscripten_glPolygonOffsetClampEXT: _emscripten_glPolygonOffsetClampEXT,
    /** @export */
    emscripten_glProgramBinary: _emscripten_glProgramBinary,
    /** @export */
    emscripten_glProgramParameteri: _emscripten_glProgramParameteri,
    /** @export */
    emscripten_glQueryCounterEXT: _emscripten_glQueryCounterEXT,
    /** @export */
    emscripten_glReadBuffer: _emscripten_glReadBuffer,
    /** @export */
    emscripten_glReadPixels: _emscripten_glReadPixels,
    /** @export */
    emscripten_glReleaseShaderCompiler: _emscripten_glReleaseShaderCompiler,
    /** @export */
    emscripten_glRenderbufferStorage: _emscripten_glRenderbufferStorage,
    /** @export */
    emscripten_glRenderbufferStorageMultisample: _emscripten_glRenderbufferStorageMultisample,
    /** @export */
    emscripten_glResumeTransformFeedback: _emscripten_glResumeTransformFeedback,
    /** @export */
    emscripten_glSampleCoverage: _emscripten_glSampleCoverage,
    /** @export */
    emscripten_glSamplerParameterf: _emscripten_glSamplerParameterf,
    /** @export */
    emscripten_glSamplerParameterfv: _emscripten_glSamplerParameterfv,
    /** @export */
    emscripten_glSamplerParameteri: _emscripten_glSamplerParameteri,
    /** @export */
    emscripten_glSamplerParameteriv: _emscripten_glSamplerParameteriv,
    /** @export */
    emscripten_glScissor: _emscripten_glScissor,
    /** @export */
    emscripten_glShaderBinary: _emscripten_glShaderBinary,
    /** @export */
    emscripten_glShaderSource: _emscripten_glShaderSource,
    /** @export */
    emscripten_glStencilFunc: _emscripten_glStencilFunc,
    /** @export */
    emscripten_glStencilFuncSeparate: _emscripten_glStencilFuncSeparate,
    /** @export */
    emscripten_glStencilMask: _emscripten_glStencilMask,
    /** @export */
    emscripten_glStencilMaskSeparate: _emscripten_glStencilMaskSeparate,
    /** @export */
    emscripten_glStencilOp: _emscripten_glStencilOp,
    /** @export */
    emscripten_glStencilOpSeparate: _emscripten_glStencilOpSeparate,
    /** @export */
    emscripten_glTexImage2D: _emscripten_glTexImage2D,
    /** @export */
    emscripten_glTexImage3D: _emscripten_glTexImage3D,
    /** @export */
    emscripten_glTexParameterf: _emscripten_glTexParameterf,
    /** @export */
    emscripten_glTexParameterfv: _emscripten_glTexParameterfv,
    /** @export */
    emscripten_glTexParameteri: _emscripten_glTexParameteri,
    /** @export */
    emscripten_glTexParameteriv: _emscripten_glTexParameteriv,
    /** @export */
    emscripten_glTexStorage2D: _emscripten_glTexStorage2D,
    /** @export */
    emscripten_glTexStorage3D: _emscripten_glTexStorage3D,
    /** @export */
    emscripten_glTexSubImage2D: _emscripten_glTexSubImage2D,
    /** @export */
    emscripten_glTexSubImage3D: _emscripten_glTexSubImage3D,
    /** @export */
    emscripten_glTransformFeedbackVaryings: _emscripten_glTransformFeedbackVaryings,
    /** @export */
    emscripten_glUniform1f: _emscripten_glUniform1f,
    /** @export */
    emscripten_glUniform1fv: _emscripten_glUniform1fv,
    /** @export */
    emscripten_glUniform1i: _emscripten_glUniform1i,
    /** @export */
    emscripten_glUniform1iv: _emscripten_glUniform1iv,
    /** @export */
    emscripten_glUniform1ui: _emscripten_glUniform1ui,
    /** @export */
    emscripten_glUniform1uiv: _emscripten_glUniform1uiv,
    /** @export */
    emscripten_glUniform2f: _emscripten_glUniform2f,
    /** @export */
    emscripten_glUniform2fv: _emscripten_glUniform2fv,
    /** @export */
    emscripten_glUniform2i: _emscripten_glUniform2i,
    /** @export */
    emscripten_glUniform2iv: _emscripten_glUniform2iv,
    /** @export */
    emscripten_glUniform2ui: _emscripten_glUniform2ui,
    /** @export */
    emscripten_glUniform2uiv: _emscripten_glUniform2uiv,
    /** @export */
    emscripten_glUniform3f: _emscripten_glUniform3f,
    /** @export */
    emscripten_glUniform3fv: _emscripten_glUniform3fv,
    /** @export */
    emscripten_glUniform3i: _emscripten_glUniform3i,
    /** @export */
    emscripten_glUniform3iv: _emscripten_glUniform3iv,
    /** @export */
    emscripten_glUniform3ui: _emscripten_glUniform3ui,
    /** @export */
    emscripten_glUniform3uiv: _emscripten_glUniform3uiv,
    /** @export */
    emscripten_glUniform4f: _emscripten_glUniform4f,
    /** @export */
    emscripten_glUniform4fv: _emscripten_glUniform4fv,
    /** @export */
    emscripten_glUniform4i: _emscripten_glUniform4i,
    /** @export */
    emscripten_glUniform4iv: _emscripten_glUniform4iv,
    /** @export */
    emscripten_glUniform4ui: _emscripten_glUniform4ui,
    /** @export */
    emscripten_glUniform4uiv: _emscripten_glUniform4uiv,
    /** @export */
    emscripten_glUniformBlockBinding: _emscripten_glUniformBlockBinding,
    /** @export */
    emscripten_glUniformMatrix2fv: _emscripten_glUniformMatrix2fv,
    /** @export */
    emscripten_glUniformMatrix2x3fv: _emscripten_glUniformMatrix2x3fv,
    /** @export */
    emscripten_glUniformMatrix2x4fv: _emscripten_glUniformMatrix2x4fv,
    /** @export */
    emscripten_glUniformMatrix3fv: _emscripten_glUniformMatrix3fv,
    /** @export */
    emscripten_glUniformMatrix3x2fv: _emscripten_glUniformMatrix3x2fv,
    /** @export */
    emscripten_glUniformMatrix3x4fv: _emscripten_glUniformMatrix3x4fv,
    /** @export */
    emscripten_glUniformMatrix4fv: _emscripten_glUniformMatrix4fv,
    /** @export */
    emscripten_glUniformMatrix4x2fv: _emscripten_glUniformMatrix4x2fv,
    /** @export */
    emscripten_glUniformMatrix4x3fv: _emscripten_glUniformMatrix4x3fv,
    /** @export */
    emscripten_glUseProgram: _emscripten_glUseProgram,
    /** @export */
    emscripten_glValidateProgram: _emscripten_glValidateProgram,
    /** @export */
    emscripten_glVertexAttrib1f: _emscripten_glVertexAttrib1f,
    /** @export */
    emscripten_glVertexAttrib1fv: _emscripten_glVertexAttrib1fv,
    /** @export */
    emscripten_glVertexAttrib2f: _emscripten_glVertexAttrib2f,
    /** @export */
    emscripten_glVertexAttrib2fv: _emscripten_glVertexAttrib2fv,
    /** @export */
    emscripten_glVertexAttrib3f: _emscripten_glVertexAttrib3f,
    /** @export */
    emscripten_glVertexAttrib3fv: _emscripten_glVertexAttrib3fv,
    /** @export */
    emscripten_glVertexAttrib4f: _emscripten_glVertexAttrib4f,
    /** @export */
    emscripten_glVertexAttrib4fv: _emscripten_glVertexAttrib4fv,
    /** @export */
    emscripten_glVertexAttribDivisor: _emscripten_glVertexAttribDivisor,
    /** @export */
    emscripten_glVertexAttribDivisorANGLE: _emscripten_glVertexAttribDivisorANGLE,
    /** @export */
    emscripten_glVertexAttribDivisorARB: _emscripten_glVertexAttribDivisorARB,
    /** @export */
    emscripten_glVertexAttribDivisorEXT: _emscripten_glVertexAttribDivisorEXT,
    /** @export */
    emscripten_glVertexAttribDivisorNV: _emscripten_glVertexAttribDivisorNV,
    /** @export */
    emscripten_glVertexAttribI4i: _emscripten_glVertexAttribI4i,
    /** @export */
    emscripten_glVertexAttribI4iv: _emscripten_glVertexAttribI4iv,
    /** @export */
    emscripten_glVertexAttribI4ui: _emscripten_glVertexAttribI4ui,
    /** @export */
    emscripten_glVertexAttribI4uiv: _emscripten_glVertexAttribI4uiv,
    /** @export */
    emscripten_glVertexAttribIPointer: _emscripten_glVertexAttribIPointer,
    /** @export */
    emscripten_glVertexAttribPointer: _emscripten_glVertexAttribPointer,
    /** @export */
    emscripten_glViewport: _emscripten_glViewport,
    /** @export */
    emscripten_glWaitSync: _emscripten_glWaitSync,
    /** @export */
    emscripten_has_asyncify: _emscripten_has_asyncify,
    /** @export */
    emscripten_num_logical_cores: _emscripten_num_logical_cores,
    /** @export */
    emscripten_request_fullscreen_strategy: _emscripten_request_fullscreen_strategy,
    /** @export */
    emscripten_request_pointerlock: _emscripten_request_pointerlock,
    /** @export */
    emscripten_resize_heap: _emscripten_resize_heap,
    /** @export */
    emscripten_sample_gamepad_data: _emscripten_sample_gamepad_data,
    /** @export */
    emscripten_set_beforeunload_callback_on_thread: _emscripten_set_beforeunload_callback_on_thread,
    /** @export */
    emscripten_set_blur_callback_on_thread: _emscripten_set_blur_callback_on_thread,
    /** @export */
    emscripten_set_canvas_element_size: _emscripten_set_canvas_element_size,
    /** @export */
    emscripten_set_element_css_size: _emscripten_set_element_css_size,
    /** @export */
    emscripten_set_focus_callback_on_thread: _emscripten_set_focus_callback_on_thread,
    /** @export */
    emscripten_set_fullscreenchange_callback_on_thread: _emscripten_set_fullscreenchange_callback_on_thread,
    /** @export */
    emscripten_set_gamepadconnected_callback_on_thread: _emscripten_set_gamepadconnected_callback_on_thread,
    /** @export */
    emscripten_set_gamepaddisconnected_callback_on_thread: _emscripten_set_gamepaddisconnected_callback_on_thread,
    /** @export */
    emscripten_set_keydown_callback_on_thread: _emscripten_set_keydown_callback_on_thread,
    /** @export */
    emscripten_set_keypress_callback_on_thread: _emscripten_set_keypress_callback_on_thread,
    /** @export */
    emscripten_set_keyup_callback_on_thread: _emscripten_set_keyup_callback_on_thread,
    /** @export */
    emscripten_set_main_loop_timing: _emscripten_set_main_loop_timing,
    /** @export */
    emscripten_set_orientationchange_callback_on_thread: _emscripten_set_orientationchange_callback_on_thread,
    /** @export */
    emscripten_set_pointerlockchange_callback_on_thread: _emscripten_set_pointerlockchange_callback_on_thread,
    /** @export */
    emscripten_set_resize_callback_on_thread: _emscripten_set_resize_callback_on_thread,
    /** @export */
    emscripten_set_visibilitychange_callback_on_thread: _emscripten_set_visibilitychange_callback_on_thread,
    /** @export */
    emscripten_set_wheel_callback_on_thread: _emscripten_set_wheel_callback_on_thread,
    /** @export */
    emscripten_set_window_title: _emscripten_set_window_title,
    /** @export */
    emscripten_sleep: _emscripten_sleep,
    /** @export */
    emscripten_webgl_create_context: _emscripten_webgl_create_context,
    /** @export */
    emscripten_webgl_destroy_context: _emscripten_webgl_destroy_context,
    /** @export */
    emscripten_webgl_make_context_current: _emscripten_webgl_make_context_current,
    /** @export */
    environ_get: _environ_get,
    /** @export */
    environ_sizes_get: _environ_sizes_get,
    /** @export */
    exit: _exit,
    /** @export */
    fd_close: _fd_close,
    /** @export */
    fd_pread: _fd_pread,
    /** @export */
    fd_pwrite: _fd_pwrite,
    /** @export */
    fd_read: _fd_read,
    /** @export */
    fd_seek: _fd_seek,
    /** @export */
    fd_sync: _fd_sync,
    /** @export */
    fd_write: _fd_write,
    /** @export */
    memory: wasmMemory,
    /** @export */
    mew_js_set_gamedir,
    /** @export */
    mew_vfs_count_read: _mew_vfs_count_read,
    /** @export */
    mew_vfs_list2: _mew_vfs_list2,
    /** @export */
    mew_vfs_probe2: _mew_vfs_probe2,
    /** @export */
    mew_vfs_read2: _mew_vfs_read2,
    /** @export */
    proc_exit: _proc_exit
  };
  }


// Argument name here must shadow the `wasmExports` global so
// that it is recognised by metadce and minify-import-export-names
// passes.
function applySignatureConversions(wasmExports) {
  var makeWrapper__p = (f) => (a0) => f(BigInt(a0));
  var makeWrapper_pp = (f) => (a0) => Number(f(BigInt(a0)));
  var makeWrapper___PP = (f) => (a0, a1, a2) => f(a0, BigInt(a1 ? a1 : 0), BigInt(a2 ? a2 : 0));
  var makeWrapper_p_ = (f) => (a0) => Number(f(a0));
  var makeWrapper_p = (f) => () => Number(f());
  var makeWrapper_ppp = (f) => (a0, a1) => Number(f(BigInt(a0), BigInt(a1)));
  var makeWrapper__pp_ppp = (f) => (a0, a1, a2, a3, a4, a5) => f(BigInt(a0), BigInt(a1), a2, BigInt(a3), BigInt(a4), BigInt(a5));
  var makeWrapper__p_____ = (f) => (a0, a1, a2, a3, a4, a5) => f(BigInt(a0), a1, a2, a3, a4, a5);
  var makeWrapper__p___ = (f) => (a0, a1, a2, a3) => f(BigInt(a0), a1, a2, a3);
  var makeWrapper__pp__ = (f) => (a0, a1, a2, a3) => f(BigInt(a0), BigInt(a1), a2, a3);
  var makeWrapper___p_p_ = (f) => (a0, a1, a2, a3, a4) => f(a0, BigInt(a1), a2, BigInt(a3), a4);
  var makeWrapper__pp = (f) => (a0, a1) => f(BigInt(a0), BigInt(a1));
  var makeWrapper__ppp = (f) => (a0, a1, a2) => f(BigInt(a0), BigInt(a1), BigInt(a2));

  var origExports = wasmExports;
  wasmExports = {};
  wasmExports['fflush'] = makeWrapper__p(origExports['fflush']);
  wasmExports['malloc'] = makeWrapper_pp(origExports['malloc']);
  wasmExports['free'] = makeWrapper__p(origExports['free']);
  wasmExports['__main_argc_argv'] = makeWrapper___PP(origExports['__main_argc_argv']);
  wasmExports['strerror'] = makeWrapper_p_(origExports['strerror']);
  wasmExports['pthread_self'] = makeWrapper_p(origExports['pthread_self']);
  wasmExports['_emscripten_tls_init'] = makeWrapper_p(origExports['_emscripten_tls_init']);
  wasmExports['emscripten_builtin_memalign'] = makeWrapper_ppp(origExports['emscripten_builtin_memalign']);
  wasmExports['_emscripten_run_callback_on_thread'] = makeWrapper__pp_ppp(origExports['_emscripten_run_callback_on_thread']);
  wasmExports['_emscripten_thread_init'] = makeWrapper__p_____(origExports['_emscripten_thread_init']);
  wasmExports['__set_thread_state'] = makeWrapper__p___(origExports['__set_thread_state']);
  wasmExports['emscripten_stack_get_end'] = makeWrapper_p(origExports['emscripten_stack_get_end']);
  wasmExports['emscripten_stack_get_base'] = makeWrapper_p(origExports['emscripten_stack_get_base']);
  wasmExports['_emscripten_run_js_on_main_thread_done'] = makeWrapper__pp__(origExports['_emscripten_run_js_on_main_thread_done']);
  wasmExports['_emscripten_run_js_on_main_thread'] = makeWrapper___p_p_(origExports['_emscripten_run_js_on_main_thread']);
  wasmExports['_emscripten_thread_free_data'] = makeWrapper__p(origExports['_emscripten_thread_free_data']);
  wasmExports['_emscripten_thread_exit'] = makeWrapper__p(origExports['_emscripten_thread_exit']);
  wasmExports['emscripten_stack_set_limits'] = makeWrapper__pp(origExports['emscripten_stack_set_limits']);
  wasmExports['emscripten_stack_get_free'] = makeWrapper_p(origExports['emscripten_stack_get_free']);
  wasmExports['_emscripten_stack_restore'] = makeWrapper__p(origExports['_emscripten_stack_restore']);
  wasmExports['_emscripten_stack_alloc'] = makeWrapper_pp(origExports['_emscripten_stack_alloc']);
  wasmExports['emscripten_stack_get_current'] = makeWrapper_p(origExports['emscripten_stack_get_current']);
  wasmExports['__cxa_decrement_exception_refcount'] = makeWrapper__p(origExports['__cxa_decrement_exception_refcount']);
  wasmExports['__cxa_increment_exception_refcount'] = makeWrapper__p(origExports['__cxa_increment_exception_refcount']);
  wasmExports['__thrown_object_from_unwind_exception'] = makeWrapper_pp(origExports['__thrown_object_from_unwind_exception']);
  wasmExports['__get_exception_message'] = makeWrapper__ppp(origExports['__get_exception_message']);
  Object.setPrototypeOf(wasmExports, origExports);
  return wasmExports;
}


// include: postamble.js
// === Auto-generated postamble setup entry stuff ===

// include: runtime_pthread.js
// Pthread Web Worker handling code.
// This code runs only on pthread web workers and handles pthread setup
// and communication with the main thread via postMessage.

var startWorker;

if (ENVIRONMENT_IS_PTHREAD) {
  // Thread-local guard variable for one-time init of the JS state
  var initializedJS = false;

  // Turn unhandled rejected promises into errors so that the main thread will be
  // notified about them.
  self.onunhandledrejection = (e) => { throw e.reason || e; };

  async function handleMessage(e) {
    try {
      var msgData = e.data;
      //dbg('msgData: ' + Object.keys(msgData));
      var cmd = msgData.cmd;
      if (cmd == CMD_LOAD) { // Preload command that is called once per worker to parse and load the Emscripten code.
        workerID = msgData.workerID;

        // Until we initialize the runtime, queue up any further incoming messages.
        let messageQueue = [];
        self.onmessage = (e) => messageQueue.push(e);

        // And add a callback for when the runtime is initialized.
        startWorker = () => {
          // Notify the main thread that this thread has loaded.
          postMessage({ cmd: CMD_LOADED });
          // Process any messages that were queued before the thread was ready.
          for (let msg of messageQueue) {
            handleMessage(msg);
          }
          // Restore the real message handler.
          self.onmessage = handleMessage;
        };

        // Use `const` here to ensure that the variable is scoped only to
        // that iteration, allowing safe reference from a closure.
        for (const handler of msgData.handlers) {
          // If the main module has a handler for a certain event, but no
          // handler exists on the pthread worker, then proxy that handler
          // back to the main thread.
          if (!Module[handler] || Module[handler].proxy) {
            Module[handler] = (...args) => {
              postMessage({ cmd: CMD_CALL_HANDLER, handler, args: args });
            }
            // Rebind the out / err handlers if needed
            if (handler == 'print') out = Module[handler];
            if (handler == 'printErr') err = Module[handler];
          }
        }

        wasmMemory = msgData.wasmMemory;
        updateMemoryViews();

        wasmModule = msgData.wasmModule;
        createWasm();
        run();
        startWorker();
      } else if (cmd == CMD_RUN) {
        assert(msgData.pthread_ptr);
        assert(wasmMemory, "CMD_RUN received before CMD_LOAD");
        // Call inside JS module to set up the stack frame for this pthread in JS module scope.
        // This needs to be the first thing that we do, as we cannot call to any C/C++ functions
        // until the thread stack is initialized.
        establishStackSpace(msgData.pthread_ptr);

        // Pass the thread address to wasm to store it for fast access.
        __emscripten_thread_init(msgData.pthread_ptr, /*is_main=*/0, /*is_runtime=*/0, /*can_block=*/1, 0, 0);

        PThread.threadInitTLS();

        // Await mailbox notifications with `Atomics.waitAsync` so we can start
        // using the fast `Atomics.notify` notification path.
        __emscripten_thread_mailbox_await(msgData.pthread_ptr);

        if (!initializedJS) {
          initializedJS = true;
        }

        try {
          await invokeEntryPoint(msgData.start_routine, msgData.arg);
        } catch(ex) {
          if (ex != 'unwind') {
            // The pthread "crashed".  Do not call `_emscripten_thread_exit` (which
            // would make this thread joinable).  Instead, re-throw the exception
            // and let the top level handler propagate it back to the main thread.
            throw ex;
          }
        }
      } else if (cmd == CMD_CHECK_MAILBOX) {
        if (initializedJS) {
          checkMailbox();
        }
      } else if (cmd) {
        // The received message looks like something that should be handled by this message
        // handler, (since there is a cmd field present), but is not one of the
        // recognized commands:
        err(`worker: received unknown command ${cmd}`);
        err(msgData);
      }
    } catch(ex) {
      err(`worker: onmessage() captured an uncaught exception: ${ex}`);
      if (ex?.stack) err(ex.stack);
      if (runtimeInitialized) __emscripten_thread_crashed();
      throw ex;
    }
  };

  self.onmessage = handleMessage;

} // ENVIRONMENT_IS_PTHREAD
// end include: runtime_pthread.js
var calledRun;

async function callMain(args = []) {
  assert(runDependencies == 0, 'cannot call main when async dependencies remain! (listen on Module["onRuntimeInitialized"])');
  assert(typeof onPreRuns === 'undefined' || onPreRuns.length == 0, 'cannot call main when preRun functions remain to be called');

  var entryFunction = _main;

  args.unshift(thisProgram);

  var argc = args.length;
  var argv = stackAlloc((argc + 1) * 8);
  var argv_ptr = argv;
  for (var arg of args) {
    HEAPU64[((argv_ptr)/8)] = BigInt(stringToUTF8OnStack(arg));
    argv_ptr += 8;
  }
  HEAPU64[((argv_ptr)/8)] = 0n;

  try {

    var ret = entryFunction(argc, BigInt(argv));

    // The current spec of JSPI returns a promise only if the function suspends
    // and a plain value otherwise. This will likely change:
    // https://github.com/WebAssembly/js-promise-integration/issues/11
    ret = await ret;
    // if we're not running an evented main loop, it's time to exit
    exitJS(ret, /* implicit = */ true);
    return ret;
  } catch (e) {
    return handleException(e);
  }
}

function stackCheckInit() {
  // This is normally called automatically during __wasm_call_ctors but need to
  // get these values before even running any of the ctors so we call it redundantly
  // here.
  // See $establishStackSpace for the equivalent code that runs on a thread
  assert(!ENVIRONMENT_IS_PTHREAD);
  _emscripten_stack_init();
  // TODO(sbc): Move writeStackCookie to native to to avoid this.
  writeStackCookie();
}

async function run(args = programArgs) {
  assert(!calledRun);
  calledRun = true;

  if ((ENVIRONMENT_IS_PTHREAD)) {
    initRuntime();
    return;
  }

  stackCheckInit();

  preRun();

  if (runDependencies) {
    await resolveRunDependencies();
  }

  var setStatus = Module['setStatus'];
  if (setStatus) {
    setStatus('Running...');
    // Yield to the event loop to allow the browser to paint "Running..."
    await new Promise((resolve) => setTimeout(resolve, 1));
    // Then we want to clear the status text, but only after the rest of this function runs.
    setTimeout(setStatus, 1, '');
  }

  if (ABORT) return;

  initRuntime();

  // No ATMAINS hooks

  Module['onRuntimeInitialized']?.();
  consumedModuleProp('onRuntimeInitialized');

  var noInitialRun = Module['noInitialRun'] || false;
  if (!noInitialRun) await callMain(args);

  postRun();
}

function checkUnflushedContent() {
  // Compiler settings do not allow exiting the runtime, so flushing
  // the streams is not possible. but in ASSERTIONS mode we check
  // if there was something to flush, and if so tell the user they
  // should request that the runtime be exitable.
  // Normally we would not even include flush() at all, but in ASSERTIONS
  // builds we do so just for this check, and here we see if there is any
  // content to flush, that is, we check if there would have been
  // something a non-ASSERTIONS build would have not seen.
  // How we flush the streams depends on whether we are in SYSCALLS_REQUIRE_FILESYSTEM=0
  // mode (which has its own special function for this; otherwise, all
  // the code is inside libc)
  var oldOut = out;
  var oldErr = err;
  var has = false;
  out = err = (x) => {
    has = true;
  }
  try { // it doesn't matter if it fails
    _fflush(0);
    // also flush in the JS FS layer
    for (var tty of Object.values(TTY.ttys)) {
      if (tty.output.length) {
        has = true;
      }
    }
  } catch(e) {}
  out = oldOut;
  err = oldErr;
  if (has) {
    warnOnce('stdio streams had content in them that was not flushed. you should set EXIT_RUNTIME to 1 (see the Emscripten FAQ), or make sure to emit a newline when you printf etc.');
  }
}

var wasmExports;

if ((!(ENVIRONMENT_IS_PTHREAD))) {
// Call createWasm on startup if we are the main thread.
// Worker threads call this once they receive the module via postMessage

// In modularize mode the generated code is within a factory function so we
// can use await here (since it's not top-level-await).
wasmExports = await createWasm();
await run();

}

// end include: postamble.js

// include: postamble_modularize.js
// In MODULARIZE mode we wrap the generated code in a factory function
// and return either the Module itself, or a promise of the module.

// Assertion for attempting to access module properties on the incoming
// moduleArg.  In the past we used this object as the prototype of the module
// and assigned properties to it, but now we return a distinct object.  This
// keeps the instance private until it is ready (i.e the promise has been
// resolved).
for (const prop of Object.keys(Module)) {
  if (!(prop in moduleArg)) {
    Object.defineProperty(moduleArg, prop, {
      configurable: true,
      get() {
        abort(`Access to module property ('${prop}') is no longer possible via the module constructor argument; Instead, use the result of the module constructor.`)
      }
    });
  }
}
// end include: postamble_modularize.js



    return Module;
  };
})();

// Export using a UMD style export, or ES6 exports if selected
if (typeof exports === 'object' && typeof module === 'object') {
  module.exports = MEWGENICS_MODULE_FACTORY;
  // This default export looks redundant, but it allows TS to import this
  // commonjs style module.
  module.exports.default = MEWGENICS_MODULE_FACTORY;
} else if (typeof define === 'function' && define['amd'])
  define([], () => MEWGENICS_MODULE_FACTORY);

// Create code for detecting if we are running in a pthread.
// Normally this detection is done when the module is itself run but
// when running in MODULARIZE mode we need use this to know if we should
// run the module constructor on startup (true only for pthreads).
var isPthread = globalThis.name?.startsWith('em-pthread');
// In order to support both web and node we also need to detect node here.
var isNode = globalThis.process?.versions?.node && globalThis.process?.type != 'renderer';
if (isNode) isPthread = require('node:worker_threads').workerData === 'em-pthread'

isPthread && MEWGENICS_MODULE_FACTORY();

