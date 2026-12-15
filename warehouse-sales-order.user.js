// ==UserScript==
// @name         Header 
// @namespace    http://tampermonkey.net/
// @version      1.0.10
// @description  هدر شناور گرد، بدون تغییر فضای اصلی هدر و چیدمان سایت
// @author       You
// @match        http://45.132.172.161:3006/
// @icon         https://www.google.com/s2/favicons?sz=64&domain=172.161
// @grant        none
// @changelog    1.0.10: اصلاح سازگاری با سیاست به‌روزرسانی elephant؛ حفظ محدوده اجرای نسخه اصلی و تمام اصلاحات ظاهری.
// @changelog    1.0.9: ادغام هدر گرد و شناور در فضای اصلی هدر، بدون تغییر موقعیت و ابعاد آن؛ اصلاح لایه انیمیشن، منوها، بازسازی در SPA و سازگاری با تغییر اندازه. نسخه پانزدهم: هماهنگی کامل انیمیشن بین همه‌ی تب‌ها (شفق‌ها، بازتاب نور، ذرات، شهاب همگی تابعی از ساعت مشترک سیستم‌اند و با هر بازگشت به تب دوباره هم‌زمان می‌شوند)؛ ظاهر بدون تغییر. نسخه چهاردهم: بازگشت به ظاهر و رفتار نسخه‌ی ۱۱/۱۲ (شبکه‌ی ذرات و خطوط همیشه روشن، نورافکن و واکنش به ماوس)، بدون هیچ المان جدید؛ شهاب با همان ظاهر ولی روان (روی GPU)؛ کاهش بار با نرخ فریم تطبیقی، توقف هنگام اسکرول/بی‌فوکوس/تب مخفی و کم‌کردن خودکار ذرات فقط اگر رسم سنگین شد
// @updateURL    https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/website-header.user.js
// @downloadURL  https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/website-header.user.js
// ==/UserScript==

(function () {
  'use strict';
  if (window.__sgHeaderV16) return;
  window.__sgHeaderV16 = true;

  var VERSION  = '16';
  var STYLE_ID = 'soft-glass-header-style';
  var LAYER_ID = 'sg-anim-layer';
  var LEGACY_STYLE_ID = 'float-rounded-header';
  var REDUCED  = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ------------------------------------------------------------------
   * استایل: فقط transform انیمیت می‌شود (روی GPU)
   * ------------------------------------------------------------------ */
  var CSS = [
    /* Keep the native header box and all site layout offsets untouched. Only the decorative surface is inset. */
    '#header[data-sg-header="16"]{background:#fff!important;overflow:visible!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;border-bottom-color:transparent!important;box-shadow:none!important;filter:none!important;isolation:isolate;}',
    '#header[data-sg-static]{position:relative!important;}',
    '#header[data-sg-header="16"] .MuiToolbar-root{background:transparent!important;background-image:none!important;box-shadow:none!important;}',
    /* Keep white structural backgrounds, without touching unrelated generated MUI classes. */
    'html,body,#root,#root>div,#root main,#root #main-toolbar-samian{background-color:#fff!important;}',
    '#root :is(.jss2,.jss3):has(#header,main){background-color:#fff!important;}',

    /* دکمه‌های هدر */
    '#header .MuiIconButton-root,#header .MuiButton-root{transition:background-color .2s ease,box-shadow .2s ease!important;}',
    '#header .MuiIconButton-root:hover,#header .MuiButton-root:hover{background-color:rgba(255,255,255,.10)!important;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)!important;}',
    '#header .MuiIconButton-root:focus-visible,#header .MuiButton-root:focus-visible{box-shadow:inset 0 0 0 2px rgba(125,211,252,.55)!important;}',

    /* لایه‌ی اصلی */
    '#header>#sg-anim-layer{position:absolute!important;inset:var(--sg-inset-y,0px) var(--sg-inset-x,0px)!important;width:auto!important;height:auto!important;margin:0!important;padding:0!important;overflow:hidden!important;pointer-events:none!important;z-index:-1!important;contain:paint!important;border-radius:16px!important;background:linear-gradient(90deg,transparent,rgba(255,255,255,.22),transparent) 0 0/100% 1px no-repeat,linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,255,255,0) 45%),linear-gradient(90deg,rgba(4,10,20,.12),transparent 14%,transparent 86%,rgba(4,10,20,.12)),linear-gradient(100deg,#1c2b3b 0%,#213245 55%,#242d4a 100%)!important;box-shadow:0 8px 24px rgba(0,0,0,.18)!important;}',
    '#sg-anim-layer *{pointer-events:none!important;}',
    '#sg-anim-layer>div,#sg-anim-layer>canvas{position:absolute!important;}',
    '#sg-anim-layer>canvas{inset:0!important;width:100%!important;height:100%!important;}',

    /* شفق قطبی: دو بیضی بسیار ملایم */
    '.sg-aurora{top:-40%!important;height:180%!important;will-change:transform!important;}',
    '.sg-aurora-1{left:-8%!important;width:42%!important;background:radial-gradient(ellipse 50% 50% at 50% 55%,rgba(45,212,191,.17),rgba(139,92,246,.10) 45%,rgba(139,92,246,0) 75%)!important;animation:sg-aurora1 26s ease-in-out infinite alternate!important;}',
    '.sg-aurora-2{right:-8%!important;width:42%!important;background:radial-gradient(ellipse 50% 50% at 50% 55%,rgba(244,114,182,.14),rgba(251,146,60,.08) 45%,rgba(251,146,60,0) 75%)!important;animation:sg-aurora2 32s ease-in-out infinite alternate!important;}',

    /* بازتاب نور روی شیشه */
    '.sg-sweep{top:-20%!important;bottom:-20%!important;left:0!important;width:16%!important;background:linear-gradient(100deg,transparent,rgba(255,255,255,.06) 50%,transparent)!important;transform:translateX(-160%) skewX(-18deg)!important;will-change:transform!important;animation:sg-sweep 14s ease-in-out infinite!important;}',

    /* شهاب: همان ظاهر قبلی (دم محو + سر درخشان) ولی با حرکت روی GPU */
    '.sg-comet{top:0!important;left:0!important;height:10px!important;width:var(--sg-comet-width,140px)!important;opacity:0;transform-origin:100% 50%!important;will-change:transform,opacity!important;background:radial-gradient(circle at calc(100% - 5px) 50%,rgba(255,255,255,.95) 0,rgba(255,255,255,.95) 1.4px,rgba(186,230,253,.22) 1.6px,rgba(186,230,253,.22) 4.5px,transparent 5px),linear-gradient(90deg,rgba(125,211,252,0),rgba(125,211,252,.35) 75%,rgba(255,255,255,.95)) center/100% 2px no-repeat!important;}',

    /* keyframes */
    '@keyframes sg-aurora1{from{transform:translate3d(-5%,-2%,0);}to{transform:translate3d(12%,3%,0);}}',
    '@keyframes sg-aurora2{from{transform:translate3d(5%,2%,0);}to{transform:translate3d(-12%,-3%,0);}}',
    '@keyframes sg-sweep{0%{transform:translateX(-160%) skewX(-18deg);}55%,100%{transform:translateX(700%) skewX(-18deg);}}',

    /* توقف (اسکرول، بی‌فوکوس، تب مخفی) */
    '#sg-anim-layer.sg-paused *{animation-play-state:paused!important;}',
    '@media (prefers-reduced-motion:reduce){#sg-anim-layer *{animation:none!important;}}'
  ].join('\n');

  var PALETTE = ['rgb(255,255,255)', 'rgb(186,230,253)', 'rgb(125,211,252)', 'rgb(94,234,212)', 'rgb(196,181,253)'];
  var LINK = 104, REACH = 140;

  /* ------------------------------------------------------------------
   * ساعت مشترک: همه‌ی تب‌ها از Date.now() استفاده می‌کنند، پس حالت هر انیمیشن
   * در هر لحظه فقط به زمان واقعی بستگی دارد و در همه‌ی تب‌ها یکسان است
   * ------------------------------------------------------------------ */
  var EPOCH = 1700000000000;
  var COMET_SLOT = 11000;                                 /* هر ۱۱ ثانیه حداکثر یک شهاب */
  var CSS_CYCLES = [['.sg-aurora-1', 52000], ['.sg-aurora-2', 64000], ['.sg-sweep', 14000]];  /* دوره‌ی کامل (برای alternate دو برابر مدت) */

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function cometParams(k) {
    var r = mulberry32((k ^ 0x5bd1e995) >>> 0);
    r();
    return {
      off: r() * 2500,                                    /* شروع در بازه‌ی اسلات */
      dur: 6200 + r() * 1800,                             /* مدت عبور (مستقل از عرض صفحه) */
      len: 90 + r() * 70,
      ang: 0.5 + r() * 2.5,
      hy: 0.05 + r() * 0.3
    };
  }
  var LINK_ALPHA = [0.05, 0.09, 0.14, 0.20];

  /* ------------------------------------------------------------------
   * وضعیت سراسری توقف
   * ------------------------------------------------------------------ */
  var fx = null;
  var scrolling = false, scrollTimer = 0;
  var focused = document.hasFocus ? document.hasFocus() : true;

  function isPaused() { return document.hidden || scrolling || !focused; }
  function applyPause() { if (fx) fx.setPaused(isPaused()); }
  function wake() { if (!focused) { focused = true; applyPause(); } }

  /* ------------------------------------------------------------------
   * افکت‌های یک هدر: شبکه‌ی ذرات (کانواس) + شهاب (GPU)
   * ------------------------------------------------------------------ */
  function createFx(layer, header) {
    var cv = layer.querySelector('canvas');
    var comet = layer.querySelector('.sg-comet');
    var ctx = null;
    try { ctx = cv.getContext('2d'); } catch (e) {}
    if (!ctx) {
      var fallbackObserver = window.ResizeObserver ? new ResizeObserver(function () { fitInsets(header, layer); }) : null;
      if (fallbackObserver) fallbackObserver.observe(header);
      layer.classList.add('sg-paused');
      return { setPaused: function () {}, destroy: function () { if (fallbackObserver) fallbackObserver.disconnect(); },
        invalidate: function () {}, resync: function () {}, refresh: function () { fitInsets(header, layer); } };
    }

    var dead = false, paused = false, ro = null, rsTimer = 0;
    var w = 0, h = 0, dpr = 1, level = 0;
    var parts = [], segs = [[], [], [], []], cur = [[], []];
    var mouse = { x: 0, y: 0, tx: 0, ty: 0, cx: 0, cy: 0, on: false, a: 0, dirty: false, snap: false };
    var rect = null, rectDirty = true;
    var raf = 0, last = 0, running = false;
    var warm = 0, n = 0, sumC = 0;

    /* نورافکن ماوس: یک‌بار کشیده می‌شود و در هر فریم فقط کپی می‌شود */
    var spot = document.createElement('canvas');
    spot.width = spot.height = REACH * 2;
    var hasSpot = false;
    (function () {
      var sc = spot.getContext('2d');
      if (!sc) return;
      hasSpot = true;
      var g = sc.createRadialGradient(REACH, REACH, 0, REACH, REACH, REACH);
      g.addColorStop(0, 'rgba(125,211,252,0.18)');
      g.addColorStop(1, 'rgba(125,211,252,0)');
      sc.fillStyle = g;
      sc.fillRect(0, 0, REACH * 2, REACH * 2);
    })();

    function target() {
      var c = Math.max(12, Math.min(34, Math.round(w / 56)));
      return level ? Math.ceil(c / 2) : c;
    }

    /* ذره‌ی شماره‌ی i همیشه و در همه‌ی تب‌ها مشخصات یکسان دارد (بذر ثابت) */
    function makePart(i) {
      var r = mulberry32(0x51ed27 + i * 7919);
      r();
      var ang = r() * 6.283, sp = 0.05 + r() * 0.15;
      return {
        x0: r(), y0: r(),                                  /* مبدأ نسبی (۰ تا ۱) */
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp * 0.6,
        ox: 0, oy: 0, px: 0, py: 0,                        /* جابه‌جایی و سرعت فشار ماوس (فقط محلی) */
        r: 0.7 + r() * 1.1,
        ph: r() * 6.283, s: 0.6 + r() * 1.2,
        c: PALETTE[(r() * PALETTE.length) | 0], a: 1, x: 0, y: 0
      };
    }

    function fitParts() {
      var t = target();
      if (parts.length > t) parts.length = t;
      while (parts.length < t) parts.push(makePart(parts.length));
    }

    function drawFrame(T, f) {
      var i, j, k, b, p, q, dx, dy, d2, d, sg;
      ctx.clearRect(0, 0, w, h);

      /* نرم‌سازی حرکت نشانگر */
      var sm = Math.min(1, 0.18 * f);
      mouse.x += (mouse.tx - mouse.x) * sm;
      mouse.y += (mouse.ty - mouse.y) * sm;
      mouse.a += ((mouse.on ? 1 : 0) - mouse.a) * Math.min(1, 0.14 * f);
      if (!mouse.on && mouse.a < 0.02) mouse.a = 0;
      var ma = mouse.a;

      if (ma && hasSpot) {
        ctx.globalAlpha = ma;
        ctx.drawImage(spot, mouse.x - REACH, mouse.y - REACH, REACH * 2, REACH * 2);
        ctx.globalAlpha = 1;
      }

      /* موقعیت پایه‌ی هر ذره تابعی از ساعت مشترک است (در همه‌ی تب‌ها یکسان)؛
         اثر ماوس فقط یک جابه‌جایی محلی است که نرم محو می‌شود و ذره به مسیر مشترک برمی‌گردد */
      var s = T / 33.3, PX = w + 16, LY = Math.max(1, h - 2), PY = 2 * LY;
      var damp = Math.pow(0.9, f), back = Math.pow(0.96, f);
      for (i = 0; i < parts.length; i++) {
        p = parts[i];
        var bx = (p.x0 * w + p.vx * s + 8) % PX; if (bx < 0) bx += PX; bx -= 8;
        var u = (p.y0 * h + p.vy * s) % PY; if (u < 0) u += PY;
        var by = 1 + (u < LY ? u : PY - u);              /* رفت‌وبرگشت عمودی بین دو لبه */

        if (f) {
          if (ma) {
            dx = p.x - mouse.x; dy = p.y - mouse.y; d2 = dx * dx + dy * dy;
            if (d2 < REACH * REACH && d2 > 1) {
              d = Math.sqrt(d2);
              k = (1 - d / REACH) * 0.08 * f * ma;
              p.px += dx / d * k;
              p.py += dy / d * k;
            }
          }
          p.ox += p.px * f; p.oy += p.py * f;
          p.px *= damp; p.py *= damp;
          p.ox *= back; p.oy *= back;
        }
        p.x = bx + p.ox; p.y = by + p.oy;
        if (p.y < 1) { p.y = 1; p.oy = 1 - by; p.py = Math.abs(p.py) * 0.4; }
        else if (p.y > h - 1) { p.y = h - 1; p.oy = p.y - by; p.py = -Math.abs(p.py) * 0.4; }
        p.a = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(T * 0.0014 * p.s + p.ph));
      }

      /* خطوط بین ذرات: چند دسته، هر دسته با یک stroke */
      for (b = 0; b < 4; b++) segs[b].length = 0;
      cur[0].length = 0; cur[1].length = 0;
      var L2 = LINK * LINK, R2 = REACH * REACH, HALF = REACH * 0.5;
      for (i = 0; i < parts.length; i++) {
        p = parts[i];
        for (j = i + 1; j < parts.length; j++) {
          q = parts[j];
          dx = p.x - q.x;
          if (dx > LINK || dx < -LINK) continue;
          dy = p.y - q.y;
          d2 = dx * dx + dy * dy;
          if (d2 < L2) {
            b = ((1 - Math.sqrt(d2) / LINK) * 4) | 0;
            if (b > 3) b = 3;
            segs[b].push(p.x, p.y, q.x, q.y);
          }
        }
        if (ma) {
          dx = p.x - mouse.x; dy = p.y - mouse.y; d2 = dx * dx + dy * dy;
          if (d2 < R2) cur[Math.sqrt(d2) < HALF ? 0 : 1].push(p.x, p.y);
        }
      }

      ctx.lineWidth = 0.8;
      for (b = 0; b < 4; b++) {
        sg = segs[b];
        if (!sg.length) continue;
        ctx.strokeStyle = 'rgba(150,205,255,' + LINK_ALPHA[b] + ')';
        ctx.beginPath();
        for (k = 0; k < sg.length; k += 4) { ctx.moveTo(sg[k], sg[k + 1]); ctx.lineTo(sg[k + 2], sg[k + 3]); }
        ctx.stroke();
      }
      if (ma) {
        for (b = 0; b < 2; b++) {
          sg = cur[b];
          if (!sg.length) continue;
          ctx.strokeStyle = 'rgba(94,234,212,' + ((b ? 0.16 : 0.42) * ma).toFixed(3) + ')';
          ctx.beginPath();
          for (k = 0; k < sg.length; k += 2) { ctx.moveTo(sg[k], sg[k + 1]); ctx.lineTo(mouse.x, mouse.y); }
          ctx.stroke();
        }
      }

      /* ذرات */
      for (i = 0; i < parts.length; i++) {
        p = parts[i];
        ctx.fillStyle = p.c;
        ctx.globalAlpha = p.a * 0.9;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
        if (p.r > 1.45) {
          ctx.globalAlpha = p.a * 0.16;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 3.2, 0, 6.283); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    /* اگر رسم واقعاً سنگین بود (میانگین بیش از ۴ میلی‌ثانیه)، فقط تعداد ذرات نصف می‌شود */
    function monitor(cost) {
      if (level) return;
      if (warm < 40) { warm++; return; }
      n++; sumC += cost;
      if (n < 90) return;
      var avg = sumC / n;
      n = 0; sumC = 0;
      if (avg > 4) { level = 1; fitParts(); }
    }

    /* یک حلقه‌ی rAF: نرخ تطبیقی — با ماوس تا ~۶۰ فریم، در حالت آرام ۲۰ فریم (حرکت ذرات بسیار کند است) */
    function frame(t) {
      raf = 0;
      if (dead || !running) return;
      raf = requestAnimationFrame(frame);
      if (!cv.isConnected) { destroy(); return; }

      var minDt = (mouse.on || mouse.a > 0) ? 14 : (level ? 66 : 45);
      var dt = last ? t - last : 0;
      if (last && dt < minDt - 2) return;
      last = t;
      if (dt > 100) dt = 100;                               /* بعد از یک وقفه، پرش نکن */

      /* خواندن موقعیت هدر فقط یک‌بار در هر فریم رسم‌شده */
      if (mouse.dirty) {
        if (rectDirty || !rect) { rect = layer.getBoundingClientRect(); rectDirty = false; }
        mouse.tx = mouse.cx - rect.left;
        mouse.ty = mouse.cy - rect.top;
        mouse.dirty = false;
        if (mouse.snap) { mouse.x = mouse.tx; mouse.y = mouse.ty; mouse.snap = false; }
      }

      var t0 = performance.now();
      drawFrame(Date.now() - EPOCH, dt ? dt / 33.3 : 0.5);
      monitor(performance.now() - t0);
    }

    function start() {
      if (running || dead || REDUCED || paused || !w) return;
      running = true; last = 0;
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    /* ---------- ماوس ---------- */
    function onMove(e) {
      if (e.pointerType === 'touch') return;
      wake();
      mouse.cx = e.clientX; mouse.cy = e.clientY; mouse.dirty = true;
      if (!mouse.on) { mouse.on = true; mouse.snap = true; rectDirty = true; }
    }
    function onLeave() { mouse.on = false; mouse.dirty = false; }

    /* ---------- شهاب: برنامه‌ی زمانی مشترک + Web Animations (GPU) ----------
       زمان هر اسلات ۱۱ ثانیه‌ای و مشخصات شهابش از روی شماره‌ی اسلات (بذر ثابت) ساخته می‌شود؛
       پس همه‌ی تب‌ها هم‌زمان یک شهاب مشابه را در یک نقطه از مسیر نشان می‌دهند. */
    var cometTimer = 0, cometAnim = null;

    function cancelComet() {
      if (cometTimer) { clearTimeout(cometTimer); cometTimer = 0; }
      if (cometAnim) { var a = cometAnim; cometAnim = null; try { a.cancel(); } catch (e) {} }
    }

    function playComet(p, elapsed) {
      var W = layer.clientWidth, H = layer.clientHeight;
      if (W < 200) { cometTimer = setTimeout(scheduleComet, 2000); return; }
      var len = p.len, ang = p.ang, slope = Math.tan(ang * Math.PI / 180);
      var hx0 = -30, hx1 = W + 20 + len, hy0 = H * p.hy;
      function pos(o) {
        var hx = hx0 + (hx1 - hx0) * o;
        return 'translate3d(' + (hx - len + 5).toFixed(1) + 'px,' + (hy0 - 5 + slope * (hx - hx0)).toFixed(1) + 'px,0) rotate(' + ang.toFixed(2) + 'deg)';
      }
      comet.style.setProperty('--sg-comet-width', len.toFixed(0) + 'px');
      try {
        cometAnim = comet.animate([
          { transform: pos(0),    opacity: 0, offset: 0 },
          { transform: pos(0.04), opacity: 1, offset: 0.04 },
          { transform: pos(1),    opacity: 1, offset: 1 }
        ], { duration: p.dur, easing: 'linear', fill: 'none' });
        cometAnim.currentTime = elapsed;                  /* اگر شهاب در جریان است، از همان نقطه ادامه بده */
      } catch (e) { cometAnim = null; return; }
      var me = cometAnim;
      me.onfinish = function () { if (cometAnim === me) { cometAnim = null; scheduleComet(); } };
    }

    function scheduleComet() {
      cometTimer = 0;
      if (dead || REDUCED || document.hidden || !comet.animate) return;
      var now = Date.now();
      var k = Math.floor(now / COMET_SLOT);
      var p = cometParams(k), st = k * COMET_SLOT + p.off;
      if (now >= st && now < st + p.dur) {
        if (!cometAnim) playComet(p, now - st);
        return;
      }
      var next = now < st ? st : (k + 1) * COMET_SLOT + cometParams(k + 1).off;
      cometTimer = setTimeout(scheduleComet, Math.max(10, next - now));
    }

    function resyncComet() { cancelComet(); scheduleComet(); }

    /* ---------- همگام‌سازی انیمیشن‌های CSS با ساعت مشترک ---------- */
    function syncCss() {
      var now = Date.now();
      CSS_CYCLES.forEach(function (c) {
        var el = layer.querySelector(c[0]);
        if (!el || !el.getAnimations) return;
        var list = el.getAnimations();
        for (var i = 0; i < list.length; i++) { try { list[i].currentTime = now % c[1]; } catch (e) {} }
      });
    }

    /* ---------- اندازه‌ها ---------- */
    function relayout() {
      fitInsets(header, layer);
      var nw = layer.clientWidth, nh = layer.clientHeight;
      if (nw < 1 || nh < 1) { w = h = 0; stop(); return; }
      if (nw === w && nh === h) { rectDirty = true; if (!running) start(); return; }
      w = nw; h = nh;
      dpr = w > 1200 ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fitParts();
      rectDirty = true;
      if (REDUCED || paused) drawFrame(Date.now() - EPOCH, 0);
      else if (!running) start();
      if (cometAnim) resyncComet();
    }

    function setPaused(p) {
      paused = p;
      if (!p) syncCss();                                  /* قبل از ادامه، با ساعت مشترک هم‌زمان شو */
      layer.classList.toggle('sg-paused', p);
      if (p) stop(); else start();
      /* شهاب با اسکرول/بی‌فوکوس متوقف نمی‌شود (روی GPU است)؛ فقط در تب مخفی */
      if (document.hidden) cancelComet();
      else if (!cometAnim && !cometTimer) scheduleComet();
    }

    function destroy() {
      if (dead) return;
      dead = true;
      stop();
      if (ro) ro.disconnect();
      if (rsTimer) clearTimeout(rsTimer);
      cancelComet();
      header.removeEventListener('pointermove', onMove);
      header.removeEventListener('pointerleave', onLeave);
      header.removeEventListener('pointercancel', onLeave);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('blur', onLeave);
    }

    relayout();
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () {
        if (rsTimer) return;
        rsTimer = setTimeout(function () { rsTimer = 0; if (!dead) relayout(); }, 120);
      });
      ro.observe(header);
      ro.observe(layer);
    }
    if (!REDUCED) {
      header.addEventListener('pointermove', onMove, { passive: true });
      header.addEventListener('pointerleave', onLeave, { passive: true });
      header.addEventListener('pointercancel', onLeave, { passive: true });
      /* خروج سریع از پنجره: pointerleave هدر همیشه اجرا نمی‌شود */
      document.documentElement.addEventListener('mouseleave', onLeave, { passive: true });
      window.addEventListener('blur', onLeave);
    }

    syncCss();
    if (!REDUCED) scheduleComet();

    return {
      setPaused: setPaused,
      destroy: destroy,
      invalidate: function () { rectDirty = true; },
      refresh: relayout,
      resync: function () { syncCss(); resyncComet(); }
    };
  }

  /* ------------------------------------------------------------------
   * ساخت لایه‌ها و نگهبان
   * ------------------------------------------------------------------ */
  /* The old standalone correction moves the actual app bar. Retire only that known style. */
  function ensureStyle() {
    var legacy = document.getElementById(LEGACY_STYLE_ID);
    if (legacy) legacy.remove();
    var s = document.getElementById(STYLE_ID);
    if (!s) {
      s = document.createElement('style');
      s.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(s);
    }
    if (s.getAttribute('data-v') !== VERSION) {
      s.textContent = CSS;
      s.setAttribute('data-v', VERSION);
    }
  }

  function div(cls) { var d = document.createElement('div'); d.className = cls; return d; }

  /* Inset up to 12px, reducing the gap when the native toolbar has less room.
     Never alter its height, width, margins, padding, transform or top offset.
     Controls stay at the same coordinates, including menu/popover anchors. */
  function fitInsets(hd, layer) {
    var bounds = hd.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    var sx = bounds.width / (hd.offsetWidth || bounds.width);
    var sy = bounds.height / (hd.offsetHeight || bounds.height);
    var x = Math.min(12, Math.max(0, (hd.clientWidth - 180) / 2));
    var y = Math.min(12, Math.max(0, (hd.clientHeight - 48) / 2));
    var controls = hd.querySelectorAll('button,a,input,select,textarea,[role="button"],[tabindex],.MuiToolbar-root>*,.MuiTypography-root');
    for (var i = 0; i < controls.length; i++) {
      var el = controls[i];
      if (layer.contains(el) || el.closest('[role="menu"],[role="dialog"],.MuiPopover-root,.MuiPopper-root')) continue;
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.right <= bounds.left || r.left >= bounds.right || r.bottom <= bounds.top || r.top >= bounds.bottom) continue;
      var actionable = el.matches('button,a,input,select,textarea,[role="button"],[tabindex]');
      if (actionable || r.width < bounds.width * .9) {
        if (actionable || r.width < bounds.width * .75) x = Math.min(x, (r.left - bounds.left) / sx, (bounds.right - r.right) / sx);
        if (actionable || r.height < bounds.height * .85) y = Math.min(y, (r.top - bounds.top) / sy, (bounds.bottom - r.bottom) / sy);
      }
    }
    function setGap(key, value) {
      var v = Math.max(0, Math.floor(value)) + 'px';
      if (layer.style.getPropertyValue(key) !== v) layer.style.setProperty(key, v);
    }
    setGap('--sg-inset-x', x);
    setGap('--sg-inset-y', y);
  }

  var activeHeader = null, activeLayer = null, pending = false;

  function cleanup() {
    if (fx) { fx.destroy(); fx = null; }
    if (activeLayer) activeLayer.remove();
    if (activeHeader) {
      activeHeader.removeAttribute('data-sg-header');
      activeHeader.removeAttribute('data-sg-static');
    }
    activeLayer = activeHeader = null;
  }

  function build(hd) {
    if (activeHeader === hd && activeLayer && activeLayer.parentElement === hd && hd.getAttribute('data-sg-header') === VERSION && fx) {
      // Re-evaluate the fallback on a responsive or route-driven position change.
      hd.removeAttribute('data-sg-static');
      if (window.getComputedStyle(hd).position === 'static') hd.setAttribute('data-sg-static', '');
      fx.refresh();
      return;
    }
    cleanup();
    var orphan = document.getElementById(LAYER_ID);
    if (orphan) orphan.remove();
    if (window.getComputedStyle(hd).position === 'static') hd.setAttribute('data-sg-static', '');
    hd.setAttribute('data-sg-header', VERSION);
    var layer = document.createElement('div');
    layer.id = LAYER_ID;
    layer.setAttribute('aria-hidden', 'true');
    layer.appendChild(div('sg-aurora sg-aurora-1'));
    layer.appendChild(div('sg-aurora sg-aurora-2'));
    layer.appendChild(document.createElement('canvas'));
    layer.appendChild(div('sg-sweep'));
    layer.appendChild(div('sg-comet'));
    /* Append instead of prepend so native first-child selectors are preserved. */
    hd.appendChild(layer);
    activeHeader = hd;
    activeLayer = layer;
    fitInsets(hd, layer);
    fx = createFx(layer, hd);
    fx.setPaused(isPaused());
  }

  function ensure() {
    ensureStyle();
    var hd = document.querySelector('#header');
    if (hd) build(hd);
    else if (activeHeader) cleanup();
  }

  function intact() {
    var st = document.getElementById(STYLE_ID);
    return !!(activeHeader && activeHeader.isConnected && activeHeader.id === 'header' && activeLayer &&
      activeLayer.parentElement === activeHeader && activeHeader.getAttribute('data-sg-header') === VERSION &&
      st && st.getAttribute('data-v') === VERSION && !document.getElementById(LEGACY_STYLE_ID));
  }

  function queueEnsure() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(function () { pending = false; ensure(); });
  }
  /* Observe only DOM changes, not animation/style mutations. Rebuild on SPA navigation. */
  if (window.MutationObserver) {
    var watcher = new MutationObserver(function (records) {
      if (!intact()) { queueEnsure(); return; }
      for (var i = 0; i < records.length; i++) {
        if (activeHeader.contains(records[i].target) && !activeLayer.contains(records[i].target)) { queueEnsure(); break; }
      }
    });
    watcher.observe(document.documentElement, { childList: true, subtree: true });
  }
  function guard() {
    if (!intact()) ensure();
    setTimeout(guard, intact() ? 1500 : 400);
  }
  guard();
  window.addEventListener('hashchange', queueEnsure);
  window.addEventListener('popstate', queueEnsure);
  window.addEventListener('resize', queueEnsure, { passive: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(queueEnsure);

  /* توقف خودکار: اسکرول (۳۰۰ میلی‌ثانیه بعد از آخرین اسکرول)، پنجره‌ی بی‌فوکوس، تب مخفی */
  function onScroll() {
    if (fx) fx.invalidate();
    if (!scrolling) { scrolling = true; applyPause(); }
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () { scrolling = false; applyPause(); }, 300);
  }
  window.addEventListener('scroll', onScroll, { capture: true, passive: true });
  window.addEventListener('wheel', onScroll, { passive: true });
  window.addEventListener('focus', function () { focused = true; applyPause(); });
  window.addEventListener('blur', function () { focused = false; applyPause(); });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && fx) fx.resync();              /* بازگشت به تب: همه‌چیز را با ساعت مشترک هم‌زمان کن */
    applyPause();
  });
})();
