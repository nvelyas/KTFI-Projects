// ==UserScript==
// @name         اتوماسیون ثبت کالا (جایگذاری)
// @namespace    kala-automation
// @version      1.0.0
// @description  پر کردن خودکار فرم «ایجاد کالا» از روی فایل اکسل — پنل داخل سایت، هماهنگ با رنگ و فونت سایت
// @match        http://45.132.172.161:3006/*
// @run-at       document-idle
// @noframes
// @grant        none
// @updateURL    https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/product-automation.user.js
// @downloadURL  https://raw.githubusercontent.com/nvelyas/KTFI-Projects/main/product-automation.user.js
// ==/UserScript==
(function () {

  // ================= شبیه‌ساز chrome.* برای اجرا داخل خود سایت =================
  const TARGET_HASH = "#/product/productmain/create";   // فقط در همین صفحه فعال می‌شود
  const BTN_ID = "kalaFillerBtn";
  const isTargetPage = () => (location.hash || "").indexOf(TARGET_HASH) === 0;

  const chrome = (() => {
    const PFX = "kalaFiller.";
    const listeners = [];
    const msgHandlers = [];
    const read = (k) => { try { const v = localStorage.getItem(PFX + k); return v == null ? undefined : JSON.parse(v); } catch (e) { return undefined; } };
    const emit = (ch) => Promise.resolve().then(() => listeners.slice().forEach(fn => { try { fn(ch, "local"); } catch (e) {} }));
    const keysOf = (k) => k == null ? Object.keys(localStorage).filter(x => x.indexOf(PFX) === 0).map(x => x.slice(PFX.length))
      : typeof k === "string" ? [k] : Array.isArray(k) ? k : Object.keys(k);
    const local = {
      async get(keys) { const out = {}; keysOf(keys).forEach(k => { const v = read(k); if (v !== undefined) out[k] = v; }); return out; },
      async set(obj) {
        const ch = {};
        for (const k of Object.keys(obj)) {
          const nv = obj[k] === undefined ? undefined : JSON.parse(JSON.stringify(obj[k]));
          const ov = read(k);
          try { localStorage.setItem(PFX + k, JSON.stringify(nv)); }
          catch (e) { console.error("[kala] ذخیره نشد (حافظه‌ی مرورگر پر است؟)", e); throw e; }
          ch[k] = { oldValue: ov, newValue: nv };
        }
        emit(ch);
      },
      async remove(keys) {
        const ch = {};
        keysOf(keys).forEach(k => { const ov = read(k); localStorage.removeItem(PFX + k); ch[k] = { oldValue: ov }; });
        emit(ch);
      }
    };
    // تغییرات از تب دیگر
    window.addEventListener("storage", (ev) => {
      if (!ev.key || ev.key.indexOf(PFX) !== 0) return;
      const p = (s) => { try { return s == null ? undefined : JSON.parse(s); } catch (e) { return undefined; } };
      emit({ [ev.key.slice(PFX.length)]: { oldValue: p(ev.oldValue), newValue: p(ev.newValue) } });
    });
    return {
      storage: { local, onChanged: { addListener: (fn) => listeners.push(fn) } },
      runtime: {
        onMessage: { addListener: (fn) => msgHandlers.push(fn) },
        sendMessage: async () => ({ ok: false, error: "no-background" }),
        getManifest: () => ({ version: "4.3.0" })
      },
      tabs: {
        query: async () => [{ id: 1 }],
        sendMessage: (id, msg) => new Promise((resolve) => {
          let any = false;
          msgHandlers.forEach(h => { try { if (h(msg, {}, resolve) === true) any = true; } catch (e) {} });
          if (!any) resolve(undefined);
        })
      }
    };
  })();

  // ================= تم: رنگ تاکیدی، فونت و روشن/تیره از خود سایت گرفته می‌شود =================
  const FALLBACK_FONT = '"Vazirmatn","Segoe UI",Tahoma,sans-serif';
  function siteTheme() {
    const parse = (c) => { const m = /rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)(?:[\s,\/]+([\d.]+))?/.exec(c || ""); return m ? { r: +m[1], g: +m[2], b: +m[3], a: m[4] == null ? 1 : +m[4] } : null; };
    const lum = (c) => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    try {
      for (const el of [document.querySelector("#root"), document.body, document.documentElement]) {
        if (!el) continue;
        const c = parse(getComputedStyle(el).backgroundColor);
        if (c && c.a > 0.5) { bg = c; break; }
      }
    } catch (e) {}
    const dark = lum(bg) < 110;
    let accent = null;
    const sels = [".MuiButton-containedPrimary", ".MuiAppBar-colorPrimary", ".MuiFab-primary", ".MuiButton-outlinedPrimary", ".MuiButton-textPrimary",
      ".MuiCheckbox-colorPrimary.Mui-checked", ".MuiSwitch-colorPrimary.Mui-checked", ".MuiTab-textColorPrimary.Mui-selected", ".MuiLink-root"];
    try {
      outer: for (const sel of sels) {
        const el = document.querySelector(sel); if (!el) continue;
        const cs = getComputedStyle(el);
        for (const p of ["backgroundColor", "color"]) {
          const c = parse(cs[p]);
          if (c && c.a > 0.5 && Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b) > 40) { accent = c; break outer; }
        }
      }
    } catch (e) {}
    accent = dark ? { r: 138, g: 176, b: 214 } : { r: 33, g: 50, b: 69 };   // رنگ امضای سایت #213245
    let font = "";
    try { font = getComputedStyle(document.body).fontFamily || ""; } catch (e) {}
    return {
      dark, accent: "rgb(" + accent.r + "," + accent.g + "," + accent.b + ")",
      onAccent: lum(accent) > 175 ? "#111" : "#fff",
      font: (font ? font + "," : "") + FALLBACK_FONT
    };
  }
  function kalaApplyTheme(host) {
    const t = siteTheme();
    host.style.setProperty("--accent", t.accent);
    host.style.setProperty("--on-accent", t.onAccent);
    host.style.setProperty("--font", t.font);
    if (t.dark) host.setAttribute("data-dark", ""); else host.removeAttribute("data-dark");
    return t;
  }
  function kalaFallbackCss() {
    const t = siteTheme(), bg = t.dark ? "#1f232b" : "#ffffff", ink = t.dark ? "#e8ebf2" : "#1d2330";
    return "#kala-filler-fallback{position:fixed;top:72px;left:50%;transform:translateX(-50%);width:min(380px,90vw);height:84px;z-index:2147483647;" +
      "border:2px solid " + t.accent + ";border-radius:10px;padding:10px 12px;font:500 13px/1.8 " + t.font + ";direction:rtl;background:" + bg + ";color:" + ink + ";" +
      "box-shadow:0 8px 28px rgba(0,0,0,.28);box-sizing:border-box;resize:none;outline:none;animation:kalaFallbackIn .22s cubic-bezier(.2,.8,.2,1) both}" +
      "@keyframes kalaFallbackIn{from{opacity:0;transform:translate(-50%,-10px)}to{opacity:1;transform:translate(-50%,0)}}#kala-filler-fallback::placeholder{color:#8b94a5}";
  }


  // ================= فهرست‌های ثابت: تامین‌کننده و گروه کالایی =================
  const KALA_SUPPLIERS = [
  "فرداد بلوط رادين",
  "پارس نام آوران سلامت",
  "داروسازي كيمياگر طوس",
  "بهتا دارو آفرينش",
  "فرآورده هاي گياهي اديب اكسير",
  "دارو سازي سينا فرآور اسپادانا",
  "داروسازي آرايشي بهداشتي و شوينده ريحان نقش جهان",
  "دارو سازي گنجينه عصاره طبيعت ( نوشاد )",
  "بنيان كسري سرشت سلامت",
  "صنايع مكمل غذايي و دارويي آريا بصيرت",
  "اكسير گستر اسپادانا",
  "رضا دارو البرز",
  "سوبا داروي ترنج",
  "سبزدارو اسپادانا",
  "نياك",
  "هربال گستر",
  "مجتمع صنايع دينه ايران",
  "زرين اورامان دارو",
  "خرمشهر دارو",
  "نوتك فار",
  "گل دارو",
  "كيمياكالاي رازي",
  "اكسير آفرين آريا",
  "مه داروي طوبي نظرآباد ( مهدارو )",
  "بهسان پارس پويش",
  "مانا فارمد",
  "گروه پزشكي داروسازي همراه",
  "مجتمع دانش بنيان كشت و صنعت خرمان",
  "ايده داروي پارس",
  "طب طبيعي سبز ديموند",
  "رفسنجان دارو",
  "داروسازي حنان بروجن",
  "پارت كيميا",
  "گياهان قائم دارو",
  "پور سينا",
  "ايده دارو طب",
  "ايران دارو",
  "اهورا دارو",
  "باريج اسانس",
  "حكيم مومن",
  "آنا فرما بهي اسپادانا",
  "اليس دارو",
  "ترانه هاي شفا بخش طبيعت",
  "باير بهساز دارو",
  "اريكه تجارت ويستا",
  "پاليز طب شفق",
  "پارس آرا كهن مهرداد",
  "اكسير طب فاوا",
  "آرام پيشداد ارس آزما",
  "سيمرغ داروي عطار",
  "آواي ليان داروي پارس",
  "احمد صلواتي نيك",
  "زجاج درمان طوس",
  "شركت ويستا رادين آپادانا",
  "كاوشگران سلامت بنيان",
  "كيميا شفا بخش آرين (ايموشن)",
  "عطراگين",
  "نيكولايف",
  "فرشته جويان",
  "دلتا برن",
  "كيميا دارو سپهر",
  "باد رنگ طب كوهستان",
  "ايده آراي پيشگام",
  "توليد فرآورده هاي طب سنتي نيكا",
  "كشت و صنعت و داروسازي گياه اسانس دكتر سليماني",
  "پرولايف",
  "تجارت كيميا",
  "شفا نگر نظري",
  "ستاره گنبد مينا",
  "بهارپايا",
  "توليدي بهداشتي آرايشي روژين (وي وان)",
  "پرمون",
  "برند لينفيلد",
  "ديسان فارما",
  "جهان فارمد",
  "توسن دارو",
  "بلك سكرت",
  "دارويي زرد بند",
  "فيتومد",
  "صنايع مكمل سازي ستارگان نيك",
  "تجهيزات پزشكي برنا طب ايساتيس",
  "ستاره درخشان رسام",
  "فرآورده هاي زيستي پرديس رشد مهرگان",
  "سلامت پرمون امين",
  "سجاد داروي شرق",
  "داروسازي مينو",
  "سبحان دارو",
  "لابراتوار داروسازي مينا",
  "نيك اختر آريا",
  "اميد پارسينا دماوند",
  "پارس بهروزان جم",
  "آميتيس نيك دارو",
  "دارو درمان كيان",
  "داروسازي كوثر",
  "دي دارو بهديس",
  "عماد درمان پارس",
  "لابراتوار داروسازي و بهداشتي شفا",
  "پاد جندي شاپور",
  "داروسازي فاران شيمي",
  "داروسازي سامي ساز",
  "داياژن فارمد",
  "دارو درمان سلفچگان",
  "توسعه امين دارو آراد",
  "سيروان تجارت كيميا",
  "داروسازي آوه سينا",
  "داروسازي تسنيم",
  "اوكسين داروي وشت",
  "سلمي دارو",
  "به آوران آرش",
  "بندار دارو درمان نوين",
  "آرمان زيست فارمد",
  "گياهان سبز زندگي",
  "اهورا سپند كامبادنه",
  "شركت شهنام زنده رود اسپادانا",
  "بهنود گستران منتخب پارتاك (بهنومد)",
  "شركت فناوري نانو دارو البرز",
  "تك ژن زيست",
  "نويا ويژن آريان",
  "حكيمان طب كار ( يوروويتال )",
  "دلتا دارو",
  "اميد طب كوشا",
  "داروسازي عماد (اينتيمكس)",
  "آرمان شيمي بينالود سبز",
  "حامي بهداشت آريا",
  "توسعه تجارت هرو",
  "بنيان پوشش كاسپين",
  "پايدار سلولز لوتوس",
  "بهان گستر گوهر رود",
  "بهنوار ايران",
  "شميم طبيعت آرا",
  "توليدي و صنعتي طنين بهداشت پارس",
  "عود كالا",
  "پيمان كالاي كاسپين",
  "گلريز آناهيتا",
  "آريا فارمد پيشگامان سلامت",
  "پارسا طبيعت درمان كهن",
  "داروسازي و مكمل سازي ايساتيس دارو پارس",
  "تقطير خراسان",
  "اكسير گل سرخ",
  "ويستا يگانه نوين آفاق",
  "امين سلامت فارمد",
  "سگال آزماي ايرانيان",
  "شركت كارو فارمد آريا",
  "زيست فناوران سلامت و پويايي فواد",
  "شركت جهان بيتا ايده گستر البرز",
  "طبا زيست پليمر",
  "آباديس داروي آژند",
  "داروسازي آرايشي و بهداشتي ايران داروك",
  "نانو الوند آراد",
  "رايا گستران اكسير",
  "رز فارمد پارسيان",
  "نفس زيست فارمد",
  "ابيان فارمد",
  "پخش سيلانه سبز يگانه (تبريز)",
  "وارنا پژوهش آريا",
  "آسا دارو پويش",
  "طبيعت سبز دانژه",
  "ايران آوند فر",
  "مفيد دارو سلامت",
  "آران زيست آرا فارمد",
  "گسترش ميلاد فارمد",
  "به سازان پژوهان اميد آريا",
  "هورسا تجارت مارال",
  "زيست محصول پارسيان",
  "شركت ماژين دارو ماد",
  "شركت رز طلايي راشن",
  "دارويي آرايشي بهداشتي آريان كيميا تك",
  "توليدي و بازرگاني برزويه حكيم",
  "مبنا شيمي پارس",
  "فاطمه كمر زرين(فروشگاه اناهيتا)",
  "شركت نانو پويا پليمر تيس",
  "شركت گنجينه گياهان پارسيان",
  "شكوفا منش",
  "آوش پارسه عرشيا",
  "پخش طبيعت زنده",
  "داروسازي بهداشتي دكتر جهانگير",
  "اوتانا طب ليان",
  "داروسازي مهر و ماه",
  "شركت داروسازي مرجان داروي بهتا طب",
  "كيهان دارو شيمي",
  "شركت علمي تحقيقاتي فراطب ايساتيس شرق",
  "دارو پژوهان پاسارگاد",
  "آوامهر خاورميانه",
  "نادين بهداشت اسپادانا",
  "آريان ليان پخش",
  "پخش سيلانه سبز يگانه (مشهد)",
  "جهان گستر آسمان",
  "رايان اكسير سلامت",
  "شركت التيام طب آسيا",
  "ساج پاد دارو",
  "آرايشي بهداشتي آوين(خالقي)",
  "رايا آتيس آريا",
  "بازرگاني لوازم آرايشي و بهداشتي عرب زاده",
  "صبادارو اسپادانا",
  "ارمغان سلامت طبيعت",
  "نوين كاران ميلان نو ( استلا )",
  "داروسازي گياهي وشا دارو پارس",
  "تيزبر كمرد",
  "كيان دارو پارسيان",
  "افق ورزش و سلامت",
  "پارس آيلين مهر (دكتر سان)",
  "دنا پاك بوير(ژامينه)",
  "نوشداروي توسن سلامت",
  "دارو درمان آريا سپاهان",
  "دارو افشان شايگان",
  "نگين دارو اكسير سلامت",
  "تچرا دارو",
  "صنعتي شهدزاگرس جهان بين",
  "صنايع آزمايشگاهي و دارويي انيسان",
  "سما نيك سلامت گستر",
  "بازرگاني آسيا تجارت هوپاد",
  "نوا ژن فارمد",
  "بسته فرآوره هاي برنج پورشريف",
  "سانا سپهر خجسته فال (نانو الوند)",
  "طب گياه امير",
  "اهورا پخش امين",
  "شركت لابراتوارهاي داروهاي گياهي طبيعت زنده",
  "شركت اهورا مهرگان شرق",
  "باران بسپار قم",
  "رستاك طب پايا",
  "صنايع غذايي و داروئي ايليا پارس",
  "شركت گياهان زرين رامونا",
  "داروسازي پارس تك رخ",
  "مفيد بهساز دارو التيام",
  "داروسازي فومن وش",
  "توسعه دارو درمان مهرسام",
  "دارو درمان سپهر",
  "پديده بهداشت راد طبرستان",
  "ارمغان طبيعت ميهن سلامت",
  "شكوه دارو اكسير",
  "تريتا داروي آرتا",
  "پارسيان كر پروتئين دارو",
  "تچرا فارمد",
  "ندا درمان نيما",
  "يوتاب طب پارس",
  "داروسازي آوان دارو اكسير",
  "شركت اوج بلندسيمرغ",
  "كاويان داروي توس",
  "شركت راد بهين دانش",
  "كيميا سديد دارو",
  "كالاگستر راه ها و ستاره ها"
];
  const KALA_GROUPS = ["دارويي", "مكمل", "تجهيزات", "آرايشي بهداشتي", "ملزومات دارويي"];
  const kalaNk = (s) => String(s == null ? "" : s).replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\u200c\s]+/g, "").toLowerCase();
  function kalaAllSuppliers(custom) {
    const seen = new Set(), out = [];
    KALA_SUPPLIERS.concat(Array.isArray(custom) ? custom : []).forEach((x) => {
      const k = kalaNk(x); if (!k || seen.has(k)) return;
      seen.add(k); out.push(String(x).replace(/\s+/g, " ").trim());
    });
    return out.sort((a, b) => kalaNk(a).localeCompare(kalaNk(b), "fa"));
  }
  // مقدار ورودی را با گزینه‌ی معتبر لیست تطبیق می‌دهد؛ اگر در لیست نبود رشته‌ی خالی
  function kalaPick(list, v) { const k = kalaNk(v); return k ? (list.find((x) => kalaNk(x) === k) || "") : ""; }
  function kalaClean(settings, custom) {
    const s = settings || {};
    return { supplier: kalaPick(kalaAllSuppliers(custom), s.supplier), itemgroup: kalaPick(KALA_GROUPS, s.itemgroup) };
  }

  // ----- کتابخانه‌ها -----
// اتوماسیون ثبت کالا — shared.js
// قوانین فیلدها، تشخیص نقش ستون‌ها از روی عنوان‌ها و تبدیل یک ردیف اکسل به «کالا».
// هم در content.js (روی صفحه‌ی سایت) و هم در صفحه‌ی لیست اکسل و popup استفاده می‌شود.
(function (g) {
  const FIELD_FA = {
    name: "نام کالا", gtin: "GTIN", pack: "تعداد در بسته", box: "تعداد در کارتن",
    taxId: "شناسه مودیان", taxTitle: "عنوان در سامانه مودیان", buy: "قیمت خرید", sale: "قیمت فروش", consumer: "قیمت مصرف‌کننده",
    duelen: "مدت بازپرداخت", foodDrug: "ارسال برای غذا دارو", vat: "ارزش افزوده", irc: "IRC"
  };

  // ---------- ابزارهای متن و عدد ----------
  function faToEn(s) {
    return String(s == null ? "" : s)
      .replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
      .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
  }
  // نرمال‌سازی کامل (بدون فاصله/نیم‌فاصله، ی/ک فارسی، حروف کوچک)
  function norm(s) {
    return faToEn(s).replace(/ي/g, "ی").replace(/ك/g, "ک")
      .replace(/[\u200c\u200d\u200e\u200f\u064B-\u065F\u0670ـ]/g, "")
      .replace(/[\s:：_\-‌]+/g, "").toLowerCase();
  }
  function cleanNum(s) {
    let t = faToEn(s).replace(/[٬,،\s\u00a0]/g, "").replace(/٫/g, ".");
    return t.replace(/[^\d.]/g, "");
  }
  function hasPersian(s) { return /[\u0600-\u06FF]/.test(s || ""); }
  function isNumericLike(t) { return /^[\d۰-۹٠-٩.,٬٫،\s]+$/.test(t) && /[\d۰-۹٠-٩]/.test(t); }
  // عدد خام اکسل (ممکن است 6.26E+12 یا 7721739.300000001 باشد) → رشته‌ی رقمی صحیح
  function intStr(v) {
    if (v == null) return "";
    let t = faToEn(v).trim();
    if (t === "" || t === "-" || t === "—") return "";
    if (/^[\d.]+e[+\-]?\d+$/i.test(t.replace(/[٬,،\s]/g, ""))) { const n = Number(t.replace(/[٬,،\s]/g, "")); return isFinite(n) ? String(Math.round(n)) : ""; }
    const c = cleanNum(t);
    if (c === "" || c === ".") return "";
    if (c.includes(".")) { const n = Math.round(parseFloat(c)); return isFinite(n) ? String(n) : ""; }
    return c;
  }

  // ---------- قوانین فیلدها ----------
  const V = {
    gtin: /^[06]\d{8,13}$/,   // با ۰ یا ۶ شروع می‌شود و بیش از ۸ رقم است
    taxId: /^\d{13}$/,        // شناسه کالا و خدمت (مودیان): دقیقا ۱۳ رقم
    price: /^\d{5,}$/,        // قیمت‌ها هرگز ۱ تا ۴ رقمی نیستند
    pack: /^\d{1,3}$/,        // تعداد در بسته: تا ۳ رقم
    box: /^\d{1,4}$/          // تعداد در کارتن: تا ۴ رقم (در فایل‌ها ۱۰۰۰ هم هست)
  };
  // نام کالا: حتما حروف فارسی دارد (با عدد/انگلیسی ترکیب شود مجاز؛ فقط عدد یا فقط انگلیسی مجاز نیست)
  function validName(v) { return hasPersian(v) && !isNumericLike(String(v)); }

  // بررسی هشت فیلد اصلی؛ خروجی: [[کلید، پیام]]
  function validateCore(v) {
    const p = [];
    if (!validName(v.name || "")) p.push(["name", "باید حروف فارسی داشته باشد"]);
    if (v.gtin && !V.gtin.test(v.gtin)) p.push(["gtin", "باید با ۰ یا ۶ شروع شود و بیش از ۸ رقم باشد"]);
    if (v.pack && !V.pack.test(v.pack)) p.push(["pack", "باید ۱ تا ۳ رقمی باشد"]);
    if (v.box && !V.box.test(v.box)) p.push(["box", "باید ۱ تا ۴ رقمی باشد"]);
    if (!v.taxId) p.push(["taxId", "پیدا نشد"]); else if (!V.taxId.test(v.taxId)) p.push(["taxId", "باید دقیقا ۱۳ رقم باشد"]);
    ["buy", "sale", "consumer"].forEach(k => {
      if (!v[k]) p.push([k, "پیدا نشد"]); else if (!V.price.test(v[k])) p.push([k, "باید حداقل ۵ رقم باشد"]);
    });
    return p;
  }

  // ---------- مقدارهای بله/خیر (دارد / ندارد / می‌شود / نمی‌شود ...) ----------
  // خروجی: true | false | null (خالی) | undefined (نامشخص)
  function parseYesNo(v) {
    if (v == null) return null;
    if (typeof v === "number") return v > 0;
    const raw = faToEn(v).trim();
    if (raw === "") return null;
    if (/^[\d.]+$/.test(raw)) return parseFloat(raw) > 0;
    const n = norm(raw);
    if (/نمیشود|نشود|نمیشه|ندارد|ندارم|نیست|خیر|^نه$|^no$|false|^-$|بدون|غیرفعال/.test(n)) return false;
    if (/میشود|دارد|داره|بله|بلی|هست|^yes$|true|فعال|ارسالشود|✓|✔/.test(n)) return true;
    return undefined;
  }

  // ---------- مدت بازپرداخت و محاسبه‌ی مهلت تامین‌کننده ----------
  // «120روزه با تاییدیه مدیریتی» → 120
  function parseDuelen(v) {
    if (v == null) return null;
    const m = faToEn(v).match(/\d+(\.\d+)?/);
    if (!m) return null;
    const n = Math.round(parseFloat(m[0]));
    return n > 0 && n <= 1000 ? n : null;
  }
  // ۴۵→۹۰، ۶۰→۱۲۰، ۸۰→۱۶۰ (دو برابر) | سقف ۱۸۰ | وقتی دو برابر از ۱۸۰ بیشتر شود فقط ۳۰ تا بالاتر (۱۲۰→۱۵۰)
  function computeDeadline() { return 150; }

  // ---------- تشخیص نقش ستون‌ها از روی عنوان ----------
  // یک عنوان ستون → یکی از کلیدها؛ ستون نامربوط (ردیف، شکل دارویی، ...) → null
  function classifyHeader(label) {
    const n = norm(label);
    if (!n) return null;
    if (/شکلدارو/.test(n)) return null;                     // ستون «شکل دارویی» عمدا نادیده گرفته می‌شود
    if (/مصرف|enduser|retail/.test(n)) return "consumer";
    if (/gtin|gs1|بارکد|barcode|^ean|upc|شناسهجهانی/.test(n)) return "gtin";
    if (/عنوان.*(مودیان|سامانه)|عنوانکالا/.test(n)) return "taxTitle";
    if (/مودیان|شناسه|taxid|sstid|کدکالاوخدمت/.test(n)) return "taxId";
    if (/^irc$|^کدirc$|irc|آیآرسی|ایآرسی/.test(n)) return "irc";
    if (/(غذا|غدا).*(دارو)|fda/.test(n)) return "foodDrug";
    if (/ارزشافزوده|^vat$|مالیاتبرارزش|^مالیات$/.test(n)) return "vat";
    if (/مدت.*(بازپرداخت|تسویه)|بازپرداختمشتری|duelen/.test(n)) return "duelen";
    if (/بسته|پک|pack/.test(n) && !/قیمت|فی|بها/.test(n)) return "pack";
    if (/کارتن|کارتون|carton|باکس|^box/.test(n) && !/قیمت|فی|بها/.test(n)) return "box";
    if (/خرید|buy|بهایتمامشده|^cost$/.test(n)) return "buy";
    if (/فروش|sale/.test(n)) return "sale";
    if (/شرکت|تامین|تأمین|تولید|مشتری|برند|سازنده|گروه|کد|ردیف/.test(n)) return null;
    if (/^(نامکالا|شرحکالا|ناممحصول|نامومشخصات|نام|شرح|کالا|محصول|نامکالایاخدمت|name|productname|product|item|نامفارسی|نامتجاری|نامدارو|عنوان|description)$/.test(n)) return "name";
    if (/نامکالا|شرحکالا|ناممحصول|نامدارو|نامتجاری/.test(n)) return "name";
    return null;
  }

  // ---------- تشخیص هوشمند ستون‌ها از روی محتوا (وقتی عنوان ستون ناقص یا ناشناخته است) ----------
  const median = (a) => { const s = a.slice().sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
  const IGN_LABEL = /شکلدارو|شرکت|تامین|تأمین|تولید|مشتری|برند|سازنده|گروه|ردیف|^row$|^no$|^#$|شماره|کد/;
  function inferMap(rows, start, baseMap, labels, withSmall) {
    const sample = rows.slice(start, start + 80);
    let ncols = baseMap.length;
    sample.forEach((r) => { if (r && r.length > ncols) ncols = r.length; });
    const map = baseMap.slice(); while (map.length < ncols) map.push(null);
    const have = new Set(map.filter(Boolean)), found = [], cols = [];
    for (let c = 0; c < ncols; c++) {
      if (map[c]) continue;
      const lab = norm((labels && labels[c]) || "");
      if (lab && IGN_LABEL.test(lab)) continue;
      const vals = sample.map((r) => (r && r[c] != null) ? String(r[c]).trim() : "").filter((x) => x !== "" && x !== "-");
      if (!vals.length || vals.length < Math.floor(sample.length * 0.3)) continue;
      const n = vals.length;
      const ints = vals.map((v) => (isNumericLike(v) || /^[\d.]+e[+\-]?\d+$/i.test(faToEn(v).replace(/[٬,،\s]/g, ""))) ? intStr(v) : "");
      const nums = ints.filter(Boolean).map(Number);
      if (nums.length >= 3 && nums[0] <= 1000 && nums.every((x, i) => i === 0 || x === nums[i - 1] + 1)) continue;   // ستون ردیف
      const fr = (f) => ints.filter((x) => x && f(x)).length / n;
      cols.push({
        c, persian: vals.filter((v) => hasPersian(v) && !isNumericLike(v)).length / n,
        avgLen: vals.reduce((s, v) => s + v.length, 0) / n,
        gtin: fr((x) => V.gtin.test(x)), tax: fr((x) => V.taxId.test(x) && !/^[06]/.test(x)),
        price: fr((x) => V.price.test(x) && x.length <= 12), small: fr((x) => /^\d{1,4}$/.test(x)), med: median(nums),
        shod: vals.filter((v) => /شود/.test(norm(v))).length / n,
        has: vals.filter((v) => /^(دارد|ندارد)$/.test(norm(v))).length / n,
        hasTrue: vals.filter((v) => norm(v) === "دارد").length / n
      });
    }
    const take = (key, c) => { map[c.c] = key; have.add(key); found.push(key); cols.splice(cols.indexOf(c), 1); };
    const best = (arr, f) => arr.reduce((a, b) => (!a || f(b) > f(a)) ? b : a, null);
    if (!have.has("name")) { const c = best(cols.filter((x) => x.persian >= 0.6), (x) => x.avgLen); if (c) take("name", c); }
    if (!have.has("gtin")) { const c = best(cols.filter((x) => x.gtin >= 0.6), (x) => x.gtin); if (c) take("gtin", c); }
    if (!have.has("taxId")) { const c = best(cols.filter((x) => x.tax >= 0.6), (x) => x.tax); if (c) take("taxId", c); }
    const missP = ["buy", "sale", "consumer"].filter((k) => !have.has(k));
    if (missP.length) {
      const cand = cols.filter((x) => x.price >= 0.6 && x.gtin < 0.6 && x.tax < 0.6).sort((a, b) => a.c - b.c).slice(0, missP.length);
      if (cand.length === missP.length) cand.sort((a, b) => a.med - b.med).forEach((c, i) => take(missP[i], c));
    }
    if (withSmall) {
      const sm = cols.filter((x) => x.small >= 0.8 && x.price < 0.6).sort((a, b) => a.c - b.c).slice(0, 2).sort((a, b) => a.med - b.med);
      if (sm.length === 2 && !have.has("pack") && !have.has("box")) { take("pack", sm[0]); take("box", sm[1]); }
      else if (sm.length === 1) take(have.has("pack") ? "box" : "pack", sm[0]);
      // «می‌شود / نمی‌شود» = ارسال برای غذا-دارو
      if (!have.has("foodDrug")) { const c = best(cols.filter((x) => x.shod >= 0.8), (x) => x.shod); if (c) take("foodDrug", c); }
      // ستون‌های «دارد / ندارد»: آنکه بیشتر «دارد» است = ارزش افزوده؛ دیگری = IRC
      const dn = cols.filter((x) => x.has >= 0.8).sort((a, b) => b.hasTrue - a.hasTrue || a.c - b.c);
      if (dn.length >= 2 && dn[0].hasTrue > dn[dn.length - 1].hasTrue) {
        if (!have.has("vat")) take("vat", dn[0]);
        if (!have.has("irc")) take("irc", dn[dn.length - 1]);
      } else if (dn.length === 1 && dn[0].hasTrue >= 0.5 && !have.has("vat")) take("vat", dn[0]);
      // عدد کوچک سمت راست ستون‌های قیمت (مثل ۴۵ یا ۶۰) = مدت بازپرداخت
      if (!have.has("duelen")) {
        const lastPrice = Math.max(-1, ...map.map((k, i) => (k === "buy" || k === "sale" || k === "consumer") ? i : -1));
        const c = best(cols.filter((x) => x.small >= 0.8 && x.price < 0.6 && x.c > lastPrice && x.med >= 7 && x.med <= 400), (x) => x.small);
        if (c) take("duelen", c);
      }
    }
    return { map, found };
  }

  // cells: عنوان‌ها به ترتیب ستون‌ها → { map:[key|null...], labels, recognized }
  function parseHeaderCells(cells) {
    const seen = {};
    const labels = cells.map(c => String(c == null ? "" : c).trim());
    const map = labels.map(l => {
      const k = classifyHeader(l);
      if (!k || seen[k]) return null;       // اولین ستون از هر نوع معتبر است
      seen[k] = true; return k;
    });
    return { map, labels, recognized: Object.keys(seen).length };
  }
  function isHeaderLike(cells) {
    const h = parseHeaderCells(cells);
    if (h.recognized < 4) return false;
    const hasData = cells.some(c => /\d{9,}/.test(faToEn(String(c)).replace(/[٬,،\s]/g, "")));
    return !hasData;
  }

  // بین چند ردیف اول، ردیف عنوان را پیدا می‌کند (ردیف‌های عنوان کلی مثل «اطلاعات لازم برای ...» را رد می‌کند)
  function findHeaderRow(rows) {
    let best = null;
    for (let i = 0; i < Math.min(rows.length, 30); i++) {
      const cells = (rows[i] || []).map(c => (c == null ? "" : String(c)));
      const h = parseHeaderCells(cells);
      if (h.recognized >= 3 && h.map.includes("name") && ["buy", "sale", "consumer", "taxId"].some((k) => h.map.includes(k)) && (!best || h.recognized > best.recognized)) best = { index: i, map: h.map, labels: h.labels, recognized: h.recognized };
    }
    return best;
  }

  function recFromCells(cells, map) {
    const rec = {};
    map.forEach((k, i) => { if (k && !(k in rec)) rec[k] = cells[i] == null ? "" : cells[i]; });
    return rec;
  }

  // ---------- تبدیل یک رکورد (مقادیر خام ستون‌ها) به کالای آماده‌ی اعمال ----------
  // rec فقط کلیدی را دارد که ستونش در فایل هست؛ errors = مانع اعمال، warns = هشدار (فیلد نادرست پر نمی‌شود)
  function extras(rec) {
    const errors = [], warns = [];
    const out = { taxTitle: "", duelen: null, deadline: null, foodDrug: null, vat: null, irc: "" };
    if ("taxTitle" in rec) out.taxTitle = String(rec.taxTitle == null ? "" : rec.taxTitle).replace(/\s+/g, " ").trim();
    if ("duelen" in rec) {
      const raw = rec.duelen;
      out.duelen = parseDuelen(raw);
      if (out.duelen == null && String(raw == null ? "" : raw).trim() !== "") warns.push("مدت بازپرداخت خوانده نشد؛ این فیلد پر نمی‌شود.");
    }
    out.deadline = computeDeadline(out.duelen);
    if ("foodDrug" in rec) {
      const b = parseYesNo(rec.foodDrug);
      if (b === null) errors.push("ستون «ارسال برای غذا دارو» برای این کالا خالی است.");
      else if (b === undefined) errors.push("مقدار «ارسال برای غذا دارو» نامشخص است: «" + String(rec.foodDrug).trim() + "».");
      else out.foodDrug = b;
    }
    if ("vat" in rec) {
      const b = parseYesNo(rec.vat);
      if (b === true || b === false) out.vat = b;
      else warns.push("ستون ارزش افزوده خالی یا نامشخص بود؛ مقدار پیش‌فرض (شامل ارزش افزوده) پر می‌شود.");
    }
    if ("irc" in rec) {
      let t = String(rec.irc == null ? "" : rec.irc).replace(/[\r\n\t]+/g, " ").replace(/\s+/g, " ").trim();
      if (/^(ندارد|ندارم|نیست|خیر|نه|-|—|\.|0)$/.test(norm(t)) || t === "") t = "";
      out.irc = t;
    }
    return { out, errors, warns };
  }

  function normalizeRecord(rec) {
    const errors = [], warns = [];
    const v = {
      name: String(rec.name == null ? "" : rec.name).replace(/\s+/g, " ").trim(),
      gtin: "gtin" in rec ? intStr(rec.gtin) : "",
      pack: "pack" in rec ? intStr(rec.pack) : "",
      box: "box" in rec ? intStr(rec.box) : "",
      taxId: "taxId" in rec ? intStr(rec.taxId) : "",
      buy: "buy" in rec ? intStr(rec.buy) : "",
      sale: "sale" in rec ? intStr(rec.sale) : "",
      consumer: "consumer" in rec ? intStr(rec.consumer) : ""
    };
    // «0» در GTIN یا قیمت یعنی خالی
    if (/^0+$/.test(v.gtin)) v.gtin = "";
    ["buy", "sale", "consumer"].forEach(k => { if (/^0+$/.test(v[k])) v[k] = ""; });
    if (!v.pack) v.pack = "1";                    // تعداد در بسته خالی = ۱
    validateCore(v).forEach(([k, msg]) => {
      if (k === "name") { errors.push(v.name ? "نام کالا باید حروف فارسی داشته باشد." : "نام کالا خالی است."); return; }
      warns.push(FIELD_FA[k] + " " + msg + "؛ پر نمی‌شود." + (v[k] ? " (" + v[k] + ")" : ""));
      v[k] = "";
    });
    const ex = extras(rec);
    ex.errors.forEach(e => errors.push(e)); ex.warns.forEach(w => warns.push(w));
    return Object.assign({
      name: v.name, gtin: v.gtin, pack: v.pack, box: v.box, taxId: v.taxId, buy: v.buy, sale: v.sale, consumer: v.consumer
    }, { taxTitle: ex.out.taxTitle, duelen: ex.out.duelen, deadline: ex.out.deadline, foodDrug: ex.out.foodDrug, vat: ex.out.vat, irc: ex.out.irc, errors, warns });
  }

  // جدول (آرایه‌ای از ردیف‌ها) → فهرست کالاها
  function tableToItems(rows, hlFlags, hlColors) {
    let h = findHeaderRow(rows), inferred = [];
    if (h) {
      if (["name", "taxId", "buy", "sale", "consumer"].some((k) => !h.map.includes(k)) || !h.map.includes("gtin")) {
        const r = inferMap(rows, h.index + 1, h.map, h.labels, false);
        h = Object.assign({}, h, { map: r.map }); inferred = r.found.filter((k) => k !== "gtin" || !h.labels.some((l) => /gtin|بارکد/i.test(norm(l))));
      }
    } else {
      let start = -1;
      for (let i = 0; i < Math.min(rows.length, 30); i++) {
        const cells = (rows[i] || []).map((c) => (c == null ? "" : String(c).trim())).filter(Boolean);
        if (cells.length >= 4 && cells.some((c) => hasPersian(c) && !isNumericLike(c)) && cells.some((c) => /^\d{5,}$/.test(intStr(c)))) { start = i; break; }
      }
      if (start >= 0) {
        const r = inferMap(rows, start, [], [], true);
        if (r.map.includes("name") && ["taxId", "buy", "sale", "consumer"].filter((k) => r.map.includes(k)).length >= 3) { h = { index: start - 1, map: r.map, labels: [] }; inferred = r.found; }
      }
    }
    if (!h) return { ok: false, error: "ردیف عنوان ستون‌ها پیدا نشد و ستون‌ها از روی محتوا هم قابل تشخیص نبود؛ ستون‌هایی مثل «نام کالا»، «قیمت خرید» و «شناسه کالای مودیان» لازم است." };
    const items = [];
    let skipped = 0;
    for (let r = h.index + 1; r < rows.length; r++) {
      const cells = rows[r] || [];
      const rec = recFromCells(cells, h.map);
      const hasAny = Object.keys(rec).some(k => String(rec[k] == null ? "" : rec[k]).trim() !== "" && String(rec[k]).trim() !== "-");
      const nameEmpty = String(rec.name == null ? "" : rec.name).trim() === "";
      const others = Object.keys(rec).filter(k => k !== "name" && String(rec[k] == null ? "" : rec[k]).trim() !== "" && String(rec[k]).trim() !== "-");
      if (!hasAny || (nameEmpty && others.length === 0)) { skipped++; continue; }   // ردیف خالی یا جداکننده
      if (/^(جمع|مجموع|total|sum)/.test(norm(rec.name))) { skipped++; continue; }   // ردیف جمع پایین جدول
      const it = normalizeRecord(rec);
      it.row = r + 1;                                   // شماره‌ی ردیف در اکسل
      it.hl = !!(hlFlags && hlFlags[r]);                // ردیف هایلایت (رنگی) شده است
      it.hlc = it.hl ? ((hlColors && hlColors[r]) || "#f5c518") : null;   // رنگ واقعی هایلایت در اکسل
      it.n = items.length + 1;                          // شماره‌ی کالا در لیست
      items.push(it);
    }
    return { ok: true, items, skipped, inferred, header: { index: h.index, map: h.map, labels: h.labels } };
  }

  g.KalaShared = {
    inferMap, FIELD_FA, V, faToEn, norm, cleanNum, hasPersian, isNumericLike, intStr, validName, validateCore,
    parseYesNo, parseDuelen, computeDeadline,
    classifyHeader, parseHeaderCells, isHeaderLike, findHeaderRow, recFromCells,
    extras, normalizeRecord, tableToItems
  };
})(typeof window !== "undefined" ? window : globalThis);

// اتوماسیون ثبت کالا — dosage.js
// تشخیص «شکل دارویی» از روی نام کالا (قوانین کاربر + لیست کامل گزینه‌های سایت).
// خروجی همیشه یکی از گزینه‌های واقعی سایت است و هرگز «ساير» نیست.
(function (g) {
  // ---------- گزینه‌های سایت (دقیقا با همان املای سایت) ----------
  const L = {
    spray_nasal: "اسپري بيني", spray: "اسپري", scrub: "اسکراب", enema: "انما", ampoule: "آمپول", ointment: "پماد", powder: "پودر",
    toothpaste: "خميردهاني", douche: "دوش واژينال", mouthwash: "دهانشويه", gel_vag: "ژل واژينال", gel: "ژل", sachet: "ساشه", serum: "سرم",
    suspension: "سوسپانسيون", shampoo: "شامپو", syrup: "شربت", supp: "شياف", soap: "صابون", tab_vag: "قرص واژينال", tab: "قرص", drop: "قطره",
    cartridge: "کارتريج", cap_gel: "کپسول ژلاتيني", cap: "کپسول", caplet: "کپلت", cream_vag: "کرم واژينال", cream: "کرم", lotion: "لوسيون",
    solution: "محلول", vial: "ويال", elixir: "الگزير", cap_vag: "کپسول واژينال", piece: "قطعه", test: "تست", inhaler: "استنشاقي اسپري",
    bottle: "شيشه", can: "قوطي", bowl: "كاسه اي", can_plastic: "قوطي پلاستيكي", supp_vag: "شياف واژينال", tube: "تيوپ", stick: "قلم - استييك",
    oil: "روغن", foam: "فوم", blister: "بليستر", cap_soft: "كپسول نرم", tab_eff: "قرص جوشان", toothbrush: "مسواك", razor: "ژيلت",
    nailclipper: "ناخنگير", toothpick: "خلال دندان", stand: "استند", condom: "كاندوم", nailremover: "لاك پاكن", bandage: "چسپ زخم",
    hairmask: "ماسك مو", hairbrush: "برس مو", nailfile: "سوهان", pad: "پد", facemask: "ماسك صورت", bucket: "سطلي", cloth: "لباس",
    shaker: "شيكر", syringe: "سرنگ", denturefix: "چسب دندان", wipes: "دستمال مرطوب", balm: "بالم", floss: "نخ دندان", deo: "مام",
    earbuds: "گوش پاك كن", mask: "ماسک"
  };
  // گزینه‌ی «ساير» عمدا در هیچ قانونی نیست و در خروجی هم مسدود است.
  const FORBIDDEN = ["سایر"];

  function faToEn(s) {
    return String(s || "").replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d)).replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
  }
  // نرمال‌سازی: ي/ى→ی، ك→ک، آ/أ/إ→ا، حذف اعراب/کشیده، نیم‌فاصله→فاصله، جدا کردن حروف از عدد/لاتین، حذف علائم
  function prep(name) {
    let s = faToEn(name).replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[آأإٱ]/g, "ا").replace(/ة/g, "ه").replace(/ؤ/g, "و")
      .replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[\u200c\u200d\u200e\u200f]/g, " ").toLowerCase();
    s = s.replace(/([\u0600-\u06FF])([0-9a-z])/g, "$1 $2").replace(/([0-9a-z])([\u0600-\u06FF])/g, "$1 $2");
    s = s.replace(/[()\[\]{}"'`«»<>\/\\|,.،؛:;*+=_~!?%&#@^\-–—]+/g, " ").replace(/\s+/g, " ").trim();
    return s;
  }
  const P = x => prep(x).replace(/ /g, "");

  // ---------- قوانین ----------
  // f: کلمه‌ی اول نام | sf: ابتدای نام (بدون فاصله) | a: ترکیب‌ها (همه‌ی کلمات حاضر) | y: کلمه در هر جای نام
  // امتیازها: ترکیب ۱۳۰، ابتدای نام ۱۰۵، کلمه‌ی اول ۱۰۰، کلمه‌ی اول فارسی ۹۰، هر جای نام ۶۰
  const RULES = [
    // --- استثناها: عطر / خوشبوکننده / ادکلن ... → اسپری ---
    { k: "spray", sf: ["عطر", "ادکلن", "ادوپرفیوم", "ادوتویلت", "ادوکلن", "خوشبوکننده", "خوشبو کننده", "بادی اسپلش", "بادی میست", "perfume", "cologne", "airfreshener"], sfs: 150, q: true },
    // عطرهای مینی: برند «ژک ساف»، یا «xx میل + مردانه/زنانه/دخترانه/یونیسکس» بدون هیچ شکل دیگری
    { k: "spray", a: [["ژک", "ساف"], ["ژکساف"]], as: 110, q: true },
    { k: "spray", a: [["خوشبو", "کننده"]], as: 95, q: true },
    { k: "spray", a: [["میل", "مردانه"], ["میل", "زنانه"], ["میل", "دخترانه"], ["میل", "پسرانه"], ["میل", "یونیسکس"], ["ml", "مردانه"], ["ml", "زنانه"], ["ml", "دخترانه"], ["ml", "یونیسکس"]], as: 72, q: true },
    // --- ترکیب‌های واژینال ---
    { k: "douche", a: [["دوش", "واژینال"]], as: 138 },
    { k: "gel_vag", a: [["ژل", "واژینال"]], as: 138 },
    { k: "cream_vag", a: [["کرم", "واژینال"]], as: 138 },
    { k: "tab_vag", a: [["قرص", "واژینال"]], as: 138 },
    { k: "cap_vag", a: [["کپسول", "واژینال"]], as: 138 },
    { k: "supp_vag", a: [["شیاف", "واژینال"]], as: 138 },
    // --- اسپری‌های ویژه ---
    { k: "inhaler", a: [["اسپری", "استنشاقی"], ["استنشاقی"]], as: 136, f: ["اینهیلر", "inhaler"] },
    { k: "spray_nasal", a: [["اسپری", "بینی"], ["اسپری", "نازال"], ["nasal", "spray"], ["اسپری", "اب", "دریا"]], as: 135 },
    { k: "spray", f: ["اسپری", "spray"], y: ["اسپری", "spray"], ys: 58 },
    // --- کپسول‌ها / قرص‌ها ---
    { k: "cap_gel", a: [["کپسول", "ژلاتینی"]], as: 135 },
    { k: "cap_soft", a: [["کپسول", "نرم"], ["سافت", "ژل"], ["softgel"], ["softgels"], ["soft", "gel"]], as: 133 },
    { k: "cap", f: ["کپسول", "capsule", "capsules", "cap", "caps"], y: ["کپسول", "capsule", "capsules"], ys: 60 },
    { k: "caplet", f: ["کپلت", "caplet", "caplets"] },
    { k: "tab_eff", a: [["قرص", "جوشان"], ["tablet", "effervescent"]], as: 135, y: ["جوشان", "effervescent"], ys: 70 },
    { k: "tab", f: ["قرص", "tablet", "tablets", "tab", "tabs"], y: ["قرص", "tablet", "tablets"], ys: 60 },
    // --- شربت: هرجای نام (قانون کاربر) ---
    { k: "syrup", y: ["شربت", "syrup"], ys: 120, f: ["شربت", "syrup"] },
    // --- دهان و دندان ---
    { k: "toothpaste", sf: ["خمیردندان", "خمیردهانی", "خمیردهان", "خمیرمسواک", "toothpaste"], a: [["خمیر", "دندان"], ["خمیر", "دهان"], ["خمیر", "مسواک"]], as: 132 },
    { k: "mouthwash", sf: ["دهانشویه", "دهانشوئه", "دهانشوی", "mouthwash"], y: ["دهانشویه", "mouthwash"], ys: 62 },
    { k: "denturefix", a: [["چسب", "دندان"], ["چسپ", "دندان"]], as: 135 },
    { k: "floss", sf: ["نخدندان", "floss"], a: [["نخ", "دندان"]], as: 132 },
    { k: "toothpick", sf: ["خلال", "toothpick"] },
    { k: "toothbrush", f: ["مسواک", "toothbrush"] },
    { k: "earbuds", sf: ["گوشپاک", "earbud", "cottonbud"], a: [["گوش", "پاک"]], as: 130 },
    // --- ماسک‌ها ---
    { k: "mask", a: [["ماسک", "تنفسی"], ["ماسک", "جراحی"], ["ماسک", "بیمارستانی"], ["ماسک", "پزشکی"], ["ماسک", "طبی"], ["ماسک", "لایه"], ["ماسک", "n95"], ["ماسک", "kn95"], ["ماسک", "ffp2"], ["ماسک", "ffp3"], ["ماسک", "کرونا"], ["ماسک", "فیلتر"], ["surgical", "mask"]], as: 142, not: ["بردار", "برداری"] },
    { k: "hairmask", a: [["ماسک", "مو"], ["hair", "mask"]], as: 130 },
    { k: "facemask", a: [["ماسک", "صورت"], ["ماسک", "پوست"], ["ماسک", "ورقه"], ["ماسک", "شیت"], ["face", "mask"], ["sheet", "mask"]], as: 130, f: ["ماسک", "mask"], fs: 90 },
    // --- پوست و مو ---
    { k: "shampoo", f: ["شامپو", "shampoo"] },
    { k: "shampoo", a: [["نرم", "کننده", "موی"], ["نرم", "کننده", "مو"], ["کاندیشنر"], ["conditioner"]], as: 112, q: true },
    { k: "scrub", f: ["اسکراب", "scrub"], sf: ["لایهبردار"] },
    { k: "serum", f: ["سرم", "serum"] },
    { k: "lotion", f: ["لوسیون", "lotion"], y: ["لوسیون", "lotion"], ys: 60 },
    { k: "cream", f: ["کرم", "cream"], y: ["کرم", "cream"], ys: 55 },
    { k: "gel", f: ["ژل", "gel"], y: ["ژل", "gel"], ys: 60 },
    { k: "foam", f: ["فوم", "foam", "موس", "mousse"] },
    { k: "oil", f: ["روغن", "oil"], y: ["روغن"], ys: 55 },
    { k: "balm", f: ["بالم", "balm"], y: ["بالم", "balm"], ys: 65 },
    { k: "soap", f: ["صابون", "soap", "پن", "syndet"] },
    { k: "ointment", f: ["پماد", "ointment"], y: ["پماد", "ointment"], ys: 60 },
    { k: "powder", f: ["پودر", "powder"] },
    { k: "cream", a: [["دئودورانت", "کرمی"], ["دئودرانت", "کرمی"]], as: 88 },
    { k: "deo", f: ["دئودورانت", "دئودرانت", "دیودورانت", "deodorant"], fs: 85 },
    { k: "cream", a: [["مرطوب", "کننده"]], as: 78, q: true },
    // ضد آفتاب: اگر شکل دارویی در نام مشخص نباشد معمولا «کرم» است (فقط وقتی هیچ شکل دیگری پیدا نشد)
    { k: "cream", fb: true, a: [["ضد", "افتاب"], ["ضدافتاب"], ["sunscreen"], ["sun", "screen"], ["spf"]], as: 76, q: true },
    { k: "deo", f: ["مام"], a: [["رول", "تعریق"], ["رول", "دئودورانت"], ["rollon"], ["roll", "on"]], as: 125, y: ["مام"], ys: 65 },
    { k: "stick", f: ["استیک", "استییک", "stick", "قلم"], y: ["استیک", "استییک"], ys: 58 },
    { k: "wipes", sf: ["دستمال", "wipes", "wipe", "wetwipes"] },
    { k: "pad", f: ["پد", "pad", "pads"] },
    { k: "hairbrush", sf: ["برس", "hairbrush"] },
    { k: "nailfile", f: ["سوهان"] },
    { k: "nailclipper", sf: ["ناخنگیر", "ناخنگير"], a: [["ناخن", "گیر"]], as: 130 },
    { k: "nailremover", sf: ["لاکپاک"], a: [["لاک", "پاک"]], as: 100 },
    { k: "razor", f: ["ژیلت", "تیغ", "razor", "gillette"] },
    { k: "condom", f: ["کاندوم", "condom"] },
    { k: "bandage", sf: ["چسبزخم", "چسپزخم", "bandage", "bandaid"] },
    // --- دارویی و تزریقی ---
    { k: "ampoule", f: ["امپول", "ampoule", "ampule"] },
    { k: "vial", f: ["ویال", "vial"] },
    { k: "syringe", f: ["سرنگ", "syringe"] },
    { k: "enema", f: ["انما", "enema"] },
    { k: "supp", f: ["شیاف", "suppository"] },
    { k: "sachet", f: ["ساشه", "sachet"] },
    { k: "suspension", f: ["سوسپانسیون", "سوسپنسیون", "suspension"] },
    { k: "drop", f: ["قطره", "drop", "drops"], y: ["قطره", "drops"], ys: 60 },
    { k: "solution", f: ["محلول", "solution"], y: ["محلول"], ys: 58 },
    { k: "elixir", f: ["الگزیر", "الیکسیر", "elixir"] },
    { k: "cartridge", f: ["کارتریج", "cartridge"] },
    // --- بسته‌بندی و متفرقه ---
    { k: "can_plastic", a: [["قوطی", "پلاستیکی"]], as: 130 },
    { k: "can", f: ["قوطی"], fs: 85 },
    { k: "bowl", sf: ["کاسه"], sfs: 85 },
    { k: "bottle", f: ["شیشه"], fs: 85 },
    { k: "tube", f: ["تیوپ", "تیوب", "tube"], fs: 90 },
    { k: "blister", f: ["بلیستر", "blister"], fs: 90 },
    { k: "bucket", f: ["سطلی"], fs: 90 },
    { k: "shaker", f: ["شیکر", "shaker"], fs: 95 },
    { k: "stand", f: ["استند", "stand"], fs: 90 },
    { k: "cloth", f: ["لباس", "پوشاک"], fs: 90 },
    { k: "test", f: ["تست", "test"], fs: 85 },
    { k: "piece", f: ["قطعه"], fs: 80 }
  ];

  // ---------- ابزارهای تطبیق ----------
  // پسوند «ها/های» همیشه؛ «ی» (اضافه) فقط بعد از واکه‌ی پایانی (شامپوی، ساشه‌ی) تا «کرمی» (صفت رنگ) اشتباه نشود
  function eq(tok, w) {
    if (tok === w) return true;
    if (tok === w + "ها" || tok === w + "های") return true;
    if (tok === w + "ی" && /[او]$|ه$/.test(w)) return true;
    return false;
  }
  function ed1(a, b) {   // فاصله‌ی ویرایش حداکثر ۱ (جایگزینی، حذف، اضافه، جابه‌جایی دو حرف)
    if (a === b) return true;
    const la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    let i = 0; while (i < la && i < lb && a[i] === b[i]) i++;
    if (la === lb) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    return la > lb ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
  }
  function firstMatch(tok, w) { return eq(tok, w) || (w.length >= 5 && tok.length >= 5 && ed1(tok, w)); }

  // پیش‌پردازش یک‌باره‌ی کلمات قوانین
  RULES.forEach(r => {
    ["f", "y"].forEach(k => { if (r[k]) r[k] = r[k].map(P); });
    if (r.sf) r.sf = r.sf.map(P);
    if (r.a) r.a = r.a.map(arr => arr.map(P));
    if (r.not) r.not = r.not.map(P);
  });

  // کلماتی که اول نام می‌آیند ولی شکل دارویی نیستند (مثلا «تستر خوشبو کننده ...»)
  const FILLERS = ["تستر", "tester", "نمونه", "sample"].map(P);
  // متنی که در فیلدهای متنی (نه select) تایپ می‌شود، اگر با نام گزینه‌ی سایت فرق دارد
  const TYPED = { stick: "استييك" };

  const COSMETIC_KEYS = ["shampoo", "hairmask", "facemask", "serum", "cream", "lotion", "foam", "soap", "balm", "scrub"];

  function detect(rawName) {
    const s = prep(rawName);
    if (!s) return { unknown: true };
    const toks = s.split(" ").filter(Boolean);
    const fi = toks.findIndex(t => !/^\d+$/.test(t) && !FILLERS.includes(t));
    if (fi < 0) return { unknown: true };
    const first = toks[fi];
    const fai = toks.findIndex(t => /[\u0600-\u06FF]/.test(t));
    const firstFa = fai >= 0 ? toks[fai] : "";
    const flatAll = toks.join("");
    const flatFromFirst = toks.slice(fi).join("");

    // ۱) بهترین قانون
    let best = null;
    const runRule = (r, ri) => {
      let sc = 0, kind = "";
      if (r.not && r.not.some(w => toks.some(t => eq(t, w)))) return;
      if (r.sf && r.sf.some(p => flatFromFirst.startsWith(p))) { sc = r.sfs || 105; kind = "sf"; }
      if (r.a) {
        for (const arr of r.a) {
          if (arr.every(w => toks.some(t => eq(t, w)))) { const v = r.as || 130; if (v > sc) { sc = v; kind = "a"; } break; }
        }
      }
      if (r.f) {
        if (r.f.some(w => firstMatch(first, w))) { const v = r.fs || 100; if (v > sc) { sc = v; kind = "f"; } }
        else if (firstFa && firstFa !== first && r.f.some(w => eq(firstFa, w))) { const v = (r.fs || 100) - 10; if (v > sc) { sc = v; kind = "f2"; } }
      }
      if (r.y) {
        let pos = -1;
        for (let i = 0; i < toks.length; i++) if (r.y.some(w => eq(toks[i], w))) { pos = i; break; }
        if (pos >= 0) { const v = (r.ys || 60) - Math.min(pos, 8) * 0.5; if (v > sc) { sc = v; kind = "y"; } }
      }
      if (sc > 0 && (!best || sc > best.score || (sc === best.score && ri < best.ri))) best = { k: r.k, score: sc, kind, ri, q: !!r.q };
    };
    RULES.forEach((r, ri) => { if (!r.fb) runRule(r, ri); });
    if (!best) RULES.forEach((r, ri) => { if (r.fb) runRule(r, ri); });

    // ۲) مکمل ورزشی (گینر / وی / پروتئین): پر نشود — مگر اینکه کالا با یک فرآورده‌ی آرایشی-بهداشتی شروع شود (مثلا «شامپو پروتئین»)
    const supp = toks.includes("وی") || flatAll.includes("گینر") || flatAll.includes("پروتئین");
    if (supp) {
      const cosmetic = best && COSMETIC_KEYS.includes(best.k) && (best.kind === "f" || best.kind === "a" || best.kind === "sf") && best.score >= 100;
      if (!cosmetic) return { supplement: true };
    }
    if (!best) return { unknown: true };
    const label = L[best.k];
    if (!label || FORBIDDEN.includes(P(label))) return { unknown: true };
    return { value: label, typed: TYPED[best.k] || label, key: best.k, score: best.score, kind: best.kind, low: !best.q && best.score < 90 };
  }

  // معادل‌هایی که هنگام انتخاب از لیست گزینه‌های سایت (select / datalist) پذیرفته می‌شوند
  const EXTRA_SYN = {
    toothpaste: ["خمیر دهانی", "خمیر دندان", "خمیردندان"], stick: ["استیک", "استییک", "قلم استیک"], wipes: ["دستمال", "دستمال مرطوب"],
    nailremover: ["لاک پاک کن"], bandage: ["چسب زخم"], earbuds: ["گوش پاک کن"], mouthwash: ["دهان شویه"], nailclipper: ["ناخن گیر"],
    cap_soft: ["کپسول نرم"], cap_gel: ["کپسول ژلاتینی"], hairmask: ["ماسک مو"], facemask: ["ماسک صورت"], foam: ["فوم"]
  };
  function synonyms(label) {
    const n = P(label);
    const key = Object.keys(L).find(k => P(L[k]) === n);
    const list = [label].concat(key && EXTRA_SYN[key] ? EXTRA_SYN[key] : []);
    return list.map(P);
  }
  function isForbidden(text) { return FORBIDDEN.includes(P(text)); }

  g.KalaDosage = { detect, synonyms, isForbidden, labels: L, prep, P };
})(typeof window !== "undefined" ? window : globalThis);

// اتوماسیون ثبت کالا — xlsx.js
// خواندن فایل xlsx (و csv) بدون کتابخانه‌ی بیرونی: xlsx یک فایل zip از XML است.
(function (g) {
  const td = new TextDecoder("utf-8");

  function u16(b, o) { return b[o] | (b[o + 1] << 8); }
  function u32(b, o) { return (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0; }

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream !== "undefined") {
      const ds = new DecompressionStream("deflate-raw");
      const stream = new Blob([bytes]).stream().pipeThrough(ds);
      return new Uint8Array(await new Response(stream).arrayBuffer());
    }
    if (typeof require === "function") { return new Uint8Array(require("zlib").inflateRawSync(bytes)); }   // فقط برای تست در node
    throw new Error("این مرورگر از باز کردن فایل پشتیبانی نمی‌کند.");
  }

  // فهرست فایل‌های داخل zip
  function zipEntries(b) {
    let eocd = -1;
    for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) { if (u32(b, i) === 0x06054b50) { eocd = i; break; } }
    if (eocd < 0) throw new Error("فایل xlsx معتبر نیست.");
    const count = u16(b, eocd + 10), cdOff = u32(b, eocd + 16);
    const entries = {};
    let p = cdOff;
    for (let n = 0; n < count; n++) {
      if (u32(b, p) !== 0x02014b50) break;
      const method = u16(b, p + 10), csize = u32(b, p + 20), nlen = u16(b, p + 28), elen = u16(b, p + 30), clen = u16(b, p + 32), lho = u32(b, p + 42);
      const name = td.decode(b.subarray(p + 46, p + 46 + nlen));
      entries[name] = { method, csize, lho };
      p += 46 + nlen + elen + clen;
    }
    return entries;
  }
  async function zipRead(b, entries, name) {
    const e = entries[name]; if (!e) return null;
    const lh = e.lho, nlen = u16(b, lh + 26), elen = u16(b, lh + 28);
    const data = b.subarray(lh + 30 + nlen + elen, lh + 30 + nlen + elen + e.csize);
    const out = e.method === 0 ? data : await inflateRaw(data);
    return td.decode(out);
  }

  function unesc(s) {
    return s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
      .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  }
  function attr(s, name) { const m = new RegExp("\\b" + name + '="([^"]*)"').exec(s); return m ? unesc(m[1]) : ""; }
  // متن یک <si> یا <is>: همه‌ی <t> ها (به‌جز phonetic)
  function textOf(xml) {
    xml = xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "");
    let out = "", m; const re = /<t\b[^>]*>([\s\S]*?)<\/t>|<t\b[^>]*\/>/g;
    while ((m = re.exec(xml))) out += unesc(m[1] || "");
    return out;
  }
  function colIndex(ref) { const m = /^([A-Z]+)/.exec(ref); let n = 0; for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64); return n - 1; }

  // ---------- تشخیص هایلایت (رنگ پس‌زمینه‌ی خانه): هر رنگی به‌جز سفید ----------
  const THEME_ORDER = ["lt1", "dk1", "lt2", "dk2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6"];
  function themePalette(xml) {
    const pal = ["FFFFFF", "000000", "E7E6E6", "44546A", "4472C4", "ED7D31", "A5A5A5", "FFC000", "5B9BD5", "70AD47"];
    const sec = xml ? /<a:clrScheme\b[\s\S]*?<\/a:clrScheme>/.exec(xml) : null;
    if (!sec) return pal;
    THEME_ORDER.forEach((tag, i) => {
      const m = new RegExp("<a:" + tag + "\\b[^>]*>([\\s\\S]*?)</a:" + tag + ">").exec(sec[0]);
      if (!m) return;
      const c = /lastClr="([0-9A-Fa-f]{6})"/.exec(m[1]) || /srgbClr\s+val="([0-9A-Fa-f]{6})"/.exec(m[1]);
      if (c) pal[i] = c[1];
    });
    return pal;
  }
  const hexRgb = (h) => [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  const toHex = (rgb) => "#" + rgb.map((c) => Math.max(0, Math.min(255, c)).toString(16).padStart(2, "0")).join("");
  // پالت استاندارد اکسل برای رنگ‌های indexed
  const IDX_PAL = ("000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF 000000 FFFFFF FF0000 00FF00 0000FF FFFF00 FF00FF 00FFFF " +
    "800000 008000 000080 808000 800080 008080 C0C0C0 808080 9999FF 993366 FFFFCC CCFFFF 660066 FF8080 0066CC CCCCFF " +
    "000080 FF00FF FFFF00 00FFFF 800080 800000 008080 0000FF 00CCFF CCFFFF CCFFCC FFFF99 99CCFF FF99CC CC99FF FFCC99 " +
    "3366FF 33CCCC 99CC00 FFCC00 FF9900 FF6600 666699 969696 003366 339966 003300 333300 993300 993366 333399 333333").split(" ");
  function colorRgb(tag, pal) {
    if (/\bauto="(1|true)"/.test(tag)) return null;
    let rgb = null, m;
    if ((m = /\brgb="([0-9A-Fa-f]{6,8})"/.exec(tag))) rgb = hexRgb(m[1].slice(-6));
    else if ((m = /\btheme="(\d+)"/.exec(tag))) { const hx = pal[parseInt(m[1], 10)]; if (hx) rgb = hexRgb(hx); }
    else if ((m = /\bindexed="(\d+)"/.exec(tag))) {
      const ix = parseInt(m[1], 10);
      if (ix === 64) return null;                           // رنگ خودکار سیستم
      rgb = ix === 65 ? [255, 255, 255] : IDX_PAL[ix] ? hexRgb(IDX_PAL[ix]) : [128, 128, 128];
    }
    if (!rgb) return null;
    const tm = /\btint="(-?[\d.]+)"/.exec(tag);
    if (tm) { const k = parseFloat(tm[1]); rgb = rgb.map((c) => Math.round(k < 0 ? c * (1 + k) : c * (1 - k) + 255 * k)); }
    return rgb;
  }
  const isWhitish = (rgb) => Math.min(rgb[0], rgb[1], rgb[2]) >= 242;   // سفید و خاکستری خیلی روشن = هایلایت نیست
  // خروجی: آرایه‌ای که برای هر شماره‌ی استایل (s) می‌گوید پس‌زمینه‌اش رنگی هست یا نه
  function buildXfHl(stXml, thXml) {
    if (!stXml) return null;
    const pal = themePalette(thXml), fills = [];
    const fsec = /<fills\b[\s\S]*?<\/fills>/.exec(stXml);
    if (fsec) {
      const re = /<fill\b[^>]*>([\s\S]*?)<\/fill>/g; let m;
      while ((m = re.exec(fsec[0]))) {
        const body = m[1];
        if (/<gradientFill\b/.test(body)) { const gc = /<color\b([^>]*?)\/?>/.exec(body), g1 = gc ? colorRgb(gc[1], pal) : null; fills.push(g1 && !isWhitish(g1) ? toHex(g1) : "#ffc000"); continue; }
        const pt = /patternType="([^"]*)"/.exec(body), type = pt ? pt[1] : "none";
        if (type === "none" || type === "gray125") { fills.push(null); continue; }
        const fg = /<fgColor\b([^>]*?)\/?>/.exec(body), rgb = fg ? colorRgb(fg[1], pal) : null;
        fills.push(rgb && !isWhitish(rgb) ? toHex(rgb) : null);
      }
    }
    const xsec = /<cellXfs\b[^>]*>([\s\S]*?)<\/cellXfs>/.exec(stXml);
    if (!xsec) return null;
    const out = [], xr = /<xf\b([^>]*?)\/?>/g; let xm;
    while ((xm = xr.exec(xsec[1]))) { const f = /\bfillId="(\d+)"/.exec(xm[1]); out.push((f && fills[parseInt(f[1], 10)]) || null); }
    return out;
  }

  function parseSheet(xml, shared, xfHl) {
    const rows = [], hl = [], hlc = [];
    const rowRe = /<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g; let rm, auto = 0;
    while ((rm = rowRe.exec(xml))) {
      const rAttr = attr(rm[1], "r"); const rIdx = rAttr ? parseInt(rAttr, 10) - 1 : auto; auto = rIdx + 1;
      const row = [];
      let rowHl = false, rowVals = false, rowCol = null;
      const rowStyleCol = (xfHl && /\bcustomFormat="(1|true)"/.test(rm[1]) && xfHl[parseInt(attr(rm[1], "s") || "-1", 10)]) || null;
      const rowStyleHl = !!rowStyleCol;
      if (rm[2]) {
        const cRe = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g; let cm, cauto = 0;
        while ((cm = cRe.exec(rm[2]))) {
          const ref = attr(cm[1], "r"); const ci = ref ? colIndex(ref) : cauto; cauto = ci + 1;
          const t = attr(cm[1], "t"); const body = cm[2] || "";
          let val = "";
          if (t === "s") { const v = /<v>([\s\S]*?)<\/v>/.exec(body); val = v ? (shared[parseInt(v[1], 10)] || "") : ""; }
          else if (t === "inlineStr") { val = textOf(body); }
          else if (t === "str") { const v = /<v>([\s\S]*?)<\/v>/.exec(body); val = v ? unesc(v[1]) : ""; }
          else if (t === "b") { const v = /<v>([\s\S]*?)<\/v>/.exec(body); val = v ? (v[1] === "1" ? "1" : "0") : ""; }
          else if (t === "e") { val = ""; }
          else { const v = /<v>([\s\S]*?)<\/v>/.exec(body); val = v ? v[1] : ""; }
          row[ci] = val;
          if (val !== "") { rowVals = true; const cc = xfHl && xfHl[parseInt(attr(cm[1], "s") || "-1", 10)]; if (cc) { rowHl = true; if (!rowCol) rowCol = cc; } }
        }
      }
      rows[rIdx] = row;
      hl[rIdx] = !!(rowHl || (rowStyleHl && rowVals));
      hlc[rIdx] = rowHl ? rowCol : (rowStyleHl && rowVals ? rowStyleCol : null);
    }
    for (let i = 0; i < rows.length; i++) { if (!rows[i]) rows[i] = []; for (let j = 0; j < rows[i].length; j++) if (rows[i][j] === undefined) rows[i][j] = ""; }
    rows.hl = hl; rows.hlc = hlc;
    return rows;
  }

  async function readXlsx(arrayBuffer) {
    const b = new Uint8Array(arrayBuffer);
    const entries = zipEntries(b);
    const wb = await zipRead(b, entries, "xl/workbook.xml");
    if (!wb) throw new Error("فایل xlsx معتبر نیست (workbook پیدا نشد).");
    const rels = (await zipRead(b, entries, "xl/_rels/workbook.xml.rels")) || "";
    const relMap = {}; let m; const rr = /<Relationship\b([^>]*)\/?>/g;
    while ((m = rr.exec(rels))) relMap[attr(m[1], "Id")] = attr(m[1], "Target");
    const ssXml = await zipRead(b, entries, "xl/sharedStrings.xml");
    const shared = [];
    if (ssXml) { const sr = /<si\b[^>]*>([\s\S]*?)<\/si>|<si\b[^>]*\/>/g; while ((m = sr.exec(ssXml))) shared.push(textOf(m[1] || "")); }
    let xfHl = null;
    try { xfHl = buildXfHl(await zipRead(b, entries, "xl/styles.xml"), await zipRead(b, entries, "xl/theme/theme1.xml")); } catch (e) { xfHl = null; }
    const sheets = []; const sh = /<sheet\b([^>]*)\/?>/g;
    while ((m = sh.exec(wb))) {
      const name = attr(m[1], "name"); const rid = attr(m[1], "r:id") || attr(m[1], "id");
      let target = relMap[rid] || ""; target = target.replace(/^\/?(xl\/)?/, "");
      const xml = await zipRead(b, entries, "xl/" + target);
      if (xml) sheets.push({ name, rows: parseSheet(xml, shared, xfHl) });
    }
    return sheets;
  }

  // csv ساده (کاما، نقطه‌ویرگول یا تب؛ فیلدهای داخل گیومه)
  function readCsv(text) {
    text = text.replace(/^\uFEFF/, "");
    const first = text.split(/\r?\n/)[0] || "";
    const delim = [",", ";", "\t"].map(d => [d, first.split(d).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = []; let row = [], cur = "", q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) { if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true;
      else if (c === delim) { row.push(cur); cur = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && text[i + 1] === "\n") i++; row.push(cur); rows.push(row); row = []; cur = ""; }
      else cur += c;
    }
    if (cur !== "" || row.length) { row.push(cur); rows.push(row); }
    return [{ name: "CSV", rows }];
  }

  // ورودی: ArrayBuffer فایل + نام فایل. خروجی: { ok, items, sheet, ... } با اولین برگه‌ای که ردیف عنوان دارد
  async function readFile(arrayBuffer, filename) {
    let sheets;
    try {
      if (/\.csv$/i.test(filename || "")) sheets = readCsv(td.decode(new Uint8Array(arrayBuffer)));
      else if (/\.xls$/i.test(filename || "")) return { ok: false, error: "فایل xls قدیمی پشتیبانی نمی‌شود؛ در اکسل با «Save As» به xlsx ذخیره کنید." };
      else sheets = await readXlsx(arrayBuffer);
    } catch (e) { return { ok: false, error: e.message || String(e) }; }
    let lastErr = "", best = null;
    for (const sh of sheets) {
      const r = g.KalaShared.tableToItems(sh.rows, sh.rows.hl, sh.rows.hlc);
      if (r.ok) { if (!best || r.items.length > best.items.length) best = Object.assign(r, { sheet: sh.name, sheetCount: sheets.length }); }
      else lastErr = r.error;
    }
    if (best) {
      const flags = best.items.map((i) => !!i.hl), count = flags.filter(Boolean).length, total = flags.length;
      // رنگ‌آمیزی یک‌درمیان (راه‌راه) هایلایت محسوب نمی‌شود
      const zebra = total >= 6 && count > 0 && count < total && flags.every((f, i) => i === 0 || f !== flags[i - 1]);
      best.highlight = { count, total, zebra };
      return best;
    }
    return { ok: false, error: lastErr || "برگه‌ای با اطلاعات کالا پیدا نشد." };
  }

  g.KalaXlsx = { readFile, readXlsx, readCsv, parseSheet };
})(typeof window !== "undefined" ? window : globalThis);

  // ----- منطق اصلی پر کردن فرم (content.js) -----
// اتوماسیون ثبت کالا — content.js v2.0.0 (حالت لیست اکسل، یادآوری قیمت، IRC، غذا-دارو و ارزش افزوده از اکسل)
(function () {
  if (window.__kalaFillerInjected) return;
  window.__kalaFillerInjected = true;

  // مقدارهای پیش‌فرض (اگر در منوی افزونه چیزی تنظیم نشده باشد)
  const DEFAULTS = {
    supplier: "",
    duelen: "",
    itemgroup: "",
    vat: true,       // روشن = «شامل ارزش افزوده»، خاموش = «بدون ارزش افزوده»
    giftvat: false,  // مالیات جایزه همیشه «بدون ارزش افزوده»
    foodDrug: false  // روشن = سوییچ غذا-دارو در سایت روشن شود
  };
  const VAT_ON = "شامل ارزش افزوده";
  const VAT_OFF = "بدون ارزش افزوده";
  const FIX_PURCHASETYPE = "قطعي";
  const FIX_SUPPLYTYPE = "توليدي";
  const SHORTCUT_LABEL = "Ctrl+Alt+P";

  function faToEn(s) {
    return String(s || "")
      .replace(/[۰-۹]/g, d => "۰۱۲۳۴۵۶۷۸۹".indexOf(d))
      .replace(/[٠-٩]/g, d => "٠١٢٣٤٥٦٧٨٩".indexOf(d));
  }
  function cleanNum(s) {
    s = faToEn(String(s || "")).replace(/[٬,،\s]/g, "").replace(/٫/g, ".");
    s = s.replace(/[^\d.]/g, "");
    return s;
  }
  function digitsOnly(s) { return faToEn(String(s || "")).replace(/\D/g, ""); }

  async function getSettings() {
    let st = {}, custom = [];
    try {
      const r = await chrome.storage.local.get(["settings", "customSuppliers"]);
      st = (r && r.settings) || {};
      custom = Array.isArray(r && r.customSuppliers) ? r.customSuppliers : [];
    } catch (e) {}
    const c = kalaClean(st, custom);
    return withDeadline({
      colmap: null,
      supplier: c.supplier,
      duelen: DEFAULTS.duelen,
      itemgroup: c.itemgroup,
      vat: DEFAULTS.vat,
      giftvat: false,
      foodDrug: DEFAULTS.foodDrug,
      deadline: ""
    });
  }
  function withDeadline(cfg) {
    cfg.deadline = "150";
    return cfg;
  }


  // ---------- نرمال‌سازی متن فارسی ----------
  function normFa(s) {
    return faToEn(String(s || ""))
      .replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/ـ/g, "")
      .replace(/[\u064B-\u065F\u0670]/g, "")
      .replace(/[\u200c\u200d\u200e\u200f]/g, " ")
      .replace(/\s+/g, " ").trim().toLowerCase();
  }
  function flatFa(s) { return normFa(s).replace(/ /g, ""); }

  // ---------- تشخیص شکل دارویی از روی نام کالا ----------
  // الگوها دقیقا طبق گفته‌ی کاربر؛ مقدار خروجی همان متنی است که باید در سایت نوشته شود.
  const DOSAGE_SYNONYMS = {
    "خمیردهانی": ["خمیردهانی", "خمیر دهانی", "خمیردندان", "خمیر دندان"],
    "استییک": ["استییک", "استیک"],
    "کرم": ["کرم"],
    "قرص": ["قرص"],
    "دستمال مرطوب": ["دستمال مرطوب", "دستمال"],
    "اسپری": ["اسپری"],
    "ژل": ["ژل"],
    "ساشه": ["ساشه"],
    "دهانشویه": ["دهانشویه", "دهان شویه"],
    "شامپو": ["شامپو"],
    "شربت": ["شربت"]
  };

  function detectDosageLegacy(rawName) {
    const n = normFa(rawName).replace(/^[^\u0600-\u06FFa-z0-9]+/, "");
    if (!n) return { unknown: true };
    const tokens = n.split(" ");
    const flat = n.replace(/ /g, "");
    // ۱) مکمل ورزشی: گینر / وی / پروتئین در هر جای نام → خودکار پر نشود
    if (tokens.includes("وی") || flat.includes("گینر") || flat.includes("پروتئین")) return { supplement: true };
    // ۲) شربت: اول، وسط یا آخر نام
    if (flat.includes("شربت")) return { value: "شربت" };
    // ۳) کلمه‌ی اول نام
    const first = tokens[0];
    if (/^(خمیردندان|خمیردهانی|خمیردهان)/.test(flat)) return { value: "خمیردهانی" };
    if (/^دهانشویه/.test(flat)) return { value: "دهانشویه" };
    if (first === "استیک" || first === "استییک") return { value: "استییک" };
    if (first === "کرم") return { value: "کرم" };
    if (first === "قرص") return { value: "قرص" };
    if (first === "ژل") return { value: "ژل" };
    if (first.startsWith("دستمال")) return { value: "دستمال مرطوب" };
    if (first.startsWith("اسپری")) return { value: "اسپری" };
    if (first.startsWith("ساشه")) return { value: "ساشه" };
    if (first.startsWith("شامپو")) return { value: "شامپو" };
    return { unknown: true };
  }

  function detectDosage(rawName) {
    if (typeof KalaDosage !== "undefined") return KalaDosage.detect(rawName);
    return detectDosageLegacy(rawName);
  }

  // ---------- پیدا کردن فیلد «شکل دارویی» در صفحه ----------
  const CONTROL_SEL = 'select, input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), textarea, [role="combobox"]';
  function findByLabelText(text) {
    const want = flatFa(text);
    const nodes = document.querySelectorAll("label,span,div,p,td,th,legend,h1,h2,h3,h4,h5,h6,b,strong,small");
    for (const lab of nodes) {
      if (lab.children.length > 2) continue;
      const t = flatFa(lab.textContent).replace(/[:：*]/g, "");
      if (t !== want) continue;
      if (lab.htmlFor) { const c = document.getElementById(lab.htmlFor); if (c) return c; }
      let scope = lab;
      for (let up = 0; up < 4; up++) {
        const p = scope.parentElement;
        if (!p) break;
        const ctrls = Array.from(p.querySelectorAll(CONTROL_SEL)).filter(c => !lab.contains(c));
        if (ctrls.length > 2) break;
        if (ctrls.length) {
          const after = ctrls.find(c => lab.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING);
          return after || ctrls[0];
        }
        scope = p;
      }
    }
    return null;
  }
  function findDosageControl() {
    const byLabel = findByLabelText("شکل دارویی");
    if (byLabel) return byLabel;
    const named = Array.from(document.querySelectorAll("[name]")).find(e => /dosage|drug_?form|pharm\w*form|^form_?id$|^form$/i.test(e.getAttribute("name") || ""));
    if (named) return named;
    const ph = Array.from(document.querySelectorAll("input,select,textarea")).find(e =>
      flatFa(e.getAttribute("placeholder") || "").includes("شکلدارویی") || flatFa(e.getAttribute("aria-label") || "").includes("شکلدارویی"));
    return ph || null;
  }

  function pickOption(options, desired) {
    const syn = (typeof KalaDosage !== "undefined" ? KalaDosage.synonyms(desired) : (DOSAGE_SYNONYMS[desired] || [desired]).map(flatFa));
    const forbidden = t => typeof KalaDosage !== "undefined" && KalaDosage.isForbidden(t);
    const list = options.map(o => ({ o, t: flatFa(o.text) })).filter(x => x.t && !forbidden(x.o.text));
    let m = list.find(x => syn.includes(x.t));
    if (!m) {
      m = list.filter(x => syn.some(sy => x.t.includes(sy) || sy.includes(x.t)))
              .sort((a, b) => a.t.length - b.t.length)[0];
    }
    return m ? m.o : null;
  }
  function setSelectValue(el, value) {
    try { el.focus(); } catch (e) {}
    try { Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value").set.call(el, value); } catch (e) { el.value = value; }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  function lowNote(d) {
    return d && d.low ? "شکل دارویی «" + d.value + "» از روی کلمه‌ای وسط نام حدس زده شد؛ بررسی کنید." : undefined;
  }

  function fillDosageForm(rawName) {
    const d = detectDosage(rawName);
    if (d.supplement) return { name: "dosageform", ok: true, skipped: true, note: "این کالا مکمل ورزشی است (گینر/وی/پروتئین)؛ «شکل دارویی» را خودتان در سایت انتخاب کنید." };
    if (d.unknown) return { name: "dosageform", ok: true, skipped: true, note: "شکل دارویی از روی نام تشخیص داده نشد؛ خودتان در سایت انتخاب کنید." };
    const el = findDosageControl();
    if (!el) return { name: "dosageform", ok: false, msg: "فیلد «شکل دارویی» در صفحه پیدا نشد (تشخیص: " + d.value + ")" };
    if (el.tagName === "SELECT") {
      const opts = Array.from(el.options).filter(o => o.value !== "").map(o => ({ text: o.textContent, value: o.value }));
      const m = pickOption(opts, d.value);
      if (!m) return { name: "dosageform", ok: false, msg: "گزینه‌ی «" + d.value + "» در لیست شکل دارویی پیدا نشد" };
      setSelectValue(el, m.value);
      return { name: "dosageform", ok: true, value: m.text.trim(), note: lowNote(d) };
    }
    let val = d.typed || d.value;
    if (el.list && el.list.options && el.list.options.length) {
      const m = pickOption(Array.from(el.list.options).map(o => ({ text: o.value || o.textContent, value: o.value })), d.value);
      if (m) val = m.value || m.text;
    }
    setReactValue(el, val);
    return { name: "dosageform", ok: true, value: val, note: lowNote(d) };
  }

  function hasPersian(s) { return /[\u0600-\u06FF]/.test(s || ""); }

  function withSupplierSuffix(rawName, supplier) {
    const base = String(rawName || "").trim();
    if (!base || !supplier) return base;
    if (base.includes(supplier)) return base;
    return base + " - " + supplier;
  }


  const KS = (typeof KalaShared !== "undefined") ? KalaShared : null;
  const FA_FIELD = { name: "نام کالا", gtin: "GTIN", pack: "تعداد در بسته", box: "تعداد در کارتن", taxId: "شناسه مودیان", buy: "قیمت خرید", sale: "قیمت فروش", consumer: "قیمت مصرف‌کننده" };

  function isNumericLike(t) { return /^[\d۰-۹٠-٩.,٬٫،\s]+$/.test(t) && /[\d۰-۹٠-٩]/.test(t); }
  function hasSep(t) { return /[,٬،٫.\s]/.test(String(t).trim()); }

  // قوانین فیلدها (طبق گفته‌ی کاربر)
  const V_GTIN = KS.V.gtin, V_TAX = KS.V.taxId, V_PRICE = KS.V.price, V_PACK = KS.V.pack, V_BOX = KS.V.box;
  function validName(v) { return KS.validName(v); }
  function validateVals(v) { return KS.validateCore(v); }

  // ترتیب استاندارد: نام، GTIN، بسته، کارتن، شناسه مودیان، خرید، فروش، مصرف‌کننده
  function looksPositional(t) {
    const c = i => cleanNum(t[i]);
    return validName(t[0]) && V_GTIN.test(c(1)) && V_PACK.test(c(2)) && V_BOX.test(c(3)) &&
      V_TAX.test(c(4)) && V_PRICE.test(c(5)) && V_PRICE.test(c(6)) && V_PRICE.test(c(7));
  }

  // نگاشت بر اساس ترتیب ثبت‌شده‌ی عنوان ستون‌ها (ستون‌های نامربوط = null نادیده گرفته می‌شوند)
  function applyMap(cells, map) {
    const vals = { name: "", gtin: "", pack: "", box: "", taxId: "", buy: "", sale: "", consumer: "" };
    map.forEach((key, i) => {
      if (!key || !(key in vals)) return;
      const c = String(cells[i] == null ? "" : cells[i]).trim();
      vals[key] = key === "name" ? c : cleanNum(c);
    });
    return vals;
  }

  // تشخیص نقش هر خانه از روی محتوا (وقتی ترتیب استاندارد نیست یا GTIN ندارد)
  function smartClassify(tokens) {
    const info = tokens.map((t, i) => ({ t, i, d: cleanNum(t), num: isNumericLike(t), fa: hasPersian(t), sep: hasSep(t) }));
    const notes = [];
    // نام: بلندترین خانه‌ی متنی که حروف فارسی دارد
    const cands = info.filter(o => o.fa && !o.num);
    let nameObj = null;
    cands.forEach(o => { if (!nameObj || o.t.length > nameObj.t.length) nameObj = o; });
    if (cands.length > 1) notes.push("چند ستون متنی فارسی بود؛ بلندترین به‌عنوان نام کالا انتخاب شد.");
    // شناسه مودیان: ۱۳ رقم (ترجیحا با شروع ۲) و GTIN: با ۰ یا ۶ شروع و بیش از ۸ رقم
    const d13 = info.filter(o => o.num && !o.sep && /^\d{13}$/.test(o.d));
    let taxObj = d13.find(o => o.d[0] === "2") || d13.find(o => !/^[06]/.test(o.d)) || null;
    let gtinObj = null;
    const gc = info.filter(o => o.num && !o.sep && o !== taxObj && V_GTIN.test(o.d));
    const strong = gc.filter(o => o.d.length >= 12);
    if (strong.length) gtinObj = strong.find(o => /^62[2-9]/.test(o.d)) || strong[0];
    else {
      const w0 = gc.find(o => o.d[0] === "0");
      if (w0) gtinObj = w0;
      else {
        const w6 = gc[0];
        if (w6) {
          const others = info.filter(o => o.num && o !== taxObj && o !== w6 && V_PRICE.test(o.d)).length;
          if (others >= 3) gtinObj = w6;   // اگر لازم نیست قیمت باشد، GTIN است
        }
      }
    }
    if (!taxObj) { const other = d13.find(o => o !== gtinObj); if (other) taxObj = other; }
    // بقیه‌ی اعداد: ≥۵ رقم = قیمت، ۱ تا ۲ رقم = تعداد، ۳ تا ۴ رقم = نامربوط (نادیده)
    const rest = info.filter(o => o.num && o !== taxObj && o !== gtinObj && o.d !== "");
    let priceObjs = rest.filter(o => V_PRICE.test(o.d));
    const smalls = rest.filter(o => /^\d{1,4}$/.test(o.d)).map(o => parseInt(o.d, 10)).sort((a, b) => a - b);
    if (priceObjs.length > 3) { notes.push("بیش از ۳ ستون قیمت بود؛ سه ستون اول استفاده شد."); priceObjs = priceObjs.slice(0, 3); }
    let pv = priceObjs.map(o => ({ d: o.d, v: parseFloat(o.d) }));
    if (!pv.every((x, i) => i === 0 || pv[i - 1].v <= x.v)) { pv.sort((a, b) => a.v - b.v); notes.push("قیمت‌ها از کم به زیاد (خرید، فروش، مصرف‌کننده) چیده شد."); }
    let buy = "", sale = "", consumer = "";
    if (pv.length >= 3) { buy = pv[0].d; sale = pv[1].d; consumer = pv[2].d; }
    else if (pv.length === 2) { sale = pv[0].d; consumer = pv[1].d; }
    else if (pv.length === 1) { consumer = pv[0].d; }
    let pack = "1", box = "";
    if (smalls.length >= 2) {
      pack = String(smalls[0]); box = String(smalls[smalls.length - 1]);
      if (smalls.length > 2) notes.push("اعداد کوچک اضافی نادیده گرفته شد؛ تعداد بسته و کارتن را بازبینی کنید.");
    } else if (smalls.length === 1) { if (smalls[0] === 1) pack = "1"; else box = String(smalls[0]); }
    return { vals: { name: nameObj ? nameObj.t.trim() : "", gtin: gtinObj ? gtinObj.d : "", pack, box, taxId: taxObj ? taxObj.d : "", buy, sale, consumer }, notes };
  }

  function tokensOf(text) {
    let tokens = String(text).split(/[\t\r\n]+/).map(t => t.trim()).filter(t => t !== "");
    if (tokens.length === 1 && /[|;]/.test(tokens[0])) tokens = tokens[0].split(/[|;]+/).map(t => t.trim()).filter(Boolean);
    return tokens;
  }

  function parseRow(raw, cfg) {
    cfg = cfg || DEFAULTS;
    if (!raw || !raw.trim()) return { ok: false, error: "کلیپ‌بورد خالی است. اول در اکسل ردیف کالا را کپی کنید (Ctrl+C) بعد " + SHORTCUT_LABEL + " را بزنید." };
    const lines = String(raw).replace(/\r/g, "").split("\n").filter(l => l.trim() !== "");
    const firstCells = lines[0].split("\t");

    // ۱) فقط ردیف عنوان ستون‌ها کپی شده → ثبت ترتیب ستون‌ها
    if (KS && lines.length === 1 && firstCells.length >= 4 && KS.isHeaderLike(firstCells)) {
      return { ok: true, header: true, headerInfo: KS.parseHeaderCells(firstCells) };
    }
    // ۲) عنوان‌ها همراه ردیف داده کپی شده (دو خط) یا ترتیب قبلا ثبت شده است
    let map = null, dataLine = null;
    if (KS && lines.length >= 2 && lines[0].includes("\t") && KS.isHeaderLike(firstCells)) { map = KS.parseHeaderCells(firstCells).map; dataLine = lines[1]; }
    else if (cfg.colmap && lines.length === 1 && lines[0].includes("\t")) { map = cfg.colmap; dataLine = lines[0]; }

    const notes = [];
    let vals = null;
    let extra = null;
    if (map && dataLine != null) {
      extra = KS.extras(KS.recFromCells(dataLine.split("\t"), map));
      const mv = applyMap(dataLine.split("\t"), map);
      const pm = validateVals(mv);
      if (!pm.length) vals = mv;
      else {
        const sv = smartClassify(tokensOf(dataLine));
        const ps = validateVals(sv.vals);
        if (ps.length < pm.length) {
          vals = sv.vals;
          notes.push("ترتیب ثبت‌شده‌ی ستون‌ها با این ردیف نمی‌خواند؛ ستون‌ها خودکار تشخیص داده شد، مقادیر را بازبینی کنید.");
          sv.notes.forEach(n => notes.push(n));
        } else vals = mv;
      }
    } else {
      const tokens = tokensOf(raw);
      if (tokens.length < 5) {
        return { ok: false, error: "فقط " + tokens.length + " مقدار خوانده شد؛ حداقل ۵ مقدار لازم است (نام، شناسه مودیان و سه قیمت). در اکسل کل ردیف را انتخاب و کپی کنید.", tokens };
      }
      if (tokens.length === 8 && looksPositional(tokens)) {
        vals = { name: tokens[0], gtin: cleanNum(tokens[1]), pack: cleanNum(tokens[2]), box: cleanNum(tokens[3]), taxId: cleanNum(tokens[4]), buy: cleanNum(tokens[5]), sale: cleanNum(tokens[6]), consumer: cleanNum(tokens[7]) };
      } else {
        const sv = smartClassify(tokens);
        vals = sv.vals;
        notes.push("ستون‌ها خودکار تشخیص داده شد؛ مقادیر را بازبینی کنید.");
        sv.notes.forEach(n => notes.push(n));
      }
    }
    if (!validName(vals.name || "")) {
      return { ok: false, error: "نام کالا پیدا نشد؛ نام کالا همیشه حروف فارسی دارد (فقط عدد یا فقط انگلیسی نام کالا نیست)." };
    }
    if (extra && extra.errors.length) return { ok: false, error: extra.errors.join(" ") };

    // مقدار نامعتبر هرگز در فرم نوشته نمی‌شود؛ فقط هشدار می‌دهیم
    const warns = notes.slice();
    if (extra) extra.warns.forEach(w => warns.push(w));
    validateVals(vals).forEach(([k, msg]) => {
      if (k === "name") return;
      warns.push(FA_FIELD[k] + " " + msg + "؛ این فیلد پر نشد." + (vals[k] ? " (مقدار: " + vals[k] + ")" : ""));
      vals[k] = "";
    });
    if (!cfg.supplier) warns.push("نام تامین‌کننده در منوی افزونه خالی است؛ فیلد تامین‌کننده پر نمی‌شود و پسوند به نام کالا اضافه نمی‌شود.");

    const rawName = vals.name;
    const data = {
      rawName: rawName,
      name: withSupplierSuffix(rawName, cfg.supplier),
      invoiceName: rawName,
      taxTitle: (extra && extra.out.taxTitle) || rawName,
      irc: extra ? extra.out.irc : "",
      ov: extra ? { vat: extra.out.vat, foodDrug: extra.out.foodDrug, duelen: extra.out.duelen, deadline: extra.out.deadline } : null,
      gtin: vals.gtin, pack: vals.pack, box: vals.box, taxId: vals.taxId,
      buy: vals.buy, sale: vals.sale, consumer: vals.consumer,
      supplier: cfg.supplier,
      supplierDeadline: cfg.deadline,
      customerDuelen: cfg.duelen
    };
    return { ok: true, data, warns, cfg };
  }

  function setReactValue(el, value) {
    try { el.focus({ preventScroll: false }); el.scrollIntoView({ block: "center", behavior: "instant" }); } catch (e) {}
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    try {
      const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
      setter.call(el, String(value ?? ""));
    } catch (e) { el.value = String(value ?? ""); }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    try {
      el.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "0" }));
      el.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, key: "0" }));
    } catch (e) {}
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  function fillSimple(name, val) {
    const el = document.querySelector('[name="' + name + '"]');
    if (!el) return { name, ok: false, msg: "فیلد پیدا نشد" };
    setReactValue(el, val);
    return { name, ok: true, value: val };
  }

  function fillOptional(name, val) {
    if (!val) return { name, ok: true, skipped: true, value: "" };
    return fillSimple(name, val);
  }

  // فیلد IRC: از روی نام یا برچسب «IRC» پیدا می‌شود
  function findIrcControl() {
    const named = Array.from(document.querySelectorAll("[name]")).find(e => /irc/i.test(e.getAttribute("name") || "") && /^(input|select|textarea)$/i.test(e.tagName));
    if (named) return named;
    for (const t of ["irc", "کد irc", "کدirc", "آی آر سی", "ای آر سی"]) { const c = findByLabelText(t); if (c) return c; }
    return Array.from(document.querySelectorAll("input,textarea")).find(e => /irc/i.test((e.getAttribute("placeholder") || "") + " " + (e.getAttribute("aria-label") || ""))) || null;
  }
  function fillIrc(value) {
    if (!value) return { name: "irc", ok: true, skipped: true };
    const el = findIrcControl();
    if (!el) return { name: "irc", ok: false, msg: "فیلد IRC در صفحه پیدا نشد (مقدار: " + value + ")" };
    setReactValue(el, value);
    return { name: "irc", ok: true, value };
  }
  // مقدارهای مخصوص هر کالا (از ستون‌های اکسل) روی تنظیمات منو اولویت دارند
  function cfgWithOverrides(cfg, ov) {
    const c = Object.assign({}, cfg);
    if (!ov) return c;
    if (ov.vat === true || ov.vat === false) c.vat = ov.vat;
    if (ov.foodDrug === true || ov.foodDrug === false) c.foodDrug = ov.foodDrug;
    if (ov.duelen != null) { c.duelen = String(ov.duelen); c.deadline = ov.deadline != null ? String(ov.deadline) : ""; }
    return c;
  }

  function fillAll(data, cfg) {
    cfg = cfg || DEFAULTS;
    const results = [];
    results.push(fillSimple("k_name", data.name));
    results.push(fillSimple("namesummary", data.invoiceName));
    results.push(fillOptional("gtin", data.gtin));
    results.push(fillOptional("pcsperpack", data.pack));
    results.push(fillOptional("pcsperbox", data.box));
    results.push(fillOptional("taxgovpuid", data.taxId));
    results.push(fillSimple("taxgovpname", data.taxTitle));
    results.push(fillOptional("accountinginfo_buyprice", data.buy));
    results.push(fillOptional("accountinginfo_saleprice", data.sale));
    results.push(fillOptional("accountinginfo_enduserprice", data.consumer));
    results.push(fillOptional("accountinginfo_providerpaymentdeadline", cfg.deadline));
    results.push(fillOptional("accountinginfo_duelen", cfg.duelen));
    if (cfg.supplier) {
      const supEl = document.querySelector('[name="providermainaccount_id"]');
      if (!supEl) results.push({ name: "providermainaccount_id", ok: false, msg: "فیلد تامین‌کننده پیدا نشد" });
      else { setReactValue(supEl, cfg.supplier); results.push({ name: "providermainaccount_id", ok: true, value: cfg.supplier }); }
    } else {
      results.push({ name: "providermainaccount_id", ok: true, skipped: true });
    }
    results.push(fillOptional("itemgroup1_id", cfg.itemgroup));
    results.push(fillDosageForm(data.rawName));
    results.push(fillIrc(data.irc));
    results.push(fillSimple("accountinginfo_vat", cfg.vat ? VAT_ON : VAT_OFF));
    results.push(fillSimple("accountinginfo_giftvat", VAT_OFF));
    results.push(fillSimple("purchasetype_id", FIX_PURCHASETYPE));
    results.push(fillSimple("supplytype_id", FIX_SUPPLYTYPE));
    results.push(ensureDrugFood(cfg.foodDrug));
    return results;
  }

  // دکمه «ارسال براي سازمان غذادارو»: با هر جایگذاری مطابق گزینه منوی افزونه روشن/خاموش شود
  function ensureDrugFood(wantOn) {
    const el = document.querySelector('[name="sendtoifda"]');
    if (!el) return { name: "sendtoifda", ok: false, msg: "دکمه غذا-دارو پیدا نشد" };
    const isDone = () => { const n = document.querySelector('[name="sendtoifda"]'); return !!n && (!!n.checked === !!wantOn); };
    const label = wantOn ? "on" : "off";
    if (isDone()) return { name: "sendtoifda", ok: true, value: label, skipped: true };
    try { el.click(); } catch (e) {}
    if (!isDone()) {
      const cur = document.querySelector('[name="sendtoifda"]');
      const wrap = cur && ((cur.closest && cur.closest("label")) || cur.parentElement);
      const alt = (wrap && wrap.querySelector && wrap.querySelector('[role="switch"], input')) || wrap;
      try { if (alt) alt.click(); } catch (e) {}
    }
    if (isDone()) return { name: "sendtoifda", ok: true, value: label };
    return { name: "sendtoifda", ok: false, msg: (wantOn ? "روشن" : "خاموش") + " نشد؛ لطفا دستی تنظیم کنید" };
  }

  // فیلدهایی که اگر پر نشوند مانع کار نیستند و فقط تذکر می‌دهیم
  const SOFT_FIELDS = ["dosageform", "irc", "sendtoifda"];
  function applyData(data, cfg) {
    const filled = fillAll(data, cfg);
    const bad = filled.filter(f => !f.ok && !SOFT_FIELDS.includes(f.name));
    const soft = filled.filter(f => !f.ok && SOFT_FIELDS.includes(f.name)).map(f => (FIELD_LABELS[f.name] || f.name) + ": " + (f.msg || "پر نشد"));
    const notes = filled.filter(f => f.note).map(f => f.note).concat(soft);
    return { filled, bad, notes };
  }
  function badItems(bad) { return bad.map(f => (FIELD_LABELS[f.name] || f.name) + (f.msg ? ": " + f.msg : "")); }

  // اجرای جایگذاری با یک متن (کلیپ‌بورد)
  async function runFillWithText(text) {
    const cfg = await getSettings();
    if (!cfg.supplier) {
      notify({ type: "warn", title: "تامین‌کننده انتخاب نشده", items: ["نام تامین‌کننده را در پنجره‌ی برنامه انتخاب کنید."] });
      return { ok: false, needBase: true };
    }
    const p = parseRow(text, cfg);
    if (!p.ok) { notify({ type: "err", title: "اطلاعات اعمال نشد", items: [p.error] }); return { ok: false, error: p.error }; }
    if (p.header) {
      notify({ type: "info", title: "این ردیف عنوان ستون‌هاست", items: ["ردیف خود کالا را کپی کنید و دوباره اعمال بزنید."] });
      return { ok: true, header: true };
    }
    const r = applyData(p.data, withDeadline(cfgWithOverrides(cfg, p.data.ov)));
    const extra = p.warns.concat(r.notes);
    if (r.bad.length) notify({ type: "err", title: "در اعمال اطلاعات مشکل پیش آمد", items: badItems(r.bad), notes: extra });
    else { notify({ type: "ok", title: SUCCESS_TITLE, notes: extra }); showPriceBar({ price: p.data.buy, name: p.data.rawName }); }
    return { ok: !r.bad.length, parsed: p, filled: r.filled, notes: r.notes };
  }

  // ================= حالت لیست اکسل =================
  const faNum = n => String(n).replace(/\d/g, d => "۰۱۲۳۴۵۶۷۸۹"[d]);
  const shortName = (t, n) => { t = String(t || ""); return t.length > n ? t.slice(0, n - 1) + "…" : t; };
  async function getBatch() {
    try { const r = await chrome.storage.local.get("batch"); const b = r && r.batch; if (b && Array.isArray(b.items) && b.items.length) return b; } catch (e) {}
    return null;
  }
  async function saveIdx(idx) {
    try { const r = await chrome.storage.local.get("batch"); if (r && r.batch) { r.batch.idx = idx; await chrome.storage.local.set({ batch: r.batch }); } } catch (e) {}
  }
  function dataFromItem(it, cfg) {
    return {
      rawName: it.name, name: withSupplierSuffix(it.name, cfg.supplier), invoiceName: it.name, taxTitle: it.taxTitle || it.name,
      gtin: it.gtin, pack: it.pack, box: it.box, taxId: it.taxId, buy: it.buy, sale: it.sale, consumer: it.consumer, irc: it.irc
    };
  }
  async function batchApply() {
    const b = await getBatch();
    if (!b) return doShortcutFill();
    const cfg = await getSettings();
    if (!cfg.supplier) {
      notify({ type: "warn", title: "تامین‌کننده انتخاب نشده", items: ["نام تامین‌کننده را در پنجره‌ی برنامه انتخاب کنید."] });
      return { ok: false, needBase: true };
    }
    const total = b.items.length, idx = Math.max(0, Math.min(b.idx || 0, total));
    if (idx >= total) {
      notify({ type: "info", title: "همه‌ی کالاهای لیست اعمال شد", items: ["برای برگشت به کالای قبلی Ctrl+Alt+B را بزنید."] });
      return { ok: false, done: true };
    }
    const it = b.items[idx];
    if (it.errors && it.errors.length) {
      notify({ type: "err", title: "کالای " + faNum(it.n) + " اعمال نشد", items: it.errors.concat(["برای رد شدن از این کالا Ctrl+Alt+N را بزنید."]) });
      return { ok: false, blocked: true };
    }
    const data = dataFromItem(it, cfg);
    const r = applyData(data, withDeadline(cfgWithOverrides(cfg, { vat: it.vat, foodDrug: it.foodDrug, duelen: it.duelen, deadline: it.deadline })));
    if (r.bad.length) {
      notify({ type: "err", title: "کالای " + faNum(it.n) + ": در اعمال اطلاعات مشکل پیش آمد", items: badItems(r.bad), notes: r.notes });
      return { ok: false };
    }
    const next = idx + 1;
    await saveIdx(next);
    notify({ type: "ok", title: SUCCESS_TITLE, progress: { n: it.n, total, next: next < total ? shortName(b.items[next].name, 30) : "" }, notes: (it.warns || []).concat(r.notes) });
    showPriceBar({ price: data.buy, name: it.name });
    return { ok: true, n: it.n };
  }
  async function batchMove(delta) {
    const b = await getBatch();
    if (!b) { notify({ type: "info", title: "لیست اکسلی بارگذاری نشده", items: ["با آیکون برنامه روی نوار سایت، فایل اکسل را بارگذاری کنید."] }); return { ok: false }; }
    const total = b.items.length;
    const idx = Math.max(0, Math.min(total, (b.idx || 0) + delta));
    await saveIdx(idx);
    if (idx >= total) notify({ type: "info", title: "به انتهای لیست رسیدید", items: ["برای برگشت Ctrl+Alt+B را بزنید."], ms: 3200 });
    else notify({ type: "info", title: "کالای بعدی: " + faNum(b.items[idx].n) + " از " + faNum(total), items: [shortName(b.items[idx].name, 48), "اعمال: Ctrl+Alt+P"], ms: 3200 });
    return { ok: true, idx };
  }
  async function hotkeyApply() {
    const b = await getBatch();
    return b ? batchApply() : doShortcutFill();
  }

  async function getClipboardViaBackground() {
    try {
      const r = await chrome.runtime.sendMessage({ type: "KALA_GET_CLIPBOARD" });
      if (r && r.ok) return { ok: true, text: r.text || "" };
      return { ok: false, error: (r && r.error) || "نامشخص" };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  // چسباندن مخفی با ژست کاربر — روی http داخلی هم کار می‌کند
  function ensureHiddenCatcher() {
    let c = document.getElementById("kala-filler-catcher");
    if (!c) {
      c = document.createElement("textarea");
      c.id = "kala-filler-catcher";
      c.setAttribute("aria-hidden", "true");
      c.style.cssText = "position:fixed;top:0;left:0;width:2px;height:2px;opacity:0.01;border:none;padding:0;z-index:999998;";
      document.body.appendChild(c);
    }
    return c;
  }
  async function pasteViaExecCommand() {
    try {
      const c = ensureHiddenCatcher();
      c.value = "";
      c.focus();
      c.select();
      const ok = document.execCommand("paste");
      await new Promise(r => setTimeout(r, 200));
      const v = c.value || "";
      try { c.blur(); } catch (e) {}
      if (ok && v.trim()) return { ok: true, text: v };
      return { ok: false };
    } catch (e) {
      return { ok: false, error: String((e && e.message) || e) };
    }
  }

  async function doShortcutFill() {
    // روش اول: چسباندن مخفی با ژست کاربر (مطمئن‌ترین روی این سایت)
    let r = await pasteViaExecCommand();
    // روش دوم: خواندن امن از پس‌زمینه افزونه
    if (!r.ok) r = await getClipboardViaBackground();
    // روش سوم: کلیپ‌بورد خود صفحه
    if (!r.ok) {
      try {
        const t = await navigator.clipboard.readText();
        r = { ok: true, text: t || "" };
      } catch (e) { r = { ok: false }; }
    }
    if (!r.ok) {
      showToast("کلیپ‌بورد خوانده نشد؛ در کادر باز شده یک بار Ctrl+V بزنید.", "warn", 6000);
      showFallback();
      return { ok: false };
    }
    if (!(r.text || "").trim()) {
      showToast("کلیپ‌بورد خالی است. اول در اکسل ردیف را کپی کنید (Ctrl+C).", "err");
      return { ok: false };
    }
    return await runFillWithText(r.text || "");
  }

  // پیام‌ها: فقط برای میانبر ثبت‌شده در background (در صورت وجود)
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    (async () => {
      try {
        if (msg.type === "KALA_FILL_TEXT") sendResponse(await runFillWithText(msg.text || ""));
        else if (msg.type === "KALA_FILL_CLIPBOARD") sendResponse(await doShortcutFill());
        else if (msg.type === "KALA_BATCH_APPLY") sendResponse(await batchApply());
        else if (msg.type === "KALA_HOTKEY_APPLY") sendResponse(await hotkeyApply());
      } catch (e) { try { sendResponse({ ok: false, error: String(e) }); } catch (e2) {} }
    })();
    return true;
  });

  // میانبرها داخل خود صفحه: P = اعمال | N = رد شدن به کالای بعدی | B = برگشت به کالای قبلی
  document.addEventListener("keydown", (e) => {
    try {
      if (!(e.ctrlKey && e.altKey && !e.shiftKey && !e.metaKey)) return;
      if (!isTargetPage()) return;
      const k = e.code === "KeyP" || /^p$/i.test(e.key) ? "P" : e.code === "KeyN" || /^n$/i.test(e.key) ? "N" : e.code === "KeyB" || /^b$/i.test(e.key) ? "B" : "";
      if (!k) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.repeat) return;
      if (k === "P") hotkeyApply(); else if (k === "N") batchMove(1); else batchMove(-1);
    } catch (err) {}
  }, true);

  // ---- فقط وقتی لازم شد: کادر موقت چسباندن (اگر مرورگر اجازه خواندن کلیپ‌بورد نداد) ----
  const FONT_CSS = "https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/Vazirmatn-font-face.css";
  function ensureStyle() {
    if (document.getElementById("kala-filler-style")) return;
    try {
      const link = document.createElement("link");
      link.id = "kala-filler-font"; link.rel = "stylesheet"; link.href = FONT_CSS;
      (document.head || document.documentElement).appendChild(link);
    } catch (e) {}
    const st = document.createElement("style");
    st.id = "kala-filler-style";
    st.textContent = kalaFallbackCss();
    (document.head || document.documentElement).appendChild(st);
  }

  function showFallback() {
    try {
      ensureStyle();
      let box = document.getElementById("kala-filler-fallback");
      if (box) { box.focus(); return; }
      box = document.createElement("textarea");
      box.id = "kala-filler-fallback";
      box.placeholder = "اینجا یک بار Ctrl+V بزنید (Esc برای بستن)";
      const close = () => { try { box.remove(); } catch (e) {} };
      box.addEventListener("paste", () => setTimeout(() => { const v = box.value; close(); runFillWithText(v); }, 60));
      box.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
      box.addEventListener("blur", () => setTimeout(close, 250));
      document.body.appendChild(box);
      box.focus();
    } catch (e) {}
  }

  // ================= اعلان بالای صفحه (موفقیت / خطا / توجه) =================
  const SUCCESS_TITLE = "اطلاعات کالا اعمال شد";
  const FIELD_LABELS = {
    irc: "IRC",
    k_name: "نام کالا", namesummary: "نام در فاکتور", gtin: "GTIN", pcsperpack: "تعداد در بسته", pcsperbox: "تعداد در کارتن",
    taxgovpuid: "شناسه مودیان", taxgovpname: "عنوان مودیان", accountinginfo_buyprice: "قیمت خرید", accountinginfo_saleprice: "قیمت فروش",
    accountinginfo_enduserprice: "قیمت مصرف‌کننده", accountinginfo_providerpaymentdeadline: "مهلت بازپرداخت به تامین‌کننده",
    accountinginfo_duelen: "مدت بازپرداخت مشتری", providermainaccount_id: "تامین‌کننده", itemgroup1_id: "گروه کالایی",
    accountinginfo_vat: "نوع مالیات", accountinginfo_giftvat: "مالیات جایزه", purchasetype_id: "نوع خرید", supplytype_id: "نحوه تامین",
    sendtoifda: "ارسال برای غذا-دارو", dosageform: "شکل دارویی"
  };
  const NOTIFY_THEME = {
    ok:   { c: "var(--ok)",     soft: "color-mix(in srgb, var(--ok) 14%, transparent)",     glow: "" },
    err:  { c: "var(--err)",    soft: "color-mix(in srgb, var(--err) 13%, transparent)",    glow: "" },
    warn: { c: "var(--warn)",   soft: "color-mix(in srgb, var(--warn) 14%, transparent)",   glow: "" },
    info: { c: "var(--accent)", soft: "color-mix(in srgb, var(--accent) 14%, transparent)", glow: "" }
  };
  const NOTIFY_MARK = {
    ok:   { d: "M5.5 12.5 L10 17 L18.5 7.5", len: 20 },
    err:  { d: "M7 7 L17 17 M17 7 L7 17", len: 15 },
    warn: { d: "M12 7 L12 13.5 M12 17 L12 17.01", len: 8 },
    info: { d: "M12 11 L12 17 M12 7.5 L12 7.51", len: 8 }
  };
  const SVG_NS = "http://www.w3.org/2000/svg";
  function svgEl(tag, attrs) { const e = document.createElementNS(SVG_NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
  function lineIcon(paths) {
    const s = svgEl("svg", { viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", "stroke-width": "1.9", "stroke-linecap": "round", "stroke-linejoin": "round" });
    paths.forEach(d => s.appendChild(svgEl("path", { d })));
    return s;
  }
  const IC_TAG = ["M3.5 12.2V4.8a1.3 1.3 0 0 1 1.3-1.3h7.4a1.3 1.3 0 0 1 .9.4l7.6 7.6a1.3 1.3 0 0 1 0 1.8l-6.6 6.6a1.3 1.3 0 0 1-1.8 0l-7.6-7.6a1.3 1.3 0 0 1-.9-.9z", "M8 8v.01"];
  const IC_COPY = ["M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1z", "M16 9V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"];
  const IC_OK = ["M5 12.5l4.5 4.5L19 7.5"];
  const IC_X = ["M6 6l12 12M18 6L6 18"];

  const FONT_STACK = "\"Vazirmatn\",\"Segoe UI\",Tahoma,sans-serif";
  const GLASS = "background:rgba(17,22,34,.94);-webkit-backdrop-filter:blur(18px) saturate(1.4);backdrop-filter:blur(18px) saturate(1.4);border:1px solid rgba(255,255,255,.09);box-shadow:0 20px 48px -14px rgba(8,12,24,.6),0 2px 8px rgba(8,12,24,.25);";

  const NOTIFY_CSS = `/* ======= توکن‌ها (رنگ تاکیدی و فونت از خود سایت تزریق می‌شود) ======= */
:host { all: initial; }
:host {
  --ok: #2e7d32; --warn: #b26a00; --err: #d32f2f;
  --bg: #ffffff; --bg2: #f5f6f8; --line: #e1e4ea; --line2: #cfd4dd;
  --ink: #1d2330; --ink2: #586174; --ink3: #8b94a5;
  --hover: rgba(15,23,42,.05);
  --shadow: 0 8px 28px rgba(15,23,42,.18), 0 1px 3px rgba(15,23,42,.10);
  --scrim: rgba(15,23,42,.42);
  --ease: cubic-bezier(.2,.8,.2,1);
  --accent: #1976d2; --on-accent: #fff;
  --font: "Vazirmatn","Segoe UI",Tahoma,sans-serif;
  --accent-soft: color-mix(in srgb, var(--accent) 11%, transparent);
  --accent-line: color-mix(in srgb, var(--accent) 45%, transparent);
}
:host([data-dark]) {
  --ok: #66bb6a; --warn: #ffb74d; --err: #ef6f6c;
  --bg: #1f232b; --bg2: #272c35; --line: #363c48; --line2: #464d5c;
  --ink: #e8ebf2; --ink2: #aab2c2; --ink3: #7c8596;
  --hover: rgba(255,255,255,.07);
  --shadow: 0 10px 30px rgba(0,0,0,.55), 0 1px 3px rgba(0,0,0,.4);
  --scrim: rgba(0,0,0,.6);
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
.kroot { direction: rtl; text-align: start; font-family: var(--font); font-size: 13px; line-height: 1.6; color: var(--ink); -webkit-font-smoothing: antialiased; }
button, input, select, textarea { font-family: inherit; font-size: inherit; color: inherit; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.ico { width: 18px; height: 18px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.grow { flex: 1; }
.muted { color: var(--ink3); }
.num { direction: ltr; unicode-bidi: isolate; display: inline-block; font-variant-numeric: tabular-nums; white-space: nowrap; }
kbd { direction: ltr; display: inline-block; padding: 0 6px; margin: 0 2px; border: 1px solid var(--line2); border-bottom-width: 2px; border-radius: 5px; background: var(--bg2); color: var(--ink2); font: 600 10.5px/18px var(--font); }


.stage{position:fixed;bottom:0;left:0;right:0;display:flex;justify-content:center;padding:0 12px 18px;pointer-events:none}
.card{position:relative;pointer-events:auto;cursor:pointer;direction:rtl;overflow:hidden;width:max-content;min-width:244px;max-width:min(372px,92vw);
  display:flex;align-items:flex-start;gap:10px;padding:9px 13px 11px 12px;border-radius:14px;background:var(--accent);color:var(--on-accent);
  border:0;box-shadow:0 14px 34px -10px color-mix(in srgb,var(--accent) 70%,transparent),0 2px 8px rgba(8,12,24,.2);font-family:var(--font);font-size:12.5px;line-height:1.55;animation:enter .32s var(--ease) both}
.card.leave{animation:leave .2s ease-in forwards}
.ico{flex:none;width:26px;height:26px;margin-top:1px;border-radius:50%;display:grid;place-items:center;background:color-mix(in srgb,var(--on-accent) 18%,transparent);color:var(--on-accent)}
.ico svg{width:15px;height:15px;display:block}
.mark{fill:none;stroke:var(--on-accent);stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:var(--len);stroke-dashoffset:var(--len);animation:draw .36s .14s var(--ease) forwards}
.body{min-width:0;flex:1}
.title{display:flex;align-items:center;min-height:28px;font-size:13px;font-weight:700;line-height:1.5}
.items{list-style:none;margin:0 0 1px;padding:0}
.items li{position:relative;padding-right:10px;font-size:11.5px;line-height:1.7;color:color-mix(in srgb,var(--on-accent) 86%,transparent);opacity:0;animation:up .3s var(--ease) forwards;animation-delay:calc(.12s + var(--k,0)*50ms)}
.items li::before{content:"";position:absolute;right:1px;top:.85em;width:3px;height:3px;border-radius:50%;background:currentColor;opacity:.7}
.meta{display:flex;align-items:center;gap:9px;margin-top:5px;padding-top:8px;border-top:1px solid var(--line);font-size:11.5px;opacity:0;animation:up .3s .18s var(--ease) forwards}
.meta b{flex:none;color:var(--accent);font-weight:700;font-variant-numeric:tabular-nums}
.trk{flex:none;width:54px;height:4px;border-radius:2px;background:color-mix(in srgb,var(--accent) 14%,transparent);overflow:hidden}
.trk i{display:block;height:100%;width:0;border-radius:2px;background:var(--accent);animation:fillw .8s .25s var(--ease) forwards}
.nx{min-width:0;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--ink3)}
.attn{margin:7px 0 1px;padding:6px 9px;border-radius:8px;background:color-mix(in srgb,var(--on-accent) 13%,transparent);border:1px solid color-mix(in srgb,var(--on-accent) 22%,transparent);opacity:0;animation:up .3s .2s var(--ease) forwards}
.attn b{display:block;margin-bottom:1px;font-size:11.5px;font-weight:700;color:var(--on-accent)}
.attn ul{list-style:none;margin:0;padding:0}
.attn li{position:relative;padding-right:10px;font-size:11.5px;line-height:1.7;color:var(--on-accent)}
.attn li::before{content:"";position:absolute;right:1px;top:.85em;width:3px;height:3px;border-radius:50%;background:currentColor}
.bar{position:absolute;left:0;right:0;bottom:0;height:2px}
.bar i{display:block;height:100%;background:var(--on-accent);opacity:.35;transform-origin:right center;animation:shrink var(--dur) linear .3s forwards}
.card:hover .bar i{animation-play-state:paused}
@keyframes enter{from{transform:translateY(22px) scale(.98);opacity:0}to{transform:none;opacity:1}}
@keyframes leave{to{transform:translateY(16px) scale(.98);opacity:0}}
@keyframes draw{to{stroke-dashoffset:0}}
@keyframes up{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:none}}
@keyframes fillw{to{width:var(--w,0%)}}
@keyframes shrink{to{transform:scaleX(0)}}
@media (prefers-reduced-motion:reduce){.card,.mark,.items li,.attn,.meta{animation:none!important}.mark{stroke-dashoffset:0}.items li,.attn,.meta{opacity:1}.trk i{animation:none;width:var(--w,0%)}}
`;

  let _nHost = null;
  function closeNotify(immediate) {
    const h = _nHost; _nHost = null;
    if (!h) return;
    try {
      if (immediate) { h.remove(); return; }
      const card = h.shadowRoot && h.shadowRoot.querySelector(".card");
      if (!card) { h.remove(); return; }
      card.classList.add("leave");
      setTimeout(() => { try { h.remove(); } catch (e) {} }, 360);
    } catch (e) { try { h.remove(); } catch (e2) {} }
  }

  // o = { type: "ok"|"err"|"warn"|"info", title, items: [..], notes: [..], ms }
  function notify(o) {
    try {
      ensureStyle();
      closeNotify(true);
      const type = NOTIFY_THEME[o.type] ? o.type : "ok";
      const th = NOTIFY_THEME[type];
      const notes = (o.notes || []).filter(Boolean);
      const items = (o.items || []).filter(Boolean);
      const ms = o.ms || (type === "ok" ? (notes.length ? 9000 : 3800) : type === "info" ? 3800 : 10000);

      const host = document.createElement("div");
      host.id = "kala-filler-notify";
      host.style.cssText = "all:initial;position:fixed;bottom:0;left:0;right:0;height:0;z-index:2147483647;";
      const root = host.attachShadow({ mode: "open" }); kalaApplyTheme(host);
      const style = document.createElement("style"); style.textContent = NOTIFY_CSS; root.appendChild(style);
      const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

      const stage = mk("div", "stage"); root.appendChild(stage);
      const card = mk("div", "card " + type);
      card.setAttribute("role", type === "ok" || type === "info" ? "status" : "alert");
      card.style.setProperty("--c", th.c); card.style.setProperty("--soft", th.soft); card.style.setProperty("--glow", th.glow);
      card.style.setProperty("--dur", ms + "ms");
      stage.appendChild(card);

      const ico = mk("div", "ico"); card.appendChild(ico);
      const svg = svgEl("svg", { viewBox: "0 0 24 24" });
      const mark = svgEl("path", { class: "mark", d: NOTIFY_MARK[type].d });
      mark.style.setProperty("--len", String(NOTIFY_MARK[type].len));
      svg.appendChild(mark); ico.appendChild(svg);

      const body = mk("div", "body"); card.appendChild(body);
      body.appendChild(mk("div", "title", o.title || SUCCESS_TITLE));
      if (items.length) {
        const ul = mk("ul", "items");
        items.forEach((t, i) => { const li = mk("li", "", t); li.style.setProperty("--k", String(i)); ul.appendChild(li); });
        body.appendChild(ul);
      }
      if (notes.length) {
        const box = mk("div", "attn"); box.appendChild(mk("b", "", "نیاز به بررسی"));
        const ul = mk("ul"); notes.forEach(t => ul.appendChild(mk("li", "", t))); box.appendChild(ul); body.appendChild(box);
      }
      const bar = mk("div", "bar"); bar.appendChild(mk("i")); card.appendChild(bar);

      (document.body || document.documentElement).appendChild(host);
      _nHost = host;

      let done = false;
      const finish = () => { if (done) return; done = true; if (_nHost === host) closeNotify(false); };
      bar.firstChild.addEventListener("animationend", finish);
      card.addEventListener("click", finish);
    } catch (e) {}
  }

  // ================= یادآوری لیست قیمت (زیر دکمه‌ی برنامه) =================
  const PRICE_CSS = `/* ======= توکن‌ها (رنگ تاکیدی و فونت از خود سایت تزریق می‌شود) ======= */
:host { all: initial; }
:host {
  --ok: #2e7d32; --warn: #b26a00; --err: #d32f2f;
  --bg: #ffffff; --bg2: #f5f6f8; --line: #e1e4ea; --line2: #cfd4dd;
  --ink: #1d2330; --ink2: #586174; --ink3: #8b94a5;
  --hover: rgba(15,23,42,.05);
  --shadow: 0 8px 28px rgba(15,23,42,.18), 0 1px 3px rgba(15,23,42,.10);
  --scrim: rgba(15,23,42,.42);
  --ease: cubic-bezier(.2,.8,.2,1);
  --accent: #1976d2; --on-accent: #fff;
  --font: "Vazirmatn","Segoe UI",Tahoma,sans-serif;
  --accent-soft: color-mix(in srgb, var(--accent) 11%, transparent);
  --accent-line: color-mix(in srgb, var(--accent) 45%, transparent);
}
:host([data-dark]) {
  --ok: #66bb6a; --warn: #ffb74d; --err: #ef6f6c;
  --bg: #1f232b; --bg2: #272c35; --line: #363c48; --line2: #464d5c;
  --ink: #e8ebf2; --ink2: #aab2c2; --ink3: #7c8596;
  --hover: rgba(255,255,255,.07);
  --shadow: 0 10px 30px rgba(0,0,0,.55), 0 1px 3px rgba(0,0,0,.4);
  --scrim: rgba(0,0,0,.6);
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
.kroot { direction: rtl; text-align: start; font-family: var(--font); font-size: 13px; line-height: 1.6; color: var(--ink); -webkit-font-smoothing: antialiased; }
button, input, select, textarea { font-family: inherit; font-size: inherit; color: inherit; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.ico { width: 18px; height: 18px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.grow { flex: 1; }
.muted { color: var(--ink3); }
.num { direction: ltr; unicode-bidi: isolate; display: inline-block; font-variant-numeric: tabular-nums; white-space: nowrap; }
kbd { direction: ltr; display: inline-block; padding: 0 6px; margin: 0 2px; border: 1px solid var(--line2); border-bottom-width: 2px; border-radius: 5px; background: var(--bg2); color: var(--ink2); font: 600 10.5px/18px var(--font); }


.bar{position:relative;direction:rtl;width:max-content;min-width:232px;max-width:min(300px,92vw);padding:9px 10px 14px;border-radius:12px;
  background:var(--bg);color:var(--ink);border:1px solid var(--line);box-shadow:var(--shadow);font-family:var(--font);font-size:12px;line-height:1.5;animation:slideIn .4s var(--ease) both}
.bar::before{content:"";position:absolute;top:-5px;left:var(--caret,24px);width:9px;height:9px;background:var(--bg);border-left:1px solid var(--line);border-top:1px solid var(--line);transform:rotate(45deg)}
.bar.leave{animation:slideOut .24s ease-in forwards}
.hd{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:7px}
.t{font-size:11.5px;font-weight:600;color:var(--ink3);white-space:nowrap}
.x{flex:none;display:grid;place-items:center;border:0;background:transparent;color:var(--ink3);cursor:pointer;width:22px;height:22px;margin:-3px -3px -3px 0;border-radius:50%;transition:background .15s,color .15s}
.x svg{width:13px;height:13px;display:block}
.x:hover{background:var(--hover);color:var(--ink)}
.row{display:flex;align-items:center;gap:8px}
.price{flex:1;direction:ltr;min-width:0;padding:5px 10px;border-radius:8px;text-align:center;font-weight:700;font-size:15px;line-height:1.4;font-variant-numeric:tabular-nums;
  background:color-mix(in srgb,var(--accent) 8%,transparent);border:1px solid color-mix(in srgb,var(--accent) 22%,transparent)}
.copy{flex:none;display:inline-flex;align-items:center;gap:5px;border:0;border-radius:8px;padding:0 11px;height:32px;font:600 12px var(--font);cursor:pointer;
  background:var(--accent);color:var(--on-accent);transition:filter .15s,transform .1s,background .2s}
.copy svg{width:14px;height:14px;display:block}
.copy:hover{filter:brightness(1.15)}
.copy:active{transform:scale(.96)}
.copy.done{background:var(--ok);color:#fff}
.cd{position:absolute;left:10px;right:10px;bottom:5px;height:3px;border-radius:2px;overflow:hidden;background:color-mix(in srgb,var(--accent) 12%,transparent)}
.cd i{display:block;height:100%;border-radius:2px;background:var(--accent);opacity:.7;transform-origin:right center;animation:shrink 10s linear .4s forwards}
.bar:hover .cd i{animation-play-state:paused}
@keyframes slideIn{from{opacity:0;transform:translateX(-44px)}to{opacity:1;transform:none}}
@keyframes slideOut{to{opacity:0;transform:translateX(-44px)}}
@keyframes shrink{to{transform:scaleX(0)}}
@media (prefers-reduced-motion:reduce){.bar{animation:none!important}}
`;
  let _pHost = null;
  function closePriceBar(immediate) {
    const h = _pHost; _pHost = null;
    if (!h) return;
    try {
      if (immediate) { h.remove(); return; }
      const bar = h.shadowRoot && h.shadowRoot.querySelector(".bar");
      if (bar) { bar.classList.add("leave"); setTimeout(() => { try { h.remove(); } catch (e) {} }, 380); } else h.remove();
    } catch (e) { try { h.remove(); } catch (e2) {} }
  }
  function copyText(text) {
    const legacy = () => {
      try {
        const ta = document.createElement("textarea");
        ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;width:2px;height:2px;opacity:0;";
        document.body.appendChild(ta); ta.focus(); ta.select();
        const ok = document.execCommand("copy"); ta.remove(); return ok;
      } catch (e) { return false; }
    };
    return new Promise(resolve => {
      if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(() => resolve(true), () => resolve(legacy()));
      else resolve(legacy());
    });
  }
  // قیمت اول (قیمت خرید) را برای افزودن به لیست قیمت یادآوری می‌کند؛ دکمه‌ی کپی عدد خام (بدون ویرگول) را کپی می‌کند
  function showPriceBar(o) {
    try {
      const raw = String(o && o.price || "").replace(/\D/g, "");
      if (!raw) { closePriceBar(true); return; }
      ensureStyle();
      closePriceBar(true);
      const host = document.createElement("div");
      host.id = "kala-filler-pricebar";
      host.style.cssText = "all:initial;position:fixed;top:64px;left:16px;display:block;width:max-content;z-index:2147483646;";
      const root = host.attachShadow({ mode: "open" }); kalaApplyTheme(host);
      const st = document.createElement("style"); st.textContent = PRICE_CSS; root.appendChild(st);
      const mk = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
      const bar = mk("div", "bar"); bar.setAttribute("role", "status"); root.appendChild(bar);
      const hd = mk("div", "hd"); bar.appendChild(hd);
      hd.appendChild(mk("div", "t", "یادآوری لیست قیمت"));
      const x = mk("button", "x"); x.type = "button"; x.setAttribute("aria-label", "بستن"); x.appendChild(lineIcon(IC_X)); hd.appendChild(x);
      const row = mk("div", "row"); bar.appendChild(row);
      const num = mk("div", "price", "0"); row.appendChild(num);
      const copy = mk("button", "copy"); copy.type = "button"; row.appendChild(copy);
      const cd = mk("div", "cd"); cd.appendChild(mk("i")); bar.appendChild(cd);
      const setCopy = (iconPaths, label) => { copy.textContent = ""; copy.appendChild(lineIcon(iconPaths)); copy.appendChild(mk("span", "", label)); };
      setCopy(IC_COPY, "کپی");
      const target = parseInt(raw, 10);
      const t0 = performance.now() + 420, dur = 800;
      const tick = (t) => {
        if (!host.isConnected) return;
        const k = Math.min(1, Math.max(0, (t - t0) / dur));
        num.textContent = Math.round(target * (1 - Math.pow(1 - k, 3))).toLocaleString("en-US");
        if (k < 1) requestAnimationFrame(tick); else num.textContent = target.toLocaleString("en-US");
      };
      requestAnimationFrame(tick);

      let timer = null;
      copy.addEventListener("click", async (e) => {
        e.stopPropagation();
        const ok = await copyText(raw);
        copy.classList.remove("done"); void copy.offsetWidth;
        if (ok) { setCopy(IC_OK, "کپی شد"); copy.classList.add("done"); } else setCopy(IC_COPY, "کپی نشد");
        clearTimeout(timer);
        timer = setTimeout(() => { setCopy(IC_COPY, "کپی"); copy.classList.remove("done"); }, 1800);
      });
      x.addEventListener("click", (e) => { e.stopPropagation(); if (_pHost === host) closePriceBar(false); });
      cd.firstChild.addEventListener("animationend", () => { if (_pHost === host) closePriceBar(false); });
      (document.body || document.documentElement).appendChild(host);
      _pHost = host;
      // زیر دکمه‌ی برنامه روی نوار سایت قرار می‌گیرد
      try {
        const btn = document.getElementById(BTN_ID), w = bar.offsetWidth || 240;
        if (btn) {
          const r = btn.getBoundingClientRect(), cx = r.left + r.width / 2;
          const left = Math.max(8, Math.min(cx - w / 2, window.innerWidth - w - 8));
          host.style.top = Math.round(r.bottom + 9) + "px"; host.style.left = Math.round(left) + "px";
          bar.style.setProperty("--caret", Math.max(12, Math.min(w - 24, cx - left - 4)) + "px");
        }
      } catch (e) {}
    } catch (e) {}
  }

  // سازگاری با فراخوانی‌های قدیمی
  function showToast(text, kind) {
    if (kind === "err") notify({ type: "err", title: "مشکل پیش آمد", items: [text] });
    else if (kind === "warn") notify({ type: "warn", title: "توجه", items: [text] });
    else notify({ type: "ok", title: text });
  }

  try { console.log("[جایگذاری] نسخه 2.0.0 فعال شد"); } catch (e) {}

  window.__kalaFiller = { parseRow, fillAll, runFillWithText, getSettings, detectDosage, fillDosageForm, VERSION: "2.0.0" };
})();

  // ================= حالت مشترک (لیست، تنظیمات، ترتیب ستون‌ها) =================
  const UI_DEFAULTS = { supplier: "", itemgroup: "", duelen: "", vat: true, giftvat: false, foodDrug: false };
  const state = { batch: null, settings: Object.assign({}, UI_DEFAULTS), colmap: null, custom: [] };
  const subscribers = [];
  const onState = (fn) => subscribers.push(fn);
  const fireState = () => subscribers.forEach((fn) => { try { fn(); } catch (e) { console.error("[kala]", e); } });
  const validBatch = (b) => (b && Array.isArray(b.items) && b.items.length ? b : null);
  const validCol = (c) => (c && Array.isArray(c.map) ? c : null);
  async function loadState() {
    try {
      const r = await chrome.storage.local.get(["batch", "settings", "customSuppliers"]);
      state.batch = validBatch(r.batch);
      state.settings = Object.assign({}, UI_DEFAULTS, r.settings || {});
      state.custom = Array.isArray(r.customSuppliers) ? r.customSuppliers : [];
    } catch (e) {}
    fireState();
  }
  chrome.storage.onChanged.addListener((ch) => {
    if (ch.batch) state.batch = validBatch(ch.batch.newValue);
    if (ch.settings) state.settings = Object.assign({}, UI_DEFAULTS, ch.settings.newValue || {});
    if (ch.customSuppliers) state.custom = Array.isArray(ch.customSuppliers.newValue) ? ch.customSuppliers.newValue : [];
    fireState();
  });
  const saveBatch = async () => { try { await chrome.storage.local.set({ batch: state.batch }); } catch (e) {} };
  async function setIdx(i) {
    if (!state.batch) return;
    state.batch.idx = Math.max(0, Math.min(state.batch.items.length, i));
    fireState(); await saveBatch();
  }
  // جابه‌جایی بین «فقط هایلایت‌شده‌ها» و «همه‌ی ردیف‌ها»؛ جای فعلی بر اساس شماره‌ی ردیف اکسل حفظ می‌شود
  async function setMode(mode) {
    const b = state.batch;
    if (!b || !b.all || b.mode === mode) return;
    const lastRow = b.idx > 0 && b.items[b.idx - 1] ? b.items[b.idx - 1].row : 0;
    const src = mode === "hl" ? b.all.filter((i) => i.hl) : b.all;
    const items = src.map((it, i) => Object.assign({}, it, { n: i + 1 }));
    let idx = items.findIndex((it) => it.row > lastRow); if (idx < 0) idx = items.length;
    state.batch = Object.assign({}, b, { mode, items, idx });
    fireState(); await saveBatch();
  }
  const sendToPage = (m) => chrome.tabs.sendMessage(1, m);

  async function importFile(file) {
    if (!file) return { ok: false, error: "فایلی انتخاب نشد." };
    let res;
    try { res = await KalaXlsx.readFile(await file.arrayBuffer(), file.name); }
    catch (e) { res = { ok: false, error: (e && e.message) || String(e) }; }
    if (!res.ok) return { ok: false, error: res.error };
    if (!res.items.length) return { ok: false, error: "هیچ ردیف کالایی در فایل پیدا نشد." };
    const hlInfo = res.highlight || { count: 0, total: res.items.length, zebra: false };
    const useHl = hlInfo.count > 0 && hlInfo.count < hlInfo.total && !hlInfo.zebra;
    const hasMix = hlInfo.count > 0 && hlInfo.count < hlInfo.total;
    const active = (useHl ? res.items.filter((i) => i.hl) : res.items).map((it, i) => Object.assign({}, it, { n: i + 1 }));
    const batch = { name: file.name, sheet: res.sheet, at: Date.now(), idx: 0, items: active, skipped: res.skipped };
    if (hasMix) { batch.all = res.items; batch.mode = useHl ? "hl" : "all"; batch.hl = { count: hlInfo.count, total: hlInfo.total }; }
    try { await chrome.storage.local.set({ batch }); }
    catch (e) { return { ok: false, error: "ذخیره نشد؛ حافظه‌ی مرورگر برای این سایت پر است." }; }
    const LAB = { foodDrug: "غذا-دارو", vat: "ارزش افزوده", irc: "IRC", duelen: "مدت بازپرداخت" };
    const inf = (res.inferred || []).map((k) => KalaShared.FIELD_FA[k] || LAB[k]).filter(Boolean);
    const notes = [];
    if (useHl) notes.push("فقط " + faN(hlInfo.count) + " ردیف هایلایت‌شده از " + faN(hlInfo.total) + " ردیف انتخاب شد.");
    else if (hlInfo.zebra) notes.push("رنگ ردیف‌ها یک‌درمیان بود (راه‌راه)؛ هایلایت حساب نشد و همه‌ی ردیف‌ها بارگذاری شد.");
    else if (!hlInfo.count) notes.push("ردیف هایلایت‌شده‌ای پیدا نشد؛ همه‌ی ردیف‌ها بارگذاری شد.");
    if (inf.length >= 5) notes.push("فایل عنوان ستون نداشت؛ ستون‌ها از روی محتوا تشخیص داده شد.");
    else if (inf.length) notes.push("ستون‌های «" + inf.join("»، «") + "» از روی محتوا تشخیص داده شد.");
    return { ok: true, count: active.length, name: file.name, note: notes.join(" ") };
  }

  // ================= ابزارهای رابط =================
  const faN = (n) => String(n).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[d]);
  const money = (v) => (v ? Number(v).toLocaleString("en-US") : "—");
  const digitsOf = (s) => KalaShared.faToEn(s).replace(/\D/g, "");
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const ICONS = {
    logo: '<path d="M11.0287 2.53961C11.6327 2.20402 12.3672 2.20402 12.9713 2.5396L20.4856 6.71425C20.8031 6.89062 21 7.22524 21 7.5884V15.8232C21 16.5495 20.6062 17.2188 19.9713 17.5715L12.9713 21.4604C12.3672 21.796 11.6327 21.796 11.0287 21.4604L4.02871 17.5715C3.39378 17.2188 3 16.5495 3 15.8232V7.5884C3 7.22524 3.19689 6.89062 3.51436 6.71425L11.0287 2.53961Z"/><path d="M7.5 4.5L16.5 9.5V13"/><path d="M6 12.3281L9 14"/><path d="M3 7L12 12M12 12L21 7M12 12V21.5"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
    file: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    alert: '<path d="M12 8.5v4.5M12 16.5v.01"/><path d="M10.3 3.9L2.6 17.5A2 2 0 0 0 4.3 20.5h15.4a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 7.5v.01"/>',
    xc: '<circle cx="12" cy="12" r="9"/><path d="M9 9l6 6M15 9l-6 6"/>',
    prev: '<path d="M9 6l6 6-6 6"/>',
    next: '<path d="M15 6l-6 6 6 6"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4.5h6V7"/><path d="M6.5 7l1 12.5h9l1-12.5"/>',
    table: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 10h17M9.5 10v9"/>',
    target: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    chevd: '<path d="M6 9l6 6 6-6"/>'
  };
  const icSvg = (n) => '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + ICONS[n] + "</svg>";
  const icon = (n) => { const t = document.createElement("template"); t.innerHTML = icSvg(n); return t.content.firstChild; };
  function alertBox(kind, text) {
    const a = h("div", "alert " + kind);
    a.appendChild(icon(kind === "ok" ? "check" : kind === "info" ? "info" : kind === "err" ? "xc" : "alert"));
    a.appendChild(h("span", "", text));
    return a;
  }
  // تغییر اندازه‌ی نرم کادر: ارتفاع قبل و بعد از تغییر را می‌سنجد و بین آن‌ها انیمیشن می‌دهد
  function makeSmooth(el) {
    let anim = null;
    const reduce = () => { try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { return false; } };
    return function run(fn) {
      if (!el || !el.animate || reduce() || !el.getClientRects().length) { fn(); return; }
      const before = el.getBoundingClientRect().height;
      if (anim) { try { anim.cancel(); } catch (e) {} anim = null; }
      fn();
      const after = el.getBoundingClientRect().height;
      if (Math.abs(after - before) < 2) { el.classList.remove("resizing"); return; }
      el.classList.add("resizing");
      const a = el.animate([{ height: before + "px" }, { height: after + "px" }], { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" });
      anim = a;
      const fin = () => { if (anim === a) { anim = null; el.classList.remove("resizing"); } };
      a.onfinish = fin; a.oncancel = fin;
    };
  }
  // دکمه‌ی دو مرحله‌ای برای کارهای مخرب (مثل حذف لیست)
  function armedClick(btn, armedLabel, fn) {
    const label = btn.querySelector("span") ;
    const orig = label ? label.textContent : "";
    let timer = null;
    btn.addEventListener("click", () => {
      if (btn.dataset.arm) { clearTimeout(timer); delete btn.dataset.arm; if (label) label.textContent = orig; fn(); return; }
      btn.dataset.arm = "1"; if (label) label.textContent = armedLabel;
      timer = setTimeout(() => { delete btn.dataset.arm; if (label) label.textContent = orig; }, 2600);
    });
  }
  function dosageText(name) {
    try {
      const d = KalaDosage.detect(name);
      if (d.value) return d.value + (d.low ? " (حدسی)" : "");
      return d.supplement ? "مکمل — انتخاب دستی" : "انتخاب دستی";
    } catch (e) { return "—"; }
  }

  // ================= پنجره‌ی اصلی (وسط صفحه) =================
  function uiReady() { return !!kalaClean(state.settings, state.custom).supplier; }

  const PANEL_HTML = `
<div class="scrim" id="pscrim">
<div class="kroot pop" role="dialog" aria-modal="true" aria-label="اتوماسیون ثبت کالا">
  <div class="hd">
    <div class="ht"><h2>اتوماسیون ثبت کالا</h2><small id="sub">فایلی بارگذاری نشده</small></div>
    <button class="iconbtn" id="close" type="button" aria-label="بستن">{{ICON_X}}</button>
  </div>
  <div class="body">
    <input id="file" type="file" accept=".xlsx,.csv" hidden>
    <section class="pane on" id="pane-apply">
      <div class="setup">
        <div class="field need" id="fSup">
          <label for="supIn">نام تامین‌کننده <em class="rq">*</em></label>
          <div class="sup-stack">
            <div class="sup-view">
              <div class="combo">
                <input id="supIn" class="in" type="text" autocomplete="off" spellcheck="false" placeholder="جستجو و انتخاب…" role="combobox" aria-expanded="false" aria-controls="supList">
                <div class="ctools">
                  <button class="cbtn" id="supAdd" type="button" title="افزودن تامین‌کننده‌ی جدید" aria-label="افزودن تامین‌کننده‌ی جدید">{{ICON_PLUS}}</button>
                  <i class="csep"></i>
                  <button class="cbtn chv" id="supChev" type="button" tabindex="-1" aria-label="باز کردن فهرست تامین‌کننده‌ها">{{ICON_CHEVD}}</button>
                </div>
                <div class="combo-list" id="supList" role="listbox" hidden></div>
              </div>
            </div>
            <div class="sup-add" id="addBox">
              <input id="addIn" class="in" type="text" autocomplete="off" spellcheck="false" placeholder="نام تامین‌کننده‌ی جدید (دقیقا مطابق سایت)">
              <button class="btn primary sm" id="addOk" type="button"><span>افزودن</span></button>
              <button class="btn text sm" id="addCancel" type="button"><span>انصراف</span></button>
            </div>
          </div>
        </div>
        <div class="field" id="fGrp">
          <label for="grpIn">گروه کالایی <small class="muted">(اختیاری)</small></label>
          <div class="combo single">
            <input id="grpIn" class="in" type="text" autocomplete="off" spellcheck="false" placeholder="هیچ‌کدام (خودم در سایت وارد می‌کنم)" role="combobox" aria-expanded="false" aria-controls="grpList">
            <div class="ctools">
              <button class="cbtn chv" id="grpChev" type="button" tabindex="-1" aria-label="باز کردن فهرست گروه‌های کالایی">{{ICON_CHEVD}}</button>
            </div>
            <div class="combo-list" id="grpList" role="listbox" hidden></div>
          </div>
        </div>
      </div>
      <p class="gate" id="gateNote">برای بارگذاری فایل، ابتدا تامین‌کننده را انتخاب کنید.</p>
      <div class="stage2">
        <div id="sEmpty">
          <div class="drop" id="drop" tabindex="0" role="button" aria-label="انتخاب فایل اکسل">
            {{ICON_UPLOAD}}
            <b>فایل اکسل کالاها را اینجا رها کنید</b>
            <span>یا کلیک کنید و فایل را انتخاب کنید (xlsx یا csv)</span>
          </div>
        </div>
        <div id="sList" hidden>
          <div class="lh">
            <span class="lcount">کالای <b id="curNum">۱</b> از <span id="curOf"></span></span>
            <span class="grow"></span>
            <button class="btn text sm" id="manage" type="button"><span>جدول لیست</span></button>
            <button class="btn text sm" id="newFile" type="button"><span>فایل جدید</span></button>
            <button class="btn danger sm" id="drop-list" type="button"><span>حذف لیست</span></button>
          </div>
          <div class="seg" id="seg" data-on="all" role="group" aria-label="نمایش ردیف‌ها" hidden>
            <i class="seg-thumb"></i>
            <button type="button" data-m="hl"><span>فقط هایلایت‌شده‌ها</span><em id="segHl"></em></button>
            <button type="button" data-m="all"><span>همه‌ی ردیف‌ها</span><em id="segAll"></em></button>
          </div>
          <div id="itemBox">
            <div class="item" id="item">
              <div class="hlmark" id="hlMark" hidden><i></i><span>هایلایت‌شده در فایل اکسل</span></div>
              <div class="item-name" id="itemName"></div>
              <dl class="kv" id="kv"></dl>
              <div class="more" id="more"><button class="more-sum" id="moreBtn" type="button" aria-expanded="false">جزئیات بیشتر</button><div class="more-wrap"><div class="more-in"><dl class="kv" id="kv2"></dl></div></div></div>
              <div class="alerts" id="alerts"></div>
            </div>
            <div class="actions">
              <button class="btn outline" id="prev" type="button" title="Ctrl+Alt+B">{{ICON_PREV}}<span>قبلی</span></button>
              <button class="btn primary" id="apply" type="button" title="Ctrl+Alt+P"><span>اعمال کالا</span></button>
              <button class="btn outline" id="skip" type="button" title="Ctrl+Alt+N"><span>رد کردن</span>{{ICON_NEXT}}</button>
            </div>
          </div>
          <div class="done-box" id="doneBox" hidden>
            <span class="okc">{{ICON_CHECK}}</span>
            <b>همه‌ی کالاهای لیست اعمال شد</b>
            <div class="actions" style="width:100%">
              <button class="btn outline" id="doneBack" type="button">{{ICON_PREV}}<span>قبلی</span></button>
              <button class="btn primary" id="doneRestart" type="button">{{ICON_UNDO}}<span>از اول شروع کن</span></button>
            </div>
          </div>
        </div>
      </div>
    </section>
    <div class="status" id="status"><div class="status-in" id="statusIn"></div></div>
  </div>
</div>
</div>`;

  function buildPanel(host, api) {
    const root = host.shadowRoot;
    const $ = (id) => root.getElementById(id);
    let lastIdx = null, lastName = null, flashTimer = null;
    const smooth = makeSmooth(root.querySelector(".pop"));

    function flash(text, kind) {
      const box = $("status"), inn = $("statusIn"); clearTimeout(flashTimer);
      const collapse = () => { box.classList.remove("has"); flashTimer = setTimeout(() => { if (!box.classList.contains("has")) inn.textContent = ""; }, 450); };
      if (!text) { collapse(); return; }
      inn.textContent = ""; inn.appendChild(alertBox(kind || "info", text)); box.classList.add("has");
      flashTimer = setTimeout(collapse, 5000);
    }

    $("close").addEventListener("click", api.close);
    $("pscrim").addEventListener("pointerdown", (e) => { if (e.target === $("pscrim")) api.close(); });

    // ---- اطلاعات پایه: تامین‌کننده و گروه کالایی ----
    const supIn = $("supIn"), supList = $("supList"), fSup = $("fSup"), addIn = $("addIn"), grpIn = $("grpIn"), grpList = $("grpList");
    let activeIdx = -1, shown = [];
    const clean = () => kalaClean(state.settings, state.custom);


    async function saveSettings(patch) {
      state.settings = Object.assign({}, state.settings, patch);
      try { await chrome.storage.local.set({ settings: { supplier: state.settings.supplier || "", itemgroup: state.settings.itemgroup || "" } }); } catch (e) {}
      syncSetup(); refreshGate();
    }
    function syncSetup() {
      const c = clean();
      if (root.activeElement !== supIn) supIn.value = c.supplier;
      if (root.activeElement !== grpIn) grpIn.value = c.itemgroup || "";
      $("fSup").classList.toggle("need", !c.supplier);
    }
    function refreshGate() {
      const ok = uiReady();
      $("gateNote").hidden = ok;
      $("sEmpty").classList.toggle("lock", !ok);
      const ap = $("apply"); if (ap && state.batch) ap.disabled = !ok || ap.dataset.bad === "1";
    }

    function renderList(q) {
      const all = kalaAllSuppliers(state.custom), key = kalaNk(q || "");
      shown = key ? all.filter((x) => kalaNk(x).includes(key)) : all;
      const cur = clean().supplier, customKeys = new Set(state.custom.map(kalaNk));
      supList.textContent = "";
      if (!shown.length) supList.appendChild(h("div", "combo-empty", "موردی پیدا نشد. با دکمه‌ی + می‌توانید تامین‌کننده‌ی جدید اضافه کنید."));
      shown.forEach((name, i) => {
        const it = h("div", "opt" + (name === cur ? " sel" : "") + (i === activeIdx ? " act" : ""));
        it.setAttribute("role", "option");
        it.appendChild(h("span", "ot", name));
        if (customKeys.has(kalaNk(name))) {
          const x = h("button", "opt-x"); x.type = "button"; x.title = "حذف از لیست"; x.appendChild(icon("x"));
          x.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); removeCustom(name); });
          it.appendChild(x);
        }
        it.addEventListener("pointerdown", (e) => { e.preventDefault(); choose(name); });
        supList.appendChild(it);
      });
      supList.hidden = false; supList.parentNode.classList.add("open"); supIn.setAttribute("aria-expanded", "true");
      const a = supList.querySelector(".act"); if (a) a.scrollIntoView({ block: "nearest" });
    }
    function openList() {
      const cur = clean().supplier; activeIdx = cur ? kalaAllSuppliers(state.custom).indexOf(cur) : -1;
      renderList("");
      const s = supList.querySelector(".sel"); if (s) s.scrollIntoView({ block: "center" });
    }
    function closeList() { supList.hidden = true; supList.parentNode.classList.remove("open"); supIn.setAttribute("aria-expanded", "false"); supIn.value = clean().supplier; }
    function choose(name) { supIn.blur(); supList.hidden = true; supList.parentNode.classList.remove("open"); supIn.value = name; saveSettings({ supplier: name }); }
    async function removeCustom(name) {
      state.custom = state.custom.filter((x) => kalaNk(x) !== kalaNk(name));
      try { await chrome.storage.local.set({ customSuppliers: state.custom }); } catch (e) {}
      if (kalaNk(state.settings.supplier) === kalaNk(name)) await saveSettings({ supplier: "" });
      activeIdx = -1; renderList(supIn.value === name ? "" : supIn.value);
    }
    supIn.addEventListener("focus", () => { openList(); supIn.select(); });
    supIn.addEventListener("click", () => { if (supList.hidden) openList(); });
    supIn.addEventListener("input", () => { activeIdx = 0; renderList(supIn.value); });
    supIn.addEventListener("blur", closeList);
    supList.addEventListener("mousedown", (e) => e.preventDefault());
    supIn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault(); if (supList.hidden) { openList(); return; }
        activeIdx = Math.max(0, Math.min(shown.length - 1, activeIdx + (e.key === "ArrowDown" ? 1 : -1))); renderList(supIn.value === clean().supplier ? "" : supIn.value);
      } else if (e.key === "Enter") {
        e.preventDefault();
        const pick = shown[activeIdx] || (shown.length === 1 ? shown[0] : null); if (pick) choose(pick);
      }
    });
    // دکمه‌های داخل فیلد (+ و فلش): ماوس روی آن‌ها «انتخاب‌کننده» (دست) می‌شود و فوکوس فیلد را نمی‌گیرند
    root.querySelectorAll(".ctools").forEach((t) => t.addEventListener("mousedown", (e) => e.preventDefault()));
    $("supChev").addEventListener("click", () => {
      if (!supList.hidden) { supIn.blur(); closeList(); return; }
      supIn.focus(); if (supList.hidden) { openList(); supIn.select(); }
    });

    // ---- گروه کالایی: همان ظاهر و رفتار فهرست تامین‌کننده ----
    const GRP_ALL = [""].concat(KALA_GROUPS);
    let gAct = -1, gShown = [];
    function renderGrp(q) {
      const key = kalaNk(q || ""), cur = clean().itemgroup || "";
      gShown = key ? GRP_ALL.filter((x) => x && kalaNk(x).includes(key)) : GRP_ALL;
      grpList.textContent = "";
      if (!gShown.length) grpList.appendChild(h("div", "combo-empty", "موردی پیدا نشد."));
      gShown.forEach((name, i) => {
        const it = h("div", "opt" + (name === cur ? " sel" : "") + (i === gAct ? " act" : ""));
        it.setAttribute("role", "option");
        it.appendChild(h("span", "ot", name || "هیچ‌کدام (خودم در سایت وارد می‌کنم)"));
        it.addEventListener("pointerdown", (e) => { e.preventDefault(); chooseGrp(name); });
        grpList.appendChild(it);
      });
      grpList.hidden = false; grpList.parentNode.classList.add("open"); grpIn.setAttribute("aria-expanded", "true");
      const a = grpList.querySelector(".act"); if (a) a.scrollIntoView({ block: "nearest" });
    }
    function openGrp() {
      gAct = GRP_ALL.indexOf(clean().itemgroup || ""); renderGrp("");
      const s = grpList.querySelector(".sel"); if (s) s.scrollIntoView({ block: "center" });
    }
    function closeGrp() { grpList.hidden = true; grpList.parentNode.classList.remove("open"); grpIn.setAttribute("aria-expanded", "false"); grpIn.value = clean().itemgroup || ""; }
    function chooseGrp(name) { grpIn.blur(); grpList.hidden = true; grpList.parentNode.classList.remove("open"); grpIn.value = name; saveSettings({ itemgroup: name }); }
    grpIn.addEventListener("focus", () => { openGrp(); grpIn.select(); });
    grpIn.addEventListener("click", () => { if (grpList.hidden) openGrp(); });
    grpIn.addEventListener("input", () => { gAct = 0; renderGrp(grpIn.value); });
    grpIn.addEventListener("blur", closeGrp);
    grpList.addEventListener("mousedown", (e) => e.preventDefault());
    grpIn.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault(); if (grpList.hidden) { openGrp(); return; }
        gAct = Math.max(0, Math.min(gShown.length - 1, gAct + (e.key === "ArrowDown" ? 1 : -1))); renderGrp(grpIn.value === (clean().itemgroup || "") ? "" : grpIn.value);
      } else if (e.key === "Enter") {
        e.preventDefault();
        const pick = gShown[gAct] !== undefined ? gShown[gAct] : (gShown.length === 1 ? gShown[0] : null); if (pick !== null) chooseGrp(pick);
      }
    });
    $("grpChev").addEventListener("click", () => {
      if (!grpList.hidden) { grpIn.blur(); closeGrp(); return; }
      grpIn.focus(); if (grpList.hidden) { openGrp(); grpIn.select(); }
    });

    // ---- افزودن تامین‌کننده‌ی جدید: فیلد افزودن با لغزش نرم جای فیلد نام تامین‌کننده می‌نشیند ----
    function setAdding(on) {
      if (on) { supIn.blur(); closeList(); }
      fSup.classList.toggle("adding", on);
      if (on) setTimeout(() => { if (fSup.classList.contains("adding")) addIn.focus(); }, 140);
      else { addIn.blur(); }
    }
    $("supAdd").addEventListener("click", () => setAdding(true));
    $("addCancel").addEventListener("click", () => { setAdding(false); addIn.value = ""; });
    async function addCustom() {
      const name = addIn.value.replace(/\s+/g, " ").trim();
      if (name.length < 3) { flash("نام تامین‌کننده را کامل وارد کنید.", "warn"); return; }
      const exist = kalaPick(kalaAllSuppliers(state.custom), name);
      addIn.value = ""; setAdding(false);
      if (exist) { await saveSettings({ supplier: exist }); flash("این تامین‌کننده در لیست بود و انتخاب شد.", "info"); return; }
      state.custom = state.custom.concat([name]);
      try { await chrome.storage.local.set({ customSuppliers: state.custom }); } catch (e) {}
      await saveSettings({ supplier: name }); flash("تامین‌کننده اضافه و انتخاب شد.", "ok");
    }
    $("addOk").addEventListener("click", addCustom);
    addIn.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } });

    // ---- بارگذاری فایل و چسباندن ردیف ----
    const fileIn = $("file"), drop = $("drop");
    const needBase = () => flash("ابتدا نام تامین‌کننده را انتخاب کنید.", "warn");
    const pickFile = () => { if (!uiReady()) { needBase(); return; } fileIn.click(); };
    async function doImport(file) {
      if (!uiReady()) { needBase(); return; }
      flash("در حال خواندن فایل…", "info");
      const r = await importFile(file);
      if (!r.ok) { flash(r.error, "err"); return; }
      flash(faN(r.count) + " کالا بارگذاری شد." + (r.note ? " " + r.note : ""), "ok");
    }
    fileIn.addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; doImport(f); });
    drop.addEventListener("click", pickFile);
    drop.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pickFile(); } });
    ["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
    ["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
    drop.addEventListener("drop", (e) => doImport(e.dataTransfer.files[0]));
    $("newFile").addEventListener("click", pickFile);

    // ---- نمایش کالای فعلی ----
    function kvCell(label, value) {
      const d = h("div"); d.appendChild(h("dt", "", label));
      const dd = h("dd"); dd.appendChild(typeof value === "string" ? h("span", "", value) : value); d.appendChild(dd); return d;
    }
    const numSpan = (t) => h("span", "num", t);
    // برگرداندن ظاهر برنامه به حالت پیش‌فرض (بدون فایل)
    function resetDefault() {
      $("more").classList.remove("open"); $("moreBtn").setAttribute("aria-expanded", "false");
      ["itemName", "kv", "kv2", "alerts", "curOf"].forEach((id) => { $(id).textContent = ""; });
      $("curNum").textContent = faN(1);
      const it = $("item"); it.classList.remove("swap", "hl"); it.style.removeProperty("--hl"); $("hlMark").hidden = true;
      $("itemBox").hidden = false; $("doneBox").hidden = true; $("seg").hidden = true;
      $("apply").dataset.bad = "0"; $("apply").disabled = false;
      const body = root.querySelector(".body"); if (body) body.scrollTop = 0;
      drop.classList.remove("over");
      lastIdx = null; lastName = null;
    }
    function renderNow() {
      syncSetup(); refreshGate();
      const b = state.batch;
      $("sub").textContent = b ? b.name : "فایلی بارگذاری نشده";
      $("sEmpty").hidden = !!b; $("sList").hidden = !b;
      if (!b) { resetDefault(); return; }
      const total = b.items.length, idx = Math.max(0, Math.min(total, b.idx || 0)), done = idx >= total;
      $("itemBox").hidden = done; $("doneBox").hidden = !done;
      $("curOf").textContent = faN(total);
      const mixed = !!(b.all && b.hl);
      $("seg").hidden = !mixed;
      if (mixed) {
        $("seg").dataset.on = b.mode || "all"; $("segHl").textContent = faN(b.hl.count); $("segAll").textContent = faN(b.hl.total);
        root.querySelectorAll("#seg button").forEach((x) => { const on = x.dataset.m === (b.mode || "all"); x.classList.toggle("on", on); x.setAttribute("aria-pressed", on ? "true" : "false"); });
      }
      if (done) {
        $("curNum").textContent = faN(total);
      } else {
        const it = b.items[idx];
        $("curNum").textContent = faN(it.n);
        $("itemName").textContent = it.name;
        { const box = $("item"); box.classList.toggle("hl", !!it.hl); $("hlMark").hidden = !it.hl; }
        const kv = $("kv"); kv.textContent = "";
        kv.appendChild(kvCell("GTIN", numSpan(it.gtin || "—")));
        kv.appendChild(kvCell("بسته / کارتن", numSpan((it.pack || "—") + " / " + (it.box || "—"))));
        kv.appendChild(kvCell("شناسه مودیان", numSpan(it.taxId || "—")));
        kv.appendChild(kvCell("قیمت خرید", numSpan(money(it.buy))));
        kv.appendChild(kvCell("قیمت فروش", numSpan(money(it.sale))));
        kv.appendChild(kvCell("قیمت مصرف‌کننده", numSpan(money(it.consumer))));
        const kv2 = $("kv2"); kv2.textContent = "";
        kv2.appendChild(kvCell("ردیف در اکسل", numSpan(faN(it.row || "—"))));
        kv2.appendChild(kvCell("شکل دارویی", dosageText(it.name)));
        kv2.appendChild(kvCell("غذا-دارو", it.foodDrug === null ? "نامشخص" : it.foodDrug ? "ارسال می‌شود" : "ارسال نمی‌شود"));
        if (it.vat !== null && it.vat !== undefined) kv2.appendChild(kvCell("ارزش افزوده", it.vat ? "دارد" : "ندارد"));
        if (it.irc) kv2.appendChild(kvCell("IRC", numSpan(it.irc)));
        const al = $("alerts"); al.textContent = "";
        (it.errors || []).forEach((e) => al.appendChild(alertBox("err", e)));
        (it.warns || []).forEach((w) => al.appendChild(alertBox("warn", w)));
        const bad = !!(it.errors && it.errors.length);
        if (bad) {
          const fix = h("button", "btn text sm"); fix.type = "button"; fix.appendChild(icon("table")); fix.appendChild(h("span", "", "رفع در جدول لیست"));
          fix.addEventListener("click", api.openManager); al.appendChild(fix);
        }
        $("apply").dataset.bad = bad ? "1" : "0";
        $("apply").disabled = bad || !uiReady();
        if (lastIdx !== null && (lastIdx !== idx || lastName !== b.name)) { const box = $("item"); box.style.setProperty("--sx", (idx >= lastIdx ? 16 : -16) + "px"); box.classList.remove("swap"); void box.offsetWidth; box.classList.add("swap"); }
      }
      $("prev").disabled = idx <= 0; $("skip").disabled = done;
      lastIdx = idx; lastName = b.name;
    }
    function render(instant) { if (instant === true) renderNow(); else smooth(renderNow); }
    { const mEl = $("more"), mb = $("moreBtn"); mb.addEventListener("click", () => { const on = !mEl.classList.contains("open"); mEl.classList.toggle("open", on); mb.setAttribute("aria-expanded", on ? "true" : "false"); }); }
    $("prev").addEventListener("click", () => setIdx((state.batch.idx || 0) - 1));
    $("skip").addEventListener("click", () => setIdx((state.batch.idx || 0) + 1));
    $("doneBack").addEventListener("click", () => setIdx(state.batch.items.length - 1));
    $("doneRestart").addEventListener("click", () => setIdx(0));
    $("apply").addEventListener("click", async () => { api.close(); try { await sendToPage({ type: "KALA_BATCH_APPLY" }); } catch (e) {} });
    $("manage").addEventListener("click", api.openManager);
    root.querySelectorAll("#seg button").forEach((x) => x.addEventListener("click", () => setMode(x.dataset.m)));
    armedClick($("drop-list"), "تایید حذف؟", async () => { state.batch = null; fireState(); try { await chrome.storage.local.remove("batch"); } catch (e) {} flash("لیست حذف شد.", "ok"); });

    function consumeEsc() {
      if (!supList.hidden) { closeList(); supIn.blur(); return true; }
      if (!grpList.hidden) { closeGrp(); grpIn.blur(); return true; }
      if (fSup.classList.contains("adding")) { setAdding(false); addIn.value = ""; return true; }
      return false;
    }
    syncSetup(); renderNow();
    return { render, consumeEsc, flash, show() { render(true); flash(""); } };
  }

  // ================= پنجره‌ی مدیریت لیست =================
  const MANAGER_HTML = `
<div class="scrim" id="scrim">
  <div class="kroot dlg" role="dialog" aria-modal="true" aria-label="مدیریت لیست کالاها">
    <input id="dFileIn" type="file" accept=".xlsx,.csv" hidden>
    <div class="dh">
      <div><h2>مدیریت لیست کالاها</h2><small id="dFile">فایلی بارگذاری نشده</small></div>
      <span class="grow"></span>
      <button class="btn outline sm" id="dNew" type="button">{{ICON_UPLOAD}}<span>فایل جدید</span></button>
      <button class="btn outline sm" id="dRestart" type="button">{{ICON_UNDO}}<span>از اول</span></button>
      <button class="btn danger sm" id="dDel" type="button">{{ICON_TRASH}}<span>حذف لیست</span></button>
      <button class="iconbtn" id="dClose" type="button" aria-label="بستن">{{ICON_X}}</button>
    </div>
    <div id="dMsg" style="padding:0 16px"></div>
    <div class="dempty" id="dEmpty">
      <div class="drop" id="dDrop" tabindex="0" role="button">{{ICON_UPLOAD}}<b>فایل اکسل کالاها را اینجا رها کنید</b><span>یا کلیک کنید و فایل را انتخاب کنید (xlsx یا csv). ستون‌های اضافه، کم و جابه‌جا مشکلی ایجاد نمی‌کنند.</span></div>
    </div>
    <div id="dLoaded" hidden style="display:flex;flex-direction:column;min-height:0;flex:1">
      <div class="dbar">
        <div class="chips" id="chips">
          <button class="fchip on" type="button" data-f="all">همه<em id="cAll">۰</em></button>
          <button class="fchip" type="button" data-f="ok">آماده<em id="cOk">۰</em></button>
          <button class="fchip" type="button" data-f="warn">هشدار<em id="cWarn">۰</em></button>
          <button class="fchip" type="button" data-f="err">خطا<em id="cErr">۰</em></button>
        </div>
        <div class="dprog"><span id="dProgTxt"></span><div class="progress"><i id="dProgBar"></i></div></div>
      </div>
      <div id="banner"></div>
      <div class="tw" id="tw"><table id="tbl"></table><p class="none" id="none" hidden>موردی برای نمایش در این بخش نیست.</p></div>
      <div class="dfoot"><span><kbd>Ctrl+Alt+P</kbd> اعمال و رفتن به کالای بعدی</span><span>نشان «بعدی» = کالای بعدی</span><span>رنگ ردیف = رنگ هایلایت در فایل اکسل</span></div>
    </div>
  </div>
</div>`;

  function buildManager(host, api) {
    const root = host.shadowRoot;
    const $ = (id) => root.getElementById(id);
    let filter = "all", animateRows = false, msgTimer = null;
    const smooth = makeSmooth(root.querySelector(".dlg"));
    const FD_RE = /ارسال برای غذا دارو/;
    const statusOf = (it) => (it.errors.length ? "err" : it.warns.length ? "warn" : "ok");
    function setFood(it, val) {
      it.foodDrug = val; it.errors = it.errors.filter((e) => !FD_RE.test(e));
      if (val === null) it.errors.push("ستون «ارسال برای غذا دارو» برای این کالا خالی است.");
    }
    function msg(text, kind) {
      const m = $("dMsg"); m.textContent = ""; clearTimeout(msgTimer);
      if (!text) return;
      const a = alertBox(kind || "info", text); a.style.marginBottom = "8px"; m.appendChild(a);
      msgTimer = setTimeout(() => { m.textContent = ""; }, 6000);
    }
    async function doImport(file) {
      if (!uiReady()) { msg("ابتدا نام تامین‌کننده را در پنجره‌ی اصلی انتخاب کنید.", "warn"); return; }
      msg("در حال خواندن فایل…", "info");
      const r = await importFile(file);
      if (!r.ok) { msg(r.error, "err"); return; }
      setFilter("all"); animateRows = true;
      msg("«" + r.name + "» بارگذاری شد: " + faN(r.count) + " کالا. حالا در صفحه Ctrl+Alt+P را بزنید.", "ok");
    }
    const fileIn = $("dFileIn"), dz = $("dDrop");
    fileIn.addEventListener("change", (e) => { const f = e.target.files[0]; e.target.value = ""; doImport(f); });
    $("dNew").addEventListener("click", () => fileIn.click());
    dz.addEventListener("click", () => fileIn.click());
    dz.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileIn.click(); } });
    ["dragenter", "dragover"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.add("over"); }));
    ["dragleave", "drop"].forEach((ev) => dz.addEventListener(ev, (e) => { e.preventDefault(); dz.classList.remove("over"); }));
    dz.addEventListener("drop", (e) => doImport(e.dataTransfer.files[0]));
    $("dClose").addEventListener("click", api.close);
    $("scrim").addEventListener("pointerdown", (e) => { if (e.target === $("scrim")) api.close(); });
    $("dRestart").addEventListener("click", async () => { await setIdx(0); scrollToCurrent(); });
    armedClick($("dDel"), "تایید حذف؟", () => api.afterDelete());

    const chipBtns = Array.from(root.querySelectorAll(".fchip"));
    function setFilter(f) { filter = f; chipBtns.forEach((x) => x.classList.toggle("on", x.dataset.f === f)); }
    chipBtns.forEach((b) => b.addEventListener("click", () => { setFilter(b.dataset.f); applyFilter(); }));
    function applyFilter() {
      let shown = 0;
      root.querySelectorAll("#tbl tbody tr").forEach((tr) => { const ok = filter === "all" || tr.dataset.st === filter; tr.hidden = !ok; if (ok) shown++; });
      $("none").hidden = shown > 0;
    }
    function scrollToCurrent() {
      const cur = root.querySelector("#tbl tr.cur"), wrap = $("tw"); if (!cur) return;
      const top = cur.getBoundingClientRect().top - wrap.getBoundingClientRect().top + wrap.scrollTop - wrap.clientHeight / 2 + cur.offsetHeight / 2;
      wrap.scrollTop = Math.max(0, top);
    }
    function renderNow() {
      const b = state.batch;
      $("dEmpty").hidden = !!b; $("dLoaded").hidden = !b;
      $("dRestart").hidden = !b; $("dDel").hidden = !b;
      $("dFile").textContent = b ? b.name : "فایلی بارگذاری نشده";
      if (!b) {   // بدون فایل: همه‌چیز به حالت پیش‌فرض برگردد
        setFilter("all"); animateRows = false;
        $("tbl").textContent = ""; $("banner").textContent = ""; $("none").hidden = true;
        [["cAll"], ["cOk"], ["cWarn"], ["cErr"]].forEach(([id]) => { const e = $(id); e.textContent = faN(0); e.classList.add("z"); });
        $("dProgTxt").textContent = ""; $("dProgBar").style.width = "0%";
        const wrap = $("tw"); wrap.style.scrollBehavior = "auto"; wrap.scrollTop = 0; wrap.style.scrollBehavior = "";
        return;
      }
      const items = b.items, total = items.length, idx = Math.min(b.idx || 0, total);
      const errN = items.filter((i) => i.errors.length).length;
      const warnN = items.filter((i) => !i.errors.length && i.warns.length).length;
      const okN = total - errN - warnN, pct = Math.round((idx / total) * 100);
      [["cAll", total], ["cOk", okN], ["cWarn", warnN], ["cErr", errN]].forEach(([id, v]) => { const e = $(id); e.textContent = faN(v); e.classList.toggle("z", v === 0); });
      $("dProgTxt").textContent = "اعمال‌شده: " + faN(idx) + " از " + faN(total) + " کالا (" + faN(pct) + "٪)";
      $("dProgBar").style.width = pct + "%";

      const banner = $("banner"); banner.textContent = "";
      const emptyFD = items.filter((i) => i.foodDrug === null && i.errors.some((e) => FD_RE.test(e)));
      if (emptyFD.length) {
        const a = alertBox("warn", "ستون «ارسال برای غذا دارو» در " + faN(emptyFD.length) + " کالا خالی است و این کالاها اعمال نمی‌شوند. برای همه‌ی خالی‌ها یکجا تعیین کنید:");
        [["ارسال نمی‌شود", false], ["ارسال می‌شود", true]].forEach(([t, v]) => {
          const bt = h("button", "btn outline sm", t); bt.type = "button";
          bt.addEventListener("click", async () => { emptyFD.forEach((i) => setFood(i, v)); fireState(); await saveBatch(); });
          a.appendChild(bt);
        });
        banner.appendChild(a);
      }

      const tbl = $("tbl"); tbl.textContent = "";
      tbl.classList.toggle("enter", animateRows); tbl.classList.add("tbl");
      const thead = h("thead"), head = h("tr");
      ["#", "نام کالا", "GTIN", "بسته / کارتن", "شناسه مودیان", "قیمت خرید", "قیمت فروش", "قیمت مصرف", "مدت بازپرداخت", "غذا-دارو", "ارزش افزوده", "IRC", ""].forEach((t) => head.appendChild(h("th", "", t)));
      thead.appendChild(head); tbl.appendChild(thead);
      const tbody = h("tbody");
      items.forEach((it, i) => {
        const tr = h("tr", (i === idx ? "cur" : i < idx ? "done" : "") + (it.hl ? " hl" : "")); tr.dataset.st = statusOf(it);
        tr.style.setProperty("--d", Math.min(i * 18, 360) + "ms");
        const n = h("td"); n.appendChild(h("span", "num", faN(it.n)));
        if (i === idx) { n.appendChild(document.createTextNode(" ")); n.appendChild(h("span", "chip", "بعدی")); }
        tr.appendChild(n);
        const nm = h("td", "nm"); nm.appendChild(document.createTextNode(it.name));
        it.errors.forEach((e) => { const d = h("div", "iss e"); d.appendChild(icon("xc")); d.appendChild(h("span", "", e)); nm.appendChild(d); });
        it.warns.forEach((w) => { const d = h("div", "iss w"); d.appendChild(icon("alert")); d.appendChild(h("span", "", w)); nm.appendChild(d); });
        tr.appendChild(nm);
        const numTd = (t) => { const td = h("td"); td.appendChild(h("span", "num", t)); return td; };
        tr.appendChild(numTd(it.gtin || "—"));
        tr.appendChild(numTd((it.pack || "—") + " / " + (it.box || "—")));
        tr.appendChild(numTd(it.taxId || "—"));
        tr.appendChild(numTd(money(it.buy))); tr.appendChild(numTd(money(it.sale))); tr.appendChild(numTd(money(it.consumer)));
        const fdTd = h("td"), sel = h("select", "sel" + (it.foodDrug === null ? " bad" : ""));
        [["", "—"], ["0", "ندارد"], ["1", "دارد"]].forEach(([v, t]) => { const o = h("option", "", t); o.value = v; sel.appendChild(o); });
        sel.value = it.foodDrug === null ? "" : it.foodDrug ? "1" : "0";
        sel.addEventListener("change", async () => { setFood(it, sel.value === "" ? null : sel.value === "1"); fireState(); await saveBatch(); });
        fdTd.appendChild(sel); tr.appendChild(fdTd);
        tr.appendChild(h("td", "", it.vat === null ? "پیش‌فرض" : it.vat ? "دارد" : "ندارد"));
        tr.appendChild(numTd(it.irc || "—"));
        const act = h("td"), box = h("div", "rowact");
        const stCls = i < idx ? "ok" : it.errors.length ? "e" : it.warns.length ? "w" : "";
        if (stCls) { const s = h("span", "st " + stCls); s.appendChild(icon(stCls === "ok" ? "check" : stCls === "e" ? "x" : "alert")); box.appendChild(s); }
        const go = h("button", "iconbtn"); go.type = "button"; go.title = "شروع از اینجا"; go.setAttribute("aria-label", "شروع از اینجا"); go.appendChild(icon("target"));
        go.addEventListener("click", () => setIdx(i));
        box.appendChild(go); act.appendChild(box); tr.appendChild(act);
        tbody.appendChild(tr);
      });
      tbl.appendChild(tbody);
      applyFilter(); animateRows = false;
    }
    function render() { smooth(renderNow); }
    return { render, show() { animateRows = true; renderNow(); setTimeout(scrollToCurrent, 160); } };
  }

  // ================= اتصال به سایت =================
  const FONT_URL = "https://cdn.jsdelivr.net/gh/rastikerdar/vazirmatn@v33.003/Vazirmatn-font-face.css";
  const UI_CSS = "/* ======= توکن‌ها (رنگ تاکیدی و فونت از خود سایت تزریق می‌شود) ======= */\n:host { all: initial; }\n:host {\n  --ok: #2e7d32; --warn: #b26a00; --err: #d32f2f;\n  --bg: #ffffff; --bg2: #f5f6f8; --line: #e1e4ea; --line2: #cfd4dd;\n  --ink: #1d2330; --ink2: #586174; --ink3: #8b94a5;\n  --hover: rgba(15,23,42,.05);\n  --shadow: 0 8px 28px rgba(15,23,42,.18), 0 1px 3px rgba(15,23,42,.10);\n  --scrim: rgba(15,23,42,.42);\n  --ease: cubic-bezier(.2,.8,.2,1);\n  --accent: #1976d2; --on-accent: #fff;\n  --font: \"Vazirmatn\",\"Segoe UI\",Tahoma,sans-serif;\n  --accent-soft: color-mix(in srgb, var(--accent) 11%, transparent);\n  --accent-line: color-mix(in srgb, var(--accent) 45%, transparent);\n}\n:host([data-dark]) {\n  --ok: #66bb6a; --warn: #ffb74d; --err: #ef6f6c;\n  --bg: #1f232b; --bg2: #272c35; --line: #363c48; --line2: #464d5c;\n  --ink: #e8ebf2; --ink2: #aab2c2; --ink3: #7c8596;\n  --hover: rgba(255,255,255,.07);\n  --shadow: 0 10px 30px rgba(0,0,0,.55), 0 1px 3px rgba(0,0,0,.4);\n  --scrim: rgba(0,0,0,.6);\n}\n* { box-sizing: border-box; }\n[hidden] { display: none !important; }\n.kroot { direction: rtl; text-align: start; font-family: var(--font); font-size: 13px; line-height: 1.6; color: var(--ink); -webkit-font-smoothing: antialiased; }\nbutton, input, select, textarea { font-family: inherit; font-size: inherit; color: inherit; }\n:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }\n.ico { width: 18px; height: 18px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }\n.grow { flex: 1; }\n.muted { color: var(--ink3); }\n.num { direction: ltr; unicode-bidi: isolate; display: inline-block; font-variant-numeric: tabular-nums; white-space: nowrap; }\nkbd { direction: ltr; display: inline-block; padding: 0 6px; margin: 0 2px; border: 1px solid var(--line2); border-bottom-width: 2px; border-radius: 5px; background: var(--bg2); color: var(--ink2); font: 600 10.5px/18px var(--font); }\n\n/* ======= دکمه‌ها ======= */\n.btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 36px; padding: 0 14px; border: 1px solid transparent; border-radius: 8px; background: transparent; font-weight: 600; white-space: nowrap; cursor: pointer; user-select: none; transition: background .15s, border-color .15s, color .15s, transform .1s, filter .15s; }\n.btn:active:not(:disabled) { transform: scale(.97); }\n.btn:disabled { opacity: .42; cursor: default; }\n.btn.primary { background: var(--accent); color: var(--on-accent); }\n.btn.primary:hover:not(:disabled) { filter: brightness(1.08); }\n.btn.outline { border-color: var(--line2); }\n.btn.outline:hover:not(:disabled) { background: var(--hover); }\n.btn.text { color: var(--accent); }\n.btn.text:hover:not(:disabled) { background: var(--accent-soft); }\n.btn.danger { color: var(--err); }\n.btn.danger:hover:not(:disabled) { background: color-mix(in srgb, var(--err) 10%, transparent); }\n.btn.sm { height: 30px; padding: 0 10px; font-size: 12px; }\n.btn.block { width: 100%; }\n.iconbtn { width: 32px; height: 32px; flex: none; display: grid; place-items: center; border: 0; border-radius: 50%; background: transparent; color: var(--ink2); cursor: pointer; transition: background .15s, transform .25s var(--ease); }\n.iconbtn:hover { background: var(--hover); }\n.iconbtn:active { transform: scale(.9); }\n\n/* ======= کادر ورودی و سوییچ ======= */\n.field { display: grid; gap: 5px; }\n.field label { font-size: 12px; font-weight: 600; color: var(--ink2); }\n.in { width: 100%; height: 36px; padding: 0 10px; border: 1px solid var(--line2); border-radius: 8px; background: var(--bg); transition: border-color .15s, box-shadow .15s; }\n.in:hover { border-color: var(--ink3); }\n.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }\n.in.num { direction: ltr; text-align: right; display: block; }\n.grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }\n.stack { display: grid; gap: 12px; }\n.sw-row { display: flex; align-items: center; gap: 12px; padding: 9px 0; cursor: pointer; border-top: 1px solid var(--line); }\n.sw-row:first-child { border-top: 0; }\n.sw-row .t { flex: 1; min-width: 0; display: grid; }\n.sw-row b { font-weight: 600; }\n.sw-row small { color: var(--ink3); font-size: 11.5px; transition: color .2s; }\n.sw { position: relative; width: 38px; height: 22px; flex: none; }\n.sw input { position: absolute; inset: 0; opacity: 0; margin: 0; cursor: pointer; z-index: 1; }\n.sw i { position: absolute; inset: 0; border-radius: 11px; background: var(--line2); transition: background .2s; }\n.sw i::after { content: \"\"; position: absolute; top: 3px; right: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.3); transition: transform .22s var(--ease); }\n.sw input:checked + i { background: var(--accent); }\n.sw input:checked + i::after { transform: translateX(-16px); }\n.sw input:focus-visible + i { outline: 2px solid var(--accent); outline-offset: 2px; }\n\n/* ======= اجزای مشترک ======= */\n.progress { height: 4px; border-radius: 2px; background: var(--line); overflow: hidden; }\n.progress i { display: block; height: 100%; width: 0; background: var(--accent); border-radius: 2px; transition: width .5s var(--ease); }\n.chip { display: inline-flex; align-items: center; height: 20px; padding: 0 8px; border-radius: 10px; background: var(--accent-soft); color: var(--accent); font-size: 11px; font-weight: 700; }\n.chip.mute { background: var(--bg2); color: var(--ink2); }\n.alert { display: flex; gap: 8px; align-items: flex-start; padding: 8px 10px; border-radius: 8px; font-size: 12px; line-height: 1.7; animation: fade .22s var(--ease) both; }\n.alert .ico { width: 16px; height: 16px; margin-top: 3px; }\n.alert.err { background: color-mix(in srgb, var(--err) 10%, transparent); color: var(--err); }\n.alert.warn { background: color-mix(in srgb, var(--warn) 12%, transparent); color: var(--warn); }\n.alert.ok { background: color-mix(in srgb, var(--ok) 11%, transparent); color: var(--ok); }\n.alert.info { background: var(--accent-soft); color: var(--accent); }\n.alert span { flex: 1; min-width: 0; }\n.drop { display: grid; justify-items: center; gap: 4px; padding: 20px 14px; border: 1.5px dashed var(--line2); border-radius: 10px; text-align: center; cursor: pointer; transition: border-color .15s, background .15s; }\n.drop:hover, .drop.over { border-color: var(--accent); background: var(--accent-soft); }\n.drop .ico { width: 26px; height: 26px; color: var(--accent); margin-bottom: 2px; transition: transform .25s var(--ease); }\n.drop:hover .ico, .drop.over .ico { transform: translateY(-3px); }\n.drop b { font-weight: 700; }\n.drop span { font-size: 12px; color: var(--ink3); }\n.drop.over * { pointer-events: none; }\n.or { display: flex; align-items: center; gap: 10px; margin: 14px 0 10px; color: var(--ink3); font-size: 11.5px; }\n.or::before, .or::after { content: \"\"; flex: 1; height: 1px; background: var(--line); }\n.paste { width: 100%; resize: none; padding: 9px 10px; border: 1px solid var(--line2); border-radius: 8px; background: var(--bg); direction: ltr; text-align: left; transition: border-color .15s, box-shadow .15s; }\n.paste:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px var(--accent-soft); }\n.hint { margin: 8px 0 0; font-size: 11.5px; color: var(--ink3); }\n@keyframes fade { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: none; } }\n\n/* ======= پنل کوچک ======= */\n.pop { width: 384px; max-width: calc(100vw - 16px); max-height: calc(100vh - 84px); display: flex; flex-direction: column; overflow: hidden; background: var(--bg); border: 1px solid var(--line); border-radius: 12px; box-shadow: var(--shadow); transform-origin: top left; animation: popIn .2s var(--ease) both; }\n.pop.closing { animation: popOut .13s ease-in forwards; }\n@keyframes popIn { from { opacity: 0; transform: translateY(-8px) scale(.98); } to { opacity: 1; transform: none; } }\n@keyframes popOut { to { opacity: 0; transform: translateY(-6px) scale(.98); } }\n.hd { display: flex; align-items: center; gap: 10px; padding: 12px 14px 0; }\n.logo { width: 32px; height: 32px; flex: none; display: grid; place-items: center; border-radius: 8px; background: var(--accent); color: var(--on-accent); }\n.ht { flex: 1; min-width: 0; }\n.ht h2 { margin: 0; font-size: 14px; font-weight: 700; line-height: 1.5; }\n.ht small { display: block; color: var(--ink3); font-size: 11.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.tabs { position: relative; display: flex; margin: 8px 14px 0; border-bottom: 1px solid var(--line); }\n.tab { flex: 1; height: 38px; border: 0; background: transparent; font-weight: 600; color: var(--ink2); cursor: pointer; transition: color .15s; }\n.tab:hover { color: var(--ink); }\n.tab.on { color: var(--accent); }\n.ind { position: absolute; bottom: -1px; left: 0; height: 2px; width: 0; border-radius: 2px 2px 0 0; background: var(--accent); transition: transform .28s var(--ease), width .28s var(--ease); }\n.body { flex: 1; min-height: 0; overflow: auto; padding: 14px; }\n.pane { display: none; }\n.pane.on { display: block; animation: fade .22s var(--ease) both; }\n.prow { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 6px; }\n.prow .big { font-size: 20px; font-weight: 700; margin: 0 4px; font-variant-numeric: tabular-nums; }\n.pct { font-size: 12px; color: var(--ink3); font-weight: 600; }\n.item { margin-top: 12px; padding: 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--bg2); }\n.item.swap { animation: fade .26s var(--ease) both; }\n.item-name { margin: 6px 0 10px; font-size: 14px; font-weight: 700; line-height: 1.7; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }\n.kv { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 12px; margin: 0; }\n.kv > div { min-width: 0; }\n.kv dt { font-size: 11px; color: var(--ink3); }\n.kv dd { margin: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.kv .wide { grid-column: 1 / -1; }\n.alerts { display: grid; gap: 6px; margin-top: 10px; }\n.alerts:empty { display: none; }\n.done-box { margin-top: 12px; display: grid; justify-items: center; gap: 6px; padding: 18px 12px; border: 1px solid var(--line); border-radius: 10px; text-align: center; animation: fade .26s var(--ease) both; }\n.done-box .okc { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: color-mix(in srgb, var(--ok) 13%, transparent); color: var(--ok); }\n.done-box .okc .ico { width: 24px; height: 24px; stroke-dasharray: 24; stroke-dashoffset: 24; animation: draw .45s .1s var(--ease) forwards; }\n@keyframes draw { to { stroke-dashoffset: 0; } }\n.done-box b { font-size: 14px; }\n.actions { display: flex; gap: 8px; margin-top: 12px; }\n.actions .primary { flex: 1; }\n.keys { display: flex; flex-wrap: wrap; gap: 4px 12px; justify-content: center; margin-top: 10px; font-size: 11.5px; color: var(--ink3); }\n.upnext { margin-top: 12px; }\n.upnext h4 { margin: 0 0 4px; font-size: 11.5px; font-weight: 600; color: var(--ink3); }\n.upnext ol { margin: 0; padding: 0; list-style: none; }\n.upnext li { display: flex; gap: 8px; padding: 4px 0; font-size: 12px; color: var(--ink2); border-top: 1px solid var(--line); }\n.upnext li:first-child { border-top: 0; }\n.upnext li span:last-child { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.upnext li .n { color: var(--ink3); min-width: 20px; font-variant-numeric: tabular-nums; }\n.foot { display: flex; flex-wrap: wrap; gap: 2px; margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--line); }\n.foot .grow { flex: 1; }\n.status { margin-top: 10px; }\n.derived { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 10px; border-radius: 8px; background: var(--bg2); font-size: 12px; color: var(--ink2); }\n.derived b { color: var(--ink); font-variant-numeric: tabular-nums; }\n.derived b.bump { animation: bump .3s var(--ease); }\n@keyframes bump { 40% { transform: scale(1.15); color: var(--accent); } }\n.sw-wrap { margin-top: 6px; }\n.colrow { display: flex; align-items: center; gap: 8px; padding: 9px 0; border-top: 1px solid var(--line); }\n.colrow .t { flex: 1; min-width: 0; display: grid; }\n.colrow small { color: var(--ink3); font-size: 11.5px; }\n.colrow small.on { color: var(--ok); }\n.learn-box { margin-top: 4px; animation: fade .2s var(--ease) both; }\n.note { margin: 10px 0 0; font-size: 11.5px; color: var(--ink3); }\n\n/* ======= پنجره‌ی مدیریت لیست ======= */\n.scrim { position: fixed; inset: 0; display: grid; place-items: center; padding: 24px; background: var(--scrim); animation: scrimIn .16s ease both; }\n.scrim.closing { animation: scrimOut .14s ease-in forwards; }\n@keyframes scrimIn { from { opacity: 0; } to { opacity: 1; } }\n@keyframes scrimOut { to { opacity: 0; } }\n.dlg { width: min(1240px, 100%); max-height: calc(100vh - 48px); display: flex; flex-direction: column; overflow: hidden; background: var(--bg); border: 1px solid var(--line); border-radius: 12px; box-shadow: var(--shadow); animation: dlgIn .22s var(--ease) both; }\n.scrim.closing .dlg { animation: dlgOut .14s ease-in forwards; }\n@keyframes dlgIn { from { opacity: 0; transform: translateY(10px) scale(.985); } to { opacity: 1; transform: none; } }\n@keyframes dlgOut { to { opacity: 0; transform: translateY(6px) scale(.985); } }\n.dh { display: flex; align-items: center; gap: 8px; padding: 12px 16px; border-bottom: 1px solid var(--line); }\n.dh h2 { margin: 0; font-size: 15px; font-weight: 700; }\n.dh small { display: block; color: var(--ink3); font-size: 11.5px; }\n.dbar { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; padding: 10px 16px; }\n.chips { display: flex; gap: 6px; flex-wrap: wrap; }\n.fchip { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border: 1px solid var(--line2); border-radius: 15px; background: transparent; font-weight: 600; font-size: 12px; cursor: pointer; transition: background .15s, border-color .15s, color .15s; }\n.fchip:hover { background: var(--hover); }\n.fchip em { font-style: normal; min-width: 18px; padding: 0 5px; border-radius: 9px; background: var(--bg2); color: var(--ink2); font-size: 11px; text-align: center; font-variant-numeric: tabular-nums; }\n.fchip.on { background: var(--accent-soft); border-color: var(--accent-line); color: var(--accent); }\n.fchip.on em { background: var(--accent); color: var(--on-accent); }\n.fchip[data-f=warn] em:not(.z) { background: var(--warn); color: #fff; }\n.fchip[data-f=err] em:not(.z) { background: var(--err); color: #fff; }\n.dprog { flex: 1; min-width: 200px; max-width: 360px; margin-inline-start: auto; display: grid; gap: 5px; }\n.dprog span { font-size: 12px; color: var(--ink2); }\n#banner { padding: 0 16px; }\n#banner .alert { margin-bottom: 8px; flex-wrap: wrap; align-items: center; }\n.tw { flex: 1; min-height: 120px; overflow: auto; border-top: 1px solid var(--line); scroll-behavior: smooth; }\ntable { width: 100%; border-collapse: collapse; font-size: 12.5px; }\nthead th { position: sticky; top: 0; z-index: 1; padding: 9px 10px; background: var(--bg2); border-bottom: 1px solid var(--line); text-align: start; font-weight: 600; color: var(--ink2); white-space: nowrap; }\ntd { padding: 8px 10px; border-bottom: 1px solid var(--line); vertical-align: top; }\ntbody tr { transition: background .15s; }\ntbody tr:hover td { background: var(--hover); }\ntr.cur td { background: var(--accent-soft); }\ntr.cur td:first-child { box-shadow: inset -3px 0 0 var(--accent); }\ntr.done td { opacity: .5; }\n.tbl.enter tbody tr { animation: fade .28s var(--ease) both; animation-delay: var(--d, 0ms); }\ntd.nm { min-width: 200px; font-weight: 600; }\n.iss { display: flex; gap: 6px; align-items: flex-start; margin-top: 3px; font-size: 11.5px; font-weight: 500; line-height: 1.6; }\n.iss .ico { width: 14px; height: 14px; margin-top: 3px; }\n.iss.e { color: var(--err); } .iss.w { color: var(--warn); }\n.sel { height: 28px; padding: 0 6px; border: 1px solid var(--line2); border-radius: 6px; background: var(--bg); }\n.sel.bad { border-color: var(--err); color: var(--err); }\n.rowact { display: flex; align-items: center; gap: 4px; }\n.rowact .iconbtn { width: 28px; height: 28px; color: var(--accent); }\n.rowact .iconbtn .ico { width: 15px; height: 15px; }\n.st { display: grid; place-items: center; width: 20px; height: 20px; border-radius: 50%; }\n.st .ico { width: 13px; height: 13px; stroke-width: 2.2; }\n.st.ok { background: color-mix(in srgb, var(--ok) 14%, transparent); color: var(--ok); }\n.st.e { background: color-mix(in srgb, var(--err) 12%, transparent); color: var(--err); }\n.st.w { background: color-mix(in srgb, var(--warn) 14%, transparent); color: var(--warn); }\n.none { padding: 28px; text-align: center; color: var(--ink3); margin: 0; }\n.dfoot { display: flex; flex-wrap: wrap; gap: 6px 18px; padding: 9px 16px; border-top: 1px solid var(--line); font-size: 11.5px; color: var(--ink3); }\n.dempty { padding: 28px 20px; }\n.dempty .drop { padding: 36px 14px; }\n\n@media (prefers-reduced-motion: reduce) {\n  *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }\n}\n";
  const UI_CSS2 = `
/* ======= پنجره‌ی وسط صفحه ======= */
.pop { width: min(760px, 100%); max-height: min(740px, calc(100vh - 48px)); transform-origin: center; animation: dlgIn .22s var(--ease) both; }
.scrim.closing .pop { animation: dlgOut .14s ease-in forwards; }
.hd { padding: 16px 20px 0; }
.ht h2 { font-size: 15px; }
.tabs { margin: 10px 20px 0; }
.tab { height: 40px; }
.body { padding: 18px 20px 20px; min-height: min(380px, 45vh); }
.setup { display: grid; grid-template-columns: 1.7fr 1fr; gap: 14px; align-items: start; }
.rq { color: var(--err); font-style: normal; margin-inline-start: 2px; }
.sup-row { display: flex; gap: 8px; }
.combo { position: relative; flex: 1; min-width: 0; }
.combo .in { padding-inline-end: 30px; }
.chev { position: absolute; left: 10px; top: 10px; width: 16px; height: 16px; pointer-events: none; color: var(--ink3); }
.chev .ico { width: 16px; height: 16px; }
.combo-list { position: absolute; z-index: 5; top: calc(100% + 4px); left: 0; right: 0; max-height: 232px; overflow: auto; padding: 4px; background: var(--bg); border: 1px solid var(--line); border-radius: 10px; box-shadow: var(--shadow); animation: fade .16s var(--ease) both; }
.opt { display: flex; align-items: center; gap: 6px; padding: 7px 10px; border-radius: 7px; cursor: pointer; font-size: 12.5px; }
.opt:hover, .opt.act { background: var(--hover); }
.opt.sel { color: var(--accent); font-weight: 700; }
.opt .ot { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.opt-x { width: 22px; height: 22px; flex: none; display: grid; place-items: center; border: 0; border-radius: 50%; background: transparent; color: var(--ink3); cursor: pointer; }
.opt-x:hover { background: color-mix(in srgb, var(--err) 12%, transparent); color: var(--err); }
.opt-x .ico { width: 13px; height: 13px; }
.combo-empty { padding: 14px 10px; text-align: center; color: var(--ink3); font-size: 12px; }
.sqbtn { width: 36px; padding: 0; flex: none; }
.addbox { display: flex; gap: 8px; margin-top: 8px; animation: fade .2s var(--ease) both; }
.addbox .in { flex: 1; min-width: 0; }
.need .in { border-color: color-mix(in srgb, var(--warn) 65%, var(--line2)); }
.gate { margin: 12px 0 0; font-size: 12px; color: var(--warn); }
.stage2 { margin-top: 16px; }
.lock { opacity: .4; pointer-events: none; }
.lh { display: flex; align-items: center; gap: 4px; margin-bottom: 10px; }
.lcount { font-size: 12.5px; color: var(--ink2); }
.lcount b { font-size: 17px; color: var(--ink); margin: 0 3px; font-variant-numeric: tabular-nums; }
.item { margin-top: 0; padding: 14px 16px; }
.kv { grid-template-columns: repeat(3, 1fr); }
details.more { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--line); }
details.more summary { cursor: pointer; list-style: none; font-size: 12px; font-weight: 600; color: var(--accent); }
details.more summary::-webkit-details-marker { display: none; }
details.more .kv { margin-top: 10px; }
.actions { margin-top: 14px; }
.actions .primary { flex: 1.6; }
.lead { margin: 0 0 10px; font-size: 13px; color: var(--ink2); }
.paste { min-height: 120px; }
@media (max-width: 640px) { .setup { grid-template-columns: 1fr; } .kv { grid-template-columns: 1fr 1fr; } }
/* ======= نسخه‌ی ۳٫۳: ظاهر و حرکت ======= */
.scrim { background: rgba(20, 31, 43, .5); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px); }
.pop { border-radius: 16px; box-shadow: 0 24px 64px rgba(15, 25, 38, .35), 0 2px 8px rgba(15, 25, 38, .12); }
.pane.on { animation: paneIn .24s var(--ease) both; }
@keyframes paneIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
.setup .field { animation: paneIn .3s var(--ease) both; }
.setup .field + .field { animation-delay: .05s; }
.btn { transition: background-color .15s, border-color .15s, transform .12s, filter .15s, opacity .15s; }
.btn:active:not(:disabled) { transform: scale(.97); }
.in:focus, select.in:focus { outline: none; border-color: var(--accent); box-shadow: 0 0 0 3px color-mix(in srgb, var(--accent) 18%, transparent); }
.drop { transition: border-color .2s, background-color .2s, transform .2s var(--ease); }
.drop:hover, .drop:focus-visible { transform: translateY(-1px); }
.item.swap { animation: itemSwap .3s var(--ease) both; }
@keyframes itemSwap { from { opacity: 0; transform: translateX(12px); } to { opacity: 1; transform: none; } }
select.in { appearance: none; -webkit-appearance: none; padding-inline-end: 30px; cursor: pointer; background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%238b94a5' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: left 10px center; }
@media (prefers-reduced-motion: reduce) { .pane.on, .setup .field, .item.swap { animation: none; } }

/* ======= انتخاب نمایش: هایلایت‌شده‌ها / همه ======= */
.seg { display: flex; gap: 3px; padding: 3px; margin-bottom: 10px; background: var(--bg2); border: 1px solid var(--line); border-radius: 10px; }
.seg button { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 7px; height: 30px; border: 0; border-radius: 8px; background: transparent; color: var(--ink2); font-size: 12px; font-weight: 600; cursor: pointer; transition: background-color .18s, color .18s, box-shadow .18s; }
.seg button em { font-style: normal; min-width: 20px; padding: 1px 6px; border-radius: 9px; background: color-mix(in srgb, var(--ink) 8%, transparent); font-size: 11px; font-variant-numeric: tabular-nums; }
.seg button:hover:not(.on) { background: var(--hover); }
.seg button.on { background: var(--bg); color: var(--accent); box-shadow: 0 1px 3px rgba(15, 23, 42, .14), 0 0 0 1px var(--line); }
.seg button.on em { background: var(--accent-soft); color: var(--accent); }

/* ======= دکمه‌های واقعی به‌جای لینک متنی ======= */
.btn.text, .btn.danger { border: 1px solid var(--line2); background: var(--bg); }
.btn.text { color: var(--ink); }
.btn.text:hover:not(:disabled) { background: var(--accent-soft); border-color: var(--accent-line); color: var(--accent); }
.btn.danger { border-color: color-mix(in srgb, var(--err) 32%, transparent); background: color-mix(in srgb, var(--err) 6%, transparent); }
.btn.danger:hover:not(:disabled) { background: color-mix(in srgb, var(--err) 14%, transparent); border-color: color-mix(in srgb, var(--err) 55%, transparent); }
.lh { gap: 6px; }
details.more summary { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border: 1px solid var(--line2); border-radius: 8px; background: var(--bg); color: var(--ink); font-size: 12px; font-weight: 600; transition: background-color .15s, border-color .15s, color .15s; }
details.more summary:hover { background: var(--accent-soft); border-color: var(--accent-line); color: var(--accent); }
details.more summary::after { content: ""; width: 7px; height: 7px; margin-top: -3px; border-right: 1.8px solid currentColor; border-bottom: 1.8px solid currentColor; transform: rotate(45deg); transition: transform .2s var(--ease), margin .2s var(--ease); }
details.more[open] summary::after { transform: rotate(-135deg); margin-top: 3px; }
details.more { border-top: 0; padding-top: 4px; }

/* ======= نسخه‌ی ۳٫۶: رنگ هایلایت اکسل + تغییر اندازه‌ی نرم ======= */
tbody tr.hl td { background-color: color-mix(in srgb, var(--hl) 34%, var(--bg)); transition: background-color .2s; }
tbody tr.hl td:first-child { box-shadow: inset -4px 0 0 var(--hl); }
tbody tr.hl:hover td { background-color: color-mix(in srgb, var(--hl) 48%, var(--bg)); }
tbody tr.hl.cur td { background-image: linear-gradient(var(--accent-soft), var(--accent-soft)); }
tbody tr.hl.cur td:first-child { box-shadow: inset -4px 0 0 var(--hl), inset -7px 0 0 var(--accent); }
.item { transition: background-color .3s, border-color .3s, box-shadow .3s; }
.item.hl { border-color: color-mix(in srgb, var(--hl) 60%, var(--line)); background: color-mix(in srgb, var(--hl) 16%, var(--bg2)); }
.hlmark { display: inline-flex; align-items: center; gap: 6px; margin-bottom: 2px; font-size: 11.5px; color: var(--ink2); }
.hlmark i { width: 10px; height: 10px; border-radius: 50%; background: var(--hl); box-shadow: 0 0 0 3px color-mix(in srgb, var(--hl) 28%, transparent); }
.resizing { overflow: hidden; }
.resizing .body, .resizing .tw { overflow: hidden; }
@media (prefers-reduced-motion: reduce) { .item { transition: none; } tbody tr.hl td { transition: none; } }

/* ======= نسخه‌ی ۴٫۱ ======= */
.setup { position: relative; z-index: 30; }
.setup .field { position: relative; }
.setup .field:focus-within { z-index: 40; }
.combo-list { z-index: 60; }
@keyframes itemSwap { from { opacity: 0; transform: translateX(var(--sx, 14px)); } to { opacity: 1; transform: none; } }
.scrim { backdrop-filter: none; -webkit-backdrop-filter: none; }
.pop, .dlg { contain: layout style; }
.item { transition: none; }
/* ======= نسخه‌ی ۴٫۰ ======= */
:host { --hl: #f0a81c; }
:host([data-dark]) { --hl: #f2b84b; }
.pop { position: relative; }
.hd { display: flex; align-items: center; gap: 11px; }
.hd .ht { flex: 1; min-width: 0; }
.hd-ic { flex: none; width: 36px; height: 36px; border-radius: 11px; display: grid; place-items: center; background: var(--accent); color: var(--on-accent); }
.hd-ic .ico { width: 21px; height: 21px; stroke-width: 1.7; }
.lcount b { color: var(--accent); }
.setup { padding-bottom: 16px; border-bottom: 1px solid var(--line); }
.stage2 { margin-top: 16px; }
#sEmpty:not([hidden]), #sList:not([hidden]) { animation: paneIn .4s var(--ease) both; }
/* فیلدهای فهرستی (تامین‌کننده و گروه کالایی) */
.combo .in { padding-inline-end: 74px; }
.combo.single .in { padding-inline-end: 40px; cursor: pointer; }
.ctools { position: absolute; top: 50%; left: 4px; transform: translateY(-50%); display: flex; align-items: center; gap: 2px; }
.cbtn { width: 28px; height: 28px; flex: none; padding: 0; display: grid; place-items: center; border: 0; border-radius: 8px; background: transparent; color: var(--ink2); cursor: pointer; transition: background-color .15s, color .15s, transform .15s var(--ease); }
.cbtn:hover { background: var(--accent-soft); color: var(--accent); }
.cbtn:active { transform: scale(.92); }
.cbtn .ico { width: 16px; height: 16px; transition: transform .28s var(--ease); }
.combo.open .chv .ico { transform: rotate(180deg); }
.csep { width: 1px; height: 16px; margin: 0 1px; background: var(--line2); }
.combo-list { transform-origin: top center; animation: comboIn .22s var(--ease) both; }
@keyframes comboIn { from { opacity: 0; transform: translateY(-6px) scale(.98); } to { opacity: 1; transform: none; } }
/* افزودن تامین‌کننده: جایگزینی نرم فیلد */
.sup-stack { display: grid; }
.sup-stack > * { grid-area: 1 / 1; min-width: 0; }
.sup-view { transition: opacity .3s var(--ease), transform .4s var(--ease), visibility 0s linear 0s; }
.sup-add { display: flex; align-items: center; gap: 8px; opacity: 0; transform: translateY(10px) scale(.985); visibility: hidden; pointer-events: none; transition: opacity .3s var(--ease), transform .4s var(--ease), visibility 0s linear .4s; }
.sup-add .in { flex: 1; min-width: 0; }
.sup-add .btn { height: 36px; }
.adding .sup-view { opacity: 0; transform: translateY(-10px) scale(.985); visibility: hidden; pointer-events: none; transition: opacity .3s var(--ease), transform .4s var(--ease), visibility 0s linear .4s; }
.adding .sup-add { opacity: 1; transform: none; visibility: visible; pointer-events: auto; transition: opacity .3s var(--ease) .06s, transform .4s var(--ease) .06s, visibility 0s; }
/* جزئیات بیشتر: باز و بسته شدن نرم و کشیده شدن کادر */
.more { margin-top: 12px; }
.more-sum { display: inline-flex; align-items: center; gap: 6px; height: 30px; padding: 0 12px; border: 1px solid var(--line2); border-radius: 8px; background: var(--bg); color: var(--accent); font-size: 12px; font-weight: 600; cursor: pointer; transition: background-color .15s, border-color .15s; }
.more-sum:hover { background: var(--accent-soft); border-color: var(--accent-line); }
.more-sum::after { content: ""; width: 7px; height: 7px; margin-top: -3px; border-right: 1.8px solid currentColor; border-bottom: 1.8px solid currentColor; transform: rotate(45deg); transition: transform .38s var(--ease), margin .38s var(--ease); }
.more.open .more-sum::after { transform: rotate(-135deg); margin-top: 3px; }
.more-wrap { display: grid; grid-template-rows: 0fr; opacity: 0; margin-top: 0; transition: grid-template-rows .45s var(--ease), opacity .35s ease, margin-top .45s var(--ease); }
.more.open .more-wrap { grid-template-rows: 1fr; opacity: 1; margin-top: 10px; }
.more-in { min-height: 0; overflow: hidden; }
.more-wrap .kv { margin: 0; }
/* انتخاب نمایش: لغزش نرم */
.seg { position: relative; }
.seg-thumb { position: absolute; top: 3px; bottom: 3px; inset-inline-start: 3px; width: calc(50% - 4.5px); border-radius: 8px; background: var(--bg); box-shadow: 0 1px 3px rgba(15,23,42,.14), 0 0 0 1px var(--line); transition: transform .45s var(--ease); pointer-events: none; }
.seg[data-on="all"] .seg-thumb { transform: translateX(calc(-100% - 3px)); }
.seg button { position: relative; z-index: 1; transition: color .25s; }
.seg button.on, .seg button.on:hover { background: transparent; box-shadow: none; }
/* پیام وضعیت: با باز و بسته شدن نرم، کادر را نرم بزرگ و کوچک می‌کند */
.status { display: grid; grid-template-rows: 0fr; margin: 0; transition: grid-template-rows .4s var(--ease), margin-top .4s var(--ease); }
.status.has { grid-template-rows: 1fr; margin-top: 10px; }
.status-in { min-height: 0; overflow: hidden; }

`;

  let panelHost = null, panelApi = null, panelOpen = false;
  let mgrHost = null, mgrApi = null, mgrOpen = false;

  function ensureFont() {
    // @font-face داخل Shadow DOM کار نمی‌کند؛ باید در خود صفحه بارگذاری شود
    if (document.getElementById("kala-font-css")) return;
    try {
      const l = document.createElement("link");
      l.id = "kala-font-css"; l.rel = "stylesheet"; l.href = FONT_URL;
      (document.head || document.documentElement).appendChild(l);
    } catch (e) {}
  }
  function makeHost(id, html, hostCss) {
    const host = document.createElement("div");
    host.id = id; host.style.cssText = "all:initial;display:none;" + hostCss;
    const root = host.attachShadow({ mode: "open" });
    const st = document.createElement("style"); st.textContent = UI_CSS + UI_CSS2; root.appendChild(st);
    const tpl = document.createElement("template"); tpl.innerHTML = html; root.appendChild(tpl.content);
    document.documentElement.appendChild(host);
    return host;
  }
  const fillIcons = (html) => html.replace(/\{\{ICON_([A-Z]+)\}\}/g, (m, k) => icSvg(k.toLowerCase()));

  function ensurePanel() {
    if (panelHost) return;
    ensureFont();
    panelHost = makeHost("kala-panel-host", fillIcons(PANEL_HTML), "position:fixed;inset:0;z-index:2147483000;");
    panelApi = buildPanel(panelHost, { close: closePanel, openManager: openManager });
  }
  function openPanel() {
    ensurePanel(); kalaApplyTheme(panelHost);
    { const sc = panelHost.shadowRoot.querySelector(".scrim"); if (sc) sc.classList.remove("closing"); }
    panelHost.style.display = "block"; panelOpen = true; panelApi.show();
    const b = document.getElementById(BTN_ID); if (b) b.setAttribute("aria-expanded", "true");
  }
  function hideAnimated(host, sel) {
    const el = host && host.shadowRoot.querySelector(sel); if (!el) return;
    el.classList.add("closing");
    setTimeout(() => { if (el.classList.contains("closing")) { host.style.display = "none"; el.classList.remove("closing"); } }, 140);
  }
  function closePanel() {
    if (!panelOpen) return;
    panelOpen = false; hideAnimated(panelHost, ".scrim");
    const b = document.getElementById(BTN_ID); if (b) b.setAttribute("aria-expanded", "false");
  }
  function togglePanel() { panelOpen ? closePanel() : openPanel(); }

  function ensureManager() {
    if (mgrHost) return;
    ensureFont();
    mgrHost = makeHost("kala-manager-host", fillIcons(MANAGER_HTML), "position:fixed;inset:0;z-index:2147483001;");
    mgrApi = buildManager(mgrHost, {
      close: () => closeManager(true),
      afterDelete: () => closeManager(true, "لیست حذف شد.", () => { state.batch = null; fireState(); try { chrome.storage.local.remove("batch").catch(() => {}); } catch (e) {} })
    });
  }
  function openManager() {
    ensureManager(); kalaApplyTheme(mgrHost); closePanel();
    { const sc = mgrHost.shadowRoot.querySelector(".scrim"); if (sc) sc.classList.remove("closing"); }
    mgrHost.style.display = "block"; mgrOpen = true; mgrApi.show();
  }
  // back=true: بعد از بستن جدول لیست، به صفحه‌ی اصلی برنامه برمی‌گردیم (نه بستن کل برنامه)
  function closeManager(back, text, before) {
    if (!mgrOpen) return;
    mgrOpen = false; hideAnimated(mgrHost, ".scrim");
    if (before) { try { before(); } catch (e) {} }
    if (back === true) { openPanel(); if (text && panelApi && panelApi.flash) panelApi.flash(text, "ok"); }
  }

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (mgrOpen) closeManager(true);
    else if (panelOpen) { if (panelApi && panelApi.consumeEsc && panelApi.consumeEsc()) { e.preventDefault(); return; } closePanel(); }
  }, true);

  // ---- آیکون و نوار پیشرفت کنار نوار عملیات صفحه‌ی ایجاد کالا ----
  const PROG_ID = "kalaProgress";
  function injectBtnCss() {
    if (document.getElementById("kala-btn-css")) return;
    const st = document.createElement("style"); st.id = "kala-btn-css";
    const B = "#" + BTN_ID;
    st.textContent =
      B + "{transition:none!important;animation:none!important}" +
      B + ".kala-hide{visibility:hidden!important}" +
      B + " svg{transition:none!important;animation:none!important;transform:none!important}" +
      B + ":hover{background-color:color-mix(in srgb,var(--kb,#213245) 11%,transparent)!important;color:var(--kb,#213245)!important}" +
      B + ':active{transform:none!important}' +
      B + '[aria-expanded="true"]{background-color:color-mix(in srgb,var(--kb,#213245) 16%,transparent)!important;color:var(--kb,#213245)!important}' +
      B + ":focus-visible{outline:2px solid var(--kb,#213245);outline-offset:1px}";
    (document.head || document.documentElement).appendChild(st);
  }
  function cleanupIcon() {
    document.querySelectorAll("#" + BTN_ID + ",#" + PROG_ID).forEach((el) => el.remove());
    closePanel(); closeManager();
  }
  // دکمه همان ظاهر دکمه‌های آیکونی خود سایت را می‌گیرد تا جزو سایت به نظر برسد
  function makeBtn(bar) {
    const sib = Array.from(bar.querySelectorAll("button")).find((b) => b.id !== BTN_ID && !(b.textContent || "").trim() && b.querySelector("svg"));
    const btn = document.createElement("button");
    btn.id = BTN_ID; btn.type = "button";
    btn.setAttribute("aria-label", "اتوماسیون ثبت کالا"); btn.setAttribute("aria-expanded", "false"); btn.title = "اتوماسیون ثبت کالا";
    let size = 24;
    if (sib) {
      btn.className = String(sib.className || "").replace(/\bMui-(disabled|focusVisible)\b/g, "").trim();
      try { const r = sib.querySelector("svg").getBoundingClientRect(); if (r.width >= 12 && r.width <= 40) size = Math.round(r.width); } catch (e) {}
      btn.style.cssText = "flex:0 0 auto;";
    } else {
      btn.style.cssText = "display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border:none;background:transparent;cursor:pointer;border-radius:50%;flex:0 0 auto;color:inherit;opacity:.72;";
    }
    btn.innerHTML = '<svg width="' + size + '" height="' + size + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false" style="display:block;flex:none">' + ICONS.logo + "</svg>";
    btn.style.setProperty("--kb", siteTheme().accent);
    btn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); togglePanel(); }, true);
    injectBtnCss();
    return btn;
  }
  // ---- نوار پیشرفت: کنار آیکون برنامه، سمت راست آن، بدون جابه‌جا کردن آیکون ----
  const PROG_CSS = `/* ======= توکن‌ها (رنگ تاکیدی و فونت از خود سایت تزریق می‌شود) ======= */
:host { all: initial; }
:host {
  --ok: #2e7d32; --warn: #b26a00; --err: #d32f2f;
  --bg: #ffffff; --bg2: #f5f6f8; --line: #e1e4ea; --line2: #cfd4dd;
  --ink: #1d2330; --ink2: #586174; --ink3: #8b94a5;
  --hover: rgba(15,23,42,.05);
  --shadow: 0 8px 28px rgba(15,23,42,.18), 0 1px 3px rgba(15,23,42,.10);
  --scrim: rgba(15,23,42,.42);
  --ease: cubic-bezier(.2,.8,.2,1);
  --accent: #1976d2; --on-accent: #fff;
  --font: "Vazirmatn","Segoe UI",Tahoma,sans-serif;
  --accent-soft: color-mix(in srgb, var(--accent) 11%, transparent);
  --accent-line: color-mix(in srgb, var(--accent) 45%, transparent);
}
:host([data-dark]) {
  --ok: #66bb6a; --warn: #ffb74d; --err: #ef6f6c;
  --bg: #1f232b; --bg2: #272c35; --line: #363c48; --line2: #464d5c;
  --ink: #e8ebf2; --ink2: #aab2c2; --ink3: #7c8596;
  --hover: rgba(255,255,255,.07);
  --shadow: 0 10px 30px rgba(0,0,0,.55), 0 1px 3px rgba(0,0,0,.4);
  --scrim: rgba(0,0,0,.6);
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
.kroot { direction: rtl; text-align: start; font-family: var(--font); font-size: 13px; line-height: 1.6; color: var(--ink); -webkit-font-smoothing: antialiased; }
button, input, select, textarea { font-family: inherit; font-size: inherit; color: inherit; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.ico { width: 18px; height: 18px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.grow { flex: 1; }
.muted { color: var(--ink3); }
.num { direction: ltr; unicode-bidi: isolate; display: inline-block; font-variant-numeric: tabular-nums; white-space: nowrap; }
kbd { direction: ltr; display: inline-block; padding: 0 6px; margin: 0 2px; border: 1px solid var(--line2); border-bottom-width: 2px; border-radius: 5px; background: var(--bg2); color: var(--ink2); font: 600 10.5px/18px var(--font); }




:host{--hl:#f0a81c}
:host([data-dark]){--hl:#f2b84b}
.pill{cursor:pointer;position:relative;display:flex;align-items:center;gap:6px;direction:rtl;width:100%;height:100%;padding:0 12px 0 4px;border-radius:999px;overflow:hidden;
  background:var(--accent);color:var(--on-accent);border:0;box-shadow:none;font-family:var(--font);animation:pillIn .28s var(--ease) backwards}
.pill.leave{animation:pillOut .2s ease-in forwards}
.who{flex:1;min-width:0;display:flex;align-items:baseline;gap:8px}
.nmt{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:12px;font-weight:700;line-height:1.5}
.cap{flex:none;font-size:11px;color:color-mix(in srgb,var(--on-accent) 70%,transparent);font-variant-numeric:tabular-nums;white-space:nowrap}
.acts{flex:none;display:flex;align-items:center;gap:2px}
.rb{height:24px;padding:0 9px;border:0;border-radius:12px;background:transparent;color:var(--on-accent);font:600 11.5px var(--font);cursor:pointer;transition:background-color .12s}
.rb:hover:not(:disabled){background:color-mix(in srgb,var(--on-accent) 18%,transparent)}
.rb:disabled{opacity:.3;cursor:default}
.go{height:24px;padding:0 14px;margin:0 2px;border:0;border-radius:12px;background:var(--on-accent);color:var(--accent);font:700 11.5px var(--font);cursor:pointer;transition:filter .12s}
.go:hover{filter:brightness(.92)}
.trk{position:absolute;left:12px;right:12px;bottom:0;height:2px;background:color-mix(in srgb,var(--on-accent) 18%,transparent)}
.trk i{display:block;height:100%;width:0;background:var(--on-accent);transition:width .35s var(--ease)}
@keyframes pillIn{from{opacity:0;transform:translateX(-10px)}to{opacity:1;transform:none}}
@keyframes pillOut{to{opacity:0;transform:translateX(-10px)}}
@media (prefers-reduced-motion:reduce){.pill{animation:none!important}.trk i{transition:none}}
`;
  function makeProgress() {
    const host = document.createElement("div");
    host.id = PROG_ID;
    host.style.cssText = "all:initial;position:fixed;z-index:2147482000;display:block;direction:rtl;";
    const root = host.attachShadow({ mode: "open" });
    const st = document.createElement("style"); st.textContent = PROG_CSS; root.appendChild(st);
    const svg = (d) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>';
    const box = document.createElement("div");
    box.innerHTML =
      '<div class="pill" role="group" aria-label="پیشرفت ثبت کالاها">' +
        '<div class="who"><span class="nmt"></span><span class="cap"></span></div>' +
        '<div class="acts">' +
          '<button type="button" class="rb" data-a="prev" title="کالای قبلی (Ctrl+Alt+B)">قبلی</button>' +
          '<button type="button" class="go" data-a="apply" title="اعمال کالا (Ctrl+Alt+P)">اعمال</button>' +
          '<button type="button" class="rb" data-a="skip" title="رد کردن (Ctrl+Alt+N)">بعدی</button>' +
        "</div>" +
        '<div class="trk"><i></i></div>' +
      "</div>";
    root.appendChild(box.firstChild);
    root.addEventListener("click", async (e) => {
      const b = e.target.closest && e.target.closest("button[data-a]");
      if (!b) { if (e.target.closest && e.target.closest(".pill")) togglePanel(); return; }
      if (b.disabled || !state.batch) return;
      e.preventDefault(); e.stopPropagation();
      const a = b.dataset.a, idx = state.batch.idx || 0;
      if (a === "prev") setIdx(idx - 1);
      else if (a === "skip") setIdx(idx + 1);
      else if (a === "restart") setIdx(0);
      else { try { await sendToPage({ type: "KALA_BATCH_APPLY" }); } catch (err) {} }
    });
    kalaApplyTheme(host);
    document.documentElement.appendChild(host);
    return host;
  }
  function placeProgress(host, btn) {
    const r = btn.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const vw = document.documentElement.clientWidth, H = 32;
    let left = r.left, w = Math.min(560, vw - left - 12);
    if (w < 300 && r.right - 20 > w) { w = Math.min(560, r.right - 20); left = r.right - w; }
    w = Math.max(240, Math.round(w));
    const top = Math.round(r.top + r.height / 2 - H / 2);
    const key = left + "|" + top + "|" + w + "|" + H;
    if (host.dataset.pos === key) return;
    host.dataset.pos = key;
    host.style.left = Math.round(left) + "px"; host.style.top = top + "px"; host.style.width = w + "px"; host.style.height = H + "px";
  }
  function hideProgress(host) {
    if (host._leaving) return;
    host._leaving = true;
    const bt = document.getElementById(BTN_ID); if (bt) bt.classList.remove("kala-hide");
    const pill = host.shadowRoot && host.shadowRoot.querySelector(".pill");
    if (pill) pill.classList.add("leave");
    setTimeout(() => { if (host._leaving) host.remove(); }, 340);
  }
  function updateProgress() {
    const btn = document.getElementById(BTN_ID);
    let host = document.getElementById(PROG_ID);
    const b = state.batch;
    if (!btn || !b || !isTargetPage()) { if (btn) btn.classList.remove("kala-hide"); if (host) { if (!btn || !isTargetPage()) host.remove(); else hideProgress(host); } return; }
    injectBtnCss();
    if (host && host._leaving) { host.remove(); host = null; }
    if (!host) host = makeProgress();
    placeProgress(host, btn);
    btn.classList.add("kala-hide");
    const total = b.items.length, idx = Math.max(0, Math.min(b.idx || 0, total)), done = idx >= total;
    const sig = idx + "/" + total + "/" + (b.name || "");
    if (host.dataset.sig === sig) return;
    const first = !host.dataset.sig;
    host.dataset.sig = sig;
    kalaApplyTheme(host);
    const root = host.shadowRoot, q = (x) => root.querySelector(x);
    const it = b.items[Math.min(idx, total - 1)] || {};
    const prevIdx = host._idx; host._idx = idx;
    const who = q(".who"), pill = q(".pill");
    // کالای قبلی با یک نسخه‌ی شبح به یک سمت می‌رود و کالای جدید از سمت دیگر می‌آید (جلو: چپ، عقب: راست)
    const fwd = prevIdx === undefined || idx >= prevIdx;
    if (!first && who.animate) {
      const g = who.cloneNode(true);
      g.style.cssText = "position:absolute;pointer-events:none;left:" + who.offsetLeft + "px;top:" + who.offsetTop + "px;width:" + who.offsetWidth + "px;height:" + who.offsetHeight + "px;";
      pill.appendChild(g);
      const dx = fwd ? -22 : 22;
      g.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateX(" + dx + "px)" }], { duration: 180, easing: "ease-in" }).onfinish = () => g.remove();
      who.animate([{ opacity: 0, transform: "translateX(" + (-dx) + "px)" }, { opacity: 1, transform: "none" }], { duration: 240, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    q(".nmt").textContent = done ? "همه‌ی کالاهای لیست اعمال شد" : (it.name || "");
    q(".nmt").title = done ? "" : (it.name || "");
    q(".cap").textContent = faN(Math.min(idx + 1, total)) + "/" + faN(total);
    q(".trk i").style.width = Math.round((total ? idx / total : 0) * 100) + "%";
    q('[data-a="prev"]').disabled = idx <= 0;
    q('[data-a="skip"]').disabled = done;
    const go = root.querySelector(".go");
    go.dataset.a = done ? "restart" : "apply";
    go.textContent = done ? "از اول" : "اعمال";
  }
  function ensureIcon() {
    if (!isTargetPage()) { if (document.getElementById(BTN_ID) || document.getElementById(PROG_ID) || panelOpen || mgrOpen) cleanupIcon(); return false; }
    const bar = document.querySelector('[data-action-list="true"]');
    if (!bar) return false;
    if (!bar.querySelector("#" + BTN_ID)) {
      document.querySelectorAll("#" + BTN_ID).forEach((el) => el.remove());
      bar.appendChild(makeBtn(bar));
    }
    updateProgress();
    return true;
  }
  onState(() => { updateProgress(); if (panelApi && panelOpen) panelApi.render(); if (mgrApi && mgrOpen) mgrApi.render(); });
  let pending = false;
  const schedule = () => { if (pending) return; pending = true; requestAnimationFrame(() => { pending = false; try { ensureIcon(); } catch (e) {} }); };
  loadState(); ensureIcon();
  window.addEventListener("hashchange", schedule);
  window.addEventListener("popstate", schedule);
  window.addEventListener("resize", schedule);
  window.addEventListener("scroll", schedule, true);
  new MutationObserver(schedule).observe(document.documentElement, { childList: true, subtree: true });

})();
