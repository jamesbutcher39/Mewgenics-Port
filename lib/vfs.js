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

