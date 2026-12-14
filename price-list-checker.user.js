// ==UserScript==
// @name         مغایرت گیری قیمت واحد-لیست قیمت
// @version      30.0.0
// @description  مقایسهٔ قیمت خرید اقلام ورود به انبار با لیست قیمت و اصلاح تکی یا گروهی مغایرت‌ها با تأیید کاربر، به‌جز ردیف‌های جایزه
// @match        http://45.132.172.161:3006/*
// @grant        none
// @homepageURL  https://github.com/nvelyas/KTFI-Projects/blob/main/price-list-checker.user.js
// @updateURL    https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/price-list-checker.user.js
// @downloadURL  https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/price-list-checker.user.js
// @changelog    v29: unit price is read ONLY from the column whose header is «قیمت خرید» (found by header name, follows the column if it moves). v28: columns are auto-calibrated against the server data (a different column layout on another PC no longer shifts values), ambiguous rows are never matched by guess, stale badges are repainted, richer __plqDebug. v27: unit price detection fixed (the unit price shown in the row is now the reference, numeric parsing hardened, no wrong item fallback). v26: new fix-all confirm text. v25: instant tooltip on the fix button, 0.3s on everything else, new fix-all confirm text. v24: prize script v5 merged (final-stage handling), zero unit price compared like any other row, tooltip delays (0.3s / fix-all 1.5s) and only where needed, fuller fix-all confirm. v23: switch button and zero-price rule removed, offer/prize rows integrated (isoffer), unified tooltips, simpler fix-all confirm. v22: header restored (no @run-at), grid detection ignores hidden grids, faster toolbar recovery. v21: back to document-end injection (safer), boot errors logged, previous instance stopped cleanly. v20: fix badges not appearing until the switch is toggled (rows rendered before their cells were filled were marked as no-match forever). v19: visible switch state + toast when paused, safer gift detection, innerText-based detection restored, debug helper. v18: scoped pencil fix merged, refresh button removed, sirforoush-offer switch, instant tooltip, fixed fix-animation, missing unit price notice, instant start (document-start + cache)
// ==/UserScript==
(function () {
  'use strict';
  // اگر نسخه‌ی قبلی همین اسکریپت در صفحه فعال است، اول آن را کامل متوقف می‌کنیم
  try { if (window.__plqStop) window.__plqStop(); } catch (_) {}

  window.__plqPrizeSkipV1 = true;        // اسکریپت جدای «جایزه» دیگر لازم نیست؛ این پرچم جلوی اجرای موازی‌اش را می‌گیرد

  // پاک‌سازی بقایای نسخه‌های قبلی
  try {
    document.querySelectorAll('.plq-badge,.plq-bar-item,#plqbar-seg,.plq-toast,.plq-tip,.plq-pop').forEach(function (e) { e.remove(); });
    var o0 = document.getElementById('plq-css'); if (o0) o0.remove();
  } catch (_) {}

  /* ───────────── تنظیمات ───────────── */
  var LIST = 1402001;           // شناسه لیست قیمت
  var TAKE = 200;               // حداکثر تعداد ردیف دریافتی
  var FALLBACK_USER = '514';
  var FIX_DELAY = 150;          // فاصله بین ثبت‌های اصلاح همه (ms)
  var MAX_RETRY = 3;
  var CHUNK = 8;                // تعداد کالا در هر درخواست قیمت (فیلتر کوتاه و ایمن)
  var TIP_DELAY = 300;          // تاخیر نمایش راهنماها (ms)
  var TIP_DELAY_FIX = 0;        // تاخیر راهنمای دکمه‌ی «اصلاح» (ms) — آنی
  var DONE_MS = 700;            // مدت انیمیشن موفقیت قبل از رندر نهایی (ms)
  var CACHE_TTL = 24 * 3600 * 1000;
  var OKTXT = 'مطابق لیست قیمت';
  var LBL_FIXALL = 'اصلاح همه';
  var LBL_CHECK = 'بررسی قیمت ها';
  var TIP_CHECK = 'همه‌ی ردیف‌ها را با لیست قیمت مقایسه می‌کند';

  var S = {
    id: null, busy: false, fixing: false, loaded: false, fresh: false,
    asn: [], prices: {}, res: {}, skip: {}, sig: '', token: 0, tries: 0, errTries: 0,
    soft: false, softNext: false
  };

  /* ───────────── ابزارها ───────────── */
  function toNum(v) {
    if (v == null || v === '' || v !== v) return null;
    if (typeof v === 'number') return v;
    var s = String(v).replace(/[۰-۹\u0660-\u0669]/g, function (d) {
      var i = '۰۱۲۳۴۵۶۷۸۹'.indexOf(d);
      if (i < 0) i = '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'.indexOf(d);
      return '0123456789'[i];
    }).replace(/\u066B/g, '.').replace(/[,\s،\u066C\u200c\u200e\u200f]/g, '');
    var n = Number(s);
    return isFinite(n) ? n : null;
  }
  function fmt(v) { return v == null ? '?' : Number(v).toLocaleString('en-US'); }
  function lsGet(k) {
    try {
      var v = localStorage.getItem(k);
      if (v == null) return '';
      try { var j = JSON.parse(v); return typeof j === 'string' ? j : v; }
      catch (e) { return v.replace(/^[\"]|[\"]$/g, ''); }
    } catch (e) { return ''; }
  }
  function apiBase() { return location.protocol + '//' + location.hostname + ':8086'; }
  function allowed(url) {
    try {
      var u = new URL(url, location.href);
      return u.hostname === location.hostname && u.port === '8086' && u.pathname.indexOf('/v2/') === 0;
    } catch (e) { return false; }
  }
  function headers(json) {
    var h = { 'Authorization': 'Bearer ' + lsGet('USER_TOKEN'), 'X-Session-Id': lsGet('SESSION_ID') };
    if (json) h['Content-Type'] = 'application/json';
    return h;
  }
  function apiGet(url) {
    if (!allowed(url)) return Promise.reject(new Error('blocked host'));
    return fetch(url, { headers: headers() }).then(function (r) {
      return r.json().then(function (j) { if (!r.ok && !(j && j.status)) throw new Error('HTTP ' + r.status); return j; });
    });
  }
  function apiGetRetry(url) {
    return apiGet(url).catch(function () {
      return new Promise(function (go) { setTimeout(go, 400); }).then(function () { return apiGet(url); });
    });
  }
  // قیمت‌های لیست را دسته‌دسته (هر بار چند کالا) می‌گیرد تا فیلتر/آدرس طولانی نشود
  function priceUrl(ch, u) {
    var filt = '[["pricinglistinfo_id","=", ' + LIST + ']]';
    if (ch.length === 1) {
      filt = '[["pricinglistinfo_id","=", ' + LIST + '],"and",["productmain_id","=",' + ch[0] + ']]';
    } else if (ch.length > 1) {
      var f = '["productmain_id","=",' + ch[0] + ']';
      for (var i = 1; i < ch.length; i++) f = '[' + f + ',"or",["productmain_id","=",' + ch[i] + ']]';
      filt = '[["pricinglistinfo_id","=", ' + LIST + '],"and",[' + f + ']]';
    }
    return apiBase() + '/v2/product/pricingproductlistitems?skip=0&takeCount=' + TAKE +
      '&filters=' + encodeURIComponent(filt) +
      '&parentModule=product&parentTable=pricinglistinfo&clientCacheKey=' + encodeURIComponent(u);
  }
  function fetchPrices(pids, u, alive, onProg) {
    var chunks = [];
    for (var i = 0; i < pids.length; i += CHUNK) chunks.push(pids.slice(i, i + CHUNK));
    if (!chunks.length) chunks.push([]);
    var out = [], done = 0;
    return chunks.reduce(function (p, ch) {
      return p.then(function () {
        if (!alive()) return null;
        return apiGetRetry(priceUrl(ch, u)).then(function (j) {
          if (!j || j.status === false) throw new Error('price');
          out = out.concat(j.data || []);
          if (onProg) onProg(++done / chunks.length);
        });
      });
    }, Promise.resolve()).then(function () { return out; });
  }
  function apiPut(id, price) {
    var url = apiBase() + '/v2/product/pricingproductlistitems/' + id;
    if (price == null || !(price >= 0)) return Promise.reject(new Error('bad price'));   // فقط قیمت نامعتبر ثبت نمی‌شود
    if (!allowed(url)) return Promise.reject(new Error('blocked host'));
    return fetch(url, {
      method: 'PUT',
      headers: headers(true),
      body: JSON.stringify({ price: price, priceafterreduction: price })
    }).then(function (r) { return r.json(); });
  }
  function isAsn() { return /\/wm\/asn\//.test(location.hash || ''); }
  function asnId() { var m = (location.hash || '').match(/\/wm\/asn\/(\d+)/); return m ? +m[1] : null; }
  function $(id) { return document.getElementById(id); }
  function mk(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  /* ───────────── کش (نمایش فوری بعد از ریلود) و ذخیره‌ی حالت ───────────── */
  function cacheSave() {
    if (!S.id) return;
    try { localStorage.setItem('plq_cache_' + S.id, JSON.stringify({ t: Date.now(), asn: S.asn, prices: S.prices })); } catch (e) {}
  }
  function cacheLoad(id) {
    try {
      var j = JSON.parse(localStorage.getItem('plq_cache_' + id) || 'null');
      if (j && j.asn && j.prices && Date.now() - j.t < CACHE_TTL) {
        S.asn = j.asn; S.prices = j.prices; recompute();
        S.loaded = true; S.fresh = false;
        return true;
      }
    } catch (e) {}
    return false;
  }

  /* ───────────── استایل ───────────── */
  function css() {
    if ($('plq-css')) return;
    var s = document.createElement('style');
    s.id = 'plq-css';
    s.textContent = [
      ':root{--plq-ink:#3c4043;--plq-mute:#5f6368;--plq-line:#dadce0;',
      '--plq-ok:#137333;--plq-ok-c:#1e8e3e;--plq-ok-bg:#e6f4ea;--plq-ok-bd:#b7e1c1;',
      '--plq-warn:#a15600;--plq-warn-c:#e8710a;--plq-warn-bg:#fef7e0;--plq-warn-bd:#fbd98a;',
      '--plq-err:#b3261e;--plq-err-bg:#fce8e6;--plq-err-bd:#f5c2be;',
      '--plq-ease:cubic-bezier(.2,.8,.2,1)}',

      /* نشان کنار نام کالا */
      '.plq-badge{display:inline-flex;align-items:center;gap:6px;height:22px;box-sizing:border-box;margin:6px 0;padding:0 10px 0 8px;',
      'border-radius:999px;font-size:11px;font-weight:500;line-height:1;white-space:nowrap;direction:rtl;vertical-align:middle;',
      'background:#fff;color:var(--plq-ink);border:1px solid var(--plq-line);',
      'transition:background .35s ease,border-color .35s ease,color .35s ease;',
      'animation:plq-in .3s var(--plq-ease) both}',
      '.plq-tx{transition:opacity .14s ease}',
      '.plq-ok,.plq-badge.plq-done{background:var(--plq-ok-bg);border-color:var(--plq-ok-bd);color:var(--plq-ok)}',
      '.plq-bad,.plq-need{background:var(--plq-warn-bg);border-color:var(--plq-warn-bd);color:var(--plq-warn)}',
      '.plq-err{background:var(--plq-err-bg);border-color:var(--plq-err-bd);color:var(--plq-err)}',
      '.plq-miss,.plq-skip,.plq-load{background:#f8f9fa;border-color:var(--plq-line);color:var(--plq-mute)}',

      /* حالت «در حال بررسی» */
      '.plq-load{animation:plq-in .35s var(--plq-ease) .18s both}',
      '.plq-load .plq-lt{animation:plq-pulse 1.5s ease-in-out infinite}',

      /* آیکون‌ها */
      '.plq-ico{width:16px;height:16px;border-radius:50%;flex:none;display:inline-flex;align-items:center;justify-content:center;',
      'color:#fff;font-size:10px;font-weight:700;animation:plq-pop .42s cubic-bezier(.2,.9,.3,1.3) both}',
      '.plq-ico svg{width:11px;height:11px;display:block;overflow:visible}',
      '.plq-ico svg path{fill:none;stroke:#fff;stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round;',
      'stroke-dasharray:40;animation:plq-draw .4s .14s ease-out backwards}',
      '.plq-ico-ok{background:var(--plq-ok-c)}',
      '.plq-ico-warn{background:var(--plq-warn-c);animation:plq-pop .42s cubic-bezier(.2,.9,.3,1.3) both,plq-ring .9s .35s ease-out 1 both}',
      '.plq-ico-err{background:var(--plq-err)}',
      '.plq-ico-miss,.plq-ico-skip{background:#9aa0a6}',
      '.plq-badge.plq-skip{cursor:default}',
      '.plq-final .plq-badge[data-sig="load"]{display:none!important}',

      '.plq-spin{width:12px;height:12px;border-radius:50%;border:2px solid #e3e5e8;border-top-color:#80868b;animation:plq-spin .8s linear infinite;display:inline-block;flex:none;will-change:transform}',

      /* دکمه‌ی اصلاح داخل نشان */
      '.plq-act{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:16px;min-width:34px;padding:0 9px;margin:0;border-radius:999px;',
      'border:1px solid var(--plq-warn-c);background:var(--plq-warn-c);color:#fff;font:inherit;font-size:10.5px;font-weight:600;line-height:1;cursor:pointer;',
      'max-width:90px;white-space:nowrap;overflow:hidden;box-sizing:border-box;',
      'transition:background .18s ease,border-color .18s ease,transform .15s ease,box-shadow .18s ease,',
      'width .38s cubic-bezier(.4,0,.2,1),min-width .38s cubic-bezier(.4,0,.2,1),padding .38s cubic-bezier(.4,0,.2,1),margin .38s cubic-bezier(.4,0,.2,1),opacity .25s ease,border-width .2s ease}',
      '.plq-act:hover{background:#c45f08;border-color:#c45f08;box-shadow:0 1px 4px rgba(196,95,8,.35)}',
      '.plq-act:active{transform:scale(.94)}',
      '.plq-act:focus-visible{outline:2px solid #f6b26b;outline-offset:2px}',
      '.plq-act.loading{opacity:.85;pointer-events:none}',
      '.plq-act .plq-spin{width:9px;height:9px;border-width:1.5px;border-color:rgba(255,255,255,.4);border-top-color:#fff}',
      '.plq-act.plq-gone{width:0!important;min-width:0!important;padding:0!important;margin:0 -6px 0 0!important;border-width:0!important;opacity:0!important;pointer-events:none}',
      '.plq-err .plq-act{background:var(--plq-err);border-color:var(--plq-err)}',
      '.plq-err .plq-act:hover{background:#8c1d18;border-color:#8c1d18;box-shadow:0 1px 4px rgba(140,29,24,.35)}',

      /* دکمه‌های نوار ابزار */
      '.plq-bar-item{position:relative;overflow:hidden;display:inline-flex;vertical-align:middle;align-items:center;gap:8px;height:30px;box-sizing:border-box;margin:0 4px;padding:0 12px;',
      'border-radius:6px;font-size:12px;font-weight:500;line-height:1;white-space:nowrap;direction:rtl;cursor:pointer;user-select:none;',
      'background:#fff;color:var(--plq-ink);border:1px solid var(--plq-line);',
      'transition:background .15s ease,border-color .15s ease,color .15s ease,transform .12s ease,opacity .2s ease}',
      '.plq-bar-item>*{position:relative}',
      '.plq-bar-item:hover{background:#f1f3f4;border-color:#bdc1c6}',
      '.plq-bar-item:active{transform:scale(.97)}',
      '.plq-bar-item:focus-visible{outline:2px solid #8ab4f8;outline-offset:2px}',
      '.plq-bar-item.busy{opacity:.85;pointer-events:none}',
      '.plq-primary{background:var(--plq-ink);border-color:var(--plq-ink);color:#fff}',
      '.plq-primary:hover{background:#202124;border-color:#202124}',
      '.plq-primary.zero{background:#f1f3f4;border-color:var(--plq-line);color:#9aa0a6;cursor:default}',
      '.plq-primary.zero:hover{background:#f1f3f4;border-color:var(--plq-line)}',
      '.plq-prog{position:absolute!important;top:0;bottom:0;right:0;width:0;background:rgba(255,255,255,.22);pointer-events:none;transition:width .3s ease}',
      '.plq-cnt{min-width:18px;height:18px;box-sizing:border-box;padding:0 5px;border-radius:4px;background:rgba(255,255,255,.22);',
      'font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center}',
      '.plq-cnt.bump{animation:plq-bump .35s ease}',
      '.plq-primary.zero .plq-cnt{display:none}',

      /* دکمه‌ی ادغام‌شده: بررسی قیمت ها | اصلاح همه */
      '#plqbar-seg{position:relative;display:inline-flex;vertical-align:middle;align-items:stretch;flex:none;height:30px;margin:0 4px;box-sizing:border-box;overflow:hidden;',
      'border-radius:8px;background:var(--plq-ink);color:#fff;direction:rtl;user-select:none;box-shadow:0 1px 2px rgba(32,33,36,.2);transition:box-shadow .2s ease}',
      '#plqbar-seg:hover{box-shadow:0 3px 10px rgba(32,33,36,.28)}',
      '.plq-seg-b{position:relative;display:inline-flex;align-items:center;gap:7px;padding:0 12px;font-family:inherit;font-size:12px;font-weight:500;line-height:1;',
      'white-space:nowrap;cursor:pointer;outline:none;transition:background .15s ease,opacity .3s ease}',
      '.plq-seg-b:hover{background:rgba(255,255,255,.1)}',
      '.plq-seg-b:active{background:rgba(255,255,255,.18)}',
      '.plq-seg-b .plq-lbl,.plq-seg-b .plq-cnt{position:relative;transition:transform .12s ease}',
      '.plq-seg-b:active .plq-lbl,.plq-seg-b:active .plq-cnt{transform:scale(.95)}',
      '.plq-seg-b:focus-visible{box-shadow:inset 0 0 0 2px #8ab4f8}',
      '#plqbar-fixall::after{content:"";position:absolute;right:0;top:7px;bottom:7px;width:1px;background:rgba(255,255,255,.26)}',
      '#plqbar-seg .plq-sspin{display:inline-block;flex:none;box-sizing:border-box;width:0;height:13px;margin-inline-end:-7px;border:0 solid rgba(255,255,255,.3);border-top-color:#fff;border-radius:50%;opacity:0;',
      'animation:plq-spin .8s linear infinite;transition:width .3s var(--plq-ease),margin .3s var(--plq-ease),opacity .22s ease,border-width .3s ease}',
      '#plqbar-seg.busy .plq-sspin{width:13px;margin-inline-end:0;border-width:2px;opacity:1}',
      '#plqbar-seg.busy{animation:plq-seg-pop .4s var(--plq-ease)}',
      '.plq-seg-b.busy{opacity:.85;pointer-events:none}',
      '.plq-seg-b.off,.plq-seg-b.zero{opacity:.4;cursor:default}',
      '.plq-seg-b.off:hover,.plq-seg-b.off:active,.plq-seg-b.zero:hover,.plq-seg-b.zero:active{background:transparent}',
      '.plq-seg-b.off:active .plq-lbl,.plq-seg-b.off:active .plq-cnt,.plq-seg-b.zero:active .plq-lbl,.plq-seg-b.zero:active .plq-cnt{transform:none}',
      '#plqbar-fixall.zero .plq-cnt{display:none}',
      '#plqbar-check{isolation:isolate}',
      '#plqbar-check::before{content:"";position:absolute;z-index:-1;top:0;bottom:0;right:0;width:calc(var(--p,0)*100%);background:rgba(255,255,255,.2);opacity:var(--po,0);',
      'pointer-events:none;transition:width .35s var(--plq-ease),opacity .3s ease}',
      '#plqbar-check.np::before{transition:none}',

      /* راهنمای قیمت */
      '.plq-tip{position:fixed;z-index:2147483647;padding:6px 11px;border-radius:6px;background:#202124;color:#fff;font-size:11.5px;line-height:1.8;',
      'direction:rtl;text-align:right;white-space:pre;pointer-events:none;opacity:0;transform:translateY(2px);',
      'transition:opacity .08s ease,transform .1s ease;box-shadow:0 3px 10px rgba(0,0,0,.25)}',
      '.plq-tip.show{opacity:1;transform:none}',

      /* پنجره‌ی تایید کنار دکمه */
      '.plq-pop{position:fixed;z-index:2147483646;width:272px;max-width:calc(100vw - 16px);box-sizing:border-box;padding:12px 14px 14px;',
      'background:#fff;color:var(--plq-ink);border:1px solid var(--plq-line);border-radius:10px;box-shadow:0 8px 24px rgba(60,64,67,.22);',
      'direction:rtl;text-align:right;font-size:12px;opacity:0;transform:translateY(6px) scale(.97);',
      'transition:opacity .18s ease,transform .22s var(--plq-ease)}',
      '.plq-pop.up{transform:translateY(-6px) scale(.97)}',
      '.plq-pop.show{opacity:1;transform:none}',
      '.plq-pop::before{content:"";position:absolute;left:var(--ax,20px);width:10px;height:10px;background:#fff;border:1px solid var(--plq-line);transform:rotate(45deg)}',
      '.plq-pop.down::before{top:-6px;border-right-width:0;border-bottom-width:0}',
      '.plq-pop.up::before{bottom:-6px;border-left-width:0;border-top-width:0}',
      '.plq-pop-t{font-size:12.5px;font-weight:600;margin-bottom:4px}',
      '.plq-pop-b{color:var(--plq-mute);line-height:1.9;white-space:pre-line;margin-bottom:12px}',
      '.plq-pop-r{display:flex;gap:8px}',
      '.plq-pbtn{flex:1;height:28px;border-radius:6px;font:inherit;font-size:12px;font-weight:600;cursor:pointer;',
      'background:#fff;color:var(--plq-ink);border:1px solid var(--plq-line);',
      'transition:background .15s ease,border-color .15s ease,transform .12s ease}',
      '.plq-pbtn:hover{background:#f1f3f4;border-color:#bdc1c6}',
      '.plq-pbtn:active{transform:scale(.97)}',
      '.plq-pbtn:focus-visible{outline:2px solid #8ab4f8;outline-offset:2px}',
      '.plq-pbtn.yes{background:var(--plq-ink);border-color:var(--plq-ink);color:#fff}',
      '.plq-pbtn.yes:hover{background:#202124;border-color:#202124}',

      /* پیام کوتاه */
      '.plq-toast{position:fixed;left:50%;bottom:28px;transform:translate(-50%,14px);max-width:80vw;padding:10px 20px;border-radius:10px;',
      'background:#202124;color:#fff;font-size:12.5px;line-height:1.7;direction:rtl;text-align:center;z-index:2147483647;',
      'box-shadow:0 6px 20px rgba(0,0,0,.28);opacity:0;pointer-events:none;transition:opacity .25s ease,transform .3s var(--plq-ease)}',
      '.plq-toast.show{opacity:1;transform:translate(-50%,0)}',
      '.plq-toast-ok{background:#137333}',
      '.plq-toast-err{background:#b3261e}',

      '@keyframes plq-in{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}',
      '@keyframes plq-pop{0%{opacity:0;transform:scale(.4)}60%{opacity:1;transform:scale(1.15)}100%{opacity:1;transform:scale(1)}}',
      '@keyframes plq-draw{from{stroke-dashoffset:40}}',
      '@keyframes plq-ring{0%{box-shadow:0 0 0 0 rgba(232,113,10,.5)}100%{box-shadow:0 0 0 8px rgba(232,113,10,0)}}',
      '@keyframes plq-spin{to{transform:rotate(360deg)}}',
      '@keyframes plq-pulse{0%,100%{opacity:1}50%{opacity:.5}}',
      '@keyframes plq-bump{0%{transform:scale(1)}50%{transform:scale(1.3)}100%{transform:scale(1)}}',
      '@keyframes plq-seg-pop{0%{transform:scale(1)}45%{transform:scale(1.045)}100%{transform:scale(1)}}',
      '@media (prefers-reduced-motion:reduce){#plqbar-seg,#plqbar-seg *{animation:none!important;transition:none!important}}',
      '@media (prefers-reduced-motion:reduce){.plq-badge,.plq-ico,.plq-ico svg path,.plq-bar-item,.plq-pop,.plq-tip,.plq-load .plq-lt,.plq-spin{animation:none!important;transition:none!important}}'
    ].join('');
    (document.head || document.documentElement).appendChild(s);
  }

  function toast(msg, type) {
    if (!document.body) return;
    var t = document.querySelector('.plq-toast');
    if (!t) { t = document.createElement('div'); document.body.appendChild(t); }
    t.className = 'plq-toast' + (type ? ' plq-toast-' + type : '');
    t.textContent = msg;
    void t.offsetWidth;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { t.classList.remove('show'); }, 3200);
  }

  /* ───────────── DOM گرید ───────────── */
  var gridEl = null;
  function grid() {
    if (gridEl && gridEl.isConnected && gridEl.getClientRects().length) return gridEl;
    gridEl = null;
    var gs = document.querySelectorAll('.dx-datagrid');
    for (var i = 0; i < gs.length; i++) {
      if (!gs[i].getClientRects().length) continue;      // گریدهای مخفی (آکاردئون بسته) نادیده گرفته می‌شوند
      var t = gs[i].innerText || '';
      if (t.indexOf('کد کالا') > -1 || t.indexOf('كد كالا') > -1) { gridEl = gs[i]; return gridEl; }
    }
    return null;
  }
  function mainTable() {
    var g = grid(); if (!g) return null;
    var v = g.querySelector('.dx-datagrid-rowsview'); if (!v) return null;
    var best = null, bn = -1, ts = v.querySelectorAll('table');
    for (var i = 0; i < ts.length; i++) {
      var n = ts[i].querySelectorAll('.dx-data-row').length;
      var fx = ts[i].className.indexOf('pointer-events-none') > -1;
      var sc = n - (fx ? 100000 : 0);
      if (sc > bn) { bn = sc; best = ts[i]; }
    }
    return best;
  }
  function rows() {
    var t = mainTable(); if (!t) return [];
    return Array.prototype.slice.call(t.querySelectorAll(':scope > tbody > .dx-data-row'));
  }
  function isNew(r) { return /create|addrow/i.test(r.innerText || ''); }
  function inEdit(r) { return r.className.indexOf('dx-edit-row') > -1 || !!r.querySelector('input,.dx-texteditor,textarea'); }
  function kalaCell(r) {
    var tds = r.querySelectorAll('td'), best = null, bl = -1;
    for (var i = 0; i < tds.length; i++) {
      if ((tds[i].className || '').indexOf('command') > -1) continue;
      var t = (tds[i].innerText || '').trim();
      if (t.length > bl) { bl = t.length; best = tds[i]; }
    }
    return best;
  }
  function cellOf(r) { var o = r.querySelector('.plq-badge'); return o ? o.parentNode : kalaCell(r); }
  // نشان این اسکریپت همیشه قبل از نشان TTAC در همان سلول قرار می‌گیرد (ترتیب ثابت؛ بدون جابه‌جایی)
  function putBadge(c, b) {
    var t = c.querySelector(':scope > .ttac-badge');
    if (t) c.insertBefore(b, t); else c.appendChild(b);
  }
  function clearBadge(r) { var o = r.querySelector('.plq-badge'); if (o) o.remove(); hideTip(); }
  function rowKey(r) { var v = rowVals(r); return [v.code, v.qty, v.buy, v.wd].join('|'); }
  // ردیفی که مطابقت ندارد فقط برای همان محتوای فعلی «رد شده» علامت می‌خورد؛ با پر شدن/تغییر سلول‌ها دوباره بررسی می‌شود
  function hideBadge(r) { clearBadge(r); r.setAttribute('data-plq-nm', rowKey(r)); }
  // جایگاه ستون‌ها (پیش‌فرض همان قبلی). چون چیدمان/نمایش ستون‌ها ممکن است روی هر سیستم فرق کند،
  // جایگاه واقعی ستون‌ها با مقایسه‌ی محتوای ردیف‌ها با داده‌ی سرور خودکار پیدا می‌شود.
  var COL = { code: 2, qty: 5, buy: 7, wd: 10, buyOk: false, t: 0, hdr: false, ar: null };
  function rowVals(r) {
    var tds = r.querySelectorAll('td');
    function g(i) { return ((tds[i] && tds[i].innerText) || '').trim(); }
    // قیمت واحد: اگر ستون «قیمت خرید» از روی عنوان پیدا شده باشد فقط از همان ستون خوانده می‌شود
    var bt = (COL.hdr && COL.ar) ? r.querySelector(':scope > td[aria-colindex="' + COL.ar + '"]') : null;
    var bs = bt ? (bt.innerText || '').trim() : g(COL.buy);
    return { code: g(COL.code), qty: toNum(g(COL.qty)), buy: toNum(bs), wd: toNum(g(COL.wd)) };
  }
  // پیدا کردن ستون «قیمت خرید» از روی عنوان ستون (با جابه‌جایی ستون‌ها هم درست می‌ماند)
  var BUY_HDR = 'قیمت خرید', hdrT = 0;
  function normHdr(s) {
    return String(s == null ? '' : s).replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/[\u200c\u200e\u200f\u00a0]/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function resolveBuyCol(force) {
    try {
      var now = Date.now();
      if (!force && now - hdrT < 400) return;
      hdrT = now;
      var g = grid(); if (!g) return;
      var cells = g.querySelectorAll('.dx-header-row > td'), hit = null, loose = [];
      for (var i = 0; i < cells.length; i++) {
        var te = cells[i].querySelector('.dx-datagrid-text-content');
        var t = normHdr(te ? te.textContent : cells[i].textContent);
        if (t === BUY_HDR) { hit = cells[i]; break; }
        if (t.indexOf(BUY_HDR) === 0 && !/تخفیف|جمع|کل/.test(t)) loose.push(cells[i]);
      }
      if (!hit && loose.length === 1) hit = loose[0];
      if (!hit) { COL.hdr = false; COL.ar = null; return; }
      var s = rows().filter(function (r) { return !isNew(r) && !inEdit(r); })[0];
      if (!s) return;                                    // هنوز ردیفی نیست؛ بعداً دوباره
      var pos = Array.prototype.indexOf.call(hit.parentNode.children, hit);
      var ar = hit.getAttribute('aria-colindex');
      if (ar && s.querySelector(':scope > td[aria-colindex="' + ar + '"]')) {
        COL.ar = ar; COL.hdr = true;
        if (pos >= 0) COL.buy = pos;
      } else if (pos >= 0 && hit.parentNode.children.length === s.querySelectorAll('td').length) {
        COL.ar = null; COL.hdr = true; COL.buy = pos;
      } else { COL.hdr = false; COL.ar = null; return; }
      COL.wd = 10 + (COL.buy - 7);
      COL.buyOk = true;
    } catch (e) {}
  }
  function calibrate() {
    try {
      if (!S.asn.length) return;
      var now = Date.now();
      if (now - COL.t < 2000) return;
      var rs = rows().filter(function (r) { return !isNew(r) && !inEdit(r); }).slice(0, 40);
      if (!rs.length) return;
      COL.t = now;
      var tx = rs.map(function (r) {
        return Array.prototype.map.call(r.querySelectorAll('td'), function (td) { return (td.innerText || '').trim(); });
      });
      var n = 0; tx.forEach(function (t) { if (t.length > n) n = t.length; });
      function pick(def, score) {
        var bi = def, bs = score(def);
        for (var i = 0; i < n; i++) { if (i === def) continue; var s = score(i); if (s > bs) { bs = s; bi = i; } }
        return { i: bi, s: bs };
      }
      var by = {};
      S.asn.forEach(function (x) {
        [String(x.code), String(x.pid)].forEach(function (k) { (by[k] = by[k] || []).push(x); });
      });
      var c = pick(2, function (i) { return tx.filter(function (t) { return by[t[i]]; }).length; });
      var q = pick(5, function (i) {
        return tx.filter(function (t) {
          var q0 = toNum(t[i]);
          return q0 != null && (by[t[c.i]] || []).some(function (x) { return x.qty === q0; });
        }).length;
      });
      var b = pick(7, function (i) {
        return tx.filter(function (t) {
          var b0 = toNum(t[i]), q0 = toNum(t[q.i]);
          return b0 != null && (by[t[c.i]] || []).some(function (x) { return x.qty === q0 && toNum(x.buy) === b0; });
        }).length;
      });
      COL.code = c.i; COL.qty = q.i;
      if (!COL.hdr) {                                       // ستون قیمت خرید از روی عنوان پیدا نشده: همان کالیبراسیون داده
        COL.buy = b.i; COL.wd = 10 + (b.i - 7);
        COL.buyOk = b.s >= Math.max(1, Math.ceil(tx.length / 2));
      }
    } catch (e) {}
  }
  // ردیف جایزه/آفر: از چک‌باکس isoffer خود جدول تشخیص داده می‌شود
  function isPrize(tr) {
    try {
      var b = tr.querySelector('[data-test-boolean-field-name="isoffer"]');
      if (!b) return false;
      var inner = b.querySelector('[data-testid]');
      if (inner) {
        var tid = inner.getAttribute('data-testid');
        if (tid === 'true') return true;
        if (tid === 'false') return false;
      }
      var titleEl = b.querySelector('[title]');
      var title = titleEl ? (titleEl.getAttribute('title') || '') : '';
      var txt = (b.innerText || '').trim();
      if (title === '\u0628\u0644\u06cc' || title === '\u0628\u0644\u0647' || txt === '\u0628\u0644\u06cc' || txt === '\u0628\u0644\u0647') return true;
      if (title === '\u062e\u06cc\u0631' || txt === '\u062e\u06cc\u0631') return false;
      var path = b.querySelector('svg path');
      var d = path ? (path.getAttribute('d') || '') : '';
      if (!d) return false;
      if (d.indexOf('M19 6.41') === 0) return false;
      return true;
    } catch (e) { return false; }
  }
  function apiGift(x) {
    for (var k in x) {
      if (/gift|bonus|prize|reward|jayez|jaiz|isoffer/i.test(k) && (x[k] === true || x[k] === 1 || x[k] === '1' || x[k] === 'true')) return true;
    }
    return false;
  }
  function sig() {
    try {
      var rs = rows().filter(function (r) { return !isNew(r) && !inEdit(r); });
      if (!rs.length) return '';
      return rs.length + '|' + rs.slice(0, 80).map(function (r) {
        var v = rowVals(r);
        return (v.code || '') + ':' + (v.qty || '') + ':' + (v.buy || '') + ':' + (v.wd || '') + ':' + (isPrize(r) ? 'p' : '');
      }).join(',');
    } catch (e) { return ''; }
  }

  /* ───────────── تطبیق ردیف با داده ASN ───────────── */
  function match(r) {
    var v = rowVals(r);
    if (!S.asn.length || !v.code) return null;
    var cd = S.asn.filter(function (x) { return String(x.code) === String(v.code) || String(x.pid) === String(v.code); });
    if (!cd.length) return null;
    var i, m = null;
    for (i = 0; i < cd.length; i++) { if (cd[i].qty === v.qty && toNum(cd[i].buy) === v.buy) { m = cd[i]; break; } }
    if (!m) {
      // تطبیق دقیق نشد: فقط وقتی کاندیدها از نظر قیمت یکسان‌اند (یا قیمت ردیف تایید شده) انتخاب می‌کنیم؛ حدس زدن ممنوع
      var pool = cd.filter(function (x) { return x.qty === v.qty; });
      if (!pool.length) pool = cd;
      var b0 = key(pool[0]).buy;
      var same = pool.every(function (x) { return key(x).buy === b0; });
      if (same || COL.buyOk) m = pool[0];
    }
    return m;
  }
  function key(m) {
    var b0 = toNum(m.buy), w0 = toNum(m.wd);
    var unit = (w0 && m.qty) ? Math.round(w0 / m.qty) : b0;
    var buy = (b0 && b0 < 50000000) ? b0 : unit;
    return { buy: buy, k: m.pid + '|' + buy + '|' + m.qty };
  }
  function recompute() {
    COL.t = 0;
    S.res = {};
    S.asn.forEach(function (m) {
      var k = key(m), hit = S.prices[m.pid];
      var lp = hit ? toNum(hit.price) : null, st;
      if (k.buy == null) st = 'nobuy';                           // قیمت واحد وارد نشده
      else if (!hit) st = 'miss';
      else st = (lp != null && k.buy === lp) ? 'ok' : 'bad';
      var base = st;                                              // وضعیت بدون در نظر گرفتن «جایزه»
      if (m.gift) st = 'gift';                                    // جایزه / آفر
      var old = S.res[k.k];
      if (old && old.st !== 'gift' && st === 'gift') return;
      S.res[k.k] = { pid: m.pid, buy: k.buy, list: lp, st: st, base: base, rid: hit ? hit.rid : null };
    });
  }

  /* ───────────── ساخت نشان‌ها ───────────── */
  function icon(kind) {
    var s = mk('span', 'plq-ico plq-ico-' + kind);
    if (kind === 'miss') { s.textContent = '؟'; return s; }
    var p = kind === 'ok' ? '<path d="M5 12.5l4.5 4.5L19 7.5"/>'
      : kind === 'skip' ? '<path d="M6 12h12"/>'
      : kind === 'warn' ? '<path d="M12 5v8.5"/><path d="M12 18.6v.01"/>'
      : '<path d="M6 6l12 12M18 6L6 18"/>';
    s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>';
    return s;
  }
  function actBtn(label, fn) {
    var b = mk('button', 'plq-act', label);
    b.type = 'button';
    b.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); fn(b); });
    ['mousedown', 'dblclick'].forEach(function (n) { b.addEventListener(n, function (ev) { ev.stopPropagation(); }); });
    return b;
  }
  function setLoading(btn, on, label) {
    if (on) {
      btn.style.width = btn.getBoundingClientRect().width + 'px';   // عرض ثابت، بدون پرش
      btn.classList.add('loading');
      btn.textContent = '';
      btn.appendChild(mk('span', 'plq-spin'));
    } else {
      btn.classList.remove('loading');
      btn.textContent = label;
      btn.style.width = '';
    }
  }
  // وقتی فقط وضعیت داخلی عوض می‌شود (نه ظاهر)، انیمیشن ورود تکرار نشود
  function soften(b) {
    if (!S.soft) return;
    b.style.animation = 'none';
    b.querySelectorAll('.plq-ico,.plq-ico path').forEach(function (e) { e.style.animation = 'none'; });
  }
  function sameSig(r, sg) {
    var ex = r.querySelector('.plq-badge');
    return !!(ex && ex.getAttribute('data-sig') === sg && ex.getAttribute('data-rk') === rowKey(r));
  }
  // نشانی که برای محتوای دیگری رسم شده (ردیف جابه‌جا/بازاستفاده شده) کهنه است
  function rowStale(r) {
    if (isNew(r) || inEdit(r)) return false;
    var b = r.querySelector('.plq-badge'); if (!b) return false;
    var sg = b.getAttribute('data-sig');
    if (sg === 'load' || sg === 'err' || sg === 'prize') return false;
    return b.getAttribute('data-rk') !== rowKey(r);
  }

  /* راهنما (یکسان در همه‌ی بخش‌ها): فقط عنصرهایی که data-plq-tip دارند؛ تاخیر از data-plq-delay (پیش‌فرض TIP_DELAY) */
  var tipEl = null, tipTarget = null, tipTimer = null;
  function hideTip() { clearTimeout(tipTimer); tipTarget = null; if (tipEl) tipEl.classList.remove('show'); }
  function showTip(el, text) {
    if (!el.isConnected || !document.body) return;
    if (!tipEl || !tipEl.parentNode) { tipEl = mk('div', 'plq-tip'); document.body.appendChild(tipEl); }
    tipEl.textContent = text;
    var rc = el.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    var left = Math.max(6, Math.min(window.innerWidth - w - 6, rc.left + rc.width / 2 - w / 2));
    var top = rc.top - h - 8; if (top < 4) top = rc.bottom + 8;
    tipEl.style.left = left + 'px'; tipEl.style.top = top + 'px';
    void tipEl.offsetWidth;
    tipEl.classList.add('show');
  }
  function tipOver(e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-plq-tip]') : null;
    if (t === tipTarget) return;
    clearTimeout(tipTimer);
    if (tipEl) tipEl.classList.remove('show');
    tipTarget = t;
    if (!t) return;
    var d = parseInt(t.getAttribute('data-plq-delay'), 10);
    if (isNaN(d)) d = TIP_DELAY;
    tipTimer = setTimeout(function () { if (tipTarget === t) showTip(t, t.getAttribute('data-plq-tip')); }, d);
  }
  function tipOff() { hideTip(); }
  function priceTip(res) { return 'قیمت واحد: ' + fmt(res.buy) + '\nقیمت لیست: ' + fmt(res.list); }

  /* پنجره‌ی تایید کنار دکمه */
  var pop = null;
  function closePop(result) {
    if (!pop) return;
    var p = pop; pop = null;
    clearInterval(p.iv);
    document.removeEventListener('mousedown', p.od, true);
    document.removeEventListener('keydown', p.ok, true);
    window.removeEventListener('resize', p.cl);
    window.removeEventListener('scroll', p.cl, true);
    p.el.classList.remove('show');
    setTimeout(function () { p.el.remove(); }, 240);
    p.resolve(!!result);
  }
  function confirmPop(anchor, title, body) {
    return new Promise(function (resolve) {
      if (pop) {                                     // کلیک دوباره روی همان دکمه = بستن
        var same = pop.anchor === anchor;
        closePop(false);
        if (same) { resolve(false); return; }
      }
      hideTip();
      var el = mk('div', 'plq-pop');
      el.setAttribute('role', 'dialog');
      el.appendChild(mk('div', 'plq-pop-t', title));
      el.appendChild(mk('div', 'plq-pop-b', body));
      var row = mk('div', 'plq-pop-r');
      var yes = mk('button', 'plq-pbtn yes', 'تایید'); yes.type = 'button';
      var no = mk('button', 'plq-pbtn', 'انصراف'); no.type = 'button';
      row.appendChild(yes); row.appendChild(no); el.appendChild(row);
      document.body.appendChild(el);

      var rc = anchor.getBoundingClientRect(), pw = el.offsetWidth, ph = el.offsetHeight;
      var vw = window.innerWidth, vh = window.innerHeight;
      var left = Math.max(8, Math.min(vw - pw - 8, rc.left + rc.width / 2 - pw / 2));
      var down = (rc.bottom + 10 + ph <= vh) || (rc.top - 10 - ph < 0);
      var top = down ? rc.bottom + 10 : rc.top - 10 - ph;
      var ax = Math.max(12, Math.min(pw - 22, rc.left + rc.width / 2 - left - 5));
      el.classList.add(down ? 'down' : 'up');
      el.style.left = left + 'px'; el.style.top = top + 'px';
      el.style.setProperty('--ax', ax + 'px');
      el.style.transformOrigin = (ax + 5) + 'px ' + (down ? '0' : '100%');

      var p = { el: el, anchor: anchor, resolve: resolve };
      p.od = function (ev) { if (!el.contains(ev.target) && !anchor.contains(ev.target)) closePop(false); };
      p.ok = function (ev) {
        if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closePop(false); }
        else if (ev.key === 'Enter' && document.activeElement !== no) { ev.preventDefault(); ev.stopPropagation(); closePop(true); }
      };
      p.cl = function () { closePop(false); };
      p.iv = setInterval(function () { if (!anchor.isConnected) closePop(false); }, 250);
      document.addEventListener('mousedown', p.od, true);
      document.addEventListener('keydown', p.ok, true);
      window.addEventListener('resize', p.cl);
      window.addEventListener('scroll', p.cl, true);
      yes.addEventListener('click', function (ev) { ev.stopPropagation(); closePop(true); });
      no.addEventListener('click', function (ev) { ev.stopPropagation(); closePop(false); });
      pop = p;
      requestAnimationFrame(function () {
        el.classList.add('show');
        try { yes.focus({ preventScroll: true }); } catch (e) {}
      });
    });
  }

  // مرحله‌ی پایانی فرآیند: برچسب «در حال بررسی» نشان داده نمی‌شود (حداکثر هر ۱ ثانیه یک بار بررسی)
  var finalMemo = { t: 0, v: false };
  function isFinalStage() {
    var now = Date.now();
    if (now - finalMemo.t < 1000) return finalMemo.v;
    finalMemo.t = now;
    try {
      var m = ((document.body && document.body.innerText) || '').match(/فرآیند\s*:[^\n]*/);
      finalMemo.v = !!m && /پایان|پايان|نهایی|نهايي/.test(m[0]);
    } catch (e) { finalMemo.v = false; }
    return finalMemo.v;
  }
  function skel(r) {
    if (!r || r.querySelector('.plq-badge') || isNew(r) || inEdit(r)) return;
    if (isFinalStage()) return;
    if (!rowVals(r).code) return;                     // سلول‌ها هنوز پر نشده‌اند
    var c = kalaCell(r); if (!c) return;
    var b = mk('span', 'plq-badge plq-load');
    b.setAttribute('data-sig', 'load');
    b.appendChild(mk('span', 'plq-spin'));
    b.appendChild(mk('span', 'plq-lt', 'در حال بررسی…'));
    putBadge(c, b);
  }
  function paintErr(r) {
    var c = cellOf(r); if (!c) return;
    clearBadge(r);
    var b = mk('span', 'plq-badge plq-err');
    b.setAttribute('data-sig', 'err');
    b.appendChild(icon('err'));
    b.appendChild(mk('span', 'plq-tx', 'خطا در بررسی'));
    b.appendChild(actBtn('تلاش مجدد', function (btn) { setLoading(btn, true); S.errTries = 0; run(true); }));
    putBadge(c, b);
  }
  function paintPrize(r) {
    if (isNew(r) || inEdit(r)) return;
    var ex = r.querySelector('.plq-badge');
    if (ex && ex.getAttribute('data-sig') === 'prize') { r.removeAttribute('data-plq-nm'); return; }
    var c = cellOf(r); if (!c) return;
    clearBadge(r);
    r.removeAttribute('data-plq-nm');
    var b = mk('span', 'plq-badge plq-skip');
    b.setAttribute('data-sig', 'prize');
    b.setAttribute('data-prize', '1');
    b.appendChild(icon('skip'));
    b.appendChild(mk('span', 'plq-tx', 'جایزه است'));
    soften(b);
    putBadge(c, b);
  }
  function paint(r, res) {
    if (!r || isNew(r) || inEdit(r)) return;
    if (res.st === 'gift') { paintPrize(r); return; }
    var sg = res.st + '|' + res.buy + '|' + res.list + '|' + (res.rid ? 1 : 0);
    if (sameSig(r, sg)) { r.removeAttribute('data-plq-nm'); return; }   // بدون تغییر → دست نزن (بدون چشمک)
    var c = cellOf(r); if (!c) return;
    clearBadge(r);
    r.removeAttribute('data-plq-nm');
    var b = mk('span', 'plq-badge');
    b.setAttribute('data-sig', sg);
    b.setAttribute('data-rk', rowKey(r));
    if (res.st === 'ok') {
      b.classList.add('plq-ok');
      b.setAttribute('data-plq-tip', priceTip(res));
      b.appendChild(icon('ok'));
      b.appendChild(mk('span', 'plq-tx', OKTXT));
    } else if (res.st === 'nobuy') {
      b.classList.add('plq-need');
      b.appendChild(icon('warn'));
      b.appendChild(mk('span', 'plq-tx', 'قیمت واحد را وارد کنید'));
    } else if (res.st === 'bad') {
      b.classList.add('plq-bad');
      b.appendChild(icon('warn'));
      b.appendChild(mk('span', 'plq-tx', 'مغایرت با لیست قیمت'));
      if (res.buy != null && res.rid) {
        var ab = actBtn('اصلاح', function (btn) { fixOne(res, btn); });
        ab.setAttribute('data-plq-tip', priceTip(res));
        ab.setAttribute('data-plq-delay', String(TIP_DELAY_FIX));
        b.appendChild(ab);
      }
    } else {
      b.classList.add('plq-miss');
      b.appendChild(icon('miss'));
      b.appendChild(mk('span', 'plq-tx', 'در لیست قیمت یافت نشد'));
    }
    soften(b);
    putBadge(c, b);
  }
  // قیمت واحدی که در ردیف جدول دیده می‌شود (همان که کاربر وارد کرده) مرجع است؛
  // داده‌ی سرور ممکن است قدیمی باشد یا با ردیف دیگری (هم‌کد/هم‌تعداد) تطبیق خورده باشد
  function adoptScreen(rr, v) {
    if (!COL.buyOk || !rr || v.buy == null || rr.buy === v.buy) return;
    rr.buy = v.buy;
    var st = rr.rid == null ? 'miss' : ((rr.list != null && v.buy === rr.list) ? 'ok' : 'bad');
    rr.base = st;
    if (rr.st !== 'gift') rr.st = st;
  }
  // همه ردیف‌ها را با داده‌ی موجود (بدون درخواست جدید) دوباره بررسی می‌کند
  function applyAll() {
    resolveBuyCol(true);
    calibrate();
    var g = {}, n = {};
    rows().forEach(function (r) {
      if (isNew(r) || inEdit(r)) return;
      if (!rowVals(r).code) return;                     // سلول‌ها هنوز پر نشده‌اند؛ بعداً دوباره بررسی می‌شود
      var m = match(r), kk = m ? key(m).k : null, rr = kk ? S.res[kk] : null;
      adoptScreen(rr, rowVals(r));
      if (prizeOf(r, rr)) { if (kk) g[kk] = 1; paintPrize(r); return; }
      if (!rr) { hideBadge(r); return; }
      n[kk] = 1;
      paint(r, rr.st === 'gift' ? { pid: rr.pid, buy: rr.buy, list: rr.list, st: rr.base || 'miss', rid: rr.rid } : rr);   // جدول می‌گوید جایزه نیست
    });
    Object.keys(g).forEach(function (k) { if (!n[k]) S.skip[k] = 1; });
    Object.keys(n).forEach(function (k) { delete S.skip[k]; });
    updBar();
  }

  /* ───────────── اصلاح قیمت ───────────── */
  function fixList() {
    var seen = {}, list = [], conflicts = 0;
    Object.keys(S.res).forEach(function (k) {
      var r = S.res[k];
      if (S.skip[k]) return;                                   // جایزه
      if (r.st !== 'bad' || r.buy == null || !r.rid) return;   // بدون قیمت واحد قابل اصلاح نیست
      if (seen[r.rid]) { if (seen[r.rid].buy !== r.buy) conflicts++; return; }
      seen[r.rid] = r; list.push(r);
    });
    return { list: list, conflicts: conflicts };
  }
  function afterPrice(res) {
    if (S.prices[res.pid]) S.prices[res.pid].price = res.buy;
    cacheSave();
  }
  function canFix() {
    if (!S.fresh) return false;
    return true;
  }
  // انیمیشن موفقیت: عرض نشان نرم تغییر می‌کند، دکمه جمع می‌شود، رنگ سبز و متن/آیکون جایگزین می‌شود
  function doneAnim(bd) {
    hideTip();
    var ab = bd.querySelector('.plq-act'), tx = bd.querySelector('.plq-tx'), ic = bd.querySelector('.plq-ico');
    var w0 = bd.getBoundingClientRect().width;
    // اندازه‌ی نهایی را با یک نسخه‌ی نامرئی حساب می‌کنیم
    var gh = bd.cloneNode(true);
    gh.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;animation:none;transition:none;width:auto;';
    var gt = gh.querySelector('.plq-tx'); if (gt) gt.textContent = OKTXT;
    var ga = gh.querySelector('.plq-act'); if (ga) ga.remove();
    bd.parentNode.appendChild(gh);
    var w1 = gh.getBoundingClientRect().width;
    gh.remove();

    bd.style.overflow = 'hidden';
    bd.style.width = w0 + 'px';
    bd.style.transition = 'background .35s ease,border-color .35s ease,color .35s ease,width .38s cubic-bezier(.4,0,.2,1)';
    if (ab) { ab.style.width = ab.getBoundingClientRect().width + 'px'; ab.style.maxWidth = 'none'; }
    void bd.offsetWidth;
    if (ab) ab.classList.add('plq-gone');
    bd.style.width = w1 + 'px';
    bd.classList.add('plq-done');
    if (ic) ic.replaceWith(icon('ok'));
    if (tx) {
      tx.style.opacity = '0';
      setTimeout(function () { tx.textContent = OKTXT; tx.style.opacity = '1'; }, 150);
    }
  }
  function fixOne(res, btn) {
    if (S.fixing || S.busy) return;
    if (!canFix()) return;
    if (res.buy == null || !res.rid) { toast('قیمت معتبری برای ثبت وجود ندارد', 'err'); return; }
    var label = fmt(res.buy);
    confirmPop(btn, 'تغییر قیمت لیست',
      'قیمت لیست به ' + label + ' تغییر کند؟\nبعد از تایید در لیست قیمت ثبت می‌شود.'
    ).then(function (ok) {
      if (!ok || S.fixing || S.busy) return;
      S.fixing = true;
      setLoading(btn, true);
      var t0 = Date.now();
      apiPut(res.rid, res.buy).then(function (j) {
        if (!j || !j.status) throw new Error('save');
        afterPrice(res);
        // حداقل کمی نمایش اسپینر، تا روی پاسخ خیلی سریع چشمک نزند
        return new Promise(function (go) { setTimeout(go, Math.max(0, 280 - (Date.now() - t0))); });
      }).then(function () {
        var bd = btn.closest ? btn.closest('.plq-badge') : null;
        if (bd && bd.isConnected) doneAnim(bd); else bd = null;
        return new Promise(function (go) { setTimeout(go, bd ? DONE_MS : 0); }).then(function () {
          S.soft = true; recompute(); applyAll(); S.soft = false;
        });
      }).catch(function () {
        setLoading(btn, false, 'اصلاح');
        toast('خطا در ثبت قیمت', 'err');
      }).then(function () { S.fixing = false; });
    });
  }
  function fixAll() {
    if (S.fixing || S.busy) return;
    if (!canFix()) return;
    var fl = fixList(), bads = fl.list;
    if (!bads.length) return;
    var anchor = $('plqbar-fixall'); if (!anchor) return;
    confirmPop(anchor, 'اصلاح همه مغایرت‌ها',
      'قیمت ' + bads.length + ' کالا در لیست قیمت بر اساس قیمت واحد وارد شده اصلاح خواهد شد.\n' +
      '(جایزه‌ها) شامل این تغییر نیستند.'
    ).then(function (ok) {
      if (!ok || S.fixing || S.busy) return;
      S.fixing = true;
      var bar = $('plqbar-fixall');
      var lbl = bar && bar.querySelector('.plq-lbl');
      var prog = bar && bar.querySelector('.plq-prog');
      if (bar) { bar.style.minWidth = bar.offsetWidth + 'px'; bar.classList.add('busy'); }
      updBar();
      var i = 0, okc = 0, failc = 0, okRid = {};
      function finish() {
        var b2 = $('plqbar-fixall');
        if (b2) {
          b2.classList.remove('busy'); b2.style.minWidth = '';
          var l2 = b2.querySelector('.plq-lbl'); if (l2) l2.textContent = LBL_FIXALL;
          var p2 = b2.querySelector('.plq-prog'); if (p2) p2.style.width = '0';
        }
        var any = false;
        rows().forEach(function (r) {
          var m = match(r); if (!m) return;
          var rr = S.res[key(m).k], bd = r.querySelector('.plq-badge.plq-bad');
          if (rr && bd && okRid[rr.rid] === rr.buy) { doneAnim(bd); any = true; }
        });
        if (failc) toast(okc + ' مورد اصلاح شد — ' + failc + ' مورد ناموفق', 'err');
        setTimeout(function () { S.fixing = false; S.softNext = true; run(false); }, any ? DONE_MS : 0);
      }
      function next() {
        if (i >= bads.length) { finish(); return; }
        var r = bads[i];
        if (lbl) lbl.textContent = 'در حال اصلاح (' + (i + 1) + '/' + bads.length + ')';
        if (prog) prog.style.width = (i / bads.length * 100) + '%';
        apiPut(r.rid, r.buy).then(function (j) {
          if (j && j.status) { okc++; okRid[r.rid] = r.buy; afterPrice(r); } else { failc++; }
        }).catch(function () { failc++; }).then(function () {
          if (prog) prog.style.width = ((i + 1) / bads.length * 100) + '%';
          i++; setTimeout(next, FIX_DELAY);
        });
      }
      next();
    });
  }

  /* ───────────── نوار ابزار ───────────── */
  function updBar() {
    var f = $('plqbar-fixall'); if (!f) return;
    var n = fixList().list.length;
    f.classList.toggle('zero', n === 0);
    f.classList.toggle('off', !!S.busy && n > 0);
    f.setAttribute('aria-disabled', (n === 0 || S.busy) ? 'true' : 'false');
    var c = f.querySelector('.plq-cnt');
    if (c && c.textContent !== String(n)) {
      c.textContent = n;
      c.classList.remove('bump'); void c.offsetWidth; c.classList.add('bump');
    }
    var w = $('plqbar-seg'); if (w) w.classList.toggle('busy', !!S.busy);
    var m = $('plqbar-check');
    if (m) {
      var none = false;
      try { none = !grid() || rows().length === 0; } catch (e) {}
      var off = !S.busy && (none || !!S.fixing);
      m.classList.toggle('off', off);
      m.setAttribute('aria-disabled', off ? 'true' : 'false');
      var tp = S.busy ? 'در حال بررسی…' : (none ? 'ردیفی برای بررسی وجود ندارد' : TIP_CHECK);
      if (m.getAttribute('data-plq-tip') !== tp) m.setAttribute('data-plq-tip', tp);
    }
  }
  function mkBtn(id, title, html, cls, handler) {
    var b = mk('div', 'plq-bar-item' + (cls ? ' ' + cls : ''));
    b.id = id; b.setAttribute('data-plq-tip', title); b.tabIndex = 0;
    b.setAttribute('role', 'button');
    b.innerHTML = html;
    b.addEventListener('click', handler);
    b.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); handler(); }
    });
    return b;
  }
  function bar() {
    if (!isAsn()) return;
    if ($('plqbar-fixall')) return;
    var g = grid(); if (!g) return;
    var tb = g.querySelector('.dx-datagrid-header-panel .dx-toolbar'); if (!tb) return;
    var host = tb.querySelector('.dx-toolbar-before') || tb.querySelector('.dx-toolbar-after'); if (!host) return;
    var old = $('plqbar-seg'); if (old) old.remove();
    var w = mk('div'); w.id = 'plqbar-seg';
    var m = mk('div', 'plq-seg-b'); m.id = 'plqbar-check'; m.tabIndex = 0; m.setAttribute('role', 'button');
    m.setAttribute('data-plq-tip', TIP_CHECK);
    m.innerHTML = '<span class="plq-sspin"></span><span class="plq-lbl">' + LBL_CHECK + '</span>';
    var f = mk('div', 'plq-seg-b zero'); f.id = 'plqbar-fixall'; f.tabIndex = 0; f.setAttribute('role', 'button');
    f.setAttribute('data-plq-tip', 'قیمت لیست همه‌ی ردیف‌های مغایر را با قیمت واحد یکی می‌کند (با تایید)');
    f.innerHTML = '<span class="plq-prog"></span><span class="plq-lbl">' + LBL_FIXALL + '</span><span class="plq-cnt">0</span>';
    function bind(el, fn) {
      el.addEventListener('click', fn);
      el.addEventListener('keydown', function (ev) { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); fn(); } });
    }
    bind(m, function () { if (m.classList.contains('off')) return; run(true); });
    bind(f, function () { if (f.classList.contains('zero') || f.classList.contains('off')) return; fixAll(); });
    w.appendChild(m); w.appendChild(f);
    host.insertBefore(w, host.firstChild);
    updBar();
  }

  // نوار پر شونده‌ی داخل دکمه‌ی «بررسی قیمت ها» (فقط وقتی کاربر خودش بررسی را می‌زند)
  function progSet(f) {
    var m = $('plqbar-check'); if (!m) return;
    m.classList.remove('np');
    m.style.setProperty('--po', '1');
    m.style.setProperty('--p', String(Math.max(0, Math.min(1, f))));
  }
  function progEnd() {
    var m = $('plqbar-check'); if (!m) return;
    m.style.setProperty('--p', '1');
    setTimeout(function () {
      m.style.setProperty('--po', '0');
      setTimeout(function () {
        if (S.busy) return;                       // بررسی جدیدی شروع شده؛ دست نمی‌زنیم
        m.classList.add('np'); m.style.setProperty('--p', '0'); void m.offsetWidth; m.classList.remove('np');
      }, 350);
    }, 400);
  }

  /* ───────────── دریافت داده و مقایسه ───────────── */
  function run(manual) {
    if (!isAsn() || S.busy || S.fixing) return;
    var id = asnId(); if (!id) return;
    S.id = id;
    var tk = ++S.token, STALE = {};
    S.busy = true; updBar();
    if (manual) progSet(0.06);
    var s0 = sig();
    try {
      if (!S.loaded) rows().forEach(function (r) { if (!r.querySelector('.plq-badge')) placeholder(r); });
      else if (manual) rows().forEach(function (r) {            // بررسی دستی: همه‌ی ردیف‌ها دوباره بررسی می‌شوند
        if (!isNew(r) && !inEdit(r)) { clearBadge(r); r.removeAttribute('data-plq-nm'); placeholder(r); }
      });
    } catch (e) {}

    var u = lsGet('USER_ID') || FALLBACK_USER;
    var au = apiBase() + '/v2/wm/asnitems?skip=0&takeCount=' + TAKE +
      '&filters=' + encodeURIComponent('[["asn_id","=", ' + id + ']]') +
      '&parentModule=wm&parentTable=asn&clientCacheKey=' + encodeURIComponent(u);

    apiGetRetry(au).then(function (aj) {
      if (tk !== S.token) throw STALE;
      if (!aj || !aj.status) throw new Error('asn');
      var asn = (aj.data || []).map(function (x) {
        return {
          pid: x.productmain_id, code: x.k_bar_code, buy: x.buyprice,
          wd: (x.buypricewithdiscount != null ? x.buypricewithdiscount : x.buyprice),
          qty: (toNum(x.invqty) || 1), gift: apiGift(x)
        };
      });
      var pids = [];
      asn.forEach(function (x) { if (x.pid && pids.indexOf(x.pid) < 0) pids.push(x.pid); });
      if (manual) progSet(0.3);
      return fetchPrices(pids, u, function () { return tk === S.token; }, function (f) { if (manual) progSet(0.3 + 0.6 * f); }).then(function (plist) {
        return { asn: asn, plist: plist };
      });
    }).then(function (d) {
      if (tk !== S.token) throw STALE;
      S.asn = d.asn;
      S.prices = {};
      (d.plist || []).forEach(function (x) {
        S.prices[x.productmain_id] = {
          price: (x.priceafterreduction != null ? x.priceafterreduction : x.price),
          rid: x.id
        };
      });
      recompute();
      S.loaded = true; S.fresh = true;
      S.tries = 0; S.errTries = 0;
      S.sig = s0;
      cacheSave();
      S.soft = S.softNext; S.softNext = false;
      applyAll();
      S.soft = false;
      if (manual) progSet(1);
    }).catch(function (e) {
      if (e === STALE) return;
      rows().forEach(function (r) { if (r.querySelector('.plq-badge.plq-load')) paintErr(r); });
      toast('خطا در دریافت اطلاعات از سرور' + (e && e.message ? ' (' + e.message + ')' : ''), 'err');
      if (S.errTries < 3) {                            // تلاش مجدد خودکار
        var wait = 2500 * (++S.errTries);
        setTimeout(function () { if (tk === S.token || !S.busy) { run(false); } }, wait);
      }
    }).then(function () {
      if (tk !== S.token) return;
      S.busy = false; updBar();
      if (manual) progEnd();
      S.softNext = false;
      setTimeout(sync, 300);
    });
  }

  // ردیف جایزه همان لحظه نشان جایزه می‌گیرد؛ بقیه تا رسیدن نتیجه «در حال بررسی»
  // وضعیت جایزه: اگر ستون isoffer در ردیف هست همان معتبر است، وگرنه داده‌ی سرور
  function prizeOf(r, rr) {
    if (r.querySelector('[data-test-boolean-field-name="isoffer"]')) return isPrize(r);
    if (rr === undefined) { var m = match(r); rr = m ? S.res[key(m).k] : null; }
    return !!(rr && rr.st === 'gift');
  }
  function placeholder(r) {
    if (isNew(r) || inEdit(r)) return;
    if (rowVals(r).code && prizeOf(r)) paintPrize(r); else skel(r);
  }
  // بررسی تغییرات گرید: تغییر داده → دریافت مجدد، رندر دوباره ردیف‌ها → رنگ‌آمیزی از داده‌ی موجود
  function sync() {
    if (!isAsn() || S.busy || S.fixing) return;
    var rs = rows(); if (!rs.length) return;
    resolveBuyCol(true);
    var s2 = sig();
    if (S.sig && s2 !== S.sig) {
      S.sig = s2; S.tries = 0;
      rs.forEach(function (r) { if (!isNew(r) && !inEdit(r)) { clearBadge(r); r.removeAttribute('data-plq-nm'); placeholder(r); } });
      run(false);
      return;
    }
    S.sig = s2;
    if (!rs.some(rowMissing) && !rs.some(rowStale)) return;
    if (S.loaded) applyAll();
    else if (S.tries++ < MAX_RETRY) run(false);
  }
  // آیا این ردیف نیاز به (باز)رسم نشان دارد؟ (نشان ندارد، یا وضعیت «جایزه» عوض شده)
  function rowMissing(r) {
    if (isNew(r) || inEdit(r)) return false;
    var b = r.querySelector('.plq-badge');
    if (b) {
      var sg = b.getAttribute('data-sig');
      if (sg === 'load' || sg === 'err') return false;
      var pz = prizeOf(r);
      return sg === 'prize' ? !pz : pz;
    }
    return r.getAttribute('data-plq-nm') !== rowKey(r);
  }
  // واکنش فوری به رندر ردیف‌ها/نوار ابزار (بدون انتظار)
  var qRaf = 0;
  function schedQuick() {
    if (qRaf) return;
    qRaf = requestAnimationFrame(function () { qRaf = 0; try { quick(); } catch (e) { try { console.warn('[plq]', e); } catch (_) {} } });
  }
  function quick() {
    if (!isAsn()) return;
    resolveBuyCol(false);
    bar();
    updBar();
    pencilObserve();
    try { if (document.body) document.body.classList.toggle('plq-final', isFinalStage()); } catch (e) {}
    if (S.fixing) return;
    var rs = rows(); if (!rs.length) return;
    if (!rs.some(rowMissing)) return;
    if (S.loaded) applyAll();
    else rs.forEach(function (r) { if (!r.querySelector('.plq-badge')) placeholder(r); });
  }

  /* ───────────── ثابت‌سازی ستون مداد و ارتفاع ردیف‌ها (فقط جدول «اقلام»، ادغام‌شده) ───────────── */
  var PENCIL_ON = !(window.__fixPencilScoped3 && !window.__plqPencil);        // اگر نسخه‌ی جدا قبلاً اجرا شده باشد، تکرار نمی‌شود
  if (PENCIL_ON) { window.__fixPencilScoped3 = true; window.__fixPencilColStable = true; window.__plqPencil = true; }
  var PENCIL_ID = 'fix-pencil-col-stable';
  var SEC = '#gridContainer[data-plq-pencil]';       // فقط جدولی که تایید شده «اقلام» است
  var PENCIL_CSS = SEC + ' .dx-datagrid .dx-datagrid-table .dx-row > .dx-command-select{width:35px !important;min-width:35px !important;max-width:35px !important;padding:0 !important;text-align:center !important;vertical-align:middle !important;box-sizing:border-box !important;}'
    + SEC + ' .dx-datagrid .dx-datagrid-table .dx-row > .dx-command-edit.dx-command-edit-with-icons{width:40px !important;min-width:40px !important;max-width:40px !important;padding:0 !important;text-align:center !important;vertical-align:middle !important;box-sizing:border-box !important;overflow:hidden !important;}'
    + SEC + ' .dx-datagrid .dx-command-edit button{margin:0 auto !important;display:inline-flex !important;align-items:center !important;justify-content:center !important;}'
    + SEC + ' .dx-datagrid .dx-command-select .dx-select-checkbox{justify-content:center !important;}'
    + SEC + ' .dx-datagrid-rowsview .dx-data-row{height:54px !important;min-height:54px !important;max-height:54px !important;}'
    + SEC + ' .dx-datagrid-rowsview .dx-data-row > td{height:54px !important;min-height:54px !important;max-height:54px !important;vertical-align:middle !important;box-sizing:border-box !important;overflow:hidden !important;}';
  var pencilQueued = false, pencilIv = null;
  function pencilInScope(gc) {
    if ((location.hash || '').indexOf('/wm/asn') < 0) return false;
    var acc = gc.closest ? gc.closest('.MuiAccordion-root') : null;
    if (acc) {
      var h = acc.querySelector('.MuiAccordionSummary-root');
      if (h && (h.textContent || '').indexOf('اقلام') < 0) return false;
    }
    return true;
  }
  function pencilPin() {
    if (!PENCIL_ON) return;
    var st = $(PENCIL_ID);
    if (!st) { st = document.createElement('style'); st.id = PENCIL_ID; st.textContent = PENCIL_CSS; (document.head || document.documentElement).appendChild(st); }
    else if (st.textContent !== PENCIL_CSS) st.textContent = PENCIL_CSS;
    var gcs = document.querySelectorAll('#gridContainer');
    for (var i = 0; i < gcs.length; i++) {
      var ok = pencilInScope(gcs[i]);
      if (ok) {
        if (!gcs[i].hasAttribute('data-plq-pencil')) gcs[i].setAttribute('data-plq-pencil', '1');
        var ts = gcs[i].querySelectorAll('.dx-datagrid table');
        for (var j = 0; j < ts.length; j++) {
          var c = ts[j].querySelectorAll('colgroup col, col');
          if (c.length >= 2) {
            if (c[0].style.width !== '35px') c[0].style.width = '35px';
            if (c[1].style.width !== '40px') c[1].style.width = '40px';
          }
        }
      } else if (gcs[i].hasAttribute('data-plq-pencil')) {
        gcs[i].removeAttribute('data-plq-pencil');
      }
    }
  }
  function pencilSchedule() {
    if (!PENCIL_ON || pencilQueued) return;
    pencilQueued = true;
    requestAnimationFrame(function () { pencilQueued = false; pencilPin(); });
  }
  function pencilObserve() {
    if (!PENCIL_ON) return false;
    var gcs = document.querySelectorAll('#gridContainer'), any = false;
    for (var i = 0; i < gcs.length; i++) {
      any = true;
      if (gcs[i].__pencilObs3) continue;
      var ob = new MutationObserver(function (m) {
        for (var k = 0; k < m.length; k++) { if (m[k].type === 'childList') { pencilSchedule(); break; } }
      });
      ob.observe(gcs[i], { childList: true, subtree: true });
      gcs[i].__pencilObs3 = ob;
      pencilSchedule();
    }
    return any;
  }
  function pencilStart() {
    if (!PENCIL_ON) return;
    pencilPin();
    clearInterval(pencilIv);
    if (!pencilObserve()) {
      var t = 0;
      pencilIv = setInterval(function () { t++; pencilPin(); if (pencilObserve() || t > 40) clearInterval(pencilIv); }, 500);
    }
    window.addEventListener('resize', pencilSchedule);
  }

  /* ───────────── راه‌اندازی ───────────── */
  function boot() {
    try { console.log('[plq] v29 started'); } catch (_) {}
    css();
    pencilStart();
    S.id = asnId();
    if (isAsn() && S.id) {
      cacheLoad(S.id);                  // نمایش فوری از کش (تا رسیدن اطلاعات تازه)
      run(false);                       // بدون هیچ تاخیر
    }
    schedQuick();
    window.__plqDebug = function () {
      var rs = rows();
      return { hash: location.hash, id: S.id, busy: S.busy, loaded: S.loaded, fresh: S.fresh,
        asn: S.asn.length, prices: Object.keys(S.prices).length, res: Object.keys(S.res).length,
        rows: rs.length, badges: document.querySelectorAll('.plq-badge').length,
        prize: rs.filter(isPrize).length, gridFound: !!grid(), sample: rs[0] ? rowVals(rs[0]) : null,
        cols: { code: COL.code, qty: COL.qty, buy: COL.buy, wd: COL.wd, buyOk: COL.buyOk, byHeader: COL.hdr, aria: COL.ar },
        table: rs.slice(0, 20).map(function (r, i) {
          var v = rowVals(r), m = match(r), b = r.querySelector('.plq-badge'), t = b ? (b.getAttribute('data-plq-tip') || (b.querySelector('[data-plq-tip]') ? b.querySelector('[data-plq-tip]').getAttribute('data-plq-tip') : '')) : '';
          return { row: i + 1, code: v.code, qty: v.qty, buy: v.buy, apiQty: m ? m.qty : null, apiBuy: m ? toNum(m.buy) : null, tip: t };
        }) };
    };

    document.addEventListener('mouseover', tipOver, true);
    document.addEventListener('mousedown', tipOff, true);
    window.addEventListener('scroll', tipOff, true);
    document.documentElement.addEventListener('mouseleave', tipOff);

    function onHash() {
      S.token++; S.busy = false;
      S.res = {}; S.skip = {}; S.asn = []; S.prices = {};
      S.loaded = false; S.fresh = false; S.sig = ''; S.tries = 0; S.errTries = 0;
      closePop(false); hideTip();
      try {
        document.querySelectorAll('.plq-badge,.plq-bar-item,#plqbar-seg').forEach(function (b) { b.remove(); });
      } catch (e) {}
      css();
      S.id = asnId();
      if (isAsn() && S.id) {
        cacheLoad(S.id);
        run(false);
      }
      pencilSchedule();
      schedQuick();
    }
    window.addEventListener('hashchange', onHash);

    var deb = null;
    var mo = new MutationObserver(function () {
      schedQuick();
      if (!isAsn() || S.busy || S.fixing) return;
      clearTimeout(deb);
      deb = setTimeout(sync, 350);
    });
    mo.observe(document.documentElement, { childList: true, subtree: true });

    // شبکه‌ی اطمینان: اگر نوار ابزار بازسازی شد، دکمه‌ها دوباره قرار می‌گیرند
    var safeIv = setInterval(function () { if (isAsn()) schedQuick(); }, 800);

    window.__plqStop = function () {
      try { mo.disconnect(); } catch (e) {}
      clearInterval(safeIv); clearInterval(pencilIv);
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('resize', pencilSchedule);
      document.removeEventListener('mouseover', tipOver, true);
      document.removeEventListener('mousedown', tipOff, true);
      window.removeEventListener('scroll', tipOff, true);
      try { document.documentElement.removeEventListener('mouseleave', tipOff); } catch (e) {}
      S.token++; closePop(false);
      try { document.querySelectorAll('.plq-badge,.plq-bar-item,#plqbar-seg,.plq-toast,.plq-tip,.plq-pop').forEach(function (e) { e.remove(); }); } catch (e) {}
      var c = $('plq-css'); if (c) c.remove();
    };
  }

  // در document-start ممکن است هنوز <html> ساخته نشده باشد
  function safeBoot() {
    try { boot(); } catch (e) { try { console.error('[plq] boot error', e); } catch (_) {} }
  }
  if (document.documentElement) safeBoot();
  else {
    var rootIv = setInterval(function () { if (document.documentElement) { clearInterval(rootIv); safeBoot(); } }, 1);
  }
})();
