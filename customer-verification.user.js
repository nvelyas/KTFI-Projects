// ==UserScript==
// @name         Bale → Samian | تایید مشتری
// @namespace    https://samian.local/verify-customer
// @version      1.0.0
// @description  انتخاب متن در بله و ارسال آنی به فیلتر نام مشتری سامیان (تب اختصاصی، بدون جابه‌جایی صفحه)
// @match        https://web.bale.ai/*
// @match        http://45.132.172.161:3006/*
// @run-at       document-start
// @noframes
// @connect      cdn.jsdelivr.net
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_openInTab
// @grant        GM_addStyle
// @grant        GM_xmlhttpRequest
// @updateURL    https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/customer-verification.user.js
// @downloadURL  https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/customer-verification.user.js
// ==/UserScript==

(function () {
  'use strict';
  if (window.top !== window) return;
  if (window.__vcInit) return;
  window.__vcInit = true;

  /* ───────────── تنظیمات ───────────── */
  const CFG = {
    BASE: 'http://45.132.172.161:3006/#/accounts/customercreaterequest?filter=',
    MAX_LEN: 200,
    NORMALIZE_YEKE: true,    // تبدیل ي/ك عربی به ی/ک فارسی
    FONT_URL: 'https://cdn.jsdelivr.net/gh/rastikerdar/vazir-font@v30.1.0/dist/Vazir-Medium.woff2',
    FONT: 'VCVazir, Vazir, Vazirmatn, Tahoma, system-ui, sans-serif',
  };

  const ROUTE_RE = /customercreaterequest/i;
  const FILTER_BTN_RE = /تای[يی]د[\s\u200c]*ف[يی]لتر/;
  const SAMIAN_INPUT = 'fieldset[data-test-field-name="accountname"] input:not([name="operator"])';
  const ERR_DEFAULT = 'باز نشد';

  const isBale = location.hostname.endsWith('bale.ai');
  const isSamian = location.hostname === '45.132.172.161';
  const hasGM = typeof GM_setValue === 'function' && typeof GM_getValue === 'function';

  /* ───────────── ابزارها ───────────── */
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const uid = () => Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 9);

  function clean(s) {
    s = String(s || '')
      .replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '') // نیم‌فاصله (\u200c) عمداً حفظ می‌شود
      .replace(/\s+/g, ' ')
      .trim();
    if (CFG.NORMALIZE_YEKE) s = s.replace(/ي/g, 'ی').replace(/ى/g, 'ی').replace(/ك/g, 'ک');
    return s.slice(0, CFG.MAX_LEN);
  }

  function buildUrl(t) {
    const inner = encodeURIComponent(JSON.stringify(clean(t)).slice(1, -1));
    return CFG.BASE + '[[%22accountname%22,%22contains%22,%22' + inner + '%22]]';
  }

  function attachCss(shadow, css) {
    try {
      const sh = new CSSStyleSheet();
      sh.replaceSync(css);
      if ('adoptedStyleSheets' in shadow) { shadow.adoptedStyleSheets = [sh]; return; }
    } catch (e) {}
    const s = document.createElement('style');
    s.textContent = css;
    shadow.appendChild(s);
  }

  /* نصب فوری روی صفحه (حتی قبل از لود کامل) و بازگرداندن خودکار اگر سایت آن را حذف کرد */
  function mount(node) {
    const root = () => document.documentElement;
    const put = () => {
      const r = root();
      if (r && node.parentNode !== r) r.appendChild(node);
    };
    const start = () => {
      put();
      try { new MutationObserver(put).observe(root(), { childList: true }); } catch (e) {}
    };
    if (root()) start();
    else {
      const t = setInterval(() => { if (root()) { clearInterval(t); start(); } }, 5);
    }
  }

  /* فونت وزیر: اگر روی سیستم نصب نباشد، یک‌بار از CDN گرفته و در حافظه اسکریپت کش می‌شود
     (با GM_xmlhttpRequest تا CSP سایت مانع نشود). از دفعه‌ی بعد بلافاصله از کش خوانده می‌شود. */
  function b64FromBuf(buf) {
    const u = new Uint8Array(buf);
    let out = '';
    for (let i = 0; i < u.length; i += 0x8000) out += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    return btoa(out);
  }
  function bufFromB64(b) {
    const bin = atob(b);
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    return u.buffer;
  }
  function loadFont() {
    try {
      if (!window.FontFace || !document.fonts) return;
      const add = (src) => new FontFace('VCVazir', src, { weight: '500' })
        .load().then((f) => { document.fonts.add(f); return true; }).catch(() => false);
      const download = () => {
        if (typeof GM_xmlhttpRequest !== 'function') { add('url(' + CFG.FONT_URL + ')'); return; }
        GM_xmlhttpRequest({
          method: 'GET', url: CFG.FONT_URL, responseType: 'arraybuffer',
          onload: (r) => {
            if (r && r.status === 200 && r.response) {
              add(r.response).then((ok) => {
                if (ok && hasGM) { try { GM_setValue('vc:font', b64FromBuf(r.response)); } catch (e) {} }
              });
            } else add('url(' + CFG.FONT_URL + ')');
          },
          onerror: () => add('url(' + CFG.FONT_URL + ')'),
        });
      };
      let cached = '';
      if (hasGM) { try { cached = GM_getValue('vc:font', ''); } catch (e) {} }
      if (cached) {
        add(bufFromB64(cached)).then((ok) => {
          if (!ok) { try { GM_setValue('vc:font', ''); } catch (e) {} download(); }
        });
      } else download();
    } catch (e) {}
  }
  loadFont();

  const SVGNS = 'http://www.w3.org/2000/svg';
  function svgIcon(paths, cls, size) {
    const s = document.createElementNS(SVGNS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('width', size || '14'); s.setAttribute('height', size || '14');
    s.setAttribute('fill', 'none'); s.setAttribute('stroke', 'currentColor');
    s.setAttribute('stroke-width', '2.2');
    s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
    if (cls) s.setAttribute('class', cls);
    paths.forEach((p) => {
      const n = document.createElementNS(SVGNS, p.t || 'path');
      Object.keys(p).forEach((k) => { if (k !== 't') n.setAttribute(k, p[k]); });
      s.appendChild(n);
    });
    return s;
  }
  function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /* ═════════════════════════════════════════════════════════
     بخش بله
     ═════════════════════════════════════════════════════════ */
  if (isBale) {
    const selCss = '*{-webkit-user-select:text!important;user-select:text!important}';
    try { GM_addStyle(selCss); }
    catch (e) {
      const st = document.createElement('style');
      st.textContent = selCss;
      (document.head || document.documentElement).appendChild(st);
    }

    const C_MAIN = '#3c4043', C_HOVER = '#2d3033', C_OK = '#15803d', C_ERR = '#b91c1c';

    const CSS = `
      :host{all:initial}
      .pos{position:fixed;left:0;top:0;pointer-events:none;will-change:transform;
        transform:translate3d(-9999px,-9999px,0);--ax:74px}

      .btn{
        position:relative;box-sizing:border-box;display:grid;place-items:center;
        width:176px;height:32px;padding:0 10px;border:0;border-radius:10px;
        color:#fff;cursor:pointer;direction:rtl;font:500 12.5px/1 ${CFG.FONT};
        -webkit-font-smoothing:antialiased;
        background:${C_MAIN};
        box-shadow:inset 0 0 0 1px rgba(255,255,255,.10),0 1px 2px rgba(15,23,42,.28),0 8px 20px -6px rgba(15,23,42,.45);
        opacity:0;visibility:hidden;pointer-events:none;
        transform:translateY(6px) scale(.96);transform-origin:var(--ax) 0;
        transition:opacity .12s ease,transform .12s ease,visibility 0s linear .12s,background-color .2s ease,box-shadow .2s ease;
        -webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none;outline:0;
      }
      .btn[data-place=above]{transform:translateY(-6px) scale(.96);transform-origin:var(--ax) 100%}
      .btn[data-vis=show]{
        opacity:1;visibility:visible;pointer-events:auto;transform:none;
        transition:opacity .16s ease,transform .2s cubic-bezier(.2,.8,.2,1),visibility 0s,background-color .2s ease,box-shadow .2s ease;
      }
      .btn[data-vis=show][data-state=idle]:hover{background:${C_HOVER}}
      .btn[data-vis=show]:active{transform:scale(.97);transition:transform .06s ease,background-color .2s ease}
      .btn:focus-visible{outline:2px solid #9aa0a6;outline-offset:2px}
      .btn[data-state=ok]{background:${C_OK}}
      .btn[data-state=err]{background:${C_ERR}}

      /* فلش کوچک که به متن انتخاب‌شده اشاره می‌کند */
      .arrow{
        position:absolute;z-index:-1;left:calc(var(--ax) - 5px);top:-4px;width:10px;height:10px;
        border-radius:2px;background:${C_MAIN};transform:rotate(45deg);pointer-events:none;
        transition:background-color .2s ease;
      }
      .btn[data-place=above] .arrow{top:auto;bottom:-4px}
      .btn[data-vis=show][data-state=idle]:hover .arrow{background:${C_HOVER}}
      .btn[data-state=ok] .arrow{background:${C_OK}}
      .btn[data-state=err] .arrow{background:${C_ERR}}

      .layer{
        grid-area:1/1;display:flex;align-items:center;gap:6px;white-space:nowrap;
        opacity:0;transform:translateY(3px);pointer-events:none;
        transition:opacity .14s ease,transform .18s cubic-bezier(.2,.8,.2,1);
      }
      .btn[data-state=idle] .l-idle,.btn[data-state=loading] .l-load,
      .btn[data-state=ok] .l-ok,.btn[data-state=err] .l-err{opacity:1;transform:none}

      .spin{width:12px;height:12px;border-radius:50%;box-sizing:border-box;flex:none;
        border:1.75px solid rgba(255,255,255,.35);border-top-color:#fff;animation:spin .7s linear infinite}
      @keyframes spin{to{transform:rotate(360deg)}}

      .tick path{stroke-dasharray:1;stroke-dashoffset:1}
      .btn[data-state=ok] .tick path{stroke-dashoffset:0;transition:stroke-dashoffset .24s ease-out .08s}

      .btn[data-state=err]{animation:nudge .26s ease-in-out}
      @keyframes nudge{0%,100%{transform:translateX(0)}25%{transform:translateX(-3px)}75%{transform:translateX(3px)}}

      @media (prefers-reduced-motion:reduce){
        .btn,.layer,.arrow{transition-duration:.01s!important}
        .btn[data-state=err]{animation:none}
        .spin{animation-duration:1.6s}
      }
    `;

    const host = document.createElement('div');
    host.id = '__vc-host';
    host.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;';
    const shadow = host.attachShadow({ mode: 'closed' });
    attachCss(shadow, CSS);

    const pos = el('div', 'pos');
    const btn = el('button', 'btn');
    btn.type = 'button';
    btn.dir = 'rtl';
    btn.dataset.vis = 'hide';
    btn.dataset.state = 'idle';
    btn.dataset.place = 'below';

    const arrow = el('span', 'arrow');
    const lIdle = el('span', 'layer l-idle');
    lIdle.append(
      svgIcon([{ d: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' }, { t: 'circle', cx: 9, cy: 7, r: 4 }, { d: 'm16 11 2 2 4-4' }]),
      el('span', '', 'تایید مشتری')
    );
    const lLoad = el('span', 'layer l-load');
    lLoad.append(el('span', 'spin'), el('span', '', 'در حال ارسال به سامیان'));
    const lOk = el('span', 'layer l-ok');
    lOk.append(svgIcon([{ d: 'M5 12.5l4.5 4.5L19 7.5', pathLength: 1 }], 'tick'), el('span', '', 'تب جدید باز شد'));
    const lErr = el('span', 'layer l-err');
    const errText = el('span', '', ERR_DEFAULT);
    lErr.append(svgIcon([{ d: 'M6 6l12 12M18 6L6 18' }]), errText);

    btn.append(arrow, lIdle, lLoad, lOk, lErr);
    pos.appendChild(btn);
    shadow.appendChild(pos);
    mount(host);

    let lastTxt = '';
    let busy = false;
    let pointerDown = false;

    const setState = (s) => { btn.dataset.state = s; };
    const show = () => { btn.dataset.vis = 'show'; };
    const hide = () => { btn.dataset.vis = 'hide'; };
    const isShown = () => btn.dataset.vis === 'show';

    function inField() {
      const ae = document.activeElement;
      return ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA') &&
             ae.selectionStart != null && ae.selectionEnd > ae.selectionStart ? ae : null;
    }

    function selText() {
      try {
        const f = inField();
        if (f) return clean(f.value.slice(f.selectionStart, f.selectionEnd));
      } catch (e) {}
      try {
        const s = window.getSelection();
        if (s && !s.isCollapsed) return clean(s.toString());
      } catch (e) {}
      return '';
    }

    function selRect() {
      try {
        const f = inField();
        if (f) {
          const r = f.getBoundingClientRect();
          return { x: r.left + r.width / 2, top: r.top, bottom: r.bottom };
        }
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
        const range = sel.getRangeAt(0);
        const rects = range.getClientRects();
        if (rects.length) {
          const first = rects[0], last = rects[rects.length - 1];
          return { x: last.left + last.width / 2, top: first.top, bottom: last.bottom };
        }
        const b = range.getBoundingClientRect();
        if (b.width || b.height) return { x: b.left + b.width / 2, top: b.top, bottom: b.bottom };
      } catch (e) {}
      return null;
    }

    // animate=true فقط وقتی دکمه از قبل دیده می‌شود (حرکت نرم بین دو انتخاب)
    function place(r, animate) {
      const W = btn.offsetWidth || 176, H = btn.offsetHeight || 32, GAP = 11;
      const x = clamp(r.x - W / 2, 8, window.innerWidth - W - 8);
      let y = r.bottom + GAP, where = 'below';
      if (y + H > window.innerHeight - 8) { y = r.top - H - GAP; where = 'above'; }
      y = clamp(y, 8, window.innerHeight - H - 8);
      const ax = clamp(r.x - x, 16, W - 16); // محل فلش، روی مرکز متن انتخاب‌شده
      pos.style.transition = animate ? 'transform .18s cubic-bezier(.2,.8,.2,1)' : 'none';
      pos.style.transform = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)';
      pos.style.setProperty('--ax', Math.round(ax) + 'px');
      if (btn.dataset.place !== where) btn.dataset.place = where;
    }

    function refresh() {
      if (busy) return;
      const t = selText();
      const r = t && selRect();
      if (!t || !r) { hide(); return; }
      lastTxt = t;
      place(r, isShown());
      show();
    }

    let raf = 0;
    function reposition() {
      if (raf || busy || !isShown()) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = selRect();
        if (!r || r.bottom < 0 || r.top > window.innerHeight) hide();
        else place(r, false);
      });
    }

    /* ───── باز کردن تب جدید ─────
       با هر بار کلیک، یک تب جدید با فیلتر نام مشتری باز می‌شود و به هیچ تب قبلی وابسته نیست. */
    function openNewTab(url) {
      let opened = false;
      try { GM_openInTab(url, { active: true, insert: true, setParent: true }); opened = true; } catch (e) {}
      if (!opened) {
        try { opened = !!window.open(url, '_blank'); } catch (e) {}
      }
      return opened;
    }

    async function onClick(e) {
      e.preventDefault(); e.stopPropagation();
      if (busy) return;
      const t = selText() || lastTxt;
      if (!t) { hide(); return; }
      busy = true;
      errText.textContent = ERR_DEFAULT;
      setState('loading');
      const minSpin = sleep(360);
      const ok = openNewTab(buildUrl(t));
      await minSpin;
      setState(ok ? 'ok' : 'err');
      await sleep(ok ? 700 : 1400);
      hide();
      await sleep(200);
      setState('idle');
      busy = false;
    }

    btn.addEventListener('mousedown', (e) => e.preventDefault());
    btn.addEventListener('pointerdown', (e) => { try { e.preventDefault(); } catch (x) {} });
    btn.addEventListener('click', onClick);

    document.addEventListener('pointerdown', (e) => {
      if (e.target === host) return;
      pointerDown = true;
      if (!busy) hide();
    }, true);
    const up = (e) => {
      if (e.target === host) return;
      pointerDown = false;
      setTimeout(refresh, 20);
    };
    document.addEventListener('pointerup', up, true);
    document.addEventListener('pointercancel', up, true);
    document.addEventListener('keyup', (e) => {
      if (e.key === 'Escape') { if (!busy) hide(); return; }
      if (e.shiftKey || e.key === 'a' || e.key === 'A' || /^Arrow|^Home$|^End$/.test(e.key)) setTimeout(refresh, 30);
    }, true);

    let selTm = 0;
    document.addEventListener('selectionchange', () => {
      if (pointerDown) return;
      clearTimeout(selTm);
      selTm = setTimeout(refresh, 140);
    });
    window.addEventListener('scroll', reposition, { passive: true, capture: true });
    window.addEventListener('resize', reposition, { passive: true });
    window.addEventListener('blur', () => { if (!busy) hide(); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden && !busy) hide(); });
  }

  /* ═════════════════════════════════════════════════════════
     بخش سامیان
     ═════════════════════════════════════════════════════════ */
  if (isSamian) {
    const onCustomerPage = () => ROUTE_RE.test(location.hash || '');

    /* ───── پیام خطا (فقط وقتی مشکلی پیش بیاید؛ پیام موفقیت وجود ندارد) ───── */
    const TCSS = `
      :host{all:initial}
      .t{position:fixed;left:50%;bottom:24px;transform:translate(-50%,10px) scale(.98);opacity:0;
        direction:rtl;display:flex;align-items:center;gap:9px;padding:9px 14px 9px 12px;border-radius:12px;
        color:#fff;font:500 12.5px/1.5 ${CFG.FONT};-webkit-font-smoothing:antialiased;
        max-width:80vw;background:#111827;
        box-shadow:inset 0 0 0 1px rgba(255,255,255,.08),0 1px 2px rgba(0,0,0,.25),0 10px 28px -8px rgba(0,0,0,.45);
        transition:opacity .16s ease,transform .22s cubic-bezier(.2,.8,.2,1);pointer-events:none}
      .t.on{opacity:1;transform:translate(-50%,0) scale(1)}
      .ic{width:20px;height:20px;border-radius:50%;flex:none;display:grid;place-items:center;
        background:rgba(34,197,94,.18);color:#4ade80}
      .t.err .ic{background:rgba(239,68,68,.18);color:#f87171}
      .ic .i-err{display:none}
      .t.err .ic .i-ok{display:none}
      .t.err .ic .i-err{display:block}
      .tx{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      @media (prefers-reduced-motion:reduce){.t{transition-duration:.01s}}
    `;
    const thost = document.createElement('div');
    thost.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;z-index:2147483647;';
    const tshadow = thost.attachShadow({ mode: 'closed' });
    attachCss(tshadow, TCSS);
    const tbox = el('div', 't');
    tbox.setAttribute('role', 'status');
    tbox.setAttribute('aria-live', 'polite');
    const ticon = el('span', 'ic');
    ticon.append(
      svgIcon([{ d: 'M5 12.5l4.5 4.5L19 7.5' }], 'i-ok', '12'),
      svgIcon([{ d: 'M6 6l12 12M18 6L6 18' }], 'i-err', '12')
    );
    const ttxt = el('span', 'tx', '');
    tbox.append(ticon, ttxt);
    tshadow.appendChild(tbox);
    mount(thost);
    let tTimer = 0;
    function toast(msg, isErr) {
      ttxt.textContent = msg;
      tbox.classList.toggle('err', !!isErr);
      tbox.classList.add('on');
      clearTimeout(tTimer);
      tTimer = setTimeout(() => tbox.classList.remove('on'), 2600);
    }

    /* ───── ابزارها ───── */
    function macroTick() { // جایگزین setTimeout که در تب پس‌زمینه کند نشود
      return new Promise((res) => {
        const c = new MessageChannel();
        c.port1.onmessage = () => res();
        c.port2.postMessage(0);
      });
    }
    async function settle() {
      if (document.hidden) { await macroTick(); await macroTick(); }
      else await sleep(120);
    }

    function wanted() {
      try {
        const m = (location.hash || '').match(/[?&]filter=([^&]+)/);
        if (!m) return '';
        const arr = JSON.parse(decodeURIComponent(m[1]));
        for (const a of arr) if (a && a[0] === 'accountname') return clean(a[2]);
      } catch (e) {}
      return '';
    }

    function waitFor(selector, ms) {
      return new Promise((res) => {
        const q = () => document.querySelector(selector);
        const f = q();
        if (f) return res(f);
        let tm;
        const mo = new MutationObserver(() => {
          const n = q();
          if (n) { mo.disconnect(); clearTimeout(tm); res(n); }
        });
        mo.observe(document.documentElement, { childList: true, subtree: true });
        tm = setTimeout(() => { mo.disconnect(); res(q()); }, ms);
      });
    }

    function setInputValue(input, v) {
      try {
        const d = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value');
        if (d && d.set) d.set.call(input, v); else input.value = v;
      } catch (e) { input.value = v; }
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function findFilterBtn(input) {
      const sel = 'button,[role="button"],.dx-button';
      const match = (x) => FILTER_BTN_RE.test(x.innerText || x.textContent || '');
      let node = input;
      for (let i = 0; i < 10 && node; i++) {
        node = node.parentElement;
        if (!node) break;
        const f = [...node.querySelectorAll(sel)].find(match);
        if (f) return f.closest(sel) || f;
      }
      return [...document.querySelectorAll(sel)].find(match) || null;
    }
    const isDisabled = (b) => b.disabled || b.getAttribute('aria-disabled') === 'true' || b.classList.contains('dx-state-disabled');

    async function waitFilterBtn(input) {
      for (let i = 0; i < 40; i++) {
        const b = findFilterBtn(input);
        if (b && !isDisabled(b)) return b;
        await sleep(60);
      }
      return findFilterBtn(input);
    }

    /* ───── اعمال فیلتر (صف‌بندی‌شده) ───── */
    let running = Promise.resolve();
    let lastV = '', lastT = 0;
    function applyFilter(raw, skipIfSame) {
      const v = clean(raw);
      if (!v) return;
      const now = Date.now();
      if (v === lastV && now - lastT < 2000) return; // جلوگیری از اجرای دوباره (پیام + تغییر hash همزمان)
      lastV = v; lastT = now;
      running = running.then(() => doApply(v, skipIfSame)).catch(() => {});
    }

    async function doApply(v, skipIfSame) {
      let input = await waitFor(SAMIAN_INPUT, 12000);
      if (!input) {
        if (onCustomerPage()) toast('فیلد نام مشتری پیدا نشد', true);
        return;
      }
      if (!onCustomerPage()) return;                      // کاربر صفحه را عوض کرده؛ دخالت نمی‌کنیم
      if (skipIfSame && input.value === v) return;

      setInputValue(input, v);
      await settle();
      input = document.querySelector(SAMIAN_INPUT) || input;
      if (input.value !== v) { setInputValue(input, v); await settle(); }

      const b = await waitFilterBtn(input);
      if (!b) { toast('دکمه «تایید فیلتر» پیدا نشد', true); return; }
      b.click();
    }

    /* ───── فیلتر داخل URL است و در هر تب تازه اعمال می‌شود ───── */
    let lastHashApplied = '';
    function applyFromHash() {
      if (!onCustomerPage()) return;
      const v = wanted();
      if (!v || v === lastHashApplied) return;
      lastHashApplied = v;
      applyFilter(v, true);
    }
    applyFromHash();
    window.addEventListener('hashchange', () => setTimeout(applyFromHash, 200));
  }
})();
