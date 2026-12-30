// ==UserScript==
// @bound-url    http://45.132.172.161:3006/#/wm/asn/1405001911/show
// @name         ساخت خودکار سفارش فروش و انتقال تخفیف های ریالی
// @description  در صفحه درخواست ورود به انبار یک دکمه «ایجاد سفارش فروش» اضافه می‌کند که با اتصال مستقیم API سفارش بین‌شعبه‌ای را می‌سازد، اقلام را منتقل می‌کند و تخفیف ریالی هر ردیف ورود به انبار را روی ردیف متناظر سفارش اعمال و بررسی می‌کند.
// @match        http://45.132.172.161:3006/*
// @version      1.2.0
// @grant        none
// @run-at       document-start
// @changelog    اضافه شدن انیمیشن موشک کاغذی
// @changelog    1.0.16: افزودن انیمیشن موشک کاغذی؛ تعویض روزانهٔ انیمیشن (ساعت ۰۰:۰۰) با کامیون.
// @changelog    1.0.17: بازطراحی صحنهٔ موشک (آسمان و ابرهای حجم‌دار، ورود از چپ، چرخش، برق و رد جادویی) و حذف پرنده‌ها.
// @changelog    1.0.18: حرکت موشک بر پایهٔ فیزیک پرواز (اینرسی، حلقهٔ واقعی، خم‌شدن بال‌ها).
// @changelog    1.0.19: شیرجهٔ موشک به دل ابر و کشیده و پراکنده شدن بخار.
// @updateURL    https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/warehouse-sales-order.user.js
// @downloadURL  https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/warehouse-sales-order.user.js
// @changelog    1.0.11: بازیابی اسکریپت صحیح سفارش فروش در مسیر اصلی GitHub؛ حفظ منطق اجرایی نسخه ۱۲٫۱۷.
// ==/UserScript==

(function () {
  'use strict';

  /* ================= تنظیمات ================= */
  var PROC_UID = 'f1114f29-7150-4fdb-a926-406966105513';
  var TRANSFER_UID = '1995da98-b21a-4993-a6b1-94dce5f9e2f1';
  var PRICE_ID = 1402001;
  var VISITOR_ID = 212;
  var BTN_ID = 'oneClickSO_BTN';
  var IDLE_TEXT = 'ایجاد سفارش فروش';
  var FINAL_WORD = 'نهایی';                 // نام مرحله‌ای که در آن دکمه فعال می‌شود
  var ALLOW_WHEN_STAGE_UNKNOWN = false;     // اگر مرحله قابل تشخیص نبود: false = دکمه قفل می‌ماند
  var API_TIMEOUT = 20000;                  // اگر سرور بیشتر از این (میلی‌ثانیه) جواب نداد، منتظر نمی‌مانیم
  var RECHECK_MS = 8000;                    // هر چند میلی‌ثانیه مرحلهٔ صفحه دوباره بررسی شود
  var PAGE_SIZE = 100;                      // تعداد ردیف در هر درخواست؛ اگر بیشتر بود صفحهٔ بعد هم خوانده می‌شود
  var DISC_GAP_MS = 250;                    // فاصله بین ثبت دو تخفیف پشت‌سرهم (برای اینکه سرور فشار نخورد)
  var DISC_TRIES = 3;                       // تعداد تلاش برای ثبت هر ردیف
  var DISC_WAIT_MS = 30000;                 // حداکثر انتظار برای ظاهر شدن اقلام سفارش بعد از انتقال
  var DISC_VERIFY_ROUNDS = 2;               // حداکثر دفعات تصحیح خودکار بعد از بررسی نهایی
  var EPS = 0.5;                            // تلورانس مقایسهٔ مبلغ (ریال)
  var PENDING_PREFIX = 'ocso_disc_pending_'; // یادداشت سفارشی که تخفیف‌هایش ناقص مانده

  /* ================= استایل (فلت) ================= */
  var CSS = [
    ':root{--ocso-ink:#3c4043;--ocso-ink-h:#4f5356;--ocso-ink-a:#5f6265;--ocso-mint:#fff;--ocso-line:#dadce0;--ocso-txt:#3c4043;--ocso-mute:#5f6368;--ocso-ok:#137333;--ocso-err:#b3261e;--ocso-ease:cubic-bezier(.2,.8,.2,1);--ocso-spring:cubic-bezier(.2,.9,.3,1.3)}',
    '.ocso-wrap{display:inline-block;vertical-align:middle;margin:0 6px;line-height:1}',
    '.ocso-wrap[data-locked="1"]{cursor:not-allowed}',
    '.ocso-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;width:var(--ocso-size,32px);height:var(--ocso-size,32px);padding:0;margin:0;box-sizing:border-box;overflow:hidden;isolation:isolate;',
    'border:1px solid var(--ocso-ink);border-radius:8px;font-family:inherit;font-size:12px;font-weight:600;line-height:1;letter-spacing:normal;text-transform:none;white-space:nowrap;direction:rtl;cursor:pointer;user-select:none;',
    'color:#fff;background:var(--ocso-ink);box-shadow:0 1px 2px rgba(32,33,36,.2);',
    'transition:background-color .2s ease,border-color .2s ease,color .2s ease,box-shadow .22s ease,transform .15s ease;-webkit-tap-highlight-color:transparent}',
    '.ocso-btn:hover:not(:disabled){background:var(--ocso-ink-h);border-color:var(--ocso-ink-h);box-shadow:0 4px 12px rgba(32,33,36,.28)}',
    '.ocso-btn:active:not(:disabled){background:var(--ocso-ink-a);border-color:var(--ocso-ink-a);transform:scale(.96);box-shadow:0 1px 2px rgba(32,33,36,.2)}',
    '.ocso-btn:focus-visible{outline:2px solid #8ab4f8;outline-offset:2px}',
    '.ocso-btn:disabled{cursor:default;pointer-events:none}',
    '.ocso-label{position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap;border:0}',
    '.ocso-hint{display:none!important}',
    '.ocso-tr{position:relative;z-index:1;display:block;flex:none;width:var(--ocso-ico,22px);height:var(--ocso-ico,22px);pointer-events:none;color:inherit;transition:transform .3s var(--ocso-ease),color .2s ease}',
    '.ocso-tr svg{display:block;width:100%;height:100%;fill:currentColor;overflow:visible}',
    '.ocso-btn:hover:not(:disabled) .ocso-tr{transform:translateX(-2px)}',
    '.ocso-btn[data-state="loading"] .ocso-tr{animation:ocso-drive .9s ease-in-out infinite}',
    '.ocso-btn[data-state="locked"] .ocso-tr{opacity:.55}',
    '/* پر شدن داخل دکمه (از راست به چپ) */',
    '.ocso-btn::before{content:"";position:absolute;z-index:0;top:0;bottom:0;right:0;width:var(--p,0%);background:rgba(255,255,255,.2);opacity:0;pointer-events:none;transition:width .4s var(--ocso-ease),opacity .25s ease}',
    '.ocso-btn[data-state="loading"]::before{opacity:1}',
    '/* حالت‌ها */',
    '.ocso-btn[data-state="success"]{background:var(--ocso-ok);border-color:var(--ocso-ok);box-shadow:0 2px 8px rgba(19,115,51,.35);animation:ocso-bump .42s var(--ocso-ease)}',
    '.ocso-btn[data-state="error"]{background:var(--ocso-err);border-color:var(--ocso-err);box-shadow:0 2px 8px rgba(179,38,30,.3);animation:ocso-shake .42s ease}',
    '.ocso-btn[data-state="loading"]{box-shadow:0 1px 2px rgba(32,33,36,.2)}',
    '/* حالت قفل: روشن و آرام، با چیپ توضیحی */',
    '.ocso-btn[data-state="locked"]{color:var(--ocso-mute);background:#f8f9fa;border-color:var(--ocso-line);box-shadow:none}',
    '/* کارت‌های وسط صفحه (تأیید و نتیجه): پس‌زمینهٔ تیره و محو، هم‌زبان با کارت پیشرفت */',
    '.ocso-scrim{position:fixed;inset:0;z-index:99997;background:rgba(32,33,36,.4);opacity:0;transition:opacity .22s ease;pointer-events:none}',
    '.ocso-scrim.on{opacity:1}',
    '.ocso-ov{position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;direction:rtl;font-family:inherit}',
    '.ocso-ov.ocso-closing{pointer-events:none}',
    '.ocso-dlg,.ocso-notice{--c:#137333;position:relative;width:min(400px,100%);max-height:calc(100vh - 32px);overflow:auto;box-sizing:border-box;padding:26px 24px 20px;border-radius:22px;background:#fff;color:var(--ocso-txt);font-family:inherit;font-size:13px;line-height:1.9;text-align:center;box-shadow:0 32px 80px rgba(32,33,36,.42),0 2px 8px rgba(32,33,36,.14);animation:ocso-card-in .36s var(--ocso-ease) .06s backwards}',
    '.ocso-notice.ocso-bad{--c:#b3261e}',
    '.ocso-ov.ocso-closing .ocso-dlg,.ocso-ov.ocso-closing .ocso-notice{animation:ocso-card-out .2s ease forwards}',
    '/* نتیجه */',
    '.ocso-n-head{display:flex;flex-direction:column;align-items:center;gap:12px}',
    '.ocso-n-ico{flex:none;width:48px;height:48px;border-radius:50%;background:var(--c);color:#fff;display:flex;align-items:center;justify-content:center;animation:ocso-pop .42s var(--ocso-spring) both}',
    '.ocso-n-ico svg{width:23px;height:23px;display:block;fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round;stroke-linejoin:round;overflow:visible}',
    '.ocso-n-ico svg path{stroke-dasharray:40;animation:ocso-draw .4s .14s ease-out backwards}',
    '.ocso-n-title{font-weight:700;font-size:16.5px;line-height:1.6;color:var(--ocso-txt)}',
    '.ocso-n-x{position:absolute;top:12px;left:12px;width:30px;height:30px;margin:0;padding:0;border:0;border-radius:8px;background:transparent;color:#80868b;font-family:inherit;font-size:19px;line-height:1;cursor:pointer;transition:background-color .15s,color .15s,transform .12s}',
    '.ocso-n-x:hover{background:#f1f3f4;color:var(--ocso-txt)}',
    '.ocso-n-x:active{transform:scale(.9)}',
    '.ocso-n-msg{word-break:break-word;white-space:pre-line;margin:8px 0 0;font-size:12.5px;line-height:1.9;color:var(--ocso-mute);max-height:40vh;overflow:auto}',
    '.ocso-n-actions{display:flex;flex-wrap:wrap;justify-content:center;gap:10px;margin-top:18px}',
    '.ocso-n-link,.ocso-n-copy{display:inline-flex;align-items:center;height:38px;padding:0 18px;box-sizing:border-box;border-radius:11px;font-family:inherit;font-size:12.5px;font-weight:600;line-height:1;text-decoration:none;cursor:pointer;transition:background-color .15s,border-color .15s,color .15s,transform .12s}',
    '.ocso-n-link{border:1px solid var(--ocso-ink);background:var(--ocso-ink);color:#fff}',
    '.ocso-n-link:hover{background:var(--ocso-ink-h);border-color:var(--ocso-ink-h);color:#fff}',
    '.ocso-n-copy{border:1px solid var(--ocso-line);background:#fff;color:var(--ocso-txt)}',
    '.ocso-n-copy:hover{background:#f1f3f4;border-color:#bdc1c6}',
    '.ocso-n-link:active,.ocso-n-copy:active{transform:scale(.96)}',
    '/* تأیید */',
    '.ocso-d-head{display:flex;flex-direction:column;align-items:center;gap:12px}',
    '.ocso-d-ico{flex:none;width:52px;height:52px;border-radius:50%;background:#f1f3f4;color:var(--ocso-ink);display:flex;align-items:center;justify-content:center}',
    '.ocso-d-ico svg{width:26px;height:26px;display:block;fill:currentColor;overflow:visible}',
    '.ocso-d-title{font-size:16.5px;font-weight:700;line-height:1.6;color:var(--ocso-txt)}',
    '.ocso-d-sub{color:var(--ocso-mute);font-size:12.5px;line-height:1.9;margin-top:2px}',
    '.ocso-d-list{margin-top:18px;border:1px solid #e8eaed;border-radius:14px;overflow:hidden;text-align:right}',
    '.ocso-d-row{display:flex;align-items:baseline;justify-content:space-between;gap:16px;padding:10px 14px;background:#fff}',
    '.ocso-d-row+.ocso-d-row{border-top:1px solid #eef0f2}',
    '.ocso-d-k{flex:none;font-size:12px;color:#80868b}',
    '.ocso-d-v{min-width:0;font-weight:600;color:var(--ocso-txt);word-break:break-word;max-height:96px;overflow:auto;text-align:left}',
    '.ocso-d-warn{margin-top:12px;padding:10px 14px;border-radius:12px;background:#fef7e0;border:1px solid #fbd98a;color:#a15600;font-size:12.5px;line-height:1.8;text-align:right}',
    '.ocso-d-actions{display:flex;gap:10px;margin-top:22px}',
    '.ocso-d-btn{flex:1;height:42px;padding:0 14px;border-radius:12px;font-family:inherit;font-size:13.5px;font-weight:600;cursor:pointer;transition:background-color .15s,border-color .15s,box-shadow .18s,transform .12s}',
    '.ocso-d-btn:active{transform:scale(.97)}',
    '.ocso-d-ok{color:#fff;background:var(--ocso-ink);border:1px solid var(--ocso-ink);box-shadow:0 1px 2px rgba(32,33,36,.2)}',
    '.ocso-d-ok:hover{background:var(--ocso-ink-h);border-color:var(--ocso-ink-h);box-shadow:0 3px 10px rgba(32,33,36,.28)}',
    '.ocso-d-no{color:var(--ocso-txt);background:#fff;border:1px solid var(--ocso-line)}',
    '.ocso-d-no:hover{background:#f1f3f4;border-color:#bdc1c6}',
    '.ocso-d-alt{display:block;width:100%;margin:12px 0 0;padding:0;border:0;background:transparent;color:var(--ocso-mute);font-family:inherit;font-size:12px;line-height:1.6;text-decoration:underline;cursor:pointer;transition:color .15s}',
    '.ocso-d-alt:hover{color:var(--ocso-txt)}',
    '.ocso-d-btn:focus-visible{outline:2px solid #8ab4f8;outline-offset:2px}',
    '/* فقط آیکون: بدون کادر و پس‌زمینه */',
    '.ocso-btn,.ocso-btn:hover:not(:disabled),.ocso-btn:active:not(:disabled),.ocso-btn[data-state]{background:transparent!important;border:0!important;box-shadow:none!important}',
    '.ocso-btn::before{display:none!important}',
    '.ocso-btn{color:var(--ocso-ink)}',
    '.ocso-btn:hover:not(:disabled){color:#202124}',
    '.ocso-btn[data-state="locked"]{color:#9aa0a6}',
    '.ocso-btn[data-state="loading"]{color:var(--ocso-ink)}',
    '.ocso-btn[data-state="success"]{color:var(--ocso-ok)}',
    '.ocso-btn[data-state="error"]{color:var(--ocso-err)}',
    '.ocso-btn[data-state="locked"] .ocso-tr{opacity:1}',
    '/* بدون هیچ حرکتی؛ فقط حلقه‌ی گرد و شفاف هنگام هاور */',
    '.ocso-btn{border-radius:50%!important;transform:none!important}',
    '.ocso-btn,.ocso-btn *{animation:none!important}',
    '.ocso-btn .ocso-tr{transform:none!important}',
    '.ocso-btn:hover:not(:disabled){background:rgba(60,64,67,.1)!important}',
    '.ocso-btn:active:not(:disabled){background:rgba(60,64,67,.16)!important}',
    '.ocso-btn:focus-visible{outline:2px solid #8ab4f8;outline-offset:1px}',
    '/* تولتیپ روی آیکون */',
    '.ocso-tip{position:fixed;z-index:2147483647;padding:6px 11px;border-radius:6px;background:#202124;color:#fff;font-size:11.5px;line-height:1.8;font-family:inherit;',
    'direction:rtl;text-align:right;white-space:pre;pointer-events:none;opacity:0;transform:translateY(2px);',
    'transition:opacity .08s ease,transform .1s ease;box-shadow:0 3px 10px rgba(0,0,0,.25)}',
    '.ocso-tip.show{opacity:1;transform:none}',
    '/* صحنهٔ کامیون (نوار پیشرفت وسط صفحه) */',
    '.ocso-stage{position:fixed;inset:0;z-index:99998;display:flex;align-items:center;justify-content:center;direction:rtl;font-family:inherit;transition:opacity .16s ease}',
    '.ocso-stage.ocso-st-hidden{opacity:0;pointer-events:none}',
    '.ocso-st-card{position:relative;width:min(460px,calc(100vw - 28px));box-sizing:border-box;border-radius:22px;background:#fff;overflow:hidden;border:1px solid rgba(32,33,36,.06);box-shadow:0 24px 64px rgba(32,33,36,.3),0 2px 8px rgba(32,33,36,.12);animation:ocso-card-in .38s var(--ocso-ease) .06s backwards;will-change:transform,opacity}',
    '.ocso-st-scene{position:relative;line-height:0;background:#bfe3fb;border-bottom:1px solid #e6e9ed}',
    '.ocso-st-scene svg{display:block;width:100%;height:auto}',
    '.ocso-st-landscape{position:relative;width:100%;aspect-ratio:2/1;overflow:hidden;direction:ltr;isolation:isolate}',
    '.ocso-st-layer{position:absolute;inset:0;pointer-events:none}',
    '.ocso-st-strip{position:absolute;left:0;will-change:transform;pointer-events:none}',
    '.ocso-st-landscape svg{max-width:none;display:block}',
    '.ocso-stage{--sky1:#3f9be8;--sky2:#6fbcf3;--sky3:#b0e1fb;--sky4:#fdf1d6;--haze:#f4f9ff;--wash:transparent}',
    '.ocso-stage[data-light="evening"]{--sky1:#797eae;--sky2:#d99b9a;--sky3:#ffc18c;--sky4:#ffe2b7;--haze:#efd0bd;--wash:rgba(134,67,61,.19)}',
    '.ocso-stage[data-light="night"]{--sky1:#101831;--sky2:#1d3054;--sky3:#34496e;--sky4:#566984;--haze:#465974;--wash:rgba(9,22,54,.63)}',
    '.ocso-night-sky{display:none}',
    '.ocso-stage[data-light="night"] .ocso-night-sky{display:inline}',
    '.ocso-stage[data-light="night"] .ocso-sun,.ocso-stage[data-light="night"] .ocso-warm{display:none}',
    '.ocso-stage[data-light="evening"] .ocso-sun{transform:translate(-50px,30px)}',
    '.ocso-stage[data-light="night"] #ocsoTCloud{opacity:.26}',
    '.ocso-stage[data-light="night"] #ocsoTMid path[fill="#fff8d8"],.ocso-stage[data-light="night"] #ocsoTCty path[fill="#fff8d8"]{fill:#fff0a3}',
    '.ocso-stage[data-light="night"] .ocso-truck-shade{opacity:.18}',
    '.ocso-st-info{padding:16px 22px 16px}',
    '.ocso-st-row{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:0 0 10px;font-size:13px;line-height:1.8;color:var(--ocso-mute);font-weight:600}',
    '.ocso-st-txt{flex:1;min-width:0}',
    '.ocso-st-pct{flex:none;direction:ltr;font-variant-numeric:tabular-nums;font-weight:700;color:var(--ocso-txt)}',
    '.ocso-st-track{position:relative;height:8px;border-radius:999px;background:#e8eaed;overflow:hidden}',
    '.ocso-st-fill{position:absolute;top:0;bottom:0;left:0;right:auto;width:100%;transform-origin:left center;transform:scaleX(0);border-radius:999px;background:var(--ocso-ink);transition:background-color .3s ease}',
    '.ocso-stage[data-st="ok"] .ocso-st-fill{background:var(--ocso-ok)}',
    '.ocso-stage[data-st="err"] .ocso-st-fill{background:var(--ocso-err)}',
    '.ocso-st-hint{margin-top:12px;font-size:11.5px;line-height:1.7;color:#80868b}',
    '.ocso-st-badge{position:absolute;top:16px;left:50%;width:46px;height:46px;margin-left:-23px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff;background:var(--ocso-ok);box-shadow:0 4px 14px rgba(19,115,51,.35);opacity:0;transform:scale(.3);pointer-events:none}',
    '.ocso-stage[data-st="err"] .ocso-st-badge{background:var(--ocso-err);box-shadow:0 4px 14px rgba(179,38,30,.32)}',
    '.ocso-stage[data-st="ok"] .ocso-st-badge,.ocso-stage[data-st="err"] .ocso-st-badge{animation:ocso-pop .32s var(--ocso-ease) forwards}',
    '.ocso-st-badge svg{width:23px;height:23px;display:block;fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}',
    '.ocso-stage[data-st="err"] .ocso-st-card{animation:ocso-shake .45s ease}',
    '.ocso-stage.ocso-st-away .ocso-st-card{animation:ocso-card-out .24s ease forwards}',
    '@media (prefers-reduced-motion:reduce){.ocso-stage,.ocso-stage *{transition-duration:.01ms!important}}',
    '@keyframes ocso-card-in{from{opacity:0;transform:translateY(12px) scale(.95)}to{opacity:1;transform:none}}',
    '@keyframes ocso-card-out{to{opacity:0;transform:translateY(-6px) scale(.97)}}',
    '@keyframes ocso-fade{from{opacity:0}to{opacity:1}}',
    '@keyframes ocso-fade-out{to{opacity:0}}',
    '@keyframes ocso-drop{from{opacity:0;transform:translateY(-8px) scale(.97)}to{opacity:1;transform:none}}',
    '@keyframes ocso-lift{to{opacity:0;transform:translateY(-6px)}}',
    '@keyframes ocso-dlg{from{opacity:0;transform:translateY(10px) scale(.96)}to{opacity:1;transform:none}}',
    '@keyframes ocso-dlg-out{to{opacity:0;transform:translateY(6px) scale(.98)}}',
    '@keyframes ocso-spin{to{transform:rotate(360deg)}}',
    '@keyframes ocso-draw{from{stroke-dashoffset:40}}',
    '@keyframes ocso-pop{0%{opacity:0;transform:scale(.85)}100%{opacity:1;transform:scale(1)}}',
    '@keyframes ocso-bump{0%{transform:scale(1)}45%{transform:scale(1.05)}100%{transform:scale(1)}}',
    '@keyframes ocso-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-4px)}40%{transform:translateX(4px)}60%{transform:translateX(-3px)}80%{transform:translateX(2px)}}',
    '@keyframes ocso-drive{0%,100%{transform:translateX(2px)}50%{transform:translateX(-3px)}}',
    '@media (prefers-reduced-motion:reduce){.ocso-tip,.ocso-btn,.ocso-btn::before,.ocso-btn *,.ocso-hint,.ocso-label,.ocso-notice,.ocso-notice *,.ocso-ov,.ocso-dlg,.ocso-dlg *{animation-duration:.01ms!important;transition-duration:.01ms!important}}'
  ].join('');

  var ICO = {
    ok: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>'
  };

  function injectStyle() {
    if (document.getElementById('ocso-style')) return;
    var s = document.createElement('style');
    s.id = 'ocso-style';
    s.textContent = CSS;
    (document.head || document.documentElement).appendChild(s);
  }

  /* ================= لایه API ================= */
  function apiBase() {
    try {
      if (window.configFile && window.configFile.API_URL) return window.configFile.API_URL.replace(/\/$/, '') + '/v2';
    } catch (e) {}
    return location.origin.replace(':3006', ':8086') + '/v2';
  }
  function clientKey() {
    try {
      var v = localStorage.getItem('USER_ID');
      if (v == null) return '514';
      try { return String(JSON.parse(v)); } catch (e) { return String(v); }
    } catch (e) { return '514'; }
  }
  function token() {
    try { return JSON.parse(localStorage.getItem('USER_TOKEN') || 'null'); }
    catch (e) { return null; }
  }
  function headers() {
    return { 'Authorization': 'Bearer ' + token(), 'Content-Type': 'application/json' };
  }
  function serverError(msg) {
    var e = new Error(msg);
    e.ocsoServer = true; // یعنی سرور صریحاً رد کرده، پس چیزی ساخته نشده
    return e;
  }
  function netError() {
    var off = false;
    try { off = navigator.onLine === false; } catch (e) {}
    return new Error(off ? 'اتصال به اینترنت برقرار نیست' : 'ارتباط با سرور برقرار نشد؛ لطفاً اتصال اینترنت یا VPN را بررسی کنید');
  }
  function badBody(status) {
    if (status >= 500) return 'سرور با خطا مواجه شد؛ لطفاً کمی بعد دوباره تلاش کنید';
    if (status === 429) return 'تعداد درخواست‌ها بیش از حد مجاز بود؛ لطفاً کمی صبر کنید';
    if (status === 404) return 'آدرس درخواستی در سرور یافت نشد';
    if (status >= 400) return 'سرور درخواست را نپذیرفت';
    return 'پاسخ سرور قابل خواندن نبود';
  }
  function authError(status) {
    var e = serverError(status === 401 ? 'نشست کاربری منقضی شده است؛ لطفاً صفحه را بازآوری کنید یا دوباره وارد شوید' : 'کاربر جاری به این بخش دسترسی ندارد');
    e.ocsoAuth = true; // خطای ورود/دسترسی: تکرار فایده‌ای ندارد
    return e;
  }
  async function req(url, opts) {
    var ctl = null;
    try { ctl = new AbortController(); } catch (e0) {}
    var timedOut = false;
    var t = setTimeout(function () { timedOut = true; if (ctl) ctl.abort(); }, API_TIMEOUT);
    try {
      if (ctl) opts.signal = ctl.signal;
      var r = await fetch(url, opts);
      var txt = await r.text();
      return { status: r.status, text: txt };
    } catch (e) {
      throw timedOut ? new Error('سرور پاسخ نداد؛ لطفاً کمی بعد دوباره تلاش کنید') : netError();
    } finally { clearTimeout(t); }
  }
  async function apiGet(path) {
    var res = await req(apiBase() + path + (path.indexOf('?') >= 0 ? '&' : '?') + 'clientCacheKey=' + encodeURIComponent(clientKey()), { headers: headers() });
    if (res.status === 401 || res.status === 403) throw authError(res.status);
    var j;
    try { j = JSON.parse(res.text); } catch (e) { throw new Error(badBody(res.status)); }
    if (j && j.status === false) {
      throw serverError(j.userMessage ? String(j.userMessage).replace(/\\n/g, ' ') : 'سرور درخواست را نپذیرفت');
    }
    return j;
  }
  async function apiPost(path, body) {
    var res = await req(apiBase() + path + (path.indexOf('?') >= 0 ? '&' : '?') + 'clientCacheKey=' + encodeURIComponent(clientKey()), { method: 'POST', headers: headers(), body: JSON.stringify(body) });
    if (res.status === 401 || res.status === 403) throw authError(res.status);
    var j;
    try { j = JSON.parse(res.text); } catch (e) { throw new Error(badBody(res.status)); }
    if (!j || j.status === false) {
      var msg = (j && j.userMessage) ? String(j.userMessage).replace(/\\n/g, ' ') : 'سرور ذخیره‌سازی را نپذیرفت';
      throw serverError(msg);
    }
    return j;
  }
  function asnIdFromHash() {
    var m = location.hash.match(/#\/wm\/asn\/(\d+)\/show/);
    return m ? m[1] : null;
  }
  function orderUrl(id) {
    return location.origin + '/#/wm/salesorders/' + encodeURIComponent(String(id));
  }
  function ordersListUrl() {
    return location.origin + '/#/wm/salesorders?filter=[]';
  }

  /* ================= اعلان نتیجه (وسط صفحه) ================= */
  var notice = null;
  var noticeTimer = null;

  // پوشش تیرهٔ پشت کارت‌های وسط صفحه: یک لایهٔ ساده و مشترک (بدون blur تا فریم نیفتد)؛
  // تا وقتی حتی یک کارت باز است می‌ماند و بین جابه‌جایی کارت‌ها چشمک نمی‌زند
  var scrimEl = null, scrimRefs = 0, scrimTimer = null;
  function scrimShow() {
    scrimRefs++;
    clearTimeout(scrimTimer);
    if (!scrimEl) {
      scrimEl = document.createElement('div');
      scrimEl.className = 'ocso-scrim';
      document.body.appendChild(scrimEl);
      void scrimEl.offsetWidth;
    }
    scrimEl.classList.add('on');
  }
  function scrimHide() {
    scrimRefs = Math.max(0, scrimRefs - 1);
    if (scrimRefs > 0 || !scrimEl) return;
    var el = scrimEl;
    el.classList.remove('on');
    clearTimeout(scrimTimer);
    scrimTimer = setTimeout(function () {
      if (scrimRefs === 0 && scrimEl === el) { if (el.parentNode) el.parentNode.removeChild(el); scrimEl = null; }
    }, 300);
  }

  function removeNotice(n) { if (n && n.parentNode) { n.parentNode.removeChild(n); scrimHide(); } }
  function closeNotice(now) {
    clearTimeout(noticeTimer);
    document.removeEventListener('keydown', noticeKey, true);
    var n = notice;
    notice = null;
    if (!n) return;
    if (now) { removeNotice(n); return; }
    n.classList.add('ocso-closing');
    setTimeout(function () { removeNotice(n); }, 200);
  }
  function noticeKey(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); closeNotice(false); } }
  function startNoticeTimer(ms) {
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(function () { closeNotice(false); }, ms);
  }

  // toast(پیام، موفق؟، {title, copyText, link, linkText, long})
  // اگر صحنهٔ کامیون باز باشد، اول آن تمام می‌شود (ترمز، تیک یا علامت خطا) و بعد اعلان نتیجه نشان داده می‌شود
  function toast(msg, ok, opts) {
    if (ST) { stageFinish(ok !== false, function () { toastNow(msg, ok, opts); }); return; }
    toastNow(msg, ok, opts);
  }
  function toastNow(msg, ok, opts) {
    opts = opts || {};
    injectStyle();
    closeNotice(true);

    var good = ok !== false;
    var el = document.createElement('div');
    el.className = 'ocso-notice' + (good ? '' : ' ocso-bad');
    el.setAttribute('role', good ? 'status' : 'alert');

    var head = document.createElement('div');
    head.className = 'ocso-n-head';
    var nico = document.createElement('span');
    nico.className = 'ocso-n-ico';
    nico.setAttribute('aria-hidden', 'true');
    nico.innerHTML = good ? ICO.ok : '<svg viewBox="0 0 24 24"><path d="M12 6.5v7M12 17.5h.01"/></svg>';
    var title = document.createElement('div');
    title.className = 'ocso-n-title';
    title.textContent = opts.title || (good ? 'عملیات انجام شد' : 'خطا در انجام عملیات');
    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'ocso-n-x';
    x.setAttribute('aria-label', 'بستن');
    x.textContent = '×';
    x.addEventListener('click', function () { closeNotice(false); });
    head.appendChild(nico);
    head.appendChild(title);
    head.appendChild(x);

    var text = document.createElement('div');
    text.className = 'ocso-n-msg';
    text.textContent = msg;

    el.appendChild(head);
    el.appendChild(text);

    var acts = null;
    function actions() {
      if (!acts) { acts = document.createElement('div'); acts.className = 'ocso-n-actions'; el.appendChild(acts); }
      return acts;
    }
    if (opts.link) {
      var a = document.createElement('a');
      a.className = 'ocso-n-link';
      a.href = opts.link;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = opts.linkText || 'باز کردن';
      actions().appendChild(a);
    }
    if (opts.copyText) {
      var cp = document.createElement('button');
      cp.type = 'button';
      cp.className = 'ocso-n-copy';
      cp.textContent = opts.copyLabel || 'کپی شماره سفارش';
      cp.addEventListener('click', function () {
        var done = function () { cp.textContent = 'کپی شد'; };
        try {
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(String(opts.copyText)).then(done, done);
          } else {
            var ta = document.createElement('textarea');
            ta.value = String(opts.copyText);
            ta.style.cssText = 'position:fixed;opacity:0;';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            done();
          }
        } catch (e) {}
      });
      actions().appendChild(cp);
    }

    var ms = opts.long ? 16000 : (good ? 8000 : 10000);
    el.addEventListener('mouseenter', function () { clearTimeout(noticeTimer); });
    el.addEventListener('mouseleave', function () { startNoticeTimer(ms); });

    // کارت وسط صفحه روی پس‌زمینهٔ تیره؛ کلیک بیرون کارت یا Esc آن را می‌بندد
    var ov = document.createElement('div');
    ov.className = 'ocso-ov';
    ov.appendChild(el);
    ov.addEventListener('mousedown', function (ev) { if (ev.target === ov) closeNotice(false); });
    document.addEventListener('keydown', noticeKey, true);
    document.body.appendChild(ov);
    scrimShow();
    notice = ov;
    startNoticeTimer(ms);
  }


  /* ================= تولتیپ روی آیکون ================= */
  var tipEl = null, tipTimer = null, tipOn = false;
  function tipFor(b) {
    // فعال: فقط نام کار؛ قفل: همراه با توضیح فعال‌شدن
    if (b.getAttribute('data-state') === 'locked') return { t: 'ایجاد سفارش فروش؛ پس از «نهایی» شدن ورود به انبار فعال می‌شود', d: '' };
    var pend = null;
    try { pend = getPending(asnIdFromHash()); } catch (e) {}
    if (pend) return { t: 'اعمال مجدد تخفیف‌های سفارش ' + pend, d: 'سفارش جدید ایجاد نمی‌شود' };
    return { t: 'ایجاد سفارش فروش برای اقلام این ورود به انبار', d: '' };
  }
  function hideTip() {
    clearTimeout(tipTimer);
    tipOn = false;
    if (tipEl) tipEl.classList.remove('show');
  }
  function renderTip() {
    var b = document.getElementById(BTN_ID);
    if (!b || !tipOn || !tipEl) return;
    var st = b.getAttribute('data-state');
    if ((st !== 'idle' && st !== 'locked') || running || notice) { hideTip(); return; }
    var tp = tipFor(b);
    tipEl.textContent = tp.t + (tp.d ? '\n' + tp.d : '');
    var rc = b.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    var left = Math.max(6, Math.min(window.innerWidth - w - 6, rc.left + rc.width / 2 - w / 2));
    var top = rc.bottom + 8;
    if (top + h > window.innerHeight - 4) top = Math.max(4, rc.top - h - 8);
    tipEl.style.left = left + 'px';
    tipEl.style.top = top + 'px';
  }
  function showTip() {
    var b = document.getElementById(BTN_ID);
    if (!b || tipOn || !document.body) return;
    var st = b.getAttribute('data-state');
    if ((st !== 'idle' && st !== 'locked') || running || notice) return;
    injectStyle();
    if (!tipEl || !tipEl.parentNode) {
      tipEl = document.createElement('div');
      tipEl.className = 'ocso-tip';
      tipEl.setAttribute('role', 'tooltip');
      document.body.appendChild(tipEl);
    }
    tipOn = true;
    renderTip();
    void tipEl.offsetWidth;
    tipEl.classList.add('show');
  }
  function scheduleTip(ms) { clearTimeout(tipTimer); tipTimer = setTimeout(showTip, ms); }
  window.addEventListener('scroll', hideTip, true);
  window.addEventListener('resize', hideTip);

  /* ================= پنجرهٔ تأیید ================= */
  function confirmDialog(info) {
    injectStyle();
    return new Promise(function (resolve) {
      var ov = document.createElement('div');
      ov.className = 'ocso-ov';
      ov.setAttribute('role', 'dialog');
      ov.setAttribute('aria-modal', 'true');
      var card = document.createElement('div');
      card.className = 'ocso-dlg';

      var dhead = document.createElement('div');
      dhead.className = 'ocso-d-head';
      var dico = document.createElement('span');
      dico.className = 'ocso-d-ico';
      dico.setAttribute('aria-hidden', 'true');
      var trIco = document.querySelector('#' + BTN_ID + ' .ocso-tr');
      if (trIco) dico.innerHTML = trIco.innerHTML; else dico.style.display = 'none';
      dhead.appendChild(dico);
      var dtxt = document.createElement('div');
      var h = document.createElement('div');
      h.className = 'ocso-d-title';
      h.textContent = info.title || 'ایجاد سفارش فروش';
      var sub = document.createElement('div');
      sub.className = 'ocso-d-sub';
      sub.textContent = info.sub || 'با تأیید شما، سفارش فروش ایجاد می‌شود، اقلام این ورود به انبار به آن منتقل می‌گردد و تخفیف هر ردیف بر ردیف متناظر آن اعمال می‌شود. لطفاً تا پایان عملیات، این صفحه را نبندید.';
      dtxt.appendChild(h);
      dtxt.appendChild(sub);
      dhead.appendChild(dtxt);
      card.appendChild(dhead);

      var list = null;
      function row(k, v) {
        if (!list) { list = document.createElement('div'); list.className = 'ocso-d-list'; card.appendChild(list); }
        var r = document.createElement('div');
        r.className = 'ocso-d-row';
        var kk = document.createElement('div');
        kk.className = 'ocso-d-k';
        kk.textContent = k;
        var vv = document.createElement('div');
        vv.className = 'ocso-d-v';
        vv.textContent = v;
        r.appendChild(kk);
        r.appendChild(vv);
        list.appendChild(r);
      }
      if (info.orderId) row('شمارهٔ سفارش', fa(info.orderId));
      if (info.branch) row('انبار مقصد', info.branch);
      if (info.desc) row('شرح ورود به انبار', info.desc);
      if (info.disc) row('ردیف‌های دارای تخفیف', info.disc);
      if (info.approx) {
        var w = document.createElement('div');
        w.className = 'ocso-d-warn';
        w.textContent = 'نام حساب دقیقاً با نام شعبه مطابقت نداشت و نزدیک‌ترین گزینه انتخاب شد. لطفاً پیش از ادامه، صحت آن را بررسی کنید.';
        card.appendChild(w);
      }

      var acts = document.createElement('div');
      acts.className = 'ocso-d-actions';
      var yes = document.createElement('button');
      yes.type = 'button';
      yes.className = 'ocso-d-btn ocso-d-ok';
      yes.textContent = info.yes || 'تأیید';
      var no = document.createElement('button');
      no.type = 'button';
      no.className = 'ocso-d-btn ocso-d-no';
      no.textContent = 'انصراف';
      acts.appendChild(yes);
      acts.appendChild(no);
      card.appendChild(acts);
      var alt = null;
      if (info.alt) {
        alt = document.createElement('button');
        alt.type = 'button';
        alt.className = 'ocso-d-alt';
        alt.textContent = info.alt;
        card.appendChild(alt);
      }
      ov.appendChild(card);
      document.body.appendChild(ov);
      scrimShow();

      var closed = false;
      function close(val) {
        if (closed) return;
        closed = true;
        document.removeEventListener('keydown', onKey, true);
        ov.classList.add('ocso-closing');
        setTimeout(function () { if (ov.parentNode) ov.parentNode.removeChild(ov); }, 200);
        scrimHide();
        resolve(val);
      }
      function onKey(ev) { if (ev.key === 'Escape') { ev.stopPropagation(); close(false); } }
      document.addEventListener('keydown', onKey, true);
      yes.addEventListener('click', function () { close(true); });
      no.addEventListener('click', function () { close(false); });
      if (alt) alt.addEventListener('click', function () { close('alt'); });
      ov.addEventListener('mousedown', function (ev) { if (ev.target === ov) close(false); });
      setTimeout(function () { try { yes.focus(); } catch (e) {} }, 40);
    });
  }

  /* ================= تشخیص مرحله و اقلام ================= */
  var STATE_KEY_RE = /state|status|position|step|stage|phase/i;
  var lastAsn = null;
  function norm(t) { return String(t == null ? '' : t).replace(/\u064A/g, '\u06CC').replace(/\u0643/g, '\u06A9'); }

  // آیا مقدار متنیِ یکی از فیلدهای مرحله/وضعیت شامل «نهایی» است؟
  function stageOf(asn) {
    var found = {}, hasText = false, fin = false;
    for (var k in asn) {
      if (!STATE_KEY_RE.test(k)) continue;
      var v = asn[k];
      if (typeof v !== 'string' || !v.trim()) continue;
      hasText = true;
      found[k] = v;
      if (norm(v).indexOf(norm(FINAL_WORD)) >= 0) fin = true;
    }
    return { known: hasText, final: fin, found: found };
  }

  // شمارش اقلام: اول از خود پاسخ API، بعد از جدول داخل صفحه. اگر معلوم نبود null
  function itemsFromPayload(asn) {
    var best = null;
    for (var k in asn) {
      var v = asn[k];
      if (!Array.isArray(v)) continue;
      if (v.length > 0 && typeof v[0] === 'object') best = Math.max(best || 0, v.length);
      else if (v.length === 0 && best === null && /item|detail|line|row|goods|kala|product|اقلام/i.test(k)) best = 0;
    }
    return best;
  }
  function isOurs(el) { return !!(el && el.closest && el.closest('.ocso-wrap,.ocso-notice,.ocso-ov,.ocso-tip')); }
  function countRows(scope) {
    var table = scope.querySelector('table,[role="grid"],[role="table"]');
    if (!table) return null;
    var rows = table.querySelectorAll('tbody tr,[role="row"]');
    var n = 0;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      if (r.querySelector('th,[role="columnheader"]')) continue;
      var cells = r.querySelectorAll('td,[role="gridcell"],[role="cell"]');
      if (!cells.length) continue;
      var txt = norm(r.textContent || '');
      if (cells.length === 1 && (cells[0].colSpan > 1 || /موردی|داده|No rows|No data|خالی|یافت نشد/i.test(txt))) continue;
      n++;
    }
    return n;
  }
  function itemsFromDom() {
    var pats = [/اقلام ورود به انبار/, /اقلام/];
    for (var p = 0; p < pats.length; p++) {
      var w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
      var node;
      while ((node = w.nextNode())) {
        if (!pats[p].test(norm(node.nodeValue || ''))) continue;
        var el = node.parentElement;
        if (!el || isOurs(el)) continue;
        if (p === 1 && el.closest('nav,aside,header,#header,[role="navigation"],[role="menu"],[role="tab"]')) continue;
        var anc = el;
        for (var up = 0; up < 6 && anc; up++, anc = anc.parentElement) {
          var n = countRows(anc);
          if (n !== null) return n;
        }
      }
    }
    return null;
  }
  function countItems(asn) {
    var n = itemsFromPayload(asn);
    if (n !== null) return n;
    try { return itemsFromDom(); } catch (e) { return null; }
  }

  // اطلاعات تشخیصی برای وقتی که تشخیص مرحله/اقلام درست کار نکند
  function buildDiag() {
    var asn = lastAsn || {};
    var d = { stageText: stageOf(asn).found, stageNonText: {}, arrays: {}, keys: Object.keys(asn).slice(0, 120), itemsPayload: itemsFromPayload(asn), itemsDom: null };
    for (var k in asn) {
      if (STATE_KEY_RE.test(k) && typeof asn[k] !== 'string') d.stageNonText[k] = asn[k];
      if (Array.isArray(asn[k])) d.arrays[k] = asn[k].length;
    }
    try { d.itemsDom = itemsFromDom(); } catch (e) { d.itemsDom = 'error'; }
    return JSON.stringify(d, null, 1);
  }

  /* ================= فعال/قفل بودن دکمه بر اساس مرحله ================= */
  var INITIAL_ELIG = { ready: false, ok: false, hint: 'در حال بررسی…', title: 'در حال بررسی', tipT: 'در حال بررسی مرحله…', tipD: '', reason: 'مرحلهٔ این ورود به انبار در حال بررسی است؛ لطفاً چند لحظه صبر کنید.' };
  var elig = INITIAL_ELIG;
  var eligId = null;
  var eligSeq = 0;
  function currentElig() { return (eligId === asnIdFromHash()) ? elig : INITIAL_ELIG; }

  function applyEligibility(b) {
    if (!b || running) return;
    var cur = currentElig();
    var wrap = b.closest ? b.closest('.ocso-wrap') : null;
    if (cur.ok) {
      if (b.getAttribute('data-state') === 'locked') {
        b.disabled = false;
        setState(b, 'idle');
      }
      if (wrap) { wrap.removeAttribute('data-locked'); }
    } else {
      b.disabled = true;
      if (b.getAttribute('data-state') !== 'locked') setState(b, 'locked');
      var hintEl = b.querySelector('.ocso-hint');
      if (hintEl && hintEl.textContent !== (cur.hint || 'پس از نهایی شدن')) hintEl.textContent = cur.hint || 'پس از نهایی شدن';
      if (wrap) { wrap.setAttribute('data-locked', '1'); }
    }
    var tp = tipFor(b);
    b.setAttribute('aria-label', tp.t + (tp.d ? ' — ' + tp.d : ''));
    if (tipOn) renderTip();
  }
  async function refreshEligibility() {
    var b = document.getElementById(BTN_ID);
    var id = asnIdFromHash();
    if (!b || !id || running) return;
    var my = ++eligSeq;
    var next;
    try {
      var res = await apiGet('/wm/asn/' + id);
      var asn = res.data || {};
      lastAsn = asn;
      var st = stageOf(asn);
      if (st.known && st.final) next = { ready: true, ok: true, reason: '' };
      else if (!st.known && ALLOW_WHEN_STAGE_UNKNOWN) next = { ready: true, ok: true, reason: '' };
      else {
        var stVals = Object.keys(st.found).map(function (k) { return st.found[k]; }).join(' / ');
        next = {
          ready: true, ok: false, unknown: !st.known, hint: st.known ? 'پس از نهایی شدن' : 'مرحله نامشخص',
          title: st.known ? 'هنوز فعال نیست' : 'مرحلهٔ نامشخص',
          tipT: st.known ? 'پس از «' + FINAL_WORD + '» شدن فعال می‌شود' : 'مرحلهٔ نامشخص', tipD: '',
          reason: st.known
            ? 'این گزینه پس از رسیدن ورود به انبار به مرحلهٔ «' + FINAL_WORD + '» فعال می‌شود. مرحلهٔ فعلی: «' + stVals + '».'
            : 'مرحلهٔ این ورود به انبار قابل تشخیص نیست و به همین دلیل این گزینه قفل است. در صورت تکرار، لطفاً اطلاعات تشخیصی را کپی و ارسال کنید.'
        };
      }
    } catch (e) {
      next = {
        ready: false, ok: false, hint: 'خطا در بررسی', title: 'بررسی انجام نشد',
        tipT: 'بررسی مرحله انجام نشد', tipD: '',
        reason: 'بررسی مرحله انجام نشد: ' + (e && e.message ? String(e.message).replace(/[\s.،]+$/, '') : e) + '. این بررسی هر چند ثانیه دوباره تکرار می‌شود.'
      };
    }
    if (my !== eligSeq || asnIdFromHash() !== id) return; // پاسخ کهنه
    try { if (next.ready) localStorage.setItem('ocso_ok_' + id, next.ok ? '1' : '0'); } catch (e) {}
    elig = next;
    eligId = id;
    applyEligibility(document.getElementById(BTN_ID));
  }

  /* ================= وضعیت‌های دکمه + صحنهٔ کامیون (نوار پیشرفت) ================= */
  var lastStep = '';
  var ST = null;              // صحنهٔ فعال (null یعنی صحنه‌ای باز نیست)
  var STAGE_MIN_S = 5;        // پارک‌شدن در انبار هیچ‌وقت زودتر از این زمان (ثانیه) نیست

  function setState(btn, state) {
    btn.setAttribute('data-state', state);
    if (state === 'loading') openProg();
    else if (state === 'idle' && ST && !ST.finishing) stageKill();
  }

  function reducedMotion() {
    try { return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) { return false; }
  }

  // ثابت‌های صحنه (مختصات viewBox ‏480×240؛ خط تماس چرخ‌ها با جاده y=212)
  var ST_GY = 212;          // خط تماس چرخ‌ها
  var ST_TS = 0.72;         // مقیاس کامیون
  var ST_G0 = 300;          // سرعت جاده در حرکت عادی (واحد صحنه بر ثانیه)
  var ST_X0 = 30;           // جای عقب کامیون هنگام حرکت
  var ST_BX = 232;          // لبهٔ چپ دهانهٔ انبار وقتی کاملاً رسیده
  var ST_BOFF0 = 262;       // فاصلهٔ شروع انبار (بیرون از کادر، سمت راست)
  var ST_TXD = 222;         // مسافتی که کامیون داخل انبار می‌رود
  var ST_PAUSE = 0.2;       // مکث کوتاه جلوی ورودی (ثانیه)
  var ST_ENT = 2.0;         // مدت ورود به انبار (ثانیه)
  var stageDestName = '';   // نام انبار مقصد (روی تابلو)

  // پهنای هر لایه (واحد صحنه). هر چه لایه عریض‌تر باشد، تکرار محیط دیرتر و کمتر به چشم می‌آید
  var ST_W = { cloud: 1440, mnt: 1920, far: 960, hill: 1920, cty: 1200, mid: 1440, tree: 1440, side: 2880, road: 1440 };

  // نقاشی صحنه (SVG): جادهٔ روز با منظرهٔ چندلایهٔ بدون تکرار نزدیک، نور خورشید از بالا سمت راست، کامیون باری و انبار مقصد با تابلو
  function stageSvg() {
    var i, j, k, x, s = '';
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }
    function rr(a, b) { return a + rnd() * (b - a); }
    function ri(a, b) { return a + Math.floor(rnd() * (b - a + 1)); }
    function pick(a) { return a[Math.floor(rnd() * a.length)]; }
    function f1(n) { return String(Math.round(n * 10) / 10); }
    function nv(v) { return typeof v === 'number' ? f1(v) : v; }
    function rc(x, y, w, h, f, extra) { return '<rect x="' + nv(x) + '" y="' + nv(y) + '" width="' + nv(w) + '" height="' + nv(h) + '" fill="' + f + '"' + (extra || '') + '/>'; }
    function ci(cx, cy, r, f, extra) { return '<circle cx="' + nv(cx) + '" cy="' + nv(cy) + '" r="' + nv(r) + '" fill="' + f + '"' + (extra || '') + '/>'; }
    function ell(cx, cy, rx, ry, f, extra) { return '<ellipse cx="' + nv(cx) + '" cy="' + nv(cy) + '" rx="' + nv(rx) + '" ry="' + nv(ry) + '" fill="' + f + '"' + (extra || '') + '/>'; }
    // شبکهٔ پنجره‌ها در یک المان؛ بعضی پنجره‌ها بازتاب نور خورشید دارند
    function grid(x0, y0, cols, rows, cw, ch, gx, gy, col, op, glint) {
      var d = '', g = '', r, c, cell;
      for (r = 0; r < rows; r++) for (c = 0; c < cols; c++) {
        cell = 'M' + f1(x0 + c * (cw + gx)) + ' ' + f1(y0 + r * (ch + gy)) + 'h' + cw + 'v' + ch + 'h-' + cw + 'z';
        if (glint && rnd() < glint) g += cell; else d += cell;
      }
      return (d ? '<path d="' + d + '" fill="' + col + '"' + (op ? ' opacity="' + op + '"' : '') + '/>' : '') + (g ? '<path d="' + g + '" fill="#fff8d8" opacity=".9"/>' : '');
    }

    // ---------- ابرها (بالا روشن و گرم سمت خورشید، زیر خاکستری‌آبی) ----------
    function cloud(cx, cy, sc) {
      return '<g transform="translate(' + f1(cx) + ' ' + f1(cy) + ') scale(' + sc.toFixed(2) + ')"><ellipse cx="0" cy="5" rx="30" ry="6" fill="#c9dcee"/><ellipse cx="0" cy="1" rx="28" ry="7.5" fill="#f3f8fc"/><ellipse cx="12" cy="-6" rx="15" ry="9" fill="#fbfdff"/><ellipse cx="-11" cy="-4" rx="12" ry="7.5" fill="#f3f8fc"/><ellipse cx="16" cy="-9" rx="8" ry="4.4" fill="#fff6dc" opacity=".9"/></g>';
    }
    var clouds = '';
    for (i = 0; i < 9; i++) clouds += cloud(i * 160 + rr(10, 120), rr(12, 66), rr(0.55, 1.25));

    // ---------- کوه‌های دور (دوسوی روشن و سایه، قلهٔ برفی) ----------
    var mW = ST_W.mnt, rid = [[0, 140]], mnt = '', mx = 0, vy0 = 140;
    while (mx < mW - 110) {
      mx += ri(24, 52); rid.push([mx, ri(84, 124), 1]);
      mx += ri(24, 52); rid.push([mx, ri(136, 150)]);
    }
    rid.push([mW, vy0]);
    var md = 'M0 175';
    for (i = 0; i < rid.length; i++) md += 'L' + rid[i][0] + ' ' + rid[i][1];
    mnt += '<path d="' + md + 'L' + mW + ' 175Z" fill="#c9deef"/>';
    for (i = 1; i < rid.length - 1; i++) if (rid[i][2]) {
      var pk = rid[i], vl = rid[i - 1];
      mnt += '<path d="M' + pk[0] + ' ' + pk[1] + 'L' + vl[0] + ' ' + vl[1] + 'V175H' + pk[0] + 'Z" fill="#a9c6df" opacity=".5"/>';
      if (pk[1] < 108) mnt += '<path d="M' + pk[0] + ' ' + pk[1] + 'L' + (pk[0] - 9) + ' ' + (pk[1] + 13) + 'L' + (pk[0] - 3) + ' ' + (pk[1] + 10) + 'L' + (pk[0] + 1) + ' ' + (pk[1] + 16) + 'L' + (pk[0] + 6) + ' ' + (pk[1] + 9) + 'L' + (pk[0] + 10) + ' ' + (pk[1] + 12) + 'Z" fill="#fff" opacity=".85"/>';
    }

    // ---------- خط افق شهر دور (روشن و کم‌کنتراست) ----------
    var far = '', bw, bh, col;
    x = 0;
    while (x < ST_W.far - 44) {
      bw = ri(16, 40); bh = ri(14, 60); if (rnd() < 0.12) bh += ri(14, 26);
      col = pick(['#d8e6f2', '#d2e1ef', '#dfebf5', '#cbdbea']);
      far += rc(x, 150 - bh, bw, bh, col) + rc(x, 150 - bh, 3, bh, '#9db5cc', ' opacity=".28"') + rc(x + bw - 3, 150 - bh, 3, bh, '#fff', ' opacity=".4"');
      if (bh > 56 && rnd() < 0.5) far += rc(x + bw / 2 - 0.5, 150 - bh - 9, 1, 9, col);
      x += bw + ri(-3, 5);
    }

    // ---------- تپه‌ها (جمع چند موج بسته‌شده روی پهنای لایه؛ لبهٔ روشن سمت نور) ----------
    function hillPath(base, comps, colr) {
      var W = ST_W.hill, n = W / 16, d = 'M0 175', crest = '', xx, yy, c;
      for (j = 0; j <= n; j++) {
        xx = W * j / n; yy = base;
        for (c = 0; c < comps.length; c++) yy += comps[c][0] * Math.sin(2 * Math.PI * comps[c][1] * j / n + comps[c][2]);
        d += 'L' + f1(xx) + ' ' + f1(yy); crest += (j ? 'L' : 'M') + f1(xx) + ' ' + f1(yy);
      }
      return '<path d="' + d + 'L' + W + ' 175Z" fill="' + colr + '"/><path d="' + crest + '" fill="none" stroke="#f4ffe4" stroke-width="1.1" opacity=".5"/>';
    }
    var hills = hillPath(138, [[6, 7, 0.6], [3.5, 17, 2.2], [2, 31, 4.1]], '#cbe9bb');
    hills += hillPath(152, [[5, 9, 2.1], [3, 23, 1.1], [1.6, 41, 0.4]], '#afdc9d');

    // ---------- شهر نزدیک‌تر (برج‌ها، ساختمان‌های میان‌طبقه و دکل مخابرات) ----------
    var cty = '', cw0, ch0, pal, rf, B = 150, towerAt = Math.floor(ST_W.cty * rr(0.3, 0.6)), towerDone = false;
    x = 6;
    while (x < ST_W.cty - 60) {
      if (!towerDone && x >= towerAt) {
        towerDone = true;
        cty += '<path d="M' + (x + 3) + ' ' + B + 'L' + (x + 6) + ' 62L' + (x + 8) + ' 62L' + (x + 11) + ' ' + B + 'Z" fill="#cfdae6"/>' +
          '<path d="M' + (x + 7) + ' 62L' + (x + 8) + ' 62L' + (x + 11) + ' ' + B + 'H' + (x + 8) + 'Z" fill="#fff" opacity=".45"/>' +
          ell(x + 7, 66, 8, 3.4, '#dfe8f1') + rc(x - 1, 64, 16, 6, '#cbd7e3', ' rx="2.5"') + rc(x, 64, 14, 1.6, '#fff', ' opacity=".6"') +
          rc(x + 6.4, 36, 1.2, 28, '#b9c6d4') + ci(x + 7, 36, 1.2, '#d9534f');
        x += 22; continue;
      }
      cw0 = ri(24, 44); ch0 = ri(30, 74);
      pal = pick([['#e8edf3', '#c4d0de'], ['#f2ece3', '#d8cdbd'], ['#dde7f1', '#b7c9dc'], ['#e7e3ef', '#c7c1d6'], ['#e9efe9', '#c1cfc3'], ['#f0e6e0', '#d4c2b8']]);
      cty += rc(x, B - ch0, cw0, ch0, pal[0]) + rc(x, B - ch0, 4, ch0, pal[1], ' opacity=".6"') + rc(x + cw0 - 3, B - ch0, 3, ch0, '#fff', ' opacity=".55"') + rc(x - 1, B - ch0 - 2.4, cw0 + 2, 2.6, pal[1]);
      cty += grid(x + 6, B - ch0 + 6, Math.floor((cw0 - 10) / 7), Math.floor((ch0 - 14) / 8), 4, 4, 3, 4, '#86aed8', 0.92, 0.07);
      rf = rnd();
      if (rf < 0.22) cty += rc(x + 6, B - ch0 - 7, 8, 5, '#b8c3cf') + rc(x + cw0 - 14, B - ch0 - 5, 6, 3, '#a9b5c2');
      else if (rf < 0.4) cty += rc(x + cw0 / 2 - 0.6, B - ch0 - 15, 1.2, 13, '#8794a3') + ci(x + cw0 / 2, B - ch0 - 15, 1.1, '#d9534f');
      else if (rf < 0.55) cty += rc(x + 7, B - ch0 - 10, 9, 8, '#cdd6e0', ' rx="2.4"') + rc(x + 7, B - ch0 - 10, 3, 8, '#9eacbb', ' opacity=".5" rx="1.5"') + rc(x + 9, B - ch0 - 3, 1, 3, '#8d9aa8') + rc(x + 14, B - ch0 - 3, 1, 3, '#8d9aa8');
      else if (rf < 0.68) cty += rc(x + 6, B - ch0 - 10, cw0 - 12, 8, pal[0]) + rc(x + 6, B - ch0 - 10, 3, 8, pal[1], ' opacity=".5"') + rc(x + 5, B - ch0 - 11.6, cw0 - 10, 1.8, pal[1]);
      x += cw0 + ri(-4, 8);
    }

    // ---------- لایهٔ میانی: ساختمان‌های مسکونی و اداری (هر صحنه متفاوت و ترتیب تصادفی) ----------
    B = 152;
    function scApt(x) {
      var w = ri(44, 60), fl = ri(4, 6), h = fl * 9 + 8, c1 = pick(['#f1e3cf', '#ead7c1', '#e3ebf3', '#f0e8e2', '#e9dfd3']), c2 = '#b39d86', o, k, cols = Math.floor((w - 8) / 9);
      o = rc(x, B - h, w, h, c1) + rc(x, B - h, 4, h, c2, ' opacity=".35"') + rc(x + w - 3, B - h, 3, h, '#fff', ' opacity=".5"') + rc(x - 1, B - h - 2.4, w + 2, 2.6, '#d3c7b8');
      o += grid(x + 5, B - h + 5, cols, fl, 5, 5, 4, 4, '#7ea3cb', 0.95, 0.1);
      for (k = 0; k <= fl; k++) o += rc(x + 2, B - h + 3 + k * 9 + 5.5, w - 4, 1.3, '#cdbfae') + rc(x + 2, B - h + 3 + k * 9 + 6.8, w - 4, 0.9, '#000', ' opacity=".08"');
      o += rc(x, B - 9, w, 9, '#d7dce3') + rc(x + 3, B - 7, 12, 7, '#9db3cf') + rc(x + 19, B - 7, 12, 7, '#9db3cf') + rc(x + 2, B - 9, 14, 2.4, pick(['#d9534f', '#2f80c9', '#e59a1c'])) + rc(x + 18, B - 9, 14, 2.4, pick(['#2e9e6b', '#8a5fc2', '#d9534f']));
      o += rc(x + 6, B - h - 9, 7, 6.4, '#cfd6df', ' rx="2.2"') + rc(x + 16, B - h - 9, 7, 6.4, '#cfd6df', ' rx="2.2"') + rc(x + w - 14, B - h - 6, 7, 3.6, '#b3bec9') + rc(x + w - 9, B - h - 12, 1, 10, '#8b97a5') + ci(x + w - 9, B - h - 12, 2.4, '#e7ebf0', ' stroke="#9aa6b4" stroke-width=".5"');
      return { s: o, w: w };
    }
    function scHouses(x) {
      var n = ri(2, 3), o = '', cx = x + 2, k, hw, hh, c1;
      for (k = 0; k < n; k++) {
        hw = ri(17, 23); hh = ri(10, 14); c1 = pick(['#f4eadb', '#efe0cc', '#f1ece4', '#e9efe9']);
        o += rc(cx, B - hh, hw, hh, c1) + rc(cx, B - hh, 3, hh, '#a99a85', ' opacity=".3"') + rc(cx + hw - 2.4, B - hh, 2.4, hh, '#fff', ' opacity=".5"');
        o += '<path d="M' + (cx - 2) + ' ' + (B - hh) + 'L' + f1(cx + hw * 0.25) + ' ' + (B - hh - 8) + 'L' + f1(cx + hw * 0.75) + ' ' + (B - hh - 8) + 'L' + (cx + hw + 2) + ' ' + (B - hh) + 'Z" fill="#c4684a"/><path d="M' + f1(cx + hw * 0.5) + ' ' + (B - hh - 8) + 'L' + f1(cx + hw * 0.75) + ' ' + (B - hh - 8) + 'L' + (cx + hw + 2) + ' ' + (B - hh) + 'H' + f1(cx + hw * 0.5) + 'Z" fill="#e58b69" opacity=".7"/>';
        o += rc(cx + 3, B - hh + 3, 5, 5, '#86aad0') + rc(cx + hw - 9, B - hh + 3, 5, 5, '#86aad0') + rc(cx + hw / 2 - 2, B - 7, 4, 7, '#8a6a4f');
        cx += hw + ri(3, 7);
        if (rnd() < 0.7) { var tr2 = ri(6, 8); o += rc(cx + 3, B - 12, 1.8, 12, '#7a5a44') + ci(cx + 4, B - 16, tr2, '#5bb066') + ci(cx + 6, B - 18, tr2 * 0.55, '#8ad592', ' opacity=".8"'); cx += 10; }
      }
      return { s: o, w: cx - x };
    }
    function scOffice(x) {
      var n = ri(1, 2), o = '', k, w, h, cx = x, d;
      for (k = 0; k < n; k++) {
        w = ri(28, 36); h = ri(56, 80) - k * 12; d = '';
        o += rc(cx, B - h, w, h, 'url(#ocsoStGlassB)') + '<path d="M' + (cx + 6) + ' ' + (B - h) + 'L' + (cx + 16) + ' ' + (B - h) + 'L' + (cx + 4) + ' ' + B + 'H' + (cx - 6) + 'Z" fill="#fff" opacity=".13" transform="translate(6 0)"/>';
        for (j = 8; j < h; j += 7) d += 'M' + cx + ' ' + (B - j) + 'h' + w;
        o += '<path d="' + d + '" stroke="#fff" stroke-width=".6" opacity=".28"/>' + rc(cx + w - 3, B - h, 3, h, '#fff', ' opacity=".4"') + rc(cx, B - h, 4, h, '#274e82', ' opacity=".18"') + rc(cx - 1, B - h - 2.4, w + 2, 2.6, '#3d5f8c') + rc(cx + w / 2 - 0.6, B - h - 12, 1.2, 10, '#6c7f95');
        cx += w + 2;
      }
      return { s: o, w: cx - x };
    }
    function scStepped(x) {
      var w = ri(44, 54), base = ri(30, 40), o = '', tier;
      var colors = pick([['#dec9b5', '#907963'], ['#d3dfe4', '#829cad']]);
      var y = B;
      for (tier = 0; tier < 3; tier++) {
        var inset = tier * 5, width = w - inset * 2, h = tier ? ri(11, 17) : base;
        y -= h;
        o += rc(x + inset, y, width, h, colors[0]);
        o += grid(x + inset + 3, y + 4, Math.floor((width - 4) / 7), Math.floor((h - 3) / 7), 4, 3, 3, 4, '#7994a2');
        o += rc(x + inset - 1, y - 1, width + 2, 2, colors[1]);
      }
      return { s: o, w: w };
    }
    function scBrick(x) {
      var w = ri(33, 45), floors = ri(2, 4), h = floors * 9 + 12;
      var top = B - h, o = rc(x, top, w, h, pick(['#c58e76', '#cd9f89', '#c4a292']));
      o += rc(x - 1, top - 2, w + 2, 3, '#e3d3c3');
      o += grid(x + 4, top + 5, Math.floor((w - 4) / 8), floors, 4, 5, 4, 4, '#707f8c');
      for (var bay = 4; bay < w - 6; bay += 10) {
        o += '<path d="M' + (x + bay) + ' ' + B + 'v-5a3.5 3.5 0 0 1 7 0v5z" fill="#655f62"/>';
      }
      return { s: o, w: w };
    }
    function scBalconies(x) {
      var w = ri(30, 42), floors = ri(4, 7), h = floors * 8 + 4;
      var y = B - h, o = rc(x + 2, y, w - 4, h, '#eee3d7');
      o += grid(x + 6, y + 3, Math.floor((w - 8) / 7), floors, 4, 4, 3, 4, '#889dae');
      for (var level = 0; level < floors; level++) {
        o += rc(x + (level % 2 ? 0 : 4), y + 6 + level * 8, w - 4, 2.5, '#b8c2c5', ' rx="1"');
      }
      return { s: o, w: w };
    }
    var kinds = [scApt, scHouses, scOffice, scStepped, scBrick, scBalconies], mid = '', last = -1, last2 = -1, idx, r0, tries;
    x = ri(4, 16);
    while (x < ST_W.mid - 54) {
      for (tries = 0; tries < 12; tries++) { idx = Math.floor(rnd() * kinds.length); if (kinds[idx] !== kinds[last] && kinds[idx] !== kinds[last2]) break; }
      r0 = kinds[idx](x);
      if (x + r0.w > ST_W.mid - 8) break;
      mid += r0.s; x += r0.w + ri(8, 24); last2 = last; last = idx;
    }

    // ---------- درخت‌های کنار جاده: برگ‌پهن، سوزنی، سپیدار و درختچه؛ اندازه و رنگ متفاوت، سایه روی چمن ----------
    // مستقل از چینش ساختمان‌ها، نمای درخت‌ها و جاده حفظ شود.
    seed = 1951894138;
    var greens = [['#3f9a55', '#58b468', '#92d99a'], ['#4a9a4d', '#6bbb62', '#a8e08f'], ['#3b8f66', '#52ad7e', '#8fd9b3'], ['#7d9a3c', '#9db548', '#c8d97a']], trees = '', tp, tsc, gy, rt;
    x = ri(10, 30);
    while (x < ST_W.tree - 50) {
      tp = rnd() < 0.06 ? ['#c97a2b', '#e2a03a', '#f5cf6b'] : pick(greens); tsc = rr(0.8, 1.3); gy = 165 + ri(-1, 1); rt = rnd();
      if (rt < 0.42) {
        var cr = 11 * tsc;
        trees += ell(x - 7 * tsc, gy + 1.2, cr * 1.15, 2.7, '#2c6a3a', ' opacity=".26"') + rc(x - 1.6 * tsc, gy - 18 * tsc, 3.2 * tsc, 18 * tsc, '#7a5a44', ' rx="1"') + rc(x + 0.3 * tsc, gy - 18 * tsc, 1.3 * tsc, 18 * tsc, '#a07d63', ' opacity=".7"');
        trees += ci(x - cr * 0.4, gy - 24 * tsc, cr * 0.9, tp[0]) + ci(x + cr * 0.4, gy - 25 * tsc, cr * 0.88, tp[1]) + ci(x, gy - 31 * tsc, cr * 0.98, tp[1]) + ci(x + cr * 0.35, gy - 33 * tsc, cr * 0.5, tp[2], ' opacity=".85"') + ci(x - cr * 0.3, gy - 28 * tsc, cr * 0.4, tp[0], ' opacity=".55"');
        x += ri(46, 96);
      } else if (rt < 0.66) {
        var pw = 10 * tsc, pt = 44 * tsc;
        trees += ell(x - 6 * tsc, gy + 1.2, pw * 1.1, 2.6, '#2c6a3a', ' opacity=".26"') + rc(x - 1.3 * tsc, gy - 10 * tsc, 2.6 * tsc, 10 * tsc, '#7a5a44');
        for (k = 0; k < 3; k++) {
          var ty = gy - 8 * tsc - k * 11 * tsc, tw = pw * (1.25 - k * 0.22);
          trees += '<path d="M' + f1(x) + ' ' + f1(ty - 18 * tsc) + 'L' + f1(x - tw) + ' ' + f1(ty) + 'H' + f1(x + tw) + 'Z" fill="' + tp[1] + '"/><path d="M' + f1(x) + ' ' + f1(ty - 18 * tsc) + 'L' + f1(x - tw) + ' ' + f1(ty) + 'H' + f1(x) + 'Z" fill="' + tp[0] + '" opacity=".6"/><path d="M' + f1(x) + ' ' + f1(ty - 18 * tsc) + 'L' + f1(x + tw * 0.4) + ' ' + f1(ty - 6 * tsc) + 'L' + f1(x + tw * 0.2) + ' ' + f1(ty - 6 * tsc) + 'Z" fill="' + tp[2] + '" opacity=".5"/>';
        }
        x += ri(44, 90);
      } else if (rt < 0.84) {
        var ph = 22 * tsc;
        trees += ell(x - 5 * tsc, gy + 1.2, 6 * tsc, 2.4, '#2c6a3a', ' opacity=".26"') + rc(x - 1 * tsc, gy - 8 * tsc, 2 * tsc, 8 * tsc, '#7a5a44') + ell(x, gy - 8 * tsc - ph, 5 * tsc, ph, tp[0]) + ell(x + 1.4 * tsc, gy - 8 * tsc - ph, 3.4 * tsc, ph * 0.92, tp[1]) + ell(x + 2.2 * tsc, gy - 8 * tsc - ph * 1.25, 1.6 * tsc, ph * 0.55, tp[2], ' opacity=".8"');
        x += ri(30, 64);
      } else {
        var br = 7 * tsc;
        trees += ell(x - 4, gy + 1, br * 1.3, 2.2, '#2c6a3a', ' opacity=".26"') + ci(x - br * 0.5, gy - br * 0.6, br * 0.85, tp[0]) + ci(x + br * 0.5, gy - br * 0.7, br * 0.9, tp[1]) + ci(x + br * 0.7, gy - br * 1.1, br * 0.42, tp[2], ' opacity=".85"');
        if (rnd() < 0.6) trees += ci(x - 2, gy - br * 1.1, 1.2, pick(['#ffd54f', '#ff8a80', '#fff']));
        x += ri(26, 60);
      }
    }

    // ---------- حاشیهٔ جاده: نرده، تیر چراغ، تیر برق و سیم، تابلوها، بیلبورد، بوته‌ها (هم‌سرعت با جاده) ----------
    var sW = ST_W.side, side = '', posts = '', tuft1 = '', tuft2 = '', lampX = [], k2, tx0;
    for (k = 0; k < sW; k += 11 + 4 * (k % 3 === 0 ? 1 : 0)) { tx0 = k + rnd() * 6; (rnd() < 0.5 ? (tuft1 += 'M' + f1(tx0) + ' 167l1.3-' + f1(rr(4, 7)) + ' 1.3 ' + f1(rr(4, 7)) + 'z') : (tuft2 += 'M' + f1(tx0) + ' 167l1-' + f1(rr(3, 5)) + ' 1 ' + f1(rr(3, 5)) + 'z')); }
    for (k = 0; k < 45; k++) side += rc(rnd() * (sW - 40), 152 + rnd() * 12, rr(14, 40), 1.2, rnd() < 0.5 ? '#7fbf6b' : '#d4efc0', ' opacity=".32"');
    side += rc(0, 156, sW, 1.6, '#e8ecf0') + rc(0, 162, sW, 1.6, '#e8ecf0') + rc(0, 157.6, sW, 0.9, '#000', ' opacity=".1"') + rc(0, 163.6, sW, 0.9, '#000', ' opacity=".1"');
    for (k = 4; k < sW; k += 24) posts += 'M' + k + ' 152h2.6v14h-2.6z';
    side += '<path d="' + posts + '" fill="#d3d9e0"/>';
    side += '<path d="' + tuft1 + '" fill="#82c474"/><path d="' + tuft2 + '" fill="#5fae5c"/>';
    // تیر چراغ
    x = ri(90, 130);
    while (x < sW - 60) {
      lampX.push(x);
      side += ell(x - 14, 166.6, 16, 1.2, '#2f5a38', ' opacity=".28"') + rc(x - 1.6, 104, 3.2, 62, '#9aa3ad', ' rx="1"') + rc(x + 0.2, 104, 1.2, 62, '#fff', ' opacity=".4"') + '<path d="M' + f1(x - 1.6) + ' 104Q' + f1(x - 1.6) + ' 98 ' + f1(x + 7) + ' 98H' + f1(x + 14) + 'V101H' + f1(x + 7) + 'Q' + f1(x + 1.6) + ' 101 ' + f1(x + 1.6) + ' 106Z" fill="#7f8993"/>' + rc(x + 9, 101, 7, 2.4, '#fffbe6', ' rx="1"') + rc(x - 4, 164, 8, 3, '#8a939d', ' rx="1"');
      x += ri(390, 550);
    }
    // علامت‌های کنار جاده: تابلو و بیلبورد حذف شده‌اند؛ فقط تیرک‌های راهنما (بولارد) می‌مانند
    // نکته: فراخوانی‌های تصادفی مثل قبل انجام می‌شوند تا چینش بوته‌ها و بقیهٔ منظره دقیقاً همان بماند
    var speedSignPlaced = false;
    x = ri(30, 70);
    while (x < sW - 60) {
      if (lampX.some(function (lx) { return Math.abs(lx - x) < 20; })) { x += 22; continue; }
      var sg = rnd();
      if (!speedSignPlaced && sg < 0.3) {
        speedSignPlaced = true;
        pick(['60', '80', '90', '50']); // فقط برای حفظ ترتیب اعداد تصادفی؛ تابلوی سرعت دیگر کشیده نمی‌شود
      } else if (sg >= 0.7 && sg < 0.85) side += rc(x, 142, 3.4, 24, '#f4f6f8') + rc(x, 142, 3.4, 7, '#d93025') + rc(x + 2.4, 142, 1, 24, '#000', ' opacity=".1"');
      else if (sg >= 0.85) for (k = 0; k < 4; k++) side += rc(x + k * 9, 154, 2.8, 12, '#f4f6f8') + rc(x + k * 9, 156, 2.8, 3, '#d93025');
      x += ri(360, 560);
    }
    // بیلبوردها حذف شده‌اند؛ فقط برای حفظ ترتیب اعداد تصادفی (چینش بوته‌ها) همان فراخوانی‌ها انجام می‌شود
    for (k = 0; k < 4; k++) { ri(-120, 120); pick([1, null, null, null]); }
    // بوته‌ها و سنگ
    x = ri(20, 80);
    while (x < sW - 40) {
      var bs = ri(7, 11);
      if (rnd() < 0.78) side += ell(x - 4, 166, bs * 1.2, 2, '#2f5a38', ' opacity=".26"') + ci(x, 162, bs, '#5fb36a') + ci(x + 7, 164, bs - 2, '#4d9f5c') + ci(x - 2, 159, bs * 0.55, '#8ad592', ' opacity=".7"') + ci(x - 3, 158, 1.3, '#ffd54f') + ci(x + 4, 159, 1.2, '#fff') + ci(x + 8, 161, 1.2, '#ff8a80');
      else side += '<path d="M' + x + ' 167C' + (x + 1) + ' 160 ' + (x + 8) + ' 158 ' + (x + 13) + ' 161C' + (x + 16) + ' 163 ' + (x + 17) + ' 165 ' + (x + 17) + ' 167Z" fill="#a8adb4"/><path d="M' + (x + 8) + ' 159C' + (x + 12) + ' 160 ' + (x + 16) + ' 163 ' + (x + 17) + ' 167H' + (x + 11) + 'Z" fill="#d3d7dc" opacity=".6"/>';
      x += ri(70, 190);
    }

    // ---------- سطح جاده: دانهٔ آسفالت، لکهٔ تعمیر، ترک، ردّ چرخ، سایه‌های کنار جاده، دریچه و آبروی کنار جدول ----------
    var rW = ST_W.road, road = '', d2 = '';
    for (k = 0; k < 150; k++) road += ci(rnd() * rW, 176 + rnd() * 60, rr(0.35, 0.9), rnd() < 0.55 ? '#2c3036' : '#989da5', ' opacity="' + rr(0.16, 0.34).toFixed(2) + '"');
    road += rc(0, 200, rW, 18, '#15181c', ' opacity=".08"') + rc(0, 181, rW, 6, '#15181c', ' opacity=".05"');
    for (k = 0; k < 6; k++) {
      x = rnd() * (rW - 60);
      road += '<path d="M' + f1(x) + ' ' + ri(196, 222) + 'l' + ri(18, 44) + ' ' + ri(-2, 2) + 'l' + ri(4, 12) + ' ' + ri(10, 18) + 'l' + ri(-30, -12) + ' ' + ri(0, 3) + 'Z" fill="' + (rnd() < 0.5 ? '#474b52' : '#6b7077') + '" opacity=".42"/>';
    }
    for (k = 0; k < 9; k++) {
      x = rnd() * (rW - 50); var cyy = rr(180, 232);
      road += '<path d="M' + f1(x) + ' ' + f1(cyy) + 'l' + ri(6, 14) + ' ' + ri(-3, 3) + 'l' + ri(5, 12) + ' ' + ri(1, 5) + 'l' + ri(4, 12) + ' ' + ri(-3, 2) + (rnd() < 0.5 ? 'l' + ri(3, 8) + ' ' + ri(2, 6) : '') + '" fill="none" stroke="#25282d" stroke-width="' + rr(0.5, 0.9).toFixed(2) + '" opacity=".55" stroke-linecap="round" stroke-linejoin="round"/>';
    }
    for (k = 0; k < 7; k++) {
      x = rnd() * (rW - 80);
      road += '<path d="M' + f1(x) + ' 172L' + f1(x - 36) + ' 240H' + f1(x - 36 + rr(12, 26)) + 'L' + f1(x + rr(8, 16)) + ' 172Z" fill="#0c1016" opacity="' + rr(0.07, 0.13).toFixed(2) + '"/>';
    }
    for (k = 0; k < 3; k++) { x = rnd() * (rW - 40) + 10; road += ell(x, 226, 7, 2.6, '#3b3f45') + ell(x, 226, 5.4, 1.9, '#4d5158') + '<path d="M' + f1(x - 4) + ' 226h8" stroke="#33373d" stroke-width=".5"/>'; }
    for (k = 0; k < 5; k++) { x = rnd() * (rW - 30) + 6; road += rc(x, 172.6, 12, 2.4, '#33373d', ' rx=".6"') + '<path d="M' + f1(x + 2) + ' 172.6v2.4M' + f1(x + 5) + ' 172.6v2.4M' + f1(x + 8) + ' 172.6v2.4M' + f1(x + 11) + ' 172.6v2.4" stroke="#6a6f77" stroke-width=".5"/>'; }
    for (i = 0; i < rW / 80; i++) road += rc(i * 80 + 12, 189.4, 44, 2.6, '#f1f1ec', ' rx="1.2" opacity=".92"');

    // ---------- انبار مقصد (مختصات محلی: صفر = لبهٔ چپ دهانه؛ کف y=212) ----------
    var racks = '', bxs = '', lv = [146, 172, 198], rxs = [10, 73, 136, 198], cb = ['#d6b587', '#c7a06c', '#e2c9a0'];
    for (i = 0; i < rxs.length; i++) racks += rc(rxs[i], 126, 2.2, 86, '#a1acb9');
    for (i = 0; i < lv.length; i++) {
      racks += rc(10, lv[i], 190, 2.4, '#d9893a');
      for (j = 0; j < 8; j++) if (rnd() > 0.25) {
        var cx0 = 14 + j * 23 + Math.floor(rnd() * 5), cw = 14 + Math.floor(rnd() * 4);
        bxs += rc(cx0, lv[i] - 12, cw, 12, cb[Math.floor(rnd() * 3)]) + rc(cx0 + cw / 2 - 0.6, lv[i] - 12, 1.2, 12, '#fff', ' opacity=".28"');
      }
    }
    var stripes = '';
    for (i = 0; i < 7; i++) stripes += '<rect x="-5" y="' + (156 + i * 8) + '" width="8" height="4" fill="#f2c230"/>';
    var whBack = '<g transform="translate(' + ST_BX + ' 0)">' +
      '<rect x="0" y="120" width="206" height="92" fill="url(#ocsoStInt)"/>' +
      '<path d="M26 120V212M52 120V212M78 120V212M104 120V212M130 120V212M156 120V212M182 120V212" stroke="#8795a5" stroke-width="1" opacity=".55"/>' +
      racks + bxs +
      rc(26, 123, 40, 3.4, '#ffffff', ' rx="1.5"') + rc(88, 123, 40, 3.4, '#ffffff', ' rx="1.5"') + rc(150, 123, 40, 3.4, '#ffffff', ' rx="1.5"') +
      '<path d="M22 127L10 150H78L66 127ZM84 127L72 150H140L128 127ZM146 127L134 150H202L190 127Z" fill="#fff" opacity=".07"/>' +
      rc(0, 205, 206, 7, '#b7bec8') + rc(0, 208.6, 206, 1.4, '#e0a91c', ' opacity=".9"') +
      '</g>';
    var whFront = '<g transform="translate(' + ST_BX + ' 0)">' +
      rc(0, 120, 206, 92, '#0b1018', ' opacity=".13"') +
      rc(-6, 80, 218, 40, '#f4f6f9') + rc(-6, 117, 218, 3, '#d2d8df') +
      rc(-10, 72, 264, 8, '#dde2e8') + rc(-10, 72, 264, 1.4, '#ffffff') + rc(-10, 79, 264, 1.2, '#c4cad2') +
      rc(34, 65, 22, 7, '#c9d0d8', ' rx="1.5"') + rc(36, 66.5, 18, 1.4, '#e6eaee') + rc(140, 66, 18, 6, '#c9d0d8', ' rx="1.5"') +
      rc(206, 80, 44, 132, '#f7f8fa') + '<path d="M214 82V212M222 82V212M230 82V212M238 82V212M246 82V212" stroke="#e3e7ec" stroke-width="1"/>' +
      rc(216, 152, 20, 60, '#98a2ae', ' rx="1.5"') + rc(218, 154, 16, 58, '#aab3be') + rc(231, 182, 2, 6, '#6b737d', ' rx="1"') +
      rc(214, 100, 28, 18, '#2e8b57', ' rx="2"') + '<path d="M220 109h14M229 104l5 5-5 5" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>' +
      rc(221, 140, 10, 3, '#6f7782', ' rx="1"') +
      rc(-5, 80, 8, 132, '#e4e8ed') + stripes + rc(1, 80, 2, 132, '#c4cad2') +
      rc(-12, 212, 266, 8, '#b9bfc7') + rc(-12, 219, 266, 1.2, '#9ea5ae') +
      '<rect x="12" y="85" width="182" height="31" rx="3" fill="url(#ocsoStPlate)"/>' +
      '<rect x="13" y="86" width="180" height="29" rx="2.5" fill="none" stroke="#7fa2db" stroke-width="0.8" opacity=".6"/>' +
      '<circle cx="17" cy="90" r="1.2" fill="#a9c0e6"/><circle cx="189" cy="90" r="1.2" fill="#a9c0e6"/><circle cx="17" cy="111" r="1.2" fill="#a9c0e6"/><circle cx="189" cy="111" r="1.2" fill="#a9c0e6"/>' +
      '<text id="ocsoStDestCap" x="103" y="96.5" text-anchor="middle" direction="rtl" font-family="inherit" font-size="8.4" font-weight="600" fill="#c3d5f2">انبار</text>' +
      '<text id="ocsoStDest" x="103" y="110.5" text-anchor="middle" direction="rtl" font-family="inherit" font-size="14.5" font-weight="700" fill="#ffffff">انبار مقصد</text>' +
      '</g>';

    // ---------- کامیون باری (مختصات محلی رو به راست؛ زمین y=0، عقب x=0، جلو x=234) ----------
    function wheel(cx) {
      var w = '<g class="ocso-st-wheel" data-cx="' + cx + '" transform="translate(' + cx + ' -16)"><circle r="16" fill="#1b1d20"/>';
      w += '<circle r="15.2" fill="none" stroke="#2f3338" stroke-width="1.6" stroke-dasharray="2.2 2"/><circle r="12.6" fill="none" stroke="#2a2d31" stroke-width="1.2"/>';
      w += '<circle r="10.6" fill="url(#ocsoStRim)"/><circle r="10.6" fill="none" stroke="#8f99a5" stroke-width=".8"/>';
      for (var kk = 0; kk < 5; kk++) {
        var a = kk * 2 * Math.PI / 5;
        w += '<path d="M0 0L' + (9.4 * Math.sin(a)).toFixed(2) + ' ' + (-9.4 * Math.cos(a)).toFixed(2) + '" stroke="#97a1ad" stroke-width="2.2" stroke-linecap="round"/>';
      }
      for (kk = 0; kk < 8; kk++) w += '<circle cx="' + (7.2 * Math.cos(kk * Math.PI / 4)).toFixed(2) + '" cy="' + (7.2 * Math.sin(kk * Math.PI / 4)).toFixed(2) + '" r="1" fill="#6b747e"/>';
      w += '<circle class="ocso-st-wb" r="10.2" fill="#d5dbe2" opacity="0"/><circle r="3.6" fill="#59616b"/><circle r="1.3" fill="#dfe4ea"/></g>';
      return w;
    }
    function arch(cx) { return '<path d="M' + (cx - 21) + ' -16A21 21 0 0 1 ' + (cx + 21) + ' -16Z" fill="#14171b"/><path d="M' + (cx - 21) + ' -16A21 21 0 0 1 ' + (cx + 21) + ' -16" fill="none" stroke="#2b3036" stroke-width="2"/>'; }
    var WXR1 = 30, WXR2 = 68, WXF = 182, OR = '#f26b1d', ORD = '#b8460f';
    var cabP = 'M154 -30V-98Q154 -102 158 -102H208Q214 -102 217 -97L231 -66Q234 -60 234 -54V-30Z';
    var tk = '';
    // سایهٔ جهت‌دار (نور از راست: سایه به چپ و سمت بیننده می‌افتد) و سایهٔ تماسی چرخ‌ها
    tk += '<path d="M-46 1.5L212 1.5L186 12.5L-70 12.5Z" fill="#0b1118" opacity=".2"/>';
    tk += '<ellipse id="ocsoStShadow" cx="118" cy="1" rx="122" ry="5" fill="#0b1118" opacity=".26"/>';
    tk += ell(WXR1, 0.6, 19, 2.4, '#0b1118', ' opacity=".3"') + ell(WXR2, 0.6, 19, 2.4, '#0b1118', ' opacity=".3"') + ell(WXF, 0.6, 19, 2.4, '#0b1118', ' opacity=".3"');
    for (i = 0; i < 2; i++) tk += '<circle class="ocso-st-puff" cx="152" cy="-132" r="3" fill="#eef1f4" opacity="0"/>';
    for (i = 0; i < 1; i++) tk += '<circle class="ocso-st-dust" cx="22" cy="-4" r="2" fill="#e4e8ec" opacity="0"/>';
    tk += '<g id="ocsoStBody">';
    // اگزوز، شاسی، مخزن
    tk += rc(150, -128, 4, 62, '#aeb7c1', ' rx="1.6"') + rc(151.6, -128, 1.6, 62, '#f6f8fa', ' rx=".8"') + rc(149, -131, 6, 4, '#8f99a5', ' rx="2"') + rc(149.5, -100, 5, 2, '#6f7782') + rc(149.5, -84, 5, 2, '#6f7782');
    tk += rc(6, -35, 224, 8, '#2d333b', ' rx="2"') + rc(6, -35, 224, 1.6, '#4a525c');
    tk += '<rect x="98" y="-29" width="38" height="14" rx="6" fill="url(#ocsoStTank)"/><path d="M108 -29V-15M126 -29V-15" stroke="#4d555f" stroke-width="1.4"/>' + rc(102, -27.6, 30, 1.6, '#e3e8ee', ' rx=".8" opacity=".75"') + rc(140, -28, 16, 11, '#59616b', ' rx="3"') + rc(84, -27, 9, 5, '#6b747e', ' rx="2"');
    // باکس بار
    tk += '<rect x="4" y="-112" width="146" height="78" rx="4" fill="url(#ocsoStBox)" stroke="#cdd3da" stroke-width="1"/>';
    tk += rc(4, -112, 146, 4, '#fff', ' rx="2"') + rc(4, -109, 5, 75, '#e6eaef') + '<path d="M9 -109V-35" stroke="#c9d0d7" stroke-width="1"/>';
    tk += '<path d="M28 -106V-50M52 -106V-50M76 -106V-50M100 -106V-50M124 -106V-50" stroke="#e1e5ea" stroke-width="1.2"/>';
    tk += '<path d="M4 -64C50 -64 90 -78 150 -94V-82C92 -68 50 -52 4 -52Z" fill="' + OR + '"/><path d="M4 -52C50 -52 92 -68 150 -82V-79C94 -65 52 -49 4 -49Z" fill="' + ORD + '"/>';
    tk += '<rect x="56" y="-106" width="34" height="28" rx="6" fill="#fff3e9" stroke="' + OR + '" stroke-width="1.4"/><g transform="translate(62.5 -101)" fill="none" stroke="' + OR + '" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"><path d="M10.5 1L21 6.5v10.2L10.5 22 0 16.7V6.5z"/><path d="M0 6.5l10.5 5.4L21 6.5M10.5 11.9V22"/></g>';
    tk += rc(4, -48, 146, 14, '#363d47', ' rx="2"') + rc(4, -48, 146, 1.6, '#5a6370');
    for (k = 0; k < 18; k++) tk += rc(10 + k * 7.6, -44, 3.8, 2.6, k % 2 ? '#fff' : '#d93025');
    tk += rc(20, -38, 5, 2, '#ffb02e', ' rx="1"') + rc(76, -38, 5, 2, '#ffb02e', ' rx="1"') + rc(130, -38, 5, 2, '#ffb02e', ' rx="1"');
    tk += rc(5, -98, 3, 5, '#aab2bc', ' rx="1"') + rc(5, -74, 3, 5, '#aab2bc', ' rx="1"') + rc(5, -56, 3, 5, '#aab2bc', ' rx="1"');
    tk += rc(2, -84, 5, 14, '#cf2e24', ' rx="1.8"') + rc(2.6, -83, 1.6, 12, '#ff8a80', ' rx=".8" opacity=".7"') + '<circle id="ocsoStBrake" cx="3" cy="-77" r="14" fill="#ff3b30" opacity="0"/>';
    tk += rc(-2, -34, 12, 8, '#2d333b', ' rx="2"') + rc(-2, -34, 12, 2.4, '#c4cad2', ' opacity=".7"') + rc(0, -31, 8, 3.4, '#fff', ' rx=".6"');
    tk += rc(147, -108, 3, 72, '#fff', ' opacity=".55"') + rc(4, -112, 146, 78, 'url(#ocsoStSunL)', ' rx="4"') + rc(150, -108, 4, 70, '#2d333b', ' opacity=".5"');
    // قوس چرخ‌ها، گل‌گیر
    tk += arch(WXR1) + arch(WXR2) + arch(WXF);
    tk += rc(8, -22, 4, 20, '#1a1c1f', ' rx="1"') + rc(160, -22, 4, 20, '#1a1c1f', ' rx="1"');
    // کابین
    tk += '<path d="' + cabP + '" fill="url(#ocsoStCab)"/><path d="' + cabP + '" fill="url(#ocsoStSunL)"/>';
    tk += '<path d="M158 -101H208Q213 -101 216 -97L230 -67" fill="none" stroke="#ffe2c2" stroke-width="1.3" opacity=".75" stroke-linecap="round"/><path d="M232.4 -62Q233.4 -59 233.4 -54V-32" fill="none" stroke="#ffd3a8" stroke-width="1" opacity=".8"/>';
    tk += rc(154, -46, 80, 16, '#6e2606', ' opacity=".3"') + rc(154, -48, 80, 2.2, '#ffd9b8', ' opacity=".85"');
    tk += '<path d="M154 -102L158 -119H202Q208 -119 210 -112L213 -102Z" fill="url(#ocsoStFair)" stroke="#c4ccd5" stroke-width=".8"/><path d="M159 -113H205" stroke="' + OR + '" stroke-width="2"/>';
    tk += rc(170, -122, 4, 2.4, '#ffb300', ' rx="1"') + rc(180, -122, 4, 2.4, '#ffb300', ' rx="1"') + rc(190, -122, 4, 2.4, '#ffb300', ' rx="1"');
    tk += '<path d="M160 -94H206Q210 -94 212 -90L224 -66H160Z" fill="url(#ocsoStGlass)" stroke="#7a2a05" stroke-width=".9" stroke-linejoin="round"/>';
    tk += '<g clip-path="url(#ocsoStWin)"><path d="M192 -94L176 -66H184L200 -94Z" fill="#fff" opacity=".32"/><path d="M203 -94L191 -66H194L206 -94Z" fill="#fff" opacity=".2"/></g>';
    tk += '<path d="M158 -66V-34M158 -66H222L229 -54V-34" fill="none" stroke="#7a2a05" stroke-width="1" opacity=".5"/>' + rc(166, -58, 11, 3, '#ffe4cf', ' rx="1.5"') + rc(206, -60, 5, 1.4, '#7a2a05', ' opacity=".5"');
    tk += rc(214, -97, 8, 17, '#20262d', ' rx="3"') + rc(215.8, -94.4, 2.8, 11, '#8e98a4', ' rx="1.4"') + rc(210, -90, 5, 2, '#20262d');
    tk += rc(227, -59, 8, 12, '#fff8dc', ' rx="3" stroke="#dcc060" stroke-width=".6"') + rc(228.4, -57, 5, 1.6, '#ffe58a', ' rx=".8"') + rc(229, -44, 5, 3, '#f5a623', ' rx="1"') + ci(238, -53, 14, 'url(#ocsoStGlow)', ' opacity=".55"');
    tk += rc(230, -40, 5, 9, '#1f242a', ' rx="1"') + '<path d="M230.6 -37.5h3.8M230.6 -35h3.8" stroke="#aeb7c2" stroke-width=".8"/>';
    tk += rc(223, -33, 15, 9, '#2d333b', ' rx="3"') + rc(225, -30, 11, 2, '#aab3be', ' rx="1"') + rc(227, -31, 8, 3.4, '#f4f4f4', ' rx=".6"') + rc(229, -36, 4, 2.2, '#ffe58a', ' rx="1"');
    tk += rc(196, -28, 24, 3, '#4a525c', ' rx="1"') + rc(196, -25, 24, 1.4, '#2d333b');
    tk += '</g>';
    tk += wheel(WXR1) + wheel(WXR2) + wheel(WXF);

    s += '<svg viewBox="0 0 480 240" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">';
    s += '<defs>';
    s += '<linearGradient id="ocsoStSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--sky1)"/><stop offset=".38" style="stop-color:var(--sky2)"/><stop offset=".72" style="stop-color:var(--sky3)"/><stop offset="1" style="stop-color:var(--sky4)"/></linearGradient>';
    s += '<linearGradient id="ocsoStHaze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2f9ff" stop-opacity="0"/><stop offset="1" style="stop-color:var(--haze)" stop-opacity=".78"/></linearGradient>';
    s += '<linearGradient id="ocsoStAsph" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6b7077"/><stop offset=".5" stop-color="#5a5e65"/><stop offset="1" stop-color="#4c5057"/></linearGradient>';
    s += '<linearGradient id="ocsoStSheen" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0c1016" stop-opacity=".16"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".09"/></linearGradient>';
    s += '<linearGradient id="ocsoStGrass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bde4a8"/><stop offset="1" stop-color="#8fca7b"/></linearGradient>';
    s += '<linearGradient id="ocsoStGlassB" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b3d4f2"/><stop offset="1" stop-color="#6a9cd2"/></linearGradient>';
    s += '<linearGradient id="ocsoStBox" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e0e5eb"/></linearGradient>';
    s += '<linearGradient id="ocsoStCab" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a52"/><stop offset=".55" stop-color="' + OR + '"/><stop offset="1" stop-color="#cc4c10"/></linearGradient>';
    s += '<linearGradient id="ocsoStSunL" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#10243f" stop-opacity=".16"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".2"/></linearGradient>';
    s += '<linearGradient id="ocsoStFair" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dde3ea"/></linearGradient>';
    s += '<linearGradient id="ocsoStGlass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eaf3ff"/><stop offset="1" stop-color="#a1c2ea"/></linearGradient>';
    s += '<linearGradient id="ocsoStTank" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#a3acb6"/><stop offset="1" stop-color="#6c7580"/></linearGradient>';
    s += '<radialGradient id="ocsoStRim" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#f3f6f9"/><stop offset="1" stop-color="#aab3be"/></radialGradient>';
    s += '<radialGradient id="ocsoStGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff6c8" stop-opacity=".9"/><stop offset="1" stop-color="#fff6c8" stop-opacity="0"/></radialGradient>';
    s += '<linearGradient id="ocsoStInt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8e9aa8"/><stop offset="1" stop-color="#69758a"/></linearGradient>';
    s += '<linearGradient id="ocsoStPlate" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f5199"/><stop offset="1" stop-color="#153d7a"/></linearGradient>';
    s += '<linearGradient id="ocsoStTrail" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".75"/></linearGradient>';
    s += '<linearGradient id="ocsoStRay" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff6cf" stop-opacity=".8"/><stop offset="1" stop-color="#fff6cf" stop-opacity="0"/></linearGradient>';
    s += '<radialGradient id="ocsoStSun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#fff7cf" stop-opacity=".95"/><stop offset=".4" stop-color="#ffefa8" stop-opacity=".38"/><stop offset="1" stop-color="#ffefa8" stop-opacity="0"/></radialGradient>';
    s += '<radialGradient id="ocsoStWarm" cx="396" cy="46" r="340" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffe9a8" stop-opacity=".26"/><stop offset=".5" stop-color="#ffe9a8" stop-opacity=".08"/><stop offset="1" stop-color="#ffe9a8" stop-opacity="0"/></radialGradient>';
    s += '<clipPath id="ocsoStWin"><path d="M160 -94H206Q210 -94 212 -90L224 -66H160Z"/></clipPath>';
    var plane = '<g id="ocsoStPlane" transform="translate(-90 30)"><rect x="-76" y="-0.5" width="76" height="1" fill="url(#ocsoStTrail)"/><ellipse cx="-3" cy="0" rx="6.5" ry="1.3" fill="#fff"/><path d="M-1 0L-6 -5.4H-4L2 0ZM-1 0L-6 5.4H-4L2 0Z" fill="#e9eef3"/><path d="M-8 0L-10.4 -3.2H-8.6L-6 0Z" fill="#e9eef3"/></g>';
    s += '<g id="ocsoTMnt">' + mnt + '</g><g id="ocsoTFar">' + far + '</g><g id="ocsoTHill">' + hills + '</g><g id="ocsoTCty">' + cty + '</g><g id="ocsoTMid">' + mid + '</g>';
    s += '<g id="ocsoTCloud">' + clouds + '</g><g id="ocsoTTree">' + trees + '</g><g id="ocsoTSide">' + side + '</g><g id="ocsoTRoad">' + road + '</g>';
    s += '</defs>';
    function lay(id, key) { return '<g id="ocsoSt' + id + '" data-repeat="' + ST_W[key] + '"><use href="#ocsoT' + id + '"/><use href="#ocsoT' + id + '" x="' + ST_W[key] + '"/></g>'; }
    s += '<rect width="480" height="172" fill="url(#ocsoStSky)"/>';
    s += '<g class="ocso-night-sky" fill="#eef2ff"><path d="M398 22a12 12 0 1 0 12 16 13 13 0 0 1-12-16Z" fill="#f3e7c7"/>';
    var stars = [[22,17],[55,38],[83,12],[127,31],[161,19],[192,42],[219,12],[258,32],[302,18],[338,40],[367,14],[438,27],[462,11]];
    for (i = 0; i < stars.length; i++) s += ci(stars[i][0], stars[i][1], i % 3 ? 0.7 : 1, '#e1e9fa');
    s += '</g>';
    s += '<g class="ocso-sun"><circle cx="396" cy="46" r="62" fill="url(#ocsoStSun)"/><circle cx="396" cy="46" r="14" fill="#fff3b0"/><circle cx="396" cy="46" r="11" fill="#ffd75e"/>';
    s += '<g opacity=".16"><path d="M396 46L320 172H356Z" fill="url(#ocsoStRay)"/><path d="M396 46L256 172H300Z" fill="url(#ocsoStRay)"/><path d="M396 46L170 172H222Z" fill="url(#ocsoStRay)"/><path d="M396 46L70 172H112Z" fill="url(#ocsoStRay)"/><path d="M396 46L440 172H470Z" fill="url(#ocsoStRay)"/></g>';
    s += '</g>';
    s += lay('Cloud', 'cloud');
    s += plane;
    s += lay('Mnt', 'mnt') + lay('Far', 'far') + lay('Hill', 'hill');
    s += '<rect y="100" width="480" height="62" fill="url(#ocsoStHaze)"/>';
    s += rc(0, 0, 480, 166, '#e4eff5', ' opacity=".22"');
    s += lay('Cty', 'cty');
    s += rc(0, 0, 480, 166, '#ebf2f5', ' opacity=".12"');
    s += '<rect y="108" width="480" height="50" fill="url(#ocsoStHaze)" opacity=".55"/>';
    s += lay('Mid', 'mid');
    s += rc(0, 150, 480, 22, 'url(#ocsoStGrass)');
    s += lay('Tree', 'tree') + lay('Side', 'side');
    s += rc(0, 166, 480, 3, '#b3b9bf') + rc(0, 166, 480, 1, '#e9ecef') + rc(0, 169, 480, 3, '#6f747b');
    s += rc(0, 172, 480, 68, 'url(#ocsoStAsph)');
    s += lay('Road', 'road');
    s += rc(0, 172, 480, 68, 'url(#ocsoStSheen)');
    s += rc(0, 175, 480, 2, '#f1f1ec', ' opacity=".85"') + rc(0, 232.6, 480, 2, '#f1f1ec', ' opacity=".7"') + rc(0, 235, 480, 5, '#73716b') + rc(0, 235, 480, 1.4, '#000', ' opacity=".18"');
    s += '<rect width="480" height="240" style="fill:var(--wash)"/>';
    s += '<g id="ocsoStWhB" transform="translate(' + ST_BOFF0 + ' 0)">' + whBack + '</g>';
    s += '<g id="ocsoStTruck" transform="translate(' + ST_X0 + ' ' + ST_GY + ') scale(' + ST_TS + ')">' + tk + '</g>';
    s += '<g id="ocsoStWhF" transform="translate(' + ST_BOFF0 + ' 0)">' + whFront + '</g>';
    s += '<rect class="ocso-truck-shade" width="480" height="240" fill="#101a32" opacity="0"/><rect class="ocso-warm" width="480" height="240" fill="url(#ocsoStWarm)"/>';
    s += '</svg>';
    return s;
  }

  // نام انبار روی تابلو؛ اگر طولانی باشد فشرده می‌شود تا از تابلو بیرون نزند
  function stageFitDest(s) {
    if (!s || !s.dest) return;
    var name = stageDestName;
    s.dest.textContent = name || 'انبار مقصد';
    if (s.destCap) s.destCap.setAttribute('display', name ? 'inline' : 'none');
    s.dest.removeAttribute('textLength');
    s.dest.removeAttribute('lengthAdjust');
    try {
      var w = s.dest.getComputedTextLength();
      if (w > 160) { s.dest.setAttribute('textLength', '160'); s.dest.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
    } catch (e) {}
  }
  function stageDest(name) {
    stageDestName = String(name || '').replace(/\s+/g, ' ').trim();
    stageFitDest(ST);
  }

  function animateLabel(el, text) {
    el.textContent = text;
    if (el.animate && !reducedMotion()) {
      if (el.ocsoLabelAnimation) el.ocsoLabelAnimation.cancel();
      el.ocsoLabelAnimation = el.animate([
        { opacity: 0, transform: 'translateY(5px)' },
        { opacity: 1, transform: 'none' }
      ], { duration: 280, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  }

  function stageSetText(t) {
    var s = ST;
    if (!s || !s.txt || s.txt.textContent === t) return;
    animateLabel(s.txt, t);
  }

  function stageKill() {
    var s = ST;
    if (!s) return;
    ST = null;
    clearTimeout(s.clockTimer);
    try { cancelAnimationFrame(s.raf); } catch (e) {}
    try { if (s.root.parentNode) s.root.parentNode.removeChild(s.root); } catch (e) {}
    scrimHide();
  }

  function stagePause() {
    if (!ST || ST.finishing || ST.paused) return;
    ST.paused = true;
    cancelAnimationFrame(ST.raf);
    ST.root.classList.add('ocso-st-hidden');
  }
  function stageResume() {
    if (!ST || !ST.paused) return;
    ST.paused = false;
    ST.root.classList.remove('ocso-st-hidden');
    ST.last = performance.now();
    ST.raf = requestAnimationFrame(ST.frame);
  }

  // Each HTML strip has its own composited surface. SVG artwork stays stationary
  // inside it while the browser moves the strip, including across tile boundaries.
  var ST_LAYER_SPEED = { cloud: .012, mnt: .008, far: .016, hill: .026, cty: .055, mid: .1, tree: .32, side: .8, road: 1 };
  var stageMarkup = '';
  function composeStage(root) {
    var frame = root.querySelector('.ocso-st-landscape');
    var source = frame.firstElementChild;
    var nodes = Array.from(source.children);
    var defs = source.querySelector('defs');
    var strips = [];
    var stripBounds = new Map();
    nodes.filter(function (node) { return node.hasAttribute('data-repeat'); })
      .forEach(function (node) { stripBounds.set(node, node.getBBox()); });
    var fixed = null;
    var ns = source.namespaceURI;
    function svgLayer(wrapper, box) {
      var svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('viewBox', box);
      wrapper.appendChild(svg);
      return svg;
    }
    nodes.forEach(function (node) {
      if (node === defs) return;
      var period = Number(node.getAttribute('data-repeat'));
      if (period) {
        fixed = null;
        var strip = document.createElement('div');
        strip.className = 'ocso-st-strip';
        strip.id = node.id;
        node.removeAttribute('id');
        // Crop empty rows to keep the compositor textures small.
        var bounds = stripBounds.get(node);
        var top = Math.max(0, Math.floor(bounds.y) - 1);
        var bottom = Math.min(240, Math.ceil(bounds.y + bounds.height) + 1);
        var span = period + 480;
        strip.style.top = (top / 240 * 100) + '%';
        strip.style.width = (span / 480 * 100) + '%';
        var name = strip.id.slice('ocsoSt'.length).toLowerCase();
        strips.push({ element: strip, period: period, scale: -100 / span, speed: ST_LAYER_SPEED[name], drift: name === 'cloud' ? 1.2 : 0, x: 0 });
        var svg = svgLayer(strip, '0 ' + top + ' ' + span + ' ' + (bottom - top));
        svg.appendChild(node);
        frame.appendChild(strip);
      } else {
        // هر بخش متحرک در لایهٔ خودش: با هر فریم فقط کامیون دوباره کشیده شود، نه انبار و لایه‌های ثابت
        if (!fixed || node.id === 'ocsoStWhB' || node.id === 'ocsoStTruck' || node.id === 'ocsoStWhF' || (node.classList && node.classList.contains('ocso-truck-shade'))) {
          var layer = document.createElement('div');
          layer.className = 'ocso-st-layer';
          frame.appendChild(layer);
          fixed = svgLayer(layer, '0 0 480 240');
        }
        fixed.appendChild(node);
      }
    });
    // Keep definitions available to references across the inline SVGs.
    source.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    return strips;
  }

  function sceneLight(hour) {
    if (hour < 6 || hour >= 19) return 'night';
    return hour < 15 ? 'morning' : 'evening';
  }

  function syncSceneClock(s) {
    if (ST !== s) return;
    var now = new Date();
    var light = sceneLight(now.getHours());
    if (s.root.dataset.light !== light) s.root.dataset.light = light;
    s.clockTimer = setTimeout(function () { syncSceneClock(s); },
      60000 - now.getSeconds() * 1000 - now.getMilliseconds());
  }

  /* ================= صحنهٔ دوم: موشک کاغذی ================= */
  // دوربین در آسمان حرکت می‌کند، موشک از چپ وارد می‌شود، لای ابرها یک دور می‌چرخد و در پایان از سمت راست کادر خارج می‌شود
  // هر ۲۴ ساعت (ساعت ۰۰:۰۰ به وقت همین رایانه) صحنه عوض می‌شود: یک روز موشک، یک روز کامیون
  var SCENE_START = Date.UTC(2026, 11, 30); // ۲۰۲۶/۱۲/۳۰ روز موشک است
  function sceneOfDay() {
    var d = new Date();
    var days = Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - SCENE_START) / 86400000);
    return Math.abs(days % 2) === 0 ? 'plane' : 'truck';
  }

  /* ---------- زمان‌بندی صحنه (ثانیه) ---------- */
  var PP_IN = 0.55, PP_IN_DUR = 1.35;      // ورود موشک از چپ؛ پیش از آن فقط دوربین در آسمان حرکت می‌کند
  var PP_LOOP = 2.3, PP_LOOP_DUR = 1.6;    // یک چرخش کامل دور خودش
  var PP_GATE = 5.65;                       // خروج از کادر زودتر از این زمان شروع نمی‌شود (چرخش همیشه دیده می‌شود)
  var PP_EXIT = 1.6;                       // مدت خارج شدن از سمت راست
  var PP_HIT = 3.75;                        // بعد از چرخش ابر بزرگ می‌رسد، موشک دورخیز می‌کند و به دلش می‌زند
  var PP_HOME = { x: 196, y: 122 };        // جای موشک هنگام پرواز
  var PP_LOOP_H = 50;                      // بلندی حلقهٔ چرخش

  function clamp01(v) { return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function smooth(v) { v = clamp01(v); return v * v * (3 - 2 * v); }
  function mix(a, b, t) { return a + (b - a) * t; }
  function mixPts(a, b, t) { return a.map(function (p, i) { return [mix(p[0], b[i][0], t), mix(p[1], b[i][1], t)]; }); }
  var PP_FACE = {
    '#ffffff': [[255, 255, 255], [232, 237, 245]], '#eef2f7': [[248, 250, 253], [216, 224, 236]],
    '#d6deea': [[229, 235, 244], [181, 193, 213]], '#c3cede': [[208, 218, 233], [154, 170, 196]],
    '#f4f6f9': [[250, 251, 253], [214, 221, 232]]
  };  var PP_LIGHT = { morning: [1, 1, 1], evening: [1, 0.95, 0.9], night: [0.84, 0.9, 1] };
  var ppTex = {};
  function ppCanvas(w, h) { var cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; }
  function ppGrain() {
    if (ppTex.grain) return ppTex.grain;
    var cv = ppCanvas(128, 128), c = cv.getContext('2d'), n = ppNoise(131), im = c.createImageData(128, 128);
    for (var y = 0; y < 128; y++) for (var x = 0; x < 128; x++) {
      var i = (y * 128 + x) * 4, v = n(x / 1.6, y / 1.6, 3) - 0.5;
      im.data[i] = im.data[i + 1] = im.data[i + 2] = v > 0 ? 255 : 70;
      im.data[i + 3] = Math.min(34, Math.abs(v) * 90);
    }
    c.putImageData(im, 0, 0);
    c.lineWidth = 0.6;
    for (var k = 0; k < 90; k++) {
      var fx = (k * 47) % 128, fy = (k * 83) % 128;
      c.strokeStyle = k % 2 ? 'rgba(90,100,125,.12)' : 'rgba(255,255,255,.35)';
      c.beginPath(); c.moveTo(fx, fy); c.lineTo(fx + (k % 7) - 3, fy + (k % 5) - 2); c.stroke();
    }
    return (ppTex.grain = cv);
  }
  function ppPath(c, pts) {
    c.beginPath();
    for (var i = 0; i < pts.length; i++) c[i ? 'lineTo' : 'moveTo'](pts[i][0], pts[i][1]);
    c.closePath();
  }
  function ppPoly(c, pts, fill, stroke) {
    ppPath(c, pts);
    var face = PP_FACE[fill];
    if (fill) {
      if (face) {
        var xs = pts.map(function (p) { return p[0]; }), ys = pts.map(function (p) { return p[1]; });
        var g = c.createLinearGradient(Math.min.apply(null, xs), Math.min.apply(null, ys), Math.max.apply(null, xs), Math.max.apply(null, ys));
        var k = PP_LIGHT[c.ocsoLight] || PP_LIGHT.morning;
        face.forEach(function (col, i) { g.addColorStop(i, 'rgb(' + col.map(function (v, j) { return Math.round(v * k[j]); }).join(',') + ')'); });
        c.fillStyle = g;
      } else c.fillStyle = fill;
      c.fill();
      if (face) {
        if (!c.ocsoGrain) c.ocsoGrain = c.createPattern(ppGrain(), 'repeat');
        c.save(); c.clip(); c.scale(0.5, 0.5); c.globalAlpha *= 0.4; c.fillStyle = c.ocsoGrain; c.fillRect(-240, -240, 480, 480); c.restore();
        ppPath(c, pts);
      }
    }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = 0.6; c.lineJoin = 'round'; c.stroke(); }
  }
  function ppPrint(c, clip, rows, tilt) {
    c.save();
    ppPath(c, clip); c.clip();
    c.fillStyle = 'rgba(70,85,110,.22)';
    for (var i = 0; i < rows.length; i++) {
      c.save(); c.translate(rows[i][0], rows[i][1]); c.rotate(tilt);
      c.fillRect(0, 0, rows[i][2] * 0.6, 1.1); c.fillRect(rows[i][2] * 0.6 + 3, 0, rows[i][2] * 0.3, 1.1);
      c.restore();
    }
    c.restore();
  }
  function ppBall(c, t) {
    var from = [[58, 0], [30, -5], [-4, -20], [-44, -36], [-52, -18], [-60, -12], [-36, 4], [-30, 22], [-6, 13], [24, 7]];
    var to = [[20, 2], [13, -15], [-3, -20], [-12, -11], [-21, -5], [-17, 9], [-9, 12], [-3, 21], [9, 14], [17, 13]];
    var p = mixPts(from, to, t);
    ppPoly(c, p, '#f4f6f9', 'rgba(70,90,120,.6)');
    var mid = [mix(-10, 0, t), 0];
    ppPoly(c, [p[0], p[2], mid], '#d6deea', 'rgba(70,90,120,.35)');
    ppPoly(c, [p[4], p[6], mid], '#c3cede', 'rgba(70,90,120,.35)');
    ppPoly(c, [p[7], p[9], mid], '#e3e9f1', 'rgba(70,90,120,.35)');
  }
  function ppNoise(seed) {
    function h(x, y) {
      var n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177);
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    }
    // per: دورهٔ تکرار افقی (برای نوارهایی که باید بدون درز تکرار شوند)
    function v(x, y, per) {
      var xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
      var x0 = per ? ((xi % per) + per) % per : xi, x1 = per ? (x0 + 1) % per : xi + 1;
      fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
      var a = h(x0, yi), b = h(x1, yi), c = h(x0, yi + 1), d = h(x1, yi + 1);
      return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
    }
    return function (x, y, oct, per) {
      var s = 0, amp = 0.5, f = 1;
      for (var i = 0; i < oct; i++) { s += amp * v(x * f, y * f, per ? per * f : 0); f *= 2; amp *= 0.5; }
      return s / (1 - amp * 2);
    };
  }
  function ppGrad(c, x0, y0, x1, y1, cols) {
    var g = c.createLinearGradient(x0, y0, x1, y1);
    for (var i = 0; i < cols.length; i++) g.addColorStop(i / (cols.length - 1), cols[i]);
    return g;
  }

  // موشک کاغذی (فاکتورِ تاشده)؛ flap = بال‌زدن
  function ppPaper(c, flap) {
    var edge = 'rgba(70,90,135,.5)', w = flap || 0;
    var farW = [[58, 0], [-44, -36 - w], [-20, -3]];
    var keel = [[58, 0], [-40, 1], [-30, 22]];
    var near = [[58, 0], [-60, -12 + w * 0.7], [-36, 4]];
    ppPoly(c, farW, '#d6deea', edge);
    ppPoly(c, keel, '#c3cede', edge);
    ppPoly(c, near, '#ffffff', edge);
    ppPrint(c, near, [[-46, -9 + w * 0.6, 22], [-40, -6.5 + w * 0.5, 34], [-34, -3.5 + w * 0.4, 18], [-28, -0.5, 26]], -0.02);
    ppPrint(c, farW, [[-34, -27 - w * 0.6, 14], [-32, -22 - w * 0.5, 24], [-28, -17 - w * 0.4, 30], [-24, -12, 20]], 0.36);
    var og = c.createLinearGradient(-52, -10, 30, -2);
    og.addColorStop(0, '#d9560f'); og.addColorStop(1, '#ff9a45');
    ppPoly(c, [[30, -3 + w * 0.2], [-52, -11 + w * 0.7], [-47, -7 + w * 0.6]], og);
    c.lineCap = 'round';
    c.strokeStyle = '#ffffff'; c.lineWidth = 1.1;
    c.beginPath(); c.moveTo(58, 0); c.lineTo(near[1][0], near[1][1]); c.moveTo(58, 0); c.lineTo(farW[1][0], farW[1][1]); c.stroke();
    c.strokeStyle = 'rgba(60,80,115,.35)'; c.lineWidth = 0.7;
    c.beginPath(); c.moveTo(58, 0); c.lineTo(near[2][0], near[2][1]); c.stroke();
  }

  /* ---------- ابرهای حجم‌دار: از کره‌های تودرتو ساخته و نورپردازی می‌شوند؛ یک‌بار ساخته، بعد فقط جابه‌جا می‌شوند ---------- */
  function ppRand(seed) { var k = seed * 7919 + 13; return function () { k = (k * 16807) % 2147483647; return k / 2147483647; }; }

  function ppBlur(src, w, h, r, wrap) {
    var tmp = new Float32Array(w * h), out = new Float32Array(w * h), x, y, i, s, n = 2 * r + 1;
    function cx(v) { return wrap ? (v + w) % w : (v < 0 ? 0 : (v >= w ? w - 1 : v)); }
    function cy(v) { return v < 0 ? 0 : (v >= h ? h - 1 : v); }
    for (y = 0; y < h; y++) {
      for (s = 0, i = -r; i <= r; i++) s += src[y * w + cx(i)];
      for (x = 0; x < w; x++) { tmp[y * w + x] = s / n; s += src[y * w + cx(x + r + 1)] - src[y * w + cx(x - r)]; }
    }
    for (x = 0; x < w; x++) {
      for (s = 0, i = -r; i <= r; i++) s += tmp[cy(i) * w + x];
      for (y = 0; y < h; y++) { out[y * w + x] = s / n; s += tmp[cy(y + r + 1) * w + x] - tmp[cy(y - r) * w + x]; }
    }
    return out;
  }

  // puffs: [x, y, شعاع]؛ base = کف ابر؛ wrap = تکرار افقی بدون درز
  function ppBillow(w, h, puffs, seed, base, wrap) {
    var n = ppNoise(seed), N = w * h, x, y, i;
    var wx = new Float32Array(N), wy = new Float32Array(N), ins = new Float32Array(N), z = new Float32Array(N);
    var per = wrap ? w / 32 : 0, per2 = wrap ? w / 8 : 0;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x;
      wx[i] = (n(x / 32, y / 32, 3, per) - 0.5) * 17;
      wy[i] = (n(x / 32, y / 32 + 41, 3, per) - 0.5) * 17;
      ins[i] = -40;
    }
    puffs.forEach(function (p) {
      var r = p[2], x0 = Math.floor(p[0] - r - 16), x1 = Math.ceil(p[0] + r + 16);
      var y0 = Math.max(0, Math.floor(p[1] - r - 16)), y1 = Math.min(h - 1, Math.ceil(p[1] + r + 16));
      for (var yy = y0; yy <= y1; yy++) for (var xx = x0; xx <= x1; xx++) {
        var ax = wrap ? ((xx % w) + w) % w : xx;
        if (ax < 0 || ax >= w) continue;
        var j = yy * w + ax, dx = xx + wx[j] - p[0], dy = yy + wy[j] - p[1], d = Math.sqrt(dx * dx + dy * dy), e = r - d;
        if (e > ins[j]) ins[j] = e;
        if (e > 0) { var zz = Math.sqrt(r * r - d * d) + (p[1] / h) * 10; if (zz > z[j]) z[j] = zz; }
      }
    });
    var zs = ppBlur(ppBlur(z, w, h, 1, wrap), w, h, 1, wrap), zb = ppBlur(ppBlur(z, w, h, 11, wrap), w, h, 9, wrap);
    var a = new Float32Array(N), l = new Float32Array(N), rim = new Float32Array(N);
    var Lx = -0.46, Ly = -0.74, Lz = 0.49;
    function at(f, px, py) {
      px = wrap ? (px + w) % w : (px < 0 ? 0 : (px >= w ? w - 1 : px));
      return f[(py < 0 ? 0 : (py >= h ? h - 1 : py)) * w + px];
    }
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      i = y * w + x;
      var e = ins[i] + (n(x / 8, y / 8, 3, per2) - 0.5) * 8;
      var al = smooth((e + 1.5) / 4.5);
      al *= smooth((base + 14 - y + wy[i]) / 30);
      if (!wrap) al *= clamp01(Math.min(x, w - 1 - x) / 14);
      a[i] = al * clamp01(y / 6);
      if (!al) continue;
      var gx = (at(zs, x + 2, y) - at(zs, x - 2, y)) / 4 * 1.05 + (at(zb, x + 6, y) - at(zb, x - 6, y)) / 12 * 0.8;
      var gy = (at(zs, x, y + 2) - at(zs, x, y - 2)) / 4 * 1.05 + (at(zb, x, y + 6) - at(zb, x, y - 6)) / 12 * 0.8;
      var len = Math.sqrt(gx * gx + gy * gy + 1), diff = (-gx * Lx - gy * Ly + Lz) / len;
      var low = smooth((y / h - 0.42) / 0.4);
      l[i] = clamp01(0.42 + diff * 0.6 - low * 0.38 - clamp01((zb[i] - zs[i]) / 22) * 0.24);
      rim[i] = clamp01(diff) * (1 - smooth(e / 13)) * (1 - low);
    }
    return { w: w, h: h, a: a, l: l, rim: rim };
  }

  function ppCumulus(seed, w, h) {
    var r = ppRand(seed), puffs = [], base = h * 0.76, mains = 9, i, j;
    var lean = 0.36 + r() * 0.28;
    for (i = 0; i < mains; i++) {
      var t = i / (mains - 1), env = Math.max(0, 1 - Math.pow(Math.abs(t - lean) / 0.68, 2));
      var R = h * (0.09 + 0.23 * env) * (0.82 + r() * 0.34);
      var px = w * (0.15 + 0.7 * t) + (r() - 0.5) * 18, py = Math.max(R + 14, base - R * 0.5 - env * h * (0.06 + 0.2 * r()));
      puffs.push([px, py, R]);
      for (j = 0; j < 6; j++) {
        var an = Math.PI * (1.08 + 0.84 * (j + r() * 0.8) / 6), sr = R * (0.26 + r() * 0.22);
        var sx = px + Math.cos(an) * R * 0.86, sy = py + Math.sin(an) * R * 0.86;
        puffs.push([sx, Math.max(sr + 9, sy), sr]);
      }
    }
    return ppBillow(w, h, puffs, seed, base, false);
  }

  // دریای ابر زیر موشک؛ از چپ و راست بدون درز تکرار می‌شود
  function ppSea(seed) {
    var w = 960, h = 160, r = ppRand(seed), puffs = [], i, j;
    for (i = 0; i < 26; i++) {
      var R = 22 + r() * r() * 38, px = i * w / 26 + r() * 24, py = 76 + r() * 26;
      puffs.push([px, py, R]);
      for (j = 0; j < 4; j++) {
        var an = Math.PI * (1.15 + 0.7 * (j + r()) / 4);
        puffs.push([px + Math.cos(an) * R * 0.85, py + Math.sin(an) * R * 0.85, R * (0.28 + r() * 0.2)]);
      }
    }
    for (i = 0; i < 20; i++) puffs.push([i * 48 + r() * 20, 148 + r() * 14, 52 + r() * 14]);
    return ppBillow(w, h, puffs, seed, h + 60, true);
  }

  function ppWisp(seed) {
    var w = 420, h = 110, n = ppNoise(seed), a = new Float32Array(w * h), x, y;
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var dx = (x - w / 2) / (w / 2), dy = (y - h / 2) / (h / 2), e = 1 - dx * dx - dy * dy;
      if (e <= 0) continue;
      var wy = y + (n(x / 90, y / 40, 3) - 0.5) * 50 - dx * dx * 16;
      a[y * w + x] = smooth(e * clamp01((n(x / 120, wy / 13, 5) - 0.4) * 3));
    }
    return { w: w, h: h, a: a, l: null, rim: null };
  }

  function ppTint(m, pal) {
    var cv = ppCanvas(m.w, m.h), c = cv.getContext('2d'), im = c.createImageData(m.w, m.h), p = im.data;
    for (var i = 0; i < m.a.length; i++) {
      if (!m.a[i]) continue;
      var t = m.l ? m.l[i] : 1, rm = m.rim ? m.rim[i] : 0;
      var low = m.l ? smooth((((i / m.w) | 0) / m.h - 0.56) / 0.26) * 0.45 : 0;
      for (var j = 0; j < 3; j++) {
        var v = t < 0.55 ? mix(pal.shade[j], pal.mid[j], smooth(t / 0.55)) : mix(pal.mid[j], pal.lit[j], smooth((t - 0.55) / 0.42));
        v = mix(v, pal.bounce[j], low);
        p[i * 4 + j] = mix(v, pal.rim[j], rm * 0.85);
      }
      p[i * 4 + 3] = m.a[i] * 255;
    }
    c.putImageData(im, 0, 0);
    return cv;
  }

  var ppMasks = null, ppTinted = {};
  var PP_PAL = {
    morning: { sky: ['#1b56c4', '#3a8ae8', '#86c8f8', '#d8f0fc', '#ffeccf'], shade: [126, 156, 222], mid: [200, 218, 250], lit: [255, 253, 249], rim: [255, 244, 214], bounce: [214, 200, 240], sun: '255,240,190', haze: '255,236,214' },
    evening: { sky: ['#2b2f72', '#6a55a6', '#d97ba6', '#ffac7e', '#ffdf9e'], shade: [112, 80, 150], mid: [222, 132, 156], lit: [255, 214, 176], rim: [255, 236, 170], bounce: [255, 150, 130], sun: '255,194,120', haze: '255,176,140' },
    night: { sky: ['#050a24', '#0e1b4a', '#22387a', '#43589c', '#7a78b4'], shade: [28, 40, 88], mid: [66, 86, 148], lit: [156, 178, 232], rim: [220, 232, 255], bounce: [86, 74, 140], sun: '190,208,255', haze: '130,130,200' }
  };

  function ppClouds(light) {
    if (!ppMasks) ppMasks = {
      cum: [ppCumulus(3, 440, 260), ppCumulus(8, 440, 260), ppCumulus(21, 440, 260), ppCumulus(34, 440, 260)],
      wisp: [ppWisp(5), ppWisp(17)],
      sea: [ppSea(4), ppSea(15)]
    };
    var key = PP_PAL[light] ? light : 'morning';
    if (!ppTinted[key]) {
      var tint = function (m) { return ppTint(m, PP_PAL[key]); };
      ppTinted[key] = { cum: ppMasks.cum.map(tint), wisp: ppMasks.wisp.map(tint), sea: ppMasks.sea.map(tint) };
    }
    return ppTinted[key];
  }

  // هر ابر: [جا، ارتفاع، پهنا، ارتفاع تصویر، شمارهٔ شکل]؛ speed نسبت به سرعت موشک (عمق)
  function ppLayer(c, imgs, list, scroll, speed, span, alpha) {
    if (alpha <= 0) return;
    c.save();
    c.globalAlpha = alpha;
    for (var i = 0; i < list.length; i++) {
      var q = list[i];
      var x = (((q[0] - scroll * speed + 440) % span) + span) % span - 440;
      if (x < 500 && x + q[2] > -20) c.drawImage(imgs[q[4]], x, q[1], q[2], q[3]);
    }
    c.restore();
  }
  function ppSeaLayer(c, img, scroll, speed, y, h, alpha) {
    var w = 960, x = -(((scroll * speed) % w) + w) % w - 12;
    c.save();
    c.globalAlpha = alpha;
    for (; x < 500; x += w - 0.6) c.drawImage(img, x, y, w, h);
    c.restore();
  }

  var PP_CIRRUS = [[10, 10, 300, 70, 0], [430, 46, 240, 50, 1]];
  var PP_HORIZON = [[20, 130, 96, 57, 2], [150, 142, 70, 41, 0], [300, 126, 120, 71, 1], [470, 140, 84, 50, 3], [610, 132, 104, 61, 0]];
  var PP_FAR = [[250, 74, 150, 89, 1], [560, 102, 128, 76, 3], [820, 66, 110, 65, 2]];
  var PP_MID = [[300, -6, 215, 127, 0], [-64, 62, 190, 112, 2], [690, 48, 250, 148, 1], [1040, 10, 180, 106, 3]];
  var PP_NEAR = [[470, 146, 360, 213, 3], [1120, -100, 330, 195, 1], [1700, 138, 400, 236, 0]];
  var PP_FRONT = [[240, 150, 380, 100, 0], [900, 0, 330, 86, 1], [1500, 120, 450, 122, 1]];

  // ستارهٔ چهارپر برای برق‌ها
  function ppStar(c, x, y, r, color, alpha, rot) {
    if (alpha <= 0 || r <= 0) return;
    c.save();
    c.translate(x, y); c.rotate(rot || 0);
    c.globalAlpha *= alpha * 0.28; c.fillStyle = color;
    c.beginPath(); c.arc(0, 0, r * 0.9, 0, 7); c.fill();
    c.globalAlpha /= 0.28;
    c.beginPath(); c.moveTo(0, -r);
    c.quadraticCurveTo(r * 0.14, -r * 0.14, r, 0); c.quadraticCurveTo(r * 0.14, r * 0.14, 0, r);
    c.quadraticCurveTo(-r * 0.14, r * 0.14, -r, 0); c.quadraticCurveTo(-r * 0.14, -r * 0.14, 0, -r);
    c.fill();
    c.restore();
  }
  function ppGlow(c, x, y, r, rgb, a) {
    var g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // پرتوهای نرم خورشید
  function ppRays(c, x, y, rgb, time) {
    c.save();
    c.globalCompositeOperation = 'screen';
    c.translate(x, y);
    for (var i = 0; i < 11; i++) {
      var a = i * Math.PI * 2 / 11 + time * 0.03 + Math.sin(i * 7.1) * 0.2, wide = 0.05 + (i % 3) * 0.035;
      var g = c.createRadialGradient(0, 0, 14, 0, 0, 280);
      g.addColorStop(0, 'rgba(' + rgb + ',' + (0.13 + 0.05 * Math.sin(time * 0.9 + i * 2)).toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
      c.fillStyle = g;
      c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 280, a - wide, a + wide); c.closePath(); c.fill();
    }
    c.restore();
  }

  function ppSetup(s) {
    var cv = document.createElement('canvas');
    cv.style.cssText = 'display:block;width:100%;height:100%';
    var frame = s.root.querySelector('.ocso-st-landscape');
    frame.appendChild(cv);
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    var cssW = frame.clientWidth || 458;
    cv.width = Math.round(cssW * dpr);
    cv.height = Math.round(cssW * dpr / 2);
    var c = cv.getContext('2d');
    ppClouds(s.root.dataset.light || sceneLight(new Date().getHours()));
    s.pp = {
      c: c, k: cv.width / 480, scroll: 0, spd: s.rm ? 60 : 120,
      x: s.rm ? PP_HOME.x : -110, y: PP_HOME.y, ang: 0, sx: 1, sy: 1,
      pitch: 0, om: 0, flex: 0, fall: false, vx: 0, trail: [], sparks: [], mist: [], vapor: null, vaporDone: false, emit: 0, ring: -1, ringX: 0, ringY: 0, from: null, crumple: 0, vy: 0
    };
  }

  function ppDraw(s, light) {
    var p = s.pp, c = p.c, key = PP_PAL[light] ? light : 'morning', pal = PP_PAL[key], im = ppClouds(key), night = key === 'night', i, q;
    var el = s.el, intro = s.rm ? 0 : 1 - smooth(el / 2.4);
    var camY = intro * 30 + (s.rm ? 0 : Math.sin(el * 0.8) * 2.2), zoom = 1 + intro * 0.09;
    function depth(d, fn) { c.save(); c.translate(0, camY * d); fn(); c.restore(); }
    var calm = s.rm ? 1 : 1 - smooth((el - PP_HIT + 0.3) / 0.6) * (1 - smooth((el - PP_HIT - 2.6) / 0.9));

    c.setTransform(p.k, 0, 0, p.k, 0, 0);
    c.imageSmoothingQuality = 'high';
    c.save();
    c.translate(240, 120); c.scale(zoom, zoom); c.translate(-240, -120);

    // آسمان
    var g = c.createLinearGradient(0, -20 + camY * 0.3, 0, 230 + camY * 0.3);
    [0, 0.3, 0.6, 0.8, 1].forEach(function (st, k) { g.addColorStop(st, pal.sky[k]); });
    c.fillStyle = g; c.fillRect(-30, -30, 540, 300);
    if (night) {
      for (i = 0; i < 70; i++) {
        var tw = 0.45 + 0.45 * Math.sin(el * 2.2 + i * 1.9), sx0 = (i * 137.5) % 478, sy0 = (i * 61.8) % 150 + 3 + camY * 0.15;
        if (i % 11 === 0) ppStar(c, sx0, sy0, 4.2, '#f4f6ff', tw + 0.1);
        else { c.globalAlpha = tw; c.fillStyle = '#e8edff'; c.fillRect(sx0, sy0, i % 4 ? 0.8 : 1.3, i % 4 ? 0.8 : 1.3); c.globalAlpha = 1; }
      }
    }

    // خورشید یا ماه
    var sx = 72, sy = (key === 'evening' ? 96 : 44) + camY * 0.2, sc = pal.sun;
    ppGlow(c, sx, sy, night ? 90 : 210, sc, night ? 0.34 : 0.72);
    ppGlow(c, sx, sy, night ? 34 : 56, sc, night ? 0.45 : 0.9);
    if (!night) ppRays(c, sx, sy, sc, s.rm ? 0 : el);
    c.fillStyle = night ? '#f3f1ff' : '#fffef4';
    c.beginPath(); c.arc(sx, sy, night ? 13 : 15, 0, 7); c.fill();
    if (night) {
      c.fillStyle = 'rgba(150,160,205,.32)';
      [[-4, -4, 3], [4, 2, 3.6], [-3, 6, 1.8], [6, -6, 1.4]].forEach(function (m) { c.beginPath(); c.arc(sx + m[0], sy + m[1], m[2], 0, 7); c.fill(); });
      var sh = (el + 3.2) % 4.5;
      if (sh < 0.6 && !s.rm) {
        var hx = 440 - sh * 200, hy = 20 + sh * 80;
        c.strokeStyle = ppGrad(c, hx, hy, hx + 48, hy - 19, ['rgba(255,255,255,' + Math.sin(sh / 0.6 * Math.PI).toFixed(3) + ')', 'rgba(255,255,255,0)']);
        c.lineWidth = 1.4; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + 48, hy - 19); c.stroke();
      }
    } else {
      // رنگین‌کمان محو و دوردست
      var rb = smooth((el - 1.2) / 2) * (key === 'morning' ? 0.13 : 0.08);
      ['255,120,140', '255,180,100', '255,236,130', '150,230,160', '130,190,255', '185,150,255'].forEach(function (col, k) {
        c.strokeStyle = 'rgba(' + col + ',' + rb.toFixed(3) + ')'; c.lineWidth = 4.2;
        c.beginPath(); c.arc(392, 232 + camY * 0.3, 150 - k * 4, Math.PI * 1.04, Math.PI * 1.96); c.stroke();
      });
    }

    // از دور به نزدیک؛ هر چه نزدیک‌تر، بزرگ‌تر و سریع‌تر
    depth(0.2, function () { ppLayer(c, im.wisp, PP_CIRRUS, p.scroll, 0.05, 920, night ? 0.25 : 0.6); });
    depth(0.35, function () { ppLayer(c, im.cum, PP_HORIZON, p.scroll, 0.08, 940, 0.55); });
    // مه افق: ابرهای دور در رنگ آسمان حل می‌شوند
    var hz = c.createLinearGradient(0, 110, 0, 240);
    hz.addColorStop(0, 'rgba(' + pal.haze + ',0)'); hz.addColorStop(0.65, 'rgba(' + pal.haze + ',.42)'); hz.addColorStop(1, 'rgba(' + pal.haze + ',.2)');
    c.fillStyle = hz; c.fillRect(-30, 110, 540, 160);
    depth(0.5, function () { ppSeaLayer(c, im.sea[0], p.scroll, 0.17, 168, 92, 0.7); });
    depth(0.6, function () { ppLayer(c, im.cum, PP_FAR, p.scroll, 0.22, 1000, 0.8 * (0.35 + 0.65 * calm)); });
    depth(0.9, function () { ppLayer(c, im.cum, PP_MID, p.scroll, 0.5, 1350, 0.98 * calm); });
    depth(1.25, function () { ppSeaLayer(c, im.sea[1], p.scroll, 0.8, 188, 112, 1); });

    // ردّ پرواز: نوار نرم و گرد جادویی
    if (p.trail.length > 1) {
      c.save();
      c.lineCap = 'round';
      for (i = 1; i < p.trail.length; i++) {
        var life = clamp01(1 - p.trail[i].age / 0.75), a0 = p.trail[i - 1], a1 = p.trail[i];
        c.beginPath(); c.moveTo(a0.x, a0.y); c.lineTo(a1.x, a1.y);
        c.strokeStyle = 'rgba(255,255,255,' + (life * 0.16).toFixed(3) + ')'; c.lineWidth = 3 + life * 6; c.stroke();
        c.strokeStyle = 'rgba(255,' + (night ? '236,255,' : '250,225,') + (life * 0.75).toFixed(3) + ')'; c.lineWidth = life * 2.2; c.stroke();
      }
      c.restore();
    }
    for (i = 0; i < p.sparks.length; i++) {
      q = p.sparks[i];
      var k = q.age / q.life;
      ppStar(c, q.x, q.y, q.r * Math.sin(Math.PI * clamp01(k * 0.85 + 0.12)), q.col, 1 - k * k, q.age * 2.5);
    }
    if (p.ring >= 0) {
      var rk = p.ring / 0.55;
      c.strokeStyle = 'rgba(255,255,255,' + ((1 - rk) * 0.85).toFixed(3) + ')';
      c.lineWidth = 2.4 * (1 - rk) + 0.3;
      c.beginPath(); c.arc(p.ringX, p.ringY, 14 + 42 * (1 - Math.pow(1 - rk, 3)), 0, 7); c.stroke();
    }

    // خطوط سرعت هنگام جهش پایانی
    var dashing = el > PP_HIT + 0.65 && el < PP_HIT + 1.35 && (s.mode === 'run' || s.mode === 'finish');
    if ((s.mode === 'exit' || dashing) && !s.rm) {
      var va = dashing ? Math.sin(Math.PI * (el - PP_HIT - 0.65) / 0.7) : smooth((s.t / PP_EXIT - 0.3) / 0.3);
      c.lineCap = 'round'; c.lineWidth = 1.4;
      for (i = 0; i < 7; i++) {
        var lx = p.x - 70 - ((el * 260 + i * 53) % 90), ly = p.y - 26 + i * 8.5;
        c.strokeStyle = ppGrad(c, lx - 38, ly, lx, ly, ['rgba(255,255,255,0)', 'rgba(255,255,255,' + (va * 0.8).toFixed(3) + ')']);
        c.beginPath(); c.moveTo(lx - 38, ly); c.lineTo(lx, ly); c.stroke();
      }
    }

    c.ocsoLight = key;
    c.save();
    c.translate(p.x, p.y); c.rotate(p.ang);
    ppGlow(c, 0, 0, 66, night ? '180,200,255' : '255,255,255', night ? 0.24 : 0.3);
    c.scale(0.86 * p.sx, 0.86 * p.sy);
    if (p.crumple > 0) ppBall(c, p.crumple);
    else {
      c.shadowColor = 'rgba(25,45,110,.35)'; c.shadowBlur = 7 * p.k; c.shadowOffsetY = 5 * p.k;
      ppPath(c, [[58, 0], [-60, -12], [-30, 22]]); c.fillStyle = '#dfe5f0'; c.fill();
      c.shadowColor = 'transparent';
      ppPaper(c, s.rm ? 0 : p.flex);
      // برق نوک موشک
      var gl = (el % 1.6) / 0.45;
      if (gl < 1 && !s.rm && el > 1.8) ppStar(c, 52, -2, 11 * Math.sin(Math.PI * gl), '#ffffff', 1, gl * 1.4);
    }
    c.restore();

    ppDrawVapor(c, p, pal);

    depth(1.6, function () {
      ppLayer(c, im.cum, PP_NEAR, p.scroll, 1.3, 2300, 0.97 * calm);
      ppLayer(c, im.wisp, PP_FRONT, p.scroll, 2.2, 2000, night ? 0.35 : 0.55);
    });

    // ذرات نور معلق (بوکه)
    if (!s.rm) for (i = 0; i < 12; i++) {
      var bx = 500 - ((p.scroll * (0.25 + (i % 3) * 0.2) + i * 97) % 520), by = (i * 71) % 210 + 12 + Math.sin(el * 1.4 + i) * 5;
      ppGlow(c, bx, by, 2.5 + (i % 4), sc, (0.3 + 0.3 * Math.sin(el * 2 + i * 2.3)).toFixed(3));
    }
    c.restore();

    // هالهٔ لنز و تیرگی نرم گوشه‌ها
    if (!night) {
      [[0.55, 9, '150,210,255'], [1.0, 20, '255,190,230'], [1.5, 6, '255,240,190']].forEach(function (f) {
        ppGlow(c, sx + (240 - sx) * f[0], sy + (120 - sy) * f[0], f[1], f[2], 0.16);
      });
    }
    var vg = c.createRadialGradient(240, 112, 150, 240, 112, 310);
    vg.addColorStop(0, 'rgba(20,20,80,0)'); vg.addColorStop(1, 'rgba(20,20,80,.24)');
    c.fillStyle = vg; c.fillRect(0, 0, 480, 240);
    // باز شدن نرم صحنه
    if (el < 0.45 && !s.rm) { c.fillStyle = 'rgba(255,255,255,' + (1 - smooth(el / 0.45)).toFixed(3) + ')'; c.fillRect(0, 0, 480, 240); }
  }

  function ppEnd(s, ok) {
    s.mode = 'hold'; s.t = 0;
    s.root.setAttribute('data-st', ok ? 'ok' : 'err');
    s.badge.innerHTML = ok ? ICO.ok : '<svg viewBox="0 0 24 24"><path d="M12 6.5v7M12 17.5h.01"/></svg>';
    stageSetText(ok ? 'عملیات با موفقیت انجام شد' : 'نیازمند بررسی');
  }

  function ppSpark(p, x, y, vx, vy, r) {
    var cols = ['#ffffff', '#fff1a8', '#ffd86b', '#ffc3ec', '#bfe9ff'];
    p.sparks.push({ x: x, y: y, vx: vx, vy: vy, r: r, age: 0, life: 0.55 + Math.random() * 0.55, col: cols[(Math.random() * cols.length) | 0] });
  }

  /* ---------- فیزیک پرواز ---------- */
  // زاویهٔ مسیر در حلقه: ورود و خروج نرم، تندترین خم در بالای حلقه (حلقهٔ اشکی‌شکل مثل پرواز واقعی)
  function ppPhi(q) { return Math.PI * 2 * (q - Math.sin(Math.PI * 2 * q) / (Math.PI * 2) * 0.82); }
  var ppPath_ = null;
  // مسیر حلقه از انتگرال سرعت: هنگام اوج‌گیری کند و هنگام پایین‌آمدن تند (تبدیل سرعت به ارتفاع)
  function ppLoopAt(q) {
    if (q <= 0 || q >= 1) return [0, 0];
    var N = 160, i;
    if (!ppPath_) {
      var X = [0], Y = [0], top = 0;
      for (i = 1; i <= N; i++) {
        var f = ppPhi((i - 0.5) / N), v = 1 - 0.42 * (1 - Math.cos(f)) / 2;
        X.push(X[i - 1] + v * Math.cos(f)); Y.push(Y[i - 1] - v * Math.sin(f));
      }
      var dx = X[N], dy = Y[N];
      for (i = 0; i <= N; i++) { X[i] -= dx * i / N; Y[i] -= dy * i / N; top = Math.min(top, Y[i]); }
      var k = PP_LOOP_H / -top;
      ppPath_ = X.map(function (x, j) { return [x * k, Y[j] * k]; });
    }
    var t = q * N, n = Math.floor(t), r = t - n;
    return [mix(ppPath_[n][0], ppPath_[n + 1][0], r), mix(ppPath_[n][1], ppPath_[n + 1][1], r)];
  }

  // مسیر پایه (بدون حلقه): ورود فنری، نوسان هوا، شیرجهٔ کوتاه پیش از حلقه و آرام‌گرفتن بعد از آن
  function ppBase(t) {
    var a = Math.max(0, t - PP_IN), settle = smooth(a / 1.2);
    var x = PP_HOME.x - 306 * Math.exp(-3.1 * a) * (Math.cos(2.1 * a) + 1.4 * Math.sin(2.1 * a))
          + (Math.sin(t * 0.83) * 7 + Math.sin(t * 1.9 + 2) * 2) * settle;
    var y = PP_HOME.y + 36 * Math.exp(-2.1 * a) * Math.cos(2.7 * a)
          + (Math.sin(t * 2.05) * 4.6 + Math.sin(t * 4.3 + 1) * 1.2) * settle;
    var d = (t - (PP_LOOP - 0.1)) / 0.22;
    y += 9 * Math.exp(-d * d);                       // شیرجه برای گرفتن سرعت
    var after = t - (PP_LOOP + PP_LOOP_DUR);
    if (after > 0) y += 9 * Math.exp(-after * 2.6) * Math.sin(after * 6.5) * smooth(after / 0.12);
    var d = t - PP_HIT;                              // عقب می‌رود، با جهش از ابر رد می‌شود و اگر کار طول کشید آرام برمی‌گردد
    x += (-128 * smooth((d - 0.1) / 0.6) + 342 * Math.pow(smooth((d - 0.7) / 0.8), 1.15)) * (1 - smooth((d - 3.2) / 1.6));
    return [x, y];
  }

  /* ---------- ابر بخارگونه: با رد شدن موشک شکافته، کشیده و پراکنده می‌شود ---------- */
  var PP_VW = 456, PP_VH = 216, PP_CELL = 12, PP_VC = 190;   // PP_VC = مرکز ابر در بوم (سمت راست جا برای بخار کشیده‌شده)
  function ppVapor(img) {
    var src = ppCanvas(PP_VW, PP_VH), sc = src.getContext('2d');
    sc.drawImage(img, 56, 26, 268, 164);
    var cv = ppCanvas(PP_VW, PP_VH), c = cv.getContext('2d');
    var gw = PP_VW / PP_CELL + 1, gh = PP_VH / PP_CELL + 1, n = ppNoise(77), N = PP_VW * PP_VH;
    var tx = new Float32Array(N), ty = new Float32Array(N);
    for (var y = 0; y < PP_VH; y++) for (var x = 0; x < PP_VW; x++) {
      tx[y * PP_VW + x] = (n(x / 26, y / 11, 3) - 0.5) * 2;
      ty[y * PP_VW + x] = (n(x / 19 + 30, y / 19, 3) - 0.5) * 2;
    }
    function field() { return new Float32Array(gw * gh); }
    return {
      cv: cv, c: c, src: sc.getImageData(0, 0, PP_VW, PP_VH).data, out: c.createImageData(PP_VW, PP_VH),
      gw: gw, gh: gh, dx: field(), dy: field(), vx: field(), vy: field(), th: field(), to: field(), tx: tx, ty: ty,
      x: 660, y: 120, last: null, inside: false, cargo: 0
    };
  }

  // موشک از نقطهٔ a به b (در مختصات ابر) رفته است: بخار اطراف مسیر را با خود می‌کشد و از دو طرف کنار می‌زند
  function ppStir(v, a, b, dt) {
    var sx = b[0] - a[0], sy = b[1] - a[1], len2 = sx * sx + sy * sy || 1, rvx = sx / dt, rvy = sy / dt;
    for (var j = 0; j < v.gh; j++) for (var i = 0; i < v.gw; i++) {
      var k = j * v.gw + i, px = i * PP_CELL, py = j * PP_CELL;
      var u = clamp01(((px - a[0]) * sx + (py - a[1]) * sy) / len2);
      var ox = px - a[0] - sx * u, oy = py - a[1] - sy * u, d = Math.sqrt(ox * ox + oy * oy);
      if (d > 52) continue;
      var w = smooth(1 - d / 52), mixIn = Math.min(1, dt * 11) * w, side = oy < 0 ? -1 : 1;
      v.vx[k] += (rvx * 0.62 - v.vx[k]) * mixIn;
      v.vy[k] += (rvy * 0.5 - v.vy[k]) * mixIn + side * w * Math.min(1, d / 10) * 620 * dt;
      v.to[k] = Math.max(v.to[k], smooth(1 - d / 34) * 0.78);
    }
  }

  function ppVaporStep(v, dt) {
    var damp = Math.exp(-dt * 2.3), open = 1 - Math.exp(-dt * 2.6);
    for (var k = 0; k < v.dx.length; k++) {
      v.dx[k] = Math.max(-130, Math.min(130, v.dx[k] + v.vx[k] * dt));
      v.dy[k] = Math.max(-60, Math.min(60, v.dy[k] + v.vy[k] * dt));
      v.vx[k] *= damp; v.vy[k] *= damp;
      v.th[k] += (v.to[k] - v.th[k]) * open;       // تونل با کمی تأخیر باز می‌شود تا موشک اول در ابر گم شود
    }
  }

  // هر پیکسل را از جای قبلی‌اش برمی‌داریم (جابه‌جایی + آشفتگی ریز برای رشته‌رشته شدن)
  function ppVaporPaint(v) {
    var S = v.src, O = v.out.data, W = PP_VW, H = PP_VH, gw = v.gw, x, y;
    for (y = 0; y < H; y++) {
      var gy = y / PP_CELL, j = gy | 0, fy = gy - j;
      for (x = 0; x < W; x++) {
        var gx = x / PP_CELL, i = gx | 0, fx = gx - i, k = j * gw + i, o = (y * W + x) * 4, p = y * W + x;
        var w0 = (1 - fx) * (1 - fy), w1 = fx * (1 - fy), w2 = (1 - fx) * fy, w3 = fx * fy;
        var dx = v.dx[k] * w0 + v.dx[k + 1] * w1 + v.dx[k + gw] * w2 + v.dx[k + gw + 1] * w3;
        var dy = v.dy[k] * w0 + v.dy[k + 1] * w1 + v.dy[k + gw] * w2 + v.dy[k + gw + 1] * w3;
        var th = v.th[k] * w0 + v.th[k + 1] * w1 + v.th[k + gw] * w2 + v.th[k + gw + 1] * w3;
        var turb = Math.min(22, (Math.abs(dx) + Math.abs(dy)) * 0.42);
        var X = x - dx + v.tx[p] * turb, Y = y - dy + v.ty[p] * turb;
        if (X < 0 || Y < 0 || X >= W - 1 || Y >= H - 1) { O[o + 3] = 0; continue; }
        var xi = X | 0, yi = Y | 0, ax = X - xi, ay = Y - yi, q = (yi * W + xi) * 4;
        var a = (1 - ax) * (1 - ay), b = ax * (1 - ay), c = (1 - ax) * ay, d = ax * ay, r = q + W * 4;
        var al = S[q + 3] * a + S[q + 7] * b + S[r + 3] * c + S[r + 7] * d;
        if (al < 1) { O[o + 3] = 0; continue; }
        var best = S[q + 3] ? q : (S[q + 7] ? q + 4 : (S[r + 3] ? r : r + 4));
        O[o] = S[best]; O[o + 1] = S[best + 1]; O[o + 2] = S[best + 2];
        O[o + 3] = al * (1 - th * (0.82 + 0.3 * v.ty[p])) * (1 - Math.min(0.45, turb / 55));
      }
    }
    v.c.putImageData(v.out, 0, 0);
  }

  function ppMist(p, x, y, vx, vy, r, life) { p.mist.push({ x: x, y: y, vx: vx, vy: vy, r: r, age: 0, life: life }); }

  function ppPunch(s, dt) {
    var p = s.pp, i, q;
    for (i = p.mist.length - 1; i >= 0; i--) {
      q = p.mist[i];
      q.age += dt; q.x += q.vx * dt; q.y += q.vy * dt;
      q.vx += (-70 - q.vx) * (1 - Math.exp(-dt * 2.4)); q.vy *= Math.exp(-dt * 2); q.r += 17 * dt;
      if (q.age > q.life) p.mist.splice(i, 1);
    }
    if (s.rm || s.el < PP_HIT) return;
    if (!p.vapor) {
      if (p.vaporDone) return;
      p.vapor = ppVapor(ppClouds(s.root.dataset.light || 'morning').cum[0]);
    }
    var v = p.vapor;
    // ابر از راست می‌رسد، وسط کادر می‌ماند تا عبور دیده شود و بعد رد می‌شود
    var t = s.el - PP_HIT;
    v.x = 240 + 420 * Math.pow(1 - clamp01(t / 0.85), 2.2) - Math.max(0, t - 0.85) * 14 - Math.pow(Math.max(0, t - 2.3), 2) * 160;
    if (v.x < -320) { p.vapor = null; p.vaporDone = true; return; }
    var lx = p.x - (v.x - PP_VC), ly = p.y - (v.y - PP_VH / 2);
    var hit = t > 0.65 && t < 2.2 && lx > 40 && lx < 440 && ly > 30 && ly < 190 && !p.fall;
    if (hit && v.last) ppStir(v, v.last, [lx, ly], dt);
    v.last = [lx, ly];
    var nose = lx + 30, deep = hit && nose > 78 && nose < 305;
    if (deep && !v.inside) {                       // لحظهٔ برخورد: تکه‌های بخار به عقب و اطراف می‌پاشند
      for (i = 0; i < 14; i++) {
        var side = i % 2 ? 1 : -1;
        ppMist(p, p.x + 34 + Math.random() * 16, p.y + side * Math.random() * 16, -200 - Math.random() * 110, side * (20 + Math.random() * 80), 6 + Math.random() * 9, 0.45 + Math.random() * 0.4);
      }
    }
    if (!deep && v.inside && lx > PP_VC) v.cargo = 0.55;     // بیرون آمد: بخار را دنبال خود می‌کشد
    v.inside = deep;
    if (v.cargo > 0) {
      var f = v.cargo / 0.55;
      v.cargo -= dt;
      for (i = 0; i < 3; i++) if (Math.random() < f * dt * 42) {
        ppMist(p, p.x - 34 - Math.random() * 30, p.y + (Math.random() - 0.5) * 30, -60 + Math.random() * 120 * f, (Math.random() - 0.5) * 34, 5 + Math.random() * 10 * f, 0.6 + Math.random() * 0.7);
      }
    }
    ppVaporStep(v, dt);
    ppVaporPaint(v);
  }

  function ppDrawVapor(c, p, pal) {
    var v = p.vapor, i, q;
    if (v) c.drawImage(v.cv, v.x - PP_VC, v.y - PP_VH / 2);
    var rgb = pal.lit[0] + ',' + pal.lit[1] + ',' + pal.lit[2];
    for (i = 0; i < p.mist.length; i++) {
      q = p.mist[i];
      var k = q.age / q.life;
      ppGlow(c, q.x, q.y, q.r, rgb, (0.78 * (1 - k) * smooth(k * 6 + 0.2)).toFixed(3));
    }
  }

  // دماغهٔ موشک با اینرسی دنبال جهت حرکت می‌رود؛ بال‌ها زیر فشار خم می‌شوند
  function ppAttitude(p, target, load, el, dt) {
    var left = dt;
    while (left > 0) {
      var h = Math.min(left, 0.012);
      p.om += ((target - p.pitch) * 130 - p.om * 16) * h;
      p.pitch += p.om * h;
      left -= h;
    }
    var bend = Math.max(-4, Math.min(6, load)) + Math.sin(el * 27) * 0.45 + Math.sin(el * 17 + 1) * 0.3;
    p.flex += (bend - p.flex) * (1 - Math.exp(-dt * 18));
  }

  // جای موشک هنگام ورود، پرواز و چرخش
  function ppFlight(p, el, dt, rm) {
    if (rm) { p.x = PP_HOME.x; p.y = PP_HOME.y; p.ang = 0; p.sx = p.sy = 1; p.flex = 0; return; }
    var h = 0.016, now = ppBase(el), prev = ppBase(el - h), next = ppBase(el + h);
    var vx = (next[0] - prev[0]) / (2 * h), vy = (next[1] - prev[1]) / (2 * h);
    var ay = (next[1] - 2 * now[1] + prev[1]) / (h * h);
    var target = Math.atan2(vy, 130 + Math.max(0, vx) * 0.3);
    if (el <= PP_IN + h) { p.pitch = -0.28; p.om = 0; target = -0.28; }
    var q = clamp01((el - PP_LOOP) / PP_LOOP_DUR), loop = ppLoopAt(q), phi = q > 0 && q < 1 ? ppPhi(q) : 0;
    ppAttitude(p, target, -ay * 0.014 + Math.sin(Math.PI * q) * 5, el, dt);
    p.x = now[0] + loop[0];
    p.y = now[1] + loop[1];
    p.ang = p.pitch - phi;
    // غلت ملایم دور محور بدنه، و دیده‌شدن سطح بال‌ها در حلقه
    p.sy = 1 - 0.07 * (0.5 + 0.5 * Math.sin(el * 1.7)) + Math.sin(Math.PI * q) * 0.08;
    p.sx = 1;
  }

  function planeFrame(now) {
    var s = ST;
    if (!s) return;
    if (s.last && now - s.last < 10) { s.raf = requestAnimationFrame(planeFrame); return; }
    var dt = (now - s.last) / 1000;
    s.last = now;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    var was = s.el;
    s.el += dt;
    var p = s.pp, el = s.el, i, u, m = s.mode, q;
    var flying = false, looping = false;

    if (m === 'run' || m === 'finish') {
      p.spd += ((s.rm ? 60 : (el > PP_HIT + 0.6 && el < PP_HIT + 1.6 ? 300 : 190)) - p.spd) * (1 - Math.exp(-dt * 1.4));
      ppFlight(p, el, dt, s.rm);
      flying = el > PP_IN;
      looping = el > PP_LOOP && el < PP_LOOP + PP_LOOP_DUR;
      var done = PP_LOOP + PP_LOOP_DUR;
      if (!s.rm && was < done && el >= done) {
        p.ring = 0; p.ringX = p.x; p.ringY = p.y;
        for (i = 0; i < 18; i++) {
          var an = i / 18 * Math.PI * 2, sp = 55 + Math.random() * 55;
          ppSpark(p, p.x, p.y, Math.cos(an) * sp, Math.sin(an) * sp, 3 + Math.random() * 4);
        }
      }
      if (m === 'finish' && el >= PP_GATE) {
        s.mode = 'exit'; s.t = 0; s.sh0 = s.shown;
        p.from = { x: p.x, y: p.y };
        p.pitch = Math.atan2(Math.sin(p.ang), Math.cos(p.ang)); p.om = 0;
        stageSetText('در حال نهایی‌سازی…');
      }
    } else if (m === 'exit') {
      // کمی عقب می‌رود، شتاب می‌گیرد و از سمت راست کادر خارج می‌شود
      s.t += dt;
      u = clamp01(s.t / PP_EXIT);
      var exitAt = function (v) {
        var pull = Math.pow(Math.sin(Math.PI * clamp01(v / 0.46)), 2), go = Math.pow(clamp01((v - 0.2) / 0.8), 2.3);
        // اول کمی شیرجه و عقب‌نشینی، بعد اوج‌گیری با شتاب
        return [mix(p.from.x, 620, go) - pull * 18, p.from.y + pull * 11 - 52 * Math.pow(go, 1.25)];
      };
      var pa = exitAt(u - 0.01), pb = exitAt(u + 0.01), pn = exitAt(u);
      var evx = (pb[0] - pa[0]) / (0.02 * PP_EXIT), evy = (pb[1] - pa[1]) / (0.02 * PP_EXIT);
      ppAttitude(p, Math.atan2(evy, 150 + Math.max(0, evx) * 0.45), Math.sin(Math.PI * u) * 4, el, dt);
      p.x = pn[0]; p.y = pn[1]; p.ang = p.pitch;
      var fast = smooth((u - 0.4) / 0.4);
      p.sx = 1 + fast * 0.1; p.sy = 1 - fast * 0.08;
      p.spd += (360 - p.spd) * (1 - Math.exp(-dt * 3));
      flying = p.x < 550;
      if (s.t >= PP_EXIT + 0.2) {
        s.parked = true; s.shown = 100;
        ppEnd(s, true);
      }
    } else if (m === 'brake') {
      // خطا: کاغذ مچاله می‌شود و می‌افتد
      s.t += dt;
      p.spd *= Math.exp(-dt * 3);
      p.crumple = Math.max(0.01, smooth(s.t / 0.35));
      // کمی بالا می‌پرد، سرعت جلو را از دست می‌دهد و با مقاومت هوا سقوط می‌کند
      if (!p.fall) { p.fall = true; p.vy = -75; p.vx = 55; p.om = 3; }
      p.vy += (430 - p.vy * 0.9) * dt;
      p.vx -= (p.vx + 45) * 1.8 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.om += (7.5 - p.om) * (1 - Math.exp(-dt * 1.5));
      p.ang += p.om * dt;
      if (s.t > 1.15) ppEnd(s, false);
    } else if (m === 'hold') {
      s.t += dt;
      if (s.good) p.x = 610;
      if (s.t > (s.good ? 1.1 : 0.95)) stageOut(s);
    }

    // ---------- جلوه‌ها ----------
    p.scroll += p.spd * dt * (s.rm ? 0.25 : 1);
    for (i = p.trail.length - 1; i >= 0; i--) {
      var tr = p.trail[i];
      tr.x -= p.spd * dt * 0.7; tr.age += dt;
      if (tr.age > 0.75) p.trail.splice(i, 1);
    }
    for (i = p.sparks.length - 1; i >= 0; i--) {
      q = p.sparks[i];
      q.age += dt; q.x += (q.vx - p.spd * 0.3) * dt; q.y += q.vy * dt;
      q.vx *= Math.exp(-dt * 2.5); q.vy = q.vy * Math.exp(-dt * 2.5) + 22 * dt;
      if (q.age > q.life) p.sparks.splice(i, 1);
    }
    if (p.ring >= 0) { p.ring += dt; p.ringX -= p.spd * dt * 0.5; if (p.ring > 0.55) p.ring = -1; }
    if (flying && !s.rm) {
      var tx = p.x - Math.cos(p.ang) * 36, ty = p.y - Math.sin(p.ang) * 36;
      var last = p.trail[p.trail.length - 1];
      if (!last || Math.hypot(tx - last.x, ty - last.y) > 2.5) p.trail.push({ x: tx, y: ty, age: 0 });
      p.emit += dt * (looping ? 55 : (m === 'exit' ? 40 : 14));
      while (p.emit >= 1) {
        p.emit -= 1;
        ppSpark(p, tx + (Math.random() - 0.5) * 10, ty + (Math.random() - 0.5) * 10, (Math.random() - 0.6) * 40, (Math.random() - 0.5) * 36, 1.8 + Math.random() * (looping ? 4.2 : 2.6));
      }
    }

    ppPunch(s, dt);

    // ---------- نوار پیشرفت (هم‌رفتار با صحنهٔ کامیون) ----------
    if (s.mode === 'exit') {
      s.shown = s.sh0 + (100 - s.sh0) * smooth(s.t / PP_EXIT);
    } else if (s.mode === 'run' || s.mode === 'finish') {
      var cap = 100 * clamp01((el - 0.3) / (STAGE_MIN_S - 0.3));
      var lim = Math.min(s.mode === 'finish' ? 90 : s.target, cap);
      if (lim > s.shown) {
        s.shown += (lim - s.shown) * (1 - Math.exp(-dt * 5));
        if (lim - s.shown < 0.25) s.shown = lim;
      }
    }
    var pc = Math.round(s.shown);
    if (pc !== s.lastPct) { s.lastPct = pc; s.pct.textContent = fa(pc) + '٪'; }
    s.fill.style.transform = 'scaleX(' + (s.shown / 100).toFixed(4) + ')';

    ppDraw(s, s.root.dataset.light);
    if (ST === s && s.mode !== 'out') s.raf = requestAnimationFrame(planeFrame);
  }

  // ابرها پیشاپیش و در زمان بیکاری ساخته می‌شوند
  setTimeout(function () {
    var warm = function () { try { if (sceneOfDay() === 'plane') ppClouds(sceneLight(new Date().getHours())); } catch (e) {} };
    if (window.requestIdleCallback) requestIdleCallback(warm, { timeout: 4000 }); else warm();
  }, 2500);

  function openProg() {
    injectStyle();
    closeNotice(true);
    stageKill();
    var rm = reducedMotion();
    var kind = sceneOfDay();
    var root = document.createElement('div');
    root.className = 'ocso-stage';
    root.setAttribute('role', 'status');
    root.setAttribute('aria-live', 'polite');
    if (kind === 'truck' && !stageMarkup) stageMarkup = stageSvg();
    root.innerHTML = '<div class="ocso-st-card"><div class="ocso-st-scene"><div class="ocso-st-landscape" aria-hidden="true">' + (kind === 'truck' ? stageMarkup : '') + '</div><div class="ocso-st-badge" aria-hidden="true"></div></div>' +
      '<div class="ocso-st-info"><div class="ocso-st-row"><span class="ocso-st-txt"></span><span class="ocso-st-pct"></span></div>' +
      '<div class="ocso-st-track"><div class="ocso-st-fill"></div></div><div class="ocso-st-hint">لطفاً تا پایان عملیات، این صفحه را نبندید.</div></div></div>';
    document.body.appendChild(root);
    scrimShow();

    var strips = kind === 'truck' ? composeStage(root) : [];
    function q(sel) { return root.querySelector(sel); }
    function all(sel) { var l = root.querySelectorAll(sel), o = [], i; for (i = 0; i < l.length; i++) o.push(l[i]); return o; }
    var s = {
      root: root, card: q('.ocso-st-card'), txt: q('.ocso-st-txt'), pct: q('.ocso-st-pct'), fill: q('.ocso-st-fill'), badge: q('.ocso-st-badge'),
      strips: strips,
      frame: kind === 'truck' ? stageFrame : planeFrame,
      plane: q('#ocsoStPlane'),
      truck: q('#ocsoStTruck'), body: q('#ocsoStBody'), shadow: q('#ocsoStShadow'), brake: q('#ocsoStBrake'),
      whB: q('#ocsoStWhB'), whF: q('#ocsoStWhF'), dest: q('#ocsoStDest'), destCap: q('#ocsoStDestCap'),
      wheels: all('.ocso-st-wheel').map(function (el) {
        return { el: el, prefix: 'translate(' + el.getAttribute('data-cx') + ' -16) rotate(' };
      }), wbs: all('.ocso-st-wb'), puffs: all('.ocso-st-puff'), dusts: all('.ocso-st-dust'),
      rm: rm, el: 0, last: 0, target: 0, shown: 0, lastPct: -1,
      speed: 0, acc: 0, pitch: 0, pitchV: 0, byOff: 0, byV: 0, nextBump: 2.2, brk: 0, vwCur: 0,
      wang: 0, planeX: 120,
      tx: 0, bOff: ST_BOFF0, parked: false, v0: 0, arrT: 2, arrTotal: 5, sh0: 0, tot: 0,
      mode: 'run', t: 0, paused: false, finishing: false, good: true, finishCb: null, raf: 0
    };
    ST = s;
    if (kind === 'plane') ppSetup(s);
    syncSceneClock(s);
    stageFitDest(s);
    s.txt.textContent = 'در حال آماده‌سازی…';
    s.pct.textContent = fa(0) + '٪';
    s.last = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    s.raf = requestAnimationFrame(s.frame);
  }

  // خروج نرم: کارت پیشرفت در همان جا محو می‌شود و کارت بعدی (نتیجه) هم‌زمان جایگزین آن می‌شود
  function stageOut(s) {
    if (s.mode === 'out') return;
    s.mode = 'out';
    cancelAnimationFrame(s.raf);
    s.root.classList.add('ocso-st-away');
    var cb = s.finishCb;
    s.finishCb = null;
    if (cb) { try { cb(); } catch (e) {} }
    setTimeout(function () { if (ST === s) stageKill(); }, s.rm ? 60 : 280);
  }

  // پایان کار: موفق (کامیون وارد انبار مقصد می‌شود و پارک می‌کند، بعد تیک) یا ناموفق (ترمز سریع و علامت خطا)
  function stageFinish(good, cb) {
    var s = ST;
    if (!s) { cb(); return; }
    if (s.finishing) { s.finishCb = cb; return; }
    s.finishing = true;
    s.good = good;
    s.finishCb = cb;
    s.t = 0;
    if (s.paused) stageResume();
    if (good) {
      s.mode = 'finish';
      stageSetText('در حال نهایی‌سازی…');
    } else if (s.el < 1.2) {
      stageOut(s);
    } else {
      s.mode = 'brake';
    }
  }

  function stageFrame(now) {
    var s = ST;
    if (!s) return;
    // روی نمایشگرهای ۱۲۰/۱۴۴ هرتز هر فریم کل صحنه دوباره کشیده می‌شد؛ سقف ≈۷۲ فریم بر ثانیه (روی ۶۰ و ۹۰ هرتز بدون تغییر)
    if (s.last && now - s.last < 10) { s.raf = requestAnimationFrame(stageFrame); return; }
    var dt = (now - s.last) / 1000;
    s.last = now;
    if (!(dt > 0)) dt = 0.016;
    if (dt > 0.05) dt = 0.05;
    if (!s.paused) s.el += dt;
    var el = s.el, i, u, m = s.mode;
    var G0 = ST_G0, R = 15 * ST_TS;
    var vw = 0, vt = 0, brk = 0, tx = s.tx, bOff = s.bOff;
    var prev = s.speed;

    // ---------- حرکت ----------
    if (s.parked) {
      brk = 0.5; s.speed = 0;
    } else if (m === 'arrive' || m === 'pause' || m === 'enter') {
      s.tot += dt; s.t += dt;
      if (m === 'arrive') {
        // ترمز با شتاب منفی ثابت: انبار دقیقاً در لحظهٔ توقف جاده به جای خودش می‌رسد
        u = Math.min(1, s.t / s.arrT);
        bOff = ST_BOFF0 * (1 - u) * (1 - u);
        vw = s.v0 * (1 - u);
        brk = u > 0.04 ? 0.55 : 0;
      } else if (m === 'pause') {
        bOff = 0; brk = 0.5;
      } else {
        // ورود به انبار: شروع از سکون، شتاب و ترمز نرم (smootherstep)
        bOff = 0;
        u = Math.min(1, s.t / ST_ENT);
        tx = ST_TXD * u * u * u * (u * (6 * u - 15) + 10);
        vt = ST_TXD * 30 * u * u * (1 - u) * (1 - u) / ST_ENT;
        brk = u > 0.88 ? 0.5 : 0;
      }
      s.speed = (vw + vt) / G0;
    } else {
      var braking = (m === 'brake' || m === 'hold' || m === 'out');
      var want = (!braking && el > 0.3) ? 1 : 0;
      s.speed += (want - s.speed) * (1 - Math.exp(-dt * (braking ? 3.6 : 2.6)));
      vw = s.speed * G0 * (s.rm ? 0.25 : 1);
      s.vwCur = vw;
      brk = braking ? 0.55 * Math.min(1, s.speed * 3) : 0;
    }
    s.tx = tx; s.bOff = bOff;
    s.acc += (((s.speed - prev) / dt) - s.acc) * (1 - Math.exp(-dt * 9));
    s.brk += (brk - s.brk) * (1 - Math.exp(-dt * 12));
    var vrel = (vw + vt) / G0;
    var vc = Math.max(0, Math.min(1.2, vrel));

    // فنر تعلیق: موقع شتاب دماغه بالا، موقع ترمز پایین؛ دست‌انداز گاهی بدنه را تکان می‌دهد
    if (!s.rm && vc > 0.7 && el > s.nextBump) {
      s.pitchV += (Math.random() > 0.5 ? 1 : -1) * (6 + Math.random() * 6);
      s.byV -= 10 + Math.random() * 8;
      s.nextBump = el + 1.4 + Math.random() * 2.6;
    }
    var pt = Math.max(-2.1, Math.min(1.4, s.acc * 1.5));
    s.pitchV += ((pt - s.pitch) * 70 - s.pitchV * 7.5) * dt;
    s.pitch += s.pitchV * dt;
    s.byV += (-s.byOff * 160 - s.byV * 10) * dt;
    s.byOff += s.byV * dt;

    // ---------- لایه‌های صحنه (هر چه دورتر، آهسته‌تر) ----------
    for (i = 0; i < s.strips.length; i++) {
      var strip = s.strips[i];
      var dx = (vw * strip.speed + strip.drift) * dt;
      if (dx === 0) continue;
      strip.x = (strip.x + dx) % strip.period;
      // Accumulate motion even between subpixel updates. Always draw on wrap.
      if (strip.drawnX !== undefined && Math.abs(strip.x - strip.drawnX) < 0.12) continue;
      strip.drawnX = strip.x;
      strip.element.style.transform = 'translate3d(' + (strip.x * strip.scale).toFixed(6) + '%,0,0)';
    }
    var wt = 'translate(' + bOff.toFixed(2) + ' 0)';
    if (s.warehouseTransform !== wt) {
      s.whB.setAttribute('transform', wt);
      s.whF.setAttribute('transform', wt);
      s.warehouseTransform = wt;
    }

    // جزئیات زنده: هواپیمای دور
    if (!s.rm) s.planeX += 7 * dt;
    // Small distant details and translucent particles share a 24 Hz budget.
    if (!s.rm && el >= (s.nextDetail || 0)) {
      s.nextDetail = (Math.floor(el * 24) + 1) / 24;
      if (s.planeX > 560) s.planeX = -110;
      if (s.plane) s.plane.setAttribute('transform', 'translate(' + s.planeX.toFixed(1) + ' 30)');
      // دود اگزوز و گرد و خاک چرخ‌ها (بسیار ملایم)
      for (i = 0; i < s.puffs.length; i++) {
        u = (el * 0.7 + i / s.puffs.length) % 1;
        s.puffs[i].setAttribute('cx', (152 - u * (26 + 70 * vc)).toFixed(1));
        s.puffs[i].setAttribute('cy', (-132 - u * 34).toFixed(1));
        s.puffs[i].setAttribute('r', (2.4 + u * 8).toFixed(1));
        s.puffs[i].setAttribute('opacity', (Math.pow(1 - u, 1.6) * 0.34 * (0.35 + 0.65 * Math.min(1, vc + 0.25))).toFixed(3));
      }
      for (i = 0; i < s.dusts.length; i++) {
        u = (el * 1.5 + i / s.dusts.length) % 1;
        s.dusts[i].setAttribute('cx', (28 - u * (22 + 60 * vc)).toFixed(1));
        s.dusts[i].setAttribute('cy', (-3 - u * 12).toFixed(1));
        s.dusts[i].setAttribute('r', (1.8 + u * 5).toFixed(1));
        s.dusts[i].setAttribute('opacity', ((1 - u) * 0.3 * Math.min(1, Math.max(0, (vc - 0.25) * 1.6))).toFixed(3));
      }
    }

    // چرخ‌ها: سرعت زاویه‌ای = سرعت نسبی کامیون و زمین ÷ شعاع واقعی چرخ؛ در سرعت بالا پره‌ها محو می‌شوند
    s.wang = (s.wang + (vw + vt) / R * dt * 180 / Math.PI) % 360;
    var angle = s.wang.toFixed(1);
    if (angle !== s.lastAngle) {
      for (i = 0; i < s.wheels.length; i++) {
        var wheel = s.wheels[i];
        wheel.el.setAttribute('transform', wheel.prefix + angle + ')');
      }
      s.lastAngle = angle;
    }
    var wbo = Math.max(0, Math.min(0.75, (vrel - 0.4) * 1.2)).toFixed(2);
    if (wbo !== s.lastWheelBlur) {
      for (i = 0; i < s.wbs.length; i++) s.wbs[i].setAttribute('opacity', wbo);
      s.lastWheelBlur = wbo;
    }
    if (tx !== s.lastTruckX) {
      s.truck.setAttribute('transform', 'translate(' + (ST_X0 + tx).toFixed(2) + ' ' + ST_GY + ') scale(' + ST_TS + ')');
      s.lastTruckX = tx;
    }

    // لرزش جاده و تکان بدنه (متناسب با سرعت)؛ محور چرخش = محور عقب
    var vm = s.rm ? 0 : Math.min(1, vrel);
    var by = (Math.sin(el * 13 * Math.max(0.2, vrel)) * 0.5 + Math.sin(el * 4.1 + 1.3) * 0.8) * vm + (s.rm ? 0 : s.byOff);
    var bodyValue = 'translate(0 ' + by.toFixed(2) + ') rotate(' + (-(s.pitch + Math.sin(el * 5.7 + 0.5) * 0.3 * vm)).toFixed(2) + ' 49 -16)';
    if (s.body && s.lastBody !== bodyValue) {
      s.body.setAttribute('transform', bodyValue);
      s.lastBody = bodyValue;
    }
    if (s.shadow) {
      var ry = (5 + by * 0.4).toFixed(2), opacity = (0.24 - by * 0.02).toFixed(3);
      if (ry !== s.lastShadowRy) { s.shadow.setAttribute('ry', ry); s.lastShadowRy = ry; }
      if (opacity !== s.lastShadowOpacity) { s.shadow.setAttribute('opacity', opacity); s.lastShadowOpacity = opacity; }
    }
    var brakeValue = (s.brk * 0.9).toFixed(3);
    if (s.brake && s.lastBrake !== brakeValue) {
      s.brake.setAttribute('opacity', brakeValue);
      s.lastBrake = brakeValue;
    }

    // ---------- نوار پیشرفت ----------
    if (m === 'arrive' || m === 'pause' || m === 'enter') {
      // از لحظهٔ شروع ورود تا پارک، نوار نرم به ۱۰۰٪ می‌رسد
      u = Math.min(1, s.tot / s.arrTotal);
      s.shown = s.sh0 + (100 - s.sh0) * u * u * (3 - 2 * u);
    } else if (!s.parked) {
      var cap = 100 * Math.min(1, Math.max(0, (el - 0.3) / (STAGE_MIN_S - 0.3)));
      var lim = (m === 'finish') ? Math.min(90, cap) : Math.min(s.target, cap);
      if (m === 'brake' || m === 'hold') lim = s.good ? 100 : s.shown;
      if (lim > s.shown) {
        s.shown += (lim - s.shown) * (1 - Math.exp(-dt * 5));
        if (lim - s.shown < 0.25) s.shown = lim;
      }
    }

    // ---------- مراحل ----------
    if (m === 'finish') {
      // شروع ورود به انبار: وقتی کامیون به سرعت کامل رسیده و پارک‌شدن زودتر از حداقل زمان نباشد
      var gate = Math.max(1.6, STAGE_MIN_S - (2 * ST_BOFF0 / ST_G0 + ST_PAUSE + ST_ENT));
      if (!s.paused && el >= gate && s.speed > 0.93) {
        s.v0 = Math.max(s.vwCur, 60);
        s.arrT = 2 * ST_BOFF0 / s.v0;
        s.arrTotal = s.arrT + ST_PAUSE + ST_ENT;
        s.sh0 = s.shown; s.tot = 0; s.t = 0;
        s.mode = 'arrive';
        stageSetText('در حال تحویل به انبار مقصد…');
      }
    } else if (m === 'arrive') {
      if (s.t >= s.arrT) { s.mode = 'pause'; s.t = 0; s.bOff = 0; }
    } else if (m === 'pause') {
      if (s.t >= ST_PAUSE) { s.mode = 'enter'; s.t = 0; }
    } else if (m === 'enter') {
      if (s.t >= ST_ENT) {
        s.parked = true; s.mode = 'hold'; s.t = 0; s.tx = ST_TXD; s.bOff = 0; s.shown = 100;
        s.root.setAttribute('data-st', 'ok');
        s.badge.innerHTML = ICO.ok;
        stageSetText('عملیات با موفقیت انجام شد');
      }
    } else if (m === 'brake') {
      s.t += dt;
      if ((s.speed < 0.06 && s.t > 0.45) || s.t > 1.7) {
        s.mode = 'hold'; s.t = 0;
        s.root.setAttribute('data-st', 'err');
        s.badge.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 6.5v7M12 17.5h.01"/></svg>';
        stageSetText('نیازمند بررسی');
      }
    } else if (m === 'hold') {
      s.t += dt;
      if (s.t > (s.good ? 1.1 : 0.95)) stageOut(s);
    }

    var p = Math.round(s.shown);
    if (p !== s.lastPct) { s.lastPct = p; s.pct.textContent = fa(p) + '٪'; }
    var fillScale = (s.shown / 100).toFixed(4);
    if (fillScale !== s.lastFillScale) {
      s.fill.style.transform = 'scaleX(' + fillScale + ')';
      s.lastFillScale = fillScale;
    }
    if (ST === s && s.mode !== 'out') s.raf = requestAnimationFrame(stageFrame);
  }

  function setLabel(btn, text) {
    lastStep = text;
    var loading = btn.getAttribute && btn.getAttribute('data-state') === 'loading';
    if (ST && !ST.finishing && loading) stageSetText(text);
    var l = btn.querySelector('.ocso-label');
    if (!l) return;
    if (l.textContent !== text) animateLabel(l, text);
  }
  function setProgress(btn, pct) {
    btn.style.setProperty('--p', pct + '%');
    if (ST && !ST.finishing && pct > ST.target) ST.target = pct;
  }

  /* ================= موتور تخفیف: خواندن، تطبیق، ثبت، بررسی نهایی ================= */
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function fa(n) { return String(n).replace(/\d/g, function (d) { return '۰۱۲۳۴۵۶۷۸۹'.charAt(Number(d)); }); }
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function sameAmt(a, b) { return Math.abs(num(a) - num(b)) < EPS; }
  function rowKey(k, q) { return String(k) + '|' + String(q); }
  function rowLabel(k, q) { return k + ' (تعداد ' + fa(q) + ')'; }
  function errText(e) { return e && e.message ? String(e.message).replace(/[\s.،]+$/, '') : 'خطای نامشخص'; }
  function isOffer(v) { if (!v) return false; var s = String(v).toLowerCase(); return !(s === '0' || s === 'false'); }

  // ثبت با PUT؛ سرور ممکن است بدنهٔ خالی برگرداند
  async function apiPut(path, body) {
    var res = await req(apiBase() + path + (path.indexOf('?') >= 0 ? '&' : '?') + 'clientCacheKey=' + encodeURIComponent(clientKey()), { method: 'PUT', headers: headers(), body: JSON.stringify(body) });
    if (res.status === 401 || res.status === 403) throw authError(res.status);
    var j = null;
    try { j = res.text ? JSON.parse(res.text) : null; } catch (e) { j = null; }
    if (res.status >= 400) {
      if (res.status >= 500 || res.status === 429) throw new Error(badBody(res.status));
      throw serverError(j && j.userMessage ? String(j.userMessage).replace(/\\n/g, ' ') : badBody(res.status));
    }
    if (j && j.status === false) {
      throw serverError(j.userMessage ? String(j.userMessage).replace(/\\n/g, ' ') : 'سرور ذخیره‌سازی را نپذیرفت');
    }
    return j;
  }

  // خواندن همهٔ صفحه‌ها (نه فقط ۱۰۰ ردیف اول)
  function sigOf(r) { return (r && r.id != null) ? 'i' + r.id : JSON.stringify(r); }
  async function fetchAll(endpoint, filtersJson) {
    var out = [], seen = {}, skip = 0;
    for (var page = 0; page < 60; page++) {
      var j = await apiGet(endpoint + '?skip=' + skip + '&takeCount=' + PAGE_SIZE + '&filters=' + encodeURIComponent(filtersJson));
      var rows = (j && Array.isArray(j.data)) ? j.data : [];
      var fresh = 0;
      for (var i = 0; i < rows.length; i++) {
        var s = sigOf(rows[i]);
        if (seen[s]) continue;
        seen[s] = 1; out.push(rows[i]); fresh++;
      }
      if (rows.length === 0 || fresh === 0) break;
      skip += rows.length;
    }
    return out;
  }

  // تلاش دوباره برای خواندن؛ خطای ورود یا خطای قطعی تکرار نمی‌شود
  async function retrying(fn, tries) {
    var last = null;
    for (var i = 0; i < tries; i++) {
      try { return await fn(); }
      catch (e) {
        last = e;
        if (e && (e.ocsoAuth || e.ocsoFinal)) throw e;
        if (i < tries - 1) await sleep(700 * (i + 1));
      }
    }
    throw last;
  }

  // تخفیف ریالی ردیف‌های ورود به انبار (بدون ردیف‌های اشانتیون)
  async function readAsnDiscounts(asnId) {
    var rows = await fetchAll('/wm/asndetails', JSON.stringify([['asn_id', '=', Number(asnId)]]));
    if (!rows.length) {
      var e0 = new Error('ردیف‌های این ورود به انبار خوانده نشد (فهرست خالی بازگشت).');
      e0.ocsoTitle = 'اقلام خوانده نشد'; e0.ocsoFinal = true;
      throw e0;
    }
    var hasField = false;
    for (var i = 0; i < rows.length; i++) {
      if (Object.prototype.hasOwnProperty.call(rows[i], 'rowmanualdiscount')) { hasField = true; break; }
    }
    if (!hasField) {
      var e1 = new Error('فیلد تخفیف در ردیف‌های ورود به انبار یافت نشد؛ بنابراین خواندن تخفیف‌ها ممکن نیست.');
      e1.ocsoTitle = 'تخفیف‌ها خوانده نشد'; e1.ocsoFinal = true;
      throw e1;
    }
    var list = [], want = 0;
    for (var j = 0; j < rows.length; j++) {
      var d = rows[j];
      if (isOffer(d.isoffer)) continue;
      var k = String(d.k_bar_code == null ? '' : d.k_bar_code);
      var q = num(d.qty_rec);
      if (!k || !(q > 0)) continue;
      var rial = num(d.rowmanualdiscount);
      if (!sameAmt(rial, 0)) want++;
      list.push({ k: k, qty: q, rial: rial });
    }
    return { rows: list, want: want };
  }

  // ردیف‌های سفارش فروش (به‌جز اشانتیون‌های ۱۰۰ درصد)
  async function readOrderRows(orderId) {
    var rows = await fetchAll('/wm/salesorderdetails', JSON.stringify([['salesorders_id', '=', Number(orderId)]]));
    var out = [];
    for (var i = 0; i < rows.length; i++) {
      var d = rows[i];
      var pct = Number(d.soitemdiscount);
      if (isFinite(pct) && pct >= 100) continue;
      out.push({ id: d.id, k: String(d.k_bar_code == null ? '' : d.k_bar_code), qty: num(d.qty), cur: num(d.discountoverpercentdiscount) });
    }
    return out;
  }

  // تطبیق ردیف‌به‌ردیف با بارکد و تعداد؛ ردیف‌های تکراری به ترتیب مصرف می‌شوند (هر ردیف فقط یک بار)
  function matchRows(asnRows, soRows) {
    var q = {}, keys = [], i, g;
    for (i = 0; i < asnRows.length; i++) {
      var key = rowKey(asnRows[i].k, asnRows[i].qty);
      if (!q[key]) { q[key] = []; keys.push(key); }
      q[key].push(asnRows[i]);
    }
    var amb = [];
    for (i = 0; i < keys.length; i++) {
      g = q[keys[i]];
      if (g.length < 2) continue;
      for (var x = 1; x < g.length; x++) {
        if (!sameAmt(g[x].rial, g[0].rial)) { amb.push(rowLabel(g[0].k, g[0].qty)); break; }
      }
    }
    var items = [];
    for (i = 0; i < soRows.length; i++) {
      g = q[rowKey(soRows[i].k, soRows[i].qty)];
      if (g && g.length) {
        var a = g.shift();
        items.push({ id: soRows[i].id, k: soRows[i].k, qty: soRows[i].qty, cur: soRows[i].cur, next: a.rial });
      }
    }
    var left = [];
    for (i = 0; i < keys.length; i++) {
      g = q[keys[i]];
      for (var y = 0; y < g.length; y++) if (!sameAmt(g[y].rial, 0)) left.push(g[y]);
    }
    return { items: items, left: left, amb: amb };
  }

  // صبر تا ردیف‌های سفارش بعد از انتقال ظاهر شوند (همهٔ ردیف‌های تخفیف‌دار باید پیدا شوند)
  async function loadOrderPlan(orderId, asnRows, waitMs) {
    var t0 = Date.now(), delay = 600, m;
    for (;;) {
      var so = await retrying(function () { return readOrderRows(orderId); }, 3);
      m = matchRows(asnRows, so);
      if (m.left.length === 0) return m;
      if (Date.now() - t0 >= waitMs) return m;
      await sleep(delay);
      delay = Math.min(Math.round(delay * 1.5), 3000);
    }
  }

  async function putOne(it) {
    var err = null;
    for (var a = 0; a < DISC_TRIES; a++) {
      try { await apiPut('/wm/salesorderdetails/' + it.id, { discountoverpercentdiscount: it.next }); return null; }
      catch (e) {
        err = e;
        if (e && e.ocsoAuth) return e;
        if (a < DISC_TRIES - 1) await sleep(600 * (a + 1));
      }
    }
    return err;
  }

  // اعمال تخفیف‌ها روی سفارش + بررسی نهایی + تصحیح خودکار
  async function applyDiscounts(btn, orderId, asnRows, waitMs) {
    setProgress(btn, 58);
    setLabel(btn, 'در حال آماده‌سازی تخفیف‌ها…');
    var m = await loadOrderPlan(orderId, asnRows, waitMs);
    var items = m.items, why = {}, er, i;
    var needs = [];
    for (i = 0; i < items.length; i++) if (!sameAmt(items[i].cur, items[i].next)) needs.push(items[i]);

    for (i = 0; i < needs.length; i++) {
      setLabel(btn, 'در حال اعمال تخفیف (' + fa(i + 1) + ' از ' + fa(needs.length) + ')…');
      er = await putOne(needs[i]);
      if (er) { if (er.ocsoAuth) throw er; why[needs[i].id] = errText(er); }
      setProgress(btn, 62 + 30 * (i + 1) / needs.length);
      if (i < needs.length - 1) await sleep(DISC_GAP_MS);
    }

    setProgress(btn, 95);
    setLabel(btn, 'در حال بررسی نهایی تخفیف‌ها…');
    var bad = [], unverified = false;
    for (var round = 0; round <= DISC_VERIFY_ROUNDS; round++) {
      var cur;
      try { cur = await retrying(function () { return readOrderRows(orderId); }, 3); }
      catch (e) { if (e && e.ocsoAuth) throw e; unverified = true; bad = []; break; }
      var byId = {};
      for (i = 0; i < cur.length; i++) byId[cur[i].id] = cur[i].cur;
      bad = [];
      for (i = 0; i < items.length; i++) {
        if (!(items[i].id in byId) || !sameAmt(byId[items[i].id], items[i].next)) bad.push(items[i]);
      }
      if (!bad.length || round === DISC_VERIFY_ROUNDS) break;
      setLabel(btn, 'در حال تصحیح ' + fa(bad.length) + ' ردیف…');
      for (i = 0; i < bad.length; i++) {
        er = await putOne(bad[i]);
        if (er) { if (er.ocsoAuth) throw er; why[bad[i].id] = errText(er); }
        if (i < bad.length - 1) await sleep(DISC_GAP_MS);
      }
    }

    var badIds = {}, failed = [], applied = 0;
    for (i = 0; i < bad.length; i++) {
      badIds[bad[i].id] = 1;
      if (!sameAmt(bad[i].next, 0)) failed.push({ k: bad[i].k, qty: bad[i].qty, why: why[bad[i].id] || 'مقدار ثبت‌شده با تخفیف ورود به انبار مطابقت ندارد' });
    }
    for (i = 0; i < items.length; i++) if (!badIds[items[i].id] && !sameAmt(items[i].next, 0)) applied++;
    var unmatched = [];
    for (i = 0; i < m.left.length; i++) unmatched.push({ k: m.left[i].k, qty: m.left[i].qty });
    return { applied: applied, failed: failed, unmatched: unmatched, ambiguous: m.amb, unverified: unverified };
  }

  /* ================= منطق اصلی: ساخت سفارش + انتقال اقلام + اعمال تخفیف‌ها ================= */
  var running = false;
  var writing = false; // از لحظهٔ تأیید تا پایان کار: بستن یا رفرش صفحه خطرناک است
  window.addEventListener('beforeunload', function (ev) {
    if (!writing) return;
    ev.preventDefault();
    ev.returnValue = '';
    return '';
  });

  // سفارشی که ساخته شده ولی تخفیف‌هایش کامل اعمال نشده؛ تا وقتی کامل نشود دکمه فقط تخفیف را دوباره اعمال می‌کند
  function setPending(asnId, orderId) { try { localStorage.setItem(PENDING_PREFIX + asnId, String(orderId)); } catch (e) {} }
  function clearPending(asnId) { try { localStorage.removeItem(PENDING_PREFIX + asnId); } catch (e) {} }
  function getPending(asnId) {
    try {
      var v = asnId ? localStorage.getItem(PENDING_PREFIX + asnId) : null;
      return (v && /^\d+$/.test(v)) ? v : null;
    } catch (e) { return null; }
  }

  function scheduleReset(btn, ms) {
    // دکمه کمی قفل می‌ماند تا کلیک دوباره کار تکراری نکند، بعد به حالت اول برمی‌گردد
    // اگر صحنهٔ کامیون هنوز در حال پایان‌یافتن است، شمارش از لحظهٔ بسته شدن آن شروع می‌شود
    function doReset() {
      running = false;
      btn.disabled = false;
      btn.style.minWidth = '';
      setState(btn, 'idle');
      setProgress(btn, 0);
      setLabel(btn, IDLE_TEXT);
      applyEligibility(btn);
      refreshEligibility();
    }
    (function wait() {
      if (ST && ST.finishing) { setTimeout(wait, 150); return; }
      setTimeout(doReset, ms);
    })();
  }

  // نمایش نتیجهٔ تخفیف‌ها (هم بعد از ساخت سفارش، هم بعد از «اعمال دوبارهٔ تخفیف»)؛ زمان بازگشت دکمه را برمی‌گرداند
  // ctx: { asnId, orderId, branch, disc, fatal, retry }
  function reportDiscount(btn, ctx) {
    var o = ctx.orderId;
    var who = 'سفارش فروش شمارهٔ ' + fa(o) + (ctx.branch ? ' برای «' + ctx.branch + '»' : '');
    var opts = { link: orderUrl(o), linkText: 'باز کردن سفارش فروش', long: true };
    var again = 'برای اعمال مجدد تخفیف‌ها (بدون ایجاد سفارش جدید)، لطفاً دوباره همین دکمه را بزنید.';
    var head = ctx.retry ? who : who + ' ثبت و اقلام آن منتقل شد';

    if (ctx.fatal) {
      setPending(ctx.asnId, o);
      setState(btn, 'error');
      setLabel(btn, 'اعمال تخفیف انجام نشد');
      opts.title = 'اعمال تخفیف‌ها انجام نشد';
      opts.copyText = o;
      toast((ctx.retry ? 'اعمال مجدد تخفیف‌ها بر ' + who : head + '، اما اعمال تخفیف‌ها') + ' انجام نشد: ' + errText(ctx.fatal) + '.\nممکن است برخی ردیف‌ها اعمال شده باشد. ' + again, false, opts);
      return 3500;
    }

    var d = ctx.disc;
    var nBad = d.failed.length + d.unmatched.length;
    if (nBad === 0 && !d.unverified) {
      clearPending(ctx.asnId);
      setState(btn, 'success');
      setLabel(btn, ctx.retry ? 'تخفیف‌ها اعمال شد' : 'سفارش ' + o + ' ثبت شد');
      var part = d.want
        ? 'تخفیف ' + fa(d.applied) + ' ردیف اعمال و تک‌تک آن‌ها تأیید شد.'
        : 'این ورود به انبار ردیف دارای تخفیف نداشت.';
      var msg = ctx.retry ? (d.want ? 'تخفیف ' + fa(d.applied) + ' ردیف بر ' + who + ' اعمال و تأیید شد.' : 'تخفیفی برای اعمال وجود نداشت.') : head + '.\n' + part;
      opts.title = d.ambiguous.length ? 'انجام شد؛ همراه با یک نکته' : 'عملیات با موفقیت انجام شد';
      if (d.ambiguous.length) {
        msg += '\nنکته: چند ردیف با بارکد و تعداد یکسان، تخفیف متفاوتی داشتند (' + d.ambiguous.slice(0, 4).join('، ') + (d.ambiguous.length > 4 ? '، …' : '') + ')؛ تخفیف‌ها به ترتیب ردیف‌ها اعمال شد. لطفاً سفارش را یک‌بار بررسی کنید.';
      } else { opts.long = false; }
      toast(msg, true, opts);
      return 2600;
    }

    setPending(ctx.asnId, o);
    setState(btn, 'error');
    var lines = [];
    var i;
    for (i = 0; i < d.failed.length; i++) lines.push(rowLabel(d.failed[i].k, d.failed[i].qty) + ' — ' + d.failed[i].why);
    for (i = 0; i < d.unmatched.length; i++) lines.push(rowLabel(d.unmatched[i].k, d.unmatched[i].qty) + ' — ردیف متناظر در سفارش یافت نشد');
    opts.copyText = 'سفارش ' + o + '\n' + lines.join('\n');
    opts.copyLabel = 'کپی فهرست ردیف‌ها';
    if (nBad === 0) {
      setLabel(btn, 'بررسی نهایی انجام نشد');
      opts.title = 'بررسی نهایی انجام نشد';
      toast(head + '؛ تخفیف‌ها ثبت شد، اما خواندن سفارش برای بررسی نهایی ممکن نبود.\nلطفاً سفارش را باز کنید و تخفیف‌ها را بررسی کنید، یا برای تکرار بررسی، دوباره دکمه را بزنید.', false, opts);
      return 3500;
    }
    setLabel(btn, 'تخفیف ناقص اعمال شد');
    opts.title = 'تخفیف‌ها به‌طور کامل اعمال نشد';
    var shown = [];
    for (i = 0; i < lines.length && i < 4; i++) shown.push(lines[i]);
    toast(head + '، اما ' + fa(nBad) + ' ردیف از ' + fa(d.want) + ' ردیف دارای تخفیف به‌طور کامل اعمال نشد:\n' + shown.join('\n') + (lines.length > 4 ? '\nو ' + fa(lines.length - 4) + ' ردیف دیگر (در فهرست کپی‌شده).' : '') + '\n' + again, false, opts);
    return 4500;
  }

  async function runOneClick(btn) {
    if (running) return;
    running = true;
    closeNotice(true);
    hideTip();
    // قبل از هر کاری از کاربر تأیید می‌گیریم
    var first = await confirmDialog({});
    if (!first) { running = false; return; }
    btn.style.minWidth = btn.offsetWidth + 'px'; // جلوگیری از پرش عرض دکمه
    btn.disabled = true;
    stageDestName = '';
    setState(btn, 'loading');
    setProgress(btn, 5);
    setLabel(btn, 'در حال دریافت اطلاعات…');
    var resetDelay = 0;
    var createdId = null;
    try {
      var asnId = asnIdFromHash();
      if (!asnId) {
        var eId = new Error('شمارهٔ ورود به انبار شناسایی نشد. لطفاً صفحهٔ همان ورود به انبار را باز کنید و دوباره تلاش کنید.');
        eId.ocsoTitle = 'صفحهٔ نامعتبر';
        throw eId;
      }
      var asnRes = await apiGet('/wm/asn/' + asnId);
      var asn = asnRes.data || {};
      lastAsn = asn;
      var st = stageOf(asn);
      if (!(st.known && st.final) && !(ALLOW_WHEN_STAGE_UNKNOWN && !st.known)) {
        var stVals = Object.keys(st.found).map(function (k) { return st.found[k]; }).join(' / ');
        var eSt = new Error(st.known
          ? 'این ورود به انبار هنوز «' + FINAL_WORD + '» نشده است (مرحلهٔ فعلی: «' + stVals + '»).'
          : 'مرحلهٔ ورود به انبار قابل تشخیص نیست؛ بنابراین عملیاتی انجام نشد.');
        eSt.ocsoTitle = st.known ? 'مرحلهٔ نامناسب' : 'مرحلهٔ نامشخص';
        throw eSt;
      }
      var itemCount = countItems(asn);
      if (itemCount === 0) {
        var eNo = new Error('این ورود به انبار فاقد کالا است؛ بنابراین موردی برای انتقال وجود ندارد.');
        eNo.ocsoTitle = 'اقلامی ثبت نشده';
        throw eNo;
      }
      var desc = asn.asndesc || '';
      if (!desc) {
        var eDe = new Error('شرح این ورود به انبار خالی است. لطفاً شرح را ثبت کنید و دوباره تلاش کنید.');
        eDe.ocsoTitle = 'شرح خالی است';
        throw eDe;
      }
      var deptName = String(asn.__departmentinfo_id_value || '').trim();
      if (!deptName) {
        var eDp = new Error('شعبهٔ این ورود به انبار مشخص نشده است. لطفاً شعبه را ثبت کنید و دوباره تلاش کنید.');
        eDp.ocsoTitle = 'شعبهٔ نامشخص';
        throw eDp;
      }
      stageDest('شعبه ' + deptName); // نام روی تابلوی انبار (بعد از یافتن حساب، با نام دقیق جایگزین می‌شود)

      // تخفیف‌ها را همین‌جا و قبل از ساخت هر چیزی می‌خوانیم؛ اگر خوانده نشدند، سفارشی ساخته نمی‌شود
      setProgress(btn, 14);
      setLabel(btn, 'در حال خواندن تخفیف‌ها…');
      var plan = await retrying(function () { return readAsnDiscounts(asnId); }, 3);

      setProgress(btn, 24);
      setLabel(btn, 'در حال یافتن انبار مقصد…');
      var f = encodeURIComponent(JSON.stringify([['accountname', 'contains', 'شعبه ' + deptName]]));
      var accRes = await apiGet('/accounts/mainaccount?skip=0&takeCount=20&filters=' + f);
      var list = (accRes.data || []).map(function (a) { return { id: a.mainaccount_id, name: String(a.accountname || '').trim() }; });
      var exact = null, fallback = null;
      for (var i = 0; i < list.length; i++) {
        if (list[i].name === 'شعبه ' + deptName) { exact = list[i]; break; }
        if (!fallback && list[i].name.indexOf(deptName) >= 0 && list[i].name.indexOf('شعبه') >= 0) fallback = list[i];
      }
      var branch = exact || fallback;
      if (!branch) {
        var eBr = new Error('شعبه ای با نام «' + deptName + '» یافت نشد. لطفاً نام شعبه را بررسی کنید.');
        eBr.ocsoNoOrderText = 'هیچ سفارش فروشی ایجاد نشد.';
        eBr.ocsoTitle = 'انبار مقصد یافت نشد';
        throw eBr;
      }
      stageDest(branch.name);

      // تأیید دوم فقط وقتی لازم است که نام حساب دقیقاً مطابق شعبه نبوده است
      if (!exact) {
        setProgress(btn, 30);
        setLabel(btn, 'در انتظار تأیید کاربر…');
        stagePause();
        var go = await confirmDialog({ branch: branch.name, desc: desc, approx: true, disc: plan.want ? fa(plan.want) + ' ردیف' : 'ندارد', title: 'تأیید انبار مقصد', sub: 'لطفاً انبار انتخاب‌شده را پیش از ادامه تأیید کنید.' });
        stageResume();
        if (!go) { return; }
      }
      writing = true;
      setProgress(btn, 38);
      setLabel(btn, 'در حال ثبت سفارش فروش…');
      var defRes = await apiGet('/wm/salesorders/defaultvalues/process/' + PROC_UID);
      var defs = defRes.data || {};
      var body = {};
      for (var k in defs) body[k] = defs[k];
      body.mainaccount_id = branch.id;
      body.personinfo_id = VISITOR_ID;
      body.pricinglistinfo_id = PRICE_ID;
      body.orderdescription = desc;
      body.departmentinfo_id = (defs.departmentinfo_id != null ? defs.departmentinfo_id : '0');
      if (asn.purchasecentertypes_id != null) body.purchasecentertypes_id = asn.purchasecentertypes_id;
      body.__processuniqueid = PROC_UID;
      body.positionid = 6;
      body.stateid = 3;

      var created;
      try {
        created = await apiPost('/wm/salesorders', body);
      } catch (e1) {
        if (e1 && e1.ocsoServer) { e1.ocsoTitle = 'ثبت سفارش انجام نشد'; throw e1; } // سرور صریحاً رد کرده، چیزی ساخته نشده
        var u1 = new Error((e1 && e1.message ? String(e1.message).replace(/[\s.،]+$/, '') : 'ارتباط با سرور قطع شد') + '. ممکن است سفارش ثبت شده باشد. پیش از تلاش مجدد، لطفاً فهرست سفارش‌ها را با شرح «' + desc + '» بررسی کنید.');
        u1.uncertain = true;
        throw u1;
      }
      var newId = (created.data && (created.data.salesorders_id || created.data.id)) || null;
      if (!newId) {
        var u2 = new Error('ممکن است سفارش ثبت شده باشد، اما شمارهٔ آن بازگردانده نشد. لطفاً فهرست سفارش‌ها را با شرح «' + desc + '» بررسی کنید و از زدن مجدد دکمه خودداری کنید.');
        u2.uncertain = true;
        throw u2;
      }
      createdId = newId;

      setProgress(btn, 50);
      setLabel(btn, 'در حال انتقال اقلام…');
      await apiPost('/action/' + TRANSFER_UID + '?moduleName=wm&moduleTableName=asn', {
        params: { asnid: Number(asnId), salesorders_id: Number(newId), pricinglistinfo_id: PRICE_ID }
      });

      // از اینجا به بعد سفارش و اقلام کامل‌اند؛ هر مشکلی در تخفیف‌ها جدا و با راه تلاش دوباره گزارش می‌شود
      var disc = { want: 0, applied: 0, failed: [], unmatched: [], ambiguous: [], unverified: false };
      var fatal = null;
      if (plan.want > 0) {
        setPending(asnId, newId);
        try {
          disc = await applyDiscounts(btn, newId, plan.rows, DISC_WAIT_MS);
          disc.want = plan.want;
        } catch (eD) { fatal = eD; }
      }

      setProgress(btn, 100);
      resetDelay = reportDiscount(btn, { asnId: asnId, orderId: newId, branch: branch.name, disc: disc, fatal: fatal, retry: false });
    } catch (e) {
      var m = e && e.message ? e.message : String(e);
      var mt = String(m).replace(/[\s.،]+$/, '');
      var stepWas = String(lastStep || '').replace(/[.…]+$/, '').replace(/^در حال\s+/, '');
      setState(btn, 'error');
      if (createdId) {
        // سفارش ساخته شده ولی انتقال اقلام شکست خورده
        setLabel(btn, 'انتقال اقلام انجام نشد');
        toast('سفارش فروش شمارهٔ ' + fa(createdId) + ' ثبت شد، اما ' + ((e && e.ocsoServer)
          ? 'اقلام منتقل نشدند: ' + mt + '.\nلطفاً سفارش را باز کنید و بررسی نمایید.'
          : 'پاسخ انتقال اقلام دریافت نشد: ' + mt + '.\nلطفاً سفارش را باز کنید و اقلام را بررسی نمایید؛ در صورت عدم انتقال، سفارش را اصلاح کنید.'), false, {
          title: 'سفارش به‌صورت ناقص ثبت شد', copyText: createdId, link: orderUrl(createdId), linkText: 'باز کردن سفارش فروش', long: true
        });
        resetDelay = 3500;
      } else if (e && e.uncertain) {
        setLabel(btn, 'وضعیت سفارش نامشخص');
        toast(m, false, { title: 'وضعیت سفارش نامشخص', link: ordersListUrl(), linkText: 'فهرست سفارش‌ها', long: true });
        resetDelay = 3500;
      } else {
        setLabel(btn, 'انجام نشد');
        var stepTitle = stepWas === 'دریافت اطلاعات' ? 'دریافت اطلاعات انجام نشد' : (stepWas === 'خواندن تخفیف‌ها' ? 'خواندن تخفیف‌ها انجام نشد' : (stepWas === 'یافتن انبار مقصد' ? 'انبار مقصد یافت نشد' : (stepWas === 'ثبت سفارش فروش' ? 'ثبت سفارش انجام نشد' : 'خطا در انجام عملیات')));
        var full = (e && e.ocsoTitle ? '' : 'در مرحلهٔ «' + (stepWas || 'شروع') + '»: ') + mt + '.\n' + ((e && e.ocsoNoOrderText) || 'هیچ سفارشی ثبت نشد.');
        toast(full, false, { title: (e && e.ocsoTitle) || stepTitle, long: true });
        resetDelay = 1800;
      }
    } finally {
      writing = false;
      scheduleReset(btn, resetDelay);
    }
  }

  // اعمال دوبارهٔ تخفیف‌ها روی سفارشی که قبلاً برای همین ورود به انبار ساخته شده (بدون ساخت سفارش جدید)
  async function runDiscountRetry(btn, orderId) {
    if (running) return;
    running = true;
    closeNotice(true);
    hideTip();
    var asnId = asnIdFromHash();
    var ans = await confirmDialog({
      title: 'اعمال مجدد تخفیف‌ها',
      sub: 'برای این ورود به انبار پیش‌تر سفارش ثبت شده است، اما تخفیف‌ها به‌طور کامل اعمال نشده‌اند. با تأیید، فقط تخفیف‌ها بر همان سفارش اعمال مجدد می‌شود و سفارش جدیدی ایجاد نخواهد شد.',
      orderId: orderId, yes: 'تأیید و اعمال تخفیف‌ها', alt: 'ایجاد سفارش جدید به‌جای آن'
    });
    if (ans === 'alt') { clearPending(asnId); running = false; runOneClick(btn); return; }
    if (!ans) { running = false; return; }
    btn.style.minWidth = btn.offsetWidth + 'px';
    btn.disabled = true;
    stageDestName = '';
    setState(btn, 'loading');
    setProgress(btn, 5);
    setLabel(btn, 'در حال خواندن تخفیف‌ها…');
    var resetDelay = 0;
    writing = true;
    try {
      if (!asnId) {
        var eId = new Error('شمارهٔ ورود به انبار شناسایی نشد. لطفاً صفحهٔ همان ورود به انبار را باز کنید و دوباره تلاش کنید.');
        eId.ocsoTitle = 'صفحهٔ نامعتبر';
        throw eId;
      }
      try {
        var aRes = await apiGet('/wm/asn/' + asnId);
        var dN = String(((aRes && aRes.data) || {}).__departmentinfo_id_value || '').trim();
        if (dN) stageDest('شعبه ' + dN);
      } catch (eN) {}
      var plan = await retrying(function () { return readAsnDiscounts(asnId); }, 3);
      var disc = { want: 0, applied: 0, failed: [], unmatched: [], ambiguous: [], unverified: false };
      var fatal = null;
      if (plan.want > 0) {
        try {
          disc = await applyDiscounts(btn, orderId, plan.rows, 8000);
          disc.want = plan.want;
        } catch (eD) { fatal = eD; }
      }
      setProgress(btn, 100);
      resetDelay = reportDiscount(btn, { asnId: asnId, orderId: orderId, branch: null, disc: disc, fatal: fatal, retry: true });
    } catch (e) {
      setState(btn, 'error');
      setLabel(btn, 'انجام نشد');
      toast(errText(e) + '.\nسفارش فروش شمارهٔ ' + fa(orderId) + ' بدون تغییر باقی ماند و می‌توانید دوباره تلاش کنید.', false, { title: (e && e.ocsoTitle) || 'خطا در انجام عملیات', long: true, link: orderUrl(orderId), linkText: 'باز کردن سفارش فروش' });
      resetDelay = 2500;
    } finally {
      writing = false;
      scheduleReset(btn, resetDelay);
    }
  }

  /* ================= ساخت و جایگذاری دکمه ================= */
  function buildButton() {
    var wrap = document.createElement('span');
    wrap.className = 'ocso-wrap';
    wrap.setAttribute('data-locked', '1');
    var b = document.createElement('button');
    b.id = BTN_ID;
    b.type = 'button';
    b.className = 'ocso-btn';
    b.disabled = true;
    b.setAttribute('data-state', 'locked');
    b.setAttribute('aria-label', IDLE_TEXT);
    var tr = document.createElement('span');
    tr.className = 'ocso-tr';
    tr.setAttribute('aria-hidden', 'true');
    tr.innerHTML = '<svg viewBox="0 0 50 37"><path fill-rule="evenodd" d="M33.38 7 33 7.38 33 32.25 33.12 32.75 34 34.38 35.5 35.88 36.38 36.12 36.75 36.88 41.12 36.88 41.12 36.5 41.5 36.12 42.5 35.75 43.75 34.5 44.5 33.12 44.62 32.5 45.12 32 47.38 31.88 48.12 31.62 49.38 30.38 49.88 30.25 49.88 17.38 49.62 17.38 49.12 16.88 48.75 15.62 46 12.12 45.75 11.5 44.25 9.62 42.38 7.88 41.12 7.12 40.38 7ZM37.62 27 38.12 26.88 40.25 27 41.38 27.75 42.12 28.5 42.88 29.62 43 30.25 42.88 32.25 42.12 33.38 41.38 34.12 40.25 34.88 39.62 35 37.62 34.88 36.5 34.12 35.62 33.25 35 32.25 34.88 31.62 35 29.62 35.75 28.5 36.5 27.75ZM36.88 12.25 37.5 11.88 43.38 11.88 43.62 12 46.88 16.25 48 18.62 47.88 19.75 47.5 20 37.5 20 37.25 19.88 35.88 18.38 35.88 13.5ZM1.38 0 1.25 0.62 0.62 1.25 0 1.38 0 30.25 0.5 30.38 1.75 31.62 2.5 31.88 6.5 31.88 7.25 32.5 7.38 33.12 8.12 34.5 9.38 35.75 10.38 36.12 10.75 36.5 10.75 36.88 15.12 36.88 15.12 36.5 15.5 36.12 16.5 35.75 17.75 34.5 18.5 33.12 18.62 32.5 19.38 31.88 28.5 31.88 29.5 31.5 30.5 30.5 30.88 29.5 30.88 2.38 30.38 1.25 29.62 0.62 29.5 0ZM11.62 27 12.12 26.88 14.25 27 15.38 27.75 16.12 28.5 16.88 29.62 17 30.25 16.88 32.25 16.12 33.38 15.38 34.12 14.25 34.88 13.62 35 11.62 34.88 10.5 34.12 9.62 33.25 9 32.25 8.88 31.62 9 29.62 9.75 28.5 10.5 27.75Z"/></svg>';
    b.appendChild(tr);
    var l = document.createElement('span');
    l.className = 'ocso-label';
    l.textContent = IDLE_TEXT;
    b.appendChild(l);
    var hint = document.createElement('span');
    hint.className = 'ocso-hint';
    hint.textContent = INITIAL_ELIG.hint;
    b.appendChild(hint);
    b.addEventListener('click', function () {
      if (b.disabled || running || ST) return;
      var pend = getPending(asnIdFromHash());
      if (pend) runDiscountRetry(b, pend); else runOneClick(b);
    });
    // وقتی دکمه قفل است کلیک به لفافه می‌رسد و دلیل قفل بودن را نشان می‌دهیم
    wrap.addEventListener('mouseenter', function () { scheduleTip(300); });
    wrap.addEventListener('mouseleave', hideTip);
    wrap.addEventListener('mousedown', hideTip);
    b.addEventListener('focus', function () { try { if (b.matches(':focus-visible')) scheduleTip(100); } catch (e) {} });
    b.addEventListener('blur', hideTip);
    wrap.addEventListener('click', function () {
      hideTip();
      if (b.getAttribute('data-state') !== 'locked') return;
      var cur = currentElig();
      // دلیل قفل بودن ساده را تولتیپ می‌گوید؛ اعلان فقط برای حالت‌هایی که توضیح بیشتر لازم دارند
      if (cur.ready ? !cur.unknown : cur.title === 'در حال بررسی') return;
      var o = { title: cur.title || 'هنوز فعال نیست', long: true };
      if (cur.ready) { o.copyText = buildDiag(); o.copyLabel = 'کپی اطلاعات تشخیصی'; }
      toast(cur.reason, false, o);
    });
    wrap.appendChild(b);
    return wrap;
  }

  function ensureButton() {
    if (!asnIdFromHash()) {
      // بیرون از صفحهٔ ورود به انبار دکمه نباید بماند
      var old = document.querySelector('#' + BTN_ID);
      if (old && !running) {
        var w = old.closest ? old.closest('.ocso-wrap') : null;
        var target = w || old;
        if (target.parentNode) target.parentNode.removeChild(target);
      }
      return true;
    }
    if (document.querySelector('#' + BTN_ID)) return true;
    var anchor = document.querySelector('#servicesButtonId');
    if (!anchor || !anchor.parentElement) return false;
    injectStyle();
    try {
      var cid = asnIdFromHash();
      if (eligId !== cid && localStorage.getItem('ocso_ok_' + cid) === '1') { elig = { ready: true, ok: true, cached: true, reason: '' }; eligId = cid; }
    } catch (e) {}
    anchor.parentElement.insertBefore(buildButton(), anchor.nextSibling);
    applyEligibility(document.getElementById(BTN_ID));
    refreshEligibility();
    return true;
  }

  /* ================= اجرا ================= */
  var timer = null;
  function arm() {
    if (timer) { clearInterval(timer); timer = null; }
    var tries = 0;
    try { if (ensureButton()) return; } catch (e) {}
    timer = setInterval(function () {
      tries++;
      try {
        if (ensureButton() || tries > 18) { clearInterval(timer); timer = null; }
      } catch (e) { if (tries > 18) { clearInterval(timer); timer = null; } }
    }, 200);
  }

  // اگر سایت (React/MUI) نوار بالا را دوباره رندر کرد و دکمه پرید، دوباره اضافه می‌شود
  var mo = null;
  function watch() {
    if (mo) return;
    var root = document.documentElement || document;
    mo = new MutationObserver(function () {
      // بدون تاخیر: دکمه همان لحظه‌ای که نوار ابزار ساخته شد و قبل از اولین رندر اضافه می‌شود
      try { if (asnIdFromHash() && !document.getElementById(BTN_ID)) ensureButton(); } catch (e) {}
    });
    mo.observe(root, { childList: true, subtree: true });
  }

  // بررسی دوبارهٔ مرحلهٔ صفحه: دوره‌ای، با برگشتن به تب، و کمی بعد از هر کلیک روی صفحه
  setInterval(function () { if (!document.hidden) refreshEligibility(); }, RECHECK_MS);
  window.addEventListener('focus', function () { refreshEligibility(); });
  var clickT = null;
  document.addEventListener('click', function (ev) {
    if (isOurs(ev.target)) return;
    clearTimeout(clickT);
    clickT = setTimeout(refreshEligibility, 1200);
  }, true);

  window.addEventListener('hashchange', function () {
    if (!running) closeNotice(true);
    applyEligibility(document.getElementById(BTN_ID));
    refreshEligibility();
    arm();
  });
  try { injectStyle(); } catch (e) {}
  watch();
  arm();
})();
