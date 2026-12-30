// ==UserScript==
// @name         بازسازی پروفایل و تغییر انبار
// @namespace    http://tampermonkey.net/
// @version      2.12.0
// @description  انتقال دکمه پروفایل کنار نام، باز شدن مستقیم تنظیمات ، دکمه خروج و خط جداکننده زیر «اخیرا»
// @match        http://45.132.172.161:3006/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  if (window.__profileMoveByNameInstalled) return;
  window.__profileMoveByNameInstalled = true;
  console.log('[profile-move] اسکریپت اجرا شد');

  // خط جداکننده کم‌رنگ زیر تب «اخیرا»
  if (!document.getElementById('__recent-divider-style')) {
    var divider = document.createElement('style');
    divider.id = '__recent-divider-style';
    divider.textContent = '#mainSideBar > span:has([data-flat-section="clock"])::after{content:"";display:block;height:1px;margin:6px 18px 8px;background:rgba(0,0,0,.16);border-radius:1px}';
    (document.head || document.documentElement).appendChild(divider);
  }

  // عناصر خود سایت حذف نمی‌شوند، فقط مخفی می‌شوند تا React خطا ندهد
  function hide(el) { el.style.setProperty('display', 'none', 'important'); }

  function css(el, props) {
    for (var name in props) el.style.setProperty(name, props[name], 'important');
  }

  function styleProfileButton(btn) {
    if (!document.getElementById('movedProfileHoverFix')) {
      var st = document.createElement('style');
      st.id = 'movedProfileHoverFix';
      st.textContent = '#movedProfileBtn,#movedProfileBtn:hover,#movedProfileBtn:focus,#movedProfileBtn:active{background:transparent !important;box-shadow:none !important;outline:none !important}#movedProfileBtn .MuiTouchRipple-root{display:none !important}#movedProfileBtn .MuiButton-label{display:flex !important;align-items:center !important;justify-content:center !important}';
      (document.head || document.documentElement).appendChild(st);
    }
    // مخفی‌کردن فلش کنار آیکون
    var label = btn.querySelector('.MuiButton-label');
    if (label) {
      for (var i = 0; i < label.children.length; i++) {
        if (label.children[i].tagName.toLowerCase() === 'svg') hide(label.children[i]);
      }
    }
    var avatar = btn.querySelector('.MuiAvatar-root');
    if (avatar) {
      css(avatar, { width: '42px', height: '42px', 'font-size': '28px' });
      var svg = avatar.querySelector('svg');
      if (svg) css(svg, { width: '30px', height: '30px' });
      var wrap = avatar.parentElement;
      if (wrap) css(wrap, { width: '42px', height: '42px', display: 'flex', 'align-items': 'center', 'justify-content': 'center' });
    }
    css(btn, { padding: '2px', 'line-height': '1', 'align-self': 'center' });
    var nameWrap = document.querySelector('#sideBar #profileSidebar');
    if (nameWrap) {
      css(nameWrap, { 'margin-inline-start': '12px', 'text-align': 'right', 'align-items': 'flex-start' });
      var spans = nameWrap.querySelectorAll('span');
      for (var s = 0; s < spans.length; s++) css(spans[s], { 'text-align': 'right', 'align-self': 'flex-start' });
    }
  }

  function fixProfileMenu() {
    var list = document.querySelector('#simple-menu ul.MuiMenu-list');
    if (!list) return;
    var av = list.querySelector('[data-test="avatarChange"]');
    if (av) {
      var p = av.parentElement;
      hide(p && p.parentElement === list ? p : av);
    }
    for (var i = 0; i < list.children.length; i++) {
      var item = list.children[i];
      if (item.tagName === 'LI') continue;
      if ((item.textContent || '').indexOf('ستاد') === -1) continue;
      css(item, { 'text-align': 'right', direction: 'rtl', 'font-size': '12px', padding: '8px 16px 4px', width: '100%', 'box-sizing': 'border-box' });
      var kids = item.querySelectorAll('*');
      for (var k = 0; k < kids.length; k++) {
        css(kids[k], { display: 'block', 'text-align': 'right', 'font-size': '12px', 'line-height': '1.6' });
      }
      break;
    }
  }

  // مقایسه متن بدون حساسیت به ی/ک عربی
  function norm(t) {
    return (t || '').replace(/\u064A/g, '\u06CC').replace(/\u0643/g, '\u06A9').trim();
  }

  // منوی پروفایل را باز می‌کند و روی گزینه موردنظر کلیک می‌کند
  function clickMenuItem(text, done) {
    var btn = document.querySelector('button[aria-controls="simple-menu"]') || document.querySelector('#movedProfileBtn');
    if (!btn) { console.warn('[profile-move] دکمه پروفایل پیدا نشد'); done(); return; }
    btn.click(); // کلیک برنامه‌ای: به خود سایت می‌رسد
    var tries = 0;
    var timer = setInterval(function () {
      tries++;
      var items = document.querySelectorAll('#simple-menu ul.MuiMenu-list > li');
      for (var i = 0; i < items.length; i++) {
        if (norm(items[i].textContent).indexOf(text) !== -1) {
          clearInterval(timer);
          items[i].click();
          done();
          return;
        }
      }
      if (tries > 30) {
        clearInterval(timer);
        console.warn('[profile-move] گزینه پیدا نشد: ' + text);
        done();
      }
    }, 100);
  }

  var settingsOpening = false;
  function openSettingsDirectly() {
    if (settingsOpening) return;
    settingsOpening = true;
    clickMenuItem('تنظیمات', function () {
      setTimeout(function () { settingsOpening = false; }, 800);
    });
  }

  function showLogoutDialog() {
    var old = document.querySelector('#movedLogoutDialog');
    if (old) old.remove();
    var dlg = document.createElement('div');
    dlg.id = 'movedLogoutDialog';
    dlg.setAttribute('role', 'dialog');
    dlg.style.cssText = 'position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45);font-family:Tahoma,Arial,sans-serif';
    var box = document.createElement('div');
    box.style.cssText = 'background:#fff;border-radius:10px;padding:22px 26px;min-width:280px;max-width:90vw;text-align:center;box-shadow:0 10px 40px rgba(0,0,0,.3)';
    var msg = document.createElement('div');
    msg.textContent = 'آیا میخواهید خارج شوید؟';
    msg.style.cssText = 'font-size:16px;color:#222;margin-bottom:18px';
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:10px;justify-content:center';
    var yesBtn = document.createElement('button');
    yesBtn.type = 'button';
    yesBtn.textContent = 'بله';
    yesBtn.style.cssText = 'padding:8px 22px;border:0;border-radius:6px;background:#c62828;color:#fff;cursor:pointer;font-size:14px';
    var noBtn = document.createElement('button');
    noBtn.type = 'button';
    noBtn.textContent = 'خیر';
    noBtn.style.cssText = 'padding:8px 22px;border:1px solid #ccc;border-radius:6px;background:#f5f5f5;color:#333;cursor:pointer;font-size:14px';
    noBtn.addEventListener('click', function () { dlg.remove(); });
    yesBtn.addEventListener('click', function () {
      dlg.remove();
      clickMenuItem('خروج', function () {});
    });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.remove(); });
    row.append(yesBtn, noBtn);
    box.append(msg, row);
    dlg.appendChild(box);
    document.body.appendChild(dlg);
  }

  // دکمه سه خط سایت
  function findMenuButton() {
    return document.getElementById('toggleMenuIcon');
  }

  function ensureLogoutButton() {
    var menuBtn = findMenuButton();
    var msgBtn = document.querySelector('#header #messageNotify');
    // اگر سه خط پیدا نشد، آیکون خروج در هدر می‌ماند و گم نمی‌شود
    var anchor = menuBtn || (msgBtn && msgBtn.parentElement);
    if (!anchor) return;
    if (!document.getElementById('movedLogoutStyle')) {
      var st = document.createElement('style');
      st.id = 'movedLogoutStyle';
      st.textContent = '#movedLogoutBtn{width:34px !important;height:34px !important;min-width:0 !important;padding:0 !important;border:0 !important;border-radius:50% !important;display:inline-flex !important;align-items:center !important;justify-content:center !important;align-self:center !important;flex:0 0 auto !important;background:transparent !important;color:#8a8f98 !important;cursor:pointer !important;transition:background-color .2s,color .2s}'
        + '#movedLogoutBtn:hover,#movedLogoutBtn:focus-visible{background:rgba(198,40,40,.09) !important;color:#c62828 !important}';
      (document.head || document.documentElement).appendChild(st);
    }
    var logoutBtn = document.querySelector('#movedLogoutBtn');
    if (!logoutBtn) {
      logoutBtn = document.createElement('button');
      logoutBtn.id = 'movedLogoutBtn';
      logoutBtn.type = 'button';
      logoutBtn.title = 'خروج';
      logoutBtn.setAttribute('aria-label', 'خروج');
      logoutBtn.innerHTML = '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/><path d="M8 8l-4 4 4 4"/><path d="M4 12h11"/></svg>';
      logoutBtn.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        showLogoutDialog();
      }, true);
    }
    if (logoutBtn.nextElementSibling !== anchor) {
      var model = menuBtn || msgBtn;
      // همان کلاس سه خط را می‌گیرد تا در همان جا قرار بگیرد
      logoutBtn.className = model.className;
      anchor.before(logoutBtn);
    }
    if (menuBtn) {
      menuBtn.setAttribute('data-replaced-by-logout', '1');
      hide(menuBtn);
    }
  }

  function bindProfileClick(btn) {
    if (btn.dataset.settingsBound === '1') return;
    btn.dataset.settingsBound = '1';
    btn.addEventListener('click', function (ev) {
      // فقط کلیک واقعی کاربر گرفته شود؛ کلیک خود اسکریپت باید منو را باز کند
      if (!ev.isTrusted) return;
      ev.preventDefault();
      ev.stopPropagation();
      openSettingsDirectly();
    }, true);
  }

  function moveProfileButton() {
    var side = document.querySelector('#sideBar');
    if (!side) return;
    var nameWrap = side.querySelector('#profileSidebar');
    if (!nameWrap) return;
    var btn = document.querySelector('button[aria-controls="simple-menu"]') || document.querySelector('#movedProfileBtn');
    if (!btn) return;

    var moved = btn.nextElementSibling === nameWrap;
    var imgWrap = moved ? btn.previousElementSibling : nameWrap.previousElementSibling;
    if (imgWrap && imgWrap.tagName !== 'BUTTON' && imgWrap.querySelector('img')) hide(imgWrap);

    if (!moved) {
      var oldParent = btn.parentElement;
      var innerAvatar = btn.querySelector('#profileAvatar');
      if (innerAvatar) innerAvatar.removeAttribute('id');
      btn.id = 'movedProfileBtn';
      css(btn, { margin: '0', 'min-width': '0', color: 'inherit', flex: '0 0 auto' });
      nameWrap.before(btn);
      if (oldParent && oldParent.children.length === 0 && oldParent !== document.body) hide(oldParent);
    }
    styleProfileButton(btn);
    bindProfileClick(btn);
  }

  // آواتار و نام را با ستون آیکون‌های منو هم‌تراز می‌کند
  function alignRow() {
    var side = document.querySelector('#sideBar');
    var btn = document.querySelector('#movedProfileBtn');
    var nameWrap = side && side.querySelector('#profileSidebar');
    if (!btn || !nameWrap) return;
    var avatar = btn.querySelector('.MuiAvatar-root') || btn;
    var a = avatar.getBoundingClientRect();
    if (!a.width) return;
    var center = a.left + a.width / 2;
    var xs = [];
    var icons = side.querySelectorAll('svg, .material-icons');
    for (var i = 0; i < icons.length; i++) {
      if (btn.contains(icons[i])) continue;
      var r = icons[i].getBoundingClientRect();
      var x = r.left + r.width / 2;
      if (r.width >= 14 && r.width <= 32 && r.top > a.bottom && Math.abs(x - center) < 40) xs.push(x);
    }
    if (!xs.length) return;
    xs.sort(function (m, n) { return m - n; });
    var diff = xs[Math.floor(xs.length / 2)] - center; // میانه
    if (Math.abs(diff) < 0.5) return;
    var offset = (parseFloat(btn.style.left) || 0) + diff;
    css(btn, { position: 'relative', left: offset + 'px' });
    css(nameWrap, { position: 'relative', left: offset + 'px' });
  }

  // کادر جستجو: حذف ذره‌بین، وسط‌چین کردن (هم‌عرض خط جداکننده منو) و متن راهنمای ثابت
  function ensureSearchBox() {
    if (!document.getElementById('movedSearchStyle')) {
      var st = document.createElement('style');
      st.id = 'movedSearchStyle';
      st.textContent = '#sideBar span[data-flat-key="search"]{display:none !important}'
        + '#sideBar div:has(> [data-test="menuSearchInput"]){justify-content:center !important;padding-left:0 !important;padding-right:0 !important}'
        + '#sideBar [data-test="menuSearchInput"]{width:calc(100% - 56px) !important;max-width:none !important;flex:0 0 calc(100% - 56px) !important;margin-left:auto !important;margin-right:auto !important}'
        + '#searchInputSidebar{direction:rtl;text-align:right}'
        + '#searchInputSidebar::placeholder{color:#000 !important;opacity:.4 !important;font-size:13px}'
        + '#searchInputSidebar:focus::placeholder{opacity:0 !important}';
      (document.head || document.documentElement).appendChild(st);
    }
    var input = document.getElementById('searchInputSidebar');
    if (input && input.getAttribute('placeholder') !== 'جستجو کنید') input.setAttribute('placeholder', 'جستجو کنید');
  }

  function run() {
    try { moveProfileButton(); fixProfileMenu(); ensureLogoutButton(); alignRow(); ensureSearchBox(); }
    catch (e) { console.error('[profile-move]', e); }
  }

  var scheduled = false;
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(function () { scheduled = false; run(); });
  }

  run();
  setInterval(run, 1000); // پس از باز و بسته شدن سایدبار دوباره تراز شود
  window.addEventListener('resize', schedule);
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });
})();
