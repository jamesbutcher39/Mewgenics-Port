/* TEMPORARY diagnostic GL instrumentation (?glcap=1) - wraps the WebGL2 context as soon as it is
 * created so the wasm GL bridge is observed. Not part of the port. */
(function () {
  if (window.__gldInstalled) return;
  window.__gldInstalled = true;
  if (!/[?&]glcap=1\b/.test(location.search)) return;
  const origGet = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    const ctx = origGet.call(this, type, attrs);
    if (ctx && (type === 'webgl2' || type === 'webgl' || type === 'experimental-webgl')) {
      try { install(ctx); } catch (e) { console.log('[gldbg] install err ' + e); }
    }
    return ctx;
  };
  function install(ctx) {
    const D = window.__GLD = {
      ctx, shaders: new Map(), progs: new Map(), nextS: 1, nextP: 1, unames: new WeakMap(),
      counts: {}, uploads: [], uploadKeys: {}, drawList: [], cap: false, snap: null, capN: 0,
      curUnit: 0, bound2D: new Map(), boundArr: new Map(), texInfo: new WeakMap(),
      lastClearColor: null, lastClear: null, curProg: null, blitCap: false, lastBlit: null
    };
    const wrap = (name, fn) => {
      if (typeof ctx[name] !== 'function') return;
      const o = ctx[name].bind(ctx);
      ctx[name] = function (...a) { return fn(o, a); };
    };
    wrap('createShader', (o, a) => { const s = o(...a); D.shaders.set(s, { id: D.nextS++ }); return s; });
    wrap('shaderSource', (o, a) => {
      const sh = D.shaders.get(a[0]);
      if (sh && sh.src === undefined) {
        try { const src = a[1]; sh.src = (typeof src === 'string') ? src : Array.prototype.map.call(src, x => String(x)).join(''); } catch (e) {}
      }
      return o(...a);
    });
    wrap('createProgram', (o, a) => { const p = o(...a); D.progs.set(p, { id: D.nextP++, sh: [], linked: false }); return p; });
    wrap('attachShader', (o, a) => { const p = D.progs.get(a[0]), s = D.shaders.get(a[1]); if (p && s) p.sh.push(s.id); return o(...a); });
    wrap('linkProgram', (o, a) => { const r = o(...a); const p = D.progs.get(a[0]); if (p) p.linked = ctx.getProgramParameter(a[0], ctx.LINK_STATUS); return r; });
    wrap('getUniformLocation', (o, a) => {
      const l = o(...a);
      if (l) { let m = D.unames.get(a[0]); if (!m) { m = new Map(); D.unames.set(a[0], m); } m.set(l, String(a[1])); }
      if (D.initTrack && D.initLog.length < 500) { const p = D.progs.get(a[0]); D.initLog.push({ fn: 'loc', p: p ? p.id : 0, n: String(a[1]), ok: !!l }); }
      return l;
    });
    wrap('useProgram', (o, a) => {
      D.curProg = a[0];
      if (D.track) { const p = D.progs.get(a[0]); if (D.plog.length < 60) D.plog.push(p ? p.id : 0); }
      if (D.initTrack && D.initLog.length < 500) { const p = D.progs.get(a[0]); D.initLog.push({ fn: 'use', p: p ? p.id : 0 }); }
      if (D.freOn) { const p = D.progs.get(a[0]); if (D.frame.length < 200) D.frame.push({ t: 'use', p: p ? p.id : 0 }); }
      return o(...a);
    });
    D.ulog = []; D.plog = []; D.track = false; D.ucount = 0;
    D.initLog = []; D.initTrack = /[?&]inittrack=1\b/.test(location.search); D.initCount = 0;
    D.u1log = [];
    const ulogW = (name) => wrap(name, (o, a) => {
      if (D.initTrack && name === 'uniform1i' && D.u1log.length < 200) {
        const m = D.unames.get(D.curProg); const nm = (m && m.has(a[0])) ? m.get(a[0]) : '?';
        const p = D.progs.get(D.curProg); D.u1log.push('p' + (p ? p.id : 0) + ' ' + nm + '=' + a[1]);
      }
      if (D.track) {
        D.ucount++;
        if (D.ulog.length < 60) {
          const m = D.unames.get(D.curProg);
          const nm = (m && m.has(a[0])) ? m.get(a[0]) : '?';
          const p = D.progs.get(D.curProg);
          let data = null;
          try {
            if (a.length > 2 && a[2] && typeof a[2] === 'object' && a[2].length !== undefined) data = Array.from(a[2].subarray(a[3] || 0, (a[3] || 0) + Math.min(4, a[4] || 16)));
            else if (a.length > 2 && typeof a[2] === 'number') data = a.slice(1, 5);
            else if (a.length === 2 && a[1] && typeof a[1] === 'object') data = Array.from(a[1]).slice(0, 4);
            else data = a.slice(1, 5).map(x => typeof x === 'number' ? x : typeof x);
          } catch (e) { data = 'ERR'; }
          D.ulog.push({ p: p ? p.id : 0, fn: name, n: nm, d: data });
        }
      }
      return o(...a);
    });
    ['uniform1i','uniform1f','uniform1iv','uniform1fv','uniform2f','uniform2fv','uniform3f','uniform3fv','uniform4f','uniform4fv','uniformMatrix2x4fv','uniformMatrix4fv','uniformMatrix3fv'].forEach(ulogW);
    wrap('activeTexture', (o, a) => {
      D.curUnit = a[0] - 0x84C0;
      if (D.freOn && D.frame.length < 200) D.frame.push({ t: 'at', u: D.curUnit });
      return o(...a);
    });
    wrap('bindTexture', (o, a) => {
      const tgt = a[0], tex = a[1];
      if (tgt === 0x0DE1) { if (tex) D.bound2D.set(D.curUnit, tex); else D.bound2D.delete(D.curUnit); }
      else if (tgt === 0x8C1A) { if (tex) D.boundArr.set(D.curUnit, tex); else D.boundArr.delete(D.curUnit); }
      if (D.freOn && D.frame.length < 200) D.frame.push({ t: 'bt', u: D.curUnit, tgt, tex: tex ? (D.texInfo.get(tex) || { t: 1 }) : 0 });
      return o(...a);
    });
    const texW = (name) => wrap(name, (o, a) => {
      try {
        const tgt = a[0];
        const tex = tgt === 0x8C1A ? D.boundArr.get(D.curUnit) : D.bound2D.get(D.curUnit);
        let info;
        if (name === 'texImage2D') info = { name, tgt, level: a[1], ifmt: a[2], w: a[3], h: a[4], fmt: a[6], type: a[7], src: typeof a[8] === 'number' ? a[8] : -1 };
        else if (name === 'texSubImage2D') info = { name, tgt, level: a[1], x: a[2], y: a[3], w: a[4], h: a[5], fmt: a[6], type: a[7] };
        else if (name === 'texImage3D') info = { name, tgt, level: a[1], ifmt: a[2], w: a[3], h: a[4], d: a[5], fmt: a[7], type: a[8] };
        else if (name === 'texSubImage3D') info = { name, tgt, level: a[1], x: a[2], y: a[3], z: a[4], w: a[5], h: a[6], d: a[7], fmt: a[8], type: a[9] };
        else if (name === 'compressedTexImage2D') info = { name, tgt, level: a[1], ifmt: a[2], w: a[3], h: a[4], size: a[6] };
        else if (name === 'compressedTexImage3D') info = { name, tgt, level: a[1], ifmt: a[2], w: a[3], h: a[4], d: a[5], size: a[7] };
        else if (name === 'compressedTexSubImage2D') info = { name, tgt, level: a[1], x: a[2], y: a[3], w: a[4], h: a[5], ifmt: a[6], size: a[8] };
        else if (name === 'compressedTexSubImage3D') info = { name, tgt, level: a[1], x: a[2], y: a[3], z: a[4], w: a[5], h: a[6], d: a[7], ifmt: a[8], size: a[10] };
        else if (name === 'texStorage2D') info = { name, tgt, levels: a[1], ifmt: a[2], w: a[3], h: a[4] };
        else if (name === 'texStorage3D') info = { name, tgt, levels: a[1], ifmt: a[2], w: a[3], h: a[4], d: a[5] };
        else info = { name };
        info.unit = D.curUnit;
        const key = JSON.stringify(info);
        if (!D.uploadKeys[key]) { D.uploadKeys[key] = 1; if (D.uploads.length < 60) D.uploads.push(info); }
        if (tex && info.w !== undefined) { const cur = D.texInfo.get(tex) || {}; D.texInfo.set(tex, Object.assign(cur, info)); }
      } catch (e) {}
      return o(...a);
    });
    ['texImage2D','texSubImage2D','texImage3D','texSubImage3D','compressedTexImage2D','compressedTexImage3D','compressedTexSubImage2D','compressedTexSubImage3D','texStorage2D','texStorage3D'].forEach(texW);
    D.fbIds = new Map(); D.fbSeq = 1; D.fbDraw = null; D.fbRead = null; D.freOn = false; D.frame = []; D.frameDone = false;
    const fid = (fb) => { if (!fb) return 0; let id = D.fbIds.get(fb); if (!id) { id = D.fbSeq++; D.fbIds.set(fb, id); } return id; };
    const frec = (ev) => { if (D.freOn && D.frame && D.frame.length < 200) D.frame.push(ev); };
    D.fid = fid;
    wrap('clearColor', (o, a) => { D.lastClearColor = a.slice(0, 4); frec({ t: 'cc', a: a.slice(0, 4) }); return o(...a); });
    wrap('clear', (o, a) => {
      D.counts.clear = (D.counts.clear || 0) + 1;
      D.lastClear = { color: D.lastClearColor ? D.lastClearColor.slice() : null, mask: a[0], fb: fid(D.fbDraw) };
      frec({ t: 'clear', mask: a[0], fb: fid(D.fbDraw), col: D.lastClearColor ? D.lastClearColor.slice(0, 4) : null });
      return o(...a);
    });
    wrap('bindFramebuffer', (o, a) => {
      if (a[0] === 0x8D40 || a[0] === 0x8CA9) D.fbDraw = a[1] || null;
      if (a[0] === 0x8D40 || a[0] === 0x8CA8) D.fbRead = a[1] || null;
      if (a[0] === 0x8D40 || a[0] === 0x8CA9) D.curDrawFb = a[1] ? 'fbo' : 'default';
      frec({ t: 'bf', tgt: a[0], fb: fid(a[1]) });
      return o(...a);
    });
    wrap('blitFramebuffer', (o, a) => {
      D.counts.blit = (D.counts.blit || 0) + 1;
      if (D.blitCap) { D.blitCap = false; D.lastBlit = a.slice(); }
      if (D.freOn) {
        let st = 0, att = null;
        try {
          st = ctx.checkFramebufferStatus(ctx.READ_FRAMEBUFFER);
          const o1 = ctx.getFramebufferAttachmentParameter(ctx.READ_FRAMEBUFFER, ctx.COLOR_ATTACHMENT0, ctx.FRAMEBUFFER_ATTACHMENT_OBJECT_NAME);
          const ty = ctx.getFramebufferAttachmentParameter(ctx.READ_FRAMEBUFFER, ctx.COLOR_ATTACHMENT0, ctx.FRAMEBUFFER_ATTACHMENT_OBJECT_TYPE);
          att = { o: o1 ? (D.texInfo.get(o1) || 'tex') : null, ty };
        } catch (e) { att = 'ERR ' + e.message; }
        D.frame.push({ t: 'blit', a: a.slice(), srcFb: fid(D.fbRead), dstFb: fid(D.fbDraw), st, att });
        D.freOn = false; D.frameDone = true;
      }
      return o(...a);
    });
    const drawEv = (kind, a) => {
      const ev = { t: 'draw', kind, a: Array.from(a).map(x => typeof x === 'number' ? x : typeof x), fb: fid(D.fbDraw) };
      const prog = ctx.getParameter(ctx.CURRENT_PROGRAM);
      const pinfo = D.progs.get(prog);
      ev.p = pinfo ? pinfo.id : 0;
      ev.u = [];
      if (prog) {
        const nu = ctx.getProgramParameter(prog, ctx.ACTIVE_UNIFORMS);
        for (let i = 0; i < nu; i++) {
          const info = ctx.getActiveUniform(prog, i); if (!info) continue;
          const loc = ctx.getUniformLocation(prog, info.name);
          let val = null; try { val = ctx.getUniform(prog, loc); } catch (e) { val = 'ERR'; }
          if (val && typeof val === 'object' && val.length !== undefined) val = Array.from(val).slice(0, 4);
          ev.u.push(info.name + '=' + JSON.stringify(val));
        }
      }
      return ev;
    };
    wrap('drawElements', (o, a) => {
      D.counts.drawElements = (D.counts.drawElements || 0) + 1;
      if (D.freOn) { try { D.frame.push(drawEv('drawElements', a)); } catch (e) {} }
      if (D.cap) { D.cap = false; try { snapshot(a, 'drawElements'); } catch (e) { D.snap = { err: String(e) }; } }
      return o(...a);
    });
    wrap('drawArrays', (o, a) => {
      D.counts.drawArrays = (D.counts.drawArrays || 0) + 1;
      if (D.freOn) { try { D.frame.push(drawEv('drawArrays', a)); } catch (e) {} }
      if (D.cap) { D.cap = false; try { snapshot(a, 'drawArrays'); } catch (e) { D.snap = { err: String(e) }; } }
      return o(...a);
    });
    function snapshot(a, kind) {
      const prog = ctx.getParameter(ctx.CURRENT_PROGRAM);
      const pinfo = D.progs.get(prog);
      const unames = D.unames.get(prog) || new Map();
      const snap = { kind, args: Array.from(a).map(x => typeof x === 'number' ? x : typeof x), prog: pinfo ? pinfo.id : null,
        shaders: pinfo ? pinfo.sh.map(id => { for (const [, s] of D.shaders) if (s.id === id) return { id, src: s.src }; return { id }; }) : [],
        uniforms: [], attrs: [], units: [], counts: Object.assign({}, D.counts) };
      if (prog) {
        const nu = ctx.getProgramParameter(prog, ctx.ACTIVE_UNIFORMS);
        for (let i = 0; i < nu; i++) {
          const info = ctx.getActiveUniform(prog, i); if (!info) continue;
          const loc = ctx.getUniformLocation(prog, info.name); let val = null;
          try { val = ctx.getUniform(prog, loc); } catch (e) { val = 'ERR'; }
          if (val && typeof val === 'object' && val.length !== undefined) val = Array.from(val).slice(0, 16);
          snap.uniforms.push({ name: info.name, type: info.type, val });
        }
      }
      for (let i = 0; i < 4; i++) {
        const att = { i, en: ctx.getVertexAttrib(i, ctx.VERTEX_ATTRIB_ARRAY_ENABLED), size: ctx.getVertexAttrib(i, ctx.VERTEX_ATTRIB_ARRAY_SIZE),
          type: ctx.getVertexAttrib(i, ctx.VERTEX_ATTRIB_ARRAY_TYPE), stride: ctx.getVertexAttrib(i, ctx.VERTEX_ATTRIB_ARRAY_STRIDE),
          off: ctx.getVertexAttribOffset(i, ctx.VERTEX_ATTRIB_ARRAY_POINTER) };
        snap.attrs.push(att);
      }
      snap.vao = !!ctx.getParameter(ctx.VERTEX_ARRAY_BINDING);
      snap.fb = D.curDrawFb || 'default';
      snap.viewport = Array.from(ctx.getParameter(ctx.VIEWPORT));
      snap.blend = ctx.getParameter(ctx.BLEND); snap.depth = ctx.getParameter(ctx.DEPTH_TEST); snap.cull = ctx.getParameter(ctx.CULL_FACE);
      snap.colorMask = Array.from(ctx.getParameter(ctx.COLOR_WRITEMASK));
      const at = ctx.getParameter(ctx.ACTIVE_TEXTURE);
      for (let u = 0; u < 4; u++) {
        ctx.activeTexture(ctx.TEXTURE0 + u);
        const t2 = ctx.getParameter(ctx.TEXTURE_BINDING_2D);
        const ta = ctx.getParameter(ctx.TEXTURE_BINDING_2D_ARRAY);
        snap.units.push({ u, tex2d: t2 ? (D.texInfo.get(t2) || { tex: t2 }) : null, texArr: ta ? (D.texInfo.get(ta) || { tex: ta }) : null });
      }
      ctx.activeTexture(at);
      D.snap = snap;
    }
    window.__gldSnapNow = () => { D.cap = true; D.track = true; D.ulog = []; D.plog = []; D.ucount = 0; };
    window.__gldFrameStart = () => { const D = window.__GLD; D.frame = []; D.freOn = true; D.frameDone = false; return 'frame rec on'; };
  }
})();
