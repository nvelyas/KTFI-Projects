// ==UserScript==
// @bound-url    http://45.132.172.161:3006/#/wm/asn/1405002333/show
// @name         تکثیر ردیف هر کالا به‌عنوان جایزه 
// @version      1.5.2
// @author       KTFI
// @namespace    http://tampermonkey.net/
// @description  روی هر ردیف عادی در جدول «اقلام ورود به انبار» یک دکمهٔ آیکونی «جایزه» اضافه می‌کند (بدون تغییر ارتفاع ردیف)؛ هنگام کلیک تعداد را در پنجره‌ای داخل سایت می‌پرسد و ردیف جایزه را می‌سازد. ردیف‌های جایزه دکمه ندارند.
// @changelog    نسخهٔ چهاردهم: توضیح پنجره در یک خط و بازگشت ظاهر دکمه به حالت قبل.
// @match        http://45.132.172.161:3006/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';
  if (location.host !== '45.132.172.161:3006') return;
  if (window.__asnDupInstalled) return;
  window.__asnDupInstalled = true;

  // --- styles ---
  function ensureStyle() {
    if (!document.documentElement || document.getElementById('asn-dup-style')) return;
    const s = document.createElement('style');
    s.id = 'asn-dup-style';
    s.textContent = [
      'td:has(> .asn-dup-btn){position:relative}',
      '.asn-dup-btn{position:absolute;left:10px;top:0;bottom:0;margin:auto 0;display:flex;align-items:center;justify-content:center;width:24px;height:24px;padding:0;border:1px solid rgba(0,0,0,.08);border-radius:50%;background:#fff;color:#2e7d32;box-shadow:0 1px 3px rgba(0,0,0,.18);cursor:pointer;box-sizing:border-box;transition:background-color .15s,color .15s,box-shadow .15s}',
      '.asn-dup-btn:hover,.asn-dup-btn:focus-visible{background:#2e7d32;border-color:#2e7d32;color:#fff;box-shadow:0 2px 7px rgba(0,0,0,.28);outline:none}',
      '.asn-dup-btn svg{width:14px;height:14px;pointer-events:none;transition:opacity .25s,transform .25s}',
      '.asn-dup-btn::after{content:"";position:absolute;inset:4px;border:2px solid rgba(46,125,50,.2);border-top-color:#2e7d32;border-radius:50%;opacity:0;transform:scale(.5);pointer-events:none;transition:opacity .25s,transform .25s}',
      '.asn-dup-btn.is-loading,.asn-dup-btn.is-loading:hover{background:#fff;border-color:rgba(0,0,0,.08);color:#2e7d32;cursor:wait}',
      '.asn-dup-btn.is-loading svg{opacity:0;transform:scale(.4)}',
      '.asn-dup-btn.is-loading::after{opacity:1;transform:scale(1);animation:asn-dup-spin .8s linear infinite}',
      '@keyframes asn-dup-spin{from{rotate:0deg}to{rotate:360deg}}',
      '.asn-dup-tip{position:fixed;z-index:2147483647;padding:8px 11px;border-radius:5px;background:#212121;color:#fff;font-family:inherit;font-size:12px;font-weight:700;line-height:1.6;white-space:nowrap;direction:rtl;pointer-events:none;box-shadow:0 3px 10px rgba(0,0,0,.3);opacity:0;visibility:hidden;transform:translateY(4px);transition:opacity .15s,transform .15s,visibility .15s}',
      '.asn-dup-tip.is-visible{opacity:1;visibility:visible;transform:translateY(0)}',
      '.asn-dup-toasts{position:fixed;bottom:24px;left:50%;transform:translateX(-50%);z-index:2147483647;display:flex;flex-direction:column;gap:8px;width:max-content;max-width:calc(100vw - 32px)}',
      '.asn-dup-toast{display:flex;align-items:flex-start;gap:10px;min-width:280px;max-width:420px;padding:11px 14px;border-radius:6px;background:#212121;color:#fff;direction:rtl;text-align:right;box-shadow:0 6px 20px rgba(0,0,0,.3);box-sizing:border-box;animation:asn-dup-in .22s ease-out;transition:opacity .2s,transform .2s}',
      '.asn-dup-toast.is-leaving{opacity:0;transform:translateY(8px)}',
      '.asn-dup-toast-icon{flex:none;width:20px;height:20px;margin-top:1px;fill:#66bb6a}',
      '.asn-dup-toast.is-error .asn-dup-toast-icon{fill:#ef5350}',
      '.asn-dup-toast-body{flex:1}',
      '.asn-dup-toast-title{font-size:13px;font-weight:700;line-height:1.7}',
      '.asn-dup-toast-text{font-size:12px;line-height:1.8;color:#bdbdbd}',
      '.asn-dup-toast-close{flex:none;border:0;background:transparent;color:#9e9e9e;font-size:18px;line-height:20px;padding:0;cursor:pointer}',
      '.asn-dup-toast-close:hover{color:#fff}',
      '.asn-dup-overlay{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(15,20,30,.45);direction:rtl;opacity:0;transition:opacity .2s ease}',
      '.asn-dup-overlay.is-open{opacity:1}',
      '.asn-dup-dialog{width:420px;max-width:100%;padding:20px;border-radius:10px;background:#fff;color:#212121;text-align:right;box-shadow:0 16px 48px rgba(0,0,0,.28);box-sizing:border-box;transform:translateY(12px) scale(.97);transition:transform .22s cubic-bezier(.2,.8,.2,1)}',
      '.asn-dup-overlay.is-open .asn-dup-dialog{transform:none}',
      '.asn-dup-desc{margin:0;font-size:12.5px;line-height:1.9;color:#333}',
      '.asn-dup-product{margin:12px 0 0;padding:8px 10px;border-radius:6px;background:#f5f5f5;font-size:12px;line-height:1.9}',
      '.asn-dup-label{display:block;margin:14px 0 6px;font-size:12px;font-weight:700}',
      '.asn-dup-input{display:block;width:100%;height:38px;padding:0 12px;border:1px solid #ccc;border-radius:6px;background:#fff;color:#212121;font:inherit;font-size:14px;direction:ltr;text-align:right;box-sizing:border-box;outline:none;transition:border-color .15s,box-shadow .15s}',
      '.asn-dup-input:focus{border-color:#212121;box-shadow:0 0 0 2px rgba(33,33,33,.12)}',
      '.asn-dup-input[aria-invalid="true"]{border-color:#c62828}',
      '.asn-dup-error{min-height:20px;margin-top:4px;font-size:11px;line-height:20px;color:#c62828}',
      '.asn-dup-actions{display:flex;justify-content:flex-end;gap:8px;margin-top:8px}',
      '.asn-dup-action{height:34px;padding:0 16px;border:1px solid #d6d6d6;border-radius:6px;background:#fff;color:#212121;font:inherit;font-size:12px;font-weight:700;cursor:pointer;transition:background-color .15s}',
      '.asn-dup-action:hover{background:#f2f2f2}',
      '.asn-dup-action.is-primary{border-color:#212121;background:#212121;color:#fff}',
      '.asn-dup-action.is-primary:hover{background:#000}',
      '.asn-dup-action:focus-visible{outline:2px solid #90caf9;outline-offset:2px}',
      '@keyframes asn-dup-in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}'
    ].join('');
    (document.head || document.documentElement).appendChild(s);
  }

  function isAsnItemsGrid(row) {
    return !!row.querySelector('[id^="cell-field-isoffer-"]');
  }
  function isOfferRow(row) {
    const iso = row.querySelector('[id^="cell-field-isoffer-"]');
    if (!iso) return false;
    const svg = iso.querySelector('[data-testid]');
    if (svg) return svg.getAttribute('data-testid') === 'true';
    const t = iso.querySelector('span[title]');
    return !!(t && t.getAttribute('title') === 'بله');
  }
  function rowIdOf(row) {
    const iso = row.querySelector('[id^="cell-field-isoffer-"]');
    const m = iso && iso.id.match(/(\d+)$/);
    return m ? m[1] : null;
  }
  const ICON_OK = 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm-2 15-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8z';
  const ICON_ERROR = 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm1 15h-2v-2h2zm0-4h-2V7h2z';
  function toast(title, text, ok) {
    let box = document.querySelector('.asn-dup-toasts');
    if (!box) {
      box = document.createElement('div');
      box.className = 'asn-dup-toasts';
      document.body.appendChild(box);
    }
    const t = document.createElement('div');
    t.className = 'asn-dup-toast' + (ok ? '' : ' is-error');
    t.setAttribute('role', ok ? 'status' : 'alert');
    t.innerHTML = '<svg class="asn-dup-toast-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="' + (ok ? ICON_OK : ICON_ERROR) + '"/></svg>'
      + '<div class="asn-dup-toast-body"><div class="asn-dup-toast-title"></div><div class="asn-dup-toast-text"></div></div>'
      + '<button type="button" class="asn-dup-toast-close" aria-label="بستن">×</button>';
    t.querySelector('.asn-dup-toast-title').textContent = title;
    t.querySelector('.asn-dup-toast-text').textContent = text;
    const close = () => { t.classList.add('is-leaving'); setTimeout(() => t.remove(), 200); };
    t.querySelector('.asn-dup-toast-close').addEventListener('click', close);
    box.appendChild(t);
    setTimeout(close, ok ? 4500 : 7000);
  }

  // --- icon & tooltip ---
  const TIP_TEXT = 'تکثیر این ردیف به‌عنوان جایزه';
  const GIFT_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'
    + '<rect x="3" y="8" width="18" height="4" rx="1"/>'
    + '<path d="M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7"/>'
    + '<path d="M7.5 8a2.5 2.5 0 0 1 0-5C9.5 3 11 5 12 8c1-3 2.5-5 4.5-5a2.5 2.5 0 0 1 0 5"/></svg>';
  let tip = null;
  let tipOwner = null;

  function showTip(btn) {
    if (btn.classList.contains('is-loading')) return;
    if (!tip) {
      tip = document.createElement('div');
      tip.className = 'asn-dup-tip';
      tip.setAttribute('role', 'tooltip');
      tip.textContent = TIP_TEXT;
      document.body.appendChild(tip);
    }
    tipOwner = btn;
    // appended to body with fixed position, so grid cells cannot clip it
    const b = btn.getBoundingClientRect();
    const w = tip.offsetWidth;
    const h = tip.offsetHeight;
    const left = Math.max(8, Math.min(b.left + b.width / 2 - w / 2, document.documentElement.clientWidth - w - 8));
    const top = b.top - h - 8;
    tip.style.left = left + 'px';
    tip.style.top = (top < 8 ? b.bottom + 8 : top) + 'px';
    tip.classList.add('is-visible');
  }

  function hideTip() {
    tipOwner = null;
    if (tip) tip.classList.remove('is-visible');
  }

  // --- API call (uses the app's own token) ---
  function readToken() {
    const raw = localStorage.getItem('USER_TOKEN') || '';
    try { return JSON.parse(raw); } catch (e) { return raw; }
  }

  async function apiDuplicate(itemId, qty) {
    const token = readToken();
    // window.configFile is visible only when the script runs in the MAIN world
    const api = (window.configFile && window.configFile.API_URL) || 'http://45.132.172.161:8086';
    const uid = localStorage.getItem('USER_ID');
    const H = { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token };

    const srcRes = await fetch(api + '/v2/wm/asnitems/' + itemId + '?clientCacheKey=' + uid, { headers: H });
    const srcJson = await srcRes.json();
    if (!srcJson || !srcJson.data) return { ok: false, error: 'no-data', raw: srcJson };

    const body = Object.assign({}, srcJson.data);
    ['id', 'asnitems_id', 'createuserid', 'createdate', 'updateuserid', 'updatedate', 'deleteddate']
      .forEach((k) => delete body[k]);
    Object.keys(body).forEach((k) => { if (k.indexOf('__') === 0) delete body[k]; });
    ['expiredate', 'gexpiredate', 'productdate', 'gproductdate']
      .forEach((k) => { if (body[k]) body[k] = String(body[k]).slice(0, 10); });
    body.isoffer = true;
    body.discountpercent = 100;
    if (qty != null) body.invqty = qty;

    const r = await fetch(api + '/v2/wm/asnitems?clientCacheKey=' + uid, { method: 'POST', headers: H, body: JSON.stringify(body) });
    const out = await r.json().catch(() => null);
    if (out && out.status && out.data) return { ok: true, newId: out.data.id };
    return { ok: false, status: r.status, raw: out };
  }

  function refreshGrids() {
    // Click the grid toolbar refresh (material icon 'refresh') scoped near the items grid
    const itemsRow = [...document.querySelectorAll('tr.dx-data-row')].find(isAsnItemsGrid);
    const grid = itemsRow && itemsRow.closest('.dx-datagrid');
    let btn = null;
    if (grid) {
      let scope = grid.closest('div');
      for (let i = 0; i < 6 && scope && !btn; i++) {
        scope = scope.parentElement;
        if (scope) btn = [...scope.querySelectorAll('button')].find(b => (b.textContent || '').trim() === 'refresh');
      }
    }
    if (!btn) btn = [...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === 'refresh');
    if (btn) { btn.click(); return true; }
    return false;
  }

  // returns the quantity, or NaN when the text is not a positive number
  function parseQty(input) {
    const normalized = String(input)
      .replace(/[,٬\s]/g, '')
      .replace(/[٫/]/g, '.')
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
    const qty = Number(normalized);
    return qty > 0 && Number.isFinite(qty) ? qty : NaN;
  }

  let closeDialog = null;
  // in-page replacement for window.prompt; resolves with the quantity, or null when cancelled
  function askQty(productName, defaultQty) {
    if (closeDialog) return Promise.resolve(null);
    return new Promise((resolve) => {
      const opener = document.activeElement;
      const overlay = document.createElement('div');
      overlay.className = 'asn-dup-overlay';
      overlay.innerHTML = '<form class="asn-dup-dialog" role="dialog" aria-modal="true" aria-label="ثبت جایزه" novalidate>'
        + '<p class="asn-dup-desc">یک نسخه از این ردیف با تخفیف ۱۰۰٪ به‌عنوان جایزه ثبت می‌شود.</p>'
        + '<div class="asn-dup-product"></div>'
        + '<label class="asn-dup-label" for="asn-dup-qty">تعداد جایزه</label>'
        + '<input class="asn-dup-input" id="asn-dup-qty" type="text" inputmode="decimal" autocomplete="off">'
        + '<div class="asn-dup-error" role="alert"></div>'
        + '<div class="asn-dup-actions"><button type="button" class="asn-dup-action">انصراف</button>'
        + '<button type="submit" class="asn-dup-action is-primary">ثبت جایزه</button></div></form>';
      const form = overlay.querySelector('form');
      const input = overlay.querySelector('input');
      const error = overlay.querySelector('.asn-dup-error');
      const product = overlay.querySelector('.asn-dup-product');
      if (productName) product.textContent = productName; else product.remove();
      input.value = defaultQty;

      const done = (value) => {
        if (!closeDialog) return;
        closeDialog = null;
        overlay.classList.remove('is-open');
        setTimeout(() => overlay.remove(), 220);
        if (opener && opener.isConnected) opener.focus({ preventScroll: true });
        resolve(value);
      };
      closeDialog = () => done(null);

      form.addEventListener('submit', (ev) => {
        ev.preventDefault();
        const qty = parseQty(input.value);
        if (Number.isNaN(qty)) {
          error.textContent = 'عددی بزرگ‌تر از صفر وارد کنید.';
          input.setAttribute('aria-invalid', 'true');
          input.focus();
          return;
        }
        done(qty);
      });
      input.addEventListener('input', () => { error.textContent = ''; input.removeAttribute('aria-invalid'); });
      overlay.querySelector('.asn-dup-action').addEventListener('click', () => done(null));
      overlay.addEventListener('mousedown', (ev) => { if (ev.target === overlay) { ev.preventDefault(); done(null); } });
      // keep keys inside the dialog: Esc closes, Tab cycles, the page's shortcuts stay quiet
      overlay.addEventListener('keydown', (ev) => {
        ev.stopPropagation();
        if (ev.key === 'Escape') { ev.preventDefault(); done(null); return; }
        if (ev.key !== 'Tab') return;
        const items = [...form.querySelectorAll('input,button')];
        const next = (items.indexOf(document.activeElement) + (ev.shiftKey ? -1 : 1) + items.length) % items.length;
        ev.preventDefault();
        items[next].focus();
      });

      document.body.appendChild(overlay);
      void overlay.offsetWidth; // so the opening transition runs
      overlay.classList.add('is-open');
      input.focus();
      input.select();
    });
  }

  const busyIds = new Set();
  function setLoading(btn, on) {
    btn.classList.toggle('is-loading', on);
    if (on) btn.setAttribute('aria-busy', 'true'); else btn.removeAttribute('aria-busy');
  }
  function syncBusy() {
    document.querySelectorAll('.asn-dup-btn').forEach((b) => setLoading(b, busyIds.has(b.dataset.asnItemId)));
  }

  async function onDupClick(btn) {
    const id = btn.dataset.asnItemId;
    if (busyIds.has(id)) return;
    if (!id) { toast('ردیف شناسایی نشد', 'صفحه را تازه‌سازی کنید و دوباره تلاش کنید.', false); return; }
    const row = btn.closest('tr.dx-data-row');
    const qtySpan = row && row.querySelector('[id^="cell-field-invqty-"] span[data-test-number-field-name="invqty"]');
    const defaultQty = qtySpan ? (qtySpan.getAttribute('title') || '').replace(/,/g, '') : '';
    const nameLink = row && row.querySelector('[data-test-grid-column-link-name="productmain_id"]');
    const qty = await askQty(nameLink ? nameLink.textContent.trim() : '', defaultQty);
    if (qty === null || busyIds.has(id)) return;
    busyIds.add(id);
    syncBusy();
    const startedAt = Date.now();
    try {
      const res = await apiDuplicate(id, qty);
      if (res && res.ok) {
        toast('ردیف جایزه اضافه شد', 'تعداد: ' + qty.toLocaleString('fa-IR') + '  •  شناسهٔ ردیف: ' + res.newId, true);
        setTimeout(() => { if (!refreshGrids()) location.reload(); }, 400);
      } else {
        console.error('[asn-dup]', res);
        const reason = res && res.raw && typeof res.raw.message === 'string' ? res.raw.message : '';
        const code = res && res.status ? ' (کد ' + res.status + ')' : '';
        toast('ردیف جایزه ثبت نشد', reason || 'سرور درخواست را نپذیرفت' + code + '. دوباره تلاش کنید.', false);
      }
    } catch (e) {
      console.error('[asn-dup]', e);
      toast('پاسخی از سرور دریافت نشد', 'پیش از تلاش دوباره، جدول را تازه‌سازی و بررسی کنید.', false);
    } finally {
      // keep the spinner visible briefly so a fast response does not just flicker
      const rest = Math.max(0, 600 - (Date.now() - startedAt));
      setTimeout(() => { busyIds.delete(id); syncBusy(); }, rest);
    }
  }

  // --- inject buttons ---
  function inject() {
    ensureStyle();
    let changed = false;
    document.querySelectorAll('tr.dx-data-row').forEach((row) => {
      if (!isAsnItemsGrid(row)) return;
      const existing = row.querySelector('.asn-dup-btn');
      // wait until the "is offer" value is rendered, so bonus rows never flash a button
      if (!row.querySelector('[id^="cell-field-isoffer-"] [data-testid], [id^="cell-field-isoffer-"] span[title]')) return;
      if (isOfferRow(row)) { if (existing) { existing.remove(); changed = true; } return; }
      const anchor = row.querySelector('[data-test-grid-column-link-name="productmain_id"]');
      const host = (anchor && anchor.closest('td')) || (row.cells && row.cells[0]);
      if (existing) {
        if (host && existing.parentElement !== host) host.appendChild(existing);
        const rid = rowIdOf(row);
        if (rid && existing.dataset.asnItemId !== rid) existing.dataset.asnItemId = rid;
        setLoading(existing, busyIds.has(existing.dataset.asnItemId));
        return;
      }
      if (!host) return;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'asn-dup-btn';
      btn.innerHTML = GIFT_ICON;
      btn.setAttribute('aria-label', TIP_TEXT);
      btn.dataset.asnItemId = rowIdOf(row) || '';
      btn.addEventListener('click', (ev) => { ev.preventDefault(); ev.stopPropagation(); hideTip(); onDupClick(btn); });
      btn.addEventListener('mouseenter', () => showTip(btn));
      btn.addEventListener('mouseleave', hideTip);
      btn.addEventListener('focus', () => { if (btn.matches(':focus-visible')) showTip(btn); });
      btn.addEventListener('blur', hideTip);
      setLoading(btn, busyIds.has(btn.dataset.asnItemId));
      host.appendChild(btn);
      changed = true;
    });
    return changed;
  }

  inject();

  // SPA / grid re-renders: watch for new rows, but only while on relevant pages
  const mo = new MutationObserver(() => {
    inject();
    if (tipOwner && !tipOwner.isConnected) hideTip();
  });
  mo.observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['id', 'data-testid', 'title'] });
  window.addEventListener('hashchange', () => { if (closeDialog) closeDialog(); hideTip(); setTimeout(inject, 800); });
  window.addEventListener('scroll', hideTip, true);
})();
