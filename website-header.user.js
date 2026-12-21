// ==UserScript==
// @name         Header
// @namespace    http://tampermonkey.net/
// @version      1.0.20
// @description  Quantum Silk — ابریشم کوانتومی، هماهنگ بین تب‌ها
// @author       You
// @match        http://45.132.172.161:3006/
// @icon         https://www.google.com/s2/favicons?sz=64&domain=172.161
// @grant        none
// @changelog    1.0.20: Replace Time Fabric with Quantum Silk (model 34).
// @downloadURL  none
// ==/UserScript==

(function () {
  'use strict';
  if (window.__sgHeaderV15) return;
  window.__sgHeaderV15 = true;
  const STYLE_ID = 'soft-glass-header-style';
  const LAYER_ID = 'sg-anim-layer';
  const VERSION = '20-34';
  const EPOCH = 1700000000000;
  const TAU = Math.PI * 2;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const CSS = `
    #header.MuiAppBar-root{background:linear-gradient(90deg,transparent,rgba(255,255,255,.22),transparent) 0 0/100% 1px no-repeat,linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,255,255,0) 45%),linear-gradient(90deg,rgba(4,10,20,.12),transparent 14%,transparent 86%,rgba(4,10,20,.12)),linear-gradient(100deg,#1c2b3b 0%,#213245 55%,#242d4a 100%)!important;overflow:hidden!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;border-bottom:none!important;box-shadow:none!important;filter:none!important;}
    #header .MuiToolbar-root{background:transparent!important;background-image:none!important;box-shadow:none!important;}
    #header.MuiAppBar-root::after{content:none!important;display:none!important;}
    #header.MuiAppBar-root>*:not(#sg-anim-layer){position:relative!important;z-index:1!important;}
    #header .MuiIconButton-root,#header .MuiButton-root{transition:background-color .2s ease,box-shadow .2s ease!important;}
    #header :is(.MuiButtonBase-root,.MuiIconButton-root,.MuiButton-root,.MuiLink-root,.MuiTypography-root,.MuiTab-root,.MuiChip-root,button,a,[role="button"],[role="tab"]):hover{background-color:transparent!important;background-image:none!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;}
    #header :is(.MuiButtonBase-root,.MuiIconButton-root,.MuiButton-root,.MuiLink-root,.MuiTypography-root,.MuiTab-root,.MuiChip-root,button,a,[role="button"],[role="tab"]):hover::before,#header :is(.MuiButtonBase-root,.MuiIconButton-root,.MuiButton-root,.MuiLink-root,.MuiTypography-root,.MuiTab-root,.MuiChip-root,button,a,[role="button"],[role="tab"]):hover::after{background-color:transparent!important;background-image:none!important;box-shadow:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;}
    #header .MuiIconButton-root:focus-visible,#header .MuiButton-root:focus-visible{box-shadow:inset 0 0 0 2px rgba(125,211,252,.55)!important;}
    #sg-anim-layer{position:absolute!important;inset:0!important;overflow:hidden!important;pointer-events:none!important;z-index:0!important;contain:paint!important;}
    #sg-anim-layer>canvas{display:block!important;position:absolute!important;inset:0!important;width:100%!important;height:100%!important;pointer-events:none!important;}
  `;

  let fx = null, scrolling = false, scrollTimer = 0;
  let focused = document.hasFocus ? document.hasFocus() : true;
  const isPaused = () => document.hidden || scrolling || !focused || motion.matches;
  function applyPause() { if (fx) fx.setPaused(isPaused()); }

  function createFx(layer, header) {
    const canvas = layer.querySelector('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return { header, layer, setPaused() {}, destroy() {} };
    let w = 0, h = 0, dead = false, paused = true, raf = 0, last = 0;
    let ro = null, resizeTimer = 0, rect = null;
    let samples = 0, costSum = 0, warmup = 30, level = 0;
    const m = { x: 0, y: 0, tx: 0, ty: 0, a: 0, on: false };
    let cols = 0, bx, py;
    const now = () => (Date.now() - EPOCH) / 1000;
    const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

    function fitGrid() {
      // Sampling density adapts to rendering cost without changing the layout.
      const spacing = level ? 8 : 4;
      cols = Math.ceil(w / spacing) + 3;
      bx = new Float32Array(cols);
      py = new Float32Array(cols);
      for (let i = 0; i < cols; i++) bx[i] = i * spacing - 5;
    }
    function draw(t, dt, staticMode) {
      if (!w || !h || dead || !bx) return;
      ctx.clearRect(0, 0, w, h);
      if (staticMode) m.a = 0;
      else {
        const blend = 1 - Math.exp(-dt / 105);
        m.x += (m.tx - m.x) * blend;
        m.y += (m.ty - m.y) * blend;
        m.a += ((m.on ? 1 : 0) - m.a) * blend;
        if (!m.on && m.a < .005) m.a = 0;
      }
      const scale = h / 80;
      const phase = rate => (t * rate) % TAU;
      function force(x, y) {
        if (!m.a) return 0;
        const dx = x - m.x, dy = y - m.y;
        const d2 = dx * dx + dy * dy;
        return d2 < 39000 ? Math.exp(-d2 / 6500) * m.a : 0;
      }
      function light(r, alpha) {
        if (alpha < .001) return;
        const v = ctx.createRadialGradient(m.x, m.y, 0, m.x, m.y, r);
        v.addColorStop(0, `rgba(173,216,255,${alpha})`);
        v.addColorStop(1, 'rgba(173,216,255,0)');
        ctx.fillStyle = v; ctx.fillRect(m.x-r, m.y-r, r*2, r*2);
      }
      function trace() {
        ctx.beginPath(); ctx.moveTo(bx[0], py[0]);
        for (let i = 1; i < cols; i++) ctx.lineTo(bx[i], py[i]);
      }
      const p1=phase(.7), p2=phase(.4), p3=phase(.5);
      const rows=level?5:7, spacing=level?19:13;
      for (let j=0;j<rows;j++) {
        const jj=j*6/(rows-1);
        for(let i=-1;i<w/spacing+2;i++) {
          const x=i*spacing+3;
          let y=(10+jj*10+Math.sin(x*.018-p1+jj*.5)*9+Math.cos(x*.011+p2)*4)*scale;
          const f=force(x,y); y-=f*19*scale;
          const a=.12+.34*(.5+.5*Math.sin(x*.02-p3+jj*.7))+f*.25;
          ctx.fillStyle=`rgba(${Math.round(jj)%3===0?'201,190,255':'167,219,251'},${a})`;
          ctx.beginPath(); ctx.arc(x,y,.6+jj*.11+f*.4,0,TAU); ctx.fill();
        }
      }
      light(90,m.a*.09);
    }

    function frame(ms) {
      raf = 0;
      if (dead || paused || !layer.isConnected) return;
      raf = requestAnimationFrame(frame);
      const minDt = (m.on || m.a > .01) ? (level ? 32 : 16) : (level ? 50 : 28);
      const dt = last ? ms - last : 33;
      if (last && dt < minDt - 2) return;
      last = ms;
      const start = performance.now();
      draw(now(), clamp(dt, 1, 100), false);
      if (!level) {
        if (warmup > 0) warmup--;
        else {
          costSum += performance.now() - start;
          if (++samples >= 90) {
            if (costSum / samples > 4) { level = 1; fitGrid(); }
            samples = 0; costSum = 0;
          }
        }
      }
    }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; last = 0; }
    function start() { if (!raf && !dead && !paused && w && h) raf = requestAnimationFrame(frame); }
    function relayout() {
      if (dead) return;
      const nw = header.clientWidth, nh = header.clientHeight;
      rect = null;
      if (!nw || !nh || (nw === w && nh === h)) return;
      w = nw; h = nh;
      const dpr = w > 1200 ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      fitGrid();
      draw(motion.matches ? 0 : now(), 0, true);
      start();
    }
    function onMove(e) {
      if (e.pointerType === 'touch' || motion.matches) return;
      if (!focused) { focused = true; applyPause(); }
      if (!m.on || !rect) rect = header.getBoundingClientRect();
      m.tx = e.clientX - rect.left; m.ty = e.clientY - rect.top;
      if (!m.on && m.a < .01) { m.x = m.tx; m.y = m.ty; }
      m.on = true;
    }
    function onLeave() { m.on = false; rect = null; }
    function setPaused(p) {
      paused = p;
      if (p) { stop(); onLeave(); m.a = 0; if (motion.matches) draw(0, 0, true); }
      else { draw(now(), 0, true); start(); }
    }
    function destroy() {
      if (dead) return;
      dead = true; stop();
      if (ro) ro.disconnect();
      clearTimeout(resizeTimer);
      header.removeEventListener('pointermove', onMove);
      header.removeEventListener('pointerleave', onLeave);
      header.removeEventListener('pointercancel', onLeave);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('blur', onLeave);
      window.removeEventListener('resize', scheduleResize);
    }
    function scheduleResize() {
      rect = null;
      if (resizeTimer) return;
      resizeTimer = setTimeout(() => { resizeTimer = 0; relayout(); }, 120);
    }
    relayout();
    if (window.ResizeObserver) { ro = new ResizeObserver(scheduleResize); ro.observe(header); }
    window.addEventListener('resize', scheduleResize, { passive: true });
    header.addEventListener('pointermove', onMove, { passive: true });
    header.addEventListener('pointerleave', onLeave, { passive: true });
    header.addEventListener('pointercancel', onLeave, { passive: true });
    document.documentElement.addEventListener('mouseleave', onLeave, { passive: true });
    window.addEventListener('blur', onLeave);
    return { header, layer, setPaused, destroy, invalidate() { rect = null; } };
  }
  function ensureStyle() {
    let s = document.getElementById(STYLE_ID);
    if (!s) { s = document.createElement('style'); s.id = STYLE_ID; (document.head || document.documentElement).appendChild(s); }
    if (s.getAttribute('data-v') !== VERSION) { s.textContent = CSS; s.setAttribute('data-v', VERSION); }
  }
  function ensure() {
    ensureStyle();
    const hd = document.querySelector('#header');
    let layer = document.getElementById(LAYER_ID);
    if (!hd) { if (fx) { fx.destroy(); fx = null; } return; }
    if (fx && fx.header === hd && fx.layer === layer && layer && layer.parentElement === hd) return;
    if (fx) { fx.destroy(); fx = null; }
    if (layer) layer.remove();
    if (getComputedStyle(hd).position === 'static') hd.style.position = 'relative';
    layer = document.createElement('div'); layer.id = LAYER_ID;
    layer.setAttribute('aria-hidden', 'true');
    layer.appendChild(document.createElement('canvas'));
    hd.prepend(layer);
    fx = createFx(layer, hd); applyPause();
  }
  function intact() {
    const l = document.getElementById(LAYER_ID), s = document.getElementById(STYLE_ID);
    return !!(fx && l && fx.layer === l && l.parentElement === fx.header && fx.header.id === 'header' && s && s.getAttribute('data-v') === VERSION);
  }
  function guard() { if (!intact()) ensure(); setTimeout(guard, intact() ? 1500 : 400); }
  guard();
  window.addEventListener('hashchange', () => setTimeout(() => { if (!intact()) ensure(); }, 300));
  function onScroll() {
    if (fx && fx.invalidate) fx.invalidate();
    if (!scrolling) { scrolling = true; applyPause(); }
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => { scrolling = false; applyPause(); }, 300);
  }
  window.addEventListener('scroll', onScroll, { capture: true, passive: true });
  window.addEventListener('wheel', onScroll, { passive: true });
  window.addEventListener('focus', () => { focused = true; applyPause(); });
  window.addEventListener('blur', () => { focused = false; applyPause(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) focused = document.hasFocus ? document.hasFocus() : true; applyPause(); });
  if (motion.addEventListener) motion.addEventListener('change', applyPause);
  else if (motion.addListener) motion.addListener(applyPause);
})();
