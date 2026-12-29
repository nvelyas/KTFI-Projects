// ==UserScript==
// @name         کادر بندی تایتل ها
// @namespace    http://45.132.172.161:3006/
// @version      1.17.9
// @description  حذف سایه کارت‌ها، اصلاح حاشیه‌ها و آیکن تصویری پروفایل هدر و منو؛ مستقل و بدون وابستگی
// @match        http://45.132.172.161:3006/*
// @match        https://45.132.172.161:3006/*
// @grant        none
// @run-at       document-start
// @noframes
// ==/UserScript==

(function () {
  'use strict';

  const VERSION = '1.17.9';
  const STYLE_ID = 'no-white-box-shadow-style';
  const LEGACY_STYLE_ID = 'sider-no-white-card-shadow';
  const LEGACY_TITLE_STYLE_ID = 'header-title-blur-box';
  const INSTANCE_KEY = '__ktfiNoWhiteBoxShadow';
  if (!['http://45.132.172.161:3006', 'https://45.132.172.161:3006'].includes(location.origin)) return;

  const previous = window[INSTANCE_KEY];
  if (previous && previous.version === VERSION && typeof previous.refresh === 'function') {
    previous.refresh();
    return;
  }
  if (previous && typeof previous.stop === 'function') {
    previous.stop();
  }

  const OUTSIDE_GRID = ':not(:where(.dx-datagrid, .dx-datagrid *))';
  const TOOLS = '.MuiCardActions-root > div:last-of-type:has(button, a, [role="button"]):not([data-tag="accordion-summuary-title"], [data-tag="accordion-summary-title"]):not(:has([data-tag="accordion-summuary-title"], [data-tag="accordion-summary-title"], .dx-datagrid))' + OUTSIDE_GRID;
  const ACC_TOOLS = ':is(#action-bar-accordion-undefined, [id^="action-bar-accordion-"])' + OUTSIDE_GRID;

  // فقط داخلی‌ترین کادر آواتار؛ نه دکمه‌های عمومی و نه کل منو.
  const AVATAR_CANDIDATES = [
    '[data-test="avatarChange"]', '#profileAvatar.MuiAvatar-root',
    '#profileAvatar .MuiAvatar-root', '[data-test="avatarChange"] .MuiAvatar-root'
  ];
  const AVATAR_LEAF = ':not(:has([data-test="avatarChange"], .MuiAvatar-root))';
  const AVATAR_SELECTORS = AVATAR_CANDIDATES.map(selector => selector + AVATAR_LEAF);
  const AVATAR = AVATAR_SELECTORS.join(', ');
  const scoped = (selectors, suffix = '') => selectors.map(selector => `html body ${selector}${suffix}`).join(',\n');
  // فقط کادرهای واسط مرتبط با پروفایل؛ هدر و کل منو هدف نیستند.
  const AVATAR_FRAME = `:is(#profileAvatar, [data-test="avatarChange"]):has(.MuiAvatar-root, [data-test="avatarChange"]), :is(#profileAvatar, [data-test="avatarChange"]) :is(:has(> .MuiAvatar-root:only-child), :has(> :only-child > .MuiAvatar-root:only-child), :has(> :only-child > :only-child > .MuiAvatar-root:only-child)), :is(#header, #simple-menu) :is(:has(> :is(#profileAvatar, [data-test="avatarChange"]):only-child), :has(> :only-child > :is(#profileAvatar, [data-test="avatarChange"]):only-child), :has(> :only-child > :only-child > :is(#profileAvatar, [data-test="avatarChange"]):only-child))`;
  // تصویر اصلی: لبه بیرونی تا شعاع ۱۶۰ پاک‌سازی شده و با خاکستری پر شده است؛ برش دایره‌ای در CSS انجام می‌شود.
  const AVATAR_IMAGE = 'data:image/png;base64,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';

  const CSS = `
/* ۱. حذف سایه کارت‌ها، آکاردئون‌ها و نوار ابزار؛ خارج از جدول. */
html body .MuiCard-root${OUTSIDE_GRID},
html body .MuiAccordion-root${OUTSIDE_GRID},
.MuiAppBar-root:not(#header)${OUTSIDE_GRID},
.MuiCardActions-root${OUTSIDE_GRID},
${ACC_TOOLS},
${ACC_TOOLS} .MuiToolbar-root${OUTSIDE_GRID} {
  box-shadow: none !important;
}

${TOOLS},
.MuiPaper-root:not(#header, .MuiCard-root, .MuiAccordion-root, .MuiDrawer-paper, .MuiDialog-paper):has(> :is(.MuiToolbar-root, .MuiCardActions-root, [id^="action-bar-accordion-"]), > div > :is(.MuiToolbar-root, .MuiCardActions-root, [id^="action-bar-accordion-"]))${OUTSIDE_GRID} {
  box-shadow: none !important;
}

/* ۲. خط زیر نوار سفید حفظ شود؛ سایر جداکننده‌ها نامرئی بمانند. */
html body .MuiCardActions-root.MuiCardActions-root${OUTSIDE_GRID} {
  border-bottom: 1px solid #e3e8ef !important;
}
.MuiAccordionDetails-root${OUTSIDE_GRID} {
  border-top-color: transparent !important;
}

/* ۳. حاشیه فیلدهای عادی و جداکننده‌های مشخص. */
.MuiPaper-root .MuiOutlinedInput-root:not(.Mui-focused):not(.Mui-error):not(.Mui-disabled):not(:focus-within):not(:hover) .MuiOutlinedInput-notchedOutline${OUTSIDE_GRID} {
  border-color: rgba(0,0,0,0.16) !important;
}

.MuiCardActions-root${OUTSIDE_GRID} + .MuiDivider-root${OUTSIDE_GRID},
.MuiAccordionSummary-root${OUTSIDE_GRID} + .MuiDivider-root${OUTSIDE_GRID},
.MuiAccordionDetails-root${OUTSIDE_GRID} > .MuiDivider-root${OUTSIDE_GRID}:first-child {
  border-color: transparent !important;
  background-color: transparent !important;
  box-shadow: none !important;
}

/* ۴. کادر تایتل‌ها و پشتیبانی از عناوین چندخطی. */
/* کادر عنوان: یک جعبه مستقل که تمام متن، حتی عنوان چندخطی، را در بر بگیرد. */
[data-tag="accordion-summuary-title"]${OUTSIDE_GRID},
[data-tag="accordion-summary-title"]${OUTSIDE_GRID} {
  display: inline-block !important;
  box-sizing: border-box !important;
  width: fit-content !important;
  max-width: 100% !important;
  min-width: 0 !important;
  height: auto !important;
  max-height: none !important;
  padding: 4px 8px !important;
  line-height: 1.5 !important;
  vertical-align: middle !important;
  white-space: normal !important;
  overflow-wrap: anywhere !important;
  background-color: rgba(0,0,0,0.02) !important;
  background-clip: border-box !important;
  border-color: transparent !important;
  box-shadow: none !important;
  border-radius: 6px !important;
}

/* اگر متن عنوان در Typography جداگانه باشد، از خروج متن از کادر جلوگیری شود. */
:is([data-tag="accordion-summuary-title"], [data-tag="accordion-summary-title"])${OUTSIDE_GRID} .MuiTypography-root${OUTSIDE_GRID} {
  white-space: normal !important;
  overflow-wrap: anywhere !important;
  max-width: 100% !important;
  line-height: inherit !important;
}

/* ۵. حذف حلقه دور آواتار و کادرهای واسط آن؛ بدون تغییر ابعاد. */
${scoped(AVATAR_SELECTORS)} {
  box-sizing: border-box !important;
  background: #999 url("${AVATAR_IMAGE}") center / 100% 100% no-repeat !important;
  background-origin: border-box !important;
  background-clip: border-box !important;
  border-color: transparent !important;
  border-radius: 50% !important;
  padding: 0 !important;
  outline: 0 !important;
  box-shadow: none !important;
  color: transparent !important;
  text-shadow: none !important;
  overflow: hidden !important;
  clip-path: circle(50% at 50% 50%) !important;
  scale: 1.12 !important;
  transform-origin: center center !important;
}
/* کادرهای سفید بیرونی ممکن است متعلق به یک عنصر واسط بدون شناسه باشند.
   رنگ حاشیه را شفاف می‌کنیم تا اندازه و مکان اصلی تغییر نکند. */
html body :is(${AVATAR_FRAME}) {
  background: transparent !important;
  border-color: transparent !important;
  outline: none !important;
  box-shadow: none !important;
}
html body :is(${AVATAR}, ${AVATAR_FRAME})::before,
html body :is(${AVATAR}, ${AVATAR_FRAME})::after {
  content: none !important;
  background: none !important;
  border: 0 !important;
  outline: none !important;
  box-shadow: none !important;
}
${scoped(AVATAR_SELECTORS, ' > *')} {
  opacity: 0 !important;
}
/* بازخورد فوکوس صفحه‌کلید بدون بازگرداندن حلقه سفید. */
html body :is(${AVATAR}, ${AVATAR_FRAME}):focus-visible {
  filter: brightness(1.12) !important;
}

/* ۶. فقط پس‌زمینه تزئینی عنوان هدر؛ حفظ چیدمان و رنگ متن. */
html body #react-admin-title#react-admin-title,
html body #react-admin-title#react-admin-title :is(span, div, p, h1, h2, h3, h4, h5, h6):not(:where(button, a, [role="button"], button *, a *, [role="button"] *)),
html body [data-ktfi-plain-title][data-ktfi-plain-title][data-ktfi-plain-title] {
  background: transparent !important;
  background-image: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  border-color: transparent !important;
  outline-color: transparent !important;
  box-shadow: none !important;
}
html body #react-admin-title#react-admin-title::before,
html body #react-admin-title#react-admin-title::after,
html body [data-ktfi-plain-title][data-ktfi-plain-title]::before,
html body [data-ktfi-plain-title][data-ktfi-plain-title]::after,
html body [data-ktfi-title-host="before"]::before,
html body [data-ktfi-title-host="after"]::after,
html body [data-ktfi-title-pseudo-before]::before,
html body [data-ktfi-title-pseudo-after]::after {
  content: none !important;
  display: none !important;
  background: none !important;
  backdrop-filter: none !important;
  -webkit-backdrop-filter: none !important;
  box-shadow: none !important;
}
`.trim();

  let style = null;
  let stopped = false;
  let parsedMode = null;
  const events = ['load', 'hashchange', 'popstate', 'pageshow'];
  const ownedSelector = `style[id="${STYLE_ID}"], style[id="${LEGACY_STYLE_ID}"], style[id="${LEGACY_TITLE_STYLE_ID}"]`;
  const observer = new MutationObserver(refresh);


  // شناسایی عنوان و کادرهای واسط با اندازه واقعی؛ بدون دستکاری کل هدر.
  const titleRootSelector = '#react-admin-title, .RaAppBar-title, #header [data-tag="header-title"], #header [data-testid="header-title"]';
  const headerSelector = '#header, header.MuiAppBar-root, .MuiAppBar-root, [role="banner"]';
  const forbidden = 'button, a, input, select, textarea, svg, img, [role="button"], [role="menuitem"], [contenteditable], #profileAvatar, [data-test="avatarChange"], .MuiAvatar-root';
  const titleMark = 'data-ktfi-plain-title';
  const pseudoMarks = ['data-ktfi-title-pseudo-before', 'data-ktfi-title-pseudo-after'];
  const marked = new Map();
  let titleFrame = 0;
  let watchedHeaders = [];
  const normalize = t => (t || '').replace(/[\s\u200c\u200e\u200f]+/g, ' ').trim();
  const shownTitle = normalize('درخواست ورود به انبار');
  const titleChanges = new MutationObserver(queueTitleCheck);
  const titleDiscovery = new MutationObserver(records => {
    if (!watchedHeaders.length || watchedHeaders.some(h => !h.isConnected) || records.some(r => Array.from(r.addedNodes).some(n => n.nodeType === 1 && (n.matches(headerSelector + ', ' + titleRootSelector) || n.querySelector(headerSelector + ', ' + titleRootSelector))))) queueTitleCheck();
  });
  function queueTitleCheck() {
    if (!stopped && !titleFrame) titleFrame = requestAnimationFrame(checkTitle);
  }
  function checkTitle() {
    titleFrame = 0;
    if (stopped) return;
    const headers = Array.from(document.querySelectorAll(headerSelector));
    if (headers.length !== watchedHeaders.length || headers.some((h,i) => h !== watchedHeaders[i])) {
      titleChanges.disconnect();
      watchedHeaders = headers;
      for (const h of headers) titleChanges.observe(h, {subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:['class','style','id','hidden']});
    }
    const desired = new Map();
    const add = (el, attr) => {
      if (!desired.has(el)) desired.set(el, new Set());
      desired.get(el).add(attr);
    };
    const roots = new Set(document.querySelectorAll(titleRootSelector));
    // اگر عنوان در نسخه دیگری از سایت شناسه متفاوت دارد، متن تصویر مبنا باشد.
    for (const header of headers) {
      for (const el of header.querySelectorAll('span, div, p, h1, h2, h3, h4, h5, h6, [role="heading"]')) {
        if (el.closest(forbidden) || el.children.length && Array.from(el.children).some(c => normalize(c.textContent) === shownTitle)) continue;
        if (normalize(el.textContent) === shownTitle) roots.add(el);
      }
    }
    for (const root of roots) {
      if (!root.isConnected || root.closest(forbidden)) continue;
      const header = root.closest(headerSelector);
      const text = normalize(root.textContent);
      if (!text) continue;
      const range = document.createRange();
      range.selectNodeContents(root);
      const tr = range.getBoundingClientRect();
      if (!tr.width || !tr.height) continue;
      add(root, titleMark);
      for (const el of root.querySelectorAll('span, div, p, h1, h2, h3, h4, h5, h6')) {
        if (!el.closest(forbidden) && normalize(el.textContent)) add(el, titleMark);
      }
      for (let el = root; el && el !== document.body && el !== document.documentElement; el = el.parentElement) {
        const r = el.getBoundingClientRect();
        const isMain = el.matches(headerSelector + ', .MuiToolbar-root, #sg-anim-layer');
        const compact = r.width <= tr.width + 90 && r.height <= tr.height + 38 && r.width >= tr.width - 3 && r.height >= tr.height - 3;
        if (!isMain && el !== root && compact && !el.querySelector(forbidden) && normalize(el.textContent) === text) add(el, titleMark);
        for (const [i, p] of ['before','after'].entries()) {
          const attr = pseudoMarks[i];
          // لایه حذف‌شده در اجرای بعدی دوباره ظاهر نشود.
          if (marked.get(el)?.has(attr)) { add(el, attr); continue; }
          if (el.getAttribute('data-ktfi-title-host') === p) { add(el, attr); continue; }
          const c = getComputedStyle(el, '::' + p);
          if (c.content === 'none' || c.content === 'normal' || c.display === 'none') continue;
          const w = parseFloat(c.width), h = parseFloat(c.height);
          const decorated = c.backgroundImage !== 'none' || !['transparent','rgba(0, 0, 0, 0)'].includes(c.backgroundColor) || c.boxShadow !== 'none' || (c.backdropFilter && c.backdropFilter !== 'none');
          // روی والد بزرگ فقط شبه‌عنصر هم‌اندازه عنوان حذف شود، نه تزئین تمام هدر.
          if (decorated && c.position === 'absolute' && Number.isFinite(w) && Number.isFinite(h) && w >= tr.width - 5 && w <= tr.width + 90 && h >= tr.height - 5 && h <= tr.height + 38) add(el, attr);
        }
        if (el === header || !header && el !== root && el.matches('.MuiToolbar-root')) break;
      }
    }
    for (const [el, attrs] of marked) for (const attr of attrs) if (!desired.get(el)?.has(attr)) el.removeAttribute(attr);
    for (const [el, attrs] of desired) for (const attr of attrs) if (!el.hasAttribute(attr)) el.setAttribute(attr, '');
    marked.clear();
    for (const [el, attrs] of desired) marked.set(el, attrs);
  }

  function observe() {
    // نظارت محدود به ساختار سند و head؛ بدون اسکن محتوای جدول یا صفحه.
    observer.observe(document, { childList: true });
    if (document.documentElement) {
      observer.observe(document.documentElement, { childList: true });
    }
    if (document.head) observer.observe(document.head, { childList: true });
    if (style && style.isConnected) {
      observer.observe(style, {
        childList: true, characterData: true, subtree: true, attributes: true,
        attributeFilter: ['id', 'media', 'type', 'disabled', 'title']
      });
    }
  }

  function refresh() {
    if (stopped) return;
    // تغییرات خود اسکریپت دوباره Observer را فعال نکند.
    observer.disconnect();
    try {
      const target = document.head || document.documentElement;
      if (!target) return;

      const existing = Array.from(document.querySelectorAll(ownedSelector));
      if (!style || !style.isConnected) {
        // اگر style از سند جدا شده، نمونه تازه بساز تا کش CSS سند قبلی باقی نماند.
        style = existing.find(node => node.id === STYLE_ID)
          || document.createElement('style');
        parsedMode = null;
      }
      for (const node of existing) {
        if (node !== style) node.remove();
      }
      if (style.id !== STYLE_ID) style.id = STYLE_ID;
      for (const attr of ['media', 'type', 'disabled', 'title']) {
        if (style.hasAttribute(attr)) style.removeAttribute(attr);
      }
      if (style.textContent !== CSS || parsedMode !== document.compatMode) {
        style.textContent = CSS;
        parsedMode = document.compatMode;
      }

      // انتقال از documentElement به head و حفظ اولویت نسبت به CSS جدید MUI.
      if (style.parentNode !== target) target.appendChild(style);
      let lastSheet = null;
      for (const child of target.children) {
        if (child.matches('style, link[rel~="stylesheet"]')) lastSheet = child;
      }
      if (lastSheet !== style) target.appendChild(style);
      if (style.sheet && style.sheet.disabled) style.sheet.disabled = false;
      queueTitleCheck();
    } finally {
      if (!stopped) observe();
    }
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    observer.disconnect();
    titleDiscovery.disconnect();
    titleChanges.disconnect();
    if (titleFrame) cancelAnimationFrame(titleFrame);
    for (const [el, attrs] of marked) for (const attr of attrs) el.removeAttribute(attr);
    marked.clear();
    window.removeEventListener('resize', queueTitleCheck);
    document.removeEventListener('DOMContentLoaded', refresh);
    for (const event of events) window.removeEventListener(event, refresh);
    if (style) style.remove();
    if (window[INSTANCE_KEY] === instance) delete window[INSTANCE_KEY];
  }

  function inspectAvatar() {
    const result = [];
    for (const avatar of document.querySelectorAll(AVATAR)) {
      let el = avatar;
      for (let depth = 0; el && depth < 6; depth++, el = el.parentElement) {
        const css = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const pseudo = p => {
          const c = getComputedStyle(el, p);
          return { content: c.content, border: c.border, outline: c.outline, boxShadow: c.boxShadow, background: c.backgroundColor };
        };
        result.push({ depth, tag: el.tagName, id: el.id, className: el.getAttribute('class'), width: r.width, height: r.height,
          border: css.border, outline: css.outline, boxShadow: css.boxShadow, background: css.backgroundColor,
          before: pseudo('::before'), after: pseudo('::after') });
      }
    }
    return { version: VERSION, matches: document.querySelectorAll(AVATAR).length, elements: result };
  }
  const instance = { version: VERSION, refresh, stop, inspectAvatar };
  window[INSTANCE_KEY] = instance;
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', refresh, { once: true });
  }
  for (const event of events) window.addEventListener(event, refresh);
  titleDiscovery.observe(document, {childList:true, subtree:true});
  window.addEventListener('resize', queueTitleCheck, {passive:true});
  refresh();
})();
