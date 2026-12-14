// ==UserScript==
// @bound-url    http://45.132.172.161:3006/#/wm/asn/1405001888
// @name         (تیتک) استعلام خودکار ایران کد و شماره تجاری جهانی
// @description  مقایسه‌ی خودکار GTIN و IRC ردیف‌ها با مرجع زنجیره تامین (TTAC)؛ صفر ابتدای GTIN نادیده گرفته می‌شود، برچسب آبی با شرح دقیق، دکمه‌ی اصلاح برای ثبت مقدار درست TTAC در سایت، دکمه‌ی ادغام‌شده‌ی ثابت و لیست جدید
// @match        http://45.132.172.161:3006/*
// @version      1.0.0
// @run-at       document-idle
// @grant        GM_xmlhttpRequest
// @grant        GM.xmlHttpRequest
// @grant        unsafeWindow
// @grant        GM_info
// @connect      statisticsreports.ttac.ir
// @changelog    نسخه 7.1: سازگار با Tampermonkey (بدون نیاز به Sider؛ استعلام TTAC با GM_xmlhttpRequest).
// @changelog    نسخه 7: نادیده گرفتن صفر ابتدای GTIN، حذف کادر دور GTIN/IRC، حذف دکمه‌های شناور پایین‌راست، شرح‌های اصولی‌تر برای برچسب (همچنان آبی)، دکمه‌ی «اصلاح» روی برچسب مغایرت، جایگاه ثابت دکمه‌ی ادغام‌شده، لیست جدید با به‌روزرسانی بدون چشمک
// @updateURL    https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/samian-ttac.user.js
// @downloadURL  https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/samian-ttac.user.js
// ==/UserScript==
(function () {
try { if (window.__ttacStop) window.__ttacStop(); } catch (e) {}
window.__ttacV7 = true;
['__ttacV6', '__ttacV5', '__ttacV4', '__ttacV3', '__ttacV2', '__ttacGtinCheckerV1'].forEach(function (k) { try { window[k] = true; } catch (e) {} });

/* ───────────── تنظیمات ───────────── */
var API = 'https://statisticsreports.ttac.ir/Product/GetProducts?PageNumber=1&PageSize=20&ProductType=';
var TAKE = 200;               // حداکثر تعداد ردیف دریافتی از سایت خودت
var CHECK_GAP = 300;          // فاصله‌ی بین استعلام‌ها (ms)
var API_TIMEOUT = 12000;
var TIP_DELAY = 300;          // تاخیر نمایش راهنما (ms)
var DONE_MS = 700;            // مدت انیمیشن موفقیت اصلاح (ms)
var SEG = 'ttac-seg', MAIN = 'ttac-seg-main', FIX = 'ttac-seg-fix', PNL = 'ttac-panel', CSS_ID = 'ttac-css';
var OKTXT = 'مطابق TTAC';
var MAIN_TIP = 'GTIN و IRC همه‌ی ردیف‌ها را با زنجیره تامین (TTAC) مقایسه می‌کند';
var FN = { gtin: 'GTIN', irc: 'IRC' };

var running = false, cancel = false, pendingRun = false, userStopped = false;
var autoBusy = false, autoTimer = 0, autoSince = 0, fixing = false, soft = false, dead = false;
var last = null, lastMap = {}, patched = {}, shown = {}, fieldMap = { gtin: null, irc: null };
var pageUrl = location.href, onlyBad = false, panelSig = '', lastRe = 0;
var gridEl = null, qRaf = 0, mo = null, safeIv = 0, tipEl = null, tipTarget = null, tipTimer = null, pop = null;

/* ───────────── ابزارها ───────────── */
function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
// درخواست GET به TTAC از طریق Tampermonkey (عبور از CORS)؛ خروجی شبیه fetch است
function gmGet(url) {
  return new Promise(function (resolve, reject) {
    var gmx = (typeof GM_xmlhttpRequest === 'function') ? GM_xmlhttpRequest
      : (typeof GM !== 'undefined' && GM && typeof GM.xmlHttpRequest === 'function') ? GM.xmlHttpRequest.bind(GM) : null;
    if (!gmx) {
      // اگر Tampermonkey دسترسی GM را نداد، تلاش با fetch معمولی (فقط در صورت مجاز بودن CORS سمت TTAC)
      fetch(url, { headers: { 'Accept': 'application/json' } }).then(function (r) { r.via = 'fetch'; resolve(r); }, function () { reject(new Error('GM_xmlhttpRequest missing: @grant فعال نیست و fetch مستقیم هم مسدود شد')); });
      return;
    }
    gmx({
      method: 'GET', url: url, timeout: API_TIMEOUT, anonymous: false, headers: { 'Accept': 'application/json', 'Referer': 'https://statisticsreports.ttac.ir/', 'Origin': 'https://statisticsreports.ttac.ir' },
      onload: function (r) {
        resolve({
          ok: r.status >= 200 && r.status < 300, status: r.status, via: 'GM',
          json: function () { try { return Promise.resolve(JSON.parse(r.responseText)); } catch (e) { return Promise.reject(e); } }
        });
      },
      onerror: function () { reject(new Error('network')); },
      ontimeout: function () { reject(new Error('timeout')); }
    });
  });
}
function $(id) { return document.getElementById(id); }
function mk(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function num(s) {
  return String(s == null ? '' : s)
    .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 1776); })
    .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 1632); })
    .replace(/[^0-9]/g, '');
}
// صفرهای ابتدای GTIN اهمیتی ندارند: همه‌جا قبل از مقایسه حذف می‌شوند
function nz(s) { return String(s == null ? '' : s).replace(/^0+/, ''); }
function key(it) { return (it.code || '') + '|' + nz(it.gtin) + '|' + (it.irc || ''); }

/* ───────────── استایل ───────────── */
function addCss() {
  var old = $(CSS_ID); if (old) old.remove();
  var c = [
    ':root{--tt-ink:#3c4043;--tt-mute:#5f6368;--tt-line:#dadce0;--tt-ease:cubic-bezier(.2,.8,.2,1)}',

    /* دکمه‌ی ادغام‌شده: TTAC Check | لیست */
    '#ttac-seg{position:relative;display:inline-flex;align-items:stretch;flex:none;order:999;height:30px;margin:0 4px;box-sizing:border-box;overflow:hidden;',
    'border-radius:8px;background:var(--tt-ink);color:#fff;direction:rtl;vertical-align:middle;user-select:none;',
    'box-shadow:0 1px 2px rgba(32,33,36,.2);transition:box-shadow .2s ease}',
    '#ttac-seg:hover{box-shadow:0 3px 10px rgba(32,33,36,.28)}',
    '.ttac-seg-b{position:relative;display:inline-flex;align-items:center;gap:7px;padding:0 12px;font-family:inherit;font-size:12px;font-weight:500;line-height:1;',
    'white-space:nowrap;cursor:pointer;outline:none;transition:background .15s ease,opacity .3s ease}',
    '.ttac-seg-b:hover{background:rgba(255,255,255,.1)}',
    '.ttac-seg-b:active{background:rgba(255,255,255,.18)}',
    '.ttac-seg-b>*{transition:transform .12s ease}',
    '.ttac-seg-b:active>*{transform:scale(.95)}',
    '.ttac-seg-b:focus-visible{box-shadow:inset 0 0 0 2px #8ab4f8}',
    '#ttac-seg-fix::after{content:"";position:absolute;right:0;top:7px;bottom:7px;width:1px;background:rgba(255,255,255,.26)}',
    '#ttac-seg svg{width:15px;height:15px;flex:none;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
    '#ttac-seg .ttac-spin{display:inline-block;box-sizing:border-box;width:0;height:13px;margin-inline-end:-7px;border:0 solid rgba(255,255,255,.3);border-top-color:#fff;opacity:0;',
    'transition:width .3s var(--tt-ease),margin .3s var(--tt-ease),opacity .22s ease,border-width .3s ease}',
    '#ttac-seg.busy .ttac-spin{width:13px;margin-inline-end:0;border-width:2px;opacity:1}',
    '#ttac-seg.busy{animation:ttac-seg-pop .4s var(--tt-ease)}',
    /* حالت خاموش: وقتی ردیفی برای بررسی نیست */
    '#ttac-seg-main.off,#ttac-seg-fix.off{opacity:.4;cursor:default}',
    '#ttac-seg-main.off:hover,#ttac-seg-main.off:active,#ttac-seg-fix.off:hover,#ttac-seg-fix.off:active{background:transparent}',
    '#ttac-seg-main.off:active>*,#ttac-seg-fix.off:active>*{transform:none}',
    '.ttac-cnt{min-width:20px;height:18px;box-sizing:border-box;padding:0 6px;border-radius:5px;background:rgba(255,255,255,.18);direction:ltr;',
    'font-size:11px;font-weight:700;display:inline-flex;align-items:center;justify-content:center;font-variant-numeric:tabular-nums;',
    'transition:background .25s ease,color .25s ease}',
    '.ttac-cnt.warn{background:#8ab4f8;color:#0a2a66}',
    '#ttac-seg-main,#ttac-seg-fix{isolation:isolate}',
    '#ttac-seg-main::before,#ttac-seg-fix::before{content:"";position:absolute;z-index:-1;top:0;bottom:0;right:0;width:calc(var(--p,0)*100%);background:rgba(255,255,255,.2);opacity:var(--po,0);',
    'pointer-events:none;transition:width .35s var(--tt-ease),opacity .3s ease}',
    '#ttac-seg-main.np::before,#ttac-seg-fix.np::before{transition:none}',

    /* برچسب کنار ردیف (طیف آبی) */
    '.ttac-badge{display:inline-flex;align-items:center;gap:6px;height:22px;box-sizing:border-box;margin:6px 6px 6px 0;padding:0 10px 0 8px;',
    'border-radius:999px;font-family:inherit;font-size:11px;font-weight:500;line-height:1;white-space:nowrap;direction:rtl;vertical-align:middle;',
    'background:#e9f1fd;border:1px solid #bcd4f7;color:#0b57d0;',
    'transition:background .35s ease,border-color .35s ease,color .35s ease;animation:ttac-in .3s var(--tt-ease) both}',
    '.ttac-tx{transition:opacity .14s ease}',
    '.ttac-ok{background:#e9f1fd;border-color:#bcd4f7;color:#0b57d0}',
    '.ttac-bad{background:#d6e4fb;border-color:#8fb4ef;color:#0842a0}',
    '.ttac-soft{background:#f1f4fa;border-color:#d5deee;color:#4a5f86}',
    '.ttac-load{background:#f4f8fe;border-color:#d7e5fa;color:#5b7db3;animation:ttac-in .35s var(--tt-ease) .15s both}',
    '.ttac-load .ttac-lt{animation:ttac-pulse 1.5s ease-in-out infinite}',
    '.ttac-ico{width:16px;height:16px;border-radius:50%;flex:none;display:inline-flex;align-items:center;justify-content:center;color:#fff;',
    'animation:ttac-pop .42s cubic-bezier(.2,.9,.3,1.3) both}',
    '.ttac-ico svg{width:11px;height:11px;display:block;overflow:visible}',
    '.ttac-ico svg path{fill:none;stroke:#fff;stroke-width:3.2;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:40;animation:ttac-draw .4s .14s ease-out backwards}',
    '.ttac-ico-ok{background:#1a73e8}',
    '.ttac-ico-bad{background:#0b57d0}',
    '.ttac-ico-bad.ring{animation:ttac-pop .42s cubic-bezier(.2,.9,.3,1.3) both,ttac-ring .9s .35s ease-out 1 both}',
    '.ttac-ico-empty{background:#8096bb}',
    '.ttac-spin{width:12px;height:12px;border-radius:50%;border:2px solid #d3e3fd;border-top-color:#1a73e8;animation:ttac-spin .8s linear infinite;display:inline-block;flex:none;will-change:transform}',

    /* دکمه‌ی اصلاح داخل برچسب */
    '.ttac-act{display:inline-flex;align-items:center;justify-content:center;gap:4px;height:16px;min-width:34px;padding:0 9px;margin:0;border-radius:999px;',
    'border:1px solid #1a73e8;background:#1a73e8;color:#fff;font-family:inherit;font-size:10.5px;font-weight:600;line-height:1;cursor:pointer;',
    'max-width:90px;white-space:nowrap;overflow:hidden;box-sizing:border-box;',
    'transition:background .18s ease,border-color .18s ease,transform .15s ease,box-shadow .18s ease,width .38s cubic-bezier(.4,0,.2,1),',
    'min-width .38s cubic-bezier(.4,0,.2,1),padding .38s cubic-bezier(.4,0,.2,1),margin .38s cubic-bezier(.4,0,.2,1),opacity .25s ease,border-width .2s ease}',
    '.ttac-act:hover{background:#1557b0;border-color:#1557b0;box-shadow:0 1px 4px rgba(26,115,232,.4)}',
    '.ttac-act:active{transform:scale(.94)}',
    '.ttac-act:focus-visible{outline:2px solid #8ab4f8;outline-offset:2px}',
    '.ttac-act.loading{opacity:.85;pointer-events:none}',
    '.ttac-act .ttac-spin{width:9px;height:9px;border-width:1.5px;border-color:rgba(255,255,255,.4);border-top-color:#fff}',
    '.ttac-act.ttac-gone{width:0!important;min-width:0!important;padding:0!important;margin:0 -6px 0 0!important;border-width:0!important;opacity:0!important;pointer-events:none}',

    /* راهنما */
    '.ttac-tip{position:fixed;z-index:2147483647;padding:6px 11px;border-radius:6px;background:#202124;color:#fff;font-size:11.5px;line-height:1.8;',
    'direction:rtl;text-align:right;white-space:pre;pointer-events:none;opacity:0;transform:translateY(2px);',
    'transition:opacity .08s ease,transform .1s ease;box-shadow:0 3px 10px rgba(0,0,0,.25)}',
    '.ttac-tip.show{opacity:1;transform:none}',

    /* پنجره‌ی تایید */
    '.ttac-pop{position:fixed;z-index:2147483646;width:290px;max-width:calc(100vw - 16px);box-sizing:border-box;padding:12px 14px 14px;',
    'background:#fff;color:var(--tt-ink);border:1px solid var(--tt-line);border-radius:10px;box-shadow:0 8px 24px rgba(60,64,67,.22);',
    'direction:rtl;text-align:right;font-size:12px;opacity:0;transform:translateY(6px) scale(.97);',
    'transition:opacity .18s ease,transform .22s var(--tt-ease)}',
    '.ttac-pop.up{transform:translateY(-6px) scale(.97)}',
    '.ttac-pop.show{opacity:1;transform:none}',
    '.ttac-pop::before{content:"";position:absolute;left:var(--ax,20px);width:10px;height:10px;background:#fff;border:1px solid var(--tt-line);transform:rotate(45deg)}',
    '.ttac-pop.down::before{top:-6px;border-right-width:0;border-bottom-width:0}',
    '.ttac-pop.up::before{bottom:-6px;border-left-width:0;border-top-width:0}',
    '.ttac-pop-t{font-size:12.5px;font-weight:600;margin-bottom:4px}',
    '.ttac-pop-b{color:var(--tt-mute);line-height:1.9;white-space:pre-line;margin-bottom:12px}',
    '.ttac-pop-r{display:flex;gap:8px}',
    '.ttac-pbtn{flex:1;height:28px;border-radius:6px;font-family:inherit;font-size:12px;font-weight:600;cursor:pointer;background:#fff;color:var(--tt-ink);',
    'border:1px solid var(--tt-line);transition:background .15s ease,border-color .15s ease,transform .12s ease}',
    '.ttac-pbtn:hover{background:#f1f3f4;border-color:#bdc1c6}',
    '.ttac-pbtn:active{transform:scale(.97)}',
    '.ttac-pbtn:focus-visible{outline:2px solid #8ab4f8;outline-offset:2px}',
    '.ttac-pbtn.pri{background:#1a73e8;border-color:#1a73e8;color:#fff}',
    '.ttac-pbtn.pri:hover{background:#1557b0;border-color:#1557b0}',

    /* پیام کوتاه */
    '.ttac-toast{position:fixed;left:50%;bottom:28px;transform:translate(-50%,14px);max-width:80vw;padding:10px 20px;border-radius:10px;background:#202124;color:#fff;',
    'font-family:Tahoma,Arial,sans-serif;font-size:12.5px;line-height:1.7;direction:rtl;text-align:center;z-index:2147483647;box-shadow:0 6px 20px rgba(0,0,0,.28);',
    'opacity:0;pointer-events:none;transition:opacity .25s ease,transform .3s var(--tt-ease)}',
    '.ttac-toast.show{opacity:1;transform:translate(-50%,0)}',
    '.ttac-toast-ok{background:#0b57d0}',
    '.ttac-toast-err{background:#b3261e}',

    /* لیست نتایج */
    '#ttac-panel{position:fixed;left:16px;top:60px;z-index:99999;width:min(620px,calc(100vw - 32px));max-height:min(70vh,640px);display:flex;flex-direction:column;',
    'direction:rtl;background:#fff;color:#202124;border:1px solid #e3e8f1;border-radius:14px;overflow:hidden;font:13px/1.8 Tahoma,Arial,sans-serif;',
    'box-shadow:0 12px 40px rgba(26,48,94,.18),0 2px 8px rgba(26,48,94,.08);opacity:0;transform:translateY(-10px) scale(.98);transform-origin:top center;',
    'transition:opacity .22s ease,transform .3s var(--tt-ease)}',
    '#ttac-panel.show{opacity:1;transform:none}',
    '#ttac-panel.closing{opacity:0;transform:translateY(-8px) scale(.98)}',
    '#ttac-panel .ttac-ph{display:flex;align-items:center;gap:8px;padding:14px 16px 10px}',
    '#ttac-panel .ttac-pt{flex:1;min-width:0;display:flex;flex-direction:column;line-height:1.5}',
    '#ttac-panel .ttac-pt b{font-size:14px;font-weight:700;color:#14305f}',
    '#ttac-panel .ttac-ps{font-size:11.5px;color:#6b7a99}',
    '#ttac-panel .ttac-flt{position:relative;display:flex;width:150px;padding:2px;box-sizing:border-box;border-radius:8px;background:#eef2f9}',
    '#ttac-panel .ttac-ind{position:absolute;top:2px;bottom:2px;right:2px;width:calc(50% - 2px);border-radius:6px;background:#fff;box-shadow:0 1px 3px rgba(26,48,94,.18);',
    'transition:transform .28s var(--tt-ease)}',
    '#ttac-panel .ttac-flt.bad .ttac-ind{transform:translateX(-100%)}',
    '#ttac-panel .ttac-flt button{position:relative;z-index:1;flex:1;height:24px;border:0;background:none;font:inherit;font-size:12px;color:#6b7a99;cursor:pointer;',
    'transition:color .2s ease}',
    '#ttac-panel .ttac-flt button.on{color:#0b57d0;font-weight:600}',
    '#ttac-panel .ttac-ib{width:28px;height:28px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:8px;background:none;color:#5f6b85;cursor:pointer;',
    'transition:background .15s ease,color .15s ease,transform .12s ease}',
    '#ttac-panel .ttac-ib:hover{background:#eef2f9;color:#0b57d0}',
    '#ttac-panel .ttac-ib:active{transform:scale(.92)}',
    '#ttac-panel .ttac-ib svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
    '#ttac-panel .ttac-ib .ck{display:none}',
    '#ttac-panel .ttac-ib.done{color:#1a73e8}',
    '#ttac-panel .ttac-ib.done .cp{display:none}',
    '#ttac-panel .ttac-ib.done .ck{display:block;animation:ttac-pop .35s cubic-bezier(.2,.9,.3,1.3) both}',
    '#ttac-panel .ttac-stats{display:flex;gap:14px;flex-wrap:wrap;padding:0 16px 10px;font-size:12px;color:#5f6b85}',
    '#ttac-panel .ttac-st{display:inline-flex;align-items:center;gap:6px}',
    '#ttac-panel .ttac-st i{width:8px;height:8px;border-radius:50%;background:#4285f4}',
    '#ttac-panel .ttac-st i.b{background:#0b3a8c}',
    '#ttac-panel .ttac-st i.s{background:#8096bb}',
    '#ttac-panel .ttac-st b{color:#202124;font-variant-numeric:tabular-nums}',
    '#ttac-panel .ttac-pb{flex:1;min-height:0;overflow:auto;border-top:1px solid #eef1f7;scrollbar-width:thin}',
    '#ttac-panel table{width:100%;border-collapse:collapse}',
    '#ttac-panel thead th{position:sticky;top:0;z-index:1;background:#fff;padding:8px 16px;text-align:right;font-size:11.5px;font-weight:500;color:#8591ab;border-bottom:1px solid #eef1f7}',
    '#ttac-panel tbody td{padding:10px 16px;text-align:right;vertical-align:top;border-bottom:1px solid #f3f5fa}',
    '#ttac-panel tbody tr{transition:background .15s ease}',
    '#ttac-panel tbody tr:hover{background:#f6f9ff}',
    '#ttac-panel tbody tr:last-child td{border-bottom:0}',
    '#ttac-panel tbody tr.rin{animation:ttac-rin .25s ease both}',
    '#ttac-panel .mono{direction:ltr;text-align:right;font-family:Consolas,monospace;font-size:12px;white-space:nowrap;color:#2b3550}',
    '#ttac-panel .cd{white-space:nowrap;font-weight:600;color:#202124}',
    '#ttac-panel .ttac-pill{display:inline-flex;align-items:center;gap:6px;height:20px;padding:0 9px;border-radius:999px;font-size:11px;font-weight:500;white-space:nowrap}',
    '#ttac-panel .ttac-pill::before{content:"";width:6px;height:6px;border-radius:50%;background:currentColor}',
    '#ttac-panel .p-ok{background:#e9f1fd;color:#0b57d0}',
    '#ttac-panel .p-bad{background:#d6e4fb;color:#0842a0}',
    '#ttac-panel .p-soft{background:#f1f4fa;color:#4a5f86}',
    '#ttac-panel .ttac-d{margin-top:4px;font-size:11.5px;line-height:1.8;color:#6b7a99;white-space:pre-line}',
    '#ttac-panel .ttac-empty{padding:34px 16px;text-align:center;color:#8591ab;font-size:12.5px}',
    '#ttac-panel .ttac-pf{padding:8px 16px;border-top:1px solid #eef1f7;font-size:11.5px;color:#8591ab}',

    '@keyframes ttac-in{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}',
    '@keyframes ttac-rin{from{opacity:0}to{opacity:1}}',
    '@keyframes ttac-pop{0%{opacity:0;transform:scale(.4)}60%{opacity:1;transform:scale(1.15)}100%{opacity:1;transform:scale(1)}}',
    '@keyframes ttac-draw{from{stroke-dashoffset:40}}',
    '@keyframes ttac-ring{0%{box-shadow:0 0 0 0 rgba(11,87,208,.45)}100%{box-shadow:0 0 0 8px rgba(11,87,208,0)}}',
    '@keyframes ttac-spin{to{transform:rotate(360deg)}}',
    '@keyframes ttac-pulse{0%,100%{opacity:1}50%{opacity:.5}}',
    '@keyframes ttac-seg-pop{0%{transform:scale(1)}45%{transform:scale(1.045)}100%{transform:scale(1)}}',
    '@media (prefers-reduced-motion:reduce){.ttac-badge,.ttac-ico,.ttac-ico svg path,.ttac-pop,.ttac-tip,.ttac-load .ttac-lt,.ttac-spin,#ttac-panel,#ttac-panel *{animation:none!important;transition:none!important}}'
  ].join('');
  var s = document.createElement('style'); s.id = CSS_ID; s.textContent = c; (document.head || document.documentElement).appendChild(s);
}

/* ───────────── جدول سامیان ───────────── */
function gtinGrid() {
  if (gridEl && gridEl.isConnected && gridEl.getClientRects().length) return gridEl;
  gridEl = null;
  var gs = document.querySelectorAll('.dx-datagrid');
  for (var i = 0; i < gs.length; i++) {
    if (!gs[i].getClientRects().length) continue;
    if (/GTIN/.test(gs[i].innerText || '')) { gridEl = gs[i]; return gridEl; }
  }
  return null;
}
function colIndex() {
  var g = gtinGrid(), d = { gtin: -1, irc: -1, code: 2 };
  if (!g) return d;
  var hr = g.querySelector('.dx-datagrid-headers .dx-header-row'); if (!hr) return d;
  Array.prototype.slice.call(hr.querySelectorAll('td')).forEach(function (c, i) {
    var n = (c.innerText || '').trim().replace(/\s/g, '').replace(/ك/g, 'ک').replace(/ي/g, 'ی');
    if (n.indexOf('GTIN') >= 0) d.gtin = i;
    if (n.indexOf('IRC') >= 0) d.irc = i;
    if (n.indexOf('کدکالا') >= 0) d.code = i;
  });
  return d;
}
// مقدار اصلاح‌شده را فوراً در سلول نشان می‌دهد (تا جدول از سرور دوباره پر شود)
function setCell(cell, val) {
  try {
    var w = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT, null), n;
    while ((n = w.nextNode())) {
      var t = n.nodeValue && n.nodeValue.trim();
      if (t) { if (t !== val) n.nodeValue = n.nodeValue.replace(t, val); return; }
    }
  } catch (e) {}
}
function rows() {
  var g = gtinGrid(); if (!g) return [];
  var ci = colIndex(), out = [];
  Array.prototype.slice.call(g.querySelectorAll('.dx-data-row')).forEach(function (r) {
    var cs = Array.prototype.slice.call(r.querySelectorAll('td')); if (!cs.length) return;
    var tx = cs.map(function (x) { return ((x.innerText || '').trim().split('\n')[0] || '').trim(); });
    var gt = '', ir = '', gc = null, ic = null;
    if (ci.gtin >= 0 && ci.gtin < cs.length) { var t0 = num(tx[ci.gtin]); if (/^\d{12,14}$/.test(t0)) { gt = t0; gc = cs[ci.gtin]; } }
    if (ci.irc >= 0 && ci.irc < cs.length) { var t1 = num(tx[ci.irc]); if (/^\d{15,20}$/.test(t1)) { ir = t1; ic = cs[ci.irc]; } }
    if (!gc || !ic) {
      cs.forEach(function (x2, j) {
        var t = num(tx[j]);
        if (!gt && /^\d{12,14}$/.test(t)) { gt = t; gc = x2; }
        else if (!ir && /^\d{15,20}$/.test(t)) { ir = t; ic = x2; }
      });
    }
    if (!gt && !ir) return;
    var code = tx[(ci.code >= 0 && ci.code < tx.length) ? ci.code : 2] || '';
    var pv = patched[code + '|' + nz(gt) + '|' + ir];          // ردیفی که همین حالا در سایت اصلاح شده
    if (pv) {
      if (pv.gtin && gc) { setCell(gc, pv.gtin); gt = pv.gtin; }
      if (pv.irc && ic) { setCell(ic, pv.irc); ir = pv.irc; }
    }
    var it = { row: r, code: code, gtin: gt, irc: ir, gc: gc, ic: ic };
    it.key = key(it);
    out.push(it);
  });
  return out;
}

/* ───────────── استعلام TTAC ───────────── */
function api(p, timeoutMs) {
var to = timeoutMs || API_TIMEOUT;
return Promise.race([gmGet(API + p).then(function (r) { if (!r.ok) throw new Error('net ' + r.status + (r.via ? ' via ' + r.via : '')); return r.json(); }).then(function (j) { return j || {}; }), sleep(to).then(function () { throw new Error('timeout'); })]);
}
function resList(j) { return Array.isArray(j && j.Result) ? j.Result : []; }
function brand(x) { return x ? (x.FaBrandName || x.EnBrandName || '') : ''; }
function gtinVariants(raw) {
  var g = nz(raw), out = [raw];
  [g, g.length < 13 ? ('0000000000000' + g).slice(-13) : '', g.length < 14 ? ('00000000000000' + g).slice(-14) : ''].forEach(function (v) { if (v && out.indexOf(v) < 0) out.push(v); });
  return out;
}
// جستجوی «جفت» (GTIN + IRC با هم) همان روشی است که نسخه‌ی ۶ هم استفاده می‌کرد؛ برای صفر ابتدای GTIN چند حالت امتحان می‌شود
function pairLookup(it, g) {
  var vs = gtinVariants(it.gtin), i = 0;
  function next() {
    if (i >= vs.length) return Promise.resolve(null);
    var v = vs[i++], first = (i === 1);
    return api('&Gtin=' + encodeURIComponent(v) + '&Irc=' + encodeURIComponent(it.irc)).then(function (j) {
      var hit = resList(j).filter(function (x) { return nz(x.Gtin) === g && String(x.Irc) === it.irc; })[0];
      return hit || next();
    }, function (e) { if (first) throw e; return next(); });
  }
  return next();
}
// جستجوهای جداگانه فقط برای تشخیص علت مغایرت‌اند؛ خطایشان نادیده گرفته می‌شود (مثل نسخه‌ی ۶)
function tolerant(p) { return api(p).catch(function () { return { Result: [] }; }); }
function okRes(hit) {
  return { st: 'ok', kind: 'ok', msg: 'GTIN و IRC با زنجیره تامین یکسان است.', nm: brand(hit), fixes: [] };
}
function check(it) {
  if (!it.gtin || !it.irc) {
    var k = (!it.gtin && !it.irc) ? 'noboth' : (!it.gtin ? 'nogtin' : 'noirc');
    return Promise.resolve({ st: 'empty', kind: k, msg: k === 'noboth' ? 'GTIN و IRC این ردیف خالی است.' : (k === 'nogtin' ? 'GTIN این ردیف خالی است.' : 'IRC این ردیف خالی است.'), nm: '', fixes: [] });
  }
  var g = nz(it.gtin);
  return pairLookup(it, g).then(function (hit) {
    if (hit) return okRes(hit);
    return Promise.all([
      Promise.all(gtinVariants(it.gtin).map(function (v) { return tolerant('&Gtin=' + encodeURIComponent(v)); })),
      tolerant('&Irc=' + encodeURIComponent(it.irc))
    ]).then(function (q) {
      var seen = {}, hg = [];
      q[0].forEach(function (j) { resList(j).forEach(function (x) { var kk = String(x.Gtin) + '|' + String(x.Irc); if (nz(x.Gtin) === g && !seen[kk]) { seen[kk] = 1; hg.push(x); } }); });
      var hi = resList(q[1]).filter(function (x) { return String(x.Irc) === it.irc; });
      var a = hi[0], b = hg[0], nm = brand(a) || brand(b), fx = [];
      if (!hg.length && !hi.length) return { st: 'bad', kind: 'none', msg: 'هیچ‌کدام از GTIN و IRC این ردیف در TTAC ثبت نشده‌اند.', nm: '', fixes: [] };
      if (!hg.length) {
        if (a && a.Gtin) fx.push({ field: 'gtin', value: String(a.Gtin) });
        return { st: 'bad', kind: 'gtin', msg: 'GTIN این ردیف در TTAC ثبت نشده است.\nGTIN ثبت‌شده برای این IRC: ' + (a.Gtin || '—'), nm: nm, fixes: fx };
      }
      if (!hi.length) {
        if (b && b.Irc) fx.push({ field: 'irc', value: String(b.Irc) });
        return { st: 'bad', kind: 'irc', msg: 'IRC این ردیف در TTAC ثبت نشده است.\nIRC ثبت‌شده برای این GTIN: ' + (b.Irc || '—'), nm: nm, fixes: fx };
      }
      if (a && a.Gtin) fx.push({ field: 'gtin', value: String(a.Gtin) });
      if (b && b.Irc) fx.push({ field: 'irc', value: String(b.Irc) });
      return { st: 'bad', kind: 'pair', msg: 'GTIN و IRC هر دو ثبت‌اند ولی به یک کالا تعلق ندارند.\nGTIN این IRC: ' + (a.Gtin || '—') + '\nIRC این GTIN: ' + (b.Irc || '—'), nm: nm, fixes: fx };
    });
  });
}
function errRes(e) {
  try { window.__ttacLastErr = e; console.warn('[ttac] خطا در استعلام:', e); } catch (x) {}
  return { st: 'error', kind: 'net', msg: 'پاسخ TTAC دریافت نشد (' + String((e && e.message) || e).slice(0, 60) + ').', nm: '', fixes: [] };
}
function checkSafe(it) { return check(it).catch(errRes); }
function labelOf(r) {
  if (r.st === 'ok') return OKTXT;
  if (r.st === 'bad') return r.kind === 'gtin' ? 'GTIN مغایر با TTAC' : r.kind === 'irc' ? 'IRC مغایر با TTAC' : r.kind === 'pair' ? 'GTIN و IRC هم‌خوان نیستند' : 'در TTAC یافت نشد';
  if (r.st === 'empty') return r.kind === 'nogtin' ? 'GTIN وارد نشده' : r.kind === 'noirc' ? 'IRC وارد نشده' : 'GTIN و IRC وارد نشده';
  return 'خطا در استعلام TTAC';
}
function tipOf(r) { var l = [r.msg]; if (r.nm) l.push('برند: ' + r.nm); return l.join('\n'); }
function fixTip(r) { return 'مقدار درست در TTAC:\n' + (r.fixes || []).map(function (f) { return FN[f.field] + ': ' + f.value; }).join('\n'); }
function sigOf(it, r) { return it.key + '#' + r.st + '|' + (r.kind || '') + '|' + (r.fixes || []).map(function (f) { return f.field + f.value; }).join(','); }

/* ───────────── برچسب روی ردیف ───────────── */
function icon(kind, ring) {
  var s = mk('span', 'ttac-ico ttac-ico-' + kind + (ring ? ' ring' : ''));
  var p = kind === 'ok' ? '<path d="M5 12.5l4.5 4.5L19 7.5"/>' : kind === 'empty' ? '<path d="M6 12h12"/>' : '<path d="M12 5v8.5"/><path d="M12 18.6v.01"/>';
  s.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>';
  return s;
}
function soften(b) {
  if (soft) {
    b.style.animation = 'none';
    Array.prototype.forEach.call(b.querySelectorAll('.ttac-ico,.ttac-ico path'), function (e) { e.style.animation = 'none'; });
  }
  return b;
}
function actBtn(label, fn) {
  var b = mk('button', 'ttac-act', label); b.type = 'button';
  b.addEventListener('click', function (ev) { ev.preventDefault(); ev.stopPropagation(); fn(b); });
  ['mousedown', 'dblclick'].forEach(function (n) { b.addEventListener(n, function (ev) { ev.stopPropagation(); }); });
  return b;
}
function setLoading(btn, on, label) {
  if (on) { btn.style.width = btn.getBoundingClientRect().width + 'px'; btn.classList.add('loading'); btn.textContent = ''; btn.appendChild(mk('span', 'ttac-spin')); }
  else { btn.classList.remove('loading'); btn.textContent = label; btn.style.width = ''; }
}
function build(it, r, sg) {
  var b = mk('span', 'ttac-badge');
  b.setAttribute('data-sig', sg); b.setAttribute('data-ttac-badge', '1');
  if (r.st === 'load') {
    b.classList.add('ttac-load');
    b.appendChild(mk('span', 'ttac-spin'));
    b.appendChild(mk('span', 'ttac-lt', 'در حال استعلام…'));
    return soften(b);
  }
  b.classList.add(r.st === 'ok' ? 'ttac-ok' : r.st === 'bad' ? 'ttac-bad' : 'ttac-soft');
  b.appendChild(icon(r.st === 'ok' ? 'ok' : r.st === 'empty' ? 'empty' : 'bad', r.st === 'bad'));
  b.appendChild(mk('span', 'ttac-tx', labelOf(r)));
  b.setAttribute('data-ttac-tip', tipOf(r));
  if (r.st === 'bad' && r.fixes && r.fixes.length) {
    var ab = actBtn('اصلاح', function (btn) { fixFlow(it, r, btn); });
    ab.setAttribute('data-ttac-tip', fixTip(r)); ab.setAttribute('data-ttac-delay', '0');
    b.appendChild(ab);
  } else if (r.st === 'error') {
    b.appendChild(actBtn('تلاش مجدد', function (btn) { retryOne(it, btn); }));
  }
  return soften(b);
}
function hostOf(it) {
  var tds = it.row ? Array.prototype.slice.call(it.row.querySelectorAll(':scope > td')) : [];
  for (var i = 0; i < tds.length; i++) { if (tds[i].querySelector('.plq-badge')) return tds[i]; }
  return tds[3] || tds[0] || null;
}
function mark(it, r) {
  try {
    if (!it.row || !it.row.isConnected) return;
    var host = hostOf(it); if (!host) return;
    var sg = r.st === 'load' ? it.key + '#load' : sigOf(it, r);
    var ex = host.querySelector(':scope > .ttac-badge');
    if (ex && ex.getAttribute('data-sig') === sg) return;          // بدون تغییر: دست نمی‌زنیم (بدون چشمک)
    if (ex) ex.remove();
    hideTip();
    var b = build(it, r, sg);
    var anchor = host.querySelector(':scope > .plq-badge');
    if (anchor) anchor.insertAdjacentElement('afterend', b); else host.appendChild(b);
  } catch (e) {}
}
function fixBadgePlace(items) {
  try {
    items.forEach(function (it) {
      var host = hostOf(it); if (!host) return;
      var anchor = host.querySelector(':scope > .plq-badge'), b = host.querySelector(':scope > .ttac-badge');
      if (anchor && b && b.previousElementSibling !== anchor) anchor.insertAdjacentElement('afterend', b);
    });
  } catch (e) {}
}
function clearMarks() {
  Array.prototype.forEach.call(document.querySelectorAll('.ttac-badge,.ttac-row-badge'), function (x) { x.remove(); });
  Array.prototype.forEach.call(document.querySelectorAll('.ttac-cell-ok,.ttac-cell-bad'), function (x) { x.classList.remove('ttac-cell-ok', 'ttac-cell-bad'); x.removeAttribute('title'); });
}
function dropLoad(items, from) {
  for (var i = from; i < items.length; i++) {
    try { var h = hostOf(items[i]); var b = h && h.querySelector(':scope > .ttac-load'); if (b) b.remove(); } catch (e) {}
  }
}
function reapply() {
  if (!last || !last.length) return;
  var items = rows();
  items.forEach(function (it) { var r = lastMap[it.key]; if (r) mark(it, r); });
  fixBadgePlace(items);
}
function record(it, r) {
  if (!last) last = [];
  lastMap[it.key] = r;
  for (var i = 0; i < last.length; i++) { if (last[i].it.key === it.key) { last[i] = { it: it, res: r }; return; } }
  last.push({ it: it, res: r });
}
function retryOne(it, btn) {
  setLoading(btn, true);
  checkSafe(it).then(function (r) { record(it, r); mark(it, r); syncCounts(); refreshPanel(); });
}

/* ───────────── راهنما، پیام کوتاه و پنجره‌ی تایید ───────────── */
function hideTip() { clearTimeout(tipTimer); tipTarget = null; if (tipEl) tipEl.classList.remove('show'); }
function showTip(el, text) {
  if (!el.isConnected || !document.body) return;
  if (!tipEl || !tipEl.parentNode) { tipEl = mk('div', 'ttac-tip'); document.body.appendChild(tipEl); }
  tipEl.textContent = text;
  var rc = el.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
  var left = Math.max(6, Math.min(window.innerWidth - w - 6, rc.left + rc.width / 2 - w / 2));
  var top = rc.top - h - 8; if (top < 4) top = rc.bottom + 8;
  tipEl.style.left = left + 'px'; tipEl.style.top = top + 'px';
  void tipEl.offsetWidth;
  tipEl.classList.add('show');
}
function tipOver(e) {
  var t = e.target && e.target.closest ? e.target.closest('[data-ttac-tip]') : null;
  if (t === tipTarget) return;
  clearTimeout(tipTimer);
  if (tipEl) tipEl.classList.remove('show');
  tipTarget = t;
  if (!t) return;
  var d = parseInt(t.getAttribute('data-ttac-delay'), 10); if (isNaN(d)) d = TIP_DELAY;
  tipTimer = setTimeout(function () { if (tipTarget === t) showTip(t, t.getAttribute('data-ttac-tip')); }, d);
}
function toast(msg, type) {
  if (!document.body) return;
  var t = document.querySelector('.ttac-toast');
  if (!t) { t = document.createElement('div'); document.body.appendChild(t); }
  t.className = 'ttac-toast' + (type ? ' ttac-toast-' + type : '');
  t.textContent = msg;
  void t.offsetWidth;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { t.classList.remove('show'); }, 3400);
}
function closePop(val) {
  if (!pop) return;
  var p = pop; pop = null;
  clearInterval(p.iv);
  document.removeEventListener('mousedown', p.od, true);
  document.removeEventListener('keydown', p.ok, true);
  window.removeEventListener('resize', p.cl);
  window.removeEventListener('scroll', p.cl, true);
  p.el.classList.remove('show');
  setTimeout(function () { p.el.remove(); }, 240);
  p.resolve(val === undefined ? null : val);
}
// choices: [{label, value}] — مقدار انتخاب‌شده برگردانده می‌شود؛ انصراف = null
function ask(anchor, title, body, choices) {
  return new Promise(function (resolve) {
    if (pop) { var same = pop.anchor === anchor; closePop(null); if (same) { resolve(null); return; } }
    hideTip();
    var el = mk('div', 'ttac-pop'); el.setAttribute('role', 'dialog');
    el.appendChild(mk('div', 'ttac-pop-t', title));
    el.appendChild(mk('div', 'ttac-pop-b', body));
    var row = mk('div', 'ttac-pop-r'), first = null;
    choices.forEach(function (c) {
      var b = mk('button', 'ttac-pbtn pri', c.label); b.type = 'button';
      b.addEventListener('click', function (ev) { ev.stopPropagation(); closePop(c.value); });
      row.appendChild(b); if (!first) first = b;
    });
    var no = mk('button', 'ttac-pbtn', 'انصراف'); no.type = 'button';
    no.addEventListener('click', function (ev) { ev.stopPropagation(); closePop(null); });
    row.appendChild(no); el.appendChild(row);
    document.body.appendChild(el);

    var rc = anchor.getBoundingClientRect(), pw = el.offsetWidth, ph = el.offsetHeight, vw = window.innerWidth, vh = window.innerHeight;
    var left = Math.max(8, Math.min(vw - pw - 8, rc.left + rc.width / 2 - pw / 2));
    var down = (rc.bottom + 10 + ph <= vh) || (rc.top - 10 - ph < 0);
    var top = down ? rc.bottom + 10 : rc.top - 10 - ph;
    var ax = Math.max(12, Math.min(pw - 22, rc.left + rc.width / 2 - left - 5));
    el.classList.add(down ? 'down' : 'up');
    el.style.left = left + 'px'; el.style.top = top + 'px';
    el.style.setProperty('--ax', ax + 'px');
    el.style.transformOrigin = (ax + 5) + 'px ' + (down ? '0' : '100%');

    var p = { el: el, anchor: anchor, resolve: resolve };
    p.od = function (ev) { if (!el.contains(ev.target) && !anchor.contains(ev.target)) closePop(null); };
    p.ok = function (ev) {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); closePop(null); }
      else if (ev.key === 'Enter' && choices.length === 1 && document.activeElement !== no) { ev.preventDefault(); ev.stopPropagation(); closePop(choices[0].value); }
    };
    p.cl = function () { closePop(null); };
    p.iv = setInterval(function () { if (!anchor.isConnected) closePop(null); }, 250);
    document.addEventListener('mousedown', p.od, true);
    document.addEventListener('keydown', p.ok, true);
    window.addEventListener('resize', p.cl);
    window.addEventListener('scroll', p.cl, true);
    pop = p;
    requestAnimationFrame(function () { el.classList.add('show'); try { first.focus({ preventScroll: true }); } catch (e) {} });
  });
}

/* ───────────── اصلاح: ثبت مقدار درست TTAC در سایت ───────────── */
function lsGet(k) {
  try {
    var v = localStorage.getItem(k); if (v == null) return '';
    try { var j = JSON.parse(v); return typeof j === 'string' ? j : v; } catch (e) { return v.replace(/^["]|["]$/g, ''); }
  } catch (e) { return ''; }
}
function siteBase() { return location.protocol + '//' + location.hostname + ':8086'; }
function siteFetch(method, path, body) {
  var url = siteBase() + path;
  try { var u = new URL(url, location.href); if (u.hostname !== location.hostname || u.port !== '8086' || u.pathname.indexOf('/v2/') !== 0) return Promise.reject(new Error('blocked host')); } catch (e) { return Promise.reject(e); }
  var h = { 'Authorization': 'Bearer ' + lsGet('USER_TOKEN'), 'X-Session-Id': lsGet('SESSION_ID') };
  var o = { method: method, headers: h };
  if (body) { h['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
  return fetch(url, o).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok && !(j && j.status)) throw new Error('HTTP ' + r.status); return j; });
  });
}
function asnId() { var m = (location.hash || '').match(/\/wm\/asn\/(\d+)/); return m ? +m[1] : null; }
function loadAsn(id) {
  var out = [], skip = 0, u = lsGet('USER_ID') || '514';
  function page() {
    var p = '/v2/wm/asnitems?skip=' + skip + '&takeCount=' + TAKE + '&filters=' + encodeURIComponent('[["asn_id","=", ' + id + ']]') +
      '&parentModule=wm&parentTable=asn&clientCacheKey=' + encodeURIComponent(u);
    return siteFetch('GET', p).then(function (j) {
      if (!j || !j.status) throw new Error('asn');
      var d = j.data || []; out = out.concat(d);
      if (d.length >= TAKE && skip < TAKE * 10) { skip += TAKE; return page(); }
      return out;
    });
  }
  return page();
}
var SKIP_KEYS = /^(id|k_bar_code|productmain_id|asn_id)$|_id$/;
function sameVal(which, a, b) { var da = num(a), db = num(b); return which === 'gtin' ? (da !== '' && nz(da) === nz(db)) : (da !== '' && da === db); }
// نام فیلد GTIN/IRC را از روی خود داده‌ی سایت پیدا می‌کند (فیلدی که مقدارش دقیقاً همان مقدار نمایش‌داده‌شده‌ی ردیف است)
function findField(x, which, val) {
  var rx = which === 'gtin' ? /gtin|gtn/i : /irc/i;
  function ok(k) { var v = x[k]; return v != null && typeof v !== 'object' && sameVal(which, v, val); }
  var pref = fieldMap[which];
  if (pref && ok(pref)) return pref;
  var ks = Object.keys(x), i;
  for (i = 0; i < ks.length; i++) { if (rx.test(ks[i]) && ok(ks[i])) return ks[i]; }
  for (i = 0; i < ks.length; i++) { if (!SKIP_KEYS.test(ks[i]) && ok(ks[i])) return ks[i]; }
  return null;
}
function putField(x, field, value) {
  if (x.id == null) return Promise.reject(new Error('noid'));
  var v = (typeof x[field] === 'number' && value.length <= 15) ? Number(value) : String(value);
  var body = {}; body[field] = v;
  var path = '/v2/wm/asnitems/' + x.id;
  return siteFetch('PUT', path, body).then(function (j) {
    if (j && j.status) return j;
    var full = Object.assign({}, x); full[field] = v;                 // اگر سرور ثبت جزئی را نپذیرفت، کل رکورد با مقدار جدید
    return siteFetch('PUT', path, full).then(function (j2) { if (!j2 || !j2.status) throw new Error((j2 && j2.message) || 'save'); return j2; });
  });
}
function applyFix(it, f) {
  var id = asnId(); if (!id) return Promise.reject(new Error('noasn'));
  return loadAsn(id).then(function (data) {
    var want = f.field === 'gtin' ? it.gtin : it.irc, hits = [];
    data.forEach(function (x) { var k = findField(x, f.field, want); if (k) hits.push({ x: x, k: k }); });
    var byCode = hits.filter(function (h) { return String(h.x.k_bar_code) === String(it.code) || String(h.x.productmain_id) === String(it.code); });
    var tg = byCode.length ? byCode : hits;
    if (!tg.length) {
      var rec = data.filter(function (x) { return String(x.k_bar_code) === String(it.code) || String(x.productmain_id) === String(it.code); })[0] || data[0];
      try { window.__ttacLastRec = rec; console.warn('[ttac] فیلد ' + f.field + ' پیدا نشد؛ ساختار یک رکورد:', rec); } catch (e) {}
      throw new Error('field');
    }
    fieldMap[f.field] = tg[0].k;
    var chain = Promise.resolve();
    tg.forEach(function (h) { chain = chain.then(function () { return putField(h.x, h.k, f.value); }); });
    return chain.then(function () { return loadAsn(id); }).then(function (d2) {
      tg.forEach(function (h) {
        var y = d2.filter(function (z) { return z.id === h.x.id; })[0];
        if (!y || !sameVal(f.field, y[h.k], f.value)) throw new Error('verify');   // ثبت واقعاً انجام نشده
      });
    });
  });
}
function fixErr(e) {
  var m = e && e.message;
  if (m === 'field') return 'فیلد GTIN/IRC در داده‌ی سرور پیدا نشد (جزئیات در کنسول مرورگر)';
  if (m === 'verify') return 'سرور تغییر را نپذیرفت؛ مقدار در سایت ذخیره نشد';
  if (m === 'noasn') return 'شناسه‌ی ASN از آدرس صفحه خوانده نشد';
  return 'ثبت در سایت انجام نشد' + (m ? ' (' + String(m).slice(0, 60) + ')' : '');
}
function doneAnim(bd) {
  hideTip();
  var ab = bd.querySelector('.ttac-act'), tx = bd.querySelector('.ttac-tx'), ic = bd.querySelector('.ttac-ico');
  var w0 = bd.getBoundingClientRect().width;
  var gh = bd.cloneNode(true);
  gh.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;animation:none;transition:none;width:auto;';
  var gt = gh.querySelector('.ttac-tx'); if (gt) gt.textContent = OKTXT;
  var ga = gh.querySelector('.ttac-act'); if (ga) ga.remove();
  bd.parentNode.appendChild(gh);
  var w1 = gh.getBoundingClientRect().width;
  gh.remove();
  bd.style.overflow = 'hidden'; bd.style.width = w0 + 'px';
  bd.style.transition = 'background .35s ease,border-color .35s ease,color .35s ease,width .38s cubic-bezier(.4,0,.2,1)';
  if (ab) { ab.style.width = ab.getBoundingClientRect().width + 'px'; ab.style.maxWidth = 'none'; }
  void bd.offsetWidth;
  if (ab) ab.classList.add('ttac-gone');
  bd.style.width = w1 + 'px';
  bd.classList.remove('ttac-bad', 'ttac-soft'); bd.classList.add('ttac-ok');
  if (ic) ic.replaceWith(icon('ok'));
  if (tx) { tx.style.opacity = '0'; setTimeout(function () { tx.textContent = OKTXT; tx.style.opacity = '1'; }, 150); }
}
function finishFix(it, res, f, btn, quiet) {
  var ng = f.field === 'gtin' ? f.value : it.gtin, ni = f.field === 'irc' ? f.value : it.irc;
  var okr = { st: 'ok', kind: 'ok', msg: 'GTIN و IRC با زنجیره تامین یکسان است.', nm: res.nm || '', fixes: [] };
  var oldKey = it.key;
  var it2 = { row: it.row, gc: it.gc, ic: it.ic, code: it.code, gtin: ng, irc: ni }; it2.key = key(it2);
  var pv = patched[oldKey] || {}; pv[f.field] = f.value; patched[oldKey] = pv;
  if (f.field === 'gtin' && it.gc) setCell(it.gc, ng);
  if (f.field === 'irc' && it.ic) setCell(it.ic, ni);
  delete lastMap[oldKey];
  var found = false;
  if (last) { for (var i = 0; i < last.length; i++) { if (last[i].it.key === oldKey) { last[i] = { it: it2, res: okr }; found = true; } } }
  if (!found) { if (!last) last = []; last.push({ it: it2, res: okr }); }
  lastMap[it2.key] = okr;
  if (!quiet) toast(FN[f.field] + ' اصلاح شد و در سایت ثبت شد', 'ok');
  var bd = btn.closest ? btn.closest('.ttac-badge') : null;
  if (bd && bd.isConnected) doneAnim(bd); else bd = null;
  syncCounts();
  setTimeout(function () {
    soft = true; mark(it2, okr); soft = false;
    if (!quiet) fixing = false;
    refreshPanel();
  }, bd ? DONE_MS : 0);
}
function fixFlow(it, res, btn) {
  if (fixing || running) { toast('چند لحظه صبر کنید؛ عملیات دیگری در حال انجام است'); return; }
  var fx = res.fixes || []; if (!fx.length) return;
  var cur = { gtin: it.gtin, irc: it.irc }, title, body, choices;
  if (fx.length === 1) {
    title = 'اصلاح ' + FN[fx[0].field];
    body = FN[fx[0].field] + ' این ردیف از ' + cur[fx[0].field] + ' به ' + fx[0].value + ' تغییر می‌کند (مقدار ثبت‌شده در TTAC) و در سایت ذخیره می‌شود.';
    choices = [{ label: 'تایید اصلاح', value: 0 }];
  } else {
    title = 'کدام مقدار اصلاح شود؟';
    body = 'GTIN و IRC این ردیف با هم جفت نیستند. با تایید، مقدار انتخابی مطابق TTAC در سایت ذخیره می‌شود.\n' +
      fx.map(function (f) { return FN[f.field] + ' از ' + cur[f.field] + ' به ' + f.value; }).join('\n');
    choices = fx.map(function (f, i) { return { label: 'اصلاح ' + FN[f.field], value: i }; });
  }
  ask(btn, title, body, choices).then(function (v) {
    if (v === null || fixing) return;
    var f = fx[v];
    fixing = true; hideTip();
    setLoading(btn, true);
    var t0 = Date.now();
    applyFix(it, f).then(function () {
      return sleep(Math.max(0, 280 - (Date.now() - t0)));
    }).then(function () {
      finishFix(it, res, f, btn);
    }).catch(function (e) {
      fixing = false;
      setLoading(btn, false, 'اصلاح');
      toast(fixErr(e), 'err');
    });
  });
}

/* ───────────── دکمه‌ی ادغام‌شده ───────────── */
var noRows = false, lastOff = 0;
function fixables() {
  return (last || []).filter(function (r) { return r.res.st === 'bad' && r.res.fixes && r.res.fixes.length; });
}
function updateFixBtn() {
  var b = $(FIX); if (!b) return;
  var n = fixables().length, busy = running || autoBusy;
  var off = !fixing && (busy || n === 0);
  setCnt((last || []).filter(function (r) { return r.res.st === 'bad'; }).length, last ? last.length : null);
  b.classList.toggle('off', off);
  b.setAttribute('aria-disabled', off ? 'true' : 'false');
  b.setAttribute('data-ttac-tip', fixing ? 'در حال اصلاح…' : busy ? 'پس از پایان بررسی فعال می‌شود' : n ? 'اصلاح همه‌ی ' + n + ' مغایرت قابل اصلاح مطابق TTAC' : 'مغایرتی برای اصلاح وجود ندارد');
}
function fixProg(f) {
  var m = $(FIX); if (!m) return;
  m.classList.remove('np');
  m.style.setProperty('--po', '1');
  m.style.setProperty('--p', String(Math.max(0, Math.min(1, f))));
}
function fixEndProg() {
  var m = $(FIX); if (!m) return;
  m.style.setProperty('--p', '1');
  setTimeout(function () {
    m.style.setProperty('--po', '0');
    setTimeout(function () {
      if (fixing) return;
      m.classList.add('np'); m.style.setProperty('--p', '0'); void m.offsetWidth; m.classList.remove('np');
    }, 350);
  }, 400);
}
// اصلاح همه‌ی مغایرت‌ها: ردیف به ردیف، با همان منطق دکمه‌ی «اصلاح» هر برچسب
function fixAll(btn) {
  if (dead) return;
  if (fixing || running || autoBusy || pendingRun) { toast('چند لحظه صبر کنید؛ عملیات دیگری در حال انجام است'); return; }
  var list = fixables();
  if (!list.length) { toast('مغایرتی برای اصلاح وجود ندارد'); return; }
  var pairs = list.filter(function (r) { return r.res.kind === 'pair'; }).length;
  var body = list.length + ' ردیف مغایر مطابق مقدار ثبت‌شده در TTAC اصلاح و در سایت ذخیره می‌شود.' +
    (pairs ? '\nدر ' + pairs + ' ردیف که GTIN و IRC هم‌خوان نیستند، GTIN مطابق IRC اصلاح می‌شود.' : '');
  ask(btn, 'اصلاح همه', body, [{ label: 'تایید اصلاح همه', value: 1 }]).then(function (v) {
    if (v === null || dead || fixing || running || autoBusy) return;
    list = fixables(); if (!list.length) return;
    var i = 0, ok = 0, fail = 0, err = null;
    fixing = true; hideTip(); updateFixBtn(); fixProg(0);
    function finish() {
      sleep(ok ? DONE_MS + 80 : 0).then(function () {
        fixing = false; updateFixBtn(); fixEndProg(); syncCounts(); refreshPanel();
        if (!ok) toast(fixErr(err), 'err');
        else if (fail) toast(fail + ' مورد اصلاح نشد', 'err');
      });
    }
    (function step() {
      if (dead) return;
      if (i >= list.length) { finish(); return; }
      var r = list[i], f = r.res.fixes[0], t0 = Date.now(), ab = null, it = r.it;
      try {
        var cur = rows().filter(function (x) { return x.key === r.it.key; })[0];
        if (cur) { it = Object.assign({}, r.it, { row: cur.row, gc: cur.gc, ic: cur.ic }); var h = hostOf(cur); ab = h && h.querySelector(':scope > .ttac-badge .ttac-act'); }
      } catch (e) {}
      if (ab) setLoading(ab, true);
      applyFix(it, f).then(function () { return sleep(Math.max(0, 260 - (Date.now() - t0))); }).then(function () {
        finishFix(it, r.res, f, ab || {}, true); ok++;
      }).catch(function (e) {
        fail++; err = e;
        if (ab && ab.isConnected) setLoading(ab, false, 'اصلاح');
        if (e && e.message === 'noasn') i = list.length;
      }).then(function () { i++; fixProg(i / list.length); step(); });
    })();
  });
}
function mainTip() { return (running || autoBusy) ? 'توقف بررسی' : (noRows ? 'ردیفی برای بررسی وجود ندارد' : MAIN_TIP); }
function setBusy(b) {
  var w = $(SEG); if (!w) return;
  updateFixBtn();
  w.classList.toggle('busy', !!b);
  var m = $(MAIN); if (m) { m.setAttribute('data-ttac-tip', b ? 'توقف بررسی' : mainTip()); m.classList.toggle('off', noRows && !b); }
}
// وقتی ردیفی در جدول نیست دکمه‌ی بررسی مات می‌شود و با آمدن ردیف دوباره روشن می‌شود
function updateOff() {
  var m = $(MAIN); if (!m) return;
  var n = true;
  try { n = !gtinGrid() || rows().length === 0; } catch (e) { n = false; }
  noRows = n;
  var off = n && !running && !autoBusy;
  m.classList.toggle('off', off);
  m.setAttribute('aria-disabled', off ? 'true' : 'false');
  m.setAttribute('data-ttac-tip', mainTip());
}
function setCnt(bad, total) {
  var c = document.querySelector('#' + FIX + ' .ttac-cnt'); if (!c) return;
  var t = String(total == null ? 0 : bad);
  if (c.textContent !== t) c.textContent = t;
  c.classList.toggle('warn', total != null && bad > 0);
}
function setProg(f) {
  var m = $(MAIN); if (!m) return;
  m.classList.remove('np');
  m.style.setProperty('--po', '1');
  m.style.setProperty('--p', String(Math.max(0, Math.min(1, f))));
}
function endProg() {
  var m = $(MAIN); if (!m) return;
  m.style.setProperty('--p', '1');
  setTimeout(function () {
    m.style.setProperty('--po', '0');
    setTimeout(function () {
      if (running || autoBusy) return;          // بررسی جدیدی شروع شده؛ دست نمی‌زنیم
      m.classList.add('np'); m.style.setProperty('--p', '0'); void m.offsetWidth; m.classList.remove('np');
    }, 350);
  }, 400);
}
function syncCounts() {
  if (!last) { setCnt(0, null); updateFixBtn(); return; }
  setCnt(last.filter(function (r) { return r.res.st === 'bad'; }).length, last.length);
  updateFixBtn();
}
function buildSeg() {
  var w = mk('div'); w.id = SEG;
  var m = mk('div', 'ttac-seg-b'); m.id = MAIN; m.setAttribute('role', 'button'); m.tabIndex = 0; m.setAttribute('data-ttac-tip', MAIN_TIP);
  m.innerHTML =
    '<span class="ttac-spin"></span><span class="ttac-lbl">استعلام TTAC</span>';
  var l = mk('div', 'ttac-seg-b ttac-seg-fix off'); l.id = FIX; l.setAttribute('role', 'button'); l.tabIndex = 0; l.setAttribute('aria-disabled', 'true'); l.setAttribute('data-ttac-tip', 'مغایرتی برای اصلاح وجود ندارد');
  l.innerHTML = '<span class="ttac-lbl">اصلاح همه</span><span class="ttac-cnt">0</span>';
  function bind(el, fn) {
    el.addEventListener('click', fn);
    el.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fn(); } });
  }
  bind(m, function () { if (m.classList.contains('off')) return; run(); }); bind(l, function () { if (l.classList.contains('off')) return; fixAll(l); });
  w.appendChild(m); w.appendChild(l);
  return w;
}
function findHost() {
  var g = gtinGrid(); if (!g) return null;
  var tb = g.querySelector('.dx-datagrid-header-panel .dx-toolbar');
  var h = tb && (tb.querySelector('.dx-toolbar-before') || tb.querySelector('.dx-toolbar-after'));
  return h || g.querySelector('.dx-toolbar-before');
}
// دکمه همیشه آخرین فرزند همان نوار ابزار است؛ ترتیب لود اسکریپت‌ها روی جایگاهش اثری ندارد
function ensure() {
  var all = document.querySelectorAll('#' + SEG);
  for (var k = 1; k < all.length; k++) all[k].remove();
  var host = findHost(); if (!host) return false;
  var w = all[0] || null;
  if (!w) { w = buildSeg(); syncCounts(); setBusy(running || autoBusy); lastOff = 0; }
  if (w.parentElement !== host || host.lastElementChild !== w) host.appendChild(w);
  return true;
}

/* ───────────── لیست نتایج ───────────── */
function counts(arr) {
  var o = { ok: 0, bad: 0, empty: 0, err: 0 };
  arr.forEach(function (r) { if (r.res.st === 'ok') o.ok++; else if (r.res.st === 'bad') o.bad++; else if (r.res.st === 'empty') o.empty++; else o.err++; });
  return o;
}
function pillCls(st) { return st === 'ok' ? 'p-ok' : st === 'bad' ? 'p-bad' : 'p-soft'; }
function updatePanel() {
  var d = $(PNL); if (!d) return;
  var view = last || [], busy = running || autoBusy;
  var sg = (onlyBad ? 'b' : 'a') + '|' + (busy ? 1 : 0) + '|' + view.map(function (r) { return r.it.key + ':' + r.res.st + r.res.kind; }).join(',');
  if (sg === panelSig) return;
  panelSig = sg;
  var c = counts(view);
  d.querySelector('.ttac-ps').textContent = view.length + ' ردیف' + (busy ? ' · در حال بررسی…' : '');
  d.querySelector('.ttac-stats').innerHTML =
    '<span class="ttac-st"><i></i>مطابق <b>' + c.ok + '</b></span>' +
    '<span class="ttac-st"><i class="b"></i>مغایرت <b>' + c.bad + '</b></span>' +
    (c.empty ? '<span class="ttac-st"><i class="s"></i>ناقص <b>' + c.empty + '</b></span>' : '') +
    (c.err ? '<span class="ttac-st"><i class="s"></i>خطا <b>' + c.err + '</b></span>' : '');
  var list = onlyBad ? view.filter(function (r) { return r.res.st !== 'ok'; }) : view;
  var pb = d.querySelector('.ttac-pb'), top = pb.scrollTop, n = 0;
  d.querySelector('tbody').innerHTML = list.map(function (r) {
    var isNew = !shown[r.it.key]; shown[r.it.key] = 1;
    var desc = r.res.st === 'ok' ? (r.res.nm ? esc(r.res.nm) : '') : esc(r.res.msg);
    n++;
    return '<tr' + (isNew ? ' class="rin"' : '') + '><td><span class="ttac-pill ' + pillCls(r.res.st) + '">' + esc(labelOf(r.res)) + '</span>' + (desc ? '<div class="ttac-d">' + desc + '</div>' : '') +
      '</td><td class="mono">' + esc(r.it.irc || '—') + '</td><td class="mono">' + esc(r.it.gtin || '—') + '</td></tr>';
  }).join('');
  var em = d.querySelector('.ttac-empty');
  em.hidden = n > 0; d.querySelector('table').hidden = n === 0;
  em.textContent = !view.length ? 'هنوز بررسی انجام نشده است.' : 'همه‌ی ردیف‌ها مطابق TTAC هستند.';
  pb.scrollTop = top;
}
function refreshPanel() { if ($(PNL)) updatePanel(); }
// لیست درست زیر دکمه‌ی ادغام‌شده باز می‌شود (نه گوشه‌ی صفحه)
function placePanel() {
  var d = $(PNL), a = $(SEG); if (!d || !a) return;
  var rc = a.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight;
  var w = Math.min(620, vw - 32);
  var left = Math.max(16, Math.min(vw - w - 16, rc.left + rc.width / 2 - w / 2));
  var top = rc.bottom + 8;
  d.style.left = left + 'px'; d.style.top = top + 'px';
  d.style.maxHeight = Math.max(220, Math.min(640, vh - top - 16)) + 'px';
  d.style.transformOrigin = Math.max(0, Math.min(w, rc.left + rc.width / 2 - left)) + 'px 0';
}
function closeP(immediate) {
  var p = $(PNL); if (!p) return;
  if (immediate) { p.remove(); return; }
  p.classList.add('closing'); p.classList.remove('show');
  setTimeout(function () { if (p.classList.contains('closing')) p.remove(); }, 260);
}
function onPanelClick(ev) {
  var b = ev.target && ev.target.closest ? ev.target.closest('[data-x]') : null; if (!b) return;
  var k = b.getAttribute('data-x'), d = $(PNL);
  if (k === 'c') closeP();
  else if (k === 'all' || k === 'bad') {
    onlyBad = (k === 'bad');
    d.querySelector('.ttac-flt').classList.toggle('bad', onlyBad);
    Array.prototype.forEach.call(d.querySelectorAll('.ttac-flt button'), function (x) { x.classList.toggle('on', x.getAttribute('data-x') === k); });
    shown = {}; panelSig = ''; updatePanel();
  }
}
function openList() {
  var p = $(PNL);
  if (p && !p.classList.contains('closing')) { closeP(); return; }
  if (p) p.remove();
  hideTip();
  var d = mk('div'); d.id = PNL; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'نتیجه‌ی بررسی TTAC');
  d.innerHTML =
    '<div class="ttac-ph"><div class="ttac-pt"><b>نتیجه‌ی بررسی TTAC</b><span class="ttac-ps"></span></div>' +
    '<div class="ttac-flt' + (onlyBad ? ' bad' : '') + '"><i class="ttac-ind"></i><button type="button" data-x="all" class="' + (onlyBad ? '' : 'on') + '">همه</button><button type="button" data-x="bad" class="' + (onlyBad ? 'on' : '') + '">مغایرت‌ها</button></div>' +
    '<button class="ttac-ib" type="button" data-x="c" data-ttac-tip="بستن"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
    '<div class="ttac-stats"></div>' +
    '<div class="ttac-pb"><table><thead><tr><th>وضعیت</th><th>IRC</th><th>GTIN</th></tr></thead><tbody></tbody></table><div class="ttac-empty" hidden></div></div>' +
    '<div class="ttac-pf">فقط ردیف‌های قابل مشاهده‌ی جدول بررسی می‌شوند.</div>';
  document.body.appendChild(d);
  placePanel();
  panelSig = ''; shown = {};
  updatePanel();
  d.addEventListener('click', onPanelClick);
  void d.offsetWidth;
  requestAnimationFrame(function () { d.classList.add('show'); });
}

/* ───────────── اجرای بررسی ───────────── */
function resetPage() {
  pageUrl = location.href; last = null; lastMap = {}; patched = {}; shown = {}; userStopped = false; panelSig = '';
  clearMarks(); closeP(true); setCnt(0, null);
}
function run() {
  if (dead) return;
  if (running) { cancel = true; return; }
  if (pendingRun) return;
  if (autoBusy) { pendingRun = true; cancel = true; setTimeout(function () { pendingRun = false; run(); }, 150); return; }
  if (fixing) { toast('چند لحظه صبر کنید؛ اصلاح در حال انجام است'); return; }
  if (location.href !== pageUrl) resetPage();
  var items = rows();
  if (!items.length) { last = []; lastMap = {}; syncCounts(); refreshPanel(); toast('ردیفی برای بررسی پیدا نشد'); return; }
  running = true; cancel = false; userStopped = false;
  last = []; lastMap = {};
  setBusy(true); setCnt(0, 0); setProg(0); closePop(null);
  items.forEach(function (it) { mark(it, { st: 'load' }); });
  var i = 0;
  (function step() {
    if (dead) return;
    if (cancel || i >= items.length) {
      if (cancel) { dropLoad(items, i); userStopped = true; }
      running = false; cancel = false;
      setBusy(false); endProg(); syncCounts(); refreshPanel();
      if (!userStopped) scheduleAuto();
      return;
    }
    var it = items[i];
    checkSafe(it).then(function (o) {
      record(it, o); mark(it, o);
      i++; syncCounts(); setProg(i / items.length); refreshPanel();
      return sleep(o.st === 'empty' ? 0 : CHECK_GAP).then(step);
    });
  })();
}
function scheduleAuto() {
  var n = Date.now();
  if (autoTimer) { if (n - autoSince > 2500) return; clearTimeout(autoTimer); } else autoSince = n;
  autoTimer = setTimeout(function () { autoTimer = 0; collectAuto(); }, 900);
}
// ردیف‌های جدید (اسکرول، صفحه‌بندی، افزودن) بدون کلیک بررسی می‌شوند
function collectAuto() {
  if (dead || userStopped) return;
  if (running || autoBusy || fixing || pendingRun) { scheduleAuto(); return; }
  if (location.href !== pageUrl) resetPage();
  var items = [];
  try { items = rows().filter(function (it) { return !lastMap[it.key]; }); } catch (e) { scheduleAuto(); return; }
  if (!items.length) return;
  autoBusy = true; cancel = false;
  setBusy(true); setProg(0);
  items.forEach(function (it) { mark(it, { st: 'load' }); });
  var i = 0;
  (function step() {
    if (dead) return;
    if (cancel || i >= items.length) {
      if (cancel) dropLoad(items, i);
      autoBusy = false; cancel = false;
      setBusy(false); endProg(); syncCounts(); refreshPanel();
      return;
    }
    var it = items[i];
    if (lastMap[it.key]) { i++; step(); return; }
    checkSafe(it).then(function (o) {
      record(it, o); mark(it, o);
      i++; syncCounts(); setProg(i / items.length); refreshPanel();
      return sleep(o.st === 'empty' ? 0 : CHECK_GAP).then(step);
    });
  })();
}

/* ───────────── راه‌اندازی ───────────── */
function quick() {
  if (dead) return;
  if ($(PNL)) placePanel();
  if (location.href !== pageUrl) resetPage();
  ensure();
  var n = Date.now();
  if (n - lastRe > 350) { lastRe = n; if (!fixing) reapply(); }
  if (n - lastOff > 300) { lastOff = n; updateOff(); updateFixBtn(); }
}
function schedQuick() {
  if (qRaf) return;
  qRaf = requestAnimationFrame(function () { qRaf = 0; try { quick(); } catch (e) { try { console.warn('[ttac]', e); } catch (_) {} } });
}
function onKey(e) { if (e.key === 'Escape' && !pop && $(PNL)) closeP(); }
function init() {
  try {
    var gi = (typeof GM_info !== 'undefined') ? GM_info : null;
    console.log('[ttac] تشخیص Tampermonkey → GM_xmlhttpRequest:', typeof GM_xmlhttpRequest, '| نام اسکریپت:', gi && gi.script && gi.script.name, '| grantها:', gi && gi.script && gi.script.grant, '| نسخه‌ی کد: 7.1-tm');
  } catch (e) {}
  addCss();
  // پاک‌سازی بقایای نسخه‌های قبلی (دکمه‌های شناور، دکمه‌ی قدیمی، کادرها)
  ['ttac-dock', 'ttac-split-wrap', 'ttac-gtin-check-btn', 'ttac-gtin-check-panel'].forEach(function (id) { var o = $(id); if (o) o.remove(); });
  clearMarks();
  ensure();
  pageUrl = location.href;
  document.addEventListener('mouseover', tipOver, true);
  document.addEventListener('mousedown', hideTip, true);
  window.addEventListener('scroll', hideTip, true);
  document.addEventListener('keydown', onKey, true);
  try {
    mo = new MutationObserver(function () { schedQuick(); scheduleAuto(); });
    mo.observe(document.body, { childList: true, subtree: true });
  } catch (e) {}
  safeIv = setInterval(schedQuick, 800);       // شبکه‌ی اطمینان: اگر نوار ابزار بازسازی شد، دکمه دوباره سر جای خودش می‌آید
  window.addEventListener('hashchange', schedQuick);
  window.addEventListener('resize', placePanel);
  window.addEventListener('scroll', placePanel, true);
  setTimeout(scheduleAuto, 2500);
  window.__ttacDebug = function () {
    var rs = rows();
    return { url: location.href, grid: !!gtinGrid(), rows: rs.length, checked: last ? last.length : 0, running: running, auto: autoBusy, fixing: fixing,
      fields: fieldMap, sample: rs[0] ? { code: rs[0].code, gtin: rs[0].gtin, irc: rs[0].irc } : null };
  };
  window.__ttacDebug.check = check;
}
window.__ttacStop = function () {
  dead = true;
  try { if (mo) mo.disconnect(); } catch (e) {}
  clearInterval(safeIv); clearTimeout(autoTimer); clearTimeout(tipTimer);
  document.removeEventListener('mouseover', tipOver, true);
  document.removeEventListener('mousedown', hideTip, true);
  window.removeEventListener('scroll', hideTip, true);
  document.removeEventListener('keydown', onKey, true);
  window.removeEventListener('hashchange', schedQuick);
  window.removeEventListener('resize', placePanel);
  window.removeEventListener('scroll', placePanel, true);
  try { closePop(null); } catch (e) {}
  try { document.querySelectorAll('#' + SEG + ',#' + PNL + ',.ttac-badge,.ttac-tip,.ttac-pop,.ttac-toast').forEach(function (e) { e.remove(); }); } catch (e) {}
  var c = $(CSS_ID); if (c) c.remove();
};
function boot() {
  try { init(); } catch (e) { try { console.warn('[ttac] init', e); } catch (_) {} }
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
})();
