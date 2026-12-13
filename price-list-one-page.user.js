// ==UserScript==
// @bound-url    http://45.132.172.161:3006/#/product/pricinglistinfo/1402001
// @name         جستجوی یک‌صفحه‌ای کالاهای لیست قیمت
// @description  تعداد ردیف صفحه کالاهای لیست قیمت را خودکار زیاد می‌کند تا فیلتر خود جدول کل لیست را در یک صفحه نشان بدهد و نوار صفحه‌بندی را مخفی می‌کند
// @match        http://45.132.172.161:3006/*
// @changelog    نسخه پنجم: سقف ۲۰۰۰۰۰ ردیف، مخفی‌سازی قطعی نوار (CSS + استایل مستقیم روی خود نوار)، مستقل از موفقیت اعمال تعداد ردیف
// @version      1.0.0
// @grant        none
// @updateURL    https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/price-list-one-page.user.js
// @downloadURL  https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/price-list-one-page.user.js
// ==/UserScript==
(() => {
  if (window.__plqOnePageV5) return;
  window.__plqOnePageV5 = true;

  var MAX_ROWS = 200000;      // سقف تعداد ردیف در صفحه
  var CHECK_MS = 2500;        // فاصله‌ی بررسی عادی
  var RECHECK_MS = 400;       // فاصله‌ی بررسی سریع بعد از اعمال تغییر
  var MAX_FAST_TRIES = 5;     // حداکثر بررسی سریع پشت‌سرهم
  var CALL_TIMEOUT_MS = 5000;

  var HIDE_CSS =
    '.plq-hide-pager .MuiTablePagination-root,' +
    '.plq-hide-pager .MuiTablePagination-toolbar{display:none!important}';

  // ---------- مخفی‌سازی نوار ----------
  function ensureStyle() {
    // هم از siderRuntime و هم مستقیم در صفحه استایل می‌گذاریم تا یکی کار نکرد دیگری کار کند
    try {
      if (window.siderRuntime && typeof siderRuntime.addStyle === 'function') {
        siderRuntime.addStyle(HIDE_CSS);
      }
    } catch (e) { console.warn('[plq] addStyle failed', e); }
    try {
      if (!document.getElementById('plq-hide-pager-style')) {
        var st = document.createElement('style');
        st.id = 'plq-hide-pager-style';
        st.textContent = HIDE_CSS;
        (document.head || document.documentElement).appendChild(st);
      }
    } catch (e) { console.warn('[plq] style inject failed', e); }
  }

  function onListPage() {
    return /#\/product\/pricinglistinfo\//.test(location.hash);
  }

  function updateHide() {
    var on = onListPage();
    try { document.documentElement.classList.toggle('plq-hide-pager', on); } catch (e) {}
    // لایه‌ی دوم: استایل مستقیم روی خود نوار
    try {
      var bars = document.querySelectorAll('.MuiTablePagination-root');
      for (var i = 0; i < bars.length; i++) {
        if (on) bars[i].style.setProperty('display', 'none', 'important');
        else bars[i].style.removeProperty('display');
      }
    } catch (e) {}
  }

  // ---------- افزایش تعداد ردیف (داخل main world) ----------
  function mainWorldFn(MAX) {
    try {
      var out = { applied: 0, ready: 0, pending: 0 };
      var selects = document.querySelectorAll('.MuiTablePagination-select');
      for (var i = 0; i < selects.length; i++) {
        var sel = selects[i];
        var names = Object.getOwnPropertyNames(sel);
        var fk = null;
        for (var k = 0; k < names.length; k++) {
          if (names[k].indexOf('__reactFiber') === 0 || names[k].indexOf('__reactInternalInstance') === 0) {
            fk = names[k];
            break;
          }
        }
        if (!fk) continue;
        var f = sel[fk], d = 0;
        while (f && d < 100) {
          var mp = f.memoizedProps;
          if (mp && typeof mp.setPerPage === 'function' && typeof mp.perPage === 'number') {
            var total = typeof mp.total === 'number' ? mp.total : null;
            if (total === 0) {
              out.pending++;
            } else if (mp.perPage >= MAX || (total !== null && total <= mp.perPage)) {
              out.ready++;
            } else {
              try { mp.setPerPage(MAX); } catch (e) {}
              try { if (typeof mp.setPage === 'function' && mp.page !== 1) mp.setPage(1); } catch (e) {}
              out.applied++;
            }
            break;
          }
          f = f.return;
          d++;
        }
      }
      return out;
    } catch (e) {
      return { error: String(e).slice(0, 200) };
    }
  }
  var MAIN_FN = '(' + mainWorldFn.toString() + ')(' + MAX_ROWS + ')';

  function withTimeout(p, ms) {
    var t;
    var timeout = new Promise(function (_, rej) {
      t = setTimeout(function () { rej(new Error('timeout')); }, ms);
    });
    return Promise.race([p, timeout]).then(
      function (v) { clearTimeout(t); return v; },
      function (e) { clearTimeout(t); throw e; }
    );
  }

  var running = false;
  var fastTries = 0;
  var timer = null;

  function schedule(ms) {
    clearTimeout(timer);
    timer = setTimeout(apply, ms);
  }

  async function apply() {
    if (running) return;
    var next = CHECK_MS;

    // نوار در هر دور، مستقل از نتیجه‌ی بقیه‌ی کارها، مخفی نگه داشته می‌شود
    ensureStyle();
    updateHide();

    if (!onListPage()) { fastTries = 0; schedule(next); return; }
    if (document.hidden) { schedule(next); return; }
    if (!document.querySelector('.MuiTablePagination-select')) { schedule(next); return; }

    running = true;
    try {
      var res;
      if (typeof siderRuntime !== "undefined" && typeof siderRuntime.executeInMainWorld === "function") {
        await siderRuntime.onReady;
        res = await withTimeout(siderRuntime.executeInMainWorld(MAIN_FN), CALL_TIMEOUT_MS);
      } else {
        res = mainWorldFn(MAX_ROWS);
      }
      if (res && typeof res === 'object') {
        if (res.error) console.warn('[plq] main world error:', res.error);
        var settled = (res.ready || 0) > 0 && !res.applied && !res.pending && !res.error;
        if (settled) {
          fastTries = 0;
        } else if (fastTries < MAX_FAST_TRIES) {
          fastTries++;
          next = RECHECK_MS;
        }
      }
    } catch (e) {
      console.warn('[plq] apply failed', e);
    } finally {
      running = false;
      updateHide();
      schedule(next);
    }
  }

  window.addEventListener('hashchange', function () {
    updateHide();
    fastTries = 0;
    schedule(800);
  });

  ensureStyle();
  updateHide();
  schedule(1000);
})();
