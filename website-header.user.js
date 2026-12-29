// ==UserScript==
// @name         Header
// @namespace    http://tampermonkey.net/
// @version      1.9.0
// @description  Micro Quantum — کوانتوم ظریف، هماهنگ بین تب‌ها
// @author       You
// @match        http://45.132.172.161:3006/
// @icon         https://www.google.com/s2/favicons?sz=64&domain=172.161
// @grant        none
// @changelog    1.0.42: Remove one upper wave row (seven total); retain amplitude, speed, chromatic sequence and ambient dots.
// @updateURL    none
// @downloadURL  none
// ==/UserScript==

(function () {
  'use strict';
  if (window.__sgHeaderV15) return;
  window.__sgHeaderV15 = true;
  const STYLE_ID = 'soft-glass-header-style';
  const LAYER_ID = 'sg-anim-layer';
  const VERSION = '42-42';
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

  let fx = null;
  const isPaused = () => document.hidden || motion.matches;
  function applyPause() { if (fx) fx.setPaused(isPaused()); }

  function createFx(layer, header) {
    const canvas = layer.querySelector('[data-sg-field=wave]');
    const background = layer.querySelector('[data-sg-field=ambient]');
    const ctx = canvas.getContext('2d');
    const bg = background.getContext('2d');
    if (!ctx) return { header, layer, setPaused() {}, destroy() {} };
    let w = 0, h = 0, dead = false, paused = true, raf = 0, last = 0;
    let ro = null, resizeTimer = 0;
    let samples = 0, costSum = 0, warmup = 30, level = 0;
    const MOTION_SPEED = 0.48;
    const WAVE_STRETCH = 1.30;
    const now = () => ((Date.now() - EPOCH) / 1000) * MOTION_SPEED;

    // Subtle full-header dots: drawn once on resize, not in the animation loop.
    // Deterministic positions avoid random flicker on tab switches.
    function drawAmbient() {
      if (!bg || !w || !h) return;
      bg.clearRect(0, 0, w, h);
      const columns = Math.max(1, Math.ceil(w / 24));
      const rows = Math.max(1, Math.ceil(h / 13));
      const rand = n => { const a = Math.sin(n * 127.1 + 311.7) * 43758.5453; return a - Math.floor(a); };
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < columns; i++) {
          const seed = j * 100003 + i * 13 + 17;
          const x = (i + .12 + .76 * rand(seed)) * w / columns;
          const y = (j + .12 + .76 * rand(seed + 1)) * h / rows;
          const radius = .38 + .30 * rand(seed + 2);
          const alpha = .045 + .040 * rand(seed + 3);
          bg.fillStyle = `rgba(${(i + j) % 5 === 0 ? '195,185,249' : '183,218,250'},${alpha})`;
          bg.beginPath(); bg.arc(x, y, radius, 0, TAU); bg.fill();
        }
      }
    }

    // A sparse, staggered chromatic wave. Five existing dots at most;
    // deterministic timing across tabs, with no extra particles or timers.
    const COLOR_INTERVAL = 8;
    const COLOR_DURATION = 2.2;
    const COLOR_STAGGER = .24;
    const COLOR_PALETTE = [[116,222,242],[116,229,204],[153,220,237],[181,171,255],[207,185,250]];
    function colorPattern(t, spacing, cell) {
      if (motion.matches) return null;
      const seconds = t / MOTION_SPEED;
      const cycle = Math.floor(seconds / COLOR_INTERVAL);
      const age = seconds - cycle * COLOR_INTERVAL;
      if (age >= COLOR_DURATION + 4 * COLOR_STAGGER) return null;
      const startTravel = cycle * COLOR_INTERVAL * MOTION_SPEED * 12;
      const startCell = Math.floor(startTravel / spacing);
      const startDrift = startTravel - startCell * spacing;
      const accents = new Array(5);
      for (let j = 0; j < 5; j++) {
        const order = cycle % 2 === 0 ? j : 4 - j;
        const progress = (age - order * COLOR_STAGGER) / COLOR_DURATION;
        if (progress <= 0 || progress >= 1) continue;
        const x = w * (.18 + .145 * j);
        // Keep the same moving dot through cell wraparound.
        const index = Math.round((x - startDrift - (j % 2) * spacing * .5) / spacing) - startCell + cell;
        accents[j] = { index, mix: Math.pow(Math.sin(Math.PI * progress), 2), rgb: COLOR_PALETTE[j] };
      }
      return accents;
    }

    // Autonomous waves only: no mouse state, listeners or particle physics.
    function draw(t) {
      if (!w || !h || dead) return;
      ctx.clearRect(0, 0, w, h);
      const scale = h / 64;
      const phase = rate => (t * rate) % TAU;
      const spacing = level ? 19 : 15;
      const p1=phase(1.25),p2=phase(.82);
      const waveK=.022/WAVE_STRETCH, pulseK=.025/WAVE_STRETCH;
      const travel=t*12, cell=Math.floor(travel/spacing), drift=travel-cell*spacing;
      const accents = colorPattern(t, spacing, cell);
      // Keep two rows above the original five, preserving their geometry.
      for(let j=-2;j<5;j++) {
        const accent = j >= 0 && accents && accents[j];
        for(let i=-2;i<Math.ceil(w/spacing)+2;i++) {
          const baseX=i*spacing+drift+(j&1)*spacing*.5;
          const baseY=h*(.53+j*.105)+Math.sin(baseX*waveK-p1+j*.65)*4.4*scale;
          const pulse=.5+.5*Math.sin(baseX*pulseK-p2+j*.63);
          const a=.13+Math.max(0,j)*.043+pulse*.14;
          if (accent && i === accent.index) {
            const base = j % 3 === 0 ? [195,185,249] : [183,218,250];
            const m = accent.mix;
            const rgb = base.map((v, k) => Math.round(v + (accent.rgb[k] - v) * m));
            ctx.fillStyle = `rgba(${rgb.join(',')},${Math.min(.66, a + .075 * m)})`;
          } else {
            ctx.fillStyle=`rgba(${j%3===0?'195,185,249':'183,218,250'},${a})`;
          }
          ctx.beginPath(); ctx.arc(baseX,baseY,.62+Math.max(0,j)*.13,0,TAU);ctx.fill();
        }
      }
    }

    function frame(ms) {
      raf = 0;
      if (dead || paused || !layer.isConnected) return;
      raf = requestAnimationFrame(frame);
      const minDt = level ? 50 : 28;
      const dt = last ? ms - last : 33;
      if (last && dt < minDt - 2) return;
      last = ms;
      const start = performance.now();
      draw(now());
      if (!level) {
        if (warmup > 0) warmup--;
        else {
          costSum += performance.now() - start;
          if (++samples >= 90) {
            if (costSum / samples > 4) { level = 1; }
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
      if (!nw || !nh || (nw === w && nh === h)) return;
      w = nw; h = nh;
      const dpr = w > 1200 ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
      background.width = canvas.width;
      background.height = canvas.height;
      if (bg) bg.setTransform(background.width / w, 0, 0, background.height / h, 0, 0);
      drawAmbient();
      draw(motion.matches ? 0 : now());
      start();
    }
    function setPaused(p) {
      if (paused === p) { if (!p) start(); else if (motion.matches) draw(0); return; }
      paused = p;
      if (p) { stop(); if (motion.matches) draw(0); }
      else { draw(now()); start(); }
    }
    function destroy() {
      if (dead) return;
      dead = true; stop();
      if (ro) ro.disconnect();
      clearTimeout(resizeTimer);
      window.removeEventListener('resize', scheduleResize);
    }
    function scheduleResize() {
      if (resizeTimer) return;
      resizeTimer = setTimeout(() => { resizeTimer = 0; relayout(); }, 120);
    }
    relayout();
    if (window.ResizeObserver) { ro = new ResizeObserver(scheduleResize); ro.observe(header); }
    window.addEventListener('resize', scheduleResize, { passive: true });
    return { header, layer, setPaused, destroy };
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
    const background = document.createElement('canvas');
    background.setAttribute('data-sg-field', 'ambient');
    const wave = document.createElement('canvas');
    wave.setAttribute('data-sg-field', 'wave');
    layer.append(background, wave);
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
  document.addEventListener('visibilitychange', applyPause);
  if (motion.addEventListener) motion.addEventListener('change', applyPause);
  else if (motion.addListener) motion.addListener(applyPause);
})();
