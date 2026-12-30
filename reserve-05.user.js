// ==UserScript==
// @name         آیکون‌های تخت و مدرن منوی راست
// @namespace    http://tampermonkey.net/
// @version      9.3.0
// @description  جایگزینی آیکون‌های منوی سمت راست با آیکون‌های SVG تخت، مدرن و متناسب با شرح هر ماژول
// @author       You
// @match        http://45.132.172.161:3006/*
// @run-at       document-idle
// @grant        none
// @updateURL    none
// @downloadURL  none
// ==/UserScript==

(() => {
  'use strict';
  if (window.__flatSidebarIconsV8) return;
  window.__flatSidebarIconsV8 = true;

  // Solid icon set, 24x24 grid. Holes are cut with fill-rule: evenodd.
  const ICONS = {
    search: '<path d="M10.5 2a8.500 8.500 0 1 0 5.100 15.300l4.200 4.200a1.700 1.700 0 0 0 2.400-2.400l-4.200-4.200A8.500 8.500 0 0 0 10.500 2zM5.5 10.5a5 5 0 1 0 10 0a5 5 0 1 0 -10 0z"/>',
    inbox: '<path d="M6.300 3h11.400a2 2 0 0 1 1.800 1.100L22.800 11q.2.400.2.900V19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2v-7.100q0-.5.200-.9l3.300-6.900A2 2 0 0 1 6.300 3zM6.600 5.500L3.800 11.500H8l1.800 3h4.400l1.800-3h4.200l-2.800-6z"/>',
    mail: '<path d="M4 4h16a2 2 0 0 1 2 1.500L12 12 2 5.500A2 2 0 0 1 4 4z"/><path d="M2 8.100l10 6.500 10-6.500V18a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z"/>',
    bag: '<path d="M3 13h3.500a1 1 0 0 1 1 1v8h-5.500v-8a1 1 0 0 1 1-1zM10.200 10.500h3.500a1 1 0 0 1 1 1V22H9.200V11.500a1 1 0 0 1 1-1zM17.500 13h3.500a1 1 0 0 1 1 1v8h-5.500v-8a1 1 0 0 1 1-1z"/><path d="M15 2h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1.700.7l-1.800-1.800-3.300 3.300a1.400 1.400 0 0 1-2 0L11 9l-6.300 2.300a1.300 1.300 0 0 1-.9-2.450l7-2.600q.8-.3 1.400.3l2 2 2.300-2.350-1.200-1.500C14.700 2.700 14.500 2 15 2z"/>',
    cart: '<path d="M1.800 2h2.400a1.500 1.500 0 0 1 1.450 1.100L6.100 5H21a1.200 1.200 0 0 1 1.200 1.500l-1.900 7.300a2 2 0 0 1-1.900 1.500H8.900a2 2 0 0 1-1.950-1.550L4 4.300H1.800a1.150 1.150 0 0 1 0-2.300z"/><path d="M7.3 19.5a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0z"/><path d="M15.3 19.5a2.2 2.2 0 1 0 4.4 0a2.2 2.2 0 1 0 -4.4 0z"/>',
    package: '<path d="M11.100 2.300a2 2 0 0 1 1.800 0l8 4a2 2 0 0 1 1.100 1.800V20.500a1.500 1.500 0 0 1-1.500 1.500h-17A1.500 1.500 0 0 1 2 20.500V8.100a2 2 0 0 1 1.100-1.800zM6 10.500V22h12V10.500zM7.500 12.500h9V15h-9zM7.500 16.500h9V19h-9z"/>',
    truck: '<path d="M2.5 4h10.5a1.5 1.5 0 0 1 1.5 1.5v9.0a1.5 1.5 0 0 1 -1.5 1.5h-10.5a1.5 1.5 0 0 1 -1.5 -1.5v-9.0a1.5 1.5 0 0 1 1.5 -1.5z"/><path d="M15.500 8H19a1.500 1.500 0 0 1 1.200.6l2.500 3.300q.3.400.3.900V15a1 1 0 0 1-1 1h-.6a3.500 3.500 0 0 0-5.900-1.500z"/><path d="M3.4 18.5a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0z"/><path d="M15.4 18.5a2.6 2.6 0 1 0 5.2 0a2.6 2.6 0 1 0 -5.2 0z"/>',
    calc: '<path d="M7 2h10a3 3 0 0 1 3 3v14a3 3 0 0 1 -3 3h-10a3 3 0 0 1 -3 -3v-14a3 3 0 0 1 3 -3zM8 5h8a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-8a1 1 0 0 1 -1 -1v-2a1 1 0 0 1 1 -1zM6.8999999999999995 13a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0zM10.7 13a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0zM14.5 13a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0zM6.8999999999999995 17.5a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0zM10.7 17.5a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0zM14.5 17.5a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0z"/>',
    landmark: '<path d="M11.300 1.700a1.500 1.500 0 0 1 1.400 0l8.500 4.500c1.200.6.8 2.300-.5 2.300H3.300c-1.3 0-1.700-1.700-.5-2.300zM10.7 5.5a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0z"/><path d="M4.5 10h2.0a0.5 0.5 0 0 1 0.5 0.5v7.0a0.5 0.5 0 0 1 -0.5 0.5h-2.0a0.5 0.5 0 0 1 -0.5 -0.5v-7.0a0.5 0.5 0 0 1 0.5 -0.5zM11.0 10h2.0a0.5 0.5 0 0 1 0.5 0.5v7.0a0.5 0.5 0 0 1 -0.5 0.5h-2.0a0.5 0.5 0 0 1 -0.5 -0.5v-7.0a0.5 0.5 0 0 1 0.5 -0.5zM17.5 10h2.0a0.5 0.5 0 0 1 0.5 0.5v7.0a0.5 0.5 0 0 1 -0.5 0.5h-2.0a0.5 0.5 0 0 1 -0.5 -0.5v-7.0a0.5 0.5 0 0 1 0.5 -0.5zM3 19.5h18a1 1 0 0 1 1 1v0.5a1 1 0 0 1 -1 1h-18a1 1 0 0 1 -1 -1v-0.5a1 1 0 0 1 1 -1z"/>',
    users: '<path d="M4.8 7a4.2 4.2 0 1 0 8.4 0a4.2 4.2 0 1 0 -8.4 0z"/><path d="M1.500 19a6 6 0 0 1 6-6h3a6 6 0 0 1 6 6v.5a1.500 1.500 0 0 1-1.500 1.500H3a1.500 1.500 0 0 1-1.500-1.500z"/><path d="M14.3 8a3 3 0 1 0 6 0a3 3 0 1 0 -6 0z"/><path d="M17.500 13h.5a4.800 4.800 0 0 1 4.800 4.800A1.200 1.200 0 0 1 21.600 19H18a7.500 7.500 0 0 0-2.600-5.400q1-.6 2.100-.6z"/>',
    wallet: '<path d="M5 3h12a1.500 1.500 0 0 1 1.500 1.500V6H5a1 1 0 0 1 0-3z"/><path d="M2 5.500Q3 7.200 5 7.200h15a2 2 0 0 1 2 2V19a2 2 0 0 1-2 2H5a3 3 0 0 1-3-3zM15.2 14a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0z"/>',
    userCheck: '<path d="M4.5 7a4.5 4.5 0 1 0 9.0 0a4.5 4.5 0 1 0 -9.0 0z"/><path d="M1.500 19.500a6 6 0 0 1 6-6h3a6 6 0 0 1 6 6 1.500 1.500 0 0 1-1.500 1.500H3a1.500 1.500 0 0 1-1.500-1.500z"/><path d="M21.300 7.300a1.200 1.200 0 0 1 1.700 1.700l-4.400 4.400a1.200 1.200 0 0 1-1.7 0l-2.200-2.200a1.200 1.200 0 0 1 1.700-1.700l1.350 1.350z"/>',
    clipboard: '<path d="M8 4H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-2v1.500A1.500 1.500 0 0 1 14.500 7h-5A1.500 1.500 0 0 1 8 5.500zM8.5 10h7a1 1 0 0 1 1 1v0a1 1 0 0 1 -1 1h-7a1 1 0 0 1 -1 -1v0a1 1 0 0 1 1 -1zM8.5 14h7a1 1 0 0 1 1 1v0a1 1 0 0 1 -1 1h-7a1 1 0 0 1 -1 -1v0a1 1 0 0 1 1 -1zM8.5 18h3a1 1 0 0 1 1 1v0a1 1 0 0 1 -1 1h-3a1 1 0 0 1 -1 -1v0a1 1 0 0 1 1 -1z"/><path d="M10.2 1.5h3.6a1.2 1.2 0 0 1 1.2 1.2v1.6a1.2 1.2 0 0 1 -1.2 1.2h-3.6a1.2 1.2 0 0 1 -1.2 -1.2v-1.6a1.2 1.2 0 0 1 1.2 -1.2z"/>',
    wrench: '<path transform="rotate(45 12 12)" d="M8.800 .8V5.800L12 8l3.200-2.200v-5a6 6 0 0 1-.7 10.800V20.500a2.500 2.500 0 0 1-5 0V11.600A6 6 0 0 1 8.800 .8zM12 19.300a1.200 1.200 0 1 0 0 2.400 1.200 1.200 0 1 0 0-2.400z"/>',
    file: '<path d="M6 2h7v5a2 2 0 0 0 2 2h5v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2zM8.5 12h7a1 1 0 0 1 1 1v0a1 1 0 0 1 -1 1h-7a1 1 0 0 1 -1 -1v0a1 1 0 0 1 1 -1zM8.5 16h7a1 1 0 0 1 1 1v0a1 1 0 0 1 -1 1h-7a1 1 0 0 1 -1 -1v0a1 1 0 0 1 1 -1z"/><path d="M14.500 2.300L19.700 7.500H15a.5.5 0 0 1-.5-.5z"/>',
    monitor: '<path d="M7 3h10a2 2 0 0 1 2 2v3.200A3.500 3.500 0 0 0 16 11.700V12H8v-.3a3.500 3.500 0 0 0-3-3.5V5a2 2 0 0 1 2-2z"/><path d="M4.500 9.800a2 2 0 0 1 2 2v1.700h11v-1.700a2 2 0 0 1 4 0V17a2 2 0 0 1-2 2v1.500a1 1 0 0 1-2 0V19h-11v1.500a1 1 0 0 1-2 0V19a2 2 0 0 1-2-2v-5.200a2 2 0 0 1 2-2z"/>',
    grid: '<path d="M5 3h4a2 2 0 0 1 2 2v4a2 2 0 0 1 -2 2h-4a2 2 0 0 1 -2 -2v-4a2 2 0 0 1 2 -2zM15 3h4a2 2 0 0 1 2 2v4a2 2 0 0 1 -2 2h-4a2 2 0 0 1 -2 -2v-4a2 2 0 0 1 2 -2zM5 13h4a2 2 0 0 1 2 2v4a2 2 0 0 1 -2 2h-4a2 2 0 0 1 -2 -2v-4a2 2 0 0 1 2 -2zM15 13h4a2 2 0 0 1 2 2v4a2 2 0 0 1 -2 2h-4a2 2 0 0 1 -2 -2v-4a2 2 0 0 1 2 -2z"/>',
    warehouse: '<path d="M2 4a2 2 0 0 1 2-2h3v2.500H4.500V7H2zM17 2h3a2 2 0 0 1 2 2v3h-2.500V4.500H17zM2 17h2.500v2.500H7V22H4a2 2 0 0 1-2-2zM19.500 17H22v3a2 2 0 0 1-2 2h-3v-2.500h2.500z"/><path d="M6.5 7h2.0a0.5 0.5 0 0 1 0.5 0.5v9.0a0.5 0.5 0 0 1 -0.5 0.5h-2.0a0.5 0.5 0 0 1 -0.5 -0.5v-9.0a0.5 0.5 0 0 1 0.5 -0.5zM10.8 7h0.9a0.3 0.3 0 0 1 0.3 0.3v9.4a0.3 0.3 0 0 1 -0.3 0.3h-0.9a0.3 0.3 0 0 1 -0.3 -0.3v-9.4a0.3 0.3 0 0 1 0.3 -0.3zM14.0 7h3.5a0.5 0.5 0 0 1 0.5 0.5v9.0a0.5 0.5 0 0 1 -0.5 0.5h-3.5a0.5 0.5 0 0 1 -0.5 -0.5v-9.0a0.5 0.5 0 0 1 0.5 -0.5z"/>',
    org: '<path d="M9.5 2h5.0a1.5 1.5 0 0 1 1.5 1.5v3.5a1.5 1.5 0 0 1 -1.5 1.5h-5.0a1.5 1.5 0 0 1 -1.5 -1.5v-3.5a1.5 1.5 0 0 1 1.5 -1.5zM2.5 15.5h3.5a1.5 1.5 0 0 1 1.5 1.5v3.5a1.5 1.5 0 0 1 -1.5 1.5h-3.5a1.5 1.5 0 0 1 -1.5 -1.5v-3.5a1.5 1.5 0 0 1 1.5 -1.5zM10.25 15.5h3.5a1.5 1.5 0 0 1 1.5 1.5v3.5a1.5 1.5 0 0 1 -1.5 1.5h-3.5a1.5 1.5 0 0 1 -1.5 -1.5v-3.5a1.5 1.5 0 0 1 1.5 -1.5zM18.0 15.5h3.5a1.5 1.5 0 0 1 1.5 1.5v3.5a1.5 1.5 0 0 1 -1.5 1.5h-3.5a1.5 1.5 0 0 1 -1.5 -1.5v-3.5a1.5 1.5 0 0 1 1.5 -1.5z"/><path d="M11 8h2v3h6.200a1.800 1.800 0 0 1 1.8 1.800V16h-2v-3h-6v3h-2v-3H5v3H3v-3.200A1.800 1.800 0 0 1 4.800 11H11z"/>',
    star: '<path d="M10.900 2.700a1.200 1.200 0 0 1 2.200 0l2.400 5 5.500.8a1.200 1.200 0 0 1 .7 2.050l-4 3.900.95 5.500a1.200 1.200 0 0 1-1.750 1.250L12 18.600l-4.900 2.600a1.200 1.200 0 0 1-1.750-1.250l.95-5.500-4-3.900a1.200 1.200 0 0 1 .7-2.050l5.500-.8z"/>',
    clock: '<path d="M2 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0zM11 6.500h2v5.100l3.500 2.1-1 1.7-4.500-2.7z"/>'
  };

  // Order matters: specific words first, the generic "مدیریت" last.
  const LABEL_RULES = [
    [/\bwms\b/, 'warehouse'], [/کارتابل/, 'inbox'], [/اتوماسیون/, 'mail'],
    [/حقوق و دستمزد|حقوق/, 'wallet'], [/خزانه/, 'landmark'], [/مالی|حسابداری/, 'calc'],
    [/منابع انسانی/, 'users'], [/مشتری/, 'userCheck'], [/تدارکات/, 'clipboard'],
    [/تعمیر|نگهداری/, 'wrench'], [/قرارداد/, 'file'], [/اموال/, 'monitor'],
    [/انبار/, 'package'], [/توزیع/, 'truck'], [/سفارش|خرید/, 'cart'], [/فروش/, 'bag'],
    [/مدیریت/, 'org']
  ];

  const ORIG_MAP = {
    search: 'search', mail: 'mail', shopping_bag: 'bag', shopping_basket: 'cart',
    inventory_2: 'package', inventory: 'package', local_shipping: 'truck',
    attach_money: 'calc', account_balance: 'landmark', payment: 'wallet',
    groups: 'users', build: 'wrench', view_in_ar: 'monitor', layers: 'grid'
  };

  const SECTION_RULES = [[/مورد علاقه/, 'star'], [/^اخیرا/, 'clock'], [/^ماژول( ها)?$/, 'grid']];

  const norm = (s) => (s || '')
    .replace(/ك/g, 'ک').replace(/[يى]/g, 'ی')
    .replace(/[\u064b-\u065f\u0670]/g, '')
    .replace(/[\u200c\u200f\u0640]/g, ' ')
    .replace(/\s+/g, ' ').trim().toLowerCase();

  const CSS = `
    nav .material-icons[data-flat-key]{display:inline-flex!important;align-items:center;justify-content:center;width:24px!important;height:24px!important;min-width:24px;vertical-align:middle;font-size:0!important;line-height:0!important;overflow:visible!important;flex:0 0 auto}
    nav .material-icons>svg.flat-ic,nav svg[data-flat-section]{width:20px!important;height:20px!important;display:block!important;flex:0 0 auto;fill:currentColor!important;fill-rule:evenodd;stroke:none!important}
    nav svg[data-flat-section]{box-sizing:border-box;width:24px!important;height:24px!important;min-width:24px;padding:2px;vertical-align:middle;margin-inline-end:6px}
    nav svg:has(>path[d^="M12 17.27"]),nav svg:has(>path[d^="M22 9.24"]){color:inherit!important}
    nav svg[data-flat-section="star"],nav svg:has(>path[d^="M12 17.27"]) path,nav svg:has(>path[d^="M22 9.24"]) path{fill:currentColor!important;stroke:none!important}
    nav svg:has(>path[d^="M12 17.27"]) path,nav svg:has(>path[d^="M22 9.24"]) path{d:path("M10.900 2.700a1.200 1.200 0 0 1 2.200 0l2.400 5 5.500.8a1.200 1.200 0 0 1 .7 2.050l-4 3.900.95 5.500a1.200 1.200 0 0 1-1.750 1.250L12 18.600l-4.900 2.600a1.200 1.200 0 0 1-1.750-1.250l.95-5.500-4-3.900a1.200 1.200 0 0 1 .7-2.050l5.500-.8z")!important}
  `;

  function addCss() {
    if (document.getElementById('flat-right-menu-style')) return;
    const st = document.createElement('style');
    st.id = 'flat-right-menu-style';
    st.textContent = CSS;
    (document.head || document.documentElement).appendChild(st);
  }

  // Climb only while the ancestor still belongs to this single icon.
  function labelFor(el, orig) {
    let cur = el.parentElement;
    for (let i = 0; i < 6 && cur && cur.tagName !== 'NAV'; i++, cur = cur.parentElement) {
      if (cur.querySelectorAll('.material-icons').length > 1) break;
      const text = norm(cur.textContent).replace(orig, '').trim();
      if (text) return text.length < 80 ? text : '';
    }
    return '';
  }

  // The app's own text node is kept (only hidden), so the app can still update it.
  function processIcon(el) {
    const orig = norm(el.textContent);
    const label = labelFor(el, orig);
    const rule = LABEL_RULES.find(([re]) => re.test(label));
    const key = rule ? rule[1] : ORIG_MAP[orig];
    let svg = el.querySelector(':scope > svg.flat-ic');
    if (!key) {
      if (svg) svg.remove();
      delete el.dataset.flatKey;
      return;
    }
    if (svg && el.dataset.flatKey === key) return;
    if (svg) svg.remove();
    el.insertAdjacentHTML('beforeend', '<svg class="flat-ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICONS[key] + '</svg>');
    el.dataset.flatKey = key;
    el.setAttribute('aria-hidden', 'true');
  }

  // Only the leading icon of a section row is replaced; the chevron is never touched.
  function processSection(li) {
    const text = norm(li.textContent);
    if (!text || text.length > 40) return;
    const rule = SECTION_RULES.find(([re]) => re.test(text));
    if (!rule) return;
    const svg = li.querySelector('svg.MuiSvgIcon-root');
    if (!svg || svg.dataset.flatSection === rule[1]) return;
    const d = svg.querySelector('path')?.getAttribute('d') || '';
    if (/^M(7\.41|16\.59)/.test(d)) return; // chevron
    svg.innerHTML = ICONS[rule[1]];
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.dataset.flatSection = rule[1];
  }

  // One failing item must not stop the others.
  function safe(fn, el) {
    try { fn(el); } catch (e) { console.warn('[flat-icons]', e); }
  }

  function process() {
    addCss();
    document.querySelectorAll('nav').forEach(nav => {
      if (!nav.querySelector('.material-icons')) return;
      nav.querySelectorAll('.material-icons').forEach(el => safe(processIcon, el));
      nav.querySelectorAll('li').forEach(li => safe(processSection, li));
    });
  }

  // A single observer covers late login, menu rebuilds, text changes and removed styles.
  let scheduled = false;
  new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    setTimeout(() => { scheduled = false; process(); }, 100);
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  process();
})();
