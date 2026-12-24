/*
 * glue.js - JavaScript side of the embedded Mewgenics browser port.
 *
 * Loads the emscripten module (mew.js), provides the "async imports" used through JSPI
 * (frame yield, blocking file reads of resources.gpak over HTTP Range, IndexedDB sync),
 * and wires the page (canvas, input, focus) to the WASM runtime.
 *
 * No game code or assets live here: the lifted engine code is in the wasm module, the assets
 * are the user's own resources.gpak read through the page's HTTP server.
 */
(function () {
  'use strict';

  const cfg = Object.assign({
    wasmUrl: 'mew.js',
    exeUrl: 'game/Mewgenics.exe',          // rebased Mewgenics.exe (same size, ImageBase 0x10000000)
    gpakUrl: 'game/resources.gpak',
    saveRoot: '/user',                     // MEMFS directory mounted as IDBFS (guest user dir)
    dbName: 'mewgenics-web',
    // Optional explicit chunk list for the wasm binary ({chunks:[{name,offset,size}], size}).
    // When absent, wasmChunkedAuto (default true) loads <wasm>.manifest.json next to mew.js if the
    // static host ships it (large files split into 19.8 MB parts for jsDelivr/GitHub).
    wasmChunks: null,
    wasmSize: 0,
    wasmChunkedAuto: true,
    wasmChunksManifestUrl: null,           // explicit manifest URL; default: <wasmDir>/mew.wasm.manifest.json
    wasmDir: null,                         // directory of the wasm binary (default: wasmUrl's dir)
    gpakIndexUrl: null,                    // explicit archive index URL (default: gpakUrl.index.json)
    gameDirUrl: null,                      // explicit URL for loose files under /game
    moduleUrl: null,                       // URL of mew.js (static hosting; default: wasmUrl)
    verboseLogs: /[?&]debug=1\b/.test(location.search), // mirror runtime log to the console
  }, (window.MEWGENICS_WEB_CONFIG || {}));
  // Workers started with a Blob URL (needed for cross-origin/static hosting where the host does not
  // allow new Worker(http://...)) lose their own URL. The page hands them the real script URL.
  let mewWorkerScriptUrl = null;
  // make the effective config visible to vfs.js in this thread (main page or pthread worker)
  try { window.MEWGENICS_WEB_CONFIG = Object.assign({}, window.MEWGENICS_WEB_CONFIG || {}, cfg); } catch (e) {}
  try {
    if (typeof location !== 'undefined' && /\/mew\.js$/i.test(location.pathname) && window && !window.document) mewWorkerScriptUrl = location.href;
  } catch (e) {}
  try {
    const qs = /[?&]mewworker=([^&]+)/.exec(typeof location !== 'undefined' ? location.search : '');
    if (qs && !window.document) mewWorkerScriptUrl = decodeURIComponent(qs[1]);
  } catch (e) {}
  window.mewTrace = /[?&]trace=1\b/.test(location.search);   // runtime import trace (W64_TRACE)
  if (/[?&]vfsdebug=1\b/.test(location.search)) window.mewVfsDebug = true;
  window.mewWatch = /[?&]watch=1\b/.test(location.search);
  if (/[?&]hb=1\b/.test(location.search)) {
    let _hb = 0;
    setInterval(() => { console.log('[hb] page alive ' + (++_hb) + ' logs=' + logs.length); }, 1000);
  }

  // ------------------------------------------------------------------ input bridge
  // Mouse input is captured in the page (capture phase on window so host SDL's own canvas
  // pointer listeners are not also triggered) and pushed into the runtime through
  // mew_input(); the runtime maintains mouse state and feeds SDL events to the game.
  (function installInputBridge() {
    const canvas = document.getElementById('canvas');
    function send(kind, e, button, buttons, wheel) {
      const M = window.mewModule;
      if (!M || typeof M._mew_input !== 'function') return;
      const r = canvas.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const x = (e.clientX - r.left) * canvas.width / r.width;
      const y = (e.clientY - r.top) * canvas.height / r.height;
      try { M._mew_input(kind, x, y, button | 0, buttons | 0, wheel || 0); } catch (err) {}
    }
    const opt = { capture: true, passive: false };
    window.addEventListener('pointermove', (e) => {
      e.stopPropagation();
      send(0, e, 0, e.buttons, 0);
    }, opt);
    window.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target !== canvas) return;
      try { canvas.focus({ preventScroll: true }); } catch (err) {}
      send(1, e, e.button, e.buttons, 0);
      if (e.pointerType !== 'mouse') e.preventDefault();
    }, opt);
    window.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      send(2, e, e.button, e.buttons, 0);
    }, opt);
    window.addEventListener('pointercancel', (e) => {
      e.stopPropagation();
      send(2, e, e.button, 0, 0);
    }, opt);
    window.addEventListener('wheel', (e) => {
      if (e.target !== canvas) return;
      e.stopPropagation();
      e.preventDefault();
      send(3, e, 0, 0, e.deltaY);
    }, opt);
    window.addEventListener('contextmenu', (e) => { if (e.target === canvas) e.preventDefault(); }, opt);
  })();

  // ------------------------------------------------------------------ logging
  const logs = [];
  let logRing = 0;
  window.mewLogs = logs;
  let logListeners = [];
  window.mewLog = function (level, msg) {
    const line = String(msg);
    if (logs.length < 4000) logs.push({ t: performance.now(), level, msg: line });
    else { logs[logRing] = { t: performance.now(), level, msg: line }; logRing = (logRing + 1) % 4000; }
    if (logListeners.length) for (const f of logListeners) f(level, line);
    if (level >= 2) console.error('[mew] ' + line);
    else if (level === 1 || cfg.verboseLogs) console.log('[mew] ' + line);
  };
  window.mewOnLog = function (f) { logListeners.push(f); };

  // ------------------------------------------------------------------ file system bridge
  // Install files are answered by web/lib/vfs.js (globalThis.mewVfs, loaded through --pre-js
  // so it also exists inside the pthread workers). Saves and settings are real files in
  // Emscripten's MEMFS/IDBFS and never reach this bridge.
  let gamedirWeb = null;
  let mod = null;
  let gpakPromise = null;

  function ensureVfs() {
    if (!window.mewVfs) return Promise.reject(new Error('vfs.js not loaded'));
    if (!gpakPromise) gpakPromise = window.mewVfs.ensureGpak();
    return gpakPromise;
  }
  window.mewSetGameDir = function (s) { gamedirWeb = s; if (window.mewVfs) window.mewVfs.setGameDir(s); };
  window.mewImageReady = function () { return (window.mewImageBytes || 0) > 0; };


  // ------------------------------------------------------------------ thread-targeted VFS bridge
  // The wasm module (main thread) answers file queries that pthread workers send through
  // emscripten's thread-provider proxies. vfs.js inside a worker has no shared archive state;
  // route every query to the main thread's vfs instance, where fetch/HTTP Range works.
  window.mewModule = null;
  Object.defineProperty(window, '_mewModuleRef', { configurable: true, get() { return window.mewModule; } });
  window.mewVfsExistsFromAnyThread = function (path) {
    return window.mewVfs ? window.mewVfs.exists(path) : 0;
  };
  window.mewVfsSizeFromAnyThread = function (path) {
    return window.mewVfs ? window.mewVfs.size(path) : -1;
  };
  window.mewVfsReadFromAnyThread = async function (path, off, len, dst) {
    if (!window.mewVfs) return -1;
    let heapU8 = null;
    try { heapU8 = window.mewModule ? window.mewModule.HEAPU8 : null; } catch (e) {}
    return window.mewVfs.read(path, off, len, dst, heapU8);
  };

  // ------------------------------------------------------------------ frame callback
  let rafWaiters = [];
  let rafRunning = false;
  // lightweight frame statistics (window.mewPerf): frames presented per wall-clock second and the
  // average time spent inside a wasm frame vs. waiting for the next animation frame.
  const perf = { frames: 0, t0: performance.now(), winT: performance.now(), winN: 0, busyMs: 0, waitMs: 0, lastResolve: 0, fps: 0, busyAvg: 0, waitAvg: 0 };
  window.mewPerf = perf;
  let perfLog = /[?&]perf=1\b/.test(location.search) || cfg.verboseLogs;
  function rafTick(ts) {
    const ws = rafWaiters; rafWaiters = [];
    const now = performance.now();
    if (perf.lastResolve) perf.waitMs += now - perf.lastResolve;
    perf.lastResolve = now;
    for (const w of ws) w(ts);
    if (rafRunning) requestAnimationFrame(rafTick);
  }
  window.mewYieldFrame = function () {
    const now = performance.now();
    if (perf.lastResolve) perf.busyMs += now - perf.lastResolve;
    perf.frames++; perf.winN++;
    if (now - perf.winT >= 5000) {
      const dt = (now - perf.winT) / 1000;
      perf.fps = perf.winN / dt;
      perf.busyAvg = perf.winN ? perf.busyMs / perf.winN : 0;
      perf.waitAvg = perf.winN ? perf.waitMs / perf.winN : 0;
      if (perfLog) console.log('[perf] fps=' + perf.fps.toFixed(1) + ' busy=' + perf.busyAvg.toFixed(1) + 'ms wait=' + perf.waitAvg.toFixed(1) + 'ms frames=' + perf.frames
        + ' memMB=' + (window.mewModule ? Math.round(window.mewModule.HEAPU8.length / 1048576) : 0));
      perf.winT = now; perf.winN = 0; perf.busyMs = 0; perf.waitMs = 0;
    }
    return new Promise(resolve => {
      if (!rafRunning) { rafRunning = true; requestAnimationFrame(rafTick); }
      rafWaiters.push(resolve);
    });
  };
  if (/[?&]evloop=1\b/.test(location.search)) {
    window.__msgN = 0; window.addEventListener('message', () => { window.__msgN++; });
    setInterval(() => { const R = window.__vfsR || {}; console.log('[evloop] vfs.n=' + (R.n||0) + ' pendingYields=' + rafWaiters.length + ' running=' + rafRunning + ' msgN=' + window.__msgN + ' mbN=' + (self.__mbN||0)); }, 1000);
  }
  window.mewNowMs = function () { return performance.now(); };

  // ------------------------------------------------------------------ input
  // Mewgenics uses SDL3 events. The emscripten SDL3 (3.4.2) maps DOM mouse/keyboard events
  // onto its own canvas listeners once SDL_Init has run; the glue only makes sure the canvas
  // keeps keyboard focus and the context menu/wheel do not scroll the page.
  function installPageInput(canvas) {
    canvas.tabIndex = 0;
    canvas.addEventListener('mousedown', () => canvas.focus());
    canvas.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('keydown', e => {
      if (['Tab', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Backspace'].includes(e.key)) e.preventDefault();
    }, { passive: false });
  }

  // ------------------------------------------------------------------ saves
  // The guest writes real files under /user (w64_userdir). Flush them into IndexedDB every
  // few seconds and on page hide so progress survives a reload.
  let saveSyncing = false;
  function flushSaves(reason) {
    if (!mod || !window.mewSavesReady || saveSyncing) return;
    saveSyncing = true;
    try {
      mod.FS.syncfs(false, (err) => {
        saveSyncing = false;
        if (err) window.mewLog(1, 'syncfs error: ' + err);
        else window.mewLog(0, 'saves flushed (' + reason + ')');
        window.mewLastSync = { t: performance.now(), reason, ok: !err };
      });
    } catch (e) { saveSyncing = false; }
  }
  let saveTimer = null;
  function startSaveSync() {
    if (saveTimer) return;
    saveTimer = setInterval(() => flushSaves('timer'), 5000);
    window.addEventListener('pagehide', () => flushSaves('pagehide'));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSaves('hidden'); });
  }

  // ------------------------------------------------------------------ PE image mapping
  // The rebased Mewgenics.exe (ImageBase 0x10000000, prepared by tools/prep_exe.py) is mapped
  // into the wasm linear-memory window exactly like the Windows loader would: headers at the
  // base, then every section at base+RVA, zero-filling the rest of the image.
  function mapPeImage(fileBytes, base) {
    const dv = new DataView(fileBytes.buffer, fileBytes.byteOffset, fileBytes.byteLength);
    const pe = dv.getUint32(0x3c, true);
    if (dv.getUint32(pe, true) !== 0x00004550) throw new Error('not a PE image');
    const nsec = dv.getUint16(pe + 6, true), optsz = dv.getUint16(pe + 20, true);
    const opt = pe + 24;
    const imageBase = Number(dv.getBigUint64(opt + 24, true));
    const sizeOfImage = dv.getUint32(opt + 56, true), sizeOfHeaders = dv.getUint32(opt + 60, true);
    if (imageBase !== base) throw new Error('Mewgenics.exe is not rebased (ImageBase 0x' + imageBase.toString(16) + ')');
    const heap = mod.HEAPU8;
    if (heap.length < base + sizeOfImage) throw new Error('wasm memory too small for the image window');
    heap.fill(0, base, base + sizeOfImage);
    heap.set(fileBytes.subarray(0, sizeOfHeaders), base);
    let sh = opt + optsz;
    for (let i = 0; i < nsec; i++, sh += 40) {
      const vsize = dv.getUint32(sh + 8, true), va = dv.getUint32(sh + 12, true);
      const rsize = dv.getUint32(sh + 16, true), raw = dv.getUint32(sh + 20, true);
      const n = Math.min(rsize, vsize || rsize);
      if (raw && n) heap.set(fileBytes.subarray(raw, raw + n), base + va);
    }
    window.mewImageInfo = { imageBase, sizeOfImage, sections: nsec };
  }

  // ------------------------------------------------------------------ wasm delivery (single file or 19.8 MB chunks)
  // The static-host bundle stores mew.wasm either as one file or as mew.wasm.part000..partNNN
  // next to a mew.wasm.manifest.json ({chunks:[{name,offset,size}], size}) so every part fits under
  // jsDelivr's 20 MB file limit. Chunked delivery does not need HTTP Range support: each part is
  // fetched as a full file and assembled in memory.
  function wasmDirUrl() {
    if (cfg.wasmDir) return new URL(String(cfg.wasmDir).replace(/\/?$/, '/'), location.href).href;
    const m = /^(.*\/)([^/?#]+)([?#].*)?$/.exec(cfg.wasmUrl || 'mew.js');
    return new URL(m ? m[1] : '', location.href).href;
  }
  // Fetch one URL as bytes, reporting download progress to the loading screen when available.
  async function fetchBytes(url, onProgress) {
    const r = await fetch(url);
    if (!r.ok) throw new Error('fetch failed ' + url + ' ' + r.status);
    if (r.body && r.body.getReader && onProgress) {
      const reader = r.body.getReader();
      const chunks = [];
      let loaded = 0;
      for (;;) {
        const st = await reader.read();
        if (st.done) break;
        if (st.value && st.value.length) { chunks.push(st.value); loaded += st.value.length; onProgress(loaded); }
      }
      const out = new Uint8Array(loaded);
      let o = 0;
      for (const c of chunks) { out.set(c, o); o += c.length; }
      return out;
    }
    const buf = new Uint8Array(await r.arrayBuffer());
    if (onProgress) onProgress(buf.length);
    return buf;
  }
  function loadPartProgress(url) { return (loaded) => { if (window.mewLoad && window.mewLoad.partProgress) window.mewLoad.partProgress(url, loaded); }; }
  function loadPartDone(url, size) { if (window.mewLoad && window.mewLoad.partDone) window.mewLoad.partDone(url, size); }

  async function fetchWasmChunks(manifestRaw) {
    let man = manifestRaw;
    if (!man) {
      const mu = (cfg.wasmChunksManifestUrl || (cfg.wasmIndexUrl ? cfg.wasmIndexUrl : wasmDirUrl() + 'mew.wasm.manifest.json'));
      const r = await fetch(mu, { cache: 'no-store' });
      if (!r.ok) return null;
      man = await r.json();
    }
    const parts = (man.chunks || []).map(c => ({ name: c.name, offset: Number(c.offset) || 0, size: Number(c.size) || 0 }));
    if (!parts.length) return null;
    parts.sort((a, b) => a.offset - b.offset);
    let total = Number(man.size) || 0;
    const last = parts[parts.length - 1];
    if (!total) total = last.offset + last.size;
    const out = new Uint8Array(total);
    const base = wasmDirUrl();
    let done = 0;
    const CONC = 4;
    let next = 0;
    async function worker() {
      for (;;) {
        const i = next++;
        if (i >= parts.length) return;
        const p = parts[i];
        const url = new URL(p.name, base).href;
        const buf = await fetchBytes(url, loadPartProgress(url));
        if (buf.length !== p.size) throw new Error('wasm chunk size mismatch ' + url + ' ' + buf.length + ' != ' + p.size);
        out.set(buf, p.offset);
        done += buf.length;
        loadPartDone(url, buf.length);
        if (window.mewLog && (i % 2) === 0) window.mewLog(0, '[wasm] chunk ' + (i + 1) + '/' + parts.length + ' ' + (done >> 20) + '/' + (total >> 20) + ' MB');
      }
    }
    await Promise.all(Array.from({ length: Math.min(CONC, parts.length) }, worker));
    return out;
  }

  // ------------------------------------------------------------------ chunked file fetch helper
  // Fetches a URL that may be split into <base>.part000..NNN per <base>.manifest.json (also accepts
  // {chunks:[...]} directly). Returns the assembled Uint8Array, or null when the URL is not chunked.
  async function fetchChunked(baseUrl, manifestUrl) {
    let man = null;
    for (const mu of [manifestUrl, baseUrl + '.manifest.json']) {
      if (!mu) continue;
      try {
        const r = await fetch(mu, { cache: 'no-store' });
        if (!r.ok) continue;
        man = await r.json();
        break;
      } catch (e) {}
    }
    if (!man) return null;
    let chunks = null, total = 0;
    const baseName = String(baseUrl).split('/').pop().split('?')[0];
    for (const f of (man.files || [])) {
      const nm = String(f.path || '').split('/').pop();
      if (nm === baseName) { chunks = f.chunks; total = Number(f.size) || 0; break; }
    }
    // exe manifest written next to <exe>.partNNN has only {size, chunks:[{name, offset, size}]}
    if (!chunks && man.chunks && (!man.path || String(man.path).split('/').pop() === baseName || /Mewgenics\.exe$/i.test(String(man.path) + baseName))) chunks = man.chunks;
    if (!chunks && man.chunks) chunks = man.chunks;
    if (!chunks || !chunks.length) return null;
    chunks = chunks.map(c => ({ name: c.name, offset: Number(c.offset) || 0, size: Number(c.size) || 0 })).sort((a, b) => a.offset - b.offset);
    if (!total) { const l = chunks[chunks.length - 1]; total = l.offset + l.size; }
    const out = new Uint8Array(total);
    const dir = baseUrl.replace(/[^/]*$/, '');
    let next = 0;
    async function worker() {
      for (;;) {
        const i = next++;
        if (i >= chunks.length) return;
        const c = chunks[i];
        const u = new URL(c.name, dir).href;
        const b = await fetchBytes(u, loadPartProgress(u));
        if (b.length !== c.size) throw new Error('chunk size mismatch ' + u);
        out.set(b, c.offset);
        loadPartDone(u, b.length);
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, chunks.length) }, worker));
    return out;
  }
  async function fetchMaybeChunked(baseUrl, manifestUrl) {
    const ch = await fetchChunked(baseUrl, manifestUrl || (cfg.gpakManifestUrl && /resources\.gpak$/i.test(baseUrl) ? cfg.gpakManifestUrl : null));
    if (ch) return ch;
    const b = await fetchBytes(baseUrl, loadPartProgress(baseUrl));
    loadPartDone(baseUrl, b.length);
    return b;
  }

  // ------------------------------------------------------------------ main
  async function boot() {
    const canvas = document.getElementById('canvas');
    const status = document.getElementById('status');
    const setStatus = s => { if (status) status.textContent = s; };
    const stage = s => { if (window.mewLoad && window.mewLoad.stage) window.mewLoad.stage(s); };
    try {
      if (window.mewLoad && window.mewLoad.ready) {
        stage('Reading part manifests\u2026');
        await window.mewLoad.ready;
      }
      // SharedArrayBuffer part cache for resources.gpak: the SAB is created before the module is
      // instantiated so the pthread workers created during instantiation receive it (each part is
      // downloaded once and shared between the page and all workers). The page-side vfs.js only
      // exists once the module factory has run, so it attaches to the SAB right after instantiation.
      let spcDesc = null;
      if (window.mewLoad && window.mewLoad.createPartCache) {
        try {
          const spc = await window.mewLoad.createPartCache();
          if (spc) { spcDesc = spc; window.mewSpcSab = spc.sab; }
        } catch (e) { console.warn('part cache setup failed: ' + e); }
      }
      stage('Loading runtime\u2026');
      if (typeof window.MEWGENICS_MODULE_FACTORY !== 'function') throw new Error('mew.js not loaded');
      // Chunked wasm delivery (static host / jsDelivr): explicit list or mew.wasm.manifest.json.
      let wasmBinary = null;
      try {
        if (cfg.wasmChunks) {
          wasmBinary = await fetchWasmChunks({ chunks: cfg.wasmChunks, size: cfg.wasmSize });
        } else if (cfg.wasmChunkedAuto !== false) {
          wasmBinary = await fetchWasmChunks(null);
          if (wasmBinary) window.mewLog(0, '[wasm] loaded chunked binary ' + wasmBinary.length + ' bytes');
        }
      } catch (e) {
        window.mewLog(1, '[wasm] chunk load failed (' + (e && e.message) + '), trying single file');
        wasmBinary = null;
      }
      const modArgs = {
        canvas,
        noInitialRun: true,
        locateFile: (p) => wasmDirUrl() + p,
        print: (t) => window.mewLog(0, t),
        printErr: (t) => window.mewLog(1, t),
        mewGlue: {
          yieldFrame: () => window.mewYieldFrame(),
          now: () => window.mewNowMs(),
        },
      };
      if (wasmBinary) modArgs.wasmBinary = wasmBinary;
      mod = await window.MEWGENICS_MODULE_FACTORY(modArgs);
      window.mewModule = mod;
      if (spcDesc && window.mewVfs && window.mewVfs.setPartCache) {
        try {
          if (!window.mewVfs.setPartCache(spcDesc)) console.warn('part cache not attached');
        } catch (e) { console.warn('part cache setup failed: ' + e); }
        const ws = window.__mewWorkers || [];
        for (let i = 0; i < ws.length; i++) { try { ws[i].postMessage({ __mewSpc: spcDesc.sab }); } catch (e) {} }
      }
      stage('Preparing filesystem\u2026');
      await ensureVfs();
      // /user is a persistent directory (IDBFS backed by IndexedDB), pre-populated from the
      // previous session before the guest starts. /game is the (virtual) install dir.
      try {
        mod.FS.mkdir(cfg.saveRoot);
        mod.FS.mount(mod.IDBFS, {}, cfg.saveRoot);
        await new Promise((res, rej) => mod.FS.syncfs(true, err => err ? rej(err) : res()));
        window.mewSavesReady = true;
      } catch (e) {
        console.warn('IDBFS mount failed, saves will not persist: ' + e);
        try { mod.FS.mkdir(cfg.saveRoot); } catch (e2) {}
      }
      const gd = '/game';
      try { mod.FS.mkdir(gd); } catch (e) {}
      window.mewSetGameDir(gd);
      stage('Loading game executable\u2026');
      const bytes = await fetchMaybeChunked(cfg.exeUrl, cfg.exeManifestUrl || null);
      mapPeImage(bytes, 0x10000000);
      window.mewImageBytes = bytes.length;
      installPageInput(canvas);
      stage('Loading game data\u2026');
      if (window.mewLoad && window.mewLoad.markStarted) window.mewLoad.markStarted();
      // wasm64: call the exported entry directly with a BigInt pointer (cwrap passes JS numbers to
      // i64 parameters); wasm32: plain cwrap.
      let start = null;
      if (window.MEW_WASM64 && typeof mod._mew_start === 'function' && typeof mod.stackSave === 'function') {
        start = (s) => { const p = s.length + 8; const st = mod.stackSave(); const b = mod.stackAlloc(p); mod.stringToUTF8(s, b, p); try { return mod._mew_start(BigInt(b)); } finally { mod.stackRestore(st); } };
      } else if (mod.cwrap) {
        start = mod.cwrap('mew_start', 'number', ['string']);
      }
      const rc = start ? await start(gd) : -1;
      window.mewLog(0, 'mew_start -> ' + rc);
      setStatus('');
      startSaveSync();
    } catch (e) {
      console.error(e);
      setStatus('Error: ' + e.message);
      if (window.mewLoad && window.mewLoad.showError) { try { window.mewLoad.showError(e.message); } catch (e2) {} }
      window.mewLog(2, 'boot error: ' + (e && e.stack || e));
    }
  }

  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', boot);
  else boot();

  // test hooks (CDP / headless)
  // TEMP probe: set worker index via broadcast? (see vfs.js __setIdx)
  window.mewTest = {
    logs: () => logs,
    logText: () => logs.map(l => l.msg).join('\n'),
    module: () => mod,
    gpak: () => (window.mewVfs ? window.mewVfs.gpak : null),
    flushSaves: (r) => flushSaves(r || 'test'),
    fs: () => (mod ? mod.FS : null),
    // memory helpers for tests (no semicolons needed in --script eval strings)
    u32: (a) => mod ? mod.HEAPU32[a >>> 2] : -1,
    // wasm64: HEAPU64 holds pointer-sized values (8-byte strides); wasm32: two 32-bit halves
    u64: (a) => { if (!mod) return -1; if (window.MEW_WASM64) { return Number(mod.HEAPU64[a >>> 3]); } return mod.HEAPU32[a >>> 2] + mod.HEAPU32[(a >>> 2) + 1] * 4294967296; },
    w32: (a, v) => { if (mod) mod.HEAPU32[a >>> 2] = v; },
    utf8: (a, n) => { if (!mod) return ''; return new TextDecoder().decode(mod.HEAPU8.subarray(a, a + (n || 64))); },
    // evaluate arbitrary JS with statements (the CDP script splits on ';')
    run: (code) => { try { return Function('"use strict";' + code)(); } catch (e) { return 'ERR ' + e; } },
  };
})();
