// ==UserScript==
// @name         مقایسه کدپستی با زنجیره تأمین
// @namespace    local.ttac.postal.check
// @version      1.2.0
// @description  مقایسه خودکار کدپستی آی‌مستر با زنجیره تأمین بر اساس GLN؛ نشانگر سبز در صورت تطابق و قرمز در صورت مغایرت
// @match        *://45.132.172.161:3006/*
// @run-at       document-end
// @grant        GM_xmlhttpRequest
// @grant        GM.xmlHttpRequest
// @connect      statisticsreports.ttac.ir
// @connect      45.132.172.161
// ==/UserScript==

(() => {
  'use strict';

  if (window.__ttacPostalCheck2Installed) return;
  window.__ttacPostalCheck2Installed = true;

  const API = 'https://statisticsreports.ttac.ir/Partner/GetPharmacies';
  const chainCache = new Map();
  const imCache = new Map();
  let lastKey = '';
  let timer = null;
  let running = false;
  let refreshing = false;

  // استایل مستقل؛ بدون نیاز به siderRuntime یا کتابخانه خارجی
  const style = document.createElement('style');
  style.id = 'ttac-pc2-check-style';
  style.textContent = `
    .ttac-pc2-marker{
      position:fixed;
      z-index:1200;
      width:24px;
      height:24px;
      display:flex;
      align-items:center;
      justify-content:center;
      cursor:pointer;
      user-select:none;
      color:var(--c,#9e9e9e);
    }
    /* کادر دایره‌ای ثابت */
    .ttac-pc2-marker::before{
      content:'';
      position:absolute;
      inset:0;
      box-sizing:border-box;
      border-radius:50%;
      border:1.5px solid color-mix(in srgb,currentColor 25%,transparent);
    }
    .ttac-pc2-marker svg{
      width:24px;
      height:24px;
      fill:none !important;
      stroke:currentColor !important;
      stroke-width:1.8;
      stroke-linecap:round;
      stroke-linejoin:round;
    }
    /* چرخش فقط هنگام لودینگ */
    .ttac-pc2-loading{cursor:progress;}
    .ttac-pc2-loading::before{
      border-top-color:currentColor;
      animation:ttac-pc2-spin 1.1s linear infinite;
    }
    .ttac-pc2-marker::after{
      content:attr(data-tip);
      position:absolute;
      bottom:calc(100% + 6px);
      left:50%;
      transform:translateX(-50%);
      padding:4px 8px;
      border-radius:4px;
      background:rgba(97,97,97,.92);
      color:#fff;
      font:11px/1.5 inherit;
      font-family:inherit;
      white-space:nowrap;
      direction:rtl;
      visibility:hidden;
      pointer-events:none;
    }
    .ttac-pc2-marker:hover::after{visibility:visible;}
    @keyframes ttac-pc2-spin{to{transform:rotate(360deg)}}
  `;
  (document.head || document.documentElement).appendChild(style);

  const toDigits = (s) => (s || '')
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/\D/g, '');

  const normLabel = (s) => (s || '')
    .replace(/[يى]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/[\u200c\s]+/g, ' ')
    .trim();

  function getField(names) {
    const labels = [...document.querySelectorAll('label')];
    const label = labels.find((l) => names.includes(normLabel(l.innerText)));
    if (!label || !label.parentElement) return null;

    const container = label.parentElement;
    const valueEl = container.querySelector('input, textarea, p, h6');
    let value = '';

    if (valueEl) {
      value = (valueEl.tagName === 'INPUT' || valueEl.tagName === 'TEXTAREA')
        ? (valueEl.value || '')
        : (valueEl.innerText || '');
    }

    return {
      container,
      valueEl,
      value: toDigits(value)
    };
  }

  function removeMarkers() {
    document.querySelectorAll('[data-ttac-pc2-check]')
      .forEach((e) => e.remove());
  }

  const COLORS = { ok: '#1e8e3e', bad: '#d93025', warn: '#e8710a' };
  const ICONS = {
    ok: '<path d="M8 12.3l2.7 2.7 5.3-5.8"/>',
    bad: '<path d="M9 9l6 6M15 9l-6 6"/>',
    warn: '<path d="M12 7.5v5.5M12 16.3v.1"/>',
    loading: ''
  };

  // نشانگر خارج از کادرهای صفحه قرار می‌گیرد تا اندازه آن‌ها را تغییر ندهد
  const STORE = 'ttac-pc2-results';

  function readResults() {
    try {
      return JSON.parse(localStorage.getItem(STORE)) || {};
    } catch (e) {
      return {};
    }
  }

  function saveResult(id, state, tip) {
    if (!id || state === 'loading') return;
    try {
      const all = readResults();
      if (state === 'warn') delete all[id];
      else all[id] = { state, tip };
      localStorage.setItem(STORE, JSON.stringify(all));
    } catch (e) { /* حافظه در دسترس نیست */ }
  }

  // نمایش فوری نشانگر همزمان با ظاهر شدن فیلد؛ بررسی در پس‌زمینه انجام می‌شود
  function showInstantly() {
    const id = getRecordId();
    const marker = document.querySelector('[data-ttac-pc2-check]');
    if (!id || (marker && marker.getAttribute('data-record') === id)) return;

    const field = getField(['کد پستی']);
    if (!field) return;

    const last = readResults()[id];
    lastKey = '';
    if (marker) marker.style.removeProperty('--c');
    showMarker(
      field,
      last ? last.state : 'loading',
      last ? last.tip : 'در بررسی'
    );
    check();
  }

  function showMarker(postalField, state, tip) {
    let marker = document.querySelector('[data-ttac-pc2-check]');

    if (!marker) {
      marker = document.createElement('span');
      marker.setAttribute('data-ttac-pc2-check', '1');
      marker.addEventListener('click', refresh);
      document.documentElement.appendChild(marker);
    }

    marker.setAttribute('data-record', getRecordId());
    saveResult(getRecordId(), state, tip);

    // فونت همان فونت سایت
    const siteLabel = postalField.container.querySelector('label');
    if (siteLabel) marker.style.fontFamily = getComputedStyle(siteLabel).fontFamily;
    marker.setAttribute('data-tip', tip);
    marker.setAttribute('aria-label', tip);

    // هنگام لودینگ، رنگ وضعیت قبلی حفظ می‌شود
    if (COLORS[state]) marker.style.setProperty('--c', COLORS[state]);

    if (marker.getAttribute('data-state') !== state) {
      marker.setAttribute('data-state', state);
      marker.className = 'ttac-pc2-marker ttac-pc2-' + state;
      marker.innerHTML = '<svg viewBox="0 0 24 24">' + ICONS[state] + '</svg>';
    }

    placeMarker();
  }

  // قرار دادن نشانگر در سمت چپ کادر کد پستی
  function placeMarker() {
    const marker = document.querySelector('[data-ttac-pc2-check]');
    if (!marker) return;

    const field = marker.getAttribute('data-record') === getRecordId()
      ? getField(['کد پستی'])
      : null;

    let visible = false;

    if (field) {
      const box = field.container.getBoundingClientRect();
      const row = (field.valueEl || field.container).getBoundingClientRect();
      const x = box.left + 12;
      const y = row.top + row.height / 2 - 12;

      marker.style.left = x + 'px';
      marker.style.top = y + 'px';

      // اگر کادر زیر هدر یا پنجره دیگری رفته باشد، نشانگر پنهان شود
      const hit = document.elementsFromPoint(x + 12, y + 12)
        .find((el) => !marker.contains(el));

      visible = box.width > 0 && !!hit &&
        (field.container.contains(hit) || hit.contains(field.container));
    }

    marker.style.visibility = visible ? 'visible' : 'hidden';
  }

  // دریافت دوباره اطلاعات با کلیک روی نشانگر
  async function refresh(event) {
    event.preventDefault();
    event.stopPropagation();

    if (refreshing || running) return;

    const postalField = getField(['کد پستی']);
    if (!postalField) return;

    refreshing = true;
    showMarker(postalField, 'loading', 'در بررسی');

    imCache.delete(getRecordId());
    chainCache.clear();
    lastKey = '';

    try {
      // حداقل زمان نمایش لودینگ
      await new Promise((resolve) => setTimeout(resolve, 500));
      await check(true);
    } finally {
      refreshing = false;
      schedule();
    }
  }

  function getImasterToken() {
    let token = '';

    try {
      token = localStorage.getItem('USER_TOKEN') || '';
    } catch (e) {
      token = '';
    }

    try {
      const p = JSON.parse(token);
      if (typeof p === 'string') token = p;
    } catch (e) {
      token = token.replace(/^"|"$/g, '');
    }

    return token;
  }

  function getRecordId() {
    const m = (location.hash || '')
      .match(/customercreaterequest\/(\d+)/i);

    return m ? m[1] : '';
  }

  // درخواست JSON مستقل؛ در Tampermonkey از GM_xmlhttpRequest برای عبور از CORS استفاده می‌شود
  function requestJson(url, headers = {}) {
    return new Promise((resolve, reject) => {
      const gmRequest =
        (typeof GM_xmlhttpRequest === 'function' && GM_xmlhttpRequest) ||
        (typeof GM !== 'undefined' && GM &&
          typeof GM.xmlHttpRequest === 'function'
          ? GM.xmlHttpRequest.bind(GM)
          : null);

      if (gmRequest) {
        gmRequest({
          method: 'GET',
          url,
          timeout: 12000,
          anonymous: false,
          headers: Object.assign(
            { Accept: 'application/json' },
            headers
          ),

          onload: (response) => {
            if (response.status < 200 || response.status >= 300) {
              reject(new Error('HTTP ' + response.status));
              return;
            }

            try {
              resolve(JSON.parse(response.responseText));
            } catch (e) {
              reject(e);
            }
          },

          onerror: () => reject(new Error('Network error')),
          ontimeout: () => reject(new Error('Request timeout'))
        });

        return;
      }

      // fallback برای اجراکننده‌هایی که fetch و CORS هر دو را پشتیبانی می‌کنند
      fetch(url, {
        credentials: 'include',
        headers: Object.assign(
          { Accept: 'application/json' },
          headers
        )
      })
        .then((res) => {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(resolve, reject);
    });
  }

  // درخواست داخلی آی‌مستر؛ بدون وابستگی به runtime اختصاصی
  async function fetchImaster(id) {
    if (!id) return null;
    if (imCache.has(id)) return imCache.get(id);

    let out = null;

    try {
      const base = location.protocol +
        '//' + location.hostname + ':8086/v2';

      const token = getImasterToken();
      const headers = token
        ? { Authorization: 'Bearer ' + token }
        : {};

      const json = await requestJson(
        base + '/accounts/customercreaterequest/' + id,
        headers
      );

      let data = json && json.data ? json.data : null;

      if (Array.isArray(data)) {
        data = data[0] || null;
      }

      if (data &&
          (data.gln !== undefined ||
           data.postalcode !== undefined)) {

        out = {
          gln: toDigits(data.gln || ''),
          postalcode: toDigits(data.postalcode || '')
        };
      }

    } catch (e) {
      out = null;
    }

    if (out) imCache.set(id, out);

    return out;
  }

  // درخواست TTAC؛ از همان درخواست‌گر مستقل استفاده می‌شود
  function requestTtac(url) {
    return requestJson(url);
  }

  async function fetchChainPostal(gln) {
    if (chainCache.has(gln)) {
      return chainCache.get(gln);
    }

    const url = API +
      '?PageNumber=1&PageSize=13&Gln=' +
      encodeURIComponent(gln) +
      '&Provice=&County=&City=&PartnerTypeId=';

    let postal = '';

    try {
      const json = await requestTtac(url);

      if (json &&
          Array.isArray(json.Result) &&
          json.Result.length &&
          json.Result[0]) {

        postal = toDigits(json.Result[0].PostalCode || '');
      }

    } catch (e) {
      postal = null;
    }

    if (postal !== null) chainCache.set(gln, postal);

    return postal;
  }

  async function check(forced) {
    if (running || (refreshing && !forced)) return;

    const postalField = getField(['کد پستی']);
    if (!postalField) return;

    const id = getRecordId();
    const im = await fetchImaster(id);

    const domGln = getField(['GLN']);

    const gln = (im && im.gln) ||
      (domGln ? domGln.value : '');

    const imasterPostal = (im && im.postalcode) ||
      postalField.value;

    if (!gln || !imasterPostal) {
      lastKey = '';
      showMarker(postalField, 'warn', 'اطلاعات ناقص');
      return;
    }

    const key = id + '|' + gln + '|' + imasterPostal;

    if (key === lastKey &&
        document.querySelector('[data-ttac-pc2-check]')) {
      return;
    }

    lastKey = key;

    running = true;

    try {
      const chainPostal = await fetchChainPostal(gln);

      const againPostal = getField(['کد پستی']);
      if (!againPostal) return;

      // اگر شناسه رکورد در فاصله جستجو عوض شده باشد، نتیجه قدیمی را نمایش نده
      if (getRecordId() !== id) {
        lastKey = '';
        schedule();
        return;
      }

      if (chainPostal === null) {
        showMarker(againPostal, 'warn', 'خطای دریافت');
      } else if (!chainPostal) {
        showMarker(againPostal, 'warn', 'ثبت نشده');
      } else if (chainPostal === imasterPostal) {
        showMarker(againPostal, 'ok', 'مطابقت دارد');
      } else {
        showMarker(againPostal, 'bad', 'مغایرت');
      }

    } finally {
      running = false;
    }
  }

  function schedule() {
    showInstantly();

    if (timer) clearTimeout(timer);

    timer = setTimeout(() => {
      check();
    }, 400);
  }

  function start() {
    showInstantly();
    check();

    const mo = new MutationObserver(() => schedule());

    mo.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });

    window.addEventListener('hashchange', schedule);
    window.addEventListener('scroll', placeMarker, true);
    window.addEventListener('resize', placeMarker);
    setInterval(placeMarker, 250);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, {
      once: true
    });
  } else {
    start();
  }

})();
