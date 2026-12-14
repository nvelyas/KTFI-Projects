// ==UserScript==
// @bound-url    http://45.132.172.161:3006/#/wm/asn/1405002108/show
// @name         پر کننده خودکار قیمت و تخفیف هنگام فعالسازی جایزه
// @description  هنگام فعال شدن جایزه، قیمت خرید 0 و درصد تخفیف 100 می‌شود؛ با غیرفعال کردن، مقادیر قبلی برمی‌گردد
// @version      1.0.0
// @match        *://45.132.172.161:3006/*
// @run-at       document-start
// @grant        none
// @changelog    نسخه 1.1: رفع اجرای دوباره (change + click)، محدود کردن به همان ردیف/فرم، blur واقعی برای ری‌اکت، تلاش مجدد و تأیید مقدار نهایی، بازگردانی مقادیر قبلی هنگام برداشتن تیک (بدون هیچ نوتیف)
// @updateURL    https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/offer-price-discount.user.js
// @downloadURL  https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/offer-price-discount.user.js
// ==/UserScript==
(function () {
  'use strict';
  if (window.__isofferAutoDone) return;
  window.__isofferAutoDone = true;

  var CFG = {
    price: '0',
    discount: '100',
    restoreOnUncheck: true,   // با برداشتن تیک جایزه، مقادیر قبلی برگردد
    step: 80,                 // فاصله بین مراحل (ms)
    maxTries: 6               // حداکثر تلاش برای اعمال و تأیید
  };

  var state = new WeakMap();      // سوییچ -> true وقتی اعمال شده
  var snapshots = new WeakMap();  // سوییچ -> مقادیر قبلی
  var runs = new WeakMap();       // سوییچ -> توکن اجرای جاری (برای لغو)

  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  function toNum(v) {
    var s = String(v == null ? '' : v).trim();
    if (s === '') return NaN;
    s = s.replace(/[۰-۹]/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(d); })
         .replace(/[٠-٩]/g, function (d) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(d); })
         .replace(/[,٬\s]/g, '').replace('٫', '.');
    return Number(s);
  }

  // نزدیک‌ترین والدی که فیلد قیمت دارد (برای صفحه‌هایی با چند ردیف/فرم)
  function findScope(sw) {
    var n = sw.parentElement;
    while (n && n !== document.documentElement) {
      if (n.querySelector('input[name="buyprice"]')) return n;
      n = n.parentElement;
    }
    return document;
  }

  function q(scope, name) { return scope.querySelector('input[name="' + name + '"]'); }

  function fireBlur(el) {
    el.dispatchEvent(new FocusEvent('blur', { bubbles: false }));
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
  }

  function setField(el, val) {
    if (!el) return false;
    var wasActive = document.activeElement === el;
    try { el.focus({ preventScroll: true }); } catch (e) { try { el.focus(); } catch (e2) {} }
    try {
      var setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
      setter.call(el, String(val));
    } catch (e) { el.value = String(val); }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    // blur واقعی (ری‌اکت به focusout گوش می‌دهد، نه blur ساختگی)
    if (document.activeElement === el) { try { el.blur(); } catch (e) {} }
    else if (!wasActive) { fireBlur(el); }
    return true;
  }

  async function applyOffer(sw) {
    var token = {};
    runs.set(sw, token);
    state.set(sw, true);
    var alive = function () { return runs.get(sw) === token && sw.isConnected && sw.checked; };

    for (var i = 0; i < CFG.maxTries && alive(); i++) {
      var scope = findScope(sw);
      var price = q(scope, 'buyprice');
      var disc = q(scope, 'discountpercent');
      if (!price || !disc) { await sleep(CFG.step * (i + 1)); continue; }

      if (!snapshots.has(sw)) snapshots.set(sw, { price: price.value, discount: disc.value });

      setField(price, CFG.price);
      await sleep(CFG.step);
      if (!alive()) return;
      setField(disc, CFG.discount);
      await sleep(CFG.step);
      if (!alive()) return;
      var net = q(scope, 'buypricewithdiscount');
      if (net) fireBlur(net);
      await sleep(CFG.step);
      if (!alive()) return;

      // تأیید: اگر برنامه مقدار را بازنویسی کرده، دوباره تلاش می‌کنیم
      if (toNum(price.value) === Number(CFG.price) && toNum(disc.value) === Number(CFG.discount)) {
        return;
      }
      await sleep(CFG.step * (i + 1));
    }
  }

  function restoreOffer(sw) {
    runs.set(sw, {});        // لغو اجرای در حال انجام
    state.delete(sw);
    var snap = snapshots.get(sw);
    snapshots.delete(sw);
    if (!CFG.restoreOnUncheck || !snap) return;
    var scope = findScope(sw);
    var price = q(scope, 'buyprice');
    var disc = q(scope, 'discountpercent');
    var did = false;
    // فقط فیلدهایی که هنوز مقدار خودکار دارند برگردانده می‌شوند (ویرایش دستی کاربر دست نمی‌خورد)
    if (price && toNum(price.value) === Number(CFG.price)) { setField(price, snap.price); did = true; }
    if (disc && toNum(disc.value) === Number(CFG.discount)) { setField(disc, snap.discount); did = true; }
    if (did) {
      var net = q(scope, 'buypricewithdiscount');
      if (net) fireBlur(net);
    }
  }

  // idempotent: هر چند بار از change و click صدا شود، فقط یک‌بار اعمال می‌شود
  function sync(sw) {
    if (!sw) return;
    if (sw.checked) { if (!state.get(sw)) applyOffer(sw); }
    else if (state.get(sw)) restoreOffer(sw);
  }

  document.addEventListener('change', function (e) {
    var t = e.target;
    if (t && t.tagName === 'INPUT' && t.name === 'isoffer') sync(t);
  }, true);

  document.addEventListener('click', function (e) {
    var el = e.target;
    if (!el || !el.closest) return;
    var root = el.closest('span.MuiSwitch-root');
    var inp = el.closest('input[name="isoffer"]') || (root && root.querySelector('input[name="isoffer"]'));
    if (inp) setTimeout(function () { sync(inp); }, 150);
  }, true);
})();
