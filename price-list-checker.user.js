// ==UserScript==
// @name         KTFI - Reserve 01
// @namespace    KTFI-Reserve-01
// @version      1.0.3
// @description  ثبت خودکار شناسه‌ها در کیسان از داخل iMaster؛ ورودی از فایل اکسل یا به‌صورت دستی
// @bound-url    http://45.132.172.161:3006/#/
// @match        http://45.132.172.161:3006/*
// @match        https://app.mizeonline.ir/*
// @run-at       document-start
// @noframes
// @updateURL    https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/reserve-01.user.js
// @downloadURL  https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/reserve-01.user.js
// @connect      raw.githubusercontent.com
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_addValueChangeListener
// @grant        GM_setClipboard
// ==/UserScript==
// KTFI_REMOTE_ENABLED = false
(() => {
'use strict';

/* Central availability control: fail closed; no application boot until allowed. */
const CONTROL_URL = 'https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/reserve-01.user.js';
let controlState = null, controlPending = null, controlReloading = false;
function readControl() {
  if (controlPending) return controlPending;
  controlPending = new Promise(resolve => {
    try {
      GM_xmlhttpRequest({ method: 'GET', url: CONTROL_URL + '?_=' + Date.now(),
        anonymous: true, timeout: 8000, headers: { 'Cache-Control': 'no-cache' },
        onload: r => { try { resolve(r.status === 200 && /^\/\/ KTFI_REMOTE_ENABLED = true\r?$/m.test(r.responseText.slice(0, 4096))); } catch (_) { resolve(false); } },
        onerror: () => resolve(false), ontimeout: () => resolve(false), onabort: () => resolve(false) });
    } catch (_) { resolve(false); }
  }).finally(() => { controlPending = null; });
  return controlPending;
}
async function refreshControl() {
  const allowed = await readControl();
  const previous = controlState;
  controlState = allowed;
  if (previous !== null && previous !== allowed && !controlReloading) {
    controlReloading = true;
    location.reload();
  }
  return allowed && !controlReloading;
}


/*   autoStartOnImport: با true، بلافاصله پس از خواندن فایل اکسل ثبت شروع می‌شود. */
const CFG = { autoStartOnImport: true };

const isI = location.hostname === '45.132.172.161';
const isK = location.hostname.endsWith('mizeonline.ir');
if (!isI && !isK) return;
/* صفحه ثبت در یک تب مرورگر جدا باز می‌شود: آدرس سایت + ?ksa=1 */
const REG = isI && /[?&]ksa=1(&|$)/.test(location.search);
if (window.__ksa50) return; window.__ksa50 = 1;

/* کلیدهای ارتباط بین دو تب (حافظه مشترک مدیر اسکریپت) */
const K = { JOB: 'ksa_job', EVT: 'ksa_evt', STEP: 'ksa_step', CMD: 'ksa_cmd', CLAIM: 'ksa_claim', PING: 'ksa_ping', PONG: 'ksa_pong' };

const $ = (r, s) => r.querySelector(s);
const $$ = (r, s) => [...r.querySelectorAll(s)];
const norm = s => (s || '').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
  .replace(/[\u200c\u200e\u200f]/g, ' ').replace(/\s+/g, ' ').trim();
const faDigits = s => (s || '')
  .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
  .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const fa = v => String(v).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[d]);

/* قاعده شناسه: ۱۳ رقم که با ۲۷۲ یا ۲۹۰ شروع شود */
const ID_RE = /^(272|290)\d{10}$/;
function parseIds(s) {
  const raw = faDigits(s).split(/[\s,;،؛\n]+/).map(x => x.trim()).filter(Boolean);
  const ok = [], bad = []; let dup = 0;
  raw.forEach(x => {
    if (ID_RE.test(x)) { if (ok.includes(x)) dup++; else ok.push(x); }
    else bad.push(x);
  });
  return { ok, bad, dup };
}

/*PARSE-START*/
/* =====================================================================
   خواندن فایل ورودی: xlsx، csv/txt، و فایل‌های xls که در واقع HTML یا XML هستند
   (تشخیص بر اساس محتوای فایل است، نه پسوند آن)
   ===================================================================== */
const cleanId = v => faDigits(String(v == null ? '' : v)).replace(/[\s\u200c\u200e\u200f\u00a0'"=]/g, '').replace(/\.0+$/, '');
const colLetter = n => { let s = ''; n++; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); } return s; };
const colNum = s => { let n = 0; for (const ch of s.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
const ERR = m => new Error(m);

function decodeText(u8) {
  if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8.subarray(2));
  if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder('utf-16be').decode(u8.subarray(2));
  try { return new TextDecoder('utf-8', { fatal: true }).decode(u8).replace(/^\ufeff/, ''); }
  catch (e) { try { return new TextDecoder('windows-1256').decode(u8); } catch (x) { return new TextDecoder('utf-8').decode(u8); } }
}

function parseCsv(text) {
  const first = text.split(/\r?\n/).slice(0, 5).join('\n');
  const cnt = ch => first.split(ch).length - 1;
  const best = [',', ';', '\t'].map(d => [d, cnt(d)]).sort((a, b) => b[1] - a[1])[0];
  const d = best[1] ? best[0] : ',';
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true;
    else if (ch === d) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; rows.push(row); row = []; }
    else cur += ch;
  }
  if (cur !== '' || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

/* ---- zip (بدون کتابخانه): فهرست مرکزی را می‌خوانیم و هر فایل را با DecompressionStream باز می‌کنیم ---- */
function zipEntries(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let e = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw ERR('other');
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  const out = new Map();
  for (let k = 0; k < n; k++) {
    if (p + 46 > u8.length || dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), el = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
    out.set(new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nl)), { method, csize, off });
    p += 46 + nl + el + cl;
  }
  return out;
}
async function zipRead(u8, ent) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint32(ent.off, true) !== 0x04034b50) throw ERR('other');
  const start = ent.off + 30 + dv.getUint16(ent.off + 26, true) + dv.getUint16(ent.off + 28, true);
  const data = u8.subarray(start, start + ent.csize);
  if (ent.method === 0) return data;
  if (ent.method !== 8) throw ERR('other');
  if (typeof DecompressionStream === 'undefined') throw ERR('nodec');
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

async function readXlsx(u8) {
  const z = zipEntries(u8);
  const get = async name => { const e = z.get(name); return e ? new TextDecoder().decode(await zipRead(u8, e)) : null; };
  const xml = s => new DOMParser().parseFromString(s, 'application/xml');
  const all = (n, t) => [...n.getElementsByTagNameNS('*', t)];
  const wbText = await get('xl/workbook.xml');
  if (!wbText) throw ERR('other');

  const rel = new Map(), relText = await get('xl/_rels/workbook.xml.rels');
  if (relText) all(xml(relText), 'Relationship').forEach(r => rel.set(r.getAttribute('Id'), r.getAttribute('Target')));
  const RNS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const sheets = all(xml(wbText), 'sheet').map((s, i) => {
    const t = rel.get(s.getAttribute('r:id') || s.getAttributeNS(RNS, 'id'));
    return { name: s.getAttribute('name') || '', path: t ? (t[0] === '/' ? t.slice(1) : 'xl/' + t.replace(/^\.\//, '')) : 'xl/worksheets/sheet' + (i + 1) + '.xml' };
  });

  const siText = si => { let t = ''; for (const ch of si.children) { if (ch.localName === 't') t += ch.textContent; else if (ch.localName === 'r') for (const x of ch.children) if (x.localName === 't') t += x.textContent; } return t; };
  const sst = [], sstText = await get('xl/sharedStrings.xml');
  if (sstText) all(xml(sstText), 'si').forEach(si => sst.push(siText(si)));

  const num = v => { if (/e/i.test(v)) { const n = Number(v); if (Number.isInteger(n) && Math.abs(n) < 1e21) return n.toLocaleString('fullwide', { useGrouping: false }); } return v; };
  const cellVal = c => {
    const t = c.getAttribute('t'); let v = '';
    for (const x of c.children) if (x.localName === 'v') v = x.textContent;
    if (t === 's') return sst[+v] != null ? sst[+v] : '';
    if (t === 'inlineStr') { const is = all(c, 'is')[0]; return is ? siText(is) : ''; }
    if (t === 'str' || t === 'e') return v;
    if (t === 'b') return v === '1' ? 'TRUE' : 'FALSE';
    return num(v);
  };

  const out = [];
  for (const sh of sheets) {
    const txt = await get(sh.path); if (!txt) continue;
    const rows = []; let ri = -1;
    for (const row of all(xml(txt), 'row')) {
      ri = row.hasAttribute('r') ? (+row.getAttribute('r') - 1) : ri + 1;
      const arr = rows[ri] || (rows[ri] = []); let ci = -1;
      for (const c of row.children) {
        if (c.localName !== 'c') continue;
        const m = /^([A-Za-z]+)/.exec(c.getAttribute('r') || '');
        ci = m ? colNum(m[1]) : ci + 1;
        arr[ci] = cellVal(c);
      }
    }
    out.push({ name: sh.name, rows });
  }
  return out;
}

function parseHtmlTables(text) {
  const d = new DOMParser().parseFromString(text, 'text/html');
  return [...d.querySelectorAll('table')].map(t => ({
    name: '', rows: [...t.querySelectorAll('tr')].map(tr => [...tr.children].filter(x => /^t[dh]$/i.test(x.tagName)).map(x => x.textContent.trim()))
  }));
}
function parseXmlSheet(text) {
  const d = new DOMParser().parseFromString(text, 'application/xml');
  return [...d.getElementsByTagNameNS('*', 'Worksheet')].map(ws => {
    const rows = [];
    for (const r of ws.getElementsByTagNameNS('*', 'Row')) {
      const arr = []; let ci = 0;
      for (const c of r.children) {
        if (c.localName !== 'Cell') continue;
        const ix = c.getAttribute('ss:Index'); if (ix) ci = +ix - 1;
        const dd = c.getElementsByTagNameNS('*', 'Data')[0];
        arr[ci++] = dd ? dd.textContent : '';
      }
      rows.push(arr);
    }
    return { name: ws.getAttribute('ss:Name') || '', rows };
  });
}

/* ستونِ شناسه‌ها را خودکار پیدا می‌کنیم: ستونی که بیشترین شناسه معتبر (۱۳ رقمی با پیشوند ۲۷۲ یا ۲۹۰) دارد؛
   اگر سرستونی مثل «شناسه» یا «GTIN» داشته باشد و تعدادش قابل‌قبول باشد، آن ترجیح داده می‌شود. */
const HDR = /شناسه|stuff|\bid\b/i;
function pickIds(tbl) {
  const cols = new Map();
  tbl.rows.forEach((row, r) => {
    if (!row) return;
    for (let c = 0; c < row.length; c++) {
      const raw = row[c]; if (raw == null || raw === '') continue;
      let col = cols.get(c); if (!col) { col = { c, ids: [], head: '' }; cols.set(c, col); }
      if (ID_RE.test(cleanId(raw))) col.ids.push(cleanId(raw));
      else if (!col.head && r < 15 && /[^\d\s.,\-]/.test(String(raw))) col.head = norm(String(raw)).slice(0, 40);
    }
  });
  const list = [...cols.values()].filter(x => x.ids.length);
  if (!list.length) return null;
  const most = a => a.reduce((x, y) => (y.ids.length > x.ids.length ? y : x));
  let best = most(list);
  const hh = list.filter(x => HDR.test(x.head));
  if (hh.length) { const h = most(hh); if (h.ids.length >= best.ids.length * 0.5) best = h; }
  return best;
}

async function readIds(file) {
  const u8 = new Uint8Array(await file.arrayBuffer());
  let tables, text = null;
  if (u8[0] === 0x50 && u8[1] === 0x4B) tables = await readXlsx(u8);
  else if (u8[0] === 0xD0 && u8[1] === 0xCF && u8[2] === 0x11 && u8[3] === 0xE0) throw ERR('xls');
  else {
    text = decodeText(u8);
    const h = text.trimStart();
    if (h[0] === '<') {
      if (/<Workbook/i.test(h.slice(0, 4000))) tables = parseXmlSheet(text);
      else if (/<table/i.test(text)) tables = parseHtmlTables(text);
      else throw ERR('other');
    } else tables = [{ name: '', rows: parseCsv(text) }];
  }
  const ids = [], seen = new Set(), where = []; let dup = 0;
  const push = id => { if (seen.has(id)) dup++; else { seen.add(id); ids.push(id); } };
  tables.forEach(t => {
    const p = pickIds(t); if (!p) return;
    p.ids.forEach(push);
    where.push('ستون ' + colLetter(p.c) + (p.head ? ' («' + p.head + '»)' : '') + (tables.length > 1 && t.name ? ' در برگه «' + t.name + '»' : ''));
  });
  if (!ids.length && text !== null) { const p = parseIds(text); if (p.ok.length) { p.ok.forEach(push); where.push('متن فایل'); } }
  return { ids, dup, where };
}
/*PARSE-END*/

/* =====================================================================
   صفحه ثبت: یک تب مستقل مرورگر (آدرس سایت + ?ksa=1) که جایگزین صفحه سایت می‌شود
   ===================================================================== */
/* هدر شیشه‌ای نسخه ۱۵، سازگار با صفحه مستقل ثبت شناسه‌ها */
function installGlassHeader(hd) {
  if (!hd) return;

  var VERSION  = '15';
  var STYLE_ID = 'soft-glass-header-style';
  var LAYER_ID = 'sg-anim-layer';
  var REDUCED  = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ------------------------------------------------------------------
   * استایل: فقط transform انیمیت می‌شود (روی GPU)
   * ------------------------------------------------------------------ */
  var CSS = [
    /* بدنه‌ی نوار: گرادیانت ملایم؛ بدون سایه و بدون خط پایین. جزئیات شیشه (خط روشن بالا، براق‌شدگی، ویگنت) داخل همین پس‌زمینه است */
    '#ksa-glass-header{background:linear-gradient(90deg,transparent,rgba(255,255,255,.22),transparent) 0 0/100% 1px no-repeat,linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,255,255,0) 45%),linear-gradient(90deg,rgba(4,10,20,.12),transparent 14%,transparent 86%,rgba(4,10,20,.12)),linear-gradient(100deg,#1c2b3b 0%,#213245 55%,#242d4a 100%)!important;overflow:hidden!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;border-bottom:none!important;box-shadow:none!important;filter:none!important;}',
    '#ksa-glass-header::after{content:none!important;display:none!important;}',
    '#ksa-glass-header>*:not(#sg-anim-layer){position:relative!important;z-index:1!important;}',


    /* لایه‌ی اصلی */
    '#sg-anim-layer{position:absolute!important;inset:0!important;overflow:hidden!important;pointer-events:none!important;z-index:0!important;contain:paint!important;}',
    '#sg-anim-layer>div,#sg-anim-layer>canvas{position:absolute!important;}',
    '#sg-anim-layer>canvas{inset:0!important;width:100%!important;height:100%!important;}',

    /* شفق قطبی: دو بیضی بسیار ملایم */
    '.sg-aurora{top:-40%!important;height:180%!important;will-change:transform!important;}',
    '.sg-aurora-1{left:-8%!important;width:42%!important;background:radial-gradient(ellipse 50% 50% at 50% 55%,rgba(45,212,191,.17),rgba(139,92,246,.10) 45%,rgba(139,92,246,0) 75%)!important;animation:sg-aurora1 26s ease-in-out infinite alternate!important;}',
    '.sg-aurora-2{right:-8%!important;width:42%!important;background:radial-gradient(ellipse 50% 50% at 50% 55%,rgba(244,114,182,.14),rgba(251,146,60,.08) 45%,rgba(251,146,60,0) 75%)!important;animation:sg-aurora2 32s ease-in-out infinite alternate!important;}',

    /* بازتاب نور روی شیشه */
    '.sg-sweep{top:-20%!important;bottom:-20%!important;left:0!important;width:16%!important;background:linear-gradient(100deg,transparent,rgba(255,255,255,.06) 50%,transparent)!important;transform:translateX(-160%) skewX(-18deg)!important;will-change:transform!important;animation:sg-sweep 14s ease-in-out infinite!important;}',

    /* شهاب: همان ظاهر قبلی (دم محو + سر درخشان) ولی با حرکت روی GPU */
    '.sg-comet{top:0!important;left:0!important;height:10px!important;width:140px;opacity:0;transform-origin:100% 50%!important;will-change:transform,opacity!important;background:radial-gradient(circle at calc(100% - 5px) 50%,rgba(255,255,255,.95) 0,rgba(255,255,255,.95) 1.4px,rgba(186,230,253,.22) 1.6px,rgba(186,230,253,.22) 4.5px,transparent 5px),linear-gradient(90deg,rgba(125,211,252,0),rgba(125,211,252,.35) 75%,rgba(255,255,255,.95)) center/100% 2px no-repeat!important;}',

    /* keyframes */
    '@keyframes sg-aurora1{from{transform:translate3d(-5%,-2%,0);}to{transform:translate3d(12%,3%,0);}}',
    '@keyframes sg-aurora2{from{transform:translate3d(5%,2%,0);}to{transform:translate3d(-12%,-3%,0);}}',
    '@keyframes sg-sweep{0%{transform:translateX(-160%) skewX(-18deg);}55%,100%{transform:translateX(700%) skewX(-18deg);}}',

    /* توقف (اسکرول، بی‌فوکوس، تب مخفی) */
    '#sg-anim-layer.sg-paused *{animation-play-state:paused!important;}',
    '@media (prefers-reduced-motion:reduce){#sg-anim-layer *{animation:none!important;}}'
  ].join('\n');

  var PALETTE = ['rgb(255,255,255)', 'rgb(186,230,253)', 'rgb(125,211,252)', 'rgb(94,234,212)', 'rgb(196,181,253)'];
  var LINK = 104, REACH = 140;

  /* ------------------------------------------------------------------
   * ساعت مشترک: همه‌ی تب‌ها از Date.now() استفاده می‌کنند، پس حالت هر انیمیشن
   * در هر لحظه فقط به زمان واقعی بستگی دارد و در همه‌ی تب‌ها یکسان است
   * ------------------------------------------------------------------ */
  var EPOCH = 1700000000000;
  var COMET_SLOT = 11000;                                 /* هر ۱۱ ثانیه حداکثر یک شهاب */
  var CSS_CYCLES = [['.sg-aurora-1', 52000], ['.sg-aurora-2', 64000], ['.sg-sweep', 14000]];  /* دوره‌ی کامل (برای alternate دو برابر مدت) */

  function mulberry32(a) {
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function cometParams(k) {
    var r = mulberry32((k ^ 0x5bd1e995) >>> 0);
    r();
    return {
      off: r() * 2500,                                    /* شروع در بازه‌ی اسلات */
      dur: 6200 + r() * 1800,                             /* مدت عبور (مستقل از عرض صفحه) */
      len: 90 + r() * 70,
      ang: 0.5 + r() * 2.5,
      hy: 0.05 + r() * 0.3
    };
  }
  var LINK_ALPHA = [0.05, 0.09, 0.14, 0.20];

  /* ------------------------------------------------------------------
   * وضعیت سراسری توقف
   * ------------------------------------------------------------------ */
  var fx = null;
  var scrolling = false, scrollTimer = 0;
  var focused = document.hasFocus ? document.hasFocus() : true;

  function isPaused() { return document.hidden || scrolling || !focused; }
  function applyPause() { if (fx) fx.setPaused(isPaused()); }
  function wake() { if (!focused) { focused = true; applyPause(); } }

  /* ------------------------------------------------------------------
   * افکت‌های یک هدر: شبکه‌ی ذرات (کانواس) + شهاب (GPU)
   * ------------------------------------------------------------------ */
  function createFx(layer, header) {
    var cv = layer.querySelector('canvas');
    var comet = layer.querySelector('.sg-comet');
    var ctx = cv.getContext('2d');
    if (!ctx) return { setPaused: function () {}, destroy: function () {}, invalidate: function () {}, resync: function () {} };

    var dead = false, paused = false, ro = null, rsTimer = 0;
    var w = 0, h = 0, dpr = 1, level = 0;
    var parts = [], segs = [[], [], [], []], cur = [[], []];
    var mouse = { x: 0, y: 0, tx: 0, ty: 0, cx: 0, cy: 0, on: false, a: 0, dirty: false, snap: false };
    var rect = null, rectDirty = true;
    var raf = 0, last = 0, running = false;
    var warm = 0, n = 0, sumC = 0;

    /* نورافکن ماوس: یک‌بار کشیده می‌شود و در هر فریم فقط کپی می‌شود */
    var spot = document.createElement('canvas');
    spot.width = spot.height = REACH * 2;
    (function () {
      var sc = spot.getContext('2d');
      var g = sc.createRadialGradient(REACH, REACH, 0, REACH, REACH, REACH);
      g.addColorStop(0, 'rgba(125,211,252,0.18)');
      g.addColorStop(1, 'rgba(125,211,252,0)');
      sc.fillStyle = g;
      sc.fillRect(0, 0, REACH * 2, REACH * 2);
    })();

    function target() {
      var c = Math.max(12, Math.min(34, Math.round(w / 56)));
      return level ? Math.ceil(c / 2) : c;
    }

    /* ذره‌ی شماره‌ی i همیشه و در همه‌ی تب‌ها مشخصات یکسان دارد (بذر ثابت) */
    function makePart(i) {
      var r = mulberry32(0x51ed27 + i * 7919);
      r();
      var ang = r() * 6.283, sp = 0.05 + r() * 0.15;
      return {
        x0: r(), y0: r(),                                  /* مبدأ نسبی (۰ تا ۱) */
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp * 0.6,
        ox: 0, oy: 0, px: 0, py: 0,                        /* جابه‌جایی و سرعت فشار ماوس (فقط محلی) */
        r: 0.7 + r() * 1.1,
        ph: r() * 6.283, s: 0.6 + r() * 1.2,
        c: PALETTE[(r() * PALETTE.length) | 0], a: 1, x: 0, y: 0
      };
    }

    function fitParts() {
      var t = target();
      if (parts.length > t) parts.length = t;
      while (parts.length < t) parts.push(makePart(parts.length));
    }

    function drawFrame(T, f) {
      var i, j, k, b, p, q, dx, dy, d2, d, sg;
      ctx.clearRect(0, 0, w, h);

      /* نرم‌سازی حرکت نشانگر */
      var sm = Math.min(1, 0.18 * f);
      mouse.x += (mouse.tx - mouse.x) * sm;
      mouse.y += (mouse.ty - mouse.y) * sm;
      mouse.a += ((mouse.on ? 1 : 0) - mouse.a) * Math.min(1, 0.14 * f);
      if (!mouse.on && mouse.a < 0.02) mouse.a = 0;
      var ma = mouse.a;

      if (ma) {
        ctx.globalAlpha = ma;
        ctx.drawImage(spot, mouse.x - REACH, mouse.y - REACH, REACH * 2, REACH * 2);
        ctx.globalAlpha = 1;
      }

      /* موقعیت پایه‌ی هر ذره تابعی از ساعت مشترک است (در همه‌ی تب‌ها یکسان)؛
         اثر ماوس فقط یک جابه‌جایی محلی است که نرم محو می‌شود و ذره به مسیر مشترک برمی‌گردد */
      var s = T / 33.3, PX = w + 16, LY = Math.max(1, h - 2), PY = 2 * LY;
      var damp = Math.pow(0.9, f), back = Math.pow(0.96, f);
      for (i = 0; i < parts.length; i++) {
        p = parts[i];
        var bx = (p.x0 * w + p.vx * s + 8) % PX; if (bx < 0) bx += PX; bx -= 8;
        var u = (p.y0 * h + p.vy * s) % PY; if (u < 0) u += PY;
        var by = 1 + (u < LY ? u : PY - u);              /* رفت‌وبرگشت عمودی بین دو لبه */

        if (f) {
          if (ma) {
            dx = p.x - mouse.x; dy = p.y - mouse.y; d2 = dx * dx + dy * dy;
            if (d2 < REACH * REACH && d2 > 1) {
              d = Math.sqrt(d2);
              k = (1 - d / REACH) * 0.08 * f * ma;
              p.px += dx / d * k;
              p.py += dy / d * k;
            }
          }
          p.ox += p.px * f; p.oy += p.py * f;
          p.px *= damp; p.py *= damp;
          p.ox *= back; p.oy *= back;
        }
        p.x = bx + p.ox; p.y = by + p.oy;
        if (p.y < 1) { p.y = 1; p.oy = 1 - by; p.py = Math.abs(p.py) * 0.4; }
        else if (p.y > h - 1) { p.y = h - 1; p.oy = p.y - by; p.py = -Math.abs(p.py) * 0.4; }
        p.a = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(T * 0.0014 * p.s + p.ph));
      }

      /* خطوط بین ذرات: چند دسته، هر دسته با یک stroke */
      for (b = 0; b < 4; b++) segs[b].length = 0;
      cur[0].length = 0; cur[1].length = 0;
      var L2 = LINK * LINK, R2 = REACH * REACH, HALF = REACH * 0.5;
      for (i = 0; i < parts.length; i++) {
        p = parts[i];
        for (j = i + 1; j < parts.length; j++) {
          q = parts[j];
          dx = p.x - q.x;
          if (dx > LINK || dx < -LINK) continue;
          dy = p.y - q.y;
          d2 = dx * dx + dy * dy;
          if (d2 < L2) {
            b = ((1 - Math.sqrt(d2) / LINK) * 4) | 0;
            if (b > 3) b = 3;
            segs[b].push(p.x, p.y, q.x, q.y);
          }
        }
        if (ma) {
          dx = p.x - mouse.x; dy = p.y - mouse.y; d2 = dx * dx + dy * dy;
          if (d2 < R2) cur[Math.sqrt(d2) < HALF ? 0 : 1].push(p.x, p.y);
        }
      }

      ctx.lineWidth = 0.8;
      for (b = 0; b < 4; b++) {
        sg = segs[b];
        if (!sg.length) continue;
        ctx.strokeStyle = 'rgba(150,205,255,' + LINK_ALPHA[b] + ')';
        ctx.beginPath();
        for (k = 0; k < sg.length; k += 4) { ctx.moveTo(sg[k], sg[k + 1]); ctx.lineTo(sg[k + 2], sg[k + 3]); }
        ctx.stroke();
      }
      if (ma) {
        for (b = 0; b < 2; b++) {
          sg = cur[b];
          if (!sg.length) continue;
          ctx.strokeStyle = 'rgba(94,234,212,' + ((b ? 0.16 : 0.42) * ma).toFixed(3) + ')';
          ctx.beginPath();
          for (k = 0; k < sg.length; k += 2) { ctx.moveTo(sg[k], sg[k + 1]); ctx.lineTo(mouse.x, mouse.y); }
          ctx.stroke();
        }
      }

      /* ذرات */
      for (i = 0; i < parts.length; i++) {
        p = parts[i];
        ctx.fillStyle = p.c;
        ctx.globalAlpha = p.a * 0.9;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.283); ctx.fill();
        if (p.r > 1.45) {
          ctx.globalAlpha = p.a * 0.16;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r * 3.2, 0, 6.283); ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
    }

    /* اگر رسم واقعاً سنگین بود (میانگین بیش از ۴ میلی‌ثانیه)، فقط تعداد ذرات نصف می‌شود */
    function monitor(cost) {
      if (level) return;
      if (warm < 40) { warm++; return; }
      n++; sumC += cost;
      if (n < 90) return;
      var avg = sumC / n;
      n = 0; sumC = 0;
      if (avg > 4) { level = 1; fitParts(); }
    }

    /* یک حلقه‌ی rAF: نرخ تطبیقی — با ماوس تا ~۶۰ فریم، در حالت آرام ۲۰ فریم (حرکت ذرات بسیار کند است) */
    function frame(t) {
      raf = 0;
      if (dead || !running) return;
      raf = requestAnimationFrame(frame);
      if (!cv.isConnected) { destroy(); return; }

      var minDt = (mouse.on || mouse.a > 0) ? 14 : (level ? 66 : 45);
      var dt = last ? t - last : 0;
      if (last && dt < minDt - 2) return;
      last = t;
      if (dt > 100) dt = 100;                               /* بعد از یک وقفه، پرش نکن */

      /* خواندن موقعیت هدر فقط یک‌بار در هر فریم رسم‌شده */
      if (mouse.dirty) {
        if (rectDirty || !rect) { rect = header.getBoundingClientRect(); rectDirty = false; }
        mouse.tx = mouse.cx - rect.left;
        mouse.ty = mouse.cy - rect.top;
        mouse.dirty = false;
        if (mouse.snap) { mouse.x = mouse.tx; mouse.y = mouse.ty; mouse.snap = false; }
      }

      var t0 = performance.now();
      drawFrame(Date.now() - EPOCH, dt ? dt / 33.3 : 0.5);
      monitor(performance.now() - t0);
    }

    function start() {
      if (running || dead || REDUCED || paused || !w) return;
      running = true; last = 0;
      raf = requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
    }

    /* ---------- ماوس ---------- */
    function onMove(e) {
      if (e.pointerType === 'touch') return;
      wake();
      mouse.cx = e.clientX; mouse.cy = e.clientY; mouse.dirty = true;
      if (!mouse.on) { mouse.on = true; mouse.snap = true; rectDirty = true; }
    }
    function onLeave() { mouse.on = false; mouse.dirty = false; }

    /* ---------- شهاب: برنامه‌ی زمانی مشترک + Web Animations (GPU) ----------
       زمان هر اسلات ۱۱ ثانیه‌ای و مشخصات شهابش از روی شماره‌ی اسلات (بذر ثابت) ساخته می‌شود؛
       پس همه‌ی تب‌ها هم‌زمان یک شهاب مشابه را در یک نقطه از مسیر نشان می‌دهند. */
    var cometTimer = 0, cometAnim = null;

    function cancelComet() {
      if (cometTimer) { clearTimeout(cometTimer); cometTimer = 0; }
      if (cometAnim) { var a = cometAnim; cometAnim = null; try { a.cancel(); } catch (e) {} }
    }

    function playComet(p, elapsed) {
      var W = header.clientWidth, H = header.clientHeight;
      if (W < 200) { cometTimer = setTimeout(scheduleComet, 2000); return; }
      var len = p.len, ang = p.ang, slope = Math.tan(ang * Math.PI / 180);
      var hx0 = -30, hx1 = W + 20 + len, hy0 = H * p.hy;
      function pos(o) {
        var hx = hx0 + (hx1 - hx0) * o;
        return 'translate3d(' + (hx - len + 5).toFixed(1) + 'px,' + (hy0 - 5 + slope * (hx - hx0)).toFixed(1) + 'px,0) rotate(' + ang.toFixed(2) + 'deg)';
      }
      comet.style.width = len.toFixed(0) + 'px';
      try {
        cometAnim = comet.animate([
          { transform: pos(0),    opacity: 0, offset: 0 },
          { transform: pos(0.04), opacity: 1, offset: 0.04 },
          { transform: pos(1),    opacity: 1, offset: 1 }
        ], { duration: p.dur, easing: 'linear', fill: 'none' });
        cometAnim.currentTime = elapsed;                  /* اگر شهاب در جریان است، از همان نقطه ادامه بده */
      } catch (e) { cometAnim = null; return; }
      var me = cometAnim;
      me.onfinish = function () { if (cometAnim === me) { cometAnim = null; scheduleComet(); } };
    }

    function scheduleComet() {
      cometTimer = 0;
      if (dead || REDUCED || document.hidden || !comet.animate) return;
      var now = Date.now();
      var k = Math.floor(now / COMET_SLOT);
      var p = cometParams(k), st = k * COMET_SLOT + p.off;
      if (now >= st && now < st + p.dur) {
        if (!cometAnim) playComet(p, now - st);
        return;
      }
      var next = now < st ? st : (k + 1) * COMET_SLOT + cometParams(k + 1).off;
      cometTimer = setTimeout(scheduleComet, Math.max(10, next - now));
    }

    function resyncComet() { cancelComet(); scheduleComet(); }

    /* ---------- همگام‌سازی انیمیشن‌های CSS با ساعت مشترک ---------- */
    function syncCss() {
      var now = Date.now();
      CSS_CYCLES.forEach(function (c) {
        var el = layer.querySelector(c[0]);
        if (!el || !el.getAnimations) return;
        var list = el.getAnimations();
        for (var i = 0; i < list.length; i++) { try { list[i].currentTime = now % c[1]; } catch (e) {} }
      });
    }

    /* ---------- اندازه‌ها ---------- */
    function relayout() {
      var nw = header.clientWidth, nh = header.clientHeight;
      if (nw < 1 || nh < 1 || (nw === w && nh === h)) return;
      w = nw; h = nh;
      dpr = w > 1200 ? 1 : Math.min(window.devicePixelRatio || 1, 1.5);
      cv.width = Math.round(w * dpr);
      cv.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      fitParts();
      rectDirty = true;
      if (REDUCED) drawFrame(Date.now() - EPOCH, 0);
      else if (!running) start();
    }

    function setPaused(p) {
      paused = p;
      if (!p) syncCss();                                  /* قبل از ادامه، با ساعت مشترک هم‌زمان شو */
      layer.classList.toggle('sg-paused', p);
      if (p) stop(); else start();
      /* شهاب با اسکرول/بی‌فوکوس متوقف نمی‌شود (روی GPU است)؛ فقط در تب مخفی */
      if (document.hidden) cancelComet();
      else if (!cometAnim && !cometTimer) scheduleComet();
    }

    function destroy() {
      if (dead) return;
      dead = true;
      stop();
      if (ro) ro.disconnect();
      if (rsTimer) clearTimeout(rsTimer);
      cancelComet();
      header.removeEventListener('pointermove', onMove);
      header.removeEventListener('pointerleave', onLeave);
      header.removeEventListener('pointercancel', onLeave);
      document.documentElement.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('blur', onLeave);
    }

    relayout();
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () {
        if (rsTimer) return;
        rsTimer = setTimeout(function () { rsTimer = 0; if (!dead) relayout(); }, 120);
      });
      ro.observe(header);
    }
    if (!REDUCED) {
      header.addEventListener('pointermove', onMove, { passive: true });
      header.addEventListener('pointerleave', onLeave, { passive: true });
      header.addEventListener('pointercancel', onLeave, { passive: true });
      /* خروج سریع از پنجره: pointerleave هدر همیشه اجرا نمی‌شود */
      document.documentElement.addEventListener('mouseleave', onLeave, { passive: true });
      window.addEventListener('blur', onLeave);
    }

    syncCss();
    if (!REDUCED) scheduleComet();

    return {
      setPaused: setPaused,
      destroy: destroy,
      invalidate: function () { rectDirty = true; },
      resync: function () { syncCss(); resyncComet(); }
    };
  }

  /* ------------------------------------------------------------------
   * ساخت لایه‌ها و نگهبان
   * ------------------------------------------------------------------ */
  function ensureStyle() {
    var s = document.getElementById(STYLE_ID);
    if (!s) {
      s = document.createElement('style');
      s.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(s);
    }
    if (s.getAttribute('data-v') !== VERSION) {
      s.textContent = CSS;
      s.setAttribute('data-v', VERSION);
    }
  }

  function div(cls) { var d = document.createElement('div'); d.className = cls; return d; }

  function build(hd) {
    var layer = document.getElementById(LAYER_ID);
    if (layer && layer.parentElement === hd) return;
    if (fx) { fx.destroy(); fx = null; }
    if (layer) layer.remove();

    if (window.getComputedStyle(hd).position === 'static') hd.style.position = 'relative';

    layer = document.createElement('div');
    layer.id = LAYER_ID;
    layer.setAttribute('aria-hidden', 'true');
    layer.appendChild(div('sg-aurora sg-aurora-1'));
    layer.appendChild(div('sg-aurora sg-aurora-2'));
    layer.appendChild(document.createElement('canvas'));
    layer.appendChild(div('sg-sweep'));
    layer.appendChild(div('sg-comet'));
    hd.prepend(layer);

    fx = createFx(layer, hd);
    fx.setPaused(isPaused());
  }

  /* هدر صفحه ثبت ثابت است؛ نیازی به نگهبان دوره‌ای سایت نیست. */
  ensureStyle();
  build(hd);

  /* توقف خودکار: اسکرول (۳۰۰ میلی‌ثانیه بعد از آخرین اسکرول)، پنجره‌ی بی‌فوکوس، تب مخفی */
  function onScroll() {
    if (fx) fx.invalidate();
    if (!scrolling) { scrolling = true; applyPause(); }
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(function () { scrolling = false; applyPause(); }, 300);
  }
  window.addEventListener('scroll', onScroll, { capture: true, passive: true });
  window.addEventListener('wheel', onScroll, { passive: true });
  window.addEventListener('focus', function () { focused = true; applyPause(); });
  window.addEventListener('blur', function () { focused = false; applyPause(); });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && fx) fx.resync();              /* بازگشت به تب: همه‌چیز را با ساعت مشترک هم‌زمان کن */
    applyPause();
  });
}

function initReg() {
  const TITLE = 'ثبت تکی/گروهی شناسه مودیان';
  try { window.stop(); } catch (e) {}
  const FAV = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#3c4043"/><path d="M9 17l5 5 9-11" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>');
  document.documentElement.innerHTML = '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + TITLE + '</title><link rel="icon" href="' + FAV + '"></head><body></body>';
  document.documentElement.lang = 'fa'; document.documentElement.dir = 'rtl'; document.title = TITLE;

  /* ---------- متن‌ها ---------- */
  const MSG = {
    noack: 'تب کیسان پاسخ نداد. مطمئن شوید کیسان در تب دیگری باز و وارد شده است، آن تب را یک بار تازه‌سازی کنید و دوباره تلاش کنید.',
    busy: 'تب کیسان هنوز مشغول عملیات قبلی است. کمی صبر کنید.',
    login: 'ابتدا در تب کیسان وارد حساب خود شوید.',
    nolist: 'صفحه «فهرست کالا» در تب کیسان پیدا نشد. آن را به‌صورت دستی باز کنید.',
    lost: 'ارتباط با تب کیسان قطع شد. نتیجه ثبت‌های انجام‌شده حفظ شده است؛ پس از اتصال دوباره، «آغاز ثبت» را بزنید.',
    hidden: 'تب کیسان در پس‌زمینه است و ممکن است ثبت کندتر انجام شود. بهتر است آن را در پنجره‌ای جدا باز نگه دارید.',
    running: 'ثبت در حال انجام است. پس از پایان، فایل را اضافه کنید.'
  };
  const FILE_ERR = {
    xls: 'فرمت قدیمی xls پشتیبانی نمی‌شود. فایل را با «ذخیره به‌عنوان» به xlsx تبدیل کنید.',
    nodec: 'این مرورگر از خواندن xlsx پشتیبانی نمی‌کند. فایل را به csv تبدیل کنید.',
    none: 'شناسه معتبر (۱۳ رقم، شروع با ۲۷۲ یا ۲۹۰) در فایل پیدا نشد.',
    other: 'فایل خوانده نشد. مطمئن شوید فایل سالم و از نوع xlsx یا csv است.'
  };
  const EM = {
    registered: 'با موفقیت در کیسان ثبت شد',
    maybe: 'ثبت انجام شد، اما پیام تأیید دریافت نشد. در فهرست کیسان بررسی کنید',
    duplicate: 'این کالا قبلاً در فهرست شما ثبت شده است',
    err_main: 'دکمه «افزودن کالا» در تب کیسان پیدا نشد',
    err_menu: 'گزینه «افزودن تکی» در منو پیدا نشد',
    err_dialog: 'کادر افزودن کالا باز نشد',
    err_plus: 'دکمه انتخاب کالا (+) پیدا نشد',
    err_sdialog: 'کادر جستجوی کالا باز نشد',
    err_sinput: 'فیلد جستجوی شناسه پیدا نشد',
    err_sbtn: 'دکمه «جستجو» پیدا نشد',
    err_notfound: 'این شناسه در فهرست کالاهای کیسان وجود ندارد؛ شناسه را بررسی کنید',
    err_sel_btn: 'دکمه «انتخاب» پیدا نشد',
    err_sel_row: 'ردیف کالا انتخاب نشد',
    err_inner: 'فیلد شناسه داخلی پیدا نشد',
    err_desc_field: 'فیلد «شرح تجاری کالا/خدمت» پیدا نشد یا هنوز پر نشده است',
    err_desc_clean: 'پاک‌سازی شرح تجاری کالا/خدمت تأیید نشد؛ برای جلوگیری از ثبت متن نامعتبر، ثبت متوقف شد',
    err_add_btn: 'دکمه «افزودن» پیدا نشد',
    err_unknown: 'نتیجه ثبت مشخص نشد؛ وضعیت را در کیسان بررسی کنید',
    err_prev: 'کادر قبلی بسته نشد',
    err_disabled: 'برنامه موقتاً غیرفعال است',
    err_exc: 'خطای غیرمنتظره'
  };
  const STEPT = {
    open: 'باز کردن کادر افزودن…',
    search: 'جستجوی شناسه…',
    select: 'انتخاب کالا از نتایج…',
    fill: 'وارد کردن شناسه داخلی…',
    clean: 'پاک‌سازی شرح تجاری کالا/خدمت…',
    submit: 'ثبت نهایی و انتظار تأیید…'
  };
  const LBL = { wait: 'در صف', run: 'در حال ثبت', ok: 'ثبت شد', dup: 'تکراری', fail: 'ناموفق' };
  const DESC = { wait: 'منتظر نوبت', run: 'در حال اجرا…' };
  const HINT = 'هر شناسه در یک خط؛ برای ثبت Enter بزنید.';

  /* ---------- نمادها ---------- */
  const P = {
    plug: 'M12 22v-5M9 8V2M15 8V2M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8z',
    upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
    sheet: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h8M8 9h2',
    check: 'M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4L12 14.01l-3-3',
    alert: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 8v4M12 16h.01',
    info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
    play: 'M6 4l14 8-14 8z',
    stop: 'M6 6h12v12H6z',
    copy: 'M9 9h11v11H9zM5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1',
    retry: 'M3 12a9 9 0 0 1 15-6.7L21 8M21 3v5h-5M21 12a9 9 0 0 1-15 6.7L3 16M3 21v-5h5',
    down: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
    trash: 'M3 6h18M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6',
    inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z',
    x: 'M18 6L6 18M6 6l12 12'
  };
  const ic = (n, c) => '<svg class="ic ' + (c || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + P[n] + '"/></svg>';

  /* ---------- شیوه‌نامه ---------- */
  const CSS = `
html,body{margin:0;height:100%}
#ksa-page{--bg:#f4f5f7;--card:#fff;--fg:#202124;--mut:#5f6368;--line:#e3e5e8;--soft:#f1f3f4;--dash:#c4c7cc;--brand:#3c4043;--pbg:#3c4043;--pfg:#fff;--acc:#188038;--accbg:#e6f4ea;--warn:#b06000;--warnbg:#fef7e0;--err:#d93025;--errbg:#fce8e6;--info:#1a73e8;--infobg:#e8f0fe;--sh:0 1px 2px rgba(60,64,67,.08),0 2px 8px rgba(60,64,67,.05);
height:100vh;display:grid;grid-template-rows:auto minmax(0,1fr);direction:rtl;text-align:right;background:var(--bg);color:var(--fg);font-family:'Vazirmatn','IRANYekan','IRANSans','Segoe UI',Tahoma,sans-serif;font-size:14px;line-height:1.7;animation:ksa-fade .3s ease both}
#ksa-page[data-theme=dark]{--bg:#17181a;--card:#202124;--fg:#e8eaed;--mut:#9aa0a6;--line:#3c4043;--soft:#2a2b2e;--dash:#5f6368;--pbg:#e8eaed;--pfg:#202124;--acc:#81c995;--accbg:rgba(129,201,149,.14);--warn:#fdd663;--warnbg:rgba(253,214,99,.12);--err:#f28b82;--errbg:rgba(242,139,130,.13);--info:#8ab4f8;--infobg:rgba(138,180,248,.14);--sh:none}
#ksa-page *{box-sizing:border-box}
#ksa-page [hidden]{display:none!important}
#ksa-page h1,#ksa-page h2,#ksa-page p{margin:0}
#ksa-page .ic{width:16px;height:16px;flex:none}

/* نوار بالا */
.ksa-top{background:var(--brand);color:#fff;display:flex;align-items:center;gap:14px;height:62px;padding:0 24px}
.ksa-ttl h1{font-size:15.5px;font-weight:700;line-height:1.45}
.ksa-ttl p{font-size:12px;opacity:.68;line-height:1.5}
.ksa-conn{margin-inline-start:auto;display:inline-flex;align-items:center;gap:9px;padding:6px 14px;border-radius:999px;background:rgba(255,255,255,.1);font-size:12.5px;white-space:nowrap}
.ksa-conn i{width:8px;height:8px;border-radius:50%;background:#bdc1c6;transition:background .25s,box-shadow .25s}
.ksa-conn[data-k=ok] i{background:#81c995;box-shadow:0 0 0 3px rgba(129,201,149,.25)}
.ksa-conn[data-k=warn] i{background:#fdd663;box-shadow:0 0 0 3px rgba(253,214,99,.22)}
.ksa-conn[data-k=err] i{background:#f28b82;box-shadow:0 0 0 3px rgba(242,139,130,.22)}
.ksa-conn[data-k=check] i{animation:ksa-blink 1.2s ease-in-out infinite}

/* چیدمان */
.ksa-main{min-height:0;display:grid;grid-template-columns:minmax(330px,390px) minmax(0,1fr);grid-template-rows:minmax(0,1fr);gap:0 20px;padding:20px 24px 24px}
.ksa-side{grid-row:1;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:16px;padding:2px;margin:-2px}
.ksa-res{grid-row:1;min-height:0;display:flex;flex-direction:column;overflow:hidden}
.ksa-card{background:var(--card);border:1px solid var(--line);border-radius:16px;box-shadow:var(--sh);padding:20px}
.ksa-res.ksa-card{padding:0}
.ksa-card h2{font-size:14px;font-weight:700}
.ksa-ch{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px}

/* هشدار */
/* اعلان شناور: خارج از جریان چیدمان، بدون تغییر اندازه یا جایگاه کارت‌ها */
.ksa-banner{position:fixed;z-index:40;top:72px;left:50%;width:max-content;max-width:min(520px,calc(100% - 28px));display:flex;align-items:flex-start;gap:8px;padding:7px 10px;border:1px solid var(--line);border-radius:10px;font-size:12px;line-height:1.65;box-shadow:0 5px 18px rgba(0,0,0,.12);opacity:0;visibility:hidden;pointer-events:none;transform:translate(-50%,-7px);transition:opacity .18s ease,transform .22s cubic-bezier(.2,.7,.2,1),visibility 0s .22s}
.ksa-banner.is-open{opacity:1;visibility:visible;pointer-events:auto;transform:translate(-50%,0);transition-delay:0s}
.ksa-banner-icon{display:flex;flex:none;margin-top:3px}
.ksa-banner-icon .ic{width:14px!important;height:14px!important}
.ksa-banner .t{flex:1;min-width:0;overflow-wrap:anywhere;max-height:110px;overflow:auto}
.ksa-banner button{display:grid;place-items:center;flex:none;width:22px;height:22px;border:0;background:transparent;color:inherit;border-radius:6px;cursor:pointer;opacity:.75;transition:opacity .15s,background .15s}
.ksa-banner button .ic{width:13px;height:13px}
.ksa-banner button:hover{opacity:1;background:rgba(128,128,128,.14)}
.ksa-banner[data-k=err]{background:linear-gradient(var(--errbg),var(--errbg)),var(--card);color:var(--err)}
.ksa-banner[data-k=warn]{background:linear-gradient(var(--warnbg),var(--warnbg)),var(--card);color:var(--warn)}
.ksa-banner[data-k=info]{background:linear-gradient(var(--infobg),var(--infobg)),var(--card);color:var(--info)}
.ksa-banner[data-k=ok]{background:linear-gradient(var(--accbg),var(--accbg)),var(--card);color:var(--acc)}

/* افزودن */
#ksa-page[data-run="1"] .ksa-add{opacity:.55;pointer-events:none}
.ksa-add{transition:opacity .2s}
.ksa-drop{display:flex;flex-direction:column;align-items:center;gap:4px;text-align:center;padding:22px 14px 20px;border:1.5px dashed var(--dash);border-radius:14px;cursor:pointer;transition:border-color .15s,background .15s}
.ksa-drop .ico{width:46px;height:46px;border-radius:50%;background:var(--soft);display:grid;place-items:center;margin-bottom:6px;transition:transform .2s}
.ksa-drop .ico .ic{width:21px;height:21px}
.ksa-drop b{font-size:13.5px;font-weight:700}
.ksa-drop small{font-size:12px;color:var(--mut)}
.ksa-drop:hover,.ksa-drop.over,.ksa-drop:focus-visible{border-color:var(--fg);background:var(--soft);outline:none}
.ksa-drop:hover .ico{transform:translateY(-2px)}
.ksa-finfo{display:flex;align-items:flex-start;gap:8px;margin-top:12px;padding:10px 12px;border-radius:10px;background:var(--soft);color:var(--mut);font-size:12.5px;line-height:1.8;word-break:break-word;animation:ksa-down .2s ease both}
.ksa-finfo .ic{margin-top:4px}
.ksa-finfo[data-k=ok]{background:var(--accbg);color:var(--acc)}
.ksa-finfo[data-k=err]{background:var(--errbg);color:var(--err)}
.ksa-or{display:flex;align-items:center;gap:12px;color:var(--mut);font-size:12px;margin:18px 0 14px}
.ksa-or::before,.ksa-or::after{content:"";flex:1;height:1px;background:var(--line)}
.ksa-lbl{display:block;font-size:12.5px;font-weight:600;margin-bottom:8px}
.ksa-input{display:block;width:100%;min-height:76px;resize:vertical;direction:ltr;text-align:left;font:14px/1.7 ui-monospace,Consolas,monospace;letter-spacing:.4px;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-radius:10px;padding:9px 12px;outline:none;transition:border-color .15s,box-shadow .15s}
.ksa-input::placeholder{color:var(--mut);opacity:.6}
.ksa-input:focus{border-color:var(--fg);box-shadow:0 0 0 3px var(--soft)}
.ksa-input:disabled{opacity:.6}
.ksa-mrow{display:flex;align-items:center;gap:12px;margin-top:10px}
.ksa-hint{flex:1;font-size:12px;color:var(--mut);min-height:20px;line-height:1.7}
.ksa-hint[data-k=warn]{color:var(--warn)}

/* دکمه‌ها */
.ksa-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;height:36px;padding:0 15px;border:1px solid var(--line);background:var(--card);color:var(--fg);border-radius:10px;font:inherit;font-size:13px;font-weight:600;cursor:pointer;white-space:nowrap;transition:background .15s,border-color .15s,opacity .15s,transform .08s}
.ksa-btn:hover:not(:disabled){background:var(--soft)}
.ksa-btn:active:not(:disabled){transform:translateY(1px)}
.ksa-btn:focus-visible{outline:2px solid var(--fg);outline-offset:2px}
.ksa-btn:disabled{opacity:.42;cursor:not-allowed}
.ksa-btn[data-r="1"]:disabled{opacity:.9;cursor:progress}
.ksa-btn.p{background:var(--pbg);border-color:var(--pbg);color:var(--pfg)}
.ksa-btn.p:hover:not(:disabled){background:var(--pbg);opacity:.88}
.ksa-btn.d{color:var(--err)}
.ksa-btn.d:hover:not(:disabled){background:var(--errbg)}
.ksa-btn.g{border-color:transparent;background:transparent;color:var(--mut);height:32px;padding:0 10px;font-size:12.5px}
.ksa-btn.g:hover:not(:disabled){color:var(--fg);background:var(--soft)}
.ksa-btn.lg{height:44px;font-size:14px;border-radius:12px}
.ksa-spin{display:none;width:15px;height:15px;border-radius:50%;border:2px solid currentColor;border-inline-end-color:transparent;animation:ksa-rot .7s linear infinite}
.ksa-btn[data-r="1"] .ksa-spin{display:inline-block}
.ksa-btn[data-r="1"] .pi{display:none}

/* پیشرفت */
.ksa-pct{font-size:20px;font-weight:700;letter-spacing:-.3px}
.ksa-track{height:6px;background:var(--soft);border-radius:6px;overflow:hidden}
.ksa-track i{display:block;height:100%;width:0;background:var(--pbg);border-radius:6px;transition:width .35s ease}
.ksa-ptxt{font-size:12.5px;color:var(--mut);margin-top:10px;min-height:21px}
.ksa-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin:14px 0 16px}
.ksa-stat{background:var(--soft);border-radius:11px;padding:9px 4px 8px;text-align:center}
.ksa-stat b{display:block;font-size:19px;line-height:1.35;font-weight:700}
.ksa-stat span{font-size:11.5px;color:var(--mut)}
.ksa-stat[data-k=ok] b{color:var(--acc)}
.ksa-stat[data-k=dup] b{color:var(--info)}
.ksa-stat[data-k=fail] b{color:var(--err)}
.ksa-cta{display:flex;gap:8px}
.ksa-cta .p{flex:1}

/* نتایج */
.ksa-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px 16px;border-bottom:1px solid var(--line)}
.ksa-seg{display:inline-flex;gap:2px;background:var(--soft);padding:3px;border-radius:11px}
.ksa-seg button{display:inline-flex;align-items:center;gap:6px;border:0;background:transparent;color:var(--mut);font:inherit;font-size:12.5px;font-weight:600;padding:5px 12px;border-radius:8px;cursor:pointer;transition:background .15s,color .15s,box-shadow .15s}
.ksa-seg button span{font-size:11.5px;opacity:.8}
.ksa-seg button:hover{color:var(--fg)}
.ksa-seg button.on{background:var(--card);color:var(--fg);box-shadow:0 1px 2px rgba(0,0,0,.12)}
.ksa-ra{display:flex;gap:2px;flex-wrap:wrap;align-items:center}
.ksa-list{position:relative;flex:1;min-height:0;overflow:auto}
.ksa-lh,.ksa-row{display:grid;grid-template-columns:56px 180px 140px minmax(0,1fr);gap:12px;align-items:center;padding:11px 20px}
.ksa-lh{position:sticky;top:0;z-index:1;background:var(--card);font-size:12px;font-weight:600;color:var(--mut);border-bottom:1px solid var(--line)}
.ksa-row{border-bottom:1px solid var(--line);animation:ksa-in .28s ease both;transition:background .25s}
.ksa-row:hover{background:var(--soft)}
.ksa-row .n{color:var(--mut);font-size:12.5px}
.ksa-row .id{direction:ltr;text-align:right;font:13.5px ui-monospace,Consolas,monospace;letter-spacing:.5px}
.ksa-row .st{--c:var(--mut);--cb:var(--soft);justify-self:start;display:inline-flex;align-items:center;gap:7px;padding:3px 12px 3px 10px;border-radius:999px;font-size:12px;font-weight:600;color:var(--c);background:var(--cb);transition:color .2s,background .2s}
.ksa-row .st em{font-style:normal}
.ksa-row .dot{width:7px;height:7px;border-radius:50%;background:currentColor;flex:none}
.ksa-row .ds{min-width:0;font-size:13px;color:var(--mut)}
.ksa-row .ds .m{display:block}
.ksa-row .ds small{display:block;font-size:12px;opacity:.85;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.ksa-row .ds small:empty{display:none}
.ksa-row[data-s=wait] .dot{opacity:.4}
.ksa-row[data-s=run]{background:var(--soft)}
.ksa-row[data-s=run] .st{--c:var(--pfg);--cb:var(--pbg)}
.ksa-row[data-s=run] .dot{width:11px;height:11px;background:transparent;border:2px solid currentColor;border-inline-end-color:transparent;animation:ksa-rot .7s linear infinite}
.ksa-row[data-s=run] .ds{color:var(--fg)}
.ksa-row[data-s=ok] .st{--c:var(--acc);--cb:var(--accbg)}
.ksa-row[data-s=dup] .st{--c:var(--info);--cb:var(--infobg)}
.ksa-row[data-s=fail] .st{--c:var(--err);--cb:var(--errbg)}
.ksa-row[data-s=fail] .ds .m{color:var(--err)}
.ksa-list[data-f=ok] .ksa-row:not([data-s=ok]),.ksa-list[data-f=dup] .ksa-row:not([data-s=dup]),.ksa-list[data-f=fail] .ksa-row:not([data-s=fail]){display:none}
.ksa-fe{padding:44px 16px;text-align:center;color:var(--mut);font-size:13px}
.ksa-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;text-align:center;padding:30px 20px;color:var(--mut)}
.ksa-empty .ico{width:64px;height:64px;border-radius:50%;background:var(--soft);display:grid;place-items:center;margin-bottom:8px}
.ksa-empty .ico .ic{width:28px;height:28px}
.ksa-empty b{font-size:14.5px;color:var(--fg)}
.ksa-empty span{font-size:12.5px}

/* رها کردن فایل در هر نقطه صفحه */
.ksa-dz{position:fixed;inset:0;z-index:50;display:grid;place-items:center;background:rgba(32,33,36,.55);opacity:0;pointer-events:none;transition:opacity .15s}
.ksa-dz.on{opacity:1}
.ksa-dz div{display:flex;flex-direction:column;align-items:center;gap:10px;padding:44px 72px;border:2px dashed #fff;border-radius:22px;color:#fff;font-size:16px;font-weight:700;background:rgba(32,33,36,.35)}
.ksa-dz .ic{width:34px;height:34px}

@keyframes ksa-fade{from{opacity:0}to{opacity:1}}
@keyframes ksa-in{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}
@keyframes ksa-down{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:none}}
@keyframes ksa-rot{to{transform:rotate(360deg)}}
@keyframes ksa-blink{50%{opacity:.3}}
/* حرکت‌های کوتاه، سبک و بدون تغییر اندازه یا موقعیت چیدمان */
#ksa-page .ksa-top{isolation:isolate;position:relative}
.ksa-ttl{min-width:0;animation:ksa-fade .28s ease backwards}
.ksa-conn{flex:none;transition:background-color .2s ease}
.ksa-card{animation:ksa-panel .32s cubic-bezier(.2,.75,.25,1) backwards;transition:box-shadow .2s ease,border-color .2s ease,background-color .2s ease}
.ksa-pc{animation-delay:.055s}
.ksa-res{animation-delay:.09s}
.ksa-stat{transition:background-color .18s ease,transform .18s ease;animation:ksa-panel .25s ease backwards}
.ksa-stat:nth-child(2){animation-delay:.04s}.ksa-stat:nth-child(3){animation-delay:.08s}.ksa-stat:nth-child(4){animation-delay:.12s}
.ksa-stat b{font-variant-numeric:tabular-nums;transition:color .2s ease}
.ksa-btn{transition:background-color .18s ease,border-color .18s ease,color .18s ease,opacity .18s ease,transform .13s ease,box-shadow .18s ease}
.ksa-btn:active:not(:disabled){transform:scale(.98)}
.ksa-drop{transition:border-color .2s ease,background-color .2s ease,box-shadow .2s ease}
.ksa-seg button.on{animation:ksa-select .18s ease backwards}
.ksa-list:not([hidden]),.ksa-empty:not([hidden]),.ksa-fe:not([hidden]){animation:ksa-fade .22s ease backwards}
.ksa-ra .ksa-btn:not([hidden]),#ksa-stop:not([hidden]){animation:ksa-fade .18s ease backwards}
.ksa-dz div{transform:scale(.98);transition:transform .2s ease}
.ksa-dz.on div{transform:scale(1)}
@media(hover:hover){.ksa-stat:hover{transform:translateY(-2px)}.ksa-btn:hover:not(:disabled){box-shadow:0 2px 6px rgba(0,0,0,.08)}.ksa-drop:hover{box-shadow:0 2px 10px rgba(0,0,0,.05)}}
@keyframes ksa-panel{from{opacity:0;transform:translateY(5px)}to{opacity:1;transform:none}}
@keyframes ksa-select{from{opacity:.75}to{opacity:1}}
@media(max-width:960px){
#ksa-page{height:auto;min-height:100vh;display:block}
.ksa-main{display:block;padding:16px 14px 28px}
.ksa-side{overflow:visible;margin-bottom:16px}
.ksa-res{min-height:420px}
.ksa-list{max-height:70vh}
.ksa-top{padding:0 14px}
}
@media(max-width:640px){
.ksa-ttl p{display:none}
.ksa-top{gap:8px}
.ksa-ttl h1{font-size:13px}
.ksa-conn{font-size:10.5px;padding:5px 8px;gap:5px;max-width:46%;white-space:normal;line-height:1.4}
.ksa-conn i{flex:none}
.ksa-lh,.ksa-row{grid-template-columns:34px 1fr auto;padding:11px 14px}
.ksa-lh .ds{display:none}
.ksa-row .ds{grid-column:1/-1}
}
@media(prefers-reduced-motion:reduce){#ksa-page,#ksa-page *{animation:none!important;transition:none!important;scroll-behavior:auto!important}}
`;

  /* ---------- وضعیت ---------- */
  const S = { rows: [], run: null, running: false, stopping: false, stopped: false, kc: null, pinged: false, miss: 0, cur: null };
  let curJob = null, shown = 0, acked = false, page = null, list = null, lastEvt = 0;
  let pongAt = 0, pingId = '', best = null, jobTab = '', jobPong = 0;
  const q = s => $(page, s);

  const st = document.createElement('style'); st.id = 'ksa-css'; st.textContent = CSS; document.head.appendChild(st);

  /* ---------- ساخت صفحه ---------- */
  function buildPage() {
    page = document.createElement('div'); page.id = 'ksa-page';
    page.innerHTML =
      '<header class="ksa-top" id="ksa-glass-header">' +
      '<div class="ksa-ttl"><h1>' + TITLE + '</h1><p>ثبت خودکار شناسه‌ها در کیسان از طریق iMaster</p></div>' +
      '<div class="ksa-conn" id="ksa-conn" data-k="check"><i></i><span>در حال بررسی اتصال</span></div></header>' +

      '<div class="ksa-banner" id="ksa-banner" aria-hidden="true" inert></div>' +
      '<main class="ksa-main">' +

      '<aside class="ksa-side">' +
      '<section class="ksa-card ksa-add"><div class="ksa-ch"><h2>افزودن شناسه</h2></div>' +
      '<label class="ksa-drop" id="ksa-drop" tabindex="0"><span class="ico">' + ic('sheet') + '</span>' +
      '<b>فایل اکسل را اینجا رها کنید</b><small>یا برای انتخاب فایل کلیک کنید · xlsx، csv</small>' +
      '<input type="file" id="ksa-file" accept=".xlsx,.xlsm,.xls,.csv,.tsv,.txt" hidden></label>' +
      '<div class="ksa-finfo" id="ksa-finfo" hidden></div>' +
      '<div class="ksa-or"><span>یا</span></div>' +
      '<label class="ksa-lbl" for="ksa-in">ورود دستی</label>' +
      '<textarea class="ksa-input" id="ksa-in" rows="3" dir="ltr" inputmode="numeric" autocomplete="off" spellcheck="false" placeholder="2901739603495"></textarea>' +
      '<div class="ksa-mrow"><div class="ksa-hint" id="ksa-hint">' + HINT + '</div><button class="ksa-btn p" id="ksa-add" disabled><span class="t">ثبت</span></button></div>' +
      '</section>' +

      '<section class="ksa-card ksa-pc"><div class="ksa-ch"><h2>وضعیت اجرا</h2><span class="ksa-pct" id="ksa-pct">۰٪</span></div>' +
      '<div class="ksa-track"><i id="ksa-fill"></i></div><div class="ksa-ptxt" id="ksa-ptxt"></div>' +
      '<div class="ksa-stats" id="ksa-stats">' +
      '<div class="ksa-stat" data-k="wait"><b>۰</b><span>در صف</span></div>' +
      '<div class="ksa-stat" data-k="ok"><b>۰</b><span>ثبت‌شده</span></div>' +
      '<div class="ksa-stat" data-k="dup"><b>۰</b><span>تکراری</span></div>' +
      '<div class="ksa-stat" data-k="fail"><b>۰</b><span>ناموفق</span></div></div>' +
      '<div class="ksa-cta"><button class="ksa-btn p lg" id="ksa-go" disabled><i class="ksa-spin"></i>' + ic('play', 'pi') + '<span class="t">آغاز ثبت</span></button>' +
      '<button class="ksa-btn d lg" id="ksa-stop" hidden>' + ic('stop') + '<span class="t">توقف</span></button></div>' +
      '</section></aside>' +

      '<section class="ksa-card ksa-res">' +
      '<div class="ksa-bar"><div class="ksa-seg" id="ksa-seg">' +
      '<button data-f="all" class="on">همه <span>۰</span></button><button data-f="ok">ثبت‌شده <span>۰</span></button>' +
      '<button data-f="dup">تکراری <span>۰</span></button><button data-f="fail">ناموفق <span>۰</span></button></div>' +
      '<div class="ksa-ra">' +
      '<button class="ksa-btn g" id="ksa-copyf" hidden>' + ic('copy') + '<span class="t">کپی ناموفق‌ها</span></button>' +
      '<button class="ksa-btn g" id="ksa-retry" hidden>' + ic('retry') + '<span class="t">ثبت مجدد ناموفق‌ها</span></button>' +
      '<button class="ksa-btn g" id="ksa-csv" hidden>' + ic('down') + '<span class="t">خروجی CSV</span></button>' +
      '<button class="ksa-btn g" id="ksa-clr" hidden>' + ic('trash') + '<span class="t">پاک‌سازی</span></button></div></div>' +
      '<div class="ksa-empty" id="ksa-empty"><span class="ico">' + ic('inbox') + '</span><b>هنوز شناسه‌ای اضافه نشده است</b><span>فایل اکسل را رها کنید یا شناسه را به‌صورت دستی وارد کنید.</span></div>' +
      '<div class="ksa-list" id="ksa-list" data-f="all" hidden><div class="ksa-lh"><span>ردیف</span><span>شناسه</span><span>وضعیت</span><span class="ds">شرح</span></div>' +
      '<div class="ksa-fe" id="ksa-fe" hidden>موردی برای نمایش وجود ندارد.</div></div>' +
      '</section></main>' +
      '<div class="ksa-dz" id="ksa-dz"><div>' + ic('upload') + '<span>فایل را رها کنید</span></div></div>';
    document.body.appendChild(page);
    list = q('#ksa-list');
    wire();
  }

  /* ---------- ابزارهای رابط ---------- */
  function copy(t) {
    try { if (typeof GM_setClipboard === 'function') { GM_setClipboard(t, 'text'); return true; } } catch (e) {}
    try { const x = document.createElement('textarea'); x.value = t; x.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(x); x.select(); const r = document.execCommand('copy'); x.remove(); return r; } catch (e) { return false; }
  }
  function flash(btn, text) {
    const t = $(btn, '.t') || btn, old = t.textContent; t.textContent = text;
    setTimeout(() => { t.textContent = old; }, 1600);
  }
  const BI = { err: 'alert', warn: 'alert', info: 'info', ok: 'check' };
  function banner(kind, text) {
    const b = q('#ksa-banner');
    if (!kind) {
      if (b.contains(document.activeElement)) q('#ksa-in').focus({ preventScroll: true });
      b.classList.remove('is-open'); b.setAttribute('aria-hidden', 'true'); b.inert = true;
      return;
    }
    b.dataset.k = kind;
    if (!$(b, '.t')) {
      b.innerHTML = '<span class="ksa-banner-icon"></span><span class="t" role="status" aria-live="polite" aria-atomic="true"></span><button type="button" aria-label="بستن اعلان">' + ic('x') + '</button>';
      $(b, 'button').onclick = () => banner(null);
    }
    $(b, '.ksa-banner-icon').innerHTML = ic(BI[kind]);
    b.inert = false; b.setAttribute('aria-hidden', 'false');
    $(b, '.t').textContent = text;
    b.classList.add('is-open');
  }
  const fmt = ms => { const s = Math.max(0, Math.round(ms / 1000)); return fa(String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')); };
  function finfo(k, text) {
    const f = q('#ksa-finfo'); f.dataset.k = k || ''; f.hidden = !text;
    f.innerHTML = text ? ic(k === 'err' ? 'alert' : k === 'ok' ? 'check' : 'info') + '<span></span>' : '';
    if (text) $(f, 'span').textContent = text;
    f.style.animation = 'none'; void f.offsetWidth; f.style.animation = '';
  }

  /* ---------- ردیف‌ها ---------- */
  function setDesc(row, desc, tip, name) {
    row.desc = desc || ''; row.name = name || '';
    const d = $(row.el, '.ds');
    $(d, '.m').textContent = row.desc; $(d, 'small').textContent = row.name;
    d.title = tip || '';
  }
  function setRow(row, s, desc, tip, name) {
    row.s = s; row.el.dataset.s = s;
    $(row.el, '.st em').textContent = LBL[s];
    setDesc(row, desc === undefined ? DESC[s] : desc, tip, name);
  }
  function addRow(id) {
    const el = document.createElement('div'); el.className = 'ksa-row';
    el.innerHTML = '<span class="n"></span><span class="id"></span><span class="st"><i class="dot"></i><em></em></span><span class="ds"><span class="m"></span><small></small></span>';
    $(el, '.id').textContent = id;
    list.appendChild(el);
    const row = { el, id, s: 'wait', desc: '', name: '' }; S.rows.push(row); setRow(row, 'wait'); return row;
  }
  function removeRow(r) { r.el.remove(); S.rows.splice(S.rows.indexOf(r), 1); }
  function renumber() { S.rows.forEach((r, i) => { $(r.el, '.n').textContent = fa(i + 1); }); }
  function follow(row) {
    try { list.scrollTo({ top: row.el.offsetTop - list.clientHeight / 2 + row.el.offsetHeight / 2, behavior: 'smooth' }); } catch (e) {}
  }
  function cnt() {
    const c = { all: S.rows.length, wait: 0, run: 0, ok: 0, dup: 0, fail: 0 };
    S.rows.forEach(r => { c[r.s]++; });
    return c;
  }
  /* افزودن شناسه‌ها به صف؛ شناسه‌ای که از قبل در صف است تکرار نمی‌شود و نتیجه قبلیِ بقیه با ردیف تازه جایگزین می‌شود */
  function addIds(ids) {
    const have = new Map(S.rows.map(r => [r.id, r])); let queued = 0, skipped = 0;
    ids.forEach(id => {
      const old = have.get(id);
      if (old && old.s === 'wait') { skipped++; return; }
      if (old) removeRow(old);
      addRow(id); queued++;
    });
    renumber(); updateAll();
    return { queued, skipped };
  }

  function updateAll() {
    if (!page) return;
    const c = cnt(), run = S.run, has = S.rows.length > 0;
    page.dataset.run = S.running ? '1' : '';
    const pct = run && run.n ? Math.round(run.done / run.n * 100) : 0;
    q('#ksa-fill').style.width = pct + '%'; q('#ksa-pct').textContent = fa(pct) + '٪';
    const go = q('#ksa-go'); go.disabled = S.running || !c.wait; go.dataset.r = S.running ? '1' : '';
    $(go, '.t').textContent = S.running ? 'در حال ثبت…' : 'آغاز ثبت' + (c.wait ? ' (' + fa(c.wait) + ')' : '');
    const stp = q('#ksa-stop'); stp.hidden = !S.running; stp.disabled = S.stopping; $(stp, '.t').textContent = S.stopping ? 'در حال توقف…' : 'توقف';
    q('#ksa-copyf').hidden = q('#ksa-retry').hidden = !(c.fail && !S.running);
    q('#ksa-csv').hidden = !has;
    const clr = q('#ksa-clr'); clr.hidden = !has; clr.disabled = S.running;
    q('#ksa-in').disabled = S.running;
    refreshManual();
    q('#ksa-empty').hidden = has; list.hidden = !has;
    const f = list.dataset.f, shownN = f === 'all' ? c.all : c[f];
    q('#ksa-fe').hidden = !has || shownN > 0;
    const sp = $$(q('#ksa-seg'), 'span'); [c.all, c.ok, c.dup, c.fail].forEach((v, i) => { sp[i].textContent = fa(v); });
    $$(q('#ksa-stats'), '.ksa-stat').forEach(el => { $(el, 'b').textContent = fa(c[el.dataset.k]); });
    tick();
  }
  function tick() {
    if (!page) return;
    const run = S.run, el = q('#ksa-ptxt');
    if (!run) { el.textContent = cnt().wait ? 'آماده آغاز ثبت' : 'در انتظار شناسه'; return; }
    const ms = (run.t1 || Date.now()) - run.t0;
    let t = fa(run.done) + ' از ' + fa(run.n) + ' · سپری‌شده ' + fmt(ms);
    if (S.running && run.done > 0 && run.done < run.n) t += ' · باقی‌مانده حدود ' + fmt(ms / run.done * (run.n - run.done));
    el.textContent = t;
  }
  function refreshManual() {
    const inp = q('#ksa-in'), hint = q('#ksa-hint'), v = faDigits(inp.value).trim(), { ok, bad } = parseIds(v);
    let t = HINT, k = '';
    if (v) {
      if (ok.length > 1) t = fa(ok.length) + ' شناسه آماده ثبت است.' + (bad.length ? ' (' + fa(bad.length) + ' مورد نامعتبر)' : '');
      else if (ok.length) t = 'برای ثبت، Enter را بزنید.';
      else {
        k = 'warn';
        t = !/^\d+$/.test(v) ? 'شناسه فقط شامل رقم است.' : v.length !== 13 ? 'تعداد ارقام: ' + fa(v.length) + ' (باید ۱۳ رقم باشد)' : 'شناسه باید با ۲۷۲ یا ۲۹۰ شروع شود.';
      }
    }
    hint.textContent = t; hint.dataset.k = k;
    q('#ksa-add').disabled = S.running || !ok.length;
  }

  /* ---------- اتصال ---------- */
  function connState() {
    const k = S.kc;
    if (!k) return S.pinged ? 'off' : 'check';
    return k.login ? 'login' : 'ok';
  }
  function renderConn() {
    if (!page) return;
    const c = q('#ksa-conn'), s = connState(), k = S.kc;
    const map = { check: ['check', 'در حال بررسی اتصال'], off: ['err', 'تب کیسان متصل نیست'], login: ['warn', 'ورود به کیسان انجام نشده است'], ok: ['ok', k && k.hidden ? 'متصل (تب در پس‌زمینه)' : 'متصل و آماده'] }[s];
    c.dataset.k = map[0]; $(c, 'span').textContent = map[1];
  }
  /* هر ۴ ثانیه یک بار به تب‌های کیسان پینگ می‌دهیم. یک پاسخ دیررس فوراً «قطع» حساب نمی‌شود (دو بار پیاپی بی‌پاسخ لازم است)،
     و اگر چند تب کیسان باز باشد، بهترین پاسخ (واردشده و روی فهرست کالا) نمایش داده می‌شود. */
  const score = v => (v.login ? 0 : 2) + (v.onList ? 1 : 0);
  function ping() {
    const id = Date.now() + '-' + Math.random().toString(36).slice(2, 6);
    pingId = id; best = null;
    GM_setValue(K.PING, { id });
    setTimeout(() => {
      if (pingId !== id || best) return;
      S.miss++;
      if (!S.kc || S.miss >= 2) { S.kc = null; S.pinged = true; }
      renderConn();
    }, 3500);
  }
  GM_addValueChangeListener(K.PONG, (n, o, v, remote) => {
    if (!remote || !v) return;
    pongAt = Date.now(); S.miss = 0; S.pinged = true;
    if (jobTab && v.tab === jobTab) {
      jobPong = Date.now();
      if (S.running && acked && !v.running && Date.now() - lastEvt > 6000) interrupted(MSG.lost);
    }
    if (v.id === pingId) { if (!best || score(v) > score(best)) best = v; S.kc = best; }
    else if (!S.kc) S.kc = v;
    renderConn();
  });
  /* اگر تبِ کیسانی که کار را گرفته بود دیگر پاسخ ندهد، اجرا را قطع‌شده اعلام می‌کنیم */
  function watchdog() { if (S.running && acked && Date.now() - jobPong > 20000) interrupted(MSG.lost); }

  /* ---------- دریافت گزارش از تب کیسان ---------- */
  GM_addValueChangeListener(K.EVT, (n, o, v, remote) => {
    if (!remote || !v || !curJob || v.job !== curJob.id) return;
    lastEvt = Date.now();
    for (; shown < v.list.length; shown++) handle(v.list[shown]);
  });
  GM_addValueChangeListener(K.STEP, (n, o, v, remote) => {
    if (!remote || !v || !curJob || v.job !== curJob.id || !S.run) return;
    const r = S.run.map.get(v.id); if (!r) return;
    lastEvt = Date.now();
    if (r.s === 'wait') { setRow(r, 'run', STEPT[v.s]); S.cur = r; follow(r); }
    else if (r.s === 'run') setDesc(r, STEPT[v.s]);
  });

  /* بازگرداندن ردیف‌های اجرا‌نشده به صف */
  function release(desc) {
    if (S.run) S.run.rows.forEach(r => { if (r.s === 'wait' || r.s === 'run') setRow(r, 'wait', desc); });
  }
  function abort(kind, text) {
    S.running = false; S.stopping = S.stopped = false;
    release(); S.run = null; curJob = null;
    banner(kind, text); updateAll();
  }
  function interrupted(text) {
    if (!S.running) return;
    S.running = false; S.stopping = S.stopped = false;
    if (S.run) S.run.t1 = Date.now();
    release('اجرا نشد'); curJob = null;
    banner('err', text); updateAll();
  }
  function finish() {
    const run = S.run; if (!run) return;
    const stopped = S.stopped;
    S.running = false; S.stopping = S.stopped = false; run.t1 = Date.now();
    release('پس از توقف اجرا نشد');
    const left = cnt().wait;
    banner(run.fail || stopped ? 'warn' : 'ok',
      (stopped ? 'عملیات متوقف شد. ' : 'عملیات پایان یافت. ') +
      'ثبت‌شده: ' + fa(run.ok) + ' | تکراری: ' + fa(run.dup) + ' | ناموفق: ' + fa(run.fail) +
      (left ? ' | در صف مانده: ' + fa(left) : ''));
    curJob = null;
    updateAll();
    const inp = q('#ksa-in'); if (document.activeElement === document.body) inp.focus();
  }
  function handle(e) {
    if (!curJob) return;
    const run = S.run;
    switch (e.type) {
      case 'ack': acked = true; jobTab = e.tab || ''; jobPong = Date.now(); break;
      case 'busy': acked = true; abort('warn', MSG.busy); return;
      case 'login': acked = true; abort('err', MSG.login); return;
      case 'nolist': abort('err', MSG.nolist); return;
      case 'hidden': banner('info', MSG.hidden); break;
      case 'one': {
        const r = run && run.map.get(e.id);
        if (!r) { if (e.id === '-') banner('err', EM.err_exc); break; }
        if (r.s !== 'run' && r.s !== 'wait') break;
        if (e.ok === 1) { run.ok++; setRow(r, 'ok', EM[e.code] || EM.registered, '', e.name); }
        else if (e.ok === 2) { run.dup++; setRow(r, 'dup', EM.duplicate, '', e.name); }
        else {
          run.fail++;
          const site = e.code === 'site';
          setRow(r, 'fail', site ? 'پیام کیسان: ' + (e.detail || EM.err_unknown) : (EM[e.code] || EM.err_exc), site ? '' : (e.detail || ''), e.name);
        }
        run.done++; break;
      }
      case 'stopped': S.stopped = true; break;
      case 'done': finish(); return;
    }
    updateAll();
  }

  /* ---------- شروع و ورودی‌ها ---------- */
  function startRun() {
    if (S.running) return;
    const rows = S.rows.filter(r => r.s === 'wait');
    if (!rows.length) return;
    const cs = connState();
    if (cs === 'login') { banner('err', MSG.login); return; }
    banner(null);
    const ids = rows.map(r => r.id);
    S.run = { rows, map: new Map(rows.map(r => [r.id, r])), n: ids.length, done: 0, ok: 0, dup: 0, fail: 0, t0: Date.now(), t1: 0 };
    S.running = true; S.stopping = S.stopped = false; S.miss = 0;
    curJob = { id: Date.now() + '-' + Math.random().toString(36).slice(2, 7) }; shown = 0; acked = false; lastEvt = Date.now();
    GM_setValue(K.JOB, { id: curJob.id, ids, t: Date.now() });
    const my = curJob.id;
    setTimeout(() => { if (!acked && curJob && curJob.id === my && S.running) abort('err', MSG.noack); }, 8000);
    updateAll();
  }
  function submitManual() {
    if (S.running) return;
    const inp = q('#ksa-in'), { ok, bad } = parseIds(inp.value);
    if (!ok.length) return;
    addIds(ok); inp.value = ''; refreshManual();
    startRun();
    if (bad.length) { const h = q('#ksa-hint'); h.textContent = fa(bad.length) + ' مورد نامعتبر نادیده گرفته شد.'; h.dataset.k = 'warn'; }
  }
  async function importFile(file) {
    if (!file) return;
    if (S.running) { banner('info', MSG.running); return; }
    banner(null); finfo('', 'در حال خواندن فایل…');
    try {
      const res = await readIds(file);
      if (!res.ids.length) { finfo('err', FILE_ERR.none); return; }
      const { queued, skipped } = addIds(res.ids);
      let t = '«' + file.name + '»: ' + fa(res.ids.length) + ' شناسه از ' + res.where.join('، ');
      const extra = [];
      if (res.dup) extra.push(fa(res.dup) + ' تکراری حذف شد');
      if (skipped) extra.push(fa(skipped) + ' مورد از قبل در صف بود');
      if (extra.length) t += ' (' + extra.join('، ') + ')';
      finfo('ok', t);
      if (queued && CFG.autoStartOnImport) startRun();
    } catch (e) {
      const m = String((e && e.message) || '');
      finfo('err', FILE_ERR[m] || FILE_ERR.other);
    }
  }
  function wire() {
    const inp = q('#ksa-in');
    inp.addEventListener('input', refreshManual);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submitManual(); } });
    q('#ksa-add').onclick = submitManual;
    q('#ksa-go').onclick = startRun;
    q('#ksa-stop').onclick = () => { S.stopping = true; GM_setValue(K.CMD, { type: 'stop', t: Date.now() }); updateAll(); };
    q('#ksa-clr').onclick = () => {
      if (S.running) return;
      S.rows.slice().forEach(removeRow); S.run = null; curJob = null;
      banner(null); finfo('', ''); updateAll();
    };
    $$(q('#ksa-seg'), 'button').forEach(b => b.onclick = () => {
      $$(q('#ksa-seg'), 'button').forEach(x => x.classList.toggle('on', x === b)); list.dataset.f = b.dataset.f; list.scrollTop = 0; updateAll();
    });
    const failed = () => S.rows.filter(r => r.s === 'fail').map(r => r.id);
    q('#ksa-copyf').onclick = function () { flash(this, copy(failed().join('\n')) ? 'کپی شد' : 'کپی انجام نشد'); };
    q('#ksa-retry').onclick = () => { S.rows.forEach(r => { if (r.s === 'fail') setRow(r, 'wait'); }); updateAll(); startRun(); };
    q('#ksa-csv').onclick = () => {
      const lines = ['ردیف,شناسه,وضعیت,شرح,نام کالا'];
      S.rows.forEach((r, i) => { lines.push([i + 1, '="' + r.id + '"', LBL[r.s], '"' + r.desc.replace(/"/g, '""') + '"', '"' + r.name.replace(/"/g, '""') + '"'].join(',')); });
      const a = document.createElement('a'), d = new Date(), z = n => String(n).padStart(2, '0');
      a.href = URL.createObjectURL(new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
      a.download = 'ksa-' + d.getFullYear() + z(d.getMonth() + 1) + z(d.getDate()) + '-' + z(d.getHours()) + z(d.getMinutes()) + '.csv';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
    };
    /* فایل: انتخاب، یا رها کردن در هر نقطه از صفحه */
    const drop = q('#ksa-drop'), fi = q('#ksa-file'), dz = q('#ksa-dz');
    fi.onchange = () => { const f = fi.files[0]; fi.value = ''; importFile(f); };
    drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fi.click(); } });
    const hasFiles = e => !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files'));
    let dc = 0;
    page.addEventListener('dragenter', e => { if (!hasFiles(e)) return; e.preventDefault(); dc++; dz.classList.add('on'); drop.classList.add('over'); });
    page.addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
    page.addEventListener('dragleave', e => { if (!hasFiles(e)) return; dc = Math.max(0, dc - 1); if (!dc) { dz.classList.remove('on'); drop.classList.remove('over'); } });
    page.addEventListener('drop', e => {
      if (!hasFiles(e)) return; e.preventDefault(); dc = 0; dz.classList.remove('on'); drop.classList.remove('over');
      importFile(e.dataTransfer.files[0]);
    });
  }

  /* ---------- راه‌اندازی ---------- */
  const dark = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  const applyTheme = () => { page.dataset.theme = dark && dark.matches ? 'dark' : 'light'; };
  buildPage(); applyTheme();
  try { installGlassHeader(q('#ksa-glass-header')); } catch (e) { console.warn('KSA: glass header unavailable', e); }
  if (dark && dark.addEventListener) dark.addEventListener('change', applyTheme);
  window.addEventListener('beforeunload', e => { if (S.running) { e.preventDefault(); e.returnValue = ''; } });
  renderConn(); updateAll(); ping();
  setInterval(ping, 4000); setInterval(tick, 1000); setInterval(watchdog, 3000);
}

/* =====================================================================
   سایت iMaster: یک لیست «افزونه ها» در منوی کناری که از زیر باز می‌شود و گزینه ثبت را در تب جدا باز می‌کند
   ===================================================================== */
function initLauncher() {
  const GROUP = 'افزونه ها (Created with ai)', ITEM = 'ثبت تکی/گروهی شناسه مودیان';
  const REG_URL = location.origin + '/?ksa=1', WIN = 'ksa-registrar';
  const svg = (d, cls) => '<svg class="' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  const IC = {
    plug: 'M12 22v-5M9 8V2M15 8V2M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8z',
    list: 'M11 12H3M16 6H3M16 18H3M18 9v6M21 12h-6',
    down: 'M6 9l6 6 6-6'
  };
  const CSS = `
#ksa-grp{list-style:none;display:block;margin:2px 8px;padding:0;font:inherit;font-size:13px;font-weight:400;color:inherit;user-select:none}
#ksa-grp .ksa-gh,#ksa-grp .ksa-gi{display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:6px;cursor:pointer;transition:background .15s;outline:none}
#ksa-grp .ksa-gh:hover,#ksa-grp .ksa-gi:hover,#ksa-grp .ksa-gh:focus-visible,#ksa-grp .ksa-gi:focus-visible{background:rgba(128,128,128,.14)}
#ksa-grp svg{width:18px;height:18px;flex:none;opacity:.8}
#ksa-grp .ksa-gh span,#ksa-grp .ksa-gi span{flex:1;font-weight:400}
#ksa-grp .ksa-ch{width:16px;height:16px;transition:transform .22s ease}
#ksa-grp.open .ksa-ch{transform:rotate(180deg)}
#ksa-grp .ksa-gb{display:grid;grid-template-rows:0fr;transition:grid-template-rows .22s ease}
#ksa-grp.open .ksa-gb{grid-template-rows:1fr}
#ksa-grp .ksa-gn{min-height:0;overflow:hidden;visibility:hidden;transition:visibility 0s .22s}
#ksa-grp.open .ksa-gn{visibility:visible;transition-delay:0s}
#ksa-grp .ksa-gi{margin-top:2px;padding-inline-start:26px}
.ksa-fab{position:fixed;bottom:14px;left:14px;z-index:999;padding:8px 14px;background:#3c4043;color:#fff;border:0;border-radius:8px;cursor:pointer;font:inherit;font-size:13px}
`;
  /* اگر تب ثبت از قبل باز باشد فقط به آن می‌رویم (بدون بارگذاری مجدد)، وگرنه تب جدید باز می‌شود */
  function openReg() {
    const w = window.open('', WIN);
    if (!w) { window.open(REG_URL, '_blank'); return; }
    let href = ''; try { href = w.location.href; } catch (e) {}
    if (/[?&]ksa=1(&|$)/.test(href)) { try { w.focus(); } catch (e) {} } else w.location.href = REG_URL;
  }
  let menuOpen = false, tries = 0;
  function build() {
    const g = document.createElement('li'); g.id = 'ksa-grp'; if (menuOpen) g.className = 'open';
    g.innerHTML =
      '<div class="ksa-gh" role="button" tabindex="0" aria-expanded="' + menuOpen + '">' + svg(IC.plug) + '<span></span>' + svg(IC.down, 'ksa-ch') + '</div>' +
      '<div class="ksa-gb"><div class="ksa-gn"><div class="ksa-gi" role="button" tabindex="0">' + svg(IC.list) + '<span></span></div></div></div>';
    const gh = g.querySelector('.ksa-gh'), gi = g.querySelector('.ksa-gi');
    gh.querySelector('span').textContent = GROUP; gi.querySelector('span').textContent = ITEM;
    const toggle = () => { menuOpen = !menuOpen; g.classList.toggle('open', menuOpen); gh.setAttribute('aria-expanded', menuOpen); };
    const key = f => e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); f(); } };
    gh.onclick = toggle; gh.onkeydown = key(toggle);
    gi.onclick = openReg; gi.onkeydown = key(openReg);
    return g;
  }
  function addMenu() {
    if (!document.getElementById('ksa-css')) {
      const st = document.createElement('style'); st.id = 'ksa-css'; st.textContent = CSS;
      (document.head || document.documentElement).appendChild(st);
    }
    const ul = document.getElementById('mainSideBar'), g = document.getElementById('ksa-grp');
    if (ul && !g) {
      ul.insertBefore(build(), ul.children[3] || null);
      const f = document.getElementById('ksa-fab'); if (f) f.remove();
    } else if (!ul && !g && ++tries > 6 && document.body && !document.getElementById('ksa-fab')) {
      const b = document.createElement('button'); b.id = 'ksa-fab'; b.className = 'ksa-fab'; b.textContent = ITEM; b.onclick = openReg; document.body.appendChild(b);
    }
  }
  try { addMenu(); } catch (e) {}
  setInterval(() => { try { addMenu(); } catch (e) {} }, 1500);
}

/* =====================================================================
   بخش کیسان (همان تب لاگین‌شده): هیچ اعلان یا دکمه‌ای به صفحه کیسان اضافه نمی‌شود
   ===================================================================== */
function initK() {
  const TAB = Math.random().toString(36).slice(2, 8);
  let running = false, stopFlag = false, jobId = null, stepN = 0;
  const evts = [];
  const emit = o => { evts.push(o); GM_setValue(K.EVT, { job: jobId, list: evts.slice() }); };
  const step = (id, s) => { try { GM_setValue(K.STEP, { job: jobId, id, s, n: ++stepN }); } catch (e) {} };

  /* sleep مبتنی بر Worker تا در تب پس‌زمینه کند نشود؛ در صورت نبود امکان، setTimeout عادی */
  let W = null, wid = 0; const pend = new Map();
  try {
    const blob = new Blob(['onmessage=e=>setTimeout(()=>postMessage(e.data.id),e.data.ms)'], { type: 'text/javascript' });
    W = new Worker(URL.createObjectURL(blob));
    W.onmessage = e => { const r = pend.get(e.data); if (r) { pend.delete(e.data); r(); } };
    W.onerror = () => { W = null; };
  } catch (e) { W = null; }
  const sleep = ms => new Promise(res => {
    if (!W) return setTimeout(res, ms);
    const id = ++wid; pend.set(id, res);
    try { W.postMessage({ id, ms }); } catch (e) { pend.delete(id); return setTimeout(res, ms); }
    setTimeout(() => { if (pend.has(id)) { pend.delete(id); res(); } }, ms + 4000);
  });
  async function wait(fn, tm) {
    const t0 = Date.now(); tm = tm || 15000;
    while (Date.now() - t0 < tm) { const v = fn(); if (v) return v; await sleep(300); }
    return null;
  }

  function txt(el) {
    const c = el.cloneNode(true);
    c.querySelectorAll('mat-icon,.material-icons,.mat-icon,i,svg,.mat-ripple,.mat-mdc-button-persistent-ripple').forEach(x => x.remove());
    return norm(c.textContent);
  }
  const vis = e => e.getClientRects().length > 0;
  /* صفحه ورود: آدرس login یا یک فیلد رمز عبور «قابل‌مشاهده» (فیلد مخفی حساب نمی‌شود) */
  const isLogin = () => /login/i.test(location.pathname + location.hash) || $$(document, 'input[type="password"]').some(vis);
  const overlay = () => document.querySelector('.cdk-overlay-container') || document;
  const isDisabled = b => b.disabled || b.hasAttribute('disabled') || b.getAttribute('aria-disabled') === 'true';

  /* نام کالا از ردیف نتیجه: سلولی که بیشترین حروف را دارد */
  function nameOf(row) {
    let best = '', bs = 0;
    $$(row, '.ag-cell').forEach(c => {
      const t = txt(c), n = (t.match(/[آ-یa-zA-Z]/g) || []).length;
      if (n > bs) { bs = n; best = t; }
    });
    return best.slice(0, 90);
  }

  /* کادرهایی که خودمان بسته‌ایم «مرده» حساب می‌شوند تا به انیمیشن بسته‌شدن وابسته نباشیم */
  const dead = new WeakSet();
  const isLive = d => !dead.has(d) && !d.classList.contains('mdc-dialog--closing');
  const live = () => $$(document, 'mat-dialog-container').filter(isLive);

  function findEl(root, text, exact, outsideOverlay) {
    const t = norm(text);
    const cands = $$(root, 'button,a,[role="menuitem"],[role="button"],[mat-menu-item]').filter(e => {
      if (!vis(e)) return false;
      if (outsideOverlay && e.closest('.cdk-overlay-container')) return false;
      const x = txt(e);
      return exact ? x === t : x.includes(t);
    });
    return cands.find(e => !cands.some(o => o !== e && e.contains(o))) || null;
  }

  function rclick(el) {
    if (controlState !== true || controlReloading) throw new Error('Program disabled');
    try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
    ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click'].forEach(t => {
      const C = (t.startsWith('pointer') && window.PointerEvent) ? PointerEvent : MouseEvent;
      el.dispatchEvent(new C(t, { bubbles: true, cancelable: true }));
    });
  }

  function fill(el, v) {
    if (controlState !== true || controlReloading) throw new Error('Program disabled');
    try { el.scrollIntoView({ block: 'center' }); } catch (e) {}
    el.focus();
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    setter.call(el, ''); el.dispatchEvent(new Event('input', { bubbles: true }));
    let cur = '';
    for (const ch of v) { cur += ch; setter.call(el, cur); el.dispatchEvent(new Event('input', { bubbles: true })); }
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  /* شرح تجاری: فهرست سفید حروف فارسی/انگلیسی، ارقام، ویرگول فارسی و فاصله.
     علائم دیگر حذف می‌شوند؛ نیم‌فاصله و فاصله‌های نامتعارف به فاصله معمولی تبدیل می‌شوند. */
  function cleanCommercialDescription(value) {
    return String(value ?? '').normalize('NFC')
      .replace(/[يى]/g, 'ی').replace(/ك/g, 'ک')
      .replace(/[\s\u200c]+/g, ' ')
      .replace(/[^A-Za-z0-9۰-۹٠-٩آابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهیءأإؤئة، ]/g, '')
      .replace(/ +/g, ' ').trim();
  }

  const descLabel = value => {
    const key = norm(value).replace(/[\s/\\:*：∗]+/g, '');
    return key === 'شرحتجاریکالاخدمت' || key === 'شرحتجاریکالا' || key === 'شرحتجاریخدمت';
  };
  const DESC_INPUTS = 'input:not([type="hidden"]),textarea';
  function commercialField(dialog) {
    if (!dialog) return null;
    const fields = $$(dialog, DESC_INPUTS).filter(e => vis(e) && !/^(button|submit|reset|checkbox|radio|file|password)$/i.test(e.type));
    const matches = new Set();
    for (const el of fields) {
      const labels = [...(el.labels || [])].map(l => l.textContent);
      const ids = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
      ids.forEach(id => { const l = document.getElementById(id); if (l) labels.push(l.textContent); });
      labels.push(el.getAttribute('aria-label'), el.getAttribute('placeholder'), el.getAttribute('title'));
      if (labels.some(descLabel)) matches.add(el);
    }
    /* Angular Material و فرم‌های سفارشی: عنوان کنار فیلد، فقط در ظرفی با یک فیلد قابل مشاهده. */
    const labels = $$(dialog, 'label,mat-label,legend,span,div,p').filter(e => descLabel(e.textContent));
    for (const label of labels) {
      for (let box = label; box && box !== dialog; box = box.parentElement) {
        const inside = fields.filter(el => box.contains(el));
        if (inside.length > 1) break;
        if (inside.length === 1) { matches.add(inside[0]); break; }
      }
    }
    return matches.size === 1 ? [...matches][0] : null;
  }

  async function sanitizeCommercialDescription(dialog) {
    const found = await wait(() => {
      const el = commercialField(dialog);
      return el && el.value.trim() ? el : null;
    }, 8000);
    if (!found) return 'err_desc_field';
    for (let attempt = 0; attempt < 3; attempt++) {
      const el = commercialField(dialog);
      if (!el) return 'err_desc_field';
      const clean = cleanCommercialDescription(el.value);
      if (!clean || !/[A-Za-z0-9۰-۹٠-٩آابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهیءأإؤئة]/.test(clean)) return 'err_desc_clean';
      if (el.value !== clean) {
        if (el.disabled || el.readOnly) return 'err_desc_clean';
        const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
        el.focus();
        setter.call(el, clean);
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.blur();
      }
      /* فرصت همگام‌سازی مدل Angular و کنترل بازنویسی احتمالی توسط سایت. */
      await sleep(400);
      const current = commercialField(dialog);
      if (current && current.value === clean) return null;
    }
    return 'err_desc_clean';
  }

  const esc = () => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 27, which: 27, bubbles: true }));

  async function closeDialogs() {
    for (let k = 0; k < 6; k++) {
      const ds = live();
      if (!ds.length) return true;
      const d = ds[ds.length - 1];
      const b = $$(d, 'button').find(b => /^(بستن|انصراف|لغو|خروج|close|cancel)$/i.test(txt(b)));
      if (b) { rclick(b); await sleep(1000); dead.add(d); }
      else { esc(); await sleep(800); }
    }
    return live().length === 0;
  }

  const mainAdd = () => findEl(document, 'افزودن کالا', false, true);
  const menuPanel = () => $$(overlay(), '.mat-mdc-menu-panel,.mat-menu-panel,[role="menu"]').find(vis);

  async function openSingleAdd() {
    for (let k = 0; k < 3; k++) {
      const main = mainAdd();
      if (!main) return { code: 'err_main' };
      let item = findEl(overlay(), 'افزودن تکی');
      if (!item) {
        if (!menuPanel()) rclick(main);
        item = await wait(() => findEl(overlay(), 'افزودن تکی'), 3500);
      }
      if (item) { rclick(item); return {}; }
      const bd = $(overlay(), '.cdk-overlay-backdrop');
      if (bd) rclick(bd); else esc();
      await sleep(600);
    }
    const seen = $$(overlay(), '[role="menuitem"],[mat-menu-item],.mat-mdc-menu-item,.mat-menu-item').filter(vis).map(txt).slice(0, 10).join(' | ');
    return { code: 'err_menu', detail: seen ? 'گزینه‌های موجود: ' + seen : 'هیچ منویی باز نشد' };
  }

  const SNACK = 'snack-bar-container,simple-snack-bar,.mat-mdc-snack-bar-label,.mdc-snackbar__label,.toast-message,#toast-container .toast,.swal2-popup,[role="alert"]:not(mat-error)';
  const R = (ok, code, detail, name) => ({ ok, code, detail, name });

  async function one(id) {
    step(id, 'open');
    if (!(await closeDialogs())) return R(0, 'err_prev');
    const o = await openSingleAdd();
    if (o.code) return R(0, o.code, o.detail);

    const d1 = await wait(() => live()[0], 10000);
    if (!d1) return R(0, 'err_dialog');
    await sleep(500);

    const plus = await wait(() => document.getElementById('btnAdd__stuffCode'), 5000);
    if (!plus) return R(0, 'err_plus');
    rclick(plus);

    const top = await wait(() => { const a = live(); return a.length > 1 ? a[a.length - 1] : null; }, 10000);
    if (!top) return R(0, 'err_sdialog');
    await sleep(500);

    step(id, 'search');
    const ins = $$(top, 'input.lateral-input');
    const inp = ins.find(i => i.type === 'tel' && i.maxLength === 13) || ins[0];
    if (!inp) return R(0, 'err_sinput');
    fill(inp, id); await sleep(300);

    const sb = findEl(top, 'جستجو', true) || findEl(top, 'جستجو', false);
    if (!sb) return R(0, 'err_sbtn');
    rclick(sb);

    const row = await wait(() => $$(top, '.ag-row').find(r => faDigits(r.textContent).includes(id)), 15000);
    if (!row) return R(0, 'err_notfound');
    const nm = nameOf(row), Rn = (ok, code, detail) => R(ok, code, detail, nm);

    step(id, 'select');
    const cell = row.querySelector('.ag-cell') || row;
    rclick(cell); await sleep(700);

    let sel = findEl(top, 'انتخاب', true);
    if (!sel) return Rn(0, 'err_sel_btn');
    if (isDisabled(sel)) { rclick(cell); await sleep(800); sel = findEl(top, 'انتخاب', true); }
    if (!sel || isDisabled(sel)) return Rn(0, 'err_sel_row');
    rclick(sel); await sleep(1000); dead.add(top);

    step(id, 'fill');
    const inner = await wait(() => {
      const d = live()[0]; if (!d) return null;
      return $$(d, 'input.lateral-input').find(i => i.maxLength === 30 && !i.disabled);
    }, 8000);
    if (!inner) return Rn(0, 'err_inner');
    fill(inner, id); await sleep(400);

    const dd = live()[0];
    step(id, 'clean');
    const descError = await sanitizeCommercialDescription(dd);
    if (descError) return Rn(0, descError);
    const ab = dd && findEl(dd, 'افزودن', true);
    if (!ab) return Rn(0, 'err_add_btn');
    /* آخرین کنترل، درست پیش از کلیک ثبت؛ هرگز متن نامعتبر ارسال نشود. */
    const description = commercialField(dd);
    if (!description || !description.value || description.value !== cleanCommercialDescription(description.value)) return Rn(0, 'err_desc_clean');

    if (!(await refreshControl())) return Rn(0, 'err_disabled');
    step(id, 'submit');
    const old = new Set($$(document, SNACK));
    const fresh = () => { const s = $$(document, SNACK).find(s => !old.has(s) && norm(s.textContent)); return s ? norm(s.textContent) : ''; };
    rclick(ab);

    let snack = '', t0 = Date.now(), closedAt = 0;
    while (Date.now() - t0 < 12000) {
      await sleep(500);
      const s = fresh(); if (s) { snack = s; break; }
      if (!live().length) { if (!closedAt) closedAt = Date.now(); else if (Date.now() - closedAt > 1200) break; }
    }
    const closed = !live().length;
    if (/موجود است|تکرا|فعال در لیست/.test(snack)) return Rn(2, 'duplicate');
    if (/خطا|ناموفق|معتبر نیست/.test(snack)) return Rn(0, 'site', snack.slice(0, 120));
    if (/ثبت شد|موفق/.test(snack)) { dead.add(dd); return Rn(1, 'registered'); }
    if (closed) return Rn(1, snack ? 'registered' : 'maybe');
    return Rn(0, 'err_unknown');
  }

  async function ensureList() {
    const has = () => /commodityservice\/list/.test(location.href);
    if (!has()) {
      const a = document.querySelector('a[href*="commodityservice/list"]');
      if (!a) return false;
      a.click();
      await wait(has, 8000);
    }
    return !!(await wait(mainAdd, 12000));
  }

  async function startJob(ids) {
    if (!(await refreshControl())) return;
    running = true; stopFlag = false;
    let started = false;
    try {
      emit({ type: 'ack', tab: TAB });
      if (document.visibilityState === 'hidden') emit({ type: 'hidden' });
      if (isLogin()) {
        emit({ type: 'login' }); return;
      }
      if (!(await ensureList())) { emit({ type: 'nolist' }); return; }
      started = true;
      for (let i = 0; i < ids.length; i++) {
        if (stopFlag) { emit({ type: 'stopped' }); break; }
        const id = ids[i];
        let r;
        try { r = await one(id); } catch (e) { r = R(0, 'err_exc', String((e && e.message) || e)); }
        emit({ type: 'one', id, ok: r.ok, code: r.code, detail: r.detail, name: r.name });
        try { await closeDialogs(); } catch (e) {}
        await sleep(500);
      }
    } catch (e) {
      try { emit({ type: 'one', id: '-', ok: 0, code: 'err_exc' }); } catch (x) {}
    } finally {
      running = false;
      if (started) { try { emit({ type: 'done' }); } catch (e) {} }
    }
  }

  async function claim(job) {
    await sleep(Math.random() * 200);
    const c = GM_getValue(K.CLAIM, null);
    if (c && c.job === job.id) return false;
    GM_setValue(K.CLAIM, { job: job.id, tab: TAB });
    await sleep(500);
    const f = GM_getValue(K.CLAIM, null);
    return !!f && f.job === job.id && f.tab === TAB;
  }

  GM_addValueChangeListener(K.JOB, async (n, o, job, remote) => {
    if (!remote || !job || !job.ids || !job.ids.length) return;
    if (running) { GM_setValue(K.EVT, { job: job.id, list: [{ type: 'busy' }] }); return; }
    if (!(await claim(job)) || running) return;
    jobId = job.id; evts.length = 0;
    startJob(job.ids);
  });
  GM_addValueChangeListener(K.CMD, (n, o, c, remote) => { if (remote && c && c.type === 'stop') stopFlag = true; });

  /* پاسخ به بررسی اتصال از سمت iMaster */
  GM_addValueChangeListener(K.PING, (n, o, v, remote) => {
    if (!remote || !v) return;
    GM_setValue(K.PONG, {
      id: v.id, t: Date.now(), tab: TAB, running,
      onList: /commodityservice\/list/.test(location.href),
      hidden: document.visibilityState === 'hidden',
      login: isLogin()
    });
  });
}

/* در حالت document-start ممکن است عنصر ریشه هنوز ساخته نشده باشد؛ تا آماده شدن آن صبر می‌کنیم */
const boot = () => { if (isK) initK(); else if (REG) initReg(); else initLauncher(); };
(async () => {
  const allowed = await refreshControl();
  setInterval(() => { void refreshControl(); }, 30000);
  window.addEventListener('focus', () => { void refreshControl(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void refreshControl(); });
  if (!allowed) return;
  if (document.documentElement) boot();
  else { const iv = setInterval(() => { if (document.documentElement) { clearInterval(iv); if (controlState === true && !controlReloading) boot(); } }, 5); }
})();
})();
