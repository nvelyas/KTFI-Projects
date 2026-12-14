// ==UserScript==
// @name         استعلام شناسه جهانی مکان (تیتک)
// @namespace    imaster-ttac-gln-check
// @version      1.0.2
// @description  استعلام خودکار GLN و نمایش نتیجه (فقط آیکون) کنار فیلد در آی‌مستر
// @match        *://45.132.172.161/*
// @run-at       document-idle
// @grant        GM_addStyle
// @grant        GM_xmlhttpRequest
// @connect      statisticsreports.ttac.ir
// @updateURL    https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/product-ttac-checker.user.js
// @downloadURL  https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/product-ttac-checker.user.js
// ==/UserScript==
(() => {
  'use strict';
  if (location.port !== '3006') return;
  if (window.__glnTtiCheckInstalled) return;
  window.__glnTtiCheckInstalled = true;

  const BADGE_SEL = '[data-gln-check]';
  const TTL = { found: 10 * 60e3, missing: 2 * 60e3 };
  const SCAN_DELAY = 120;
  const POLL_MS = 1500;

  GM_addStyle(`
    .gln-check-badge {
      --ink: #5b6b7c; --wash: #f1f4f7; --edge: #d5dde5;
      display: inline-flex; align-items: center; justify-content: center;
      box-sizing: border-box; width: 20px; height: 20px; flex: none;
      margin-inline: .45em; padding: 0;
      border: 1px solid var(--edge); border-radius: 50%;
      background: var(--wash); color: var(--ink);
      vertical-align: middle; cursor: default; user-select: none;
      animation: gln-check-pop 220ms cubic-bezier(.2, .8, .3, 1);
      transition: background-color 180ms ease, color 180ms ease, border-color 180ms ease;
    }
    .gln-check-badge[data-state="found"]   { --ink: #fff; --wash: #22a55e; --edge: #22a55e; }
    .gln-check-badge[data-state="missing"],
    .gln-check-badge[data-state="invalid"] { --ink: #fff; --wash: #e5484d; --edge: #e5484d; }
    .gln-check-badge[data-state="error"]   { --ink: #fff; --wash: #f59f0b; --edge: #f59f0b; cursor: pointer; }

    .gln-check-badge svg { width: 12px; height: 12px; display: block; overflow: visible; }
    .gln-check-badge path {
      fill: none; stroke: currentColor; stroke-width: 2.2;
      stroke-linecap: round; stroke-linejoin: round;
      stroke-dasharray: 1 2;
      animation: gln-check-draw 320ms ease-out 60ms backwards;
    }
    .gln-check-badge[data-state="loading"] svg { animation: gln-check-spin 900ms linear infinite; }
    .gln-check-badge[data-state="loading"] path { stroke-dasharray: none; animation: none; }

    @keyframes gln-check-pop {
      from { opacity: 0; transform: scale(.7); }
      to   { opacity: 1; transform: scale(1); }
    }
    @keyframes gln-check-draw {
      from { stroke-dashoffset: 1.1; opacity: 0; }
      25%  { opacity: 1; }
      to   { stroke-dashoffset: 0; opacity: 1; }
    }
    @keyframes gln-check-spin { to { transform: rotate(360deg); } }

    .gln-check-tip {
      position: fixed; z-index: 2147483647; left: 0; top: 0;
      max-width: 280px; padding: 6px 10px; border-radius: 8px;
      background: #1f2933; color: #fff; direction: rtl; text-align: right;
      font: 500 12px/1.7 inherit; font-family: inherit; white-space: pre-line;
      box-shadow: 0 6px 20px rgba(0, 0, 0, .22);
      pointer-events: none; opacity: 0; visibility: hidden;
      transition: opacity 140ms ease, visibility 140ms;
    }
    .gln-check-tip.show { opacity: 1; visibility: visible; }

    @media (prefers-reduced-motion: reduce) {
      .gln-check-badge, .gln-check-badge path, .gln-check-badge svg,
      .gln-check-tip { animation: none !important; transition: none !important; }
    }`);

  // ---------- icons ----------
  const ICONS = {
    loading: { label: 'در حال بررسی', paths: ['M10 3a7 7 0 1 1-7 7'] },
    found: { label: 'ثبت شده', paths: ['M4.5 10.5l3.7 3.7L15.5 6.5'] },
    missing: { label: 'یافت نشد', paths: ['M5.5 5.5l9 9', 'M14.5 5.5l-9 9'] },
    invalid: { label: 'یافت نشد', paths: ['M5.5 5.5l9 9', 'M14.5 5.5l-9 9'] },
    error: { label: 'خطای استعلام', paths: ['M10 4.5v6.5', 'M10 15v.1'] }
  };

  function setStatus(badge, state, tip) {
    badge._tip = tip || '';
    if (badge.dataset.state !== state) {
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('viewBox', '0 0 20 20');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      for (const d of ICONS[state].paths) {
        const p = document.createElementNS(ns, 'path');
        p.setAttribute('d', d);
        p.setAttribute('pathLength', '1');
        svg.appendChild(p);
      }
      badge.dataset.state = state;
      badge.setAttribute('aria-label', ICONS[state].label);
      badge.replaceChildren(svg);
    }
    if (activeBadge === badge) placeTip(badge);
  }

  // ---------- tooltip (یک المان مشترک، بدون گیر کردن در overflow والدها) ----------
  let tipEl = null, activeBadge = null;
  function placeTip(badge) {
    if (!badge._tip) { hideTip(); return; }
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.className = 'gln-check-tip';
      tipEl.dir = 'rtl';
      tipEl.setAttribute('role', 'tooltip');
      document.body.appendChild(tipEl);
    }
    tipEl.textContent = badge._tip;
    const r = badge.getBoundingClientRect();
    const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    const left = Math.max(8, Math.min(r.left + r.width / 2 - w / 2, innerWidth - w - 8));
    let top = r.top - h - 8;
    if (top < 8) top = r.bottom + 8;
    tipEl.style.left = left + 'px';
    tipEl.style.top = top + 'px';
    tipEl.classList.add('show');
  }
  function hideTip() {
    activeBadge = null;
    tipEl?.classList.remove('show');
  }
  window.addEventListener('scroll', hideTip, true);

  // ---------- GLN helpers ----------
  const toLatinDigits = s => String(s || '')
    .replace(/[۰-۹]/g, c => String(c.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, c => String(c.charCodeAt(0) - 1632));

  function readGln(raw, fromInput) {
    let s = toLatinDigits(raw);
    if (fromInput) s = s.replace(/[\s\-,\u200c\u200e\u200f\u066c]/g, '');
    return s.match(/(?:^|\D)(\d{13})(?!\d)/)?.[1] || null;
  }

  function hasValidCheckDigit(gln) {
    let sum = 0;
    for (let i = 0; i < 12; i++) sum += Number(gln[i]) * (i % 2 ? 3 : 1);
    return (10 - (sum % 10)) % 10 === Number(gln[12]);
  }

  // ---------- network + cache ----------
  function fetchGln(gln) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: 'GET',
        url: 'https://statisticsreports.ttac.ir/Partner/GetPharmacies?Gln=' + encodeURIComponent(gln),
        headers: { Accept: 'application/json' },
        timeout: 15000,
        onload(response) {
          try {
            if (response.status < 200 || response.status >= 300) throw new Error('HTTP ' + response.status);
            let data;
            try { data = JSON.parse(response.responseText); }
            catch { throw new Error('پاسخ نامعتبر از TTAC (غیر JSON)'); }
            if (!Array.isArray(data?.Result)) throw new Error('پاسخ نامعتبر از TTAC');
            const item = data.Result.find(entry => String(entry?.Gln).trim() === gln);
            resolve({ found: Boolean(item), item });
          } catch (error) { reject(error); }
        },
        onerror: () => reject(new Error('ارتباط با TTAC برقرار نشد')),
        ontimeout: () => reject(new Error('مهلت استعلام تمام شد')),
        onabort: () => reject(new Error('استعلام لغو شد'))
      });
    });
  }

  const cache = new Map();
  function queryGln(gln, force = false) {
    const hit = cache.get(gln);
    if (!force && hit && hit.expires > Date.now()) return hit.promise;
    const entry = { expires: Infinity, promise: null };
    entry.promise = fetchGln(gln).then(
      res => { entry.expires = Date.now() + (res.found ? TTL.found : TTL.missing); return res; },
      err => { if (cache.get(gln) === entry) cache.delete(gln); throw err; }
    );
    cache.set(gln, entry);
    return entry.promise;
  }

  // ---------- badge logic ----------
  function lookup(badge, gln, force) {
    badge.dataset.gln = gln;
    setStatus(badge, 'loading', 'در حال بررسی…');
    queryGln(gln, force).then(res => {
      if (badge.dataset.gln !== gln) return;
      if (res.found) {
        const it = res.item || {};
        const tip = [it.Name, it.Address].filter(Boolean).join('\n');
        setStatus(badge, 'found', tip || 'در زنجیره تأمین ثبت شده');
      } else if (hasValidCheckDigit(gln)) {
        setStatus(badge, 'missing', 'در TTAC یافت نشد');
      } else {
        setStatus(badge, 'invalid', 'در TTAC یافت نشد\nرقم کنترل GLN نامعتبر است (احتمالاً اشتباه تایپی)');
      }
    }).catch(e => {
      if (badge.dataset.gln !== gln) return;
      setStatus(badge, 'error', (e && e.message ? e.message : String(e)) + '\nبرای تلاش مجدد کلیک کنید');
    });
  }

  function createBadge(lb) {
    const badge = document.createElement('span');
    badge.setAttribute('data-gln-check', '1');
    badge.className = 'gln-check-badge';
    badge.dir = 'rtl';
    badge.setAttribute('role', 'status');
    badge.addEventListener('pointerenter', () => { activeBadge = badge; placeTip(badge); });
    badge.addEventListener('pointerleave', () => { if (activeBadge === badge) hideTip(); });
    badge.addEventListener('click', e => {
      if (badge.dataset.state !== 'error' || !badge.dataset.gln) return;
      e.preventDefault();
      e.stopPropagation();
      lookup(badge, badge.dataset.gln, true);
    });
    lb.appendChild(badge);
    return badge;
  }

  function processLabel(lb) {
    const box = lb.parentElement;
    if (!box) return;
    let badge = lb.querySelector(BADGE_SEL);
    const input = lb.control || lb.querySelector('input, textarea') || box.querySelector('input, textarea');
    const gln = input && 'value' in input
      ? readGln(input.value, true)
      : readGln(box.innerText, false);
    if (!gln) {
      if (badge) { if (activeBadge === badge) hideTip(); badge.remove(); }
      return;
    }
    if (!badge) badge = createBadge(lb);
    if (badge.dataset.gln === gln) return;
    lookup(badge, gln, false);
  }

  const LABEL_RE = /^\*?\s*GLN\s*[:：*]*\s*\*?$/i;
  function scan() {
    if (activeBadge && !activeBadge.isConnected) hideTip();
    for (const label of document.querySelectorAll('label')) {
      const title = Array.from(label.childNodes)
        .filter(node => !node.matches?.(BADGE_SEL))
        .map(node => node.textContent).join('')
        .replace(/[\u200c\u200e\u200f\u00a0]/g, ' ').trim();
      if (LABEL_RE.test(title)) processLabel(label);
    }
  }

  let timer;
  function scheduleScan() {
    if (timer !== undefined) return;
    timer = setTimeout(() => { timer = undefined; scan(); }, SCAN_DELAY);
  }

  const ignorable = n => {
    const el = n.nodeType === 1 ? n : n.parentElement;
    return el?.closest?.(BADGE_SEL) || el?.closest?.('.gln-check-tip');
  };
  new MutationObserver(records => {
    if (records.some(r => !ignorable(r.target))) scheduleScan();
  }).observe(document.body, {
    childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['value', 'for']
  });

  document.addEventListener('input', scheduleScan, true);
  document.addEventListener('change', scheduleScan, true);
  window.addEventListener('hashchange', scheduleScan);
  window.addEventListener('popstate', scheduleScan);
  setInterval(() => { if (!document.hidden) scan(); }, POLL_MS);
  scan();
})();
