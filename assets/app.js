/* CMAM student management + ID card printing */
(function () {
  'use strict';
  var S = { students: [], settings: {}, tab: 'students', q: '', fClass: '', fSection: '', fStatus: '', sort: 'class', sortDir: 1, sel: new Set() };
  var $app = document.getElementById('app');
  document.body.insertAdjacentHTML('afterbegin', CMCard.sharedDefs());

  /* ---------- fonts ---------- */
  var FONT_OPTS = [['SolaimanLipi', 'SolaimanLipi'], ['Nikosh', 'Nikosh'], ['Hind Siliguri', 'Hind Siliguri'], ['Noto Serif Bengali', 'Noto Serif Bengali (মোটা ক্যালিগ্রাফিক)'], ['Baloo Da 2', 'Baloo Da 2 (গোলাকার মোটা)']];
  function applyFonts() {
    var st = S.settings, css = '';
    ['SolaimanLipi', 'Nikosh'].forEach(function (n) {
      var src = (st['font_' + n] ? "url('" + st['font_' + n] + "'), " : '') + "local('" + n + "'), local('" + n + " Regular')";
      css += "@font-face{font-family:'" + n + "';src:" + src + ";font-weight:100 900;font-display:block}";
    });
    var el = document.getElementById('font-style');
    if (!el) { el = document.createElement('style'); el.id = 'font-style'; document.head.appendChild(el); }
    el.textContent = css;
    var fam = function (n) { return "'" + (n || 'SolaimanLipi') + "', 'Hind Siliguri'"; };
    CMCard.setFonts(fam(st.font_body), fam(st.font_title));
    ['SolaimanLipi', 'Nikosh'].forEach(function (n) { document.fonts.load("16px '" + n + "'", 'অআ').catch(function () { }); });
  }

  function fontInstalled(n) {
    var c = document.createElement('canvas').getContext('2d'), t = 'আমার সোনার বাংলা আমি তোমায় ভালোবাসি';
    c.font = "40px monospace"; var a = c.measureText(t).width;
    c.font = "40px '" + n + "', monospace"; return Math.abs(c.measureText(t).width - a) > 1;
  }

  /* ---------- helpers ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function toast(msg, ms) {
    var t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, ms || 2600);
  }
  function api(action, body) {
    var opt = { method: 'POST', credentials: 'same-origin' };
    if (body instanceof FormData) opt.body = body; else { opt.body = JSON.stringify(body || {}); opt.headers = { 'Content-Type': 'application/json' }; }
    return fetch('api.php?a=' + action, opt).then(function (r) {
      return r.json().catch(function () { return { error: 'সার্ভার উত্তর দেয়নি (' + r.status + ')' }; }).then(function (j) {
        if (r.status === 401 && j.error === 'login') { showLogin(); throw new Error('login'); }
        if (j.error) { toast('⚠ ' + j.error, 4000); throw new Error(j.error); }
        return j;
      });
    });
  }
  var BN = '০১২৩৪৫৬৭৮৯';
  function toEn(s) { return String(s == null ? '' : s).replace(/[০-৯]/g, function (d) { return BN.indexOf(d); }); }
  function classList() {
    return String(S.settings.classes || '').split(/\r?\n/).map(function (l) { return l.split('=')[0].trim(); }).filter(Boolean);
  }
  function classOrder(c) { var i = classList().indexOf(c); return i < 0 ? 999 : i; }
  function photoUrl(s) { return s.photo ? 'uploads/photos/' + encodeURIComponent(s.photo) : ''; }
  function padRoll(r) { r = toEn(r).trim(); return /^\d$/.test(r) ? '0' + r : r; }
  function cardData(s) {
    var cls = s['class'] || '';
    if (S.settings.show_section && s.section) cls += ' (' + s.section + ')';
    return { name: s.name_bn || s.name_en || '', father: s.father || '', id: s.student_id || '', cls: cls, roll: padRoll(s.roll), session: s.session || S.settings.default_session, mobile: toEn(s.mobile), photo: photoUrl(s), pos: s.photo_pos || '' };
  }
  var qrCache = { text: null, url: '' };
  /* QR on the back: a contact card (vCard) with madrasa name, address, phone, email, web,
     unless a custom text/link is set in Settings or a QR image is uploaded */
  function qrPayload(c) {
    var t = (c.qr_text || '').trim(), w = (c.web || '').trim();
    if (t && !/^auto$/i.test(t) && t.replace(/^https?:\/\//, '').replace(/\/$/, '') !== w.replace(/^https?:\/\//, '')) return t;
    var e = function (v) { return String(v || '').replace(/([,;\\])/g, '\\$1'); };
    var name = (c.name1 + ' ' + c.name2).trim();
    return ['BEGIN:VCARD', 'VERSION:3.0', 'FN:' + e(name), 'ADR;TYPE=WORK:;;' + e(c.address) + ';;;;', 'TEL;TYPE=WORK:' + toEn(c.phone || ''), 'EMAIL:' + (c.email || ''), 'URL:' + (w && !/^https?:/.test(w) ? 'https://' + w : w), 'END:VCARD'].join('\n');
  }
  function cardCfg() {
    var c = Object.assign({}, S.settings);
    c.card_theme = 'final';
    if (!c.qr) {
      var txt = qrPayload(c);
      if (qrCache.text !== txt) {
        qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
        var q = qrcode(0, 'L'); q.addData(txt, 'Byte'); q.make();
        var svg = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
        qrCache = { text: txt, url: 'data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg))) };
      }
      c.qr = qrCache.url;
    }
    return c;
  }
  function issues(s) {
    var a = [];
    if (s.needs_check == 1) a.push(['w', 'যাচাই দরকার']);
    if (!s.photo) a.push(['r', 'ছবি নেই']);
    if (!s.student_id) a.push(['r', 'আইডি নেই']);
    if (!s['class']) a.push(['r', 'শ্রেণি নেই']);
    return a;
  }


  /* ---------- icons (stroke, 24 grid) ---------- */
  var ICO = {
    users: '<path d="M16 19v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 17.5V19"/><circle cx="10" cy="7.5" r="3.5"/><path d="M20 19v-1.5a3.5 3.5 0 0 0-2.5-3.35M15.5 4.2a3.5 3.5 0 0 1 0 6.6"/>',
    print: '<path d="M7 9V3.5h10V9"/><rect x="3.5" y="9" width="17" height="8" rx="2"/><path d="M7 14h10v6.5H7z"/>',
    swap: '<path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    out: '<path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4M10 16l-4-4 4-4M6 12h10"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>',
    barcode: '<path d="M4 6v12M7 6v12M10.5 6v12M13 6v12M17 6v12M20 6v12"/>',
    card: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="11" r="2"/><path d="M5.8 16c.5-1.4 1.5-2 2.7-2s2.2.6 2.7 2M14 10h4M14 13.5h3"/>',
    photo: '<path d="M7 20v-1a5 5 0 0 1 10 0v1"/><circle cx="12" cy="9.5" r="3.5"/><rect x="3.5" y="3" width="17" height="18" rx="2.5"/>',
    copy: '<rect x="8.5" y="8.5" width="12" height="12" rx="2"/><path d="M15.5 8.5V5.5a2 2 0 0 0-2-2h-8a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h3"/>',
    down: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
    up: '<path d="M12 16V5M7 9.5l5-5 5 5M5 20h14"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h7a1.5 1.5 0 0 0 1.5-1.5L18 7M9 7V4.5h6V7"/>',
    edit: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4zM13.5 6.5l4 4"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    folder: '<path d="M3.5 7.5a2 2 0 0 1 2-2H10l2 2.5h6.5a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>',
    sheet: '<rect x="4" y="3.5" width="16" height="17" rx="2"/><path d="M4 9h16M4 14.5h16M10 9v11.5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    cal: '<rect x="3.5" y="5" width="17" height="15.5" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4M9 15l2 2 4-4"/>',
    shield: '<path d="M12 3.5l7 2.8v5.2c0 4.3-3 7.7-7 9-4-1.3-7-4.7-7-9V6.3z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    restore: '<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4.5v4h4"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
    user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M5 20a7 7 0 0 1 14 0"/>',
    verify: '<rect x="4" y="3.5" width="16" height="17" rx="2"/><path d="M8.5 12.2l2.3 2.3 4.7-4.7"/>',
    doc: '<path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z"/><path d="M14 3.5v5h5M8.5 13h7M8.5 16.5h5"/>'
  };
  function ic(n) { return '<span class="ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (ICO[n] || '') + '</svg></span>'; }
  /* swap the emoji glyphs used in button / heading text for line icons */
  var EMO = [['📊', 'sheet'], ['🎓', 'up'], ['🛡', 'shield'], ['♻', 'restore'], ['🕘', 'clock'], ['👤', 'user'], ['🔍', 'verify'], ['🪪', 'card'], ['🖼', 'photo'], ['📷', 'photo'], ['⧉', 'copy'], ['⬇', 'down'], ['⬆', 'up'], ['🗑', 'trash'], ['✏️', 'edit'], ['✎', 'edit'], ['＋', 'plus'], ['🖨', 'print'], ['📁', 'folder'], ['✔', 'check'], ['📄', 'doc']];
  function iconize(root) {
    if (!root.querySelectorAll) return;
    root.querySelectorAll('button, h2, h3, label, .btn, a.btn').forEach(function (el) {
      for (var i = 0; i < el.childNodes.length; i++) {
        var n = el.childNodes[i];
        if (n.nodeType !== 3) continue;
        var t = n.nodeValue, hit = null;
        for (var k = 0; k < EMO.length; k++) if (t.indexOf(EMO[k][0]) >= 0) { hit = EMO[k]; break; }
        if (!hit) continue;
        var parts = t.split(hit[0]);
        var frag = document.createElement('span'); frag.innerHTML = esc(parts[0]) + ic(hit[1]) + esc(parts.slice(1).join(hit[0]).replace(/^\s+/, el.textContent.trim() === hit[0] ? '' : ' ').replace(/^\uFE0F/, ''));
        while (frag.firstChild) el.insertBefore(frag.firstChild, n);
        el.removeChild(n); i = -1;
      }
    });
  }
  new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) { iconize(n); if (n.matches && n.matches('button,h2,h3,label')) iconize(n.parentNode); } }); }); }).observe(document.body, { childList: true, subtree: true });

  /* ---------- login ---------- */
  function showLogin() {
    var st = S.settings || {};
    $app.innerHTML = '<div class="login-wrap"><div class="login-art"><div class="bigarch"><div class="lg">' + (st.logo ? '<img src="' + esc(st.logo) + '" alt="">' : CMCard.logoSvg()) + '</div>' +
      '<h1>চৌমুহনী মাহমুদিয়া<br>আলিম মাদ্রাসা</h1><p>আহাম্মদপুর, চরফ্যাশন, ভোলা</p></div>' +
      '<div class="cap">শিক্ষার্থীর তথ্য, ছবি আর আইডি কার্ড এক জায়গায়।</div></div>' +
      '<div class="login"><form id="lf"><h2>লগইন</h2><p>শিক্ষার্থী ব্যবস্থাপনায় প্রবেশ করতে ইউজারনেম আর পাসওয়ার্ড দিন।</p>' +
      '<label for="un">ইউজারনেম</label><input id="un" autocomplete="username" autocapitalize="off" spellcheck="false" value="' + esc(localStorage.getItem('cmam_last_user') || '') + '" placeholder="admin">' +
      '<label for="pw">পাসওয়ার্ড</label><input type="password" id="pw" autocomplete="current-password">' +
      '<button class="btn pri">প্রবেশ করুন</button></form></div></div>';
    document.getElementById('lf').onsubmit = function (e) {
      e.preventDefault();
      var un = document.getElementById('un').value.trim();
      api('login', { username: un, password: document.getElementById('pw').value }).then(function () { localStorage.setItem('cmam_last_user', un); return load(); }).catch(function () { });
    };
    document.getElementById(document.getElementById('un').value ? 'pw' : 'un').focus();
  }
  function load() {
    return api('bootstrap').then(function (j) {
      S.students = j.students; S.settings = j.settings; S.user = j.user || { role: 'admin', username: 'admin' }; S.trashCount = j.trash_count || 0;
      if (!isAdmin() && (S.tab === 'settings' || S.tab === 'system')) S.tab = 'students';
      applyFonts();
      render();
      fetch('api.php?a=me', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (m) {
        if (m.default_password) toast('নিরাপত্তার জন্য সিস্টেম পাতা থেকে admin এর পাসওয়ার্ড বদলে নিন (এখন admin123)', 5000);
      });
    });
  }

  /* ---------- layout ---------- */
  var PAGES = {
    students: ['শিক্ষার্থী', 'users', 'নাম, রোল বা আইডি দিয়ে খুঁজুন, তথ্য ঠিক করুন, কার্ড প্রিন্ট করুন।'],
    attend: ['হাজিরা', 'cal', 'কার্ড স্ক্যান করে বা ক্লিক করে উপস্থিতি নিন, মাসিক রিপোর্ট দেখুন।'],
    print: ['প্রিন্ট', 'print', 'পুরো শ্রেণির আইডি কার্ড বা পাসপোর্ট ছবি এক ক্লিকে প্রিন্ট করুন।'],
    data: ['ইমপোর্ট ও এক্সপোর্ট', 'swap', 'এক্সেল থেকে তথ্য আনুন, এক্সেলে নামান, ছবি একসাথে বসান।'],
    settings: ['সেটিংস', 'gear', 'কার্ডের লেখা, লোগো, স্বাক্ষর, ফন্ট, প্রত্যয়নের লেখা।'],
    system: ['সিস্টেম', 'shield', 'ব্যাকআপ, ইউজার, কাজের লগ আর ট্র্যাশ।']
  };
  var ADMIN_PAGES = ['settings', 'system'];
  function isAdmin() { return !S.user || S.user.role === 'admin'; }
  function render() {
    var st = S.settings;
    var logo = st.logo ? '<img src="' + esc(st.logo) + '" alt="">' : CMCard.logoSvg();
    var pg = PAGES[S.tab];
    $app.innerHTML = '<div class="shell"><aside class="side"><div class="brand"><div class="arch">' + logo + '</div><div><h1>' + esc(st.name1) + '<br>' + esc(st.name2) + '</h1><small>শিক্ষার্থী ব্যবস্থাপনা ও আইডি কার্ড</small></div></div>' +
      '<nav class="nav">' + Object.keys(PAGES).filter(function (k) { return isAdmin() || ADMIN_PAGES.indexOf(k) < 0; }).map(function (k) { return '<button data-tab="' + k + '" class="' + (S.tab === k ? 'on' : '') + '"' + (S.tab === k ? ' aria-current="page"' : '') + '>' + ic(PAGES[k][1]) + '<span>' + PAGES[k][0] + '</span></button>'; }).join('') + '</nav>' +
      '<div class="side-foot"><span>' + (S.user ? '<b class="who">' + esc(S.user.username) + '</b> · ' + (S.user.role === 'admin' ? 'অ্যাডমিন' : 'অপারেটর') + '<br>' : '') + 'শিক্ষাবর্ষ ' + esc(toBn(st.default_session || '')) + '</span><button id="logout" title="লগআউট">' + ic('out') + '<span>লগআউট</span></button></div></aside>' +
      '<main class="main"><header class="phead"><div><h2>' + pg[0] + '</h2><p>' + pg[2] + '</p></div><div class="acts" id="pacts"></div></header><div class="wrap" id="main"></div></main></div>';
    $app.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { S.tab = b.dataset.tab; render(); window.scrollTo(0, 0); }; });
    document.getElementById('logout').onclick = function () { api('logout').then(showLogin); };
    document.body.classList.toggle('is-operator', !isAdmin());
    ({ students: renderStudents, attend: renderAttend, print: renderPrintTab, data: renderData, settings: renderSettings, system: renderSystem })[S.tab]();
  }
  function toBn(v) { return String(v).replace(/\d/g, function (d) { return '০১২৩৪৫৬৭৮৯'[d]; }); }

  /* ---------- students list ---------- */
  function filtered() {
    var q = S.q.trim().toLowerCase(), qe = toEn(q);
    var list = S.students.filter(function (s) {
      if (S.fClass && s['class'] !== S.fClass) return false;
      if (S.fSection && (s.section || '') !== S.fSection) return false;
      if (S.fStatus === 'check' && s.needs_check != 1) return false;
      if (S.fStatus === 'nophoto' && s.photo) return false;
      if (S.fStatus === 'ok' && issues(s).length) return false;
      if (!q) return true;
      if (/^\d{1,3}$/.test(qe)) return toEn(s.roll).trim() === qe || toEn(s.roll).trim() === String(+qe);
      var hay = [s.name_bn, s.name_en, s.father, s.mother, s.student_id, s.mobile, s.roll, s.excel_serial].join(' ').toLowerCase();
      if (hay.indexOf(q) >= 0 || toEn(hay).indexOf(qe) >= 0) return true;
      return toEn(s.roll).trim() === qe;
    });
    var k = S.sort, d = S.sortDir;
    list.sort(function (a, b) {
      var r;
      if (k === 'class') r = classOrder(a['class']) - classOrder(b['class']) || (a.class_serial || 9999) - (b.class_serial || 9999);
      else if (k === 'roll') r = (+toEn(a.roll) || 9999) - (+toEn(b.roll) || 9999);
      else r = String(a[k] || '').localeCompare(String(b[k] || ''), 'bn');
      return r * d || a.id - b.id;
    });
    return list;
  }

  function renderStudents() {
    var m = document.getElementById('main');
    var all = S.students;
    var nCheck = all.filter(function (s) { return s.needs_check == 1; }).length;
    var nNoPhoto = all.filter(function (s) { return !s.photo; }).length;
    var byClass = {};
    all.forEach(function (s) { var c = s['class'] || '—'; byClass[c] = (byClass[c] || 0) + 1; });
    var classes = classList();
    var sections = Array.from(new Set(all.map(function (s) { return s.section || ''; }).filter(Boolean))).sort();
    var on = function (cond) { return cond ? ' on' : ''; };
    document.getElementById('pacts').innerHTML = (nCheck ? '<button class="btn" id="vstart">' + ic('verify') + 'এক এক করে যাচাই (' + toBn(nCheck) + ')</button>' : '') + '<button class="btn pri" id="add">' + ic('plus') + 'নতুন শিক্ষার্থী</button>';
    m.innerHTML =
      '<div class="stats"><span class="stat total"><b>' + toBn(all.length) + '</b> জন</span>' +
      '<button class="stat' + on(!S.fClass && !S.fStatus) + '" data-st="">সব</button>' +
      Object.keys(byClass).sort(function (a, b) { return classOrder(a) - classOrder(b); }).map(function (c) {
        var v = c === '—' ? '' : c;
        return '<button class="stat' + on(v && S.fClass === v) + '" data-cl="' + esc(v) + '">' + esc(c === '—' ? 'শ্রেণি নেই' : c) + ' <b>' + toBn(byClass[c]) + '</b></button>';
      }).join('') +
      '<span class="stat-sep"></span>' +
      '<button class="stat warn' + on(S.fStatus === 'check') + '" data-st="check">যাচাই দরকার <b>' + toBn(nCheck) + '</b></button>' +
      '<button class="stat bad' + on(S.fStatus === 'nophoto') + '" data-st="nophoto">ছবি নেই <b>' + toBn(nNoPhoto) + '</b></button></div>' +
      '<div class="bar"><div class="search">' + ic('search') + '<input type="search" id="q" placeholder="নাম, রোল, আইডি বা মোবাইল" aria-label="শিক্ষার্থী খুঁজুন" value="' + esc(S.q) + '"><span class="scan">' + ic('barcode') + 'স্ক্যান করুন</span></div>' +
      '<select id="fc" aria-label="শ্রেণি"><option value="">সব শ্রেণি</option>' + classes.map(function (c) { return '<option' + (S.fClass === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<select id="fs" aria-label="শাখা"><option value="">সব শাখা</option>' + sections.map(function (c) { return '<option' + (S.fSection === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      '<select id="ft" aria-label="অবস্থা"><option value="">সব অবস্থা</option><option value="check">যাচাই দরকার</option><option value="nophoto">ছবি নেই</option><option value="ok">সম্পূর্ণ তথ্য</option></select></div>' +
      '<div class="selbar" id="selbar"><span class="cnt" id="selcnt"></span>' +
      '<button class="btn gold" id="pcard">' + ic('card') + 'আইডি কার্ড প্রিন্ট</button><button class="btn" id="ppass">' + ic('photo') + 'পাসপোর্ট ছবি</button>' +
      '<button class="btn" id="pdl">' + ic('down') + 'ছবি ডাউনলোড</button><button class="btn" id="pcopy">' + ic('copy') + 'কপি</button><button class="btn" id="pxls">' + ic('sheet') + 'এক্সেল</button><button class="btn red" id="pdel">' + ic('trash') + 'ডিলিট</button></div>' +
      '<div id="tbl"></div>';
    document.getElementById('ft').value = S.fStatus;
    var q = document.getElementById('q');
    q.oninput = function () { S.q = q.value; drawTable(); scanCheck(q, false); };
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter') scanCheck(q, true); });
    document.getElementById('fc').onchange = function (e) { S.fClass = e.target.value; drawTable(); };
    document.getElementById('fs').onchange = function (e) { S.fSection = e.target.value; drawTable(); };
    document.getElementById('ft').onchange = function (e) { S.fStatus = e.target.value; drawTable(); };
    m.querySelectorAll('[data-st]').forEach(function (el) { el.onclick = function () { S.fStatus = el.dataset.st; S.fClass = ''; renderStudents(); }; });
    m.querySelectorAll('[data-cl]').forEach(function (el) { el.onclick = function () { S.fClass = el.dataset.cl; S.fStatus = ''; renderStudents(); }; });
    document.getElementById('add').onclick = function () { openEdit(null); };
    var vs = document.getElementById('vstart'); if (vs) vs.onclick = function () { openVerify(); };
    document.getElementById('pcard').onclick = function () { openCardPrint(targets()); };
    document.getElementById('ppass').onclick = function () { openPassportPrint(targets()); };
    document.getElementById('pcopy').onclick = function () { copyRows(targets()); };
    document.getElementById('pdl').onclick = function () { downloadPhotos(targets()); };
    document.getElementById('pxls').onclick = function () { exportExcel(targets()); };
    document.getElementById('pdel').onclick = function () { deleteStudents(selectedList()); };
    drawTable();
  }
  function selectedList() { return S.students.filter(function (s) { return S.sel.has(s.id); }); }
  /* selection if any, else what is on screen */
  function targets() { var s = selectedList(); return s.length ? s : filtered(); }

  function drawTable() {
    var list = filtered();
    var cnt = document.getElementById('selcnt');
    cnt.textContent = S.sel.size ? toBn(S.sel.size) + ' জন বাছাই করা হয়েছে' : 'তালিকার ' + toBn(list.length) + ' জনের জন্য';
    document.getElementById('selbar').classList.toggle('has', S.sel.size > 0);
    document.getElementById('pdel').disabled = !S.sel.size;
    var cols = [['', ''], ['', ''], ['photo', 'ছবি'], ['student_id', 'আইডি'], ['name_bn', 'নাম'], ['father', 'পিতার নাম'], ['class', 'শ্রেণি'], ['section', 'শাখা'], ['roll', 'রোল'], ['mobile', 'মোবাইল'], ['', 'অবস্থা'], ['', '']];
    if (!list.length) { document.getElementById('tbl').innerHTML = '<div class="empty">কোনো শিক্ষার্থী পাওয়া যায়নি</div>'; return; }
    var h = '<table class="list"><thead><tr>' + cols.map(function (c, i) {
      if (i === 0) return '<th style="width:30px"><input type="checkbox" id="ckall" aria-label="তালিকার সবাই"></th>';
      if (i === 1) return '<th style="width:96px"></th>';
      var arrow = S.sort === c[0] ? (S.sortDir > 0 ? ' ▲' : ' ▼') : '';
      return '<th data-sort="' + c[0] + '">' + c[1] + arrow + '</th>';
    }).join('') + '</tr></thead><tbody>';
    list.forEach(function (s) {
      var p = photoUrl(s);
      h += '<tr data-id="' + s.id + '" class="' + (S.sel.has(s.id) ? 'sel' : '') + '">' +
        '<td><input type="checkbox" class="ck"' + (S.sel.has(s.id) ? ' checked' : '') + '></td>' +
        '<td><button class="btn sm cert" data-act="cert" title="প্রত্যয়নপত্র তৈরি করুন">' + ic('doc') + 'প্রত্যয়ন</button></td>' +
        '<td>' + (p ? '<img class="th" loading="lazy" src="' + p + '">' : '<div class="noimg">ছবি<br>নেই</div>') + '</td>' +
        '<td class="id">' + esc(s.student_id || '—') + '</td>' +
        '<td class="nm"><b>' + esc(s.name_bn) + '</b><small>' + esc(s.name_en) + '</small></td>' +
        '<td>' + esc(s.father) + '</td><td>' + esc(s['class']) + '</td><td>' + esc(s.section) + '</td>' +
        '<td>' + esc(s.roll) + '</td><td class="mono">' + esc(s.mobile) + '</td>' +
        '<td>' + issues(s).map(function (t) { return '<span class="tag ' + t[0] + '">' + t[1] + '</span>'; }).join('') + '</td>' +
        '<td class="acts"><button class="btn sm" data-act="edit">' + ic('edit') + 'এডিট</button> <button class="btn sm" data-act="view" title="কার্ড দেখুন" aria-label="কার্ড দেখুন">' + ic('card') + '</button> <button class="btn sm" data-act="copy" title="কপি" aria-label="কপি">' + ic('copy') + '</button></td></tr>';
    });
    h += '</tbody></table>';
    var tbl = document.getElementById('tbl');
    tbl.innerHTML = h;
    var all = document.getElementById('ckall');
    all.checked = list.every(function (s) { return S.sel.has(s.id); });
    all.onchange = function () { list.forEach(function (s) { all.checked ? S.sel.add(s.id) : S.sel.delete(s.id); }); drawTable(); };
    tbl.querySelectorAll('th[data-sort]').forEach(function (th) {
      if (!th.dataset.sort || th.dataset.sort === 'photo') return;
      th.onclick = function () { var k = th.dataset.sort; S.sortDir = S.sort === k ? -S.sortDir : 1; S.sort = k; drawTable(); };
    });
    tbl.querySelector('tbody').onclick = function (e) {
      var tr = e.target.closest('tr'); if (!tr) return;
      var s = S.students.find(function (x) { return x.id == tr.dataset.id; });
      var act = e.target.closest('[data-act]');
      if (e.target.classList.contains('ck')) { e.target.checked ? S.sel.add(s.id) : S.sel.delete(s.id); tr.classList.toggle('sel', e.target.checked); drawTableCount(); return; }
      if (act && act.dataset.act === 'view') return openView(s);
      if (act && act.dataset.act === 'copy') return copyOne(s);
      if (act && act.dataset.act === 'edit') return openEdit(s);
      if (act && act.dataset.act === 'cert') return openCertificate(s);
      if (act) return;
      // clicking anywhere else on the row selects / unselects it
      var ck = tr.querySelector('.ck'); ck.checked = !ck.checked;
      ck.checked ? S.sel.add(s.id) : S.sel.delete(s.id); tr.classList.toggle('sel', ck.checked); drawTableCount();
    };
  }
  function drawTableCount() {
    document.getElementById('selcnt').textContent = S.sel.size ? toBn(S.sel.size) + ' জন বাছাই করা হয়েছে' : 'তালিকার ' + toBn(filtered().length) + ' জনের জন্য';
    document.getElementById('selbar').classList.toggle('has', S.sel.size > 0);
    document.getElementById('pdel').disabled = !S.sel.size;
  }

  /* ---------- modal ---------- */
  function modal(html, wide) {
    var bg = document.createElement('div'); bg.className = 'modal-bg';
    bg.innerHTML = '<div class="modal" style="' + (wide ? '' : 'width:min(640px,100%)') + '">' + html + '</div>';
    document.body.appendChild(bg);
    bg.addEventListener('mousedown', function (e) { if (e.target === bg) bg.remove(); });
    return bg;
  }

  /* barcode scanner: the card barcode holds the student ID; a scan into the search box opens the student's info */
  var lastScan = '';
  function scanCheck(q, enter) {
    var v = toEn(q.value).trim();
    if (!/^\d{6,7}$/.test(v)) { lastScan = ''; return; }
    var s = S.students.find(function (x) { return toEn(x.student_id || '') === v; });
    if (!s || (!enter && lastScan === v)) return;
    lastScan = v; openScan(s);
    if (enter) { q.value = ''; S.q = ''; drawTable(); }
  }
  function openScan(s) {
    document.querySelectorAll('.modal-bg.scan').forEach(function (m) { m.remove(); });
    var row = function (k, v) { return '<tr><th style="text-align:left;padding:6px 14px 6px 0;color:#6b5d3c;font-weight:500">' + k + '</th><td style="padding:6px 0;font-weight:700">' + esc(v || '—') + '</td></tr>'; };
    var ph = photoUrl(s);
    var bg = modal('<div style="text-align:center;border-bottom:2px solid #c99a32;padding-bottom:10px;margin-bottom:14px"><div style="font-size:22px;font-weight:800;color:#0b4f2b">' + esc(S.settings.name1 + ' ' + S.settings.name2) + '</div><div style="color:#55625a">' + esc(S.settings.address) + '</div></div>' +
      '<div style="display:flex;gap:18px;align-items:flex-start">' + (ph ? '<img src="' + ph + '" style="width:120px;border-radius:10px;border:3px solid #c99a32">' : '') +
      '<table style="font-size:18px">' + row('নাম', s.name_bn || s.name_en) + row('স্টুডেন্ট আইডি', s.student_id) + row('শ্রেণি', (s['class'] || '') + (s.section ? ' (' + s.section + ')' : '')) + row('রোল', s.roll) + row('পিতার নাম', s.father) + row('মোবাইল', toEn(s.mobile)) + '</table></div>' +
      '<div class="foot"><button class="btn" data-x="card">🪪 কার্ড দেখুন</button><button class="btn" data-x="edit">✏️ এডিট</button><button class="btn gold" data-x="close">বন্ধ</button></div>');
    bg.classList.add('scan');
    bg.querySelector('[data-x=close]').onclick = function () { bg.remove(); };
    bg.querySelector('[data-x=card]').onclick = function () { bg.remove(); openView(s); };
    bg.querySelector('[data-x=edit]').onclick = function () { bg.remove(); openEdit(s); };
  }

  function openView(s) {
    var bg = modal('<h2>' + esc(s.name_bn) + ' — আইডি কার্ড</h2><div class="cards-pair"><div class="preview-card">' + CMCard.front(cardData(s), cardCfg()) + '</div><div class="preview-card">' + CMCard.back(cardCfg()) + '</div></div>' +
      '<div class="foot"><button class="btn" data-x="pass">🖼 পাসপোর্ট ছবি প্রিন্ট</button><button class="btn gold" data-x="print">🪪 এই কার্ড প্রিন্ট</button><button class="btn" data-x="close">বন্ধ</button></div>', true);
    document.fonts.ready.then(function () { CMCard.fitTexts(bg); });
    bg.querySelector('[data-x=close]').onclick = function () { bg.remove(); };
    bg.querySelector('[data-x=print]').onclick = function () { bg.remove(); openCardPrint([s]); };
    bg.querySelector('[data-x=pass]').onclick = function () { bg.remove(); openPassportPrint([s]); };
  }

  var FIELDS = [
    ['name_bn', 'শিক্ষার্থীর নাম (বাংলা) *'], ['name_en', 'Student Name (English)'],
    ['father', 'পিতার নাম'], ['mother', 'মাতার নাম'],
    ['class', 'শ্রেণি *', 'class'], ['section', 'শাখা'],
    ['roll', 'রোল'], ['mobile', 'অভিভাবকের মোবাইল'],
    ['session', 'শিক্ষাবর্ষ'], ['blood_group', 'রক্তের গ্রুপ', 'blood'],
    ['gender', 'ছাত্র / ছাত্রী', 'gender'], ['village', 'গ্রাম'],
    ['ward', 'ওয়ার্ড নং'], ['post_office', 'ডাকঘর (কোডসহ, যেমন নুরাবাদ - ৮৩৪০)'],
    ['upazila', 'উপজেলা'], ['district', 'জেলা'], ['dob', 'জন্ম তারিখ (যেমন ০৫/০৩/২০১৪)']
  ];
  function genderOf(s) {
    if (s.gender) return s.gender;
    return /^\s*(মোসা|মোছা|মোসাম্মত|মোছাম্মৎ|মিস|মিসেস|কুমারী|Mst|Mosa|Most)/i.test(s.name_bn || s.name_en || '') ? 'ছাত্রী' : 'ছাত্র';
  }
  function openEdit(s) {
    var isNew = !s;
    s = s || { session: S.settings.default_session, needs_check: 0, id_manual: 0 };
    var f = '<div class="form">';
    FIELDS.forEach(function (fd) {
      var v = s[fd[0]] == null ? '' : s[fd[0]];
      if (fd[2] === 'class') {
        var cl = classList(); if (v && cl.indexOf(v) < 0) cl.push(v);
        f += '<label>' + fd[1] + '<select name="class"><option value="">— বাছাই করুন —</option>' + cl.map(function (c) { return '<option' + (c === v ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>';
      } else if (fd[2] === 'gender') {
        var gv = v || (isNew ? '' : genderOf(s));
        f += '<label>' + fd[1] + '<select name="gender"><option value=""></option>' + ['ছাত্র', 'ছাত্রী'].map(function (b) { return '<option' + (b === gv ? ' selected' : '') + '>' + b + '</option>'; }).join('') + '</select></label>';
      } else if (fd[2] === 'blood') {
        f += '<label>' + fd[1] + '<select name="blood_group">' + ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(function (b) { return '<option' + (b === v ? ' selected' : '') + '>' + b + '</option>'; }).join('') + '</select></label>';
      } else f += '<label>' + fd[1] + '<input name="' + fd[0] + '" value="' + esc(v) + '"></label>';
    });
    f += '<label>স্টুডেন্ট আইডি<input name="student_id" value="' + esc(s.student_id || '') + '"' + (s.id_manual == 1 ? '' : ' readonly style="background:#f3f6f4"') + '></label>' +
      '<label class="chk" style="align-self:end"><input type="checkbox" name="id_manual"' + (s.id_manual == 1 ? ' checked' : '') + '> নিজে আইডি লিখব (অটো বন্ধ)</label>' +
      '<label class="full">মন্তব্য<textarea name="remarks" rows="2">' + esc(s.remarks || '') + '</textarea></label>' +
      '<label class="chk full"><input type="checkbox" name="needs_check"' + (s.needs_check == 1 ? ' checked' : '') + '> তথ্য যাচাই দরকার (যাচাই হলে টিক তুলে দিন)</label>' +
      '<input type="hidden" name="photo_pos" value="' + esc(s.photo_pos || '') + '"></div>';
    var right = '<div><div class="preview-card" id="pv" title="ছবি ড্র্যাগ করে সরান"></div>' +
      '<div class="pos-bar"><span>✥ কার্ডে ছবি ড্র্যাগ করে সরান</span><label>জুম <input type="range" id="pzoom" min="0.8" max="1.8" step="0.01"></label><button class="btn sm" id="preset" type="button">রিসেট</button></div>' +
      '<div class="photo-box">' +
      '<img id="pimg" src="' + (photoUrl(s) || 'data:image/gif;base64,R0lGODlhAQABAAAAACw=') + '"><div><input type="file" id="pfile" accept="image/*" style="display:none">' +
      '<button class="btn" id="pbtn">📷 ছবি ' + (s.photo ? 'বদলান' : 'দিন') + '</button>' + (s.photo ? ' <a class="btn" style="text-decoration:none;margin-top:6px" href="' + hiresUrl(s) + '&dl=1">⬇ ডাউনলোড</a>' : '') + '<div style="font-size:12px;color:var(--mut);margin-top:4px">নীল ব্যাকগ্রাউন্ড, পাসপোর্ট সাইজ</div></div></div></div>';
    var bg = modal('<h2>' + (isNew ? 'নতুন শিক্ষার্থী' : 'তথ্য এডিট — ' + esc(s.name_bn)) + '</h2><div class="edit-grid">' + f + right + '</div>' +
      '<div class="foot">' + (isNew ? '' : '<button class="btn red" data-x="del" style="margin-right:auto">🗑 ডিলিট</button>') +
      '<button class="btn" data-x="close">বাতিল</button><button class="btn pri" data-x="save">✔ সেভ করুন</button></div>', true);
    var form = bg.querySelector('.form');
    var newPhoto = null;
    function vals() {
      var o = {};
      form.querySelectorAll('input,select,textarea').forEach(function (el) { o[el.name] = el.type === 'checkbox' ? (el.checked ? 1 : 0) : el.value.trim(); });
      return o;
    }
    function preview() {
      var o = Object.assign({}, s, vals());
      if (newPhoto) o.photo = null;
      var d = cardData(o);
      if (newPhoto) d.photo = newPhoto.url;
      bg.querySelector('#pv').innerHTML = CMCard.front(d, cardCfg());
      CMCard.fitTexts(bg.querySelector('#pv'));
    }
    form.addEventListener('input', preview);
    form.querySelector('[name=id_manual]').onchange = function (e) {
      var inp = form.querySelector('[name=student_id]');
      inp.readOnly = !e.target.checked; inp.style.background = e.target.checked ? '' : '#f3f6f4';
    };
    document.fonts.ready.then(preview);
    // photo position: drag on the card preview, zoom with slider or mouse wheel
    var posIn = form.querySelector('[name=photo_pos]'), zIn = bg.querySelector('#pzoom');
    function getPos() { var a = String(posIn.value || '').split(',').map(Number); return [a[0] || 0, a[1] || 0, a[2] > 0 ? a[2] : 1]; }
    function setPos(x, y, z) {
      z = Math.max(0.8, Math.min(1.8, z));
      var lim = 172 * z;
      x = Math.max(-lim / 2, Math.min(lim / 2, x)); y = Math.max(-lim / 2, Math.min(lim / 2, y));
      posIn.value = (x === 0 && y === 0 && z === 1) ? '' : [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(z * 100) / 100].join(',');
      zIn.value = z;
    }
    zIn.value = getPos()[2];
    var pv = bg.querySelector('#pv'), drag = null;
    function unit() { var sv = pv.querySelector('svg'); return sv ? 540 / sv.getBoundingClientRect().width : 1; }
    pv.addEventListener('pointerdown', function (e) {
      if (!e.target.closest('[data-photo]')) return;
      e.preventDefault(); pv.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, p: getPos(), u: unit() };
    });
    pv.addEventListener('pointermove', function (e) {
      if (!drag) return;
      setPos(drag.p[0] + (e.clientX - drag.x) * drag.u, drag.p[1] + (e.clientY - drag.y) * drag.u, drag.p[2]); preview();
    });
    pv.addEventListener('pointerup', function () { drag = null; });
    pv.addEventListener('wheel', function (e) {
      if (!e.target.closest('[data-photo]')) return;
      e.preventDefault(); var p = getPos(); setPos(p[0], p[1], p[2] * (e.deltaY < 0 ? 1.04 : 1 / 1.04)); preview();
    }, { passive: false });
    zIn.oninput = function () { var p = getPos(); setPos(p[0], p[1], +zIn.value); preview(); };
    bg.querySelector('#preset').onclick = function () { setPos(0, 0, 1); preview(); };
    var pf = bg.querySelector('#pfile');
    bg.querySelector('#pbtn').onclick = function () { pf.click(); };
    pf.onchange = function () {
      if (!pf.files[0]) return;
      newPhoto = { file: pf.files[0], url: URL.createObjectURL(pf.files[0]) };
      setPos(0, 0, 1);
      bg.querySelector('#pimg').src = newPhoto.url; preview();
    };
    bg.querySelector('[data-x=close]').onclick = function () { bg.remove(); };
    if (!isNew) bg.querySelector('[data-x=del]').onclick = function () { deleteStudents([s], function () { bg.remove(); }); };
    bg.querySelector('[data-x=save]').onclick = function () {
      var o = vals();
      if (!o.name_bn) return toast('শিক্ষার্থীর নাম লিখুন');
      if (!o.id_manual) delete o.student_id;
      if (!isNew) o.id = s.id;
      api('save', o).then(function (j) {
        var st = j.student;
        if (!newPhoto) return st;
        var fd = new FormData(); fd.append('id', st.id); fd.append('file', newPhoto.file);
        return api('photo', fd).then(function (k) { return k.student; });
      }).then(function (st) {
        var i = S.students.findIndex(function (x) { return x.id == st.id; });
        if (i >= 0) S.students[i] = st; else S.students.push(st);
        bg.remove(); toast('সেভ হয়েছে ✔ আইডি: ' + (st.student_id || '—')); renderStudents();
      }).catch(function () { });
    };
  }

  function deleteStudents(list, done) {
    if (!list.length) return;
    var names = list.slice(0, 5).map(function (s) { return s.name_bn; }).join(', ') + (list.length > 5 ? ' …' : '');
    var bg = modal('<h2>ডিলিট নিশ্চিত করুন</h2><p>' + list.length + ' জন শিক্ষার্থী তালিকা থেকে সরে ট্র্যাশে যাবে: <b>' + esc(names) + '</b></p><p class="help">৩০ দিনের মধ্যে সিস্টেম → ট্র্যাশ থেকে ছবিসহ ফেরত আনা যাবে।</p>' +
      '<div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn pri" style="background:var(--red);border-color:var(--red)" data-x="yes">হ্যাঁ, ডিলিট করুন</button></div>');
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    bg.querySelector('[data-x=yes]').onclick = function () {
      var ids = list.map(function (s) { return s.id; });
      api('delete', { ids: ids }).then(function () {
        S.students = S.students.filter(function (s) { return ids.indexOf(s.id) < 0; });
        ids.forEach(function (i) { S.sel.delete(i); });
        bg.remove(); if (done) done(); S.trashCount = (S.trashCount || 0) + ids.length; toast(ids.length + ' জন ট্র্যাশে গেছে (সিস্টেম → ট্র্যাশ থেকে ফেরত আনা যাবে)', 4000); renderStudents();
      });
    };
  }

  /* ---------- copy & excel ---------- */
  var XCOLS = [
    ['excel_serial', 'ক্রমিক'], ['student_id', 'স্টুডেন্ট আইডি'], ['class_serial', 'শ্রেণি ক্রমিক'], ['name_bn', 'শিক্ষার্থীর নাম (বাংলা)'], ['name_en', 'Student Name (English)'],
    ['father', 'পিতার নাম'], ['mother', 'মাতার নাম'], ['class', 'শ্রেণি'], ['section', 'শাখা'], ['roll', 'রোল'], ['mobile', 'অভিভাবকের মোবাইল'],
    ['session', 'শিক্ষাবর্ষ'], ['blood_group', 'রক্তের গ্রুপ'], ['gender', 'ছাত্র/ছাত্রী'], ['village', 'গ্রাম'], ['ward', 'ওয়ার্ড'], ['post_office', 'ডাকঘর'], ['upazila', 'উপজেলা'], ['district', 'জেলা'], ['dob', 'জন্ম তারিখ'],
    ['photo_src', 'ছবির ফাইল'], ['remarks', 'মন্তব্য'], ['needs_check', 'যাচাই দরকার']
  ];
  function copyText(t, n) {
    (navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(t) : Promise.reject()).catch(function () {
      var ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); document.execCommand('copy'); ta.remove();
    }).then(function () { toast(n + ' জনের তথ্য কপি হয়েছে — এক্সেলে পেস্ট করতে পারবেন'); });
  }
  function copyRows(list) {
    var cols = XCOLS.filter(function (c) { return ['class_serial', 'photo_src', 'needs_check', 'remarks'].indexOf(c[0]) < 0; });
    var t = cols.map(function (c) { return c[1]; }).join('\t') + '\n' + list.map(function (s) { return cols.map(function (c) { return String(s[c[0]] == null ? '' : s[c[0]]).replace(/\s+/g, ' '); }).join('\t'); }).join('\n');
    copyText(t, list.length);
  }
  function copyOne(s) {
    var t = ['নাম: ' + (s.name_bn || ''), 'Name: ' + (s.name_en || ''), 'আইডি: ' + (s.student_id || ''), 'পিতা: ' + (s.father || ''), 'শ্রেণি: ' + (s['class'] || '') + (s.section ? ' (' + s.section + ')' : ''), 'রোল: ' + (s.roll || ''), 'মোবাইল: ' + (s.mobile || ''), 'শিক্ষাবর্ষ: ' + (s.session || '')].join('\n');
    copyText(t, 1);
  }
  function exportExcel(list) {
    var rows = list.map(function (s) { var o = {}; XCOLS.forEach(function (c) { o[c[1]] = c[0] === 'needs_check' ? (s.needs_check == 1 ? 'হ্যাঁ' : '') : (s[c[0]] == null ? '' : s[c[0]]); }); return o; });
    var ws = XLSX.utils.json_to_sheet(rows, { header: XCOLS.map(function (c) { return c[1]; }) });
    ws['!cols'] = XCOLS.map(function (c) { return { wch: ['name_bn', 'name_en', 'father', 'mother', 'remarks', 'photo_src'].indexOf(c[0]) >= 0 ? 24 : 12 }; });
    var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Students');
    XLSX.writeFile(wb, 'CMAM_Students_' + new Date().toISOString().slice(0, 10) + '.xlsx');
  }

  /* ---------- printing ---------- */
  function preload(urls) {
    return Promise.all(urls.filter(Boolean).map(function (u) {
      return new Promise(function (res) { var i = new Image(); i.onload = i.onerror = function () { res(); }; i.src = u; });
    }));
  }
  function runPrint(pageCss, html, imgs) {
    var root = document.getElementById('print-root');
    root.innerHTML = html;
    document.getElementById('page-style').textContent = pageCss;
    toast('প্রিন্ট তৈরি হচ্ছে…', 1500);
    return Promise.all([document.fonts.ready, preload(imgs)]).then(function () {
      root.style.display = 'block'; root.style.position = 'absolute'; root.style.left = '-99999px';
      CMCard.fitTexts(root);
      root.style.cssText = '';
      setTimeout(function () { window.print(); }, 150);
    });
  }
  window.addEventListener('afterprint', function () { document.getElementById('print-root').innerHTML = ''; });

  function openCardPrint(list) {
    if (!list.length) return toast('কোনো শিক্ষার্থী নেই');
    var bad = list.filter(function (s) { return issues(s).length; }).length;
    var bg = modal('<h2>🪪 আইডি কার্ড প্রিন্ট — ' + list.length + ' জন</h2>' +
      (bad ? '<div class="warnbox">' + bad + ' জনের তথ্যে সমস্যা আছে (যাচাই দরকার / ছবি নেই / আইডি নেই)। চাইলে এখনই প্রিন্ট করতে পারেন, অথবা আগে ঠিক করে নিন।</div>' : '') +
      '<b>কোথায় প্রিন্ট করবেন</b><div class="opt-row"><label><input type="radio" name="mode" value="pvc" checked> PVC কার্ড (প্রতি পাতায় ১টি, CR80 সাইজ)</label><label><input type="radio" name="mode" value="a4"> A4 শিট (৯টি কার্ড, কাটিং মার্ক সহ)</label></div>' +
      '<b>কোন দিক</b><div class="opt-row"><label><input type="radio" name="side" value="both" checked> সামনে + পেছনে</label><label><input type="radio" name="side" value="front"> শুধু সামনে</label><label><input type="radio" name="side" value="back"> শুধু পেছনে</label></div>' +
      '<div class="opt-row" id="orderRow"><label><input type="radio" name="order" value="alt" checked> প্রতিটা কার্ডের সামনে-পেছনে পরপর (ডুপ্লেক্স)</label><label><input type="radio" name="order" value="split"> আগে সব সামনে, পরে সব পেছনে</label></div>' +
      '<p class="help" style="color:var(--mut);font-size:13px">প্রিন্ট ডায়ালগে Margins: None, Scale: 100% (Actual size) এবং Background graphics চালু রাখুন। PVC প্রিন্টারে কার্ড সরে গেলে সেটিংস → প্রিন্ট ক্যালিব্রেশন থেকে ঠিক করুন।</p>' +
      '<div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn gold" data-x="go">🖨 প্রিন্ট</button></div>');
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    bg.querySelector('[data-x=go]').onclick = function () {
      var mode = bg.querySelector('[name=mode]:checked').value, side = bg.querySelector('[name=side]:checked').value, order = bg.querySelector('[name=order]:checked').value;
      bg.remove();
      printCards(list, mode, side, order);
    };
  }

  function printCards(list, mode, side, order) {
    var cfg = cardCfg();
    var backSvg = CMCard.back(cfg, { bleed: mode === 'a4' ? 30 : 0 });
    var html = '', css;
    if (mode === 'pvc') {
      var ox = +S.settings.pvc_offset_x || 0, oy = +S.settings.pvc_offset_y || 0, sc = (+S.settings.pvc_scale || 100) / 100;
      css = '@page{size:54mm 85.6mm;margin:0} .pg{width:54mm;height:85.6mm} .pg svg{width:54mm;height:85.6mm;transform:translate(' + ox + 'mm,' + oy + 'mm) scale(' + sc + ');transform-origin:center}';
      var fronts = list.map(function (s) { return '<div class="pg">' + CMCard.front(cardData(s), cfg) + '</div>'; });
      var backs = list.map(function () { return '<div class="pg">' + backSvg + '</div>'; });
      if (side === 'front') html = fronts.join('');
      else if (side === 'back') html = backs.join('');
      else if (order === 'alt') html = fronts.map(function (f, i) { return f + backs[i]; }).join('');
      else html = fronts.join('') + backs.join('');
    } else {
      // A4: 3 x 3 cells of 60 x 91.6 mm (card 54 x 85.6 + 3 mm bleed)
      var L = 15, T = 11.1, CW = 60, CH = 91.6, B = 3;
      css = '@page{size:210mm 297mm;margin:0} .pg{width:210mm;height:297mm} .cell{position:absolute;width:' + CW + 'mm;height:' + CH + 'mm} .cell svg{width:100%;height:100%} .marks{position:absolute;left:0;top:0;width:210mm;height:297mm}';
      var marks = '<svg class="marks" viewBox="0 0 210 297">';
      for (var c = 0; c < 3; c++) [L + c * CW + B, L + c * CW + B + 54].forEach(function (x) { marks += '<line x1="' + x + '" y1="2" x2="' + x + '" y2="' + (T - 1) + '" stroke="#000" stroke-width=".15"/><line x1="' + x + '" y1="' + (T + 3 * CH + 1) + '" x2="' + x + '" y2="295" stroke="#000" stroke-width=".15"/>'; });
      for (var r = 0; r < 3; r++) [T + r * CH + B, T + r * CH + B + 85.6].forEach(function (y) { marks += '<line x1="2" y1="' + y + '" x2="' + (L - 1) + '" y2="' + y + '" stroke="#000" stroke-width=".15"/><line x1="' + (L + 3 * CW + 1) + '" y1="' + y + '" x2="208" y2="' + y + '" stroke="#000" stroke-width=".15"/>'; });
      marks += '</svg>';
      var cell = function (i, svg, mirror) {
        var col = i % 3, row = Math.floor(i / 3);
        if (mirror) col = 2 - col; // long-edge duplex: backs mirrored left-right
        return '<div class="cell" style="left:' + (L + col * CW) + 'mm;top:' + (T + row * CH) + 'mm">' + svg + '</div>';
      };
      for (var p = 0; p < list.length; p += 9) {
        var chunk = list.slice(p, p + 9);
        var fp = '<div class="pg">' + chunk.map(function (s, i) { return cell(i, CMCard.front(cardData(s), cfg, { bleed: 30 })); }).join('') + marks + '</div>';
        var bp = '<div class="pg">' + chunk.map(function (s, i) { return cell(i, backSvg, true); }).join('') + marks + '</div>';
        if (side !== 'back') html += fp;
        if (side !== 'front') html += bp;
      }
    }
    runPrint(css, html, list.map(photoUrl).concat([cfg.logo, cfg.signature, S.settings.qr, 'assets/bismillah.png']));
  }

  /* ---------- passport photos: paper-aware packing with rotation ---------- */
  var PAPERS = { '4R': [101.6, 152.4, '4R ফটো পেপার (4 × 6 ইঞ্চি)'], '3R': [88.9, 127, '3R ফটো পেপার (3.5 × 5 ইঞ্চি)'], '5R': [127, 177.8, '5R ফটো পেপার (5 × 7 ইঞ্চি)'], 'A4': [210, 297, 'A4 (210 × 297 মিমি)'] };
  function hiresUrl(s) { return 'api.php?a=photo_file&id=' + s.id + '&v=' + encodeURIComponent(s.photo || ''); }
  /* Row packing, top-down so the unused part of the sheet stays in one piece:
     full rows of upright photos; a short remainder (that fits) goes in one row of photos turned
     90° (head to the left), which takes less paper height. Returns pages of rows. */
  function packRows(n, AW, AH, w, h, g) {
    var cu = Math.max(1, Math.floor((AW + g + 1e-6) / (w + g))), cr = Math.floor((AW + g + 1e-6) / (h + g));
    var pages = [], rows = [], y = 0, left = n;
    function push(cnt, rot) { var iw = rot ? h : w, ih = rot ? w : h; rows.push({ y: y, n: cnt, rot: rot, iw: iw, ih: ih }); y += ih + g; left -= cnt; }
    while (left > 0) {
      var room = AH - y + 1e-6;
      if (left >= cu && room >= h) push(cu, false);
      else if (left < cu && cr >= 1 && left <= cr && room >= w) push(left, true);
      else if (room >= h) push(Math.min(left, cu), false);
      else if (cr >= 1 && room >= w) push(Math.min(left, cr), true);
      else if (!rows.length) { push(Math.min(left, cu), false); } // photo larger than paper: still emit
      else { pages.push(rows); rows = []; y = 0; }
    }
    if (rows.length) pages.push(rows);
    return { pages: pages, cu: cu, cr: cr };
  }
  var PP_KEY = 'cmam_passport_opts';
  function openPassportPrint(list) {
    if (!list.length) return toast('কোনো শিক্ষার্থী নেই');
    var withPhoto = list.filter(function (s) { return s.photo; });
    var o = Object.assign({ paper: 'A4', copies: 5, size: '40x50', margin: 3.175, gap: 0.8, perPage: false, cap: false }, JSON.parse(localStorage.getItem('cmam_passport_opts2') || '{}'));
    var bg = modal('<h2>🖼 পাসপোর্ট ছবি প্রিন্ট</h2><p>' + toBn(withPhoto.length) + ' জনের ছবি আছে' + (withPhoto.length < list.length ? ', ' + toBn(list.length - withPhoto.length) + ' জনের ছবি নেই, তারা বাদ যাবে' : '') + '। আসল ছবি থেকে পূর্ণ মানে প্রিন্ট হবে।</p>' +
      '<div class="edit-grid" style="grid-template-columns:1fr 260px"><div class="form">' +
      '<label class="full">পেপার<select name="paper">' + Object.keys(PAPERS).map(function (k) { return '<option value="' + k + '"' + (o.paper === k ? ' selected' : '') + '>' + PAPERS[k][2] + '</option>'; }).join('') + '</select></label>' +
      '<label>ছবির সাইজ (মিমি)<select name="size">' + ['40x50', '35x45', '30x40', '25x30'].map(function (v) { return '<option' + (o.size === v ? ' selected' : '') + ' value="' + v + '">' + v.replace('x', ' × ') + '</option>'; }).join('') + '</select></label>' +
      '<label>প্রতি জনের কপি<input type="number" name="copies" min="1" max="60" value="' + o.copies + '"></label>' +
      '<label>পেজ মার্জিন (মিমি, 0.125 ইঞ্চি = 3.175)<input type="number" name="margin" step="0.025" min="0" max="25" value="' + o.margin + '"></label>' +
      '<label>ছবির মাঝে ফাঁক (মিমি)<input type="number" name="gap" step="0.5" min="0" max="10" value="' + o.gap + '"></label>' +
      '<label class="chk full"><input type="checkbox" name="perPage"' + (o.perPage ? ' checked' : '') + '> প্রতি শিক্ষার্থীর ছবি আলাদা পেপারে</label>' +
      '<label class="chk full"><input type="checkbox" name="cap"' + (o.cap ? ' checked' : '') + '> ছবির নিচে নাম ও রোল লিখবে</label></div>' +
      '<div><div id="ppv" style="background:#e9eeeb;border-radius:12px;padding:14px;display:grid;place-items:center;min-height:300px"></div><p class="help" id="ppinfo" style="text-align:center;margin-top:8px"></p></div></div>' +
      '<p class="help">প্রিন্ট ডায়ালগে পেপার সাইজ একই রাখুন, Margins: None আর Scale: 100% দিন।</p>' +
      '<div class="foot"><button class="btn" data-x="dl">⬇ ছবি ডাউনলোড</button><span style="flex:1"></span><button class="btn" data-x="no">বাতিল</button><button class="btn gold" data-x="go">🖨 প্রিন্ট</button></div>', true);
    bg.querySelector('.modal').style.width = 'min(860px,100%)';
    function read() {
      var q = function (n) { return bg.querySelector('[name=' + n + ']'); };
      o = { paper: q('paper').value, copies: Math.max(1, +q('copies').value || 1), size: q('size').value, margin: Math.max(0, +q('margin').value || 0), gap: Math.max(0, +q('gap').value || 0), perPage: q('perPage').checked, cap: q('cap').checked };
      localStorage.setItem('cmam_passport_opts2', JSON.stringify(o));
      var P = PAPERS[o.paper], sz = o.size.split('x').map(Number), m = o.margin, capH = o.cap ? 5 : 0;
      return { P: P, m: m, AW: P[0] - 2 * m, AH: P[1] - 2 * m, w: sz[0], h: sz[1], capH: capH };
    }
    /* list of pages; each page = array of {s, x, y, rot} in mm from the paper's corner */
    function pages(L) {
      var groups = o.perPage ? withPhoto.map(function (s) { var a = []; for (var k = 0; k < o.copies; k++) a.push(s); return a; })
        : [withPhoto.reduce(function (a, s) { for (var k = 0; k < o.copies; k++) a.push(s); return a; }, [])];
      var out = [];
      groups.forEach(function (items) {
        if (!items.length) return;
        var R = packRows(items.length, L.AW, L.AH, L.w, L.h + L.capH, o.gap), idx = 0;
        L.cu = R.cu; L.cr = R.cr;
        R.pages.forEach(function (rows) {
          var pg = [];
          rows.forEach(function (r) {
            var rowW = r.n * r.iw + (r.n - 1) * o.gap, x0 = L.m + (L.AW - rowW) / 2;
            for (var c = 0; c < r.n; c++) pg.push({ s: items[idx++], x: x0 + c * (r.iw + o.gap), y: L.m + r.y, rot: r.rot });
          });
          out.push(pg);
        });
      });
      return out;
    }
    function pageHtml(L, pg, scale, preview) {
      var u = preview ? 'px' : 'mm', k = preview ? scale : 1, bw = L.w * k, bh = (L.h + L.capH) * k;
      return '<div class="pg" style="position:relative;width:' + L.P[0] * k + u + ';height:' + L.P[1] * k + u + ';background:#fff' + (preview ? ';box-shadow:0 2px 10px rgba(0,0,0,.18)' : '') + '">' +
        (preview ? '<div style="position:absolute;left:' + L.m * k + 'px;top:' + L.m * k + 'px;right:' + L.m * k + 'px;bottom:' + L.m * k + 'px;outline:1px dashed #c9d3cc"></div>' : '') +
        pg.map(function (it) {
          var s = it.s;
          var inner = '<img src="' + (preview ? photoUrl(s) : hiresUrl(s)) + '" style="display:block;width:' + L.w * k + u + ';height:' + L.h * k + u + ';object-fit:cover;outline:' + (preview ? '1px' : '.1mm') + ' solid #bbb">' +
            (L.capH ? '<div style="height:' + L.capH * k + u + ';line-height:' + L.capH * k + u + ';font:' + (preview ? 7 * scale / 3.78 + 'px' : '6.5pt') + ' \'Hind Siliguri\';text-align:center;white-space:nowrap;overflow:hidden">' + esc(s.name_bn) + (s.roll ? ', রোল ' + esc(s.roll) : '') + '</div>' : '');
          var tf = it.rot ? 'transform-origin:0 0;transform:translateY(' + bw + u + ') rotate(-90deg);' : '';
          return '<div style="position:absolute;left:' + it.x * k + u + ';top:' + it.y * k + u + ';width:' + bw + u + ';height:' + bh + u + ';' + tf + '">' + inner + '</div>';
        }).join('') + '</div>';
    }
    function preview() {
      var L = read(), pg = pages(L), sc = Math.min(230 / L.P[0], 320 / L.P[1]);
      document.getElementById('ppv').innerHTML = pg.length ? pageHtml(L, pg[0], sc, true) : '<span class="help">ছবি নেই</span>';
      document.getElementById('ppinfo').textContent = 'এক সারিতে ' + toBn(L.cu || 0) + 'টি সোজা বা ' + toBn(L.cr || 0) + 'টি ঘোরানো ছবি। মোট ' + toBn(pg.length) + ' পেপার লাগবে';
    }
    bg.querySelectorAll('input,select').forEach(function (el) { el.addEventListener('input', preview); el.addEventListener('change', preview); });
    preview();
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    bg.querySelector('[data-x=dl]').onclick = function () { downloadPhotos(withPhoto); };
    bg.querySelector('[data-x=go]').onclick = function () {
      var L = read(), pg = pages(L);
      if (!pg.length) return toast('ছবি নেই');
      bg.remove();
      var css = '@page{size:' + L.P[0] + 'mm ' + L.P[1] + 'mm;margin:0} .pg img{image-rendering:auto}';
      runPrint(css, pg.map(function (c) { return pageHtml(L, c, 1, false); }).join(''), withPhoto.map(hiresUrl));
    };
  }

  /* ---------- photo download (single file, or a .zip for many) ---------- */
  var CRC_T = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { var c = 0xFFFFFFFF; for (var i = 0; i < b.length; i++) c = CRC_T[(c ^ b[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function makeZip(files) { // store-only zip; photos are already compressed
    var parts = [], cen = [], off = 0, enc = new TextEncoder();
    files.forEach(function (f) {
      var nm = enc.encode(f.name), d = f.data, crc = crc32(d), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, crc, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, nm.length, true);
      parts.push(new Uint8Array(h.buffer), nm, d);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(16, crc, true); c.setUint32(20, d.length, true); c.setUint32(24, d.length, true); c.setUint16(28, nm.length, true); c.setUint32(42, off, true);
      cen.push(new Uint8Array(c.buffer), nm);
      off += 30 + nm.length + d.length;
    });
    var cs = cen.reduce(function (a, x) { return a + x.length; }, 0), e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
    return new Blob(parts.concat(cen, [new Uint8Array(e.buffer)]), { type: 'application/zip' });
  }
  function saveBlob(blob, name) { var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000); }
  function downloadPhotos(list) {
    list = list.filter(function (s) { return s.photo; });
    if (!list.length) return toast('ছবি নেই');
    if (list.length === 1) { var a = document.createElement('a'); a.href = hiresUrl(list[0]) + '&dl=1'; document.body.appendChild(a); a.click(); a.remove(); return; }
    toast('ছবি জোগাড় হচ্ছে… ' + toBn(list.length) + ' জন', 3000);
    var used = {}, files = [], i = 0;
    function next() {
      if (i >= list.length) { saveBlob(makeZip(files), 'passport_photos_' + new Date().toISOString().slice(0, 10) + '.zip'); return toast(toBn(files.length) + 'টি ছবি ডাউনলোড হয়েছে ✔'); }
      var s = list[i++];
      fetch(hiresUrl(s), { credentials: 'same-origin' }).then(function (r) { if (!r.ok) throw 0; var ct = r.headers.get('content-type') || ''; return r.arrayBuffer().then(function (b) { return [b, ct]; }); }).then(function (res) {
        var ext = /png/.test(res[1]) ? 'png' : /webp/.test(res[1]) ? 'webp' : 'jpg';
        var base = (s.student_id || 'st' + s.id) + '_' + String(s.name_en || 'student').trim().replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '');
        var nm = base, n = 2; while (used[nm]) nm = base + '_' + n++; used[nm] = 1;
        files.push({ name: (s['class'] ? String(s['class']).replace(/[\\/:*?"<>|]/g, '') + '/' : '') + nm + '.' + ext, data: new Uint8Array(res[0]) });
      }).catch(function () { }).then(next);
    }
    next();
  }


  /* ---------- প্রত্যয়নপত্র (certificate) on the madrasa pad ---------- */
  function bnDate(d) { var p = function (n) { return (n < 10 ? '0' : '') + n; }; return toBn(p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear()); }
  function certText(tpl, s) {
    var blank = '<span class="blank">............</span>';
    var map = {
      'নাম': s.name_bn || s.name_en, 'পিতা': s.father, 'মাতা': s.mother, 'গ্রাম': s.village, 'ওয়ার্ড': s.ward ? toBn(s.ward) : '',
      'ডাকঘর': s.post_office, 'উপজেলা': s.upazila, 'জেলা': s.district, 'শ্রেণি': s['class'], 'রোল': s.roll ? toBn(s.roll) : '',
      'সে': 'সে', 'তার': 'তাহার', 'তাকে': 'তাহাকে', 'আইডি': s.student_id, 'শাখা': s.section, 'জন্মতারিখ': s.dob ? toBn(s.dob) : '',
      'শিক্ষাবর্ষ': s.session ? toBn(s.session) : '', 'মোবাইল': s.mobile ? toBn(s.mobile) : '', 'ছাত্রছাত্রী': (s.gender || genderOf(s)) === 'ছাত্রী' ? 'ছাত্রী' : 'ছাত্র'
    };
    return esc(tpl || '').replace(/\{([^}]+)\}/g, function (m, k) { var v = map[k]; return v == null || String(v).trim() === '' ? blank : '<b>' + esc(v) + '</b>'; });
  }
  var DOC_KINDS = {
    cert: { name: 'প্রত্যয়ন', title: 'প্রত্যয়নপত্র', body: 'cert_body', wish: 'cert_wish' },
    test: { name: 'প্রশংসাপত্র', title: 'প্রশংসাপত্র', body: 'test_body', wish: 'cert_wish' },
    tc: { name: 'ছাড়পত্র', title: 'ছাড়পত্র', body: 'tc_body', wish: 'cert_wish' }
  };
  function certPage(s, st) {
    var K = DOC_KINDS[st._kind || 'cert'];
    var logo = st.logo || 'uploads/assets/logo_cmam.png', ph = s.photo ? hiresUrl(s) : '';
    return '<div class="cert-page">' +
      '<div class="c-bism">بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ</div>' +
      '<div class="c-head"><img class="c-logo" src="' + esc(logo) + '" alt=""><div class="c-titles">' +
      '<div class="c-bn">' + esc(st.name1 + ' ' + st.name2) + '</div><div class="c-en">' + esc(st.pad_name_en || '') + '</div>' +
      '<div class="c-estd">' + esc(st.pad_estd || '') + '</div><div class="c-addr">' + esc(st.pad_address || '') + '</div><div class="c-contact">' + esc(st.pad_contact || '') + '</div></div></div>' +
      '<div class="c-rule"></div>' +
      '<div class="c-meta"><span>স্মারকঃ <span class="c-edit c-memo" contenteditable="true">' + esc(st._memo || '') + '</span></span><span>তারিখঃ <span class="c-edit" contenteditable="true">' + bnDate(new Date()) + '</span></span></div>' +
      (ph ? '<div class="c-photo"><img src="' + ph + '" alt=""></div>' : '<div class="c-photo c-nophoto">ছবি</div>') +
      '<div class="c-title">' + K.title + '</div>' +
      '<div class="c-body c-edit" contenteditable="true">' + certText(st[K.body], s) + '</div>' +
      '<div class="c-wish c-edit" contenteditable="true">' + certText(st[K.wish], s) + '</div>' +
      '<div class="c-sign">' + (st.signature ? '<img src="' + esc(st.signature) + '" alt="">' : '<div style="height:16mm"></div>') +
      '<div class="c-sline"></div><b>' + esc(st.principal || 'অধ্যক্ষ') + '</b><div>' + esc(st.name1 + ' ' + st.name2) + '</div><div>' + esc(st.pad_sign_place || '') + '</div></div>' +
      '</div>';
  }
  var CERT_CSS = '.cert-page{position:relative;width:210mm;height:297mm;box-sizing:border-box;padding:12mm 16mm 14mm;background:#fff;color:#111;font-family:SolaimanLipi,"Hind Siliguri",sans-serif;overflow:hidden}' +
    '.c-bism{text-align:center;font:700 17pt Amiri,serif;direction:rtl;margin-bottom:1mm}' +
    '.c-head{display:flex;align-items:center;gap:4mm}.c-logo{width:30mm;height:27mm;object-fit:contain;flex:none}' +
    '.c-titles{flex:1;text-align:center;padding-right:16mm}.c-bn{font:900 27pt "Noto Serif Bengali",SolaimanLipi,serif;line-height:1.15;color:#111}' +
    '.c-en{font:700 15pt "Times New Roman",Times,serif;letter-spacing:.2pt;margin-top:.5mm;white-space:nowrap}.c-estd{font-size:12pt;font-weight:700;margin-top:.5mm}' +
    '.c-addr{font-size:10.5pt;margin-top:.8mm}.c-contact{font:700 10.5pt "Times New Roman",Times,serif;margin-top:.3mm}' +
    '.c-rule{margin:3mm 0 3mm;border-top:1.4pt solid #111;border-bottom:.5pt solid #111;height:1mm}' +
    '.c-meta{display:flex;justify-content:space-between;font-size:13pt;padding:0 6mm}.c-meta .c-edit{display:inline-block;min-width:32mm}' +
    '.c-photo{position:absolute;right:16mm;top:84mm;width:30mm;height:38mm;border:.4mm solid #333;overflow:hidden;background:#f3f3f3}' +
    '.c-photo img{width:100%;height:100%;object-fit:cover;display:block}.c-nophoto{display:grid;place-items:center;color:#999;font-size:11pt}' +
    '.c-title{text-align:center;font-size:24pt;font-weight:700;text-decoration:underline;text-underline-offset:2.2mm;margin:30mm 0 10mm}' +
    '.c-body{font-size:14.5pt;line-height:2.05;text-align:justify}.c-body b,.c-wish b{font-weight:700}' +
    '.c-wish{font-size:14.5pt;line-height:2;margin-top:4mm}.blank{letter-spacing:1px;color:#555}' +
    '.c-sign{position:absolute;right:20mm;bottom:30mm;width:78mm;text-align:center;font-size:13pt;line-height:1.6}' +
    '.c-sign img{height:16mm;max-width:60mm;object-fit:contain;display:block;margin:0 auto -1mm}.c-sign .c-sline{border-top:.3mm solid #444;width:52mm;margin:0 auto 1mm}' +
    '.c-edit{outline:none}.cert-wrap .c-edit:hover{background:#fffbe6}.cert-wrap .c-edit:focus{background:#fff6cc}';
  // স্মারক template: {বছর} = session start year, {শ্রেণি} = class, {n} = running serial (filled by server at print)
  function memoTpl(s) {
    var yr = toBn((String(S.settings.default_session || '').match(/\d{4}/) || [String(new Date().getFullYear())])[0]);
    return String(S.settings.cert_memo_tpl || 'চৌ/{বছর}/{শ্রেণি}/{n}').replace(/\{বছর\}/g, yr).replace(/\{শ্রেণি\}/g, s['class'] || '');
  }
  function docTabs(kind) {
    return '<div class="stats doc-tabs">' + [['cert', 'প্রত্যয়নপত্র'], ['test', 'প্রশংসাপত্র'], ['tc', 'ছাড়পত্র (TC)'], ['admit', 'ভর্তি ফরম']].map(function (k) { return '<button class="stat' + (k[0] === kind ? ' on' : '') + '" data-dk="' + k[0] + '">' + k[1] + '</button>'; }).join('') + '</div>';
  }
  function bindDocTabs(bg, s) {
    bg.querySelectorAll('[data-dk]').forEach(function (b) { b.onclick = function () { bg.remove(); if (b.dataset.dk === 'admit') openAdmission(s); else openCertificate(s, b.dataset.dk); }; });
  }
  function openCertificate(s, kind) {
    kind = kind || 'cert';
    var K = DOC_KINDS[kind];
    var st = Object.assign({}, S.settings);
    st._kind = kind;
    st._memo = memoTpl(s).replace('{n}', '…');
    var miss = [['father', 'পিতার নাম'], ['mother', 'মাতার নাম'], ['village', 'গ্রাম'], ['post_office', 'ডাকঘর'], ['upazila', 'উপজেলা'], ['district', 'জেলা'], ['roll', 'রোল']].concat(kind === 'cert' ? [] : [['dob', 'জন্ম তারিখ']]).filter(function (f) { return !String(s[f[0]] || '').trim(); }).map(function (f) { return f[1]; });
    var bg = modal('<h2>📄 ' + K.title + ': ' + esc(s.name_bn) + '</h2>' + docTabs(kind) +
      (miss.length ? '<div class="warnbox">' + esc(miss.join(', ')) + ' দেওয়া নেই, তাই ফাঁকা (......) আছে। নিচের পাতায় ক্লিক করে সরাসরি লিখতে পারেন, অথবা <a href="#" data-x="edit">শিক্ষার্থীর তথ্যে</a> যোগ করে আবার খুলুন।</div>' : '<p class="help">লেখার যেকোনো জায়গায় ক্লিক করে বদলাতে পারেন। প্রিন্টে শুধু পাতাটা আসবে।</p>') +
      '<div class="cert-wrap" style="background:#e9eeeb;border-radius:14px;padding:18px;overflow:auto;max-height:70vh"><div class="cert-scale" style="width:' + 210 * 0.62 * 3.7795 + 'px;height:' + 297 * 0.62 * 3.7795 + 'px;margin:0 auto"><div style="transform:scale(.62);transform-origin:0 0;box-shadow:0 4px 18px rgba(0,0,0,.18)">' + certPage(s, st) + '</div></div></div>' +
      '<div class="foot"><button class="btn" data-x="no">বন্ধ</button><button class="btn gold" data-x="go">🖨 প্রিন্ট (A4)</button></div>', true);
    var style = document.getElementById('cert-style');
    if (!style) { style = document.createElement('style'); style.id = 'cert-style'; document.head.appendChild(style); }
    style.textContent = CERT_CSS;
    bg.querySelector('.modal').style.width = 'min(980px,100%)';
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    bindDocTabs(bg, s);
    var ed = bg.querySelector('[data-x=edit]'); if (ed) ed.onclick = function (e) { e.preventDefault(); bg.remove(); openEdit(s); };
    var memoEl = bg.querySelector('.c-memo'), autoMemo = '';
    api('cert_next').then(function (j) {
      autoMemo = memoTpl(s).replace('{n}', toBn(String(j.seq).padStart(3, '0')));
      if (memoEl.textContent === st._memo) memoEl.textContent = autoMemo;
    }).catch(function () { });
    bg.querySelector('[data-x=go]').onclick = function () {
      var btn = this; btn.disabled = true;
      var custom = memoEl.textContent.trim() !== autoMemo && memoEl.textContent.trim() !== st._memo;
      var page0 = bg.querySelector('.cert-page').cloneNode(true);
      page0.querySelectorAll('[contenteditable]').forEach(function (el) { el.removeAttribute('contenteditable'); });
      api('cert_issue', { memo_tpl: custom ? memoEl.textContent.trim() : memoTpl(s), id: s.id, student_id: s.student_id || '', name_bn: s.name_bn || '', 'class': s['class'] || '', kind: K.name, body: '' }).then(function (j) {
        memoEl.textContent = j.memo; btn.disabled = false;
        doPrint(j);
      }).catch(function () { btn.disabled = false; });
    };
    function doPrint(j) {
      var page = bg.querySelector('.cert-page').cloneNode(true);
      page.querySelectorAll('[contenteditable]').forEach(function (el) { el.removeAttribute('contenteditable'); });
      page.querySelectorAll('.blank').forEach(function (el) { el.style.color = '#111'; });
      var imgs = Array.prototype.map.call(page.querySelectorAll('img'), function (i) { return i.getAttribute('src'); });
      api('cert_body', { id: j.cid, body: page.outerHTML }).catch(function () { });
      runPrint('@page{size:210mm 297mm;margin:0}' + CERT_CSS, page.outerHTML, imgs);
    }
  }

  /* ---------- admission form (filled from a student, or blank) ---------- */
  function padHead(st) {
    var logo = st.logo || 'uploads/assets/logo_cmam.png';
    return '<div class="c-bism">بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ</div>' +
      '<div class="c-head"><img class="c-logo" src="' + esc(logo) + '" alt=""><div class="c-titles">' +
      '<div class="c-bn">' + esc(st.name1 + ' ' + st.name2) + '</div><div class="c-en">' + esc(st.pad_name_en || '') + '</div>' +
      '<div class="c-estd">' + esc(st.pad_estd || '') + '</div><div class="c-addr">' + esc(st.pad_address || '') + '</div><div class="c-contact">' + esc(st.pad_contact || '') + '</div></div></div><div class="c-rule"></div>';
  }
  function admitPage(s, st) {
    s = s || {};
    function v(x) { return x == null || String(x).trim() === '' ? '' : esc(x); }
    function row(label, val, wide) { return '<div class="a-row' + (wide ? ' w' : '') + '"><span>' + label + '</span><b class="c-edit" contenteditable="true">' + v(val) + '</b></div>'; }
    var ph = s.photo ? hiresUrl(s) : '';
    var gender = s.id ? (s.gender || genderOf(s)) : '';
    return '<div class="cert-page admit">' + padHead(st) +
      '<div class="a-top"><div><div class="a-title">ভর্তি ফরম</div><div class="a-sub">শিক্ষাবর্ষ: <b class="c-edit" contenteditable="true">' + v(toBn(s.session || st.default_session || '')) + '</b>' + (s.student_id ? ' &nbsp; স্টুডেন্ট আইডি: <b>' + esc(s.student_id) + '</b>' : ' &nbsp; ফরম নং: ........') + '</div></div>' +
      (ph ? '<div class="a-photo"><img src="' + ph + '" alt=""></div>' : '<div class="a-photo empty">পাসপোর্ট সাইজ<br>ছবি</div>') + '</div>' +
      '<div class="a-sec">শিক্ষার্থীর তথ্য</div>' +
      row('নাম (বাংলায়)', s.name_bn, 1) + row('Name (in English)', s.name_en, 1) +
      row('জন্ম তারিখ', s.dob ? toBn(s.dob) : '') + row('ছাত্র / ছাত্রী', gender) + row('রক্তের গ্রুপ', s.blood_group) + row('জন্ম নিবন্ধন নং', '') +
      '<div class="a-sec">অভিভাবকের তথ্য</div>' +
      row('পিতার নাম', s.father, 1) + row('মাতার নাম', s.mother, 1) + row('অভিভাবকের মোবাইল', s.mobile ? toBn(s.mobile) : '') + row('অভিভাবকের পেশা', '') +
      '<div class="a-sec">ঠিকানা</div>' +
      row('গ্রাম', s.village) + row('ওয়ার্ড নং', s.ward ? toBn(s.ward) : '') + row('ডাকঘর', s.post_office) + row('উপজেলা', s.upazila) + row('জেলা', s.district) +
      '<div class="a-sec">ভর্তির তথ্য</div>' +
      row('যে শ্রেণিতে ভর্তি', s['class']) + row('শাখা', s.section) + row('রোল নং', s.roll ? toBn(s.roll) : '') + row('পূর্ববর্তী প্রতিষ্ঠান', '') +
      '<div class="a-oath">আমি অঙ্গীকার করছি যে, মাদ্রাসার সকল নিয়ম-কানুন মেনে চলব এবং উপরের সকল তথ্য সত্য।</div>' +
      '<div class="a-signs"><div><i></i>শিক্ষার্থীর স্বাক্ষর</div><div><i></i>অভিভাবকের স্বাক্ষর</div><div><i></i>অধ্যক্ষের স্বাক্ষর</div></div>' +
      '<div class="a-office"><b>অফিস কর্তৃক পূরণীয়:</b> ভর্তির তারিখ ............................ ভর্তি ফি ................ টাকা, রসিদ নং ................</div>' +
      '</div>';
  }
  var ADMIT_CSS = '.admit .c-rule{margin-bottom:2mm}.a-top{display:flex;justify-content:space-between;align-items:flex-start;margin:2mm 0 1mm}.a-title{font-size:22pt;font-weight:700;text-decoration:underline;text-underline-offset:2mm;margin:4mm 0 3mm}.a-sub{font-size:12pt}' +
    '.a-photo{width:30mm;height:38mm;border:.4mm solid #333;overflow:hidden;display:grid;place-items:center;text-align:center;font-size:10pt;color:#777}.a-photo img{width:100%;height:100%;object-fit:cover}' +
    '.a-sec{margin:2.6mm 0 .8mm;font-weight:700;font-size:12.5pt;background:#eef3ef;padding:1mm 2.5mm;border-left:1.2mm solid #1f7a4d}' +
    '.a-row{display:inline-flex;width:49%;box-sizing:border-box;align-items:flex-end;gap:2mm;font-size:12pt;padding:1.3mm 1mm 0;vertical-align:top}.a-row.w{width:100%}' +
    '.a-row span{white-space:nowrap;color:#333}.a-row span:not(:empty):after{content:":"}.a-row b{flex:1;border-bottom:.3mm dotted #555;min-height:6.5mm;font-weight:700;padding:0 1mm}' +
    '.a-oath{margin:4mm 0 0;font-size:12pt}.a-signs{display:flex;justify-content:space-between;padding-top:13mm;font-size:11.5pt;text-align:center}.a-signs div{width:30%}.a-signs i{display:block;border-top:.3mm solid #444;margin-bottom:1mm}' +
    '.a-office{margin-top:5mm;border:.3mm dashed #666;padding:2.5mm 3mm;font-size:11pt}';
  function openAdmission(s) {
    var st = S.settings;
    var bg = modal('<h2>📄 ভর্তি ফরম' + (s ? ': ' + esc(s.name_bn) : ' (ফাঁকা)') + '</h2>' + (s ? docTabs('admit') : '') +
      '<p class="help">শিক্ষার্থীর তথ্য থেকে নিজে থেকে পূরণ হয়েছে। ফাঁকা ঘরে ক্লিক করে লিখতে পারেন, অথবা ফাঁকা রেখে প্রিন্ট করে হাতে পূরণ করুন।</p>' +
      '<div class="cert-wrap" style="background:#e9eeeb;border-radius:14px;padding:18px;overflow:auto;max-height:70vh"><div class="cert-scale" style="width:' + 210 * 0.62 * 3.7795 + 'px;height:' + 297 * 0.62 * 3.7795 + 'px;margin:0 auto"><div style="transform:scale(.62);transform-origin:0 0;box-shadow:0 4px 18px rgba(0,0,0,.18)">' + admitPage(s, st) + '</div></div></div>' +
      '<div class="foot"><button class="btn" data-x="no">বন্ধ</button><button class="btn gold" data-x="go">🖨 প্রিন্ট (A4)</button></div>', true);
    var style = document.getElementById('cert-style');
    if (!style) { style = document.createElement('style'); style.id = 'cert-style'; document.head.appendChild(style); }
    style.textContent = CERT_CSS + ADMIT_CSS;
    bg.querySelector('.modal').style.width = 'min(980px,100%)';
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    if (s) bindDocTabs(bg, s);
    bg.querySelector('[data-x=go]').onclick = function () {
      var page = bg.querySelector('.cert-page').cloneNode(true);
      page.querySelectorAll('[contenteditable]').forEach(function (el) { el.removeAttribute('contenteditable'); });
      var imgs = Array.prototype.map.call(page.querySelectorAll('img'), function (i) { return i.getAttribute('src'); });
      runPrint('@page{size:210mm 297mm;margin:0}' + CERT_CSS + ADMIT_CSS, page.outerHTML, imgs);
    };
  }

  function openCertRegister() {
    api('cert_list').then(function (j) {
      var rows = j.items.map(function (c) {
        return '<tr><td>' + esc(c.memo) + '</td><td>' + esc(c.kind || '') + '</td><td>' + esc(c.name_bn) + '<div style="font-size:12px;color:var(--mut)">' + esc(c.student_id || '') + '</div></td><td>' + esc(c['class'] || '') + '</td><td>' + esc(toBn(String(c.issued_at || '').slice(0, 16))) + '</td><td><button class="btn sm" data-rp="' + c.id + '">🖨 আবার প্রিন্ট</button></td></tr>';
      }).join('');
      var bg = modal('<h2>📄 প্রত্যয়ন রেজিস্টার (' + toBn(j.items.length) + 'টি)</h2>' +
        (rows ? '<div style="max-height:62vh;overflow:auto"><table class="reg"><thead><tr><th>স্মারক</th><th>ধরন</th><th>শিক্ষার্থী</th><th>শ্রেণি</th><th>তারিখ</th><th></th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<p class="help">এখনো কোনো প্রত্যয়নপত্র প্রিন্ট হয়নি। শিক্ষার্থী তালিকায় “প্রত্যয়ন” বাটন থেকে প্রিন্ট দিলে এখানে জমা হবে।</p>') +
        '<div class="foot"><button class="btn" data-x="no">বন্ধ</button></div>', true);
      bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
      bg.querySelectorAll('[data-rp]').forEach(function (b) {
        b.onclick = function () {
          api('cert_get&id=' + b.dataset.rp).then(function (k) {
            if (!k.item || !k.item.body) return toast('এই প্রত্যয়নের কপি সংরক্ষিত নেই');
            var tmp = document.createElement('div'); tmp.innerHTML = k.item.body;
            var imgs = Array.prototype.map.call(tmp.querySelectorAll('img'), function (i) { return i.getAttribute('src'); });
            runPrint('@page{size:210mm 297mm;margin:0}' + CERT_CSS, k.item.body, imgs);
          });
        };
      });
    });
  }

  /* ---------- print tab ---------- */
  function renderPrintTab() {
    var m = document.getElementById('main');
    var classes = classList().filter(function (c) { return S.students.some(function (s) { return s['class'] === c; }); });
    m.innerHTML = '<div class="panel"><h3>দ্রুত প্রিন্ট</h3><p class="help">পুরো শ্রেণি বা সব শিক্ষার্থীর কার্ড এক ক্লিকে প্রিন্ট করুন। নির্দিষ্ট কয়েকজনের জন্য “শিক্ষার্থী” ট্যাবে বাছাই করে প্রিন্ট দিন।</p>' +
      '<div class="opt-row"><button class="btn gold" data-pc="">🪪 সব শিক্ষার্থীর কার্ড (' + toBn(S.students.length) + ' জন)</button><button class="btn" data-pp="">🖼 সবার পাসপোর্ট ছবি</button><button class="btn" id="creg">📄 প্রত্যয়ন রেজিস্টার</button><button class="btn" id="badmit">📄 ফাঁকা ভর্তি ফরম</button></div><div class="plist">' +
      classes.map(function (c) {
        var n = S.students.filter(function (s) { return s['class'] === c; }).length;
        return '<div class="prow"><b>' + esc(c) + '</b><span>' + toBn(n) + ' জন</span><button class="btn gold sm" data-pc="' + esc(c) + '">🪪 আইডি কার্ড</button><button class="btn sm" data-pp="' + esc(c) + '">🖼 পাসপোর্ট ছবি</button></div>';
      }).join('') + '</div></div>' +
      '<div class="panel"><h3>কার্ডের নমুনা</h3><div class="cards-pair"><div class="preview-card" id="s1"></div><div class="preview-card" id="s2"></div></div></div>';
    function byClass(c) { return S.students.filter(function (s) { return !c || s['class'] === c; }).sort(function (a, b) { return classOrder(a['class']) - classOrder(b['class']) || (a.class_serial || 0) - (b.class_serial || 0); }); }
    m.querySelectorAll('[data-pc]').forEach(function (b) { b.onclick = function () { openCardPrint(byClass(b.dataset.pc)); }; });
    m.querySelectorAll('[data-pp]').forEach(function (b) { b.onclick = function () { openPassportPrint(byClass(b.dataset.pp)); }; });
    document.getElementById('creg').onclick = openCertRegister;
    document.getElementById('badmit').onclick = function () { openAdmission(null); };
    var sample = S.students.find(function (s) { return s.photo && !issues(s).length; }) || S.students[0] || {};
    document.getElementById('s1').innerHTML = CMCard.front(cardData(sample), cardCfg());
    document.getElementById('s2').innerHTML = CMCard.back(cardCfg());
    document.fonts.ready.then(function () { CMCard.fitTexts(m); });
  }

  /* ---------- import / export ---------- */
  var CLASS_NORM = [[/^(৬ষ্ঠ|ষষ্ঠ|6)/, '৬ষ্ঠ'], [/^(৭ম|সপ্তম|7)/, '৭ম'], [/^(৮ম|অষ্টম|8)/, '৮ম'], [/^(৯ম|নবম|9)/, '৯ম'], [/^(১০ম|দশম|10)/, '১০ম'], [/^(৫ম|পঞ্চম|5)/, '৫ম'], [/^(৪র্থ|চতুর্থ|4)/, '৪র্থ'], [/^(৩য়|তৃতীয়|3)/, '৩য়'], [/^(২য়|দ্বিতীয়|2)/, '২য়'], [/^(১ম|প্রথম|1)/, '১ম']];
  function normClass(v) {
    v = String(v || '').trim();
    if (!v) return '';
    if (classList().indexOf(v) >= 0) return v;
    for (var i = 0; i < CLASS_NORM.length; i++) if (CLASS_NORM[i][0].test(v)) return CLASS_NORM[i][1];
    return v;
  }
  function promote(c) { var l = classList(), i = l.indexOf(c); return i >= 0 && i < l.length - 1 && /^[০-৯]/.test(l[i + 1]) ? l[i + 1] : c; }
  var HMAP = [
    ['excel_serial', /^ক্রমিক$/], ['student_id', /আইডি|student\s*id/i], ['class_serial', /শ্রেণি\s*ক্রমিক/], ['name_en', /english|ইংরেজি/i], ['name_bn', /নাম/],
    ['father', /পিতা/], ['mother', /মাতা/], ['class', /^শ্রেণি/], ['section', /শাখা/], ['roll', /রোল/], ['mobile', /মোবাইল|mobile/i],
    ['session', /সেশন|শিক্ষাবর্ষ/], ['blood_group', /রক্ত/], ['photo_src', /photoshop|ছবির ফাইল/i], ['photo_src2', /gemini/i], ['photo_src3', /পাসপোর্ট/], ['gender', /ছাত্র\/ছাত্রী|লিঙ্গ/], ['village', /গ্রাম/], ['ward', /ওয়ার্ড/], ['post_office', /ডাকঘর/], ['upazila', /উপজেলা/], ['district', /জেলা/], ['remarks', /মন্তব্য/], ['needs_check', /যাচাই দরকার/]
  ];
  function parseSheet(wb) {
    var ws = wb.Sheets[wb.SheetNames[0]];
    var rows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
    var hi = rows.findIndex(function (r) { return r.some(function (c) { return /নাম/.test(String(c)); }); });
    if (hi < 0) throw new Error('হেডার সারি পাওয়া যায়নি (নাম কলাম লাগবে)');
    var head = rows[hi].map(function (h) { return String(h).trim(); });
    var colOf = {};
    head.forEach(function (h, i) {
      if (!h) return;
      for (var k = 0; k < HMAP.length; k++) if (HMAP[k][1].test(h) && !(HMAP[k][0] in colOf)) {
        if (HMAP[k][0] === 'name_bn' && /english/i.test(h)) continue;
        if (HMAP[k][0] === 'class' && /ক্রমিক/.test(h)) continue;
        colOf[HMAP[k][0]] = i; break;
      }
    });
    var out = [];
    rows.slice(hi + 1).forEach(function (r) {
      var o = { needs_check: 0 };
      Object.keys(colOf).forEach(function (k) { o[k] = String(r[colOf[k]] == null ? '' : r[colOf[k]]).trim(); });
      if (!o.name_bn && !o.name_en) {
        if (!o.roll && !o.mobile && !o.photo_src && !o.photo_src2) return;
        o.name_bn = '(নাম অজানা)'; o.needs_check = 1;
      }
      o.photo_src = o.photo_src || o.photo_src2 || o.photo_src3 || '';
      delete o.photo_src2; delete o.photo_src3;
      o.needs_check = (o.needs_check === 1 || /হ্যাঁ|yes|^1$/i.test(String(o.needs_check || ''))) ? 1 : 0;
      ['name_bn', 'name_en', 'father', 'mother', 'class', 'section', 'roll', 'mobile'].forEach(function (k) {
        if (o[k] && o[k].indexOf('?') >= 0) { o.needs_check = 1; o[k] = o[k].replace(/\?/g, '').trim(); }
      });
      o['class'] = normClass(o['class']);
      if (/^\d{4}$/.test(toEn(o.session || ''))) { var y = +toEn(o.session); o.session = y + ' – ' + (y + 1); }
      if (!o.session) o.session = S.settings.default_session;
      if (o.class_serial) o.class_serial = +o.class_serial || ''; else delete o.class_serial;
      if (!o.student_id) delete o.student_id; else o.id_manual = 0;
      out.push(o);
    });
    return out;
  }

  function renderData() {
    var m = document.getElementById('main');
    m.innerHTML =
      '<div class="panel"><h3>⬇ এক্সেল ডাউনলোড</h3><p class="help">সব শিক্ষার্থীর তথ্য এক্সেল ফাইলে নামবে। নির্দিষ্ট শ্রেণি বা বাছাই করা শিক্ষার্থীর জন্য “শিক্ষার্থী” ট্যাবের এক্সেল বোতাম ব্যবহার করুন।</p><button class="btn pri" id="xall">⬇ সব শিক্ষার্থী (' + S.students.length + ' জন)</button></div>' +
      '<div class="panel admin-only"><h3>⬆ এক্সেল থেকে ইমপোর্ট</h3><p class="help">পুরনো মাস্টার লিস্ট বা এই সফটওয়্যার থেকে ডাউনলোড করা এক্সেল দিন। “?” চিহ্ন থাকা তথ্য “যাচাই দরকার” হিসেবে চিহ্নিত হবে।</p>' +
      '<input type="file" id="xf" accept=".xlsx,.xls,.csv"><div id="xprev"></div></div>' +
      '<div class="panel"><h3>📷 ছবি একসাথে আপলোড</h3><p class="help">ছবির ফোল্ডার (যেমন Photoshop ফোল্ডার) বাছাই করুন। ফাইলের নাম এক্সেলের ছবির ফাইলের নাম বা ক্রমিক (001_…) দিয়ে মিলিয়ে প্রতিটা শিক্ষার্থীর সাথে বসানো হবে।</p>' +
      '<div class="opt-row"><label>📁 পুরো ফোল্ডার: <input type="file" id="pfolder" webkitdirectory multiple></label><label>🖼 অথবা ছবিগুলো বাছাই: <input type="file" id="pfiles" accept="image/*" multiple></label></div><div id="pprog"></div></div>';
    document.getElementById('xall').onclick = function () { exportExcel(S.students.slice().sort(function (a, b) { return classOrder(a['class']) - classOrder(b['class']) || (a.class_serial || 0) - (b.class_serial || 0); })); };
    document.getElementById('xf').onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      f.arrayBuffer().then(function (buf) {
        var rows;
        try { rows = parseSheet(XLSX.read(buf)); } catch (err) { return toast('⚠ ' + err.message, 4000); }
        var flagged = rows.filter(function (r) { return r.needs_check; }).length;
        var box = document.getElementById('xprev');
        box.innerHTML = '<p><b>' + rows.length + '</b> জন শিক্ষার্থী পাওয়া গেছে, যার মধ্যে <b>' + flagged + '</b> জনের তথ্য যাচাই দরকার।</p>' +
          '<label class="chk" style="display:flex;gap:6px;margin:6px 0"><input type="checkbox" id="promo"> শ্রেণি ১ ধাপ বাড়িয়ে নিন (গত বছরের তালিকা হলে, যেমন ৬ষ্ঠ → ৭ম)</label>' +
          '<div class="opt-row"><label><input type="radio" name="im" value="add" checked> বর্তমান তালিকার সাথে যোগ করুন</label><label><input type="radio" name="im" value="replace"> বর্তমান সব তথ্য মুছে নতুন করে ইমপোর্ট</label></div>' +
          '<button class="btn pri" id="xgo">⬆ ইমপোর্ট করুন</button>';
        document.getElementById('xgo').onclick = function () {
          var replace = box.querySelector('[name=im]:checked').value === 'replace';
          if (document.getElementById('promo').checked) rows.forEach(function (r) { var c = promote(r['class']); if (c !== r['class']) { r.remarks = 'আগের শ্রেণি: ' + r['class'] + (r.remarks ? ' | ' + r.remarks : ''); r['class'] = c; delete r.class_serial; delete r.student_id; } });
          if (replace && !confirm('বর্তমান ' + S.students.length + ' জনের সব তথ্য মুছে যাবে। নিশ্চিত?')) return;
          api('import', { rows: rows, replace: replace }).then(function (j) { toast(j.imported + ' জন ইমপোর্ট হয়েছে'); return load(); });
        };
      });
    };
    document.getElementById('pfiles').onchange = function (e) { document.getElementById('pfolder').onchange(e); };
    document.getElementById('pfolder').onchange = function (e) {
      var files = Array.from(e.target.files).filter(function (f) { return /\.(jpe?g|png|webp)$/i.test(f.name); });
      if (!files.length) return toast('ফোল্ডারে কোনো ছবি নেই');
      var box = document.getElementById('pprog');
      box.innerHTML = '<div class="prog"><i></i></div><p id="ptx">আপলোড হচ্ছে…</p>';
      var matched = 0, unmatched = [], i = 0, CH = 15;
      (function next() {
        if (i >= files.length) {
          box.querySelector('#ptx').innerHTML = '✔ ' + matched + 'টি ছবি বসানো হয়েছে।' + (unmatched.length ? ' ' + unmatched.length + 'টি মেলেনি: <small>' + esc(unmatched.slice(0, 20).join(', ')) + (unmatched.length > 20 ? ' …' : '') + '</small>' : '');
          api('bootstrap').then(function (j) { S.students = j.students; });
          return;
        }
        var fd = new FormData();
        files.slice(i, i + CH).forEach(function (f) { fd.append('files[]', f, f.name); });
        i += CH;
        api('photos_bulk', fd).then(function (j) {
          matched += j.matched; unmatched = unmatched.concat(j.unmatched);
          box.querySelector('.prog i').style.width = Math.min(100, i / files.length * 100) + '%';
          box.querySelector('#ptx').textContent = 'আপলোড হচ্ছে… ' + Math.min(i, files.length) + '/' + files.length;
          next();
        });
      })();
    };
  }

  /* ---------- settings ---------- */
  var SET_FIELDS = [
    ['card_title', 'কার্ডের শিরোনাম'], ['name1', 'প্রতিষ্ঠানের নাম (১ম লাইন)'], ['name2', 'প্রতিষ্ঠানের নাম (২য় লাইন)'], ['address', 'ঠিকানা'], ['slogan', 'সামনের নিচের স্লোগান'],
    ['quote1', 'পেছনের উক্তি (১ম লাইন)'], ['quote2', 'পেছনের উক্তি (২য় লাইন)'], ['quote_src', 'হাদিসের সূত্র'], ['pad_name_en', 'প্যাড: ইংরেজি নাম'], ['pad_estd', 'প্যাড: স্থাপিত'], ['pad_address', 'প্যাড: ঠিকানা লাইন'], ['pad_contact', 'প্যাড: ইমেইল ও মোবাইল'], ['pad_sign_place', 'প্রত্যয়নে স্বাক্ষরের নিচে ঠিকানা'], ['cert_body', 'প্রত্যয়নপত্রের লেখা ({নাম}, {পিতা}, {মাতা}, {গ্রাম}, {ওয়ার্ড}, {ডাকঘর}, {উপজেলা}, {জেলা}, {শ্রেণি}, {রোল}, {সে}, {তার})'], ['cert_wish', 'প্রত্যয়নের শেষ লাইন'], ['test_body', 'প্রশংসাপত্রের লেখা (আরও: {জন্মতারিখ}, {শিক্ষাবর্ষ}, {ছাত্রছাত্রী}, {তাকে})'], ['tc_body', 'ছাড়পত্রের (TC) লেখা'], ['cert_memo_tpl', 'স্মারক নম্বরের ধরন ({বছর}, {শ্রেণি}, {n} = ক্রমিক)'], ['phone', 'ফোন'], ['email', 'ইমেইল'], ['web', 'ওয়েবসাইট'],
    ['notice1', 'নোটিশ (১ম লাইন)'], ['notice2', 'নোটিশ (২য় লাইন)'], ['principal', 'স্বাক্ষরের নিচে পদবি'], ['default_session', 'ডিফল্ট শিক্ষাবর্ষ'], ['qr_text', 'QR কোড: খালি রাখলে মাদ্রাসার নাম, ঠিকানা, ফোন, ইমেইল, ওয়েব দিয়ে কন্টাক্ট কার্ড হবে; চাইলে অন্য লেখা/লিংক দিন']
  ];



  /* ---------- attendance ---------- */
  function todayStr() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  var audioCtx = null;
  function beep(ok) {
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      var o = audioCtx.createOscillator(), g = audioCtx.createGain();
      o.frequency.value = ok ? 1250 : 320; o.type = ok ? 'sine' : 'square';
      g.gain.setValueAtTime(0.12, audioCtx.currentTime); g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + (ok ? 0.15 : 0.4));
      o.connect(g); g.connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + (ok ? 0.16 : 0.42));
    } catch (e) { }
  }
  function renderAttend() {
    var m = document.getElementById('main');
    S.attDay = S.attDay || todayStr();
    S.attClass = S.attClass == null ? '' : S.attClass;
    document.getElementById('pacts').innerHTML = '<input type="date" id="attd" class="date-in" value="' + S.attDay + '" max="' + todayStr() + '"><button class="btn" id="attrep">' + ic('sheet') + 'মাসিক রিপোর্ট</button>';
    m.innerHTML = '<div class="att-top"><div class="panel att-scan"><label for="attq">কার্ডের বারকোড স্ক্যান করুন</label><div class="att-in">' + ic('barcode') + '<input id="attq" autocomplete="off" placeholder="স্ক্যানার দিয়ে স্ক্যান করুন বা আইডি লিখে Enter চাপুন"></div><div id="attlast" class="att-last"><p class="help">স্ক্যান করলেই এখানে শিক্ষার্থীর ছবি ও নাম দেখাবে, আর উপস্থিতি জমা হবে।</p></div></div>' +
      '<div class="panel att-sum" id="attsum"></div></div><div class="panel"><div class="stats" id="attcls"></div><div id="atttbl"><p class="help">লোড হচ্ছে…</p></div></div>';
    var present = {};
    function load() {
      return api('att_day&day=' + S.attDay).then(function (j) { present = {}; j.items.forEach(function (r) { present[r.student_db_id] = r; }); draw(); });
    }
    function list() {
      return S.students.filter(function (s) { return !S.attClass || s['class'] === S.attClass; })
        .sort(function (a, b) { return classOrder(a['class']) - classOrder(b['class']) || (parseInt(toEn(a.roll)) || 999) - (parseInt(toEn(b.roll)) || 999) || (a.class_serial || 0) - (b.class_serial || 0); });
    }
    function draw() {
      var all = S.students, np = all.filter(function (s) { return present[s.id]; }).length;
      document.getElementById('attsum').innerHTML = '<div class="att-date">' + bnDate(new Date(S.attDay + 'T00:00:00')) + (S.attDay === todayStr() ? ' (আজ)' : '') + '</div>' +
        '<div class="att-nums"><div><b>' + toBn(np) + '</b><span>উপস্থিত</span></div><div class="ab"><b>' + toBn(all.length - np) + '</b><span>অনুপস্থিত</span></div><div><b>' + (all.length ? toBn(Math.round(np / all.length * 100)) : '০') + '%</b><span>হার</span></div></div>';
      var byC = {};
      all.forEach(function (s) { var c = s['class'] || '—'; byC[c] = byC[c] || [0, 0]; byC[c][0]++; if (present[s.id]) byC[c][1]++; });
      document.getElementById('attcls').innerHTML = '<button class="stat' + (!S.attClass ? ' on' : '') + '" data-ac="">সব</button>' + Object.keys(byC).sort(function (a, b) { return classOrder(a) - classOrder(b); }).map(function (c) {
        var v = c === '—' ? '' : c;
        return v ? '<button class="stat' + (S.attClass === v ? ' on' : '') + '" data-ac="' + esc(v) + '">' + esc(c) + ' <b>' + toBn(byC[c][1]) + '/' + toBn(byC[c][0]) + '</b></button>' : '';
      }).join('');
      document.querySelectorAll('[data-ac]').forEach(function (b) { b.onclick = function () { S.attClass = b.dataset.ac; draw(); }; });
      var L = list();
      document.getElementById('atttbl').innerHTML = '<div class="att-bulk"><span>' + esc(S.attClass || 'সব শ্রেণি') + ': ' + toBn(L.filter(function (s) { return present[s.id]; }).length) + ' জন উপস্থিত, ' + toBn(L.filter(function (s) { return !present[s.id]; }).length) + ' জন অনুপস্থিত</span>' +
        (S.attClass ? '<button class="btn sm" id="allp">✔ সবাইকে উপস্থিত</button><button class="btn sm" id="alla">সবাইকে অনুপস্থিত</button>' : '') + '<button class="btn sm" id="abpr">🖨 অনুপস্থিতদের তালিকা</button></div>' +
        '<table class="reg att-tbl"><thead><tr><th></th><th>আইডি</th><th>নাম</th><th>শ্রেণি</th><th>রোল</th><th>অবস্থা</th><th>সময়</th></tr></thead><tbody>' +
        L.map(function (s) {
          var p = present[s.id];
          return '<tr class="' + (p ? 'p' : '') + '"><td style="width:44px">' + (s.photo ? '<img src="' + photoUrl(s) + '" class="att-ph" loading="lazy">' : '') + '</td><td>' + esc(s.student_id || '') + '</td><td><b>' + esc(s.name_bn) + '</b></td><td>' + esc(s['class'] || '') + '</td><td>' + esc(s.roll || '') + '</td>' +
            '<td><button class="att-tg' + (p ? ' on' : '') + '" data-tg="' + s.id + '">' + (p ? 'উপস্থিত' : 'অনুপস্থিত') + '</button></td><td style="color:var(--mut);font-size:13px">' + (p ? toBn(String(p.at_time).slice(0, 5)) + (p.method === 'scan' ? ' · স্ক্যান' : '') : '') + '</td></tr>';
        }).join('') + '</tbody></table>';
      document.querySelectorAll('[data-tg]').forEach(function (b) {
        b.onclick = function () {
          var id = +b.dataset.tg, on = !present[id];
          api('att_mark', { day: S.attDay, code: id, present: on }).then(function (j) { if (on) present[id] = { at_time: j.time, method: 'manual' }; else delete present[id]; draw(); });
        };
      });
      var ap = document.getElementById('allp'), aa = document.getElementById('alla');
      function many(on) { api('att_many', { day: S.attDay, ids: L.map(function (s) { return s.id; }), present: on }).then(function (j) { present = {}; j.items.forEach(function (r) { present[r.student_db_id] = r; }); draw(); }); }
      if (ap) ap.onclick = function () { many(true); };
      if (aa) aa.onclick = function () { many(false); };
      document.getElementById('abpr').onclick = function () { printAbsent(L.filter(function (s) { return !present[s.id]; })); };
    }
    function printAbsent(L) {
      var css = '@page{size:A4;margin:12mm}body{font-family:SolaimanLipi,"Hind Siliguri",sans-serif}h1{font-size:18pt;text-align:center;margin:0}h2{font-size:13pt;text-align:center;margin:2mm 0 5mm;font-weight:500}table{width:100%;border-collapse:collapse;font-size:11.5pt}th,td{border:.3mm solid #555;padding:1.6mm 2.5mm;text-align:left}th{background:#eee}';
      var html = '<h1>' + esc(S.settings.name1 + ' ' + S.settings.name2) + '</h1><h2>অনুপস্থিত শিক্ষার্থী: ' + esc(S.attClass || 'সব শ্রেণি') + ', ' + bnDate(new Date(S.attDay + 'T00:00:00')) + ' (' + toBn(L.length) + ' জন)</h2><table><thead><tr><th>ক্রম</th><th>আইডি</th><th>নাম</th><th>পিতার নাম</th><th>শ্রেণি</th><th>রোল</th><th>মোবাইল</th></tr></thead><tbody>' +
        L.map(function (s, i) { return '<tr><td>' + toBn(i + 1) + '</td><td>' + esc(s.student_id || '') + '</td><td>' + esc(s.name_bn) + '</td><td>' + esc(s.father || '') + '</td><td>' + esc(s['class'] || '') + '</td><td>' + esc(s.roll || '') + '</td><td>' + esc(s.mobile || '') + '</td></tr>'; }).join('') + '</tbody></table>';
      runPrint(css, html, []);
    }
    var q = document.getElementById('attq');
    q.focus();
    q.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var code = q.value.trim(); q.value = '';
      if (!code) return;
      api('att_mark', { day: S.attDay, code: code, present: true, method: 'scan' }).then(function (j) {
        var s = j.student; present[s.id] = present[s.id] || { at_time: j.time, method: 'scan' };
        beep(!j.already);
        document.getElementById('attlast').innerHTML = '<div class="att-card' + (j.already ? ' again' : '') + '">' + (s.photo ? '<img src="' + photoUrl(s) + '">' : '<div class="att-noph">ছবি নেই</div>') +
          '<div><b>' + esc(s.name_bn) + '</b><span>' + esc(s.student_id) + ' · ' + esc(s['class'] || '') + (s.roll ? ' · রোল ' + esc(s.roll) : '') + '</span><em>' + (j.already ? 'আগেই উপস্থিত (' + toBn(String(j.time).slice(0, 5)) + ')' : '✔ উপস্থিত, ' + toBn(String(j.time).slice(0, 5))) + '</em></div></div>';
        draw();
      }).catch(function () { beep(false); document.getElementById('attlast').innerHTML = '<div class="att-card bad"><div><b>পাওয়া যায়নি</b><span>' + esc(code) + '</span><em>আবার স্ক্যান করুন</em></div></div>'; });
    });
    // keep the scanner input focused (USB scanners type like a keyboard)
    m.addEventListener('click', function (e) { if (!e.target.closest('input,select,textarea,button')) q.focus(); });
    document.getElementById('attd').onchange = function (e) { S.attDay = e.target.value || todayStr(); load(); };
    document.getElementById('attrep').onclick = openAttReport;
    load();
  }
  function openAttReport() {
    var ym = (S.attDay || todayStr()).slice(0, 7), cls = S.attClass || classList().find(function (c) { return S.students.some(function (s) { return s['class'] === c; }); }) || '';
    var bg = modal('<h2>📊 মাসিক হাজিরা রিপোর্ট</h2><div class="opt-row"><label>মাস <input type="month" id="rym" value="' + ym + '"></label><label>শ্রেণি <select id="rcl">' + classList().map(function (c) { return '<option' + (c === cls ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label></div><div id="rbody" style="overflow:auto;max-height:62vh"></div>' +
      '<div class="foot"><button class="btn" data-x="no">বন্ধ</button><button class="btn gold" data-x="pr">🖨 প্রিন্ট (A4 আড়াআড়ি)</button></div>', true);
    bg.querySelector('.modal').style.width = 'min(1200px,100%)';
    var last = '';
    function build() {
      var y = bg.querySelector('#rym').value, c = bg.querySelector('#rcl').value;
      api('att_month&ym=' + y + '&class=' + encodeURIComponent(c)).then(function (j) {
        var nd = new Date(+y.slice(0, 4), +y.slice(5, 7), 0).getDate(), open = j.open_days;
        var L = S.students.filter(function (s) { return s['class'] === c; }).sort(function (a, b) { return (parseInt(toEn(a.roll)) || 999) - (parseInt(toEn(b.roll)) || 999) || (a.class_serial || 0) - (b.class_serial || 0); });
        var head = '<tr><th>রোল</th><th class="nm">নাম</th>';
        for (var d = 1; d <= nd; d++) head += '<th class="d' + (open.indexOf(d) >= 0 ? '' : ' off') + '">' + toBn(d) + '</th>';
        head += '<th>উপ.</th><th>%</th></tr>';
        var rows = L.map(function (s) {
          var pd = j.present[s.id] || [], r = '<tr><td>' + esc(s.roll || '') + '</td><td class="nm">' + esc(s.name_bn) + '</td>';
          for (var d = 1; d <= nd; d++) r += pd.indexOf(d) >= 0 ? '<td class="P">উ</td>' : (open.indexOf(d) >= 0 ? '<td class="A">অ</td>' : '<td class="off"></td>');
          return r + '<td><b>' + toBn(pd.length) + '</b></td><td>' + (open.length ? toBn(Math.round(pd.length / open.length * 100)) : '—') + '</td></tr>';
        }).join('');
        last = '<div class="rep-h"><b>' + esc(S.settings.name1 + ' ' + S.settings.name2) + '</b><span>মাসিক হাজিরা: ' + esc(c) + ' শ্রেণি, ' + toBn(y.slice(5, 7)) + '/' + toBn(y.slice(0, 4)) + ' · ক্লাস হয়েছে ' + toBn(open.length) + ' দিন · উ = উপস্থিত, অ = অনুপস্থিত</span></div><table class="att-rep"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table>';
        bg.querySelector('#rbody').innerHTML = L.length ? last : '<p class="help">এই শ্রেণিতে কেউ নেই।</p>';
      });
    }
    bg.querySelector('#rym').onchange = build; bg.querySelector('#rcl').onchange = build;
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    bg.querySelector('[data-x=pr]').onclick = function () { runPrint('@page{size:A4 landscape;margin:8mm}body{font-family:SolaimanLipi,"Hind Siliguri",sans-serif}' + ATT_REP_CSS, last, []); };
    build();
  }
  var ATT_REP_CSS = '.rep-h{text-align:center;margin-bottom:3mm}.rep-h b{display:block;font-size:15pt}.rep-h span{font-size:10pt}' +
    '.att-rep{border-collapse:collapse;width:100%;font-size:9pt}.att-rep th,.att-rep td{border:.25mm solid #888;padding:1mm .6mm;text-align:center}.att-rep .nm{text-align:left;white-space:nowrap;padding:1mm 2mm}' +
    '.att-rep .A{color:#b3261e}.att-rep .P{color:#1f7a4d;font-weight:700}.att-rep .off{background:#f1f1f1}.att-rep th.off{color:#aaa}';

  /* ---------- verify mode: walk through every "যাচাই দরকার" student ---------- */
  function openVerify() {
    var list = S.students.filter(function (s) { return s.needs_check == 1 && (!S.fClass || s['class'] === S.fClass); })
      .sort(function (a, b) { return classOrder(a['class']) - classOrder(b['class']) || (a.class_serial || 0) - (b.class_serial || 0); });
    if (!list.length) return toast('যাচাই করার মতো কেউ নেই ✔');
    var i = 0, done = 0;
    var VF = [['name_bn', 'নাম (বাংলা)'], ['name_en', 'Name (English)'], ['father', 'পিতার নাম'], ['mother', 'মাতার নাম'], ['class', 'শ্রেণি', 'class'], ['section', 'শাখা'], ['roll', 'রোল'], ['mobile', 'অভিভাবকের মোবাইল'], ['gender', 'ছাত্র / ছাত্রী', 'gender']];
    var bg = modal('<div id="vbox"></div>', true);
    bg.querySelector('.modal').style.width = 'min(1060px,100%)';
    function show() {
      var s = list[i];
      var f = VF.map(function (fd) {
        var v = s[fd[0]] == null ? '' : String(s[fd[0]]), q = v.indexOf('?') >= 0 ? ' q' : '';
        if (fd[2] === 'class') { var cl = classList(); if (v && cl.indexOf(v) < 0) cl.push(v); return '<label class="' + q + '">' + fd[1] + '<select name="class">' + cl.map(function (c) { return '<option' + (c === v ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>'; }
        if (fd[2] === 'gender') { var gv = v || genderOf(s); return '<label>' + fd[1] + '<select name="gender"><option value=""></option>' + ['ছাত্র', 'ছাত্রী'].map(function (b) { return '<option' + (b === gv ? ' selected' : '') + '>' + b + '</option>'; }).join('') + '</select></label>'; }
        return '<label class="' + q + '">' + fd[1] + '<input name="' + fd[0] + '" value="' + esc(v) + '"></label>';
      }).join('');
      bg.querySelector('#vbox').innerHTML = '<div class="vhead"><h2>🔍 তথ্য যাচাই</h2><span class="vprog"><b>' + toBn(i + 1) + '</b> / ' + toBn(list.length) + (done ? ' · ' + toBn(done) + ' জন যাচাই হয়েছে' : '') + '</span></div>' +
        '<div class="vbar"><i style="width:' + ((i + 1) / list.length * 100).toFixed(1) + '%"></i></div>' +
        '<div class="vgrid"><div class="vphoto">' + (s.photo ? '<img src="' + photoUrl(s) + '" alt="">' : '<div class="nophoto">ছবি নেই</div>') + '<div class="vid">' + esc(s.student_id || '—') + '</div></div>' +
        '<div><div class="form">' + f + '<label class="full' + (String(s.remarks || '').indexOf('?') >= 0 ? ' q' : '') + '">মন্তব্য / স্লিপের নোট<textarea name="remarks" rows="2">' + esc(s.remarks || '') + '</textarea></label></div>' +
        '<p class="help">হলুদ ঘরে “?” আছে, মানে হাতের লেখা পড়া নিশ্চিত হয়নি। ঠিক করে “ঠিক আছে” চাপুন (কিবোর্ডে Ctrl+Enter)।</p></div></div>' +
        '<div class="foot"><button class="btn" data-v="close" style="margin-right:auto">বন্ধ</button><button class="btn" data-v="prev"' + (i ? '' : ' disabled') + '>← আগের</button><button class="btn" data-v="skip">পরে দেখব →</button><button class="btn pri" data-v="ok">✔ ঠিক আছে, পরের জন</button></div>';
      var box = bg.querySelector('#vbox');
      box.querySelector('[data-v=close]').onclick = function () { bg.remove(); renderStudents(); };
      box.querySelector('[data-v=prev]').onclick = function () { if (i) { i--; show(); } };
      box.querySelector('[data-v=skip]').onclick = next;
      box.querySelector('[data-v=ok]').onclick = function () {
        var o = { id: s.id, needs_check: 0 };
        box.querySelectorAll('.form input,.form select,.form textarea').forEach(function (el) { o[el.name] = el.value.trim(); });
        if (!o.name_bn) return toast('নাম লিখুন');
        api('save', o).then(function (j) {
          var k = S.students.findIndex(function (x) { return x.id == j.student.id; });
          if (k >= 0) S.students[k] = j.student;
          list[i] = j.student; done++; next();
        }).catch(function () { });
      };
      var first = box.querySelector('.form .q input, .form .q select') || box.querySelector('.form input');
      if (first) first.focus();
    }
    function next() {
      var j = i + 1;
      while (j < list.length && list[j].needs_check != 1) j++;
      if (j >= list.length) { bg.remove(); toast('শেষ ✔ ' + toBn(done) + ' জন যাচাই হয়েছে', 4000); renderStudents(); return; }
      i = j; show();
    }
    bg.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { var b = bg.querySelector('[data-v=ok]'); if (b) b.click(); } });
    show();
  }

  /* ---------- system: backup, users, log, trash ---------- */
  function fmtSize(b) { return b > 1048576 ? toBn((b / 1048576).toFixed(1)) + ' MB' : toBn(Math.max(1, Math.round(b / 1024))) + ' KB'; }
  function fmtAt(t) { return toBn(String(t || '').slice(0, 16).replace('T', ' ')); }
  var ACT_BN = { login: 'লগইন', logout: 'লগআউট', add: 'যোগ', edit: 'এডিট', delete: 'ডিলিট', restore: 'ফেরত', photo: 'ছবি', import: 'ইমপোর্ট', settings: 'সেটিংস', cert: 'প্রত্যয়ন', backup: 'ব্যাকআপ', user: 'ইউজার', password: 'পাসওয়ার্ড', purge: 'স্থায়ী মুছা', promote: 'প্রমোশন' };
  function renderSystem() {
    var m = document.getElementById('main');
    S.sysTab = S.sysTab || 'backup';
    var tabs = [['backup', '🛡 ব্যাকআপ'], ['users', '👤 ইউজার'], ['promote', '🎓 বছর শেষে প্রমোশন'], ['log', '🕘 কাজের লগ'], ['trash', '🗑 ট্র্যাশ' + (S.trashCount ? ' (' + toBn(S.trashCount) + ')' : '')]];
    m.innerHTML = '<div class="stats sys-tabs">' + tabs.map(function (t) { return '<button class="stat' + (S.sysTab === t[0] ? ' on' : '') + '" data-st="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><div id="sysb"></div>';
    m.querySelectorAll('[data-st]').forEach(function (b) { b.onclick = function () { S.sysTab = b.dataset.st; renderSystem(); }; });
    ({ backup: sysBackup, users: sysUsers, promote: sysPromote, log: sysLog, trash: sysTrash })[S.sysTab](document.getElementById('sysb'));
  }
  function sysBackup(el) {
    el.innerHTML = '<div class="panel"><p class="help">লোড হচ্ছে…</p></div>';
    api('backup_list').then(function (j) {
      var last = j.items[0];
      el.innerHTML = '<div class="panel"><h3>🛡 ব্যাকআপ</h3><p class="help">প্রতিদিন প্রথমবার সফটওয়্যার খুললেই নিজে থেকে একটা ব্যাকআপ হয় (শেষ ১৪টি রাখা হয়)। এতে সব শিক্ষার্থীর তথ্য, ছবি, সেটিংস, প্রত্যয়ন রেজিস্টার আর ইউজার থাকে।' +
        (S.settings.backup_dir2 ? ' দ্বিতীয় কপি যায়: <b>' + esc(S.settings.backup_dir2) + '</b>' : ' সেটিংস থেকে পেনড্রাইভ বা অন্য ড্রাইভে দ্বিতীয় কপির ফোল্ডার দিতে পারেন।') + '</p>' +
        (j.zip ? '' : '<div class="warnbox">এই পিসির PHP তে zip চালু নেই, তাই ব্যাকআপ হচ্ছে না।</div>') +
        '<div class="sys-stat"><div><b>' + (last ? fmtAt(last.at) : '—') + '</b><span>শেষ ব্যাকআপ</span></div><div><b>' + toBn(j.items.length) + 'টি</b><span>সংরক্ষিত</span></div></div>' +
        '<div class="opt-row"><button class="btn pri" id="bknow">🛡 এখনই ব্যাকআপ নিন</button><label class="btn" style="cursor:pointer">⬆ ব্যাকআপ ফাইল থেকে রিস্টোর<input type="file" id="bkup" accept=".zip" style="display:none"></label></div>' +
        '<table class="reg"><thead><tr><th>ফাইল</th><th>ধরন</th><th>সময়</th><th>সাইজ</th><th></th></tr></thead><tbody>' +
        j.items.map(function (b) {
          var kind = /_auto\./.test(b.name) ? 'অটো' : /_safety\./.test(b.name) ? 'রিস্টোরের আগের অবস্থা' : 'নিজে নেওয়া';
          return '<tr><td style="font-family:monospace;font-size:12.5px">' + esc(b.name) + '</td><td>' + kind + '</td><td>' + fmtAt(b.at) + '</td><td>' + fmtSize(b.size) + '</td><td style="white-space:nowrap;text-align:right"><a class="btn sm" href="api.php?a=backup_download&name=' + encodeURIComponent(b.name) + '">⬇ ডাউনলোড</a> <button class="btn sm" data-rs="' + esc(b.name) + '">♻ রিস্টোর</button></td></tr>';
        }).join('') + '</tbody></table>' + (j.items.length ? '' : '<p class="help">এখনো কোনো ব্যাকআপ নেই।</p>') + '</div>';
      el.querySelector('#bknow').onclick = function () {
        var b = this; b.disabled = true; toast('ব্যাকআপ নেওয়া হচ্ছে…', 3000);
        api('backup_create').then(function (k) { toast('ব্যাকআপ হয়েছে ✔ ' + fmtSize(k.created.size) + (k.created.copied_to ? ', কপি: ' + k.created.copied_to : ''), 4000); sysBackup(el); }).catch(function () { b.disabled = false; });
      };
      function confirmRestore(label, run) {
        var bg = modal('<h2>রিস্টোর নিশ্চিত করুন</h2><p><b>' + esc(label) + '</b> এর সময়ের অবস্থায় সব তথ্য ফিরে যাবে। এর পরে যা বদলানো হয়েছে তা চলে যাবে।</p><p class="help">ভয় নেই: রিস্টোরের ঠিক আগের অবস্থার একটা ব্যাকআপ নিজে থেকে রাখা হবে, ভুল হলে সেটা দিয়ে আবার ফেরা যাবে।</p>' +
          '<div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn pri" data-x="yes">♻ রিস্টোর করুন</button></div>');
        bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
        bg.querySelector('[data-x=yes]').onclick = function () {
          this.disabled = true; toast('রিস্টোর হচ্ছে…', 4000);
          run().then(function () { bg.remove(); toast('রিস্টোর হয়েছে ✔', 4000); return load(); }).catch(function () { bg.remove(); });
        };
      }
      el.querySelectorAll('[data-rs]').forEach(function (b) { b.onclick = function () { confirmRestore(b.dataset.rs, function () { return api('backup_restore', { name: b.dataset.rs }); }); }; });
      el.querySelector('#bkup').onchange = function (e) {
        var f = e.target.files[0]; if (!f) return;
        confirmRestore(f.name, function () { var fd = new FormData(); fd.append('file', f); return api('backup_restore', fd); });
      };
    });
  }
  function sysUsers(el) {
    api('users_list').then(function (j) {
      el.innerHTML = '<div class="panel"><h3>👤 ইউজার</h3><p class="help"><b>অ্যাডমিন</b> সব করতে পারেন। <b>অপারেটর</b> শিক্ষার্থী যোগ ও এডিট, ছবি, প্রিন্ট আর প্রত্যয়ন করতে পারেন; ডিলিট, ইমপোর্ট, সেটিংস আর এই পাতা দেখতে পারেন না।</p>' +
        '<table class="reg"><thead><tr><th>ইউজারনেম</th><th>নাম</th><th>ভূমিকা</th><th>অবস্থা</th><th>শেষ লগইন</th><th></th></tr></thead><tbody>' +
        j.users.map(function (u) {
          return '<tr><td><b>' + esc(u.username) + '</b>' + (S.user && u.id == S.user.id ? ' <span class="tag">আপনি</span>' : '') + '</td><td>' + esc(u.name || '') + '</td><td>' + (u.role === 'admin' ? 'অ্যাডমিন' : 'অপারেটর') + '</td><td>' + (u.active == 1 ? 'সক্রিয়' : '<span style="color:var(--red)">বন্ধ</span>') + '</td><td>' + (u.last_login ? fmtAt(u.last_login) : '—') + '</td><td style="text-align:right;white-space:nowrap"><button class="btn sm" data-ue="' + u.id + '">✏️ এডিট</button>' + (S.user && u.id == S.user.id ? '' : ' <button class="btn sm" data-ud="' + u.id + '">🗑</button>') + '</td></tr>';
        }).join('') + '</tbody></table><div class="foot"><button class="btn pri" id="unew">＋ নতুন ইউজার</button></div></div>' +
        '<div class="panel"><h3>আমার পাসওয়ার্ড বদল</h3><div class="form"><label>বর্তমান পাসওয়ার্ড<input type="password" id="op" autocomplete="current-password"></label><label>নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)<input type="password" id="np" autocomplete="new-password"></label></div><div class="foot"><button class="btn pri" id="spw">✔ বদলান</button></div></div>';
      function edit(u) {
        u = u || { role: 'operator', active: 1 };
        var bg = modal('<h2>' + (u.id ? 'ইউজার এডিট: ' + esc(u.username) : 'নতুন ইউজার') + '</h2><div class="form">' +
          '<label>ইউজারনেম (ইংরেজিতে)<input name="username" value="' + esc(u.username || '') + '" autocapitalize="off"></label><label>নাম<input name="name" value="' + esc(u.name || '') + '"></label>' +
          '<label>ভূমিকা<select name="role"><option value="operator"' + (u.role !== 'admin' ? ' selected' : '') + '>অপারেটর</option><option value="admin"' + (u.role === 'admin' ? ' selected' : '') + '>অ্যাডমিন</option></select></label>' +
          '<label>' + (u.id ? 'নতুন পাসওয়ার্ড (না বদলাতে চাইলে খালি রাখুন)' : 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)') + '<input name="password" type="password" autocomplete="new-password"></label>' +
          '<label class="chk full"><input type="checkbox" name="active"' + (u.active == 1 ? ' checked' : '') + '> সক্রিয় (টিক তুলে দিলে লগইন করতে পারবে না)</label></div>' +
          '<div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn pri" data-x="yes">✔ সেভ করুন</button></div>');
        bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
        bg.querySelector('[data-x=yes]').onclick = function () {
          var o = { id: u.id || 0 };
          bg.querySelectorAll('input,select').forEach(function (i) { o[i.name] = i.type === 'checkbox' ? (i.checked ? 1 : 0) : i.value; });
          api('user_save', o).then(function () { bg.remove(); toast('সেভ হয়েছে ✔'); sysUsers(el); }).catch(function () { });
        };
      }
      el.querySelector('#unew').onclick = function () { edit(null); };
      el.querySelectorAll('[data-ue]').forEach(function (b) { b.onclick = function () { edit(j.users.find(function (u) { return u.id == b.dataset.ue; })); }; });
      el.querySelectorAll('[data-ud]').forEach(function (b) {
        b.onclick = function () {
          var u = j.users.find(function (x) { return x.id == b.dataset.ud; });
          var bg = modal('<h2>ইউজার মুছবেন?</h2><p><b>' + esc(u.username) + '</b> আর লগইন করতে পারবে না। (শুধু সাময়িক বন্ধ করতে চাইলে এডিট থেকে “সক্রিয়” টিক তুলে দিন।)</p><div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn pri" style="background:var(--red);border-color:var(--red)" data-x="yes">মুছে ফেলুন</button></div>');
          bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
          bg.querySelector('[data-x=yes]').onclick = function () { api('user_delete', { id: u.id }).then(function () { bg.remove(); sysUsers(el); }).catch(function () { bg.remove(); }); };
        };
      });
      el.querySelector('#spw').onclick = function () {
        api('password', { old: el.querySelector('#op').value, password: el.querySelector('#np').value }).then(function () { toast('পাসওয়ার্ড বদলানো হয়েছে ✔'); el.querySelector('#op').value = el.querySelector('#np').value = ''; });
      };
    });
  }
  function sysPromote(el) {
    var cl = classList(), yrs = (toEn(S.settings.default_session || '').match(/\d{4}/g) || []).map(Number);
    var nextSession = yrs.length ? (yrs[0] + 1) + ' – ' + ((yrs[1] || yrs[0] + 1) + 1) : '';
    var present = cl.filter(function (c) { return S.students.some(function (s) { return s['class'] === c; }); });
    var excl = {};
    function target(c) { var i = cl.indexOf(c); return i >= 0 && i < cl.length - 1 ? cl[i + 1] : '__out__'; }
    el.innerHTML = '<div class="panel"><h3>🎓 বছর শেষে প্রমোশন</h3><p class="help">এক ক্লিকে সব শিক্ষার্থী পরের শ্রেণিতে উঠবে, নতুন শিক্ষাবর্ষ বসবে, আর প্রতিটি শ্রেণিতে নতুন করে ০০১ থেকে আইডি হবে (নতুন বছরের প্রথম দুই অঙ্কসহ)। যারা একই শ্রেণিতে থাকবে তাদের “কয়েকজন থাকবে” থেকে বাদ দিন। সবার শেষ শ্রেণির শিক্ষার্থীরা “উত্তীর্ণ” হয়ে প্রাক্তন তালিকায় যাবে। শুরু করার আগে নিজে থেকে ব্যাকআপ হবে।</p>' +
      '<div class="form" style="max-width:640px"><label>বর্তমান শিক্ষাবর্ষ<input value="' + esc(S.settings.default_session || '') + '" readonly style="background:#f3f6f4"></label><label>নতুন শিক্ষাবর্ষ<input id="pses" value="' + esc(nextSession) + '"></label></div>' +
      '<table class="reg" style="margin-top:10px"><thead><tr><th>এখনকার শ্রেণি</th><th>শিক্ষার্থী</th><th>যাবে</th><th></th></tr></thead><tbody>' +
      present.map(function (c) {
        var n = S.students.filter(function (s) { return s['class'] === c; }).length, t = target(c);
        return '<tr><td><b>' + esc(c) + '</b></td><td>' + toBn(n) + ' জন <span class="pex" data-pc="' + esc(c) + '"></span></td><td><select data-to="' + esc(c) + '"><option value="">একই শ্রেণিতে থাকবে</option>' + cl.map(function (x) { return '<option' + (x === t ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '<option value="__out__"' + (t === '__out__' ? ' selected' : '') + '>উত্তীর্ণ (প্রাক্তন তালিকায়)</option></select></td><td style="text-align:right"><button class="btn sm" data-ex="' + esc(c) + '">কয়েকজন থাকবে</button></td></tr>';
      }).join('') + '</tbody></table>' +
      '<label class="chk" style="margin:14px 0 4px"><input type="checkbox" id="pclr"> উপরে ওঠা শিক্ষার্থীদের রোল মুছে দিন (নতুন রোল পরে দেবেন)</label>' +
      '<div class="foot"><button class="btn pri" id="pgo">🎓 প্রমোশন করুন</button></div></div><div class="panel"><h3>প্রাক্তন শিক্ষার্থী</h3><div id="alum"><p class="help">লোড হচ্ছে…</p></div></div>';
    function badge(c) { var n = (excl[c] || []).length; el.querySelector('[data-pc="' + c + '"]').textContent = n ? '(' + toBn(n) + ' জন থাকবে)' : ''; }
    el.querySelectorAll('[data-ex]').forEach(function (b) {
      b.onclick = function () {
        var c = b.dataset.ex, L = S.students.filter(function (s) { return s['class'] === c; }).sort(function (a, b) { return (parseInt(toEn(a.roll)) || 999) - (parseInt(toEn(b.roll)) || 999); });
        var ex = excl[c] || [];
        var bg = modal('<h2>' + esc(c) + ': কারা একই শ্রেণিতে থাকবে?</h2><p class="help">টিক দেওয়া শিক্ষার্থীরা উপরে উঠবে। যারা থাকবে তাদের টিক তুলে দিন।</p><div class="ex-list">' +
          L.map(function (s) { return '<label class="chk"><input type="checkbox" value="' + s.id + '"' + (ex.indexOf(s.id) >= 0 ? '' : ' checked') + '> ' + esc(s.roll ? 'রোল ' + s.roll + ' · ' : '') + esc(s.name_bn) + ' <small>' + esc(s.student_id || '') + '</small></label>'; }).join('') +
          '</div><div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn pri" data-x="yes">✔ ঠিক আছে</button></div>');
        bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
        bg.querySelector('[data-x=yes]').onclick = function () {
          excl[c] = Array.prototype.filter.call(bg.querySelectorAll('input'), function (i) { return !i.checked; }).map(function (i) { return +i.value; });
          bg.remove(); badge(c);
        };
      };
    });
    el.querySelector('#pgo').onclick = function () {
      var ses = el.querySelector('#pses').value.trim();
      var moves = present.map(function (c) { return { from: c, to: el.querySelector('[data-to="' + c + '"]').value, exclude: excl[c] || [] }; });
      var lines = moves.map(function (m) {
        return '<li><b>' + esc(m.from) + '</b> → ' + (m.to === '__out__' ? 'উত্তীর্ণ' : m.to ? esc(m.to) : 'একই শ্রেণি') + (m.to && m.exclude.length ? ' (' + toBn(m.exclude.length) + ' জন থাকবে)' : '') + '</li>';
      }).join('');
      var bg = modal('<h2>প্রমোশন নিশ্চিত করুন</h2><p>নতুন শিক্ষাবর্ষ: <b>' + esc(ses) + '</b></p><ul class="pl-list">' + lines + '</ul><p class="warnbox">সব অটো আইডি বদলে যাবে, তাই নতুন বছরের আইডি কার্ড প্রিন্ট করতে হবে। শুরুর আগে নিজে থেকে ব্যাকআপ হবে, দরকার হলে সিস্টেম → ব্যাকআপ থেকে আগের অবস্থায় ফেরা যাবে।</p>' +
        '<div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn pri" data-x="yes">🎓 প্রমোশন করুন</button></div>');
      bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
      bg.querySelector('[data-x=yes]').onclick = function () {
        this.disabled = true;
        api('promote', { session: ses, moves: moves, clear_roll: el.querySelector('#pclr').checked }).then(function (j) {
          S.students = j.students; S.settings = j.settings; bg.remove();
          toast('প্রমোশন হয়েছে ✔ ' + toBn(j.promoted) + ' জন উপরে, ' + toBn(j.stay) + ' জন একই শ্রেণিতে, ' + toBn(j.out) + ' জন উত্তীর্ণ', 6000);
          render();
        }).catch(function () { bg.remove(); });
      };
    };
    api('alumni_list').then(function (j) {
      el.querySelector('#alum').innerHTML = j.items.length ? '<div style="max-height:40vh;overflow:auto"><table class="reg"><thead><tr><th>আইডি</th><th>নাম</th><th>শেষ শ্রেণি</th><th>শিক্ষাবর্ষ</th><th>উত্তীর্ণের তারিখ</th></tr></thead><tbody>' +
        j.items.map(function (a) { return '<tr><td>' + esc(a.student_id || '') + '</td><td>' + esc(a.name_bn || '') + '</td><td>' + esc(a['class'] || '') + '</td><td>' + esc(a.session || '') + '</td><td>' + fmtAt(a.at) + '</td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="help">এখনো কেউ নেই।</p>';
    });
  }
  function sysLog(el) {
    var q = S.logQ || '';
    el.innerHTML = '<div class="panel"><h3>🕘 কাজের লগ</h3><p class="help">কে কখন কোন শিক্ষার্থীর কী বদলেছে, কে ডিলিট বা প্রিন্ট করেছে, সব এখানে থাকে। নাম, আইডি বা ইউজারনেম দিয়ে খুঁজুন।</p>' +
      '<div class="bar" style="max-width:460px;margin-bottom:12px"><div class="search">' + ic('search') + '<input type="search" style="padding-right:14px" id="lq" placeholder="খুঁজুন" value="' + esc(q) + '"></div></div><div id="lres"><p class="help">লোড হচ্ছে…</p></div></div>';
    var t = null;
    function run() {
      api('logs&limit=400&q=' + encodeURIComponent(S.logQ || '')).then(function (j) {
        el.querySelector('#lres').innerHTML = j.items.length ? '<div style="max-height:64vh;overflow:auto"><table class="reg"><thead><tr><th>সময়</th><th>ইউজার</th><th>কাজ</th><th>কার</th><th>বিস্তারিত</th></tr></thead><tbody>' +
          j.items.map(function (r) { return '<tr><td style="white-space:nowrap">' + fmtAt(r.at) + '</td><td>' + esc(r.username || '') + '</td><td><span class="tag act-' + esc(r.action) + '">' + esc(ACT_BN[r.action] || r.action) + '</span></td><td>' + esc(r.target || '') + '</td><td style="font-size:13px">' + esc(r.detail || '') + '</td></tr>'; }).join('') +
          '</tbody></table></div>' : '<p class="help">কিছু পাওয়া যায়নি।</p>';
      });
    }
    el.querySelector('#lq').oninput = function (e) { S.logQ = e.target.value; clearTimeout(t); t = setTimeout(run, 300); };
    run();
  }
  function sysTrash(el) {
    api('trash_list').then(function (j) {
      S.trashCount = j.items.length;
      el.innerHTML = '<div class="panel"><h3>🗑 ট্র্যাশ</h3><p class="help">ডিলিট করা শিক্ষার্থী ছবিসহ এখানে ৩০ দিন থাকে, তারপর নিজে থেকে মুছে যায়। “ফেরত আনুন” চাপলে আগের আইডিসহ তালিকায় ফিরে আসবে (সেই আইডি ততদিনে অন্য কেউ পেয়ে থাকলে নতুন আইডি পাবে)।</p>' +
        (j.items.length ? '<table class="reg"><thead><tr><th></th><th>শিক্ষার্থী</th><th>শ্রেণি</th><th>কে ডিলিট করেছে</th><th>কবে</th><th></th></tr></thead><tbody>' +
          j.items.map(function (t) {
            return '<tr><td style="width:52px">' + (t.photo ? '<img src="uploads/photos/' + encodeURIComponent(t.photo) + '" style="width:36px;height:46px;object-fit:cover;border-radius:6px">' : '') + '</td><td><b>' + esc(t.label) + '</b></td><td>' + esc(t['class'] || '') + '</td><td>' + esc(t.username || '') + '</td><td>' + fmtAt(t.at) + '</td><td style="text-align:right;white-space:nowrap"><button class="btn sm pri" data-tr="' + t.id + '">♻ ফেরত আনুন</button> <button class="btn sm" data-tp="' + t.id + '">স্থায়ীভাবে মুছুন</button></td></tr>';
          }).join('') + '</tbody></table>' : '<p class="help">ট্র্যাশ খালি।</p>') + '</div>';
      el.querySelectorAll('[data-tr]').forEach(function (b) {
        b.onclick = function () { api('trash_restore', { ids: [b.dataset.tr] }).then(function (k) { S.students = k.students; toast('ফেরত আনা হয়েছে ✔'); sysTrash(el); }); };
      });
      el.querySelectorAll('[data-tp]').forEach(function (b) {
        b.onclick = function () {
          var bg = modal('<h2>স্থায়ীভাবে মুছবেন?</h2><p>এই শিক্ষার্থীর তথ্য আর ছবি আর ফেরত আনা যাবে না (শুধু পুরনো ব্যাকআপে থাকবে)।</p><div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn pri" style="background:var(--red);border-color:var(--red)" data-x="yes">মুছে ফেলুন</button></div>');
          bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
          bg.querySelector('[data-x=yes]').onclick = function () { api('trash_purge', { ids: [b.dataset.tp] }).then(function () { bg.remove(); sysTrash(el); }); };
        };
      });
    });
  }

  function renderSettings() {
    var m = document.getElementById('main'), st = S.settings;
    var assets = [['logo', 'লোগো'], ['qr', 'QR কোড ছবি'], ['signature', 'অধ্যক্ষের স্বাক্ষর']];
    m.innerHTML = '<div class="edit-grid" style="grid-template-columns:1fr 340px"><div>' +
      '<div class="panel"><h3>লোগো, QR ও স্বাক্ষর</h3><p class="help">PNG (স্বচ্ছ ব্যাকগ্রাউন্ড হলে ভালো) দিন। বদলালেই সব কার্ডে বদলে যাবে।</p>' +
      assets.map(function (a) {
        return '<div class="asset"><div class="pv">' + (st[a[0]] ? '<img src="' + esc(st[a[0]]) + '">' : 'নেই') + '</div><div><b>' + a[1] + '</b><br>' +
          '<input type="file" accept="image/*" data-asset="' + a[0] + '" style="display:none"><button class="btn sm" data-up="' + a[0] + '">⬆ আপলোড</button> ' +
          (st[a[0]] ? '<button class="btn sm red" data-rm="' + a[0] + '">সরান</button>' : '') + '</div></div>';
      }).join('') + '</div>' +
      '<div class="panel"><h3>বাংলা ফন্ট</h3><p class="help">কম্পিউটারে SolaimanLipi বা Nikosh ইনস্টল থাকলে নিজে থেকেই কাজ করবে। অন্য কম্পিউটার বা হোস্টিংয়েও একই রকম দেখাতে ফন্টের .ttf ফাইল একবার আপলোড করে দিন।</p>' +
      '<div class="form"><label>কার্ডের সাধারণ লেখা<select name="font_body" class="fsel">' + FONT_OPTS.map(function (o) { return '<option value="' + o[0] + '"' + (st.font_body === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label>' +
      '<label>প্রতিষ্ঠানের নাম (শিরোনাম)<select name="font_title" class="fsel">' + FONT_OPTS.map(function (o) { return '<option value="' + o[0] + '"' + (st.font_title === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></label></div>' +
      ['SolaimanLipi', 'Nikosh'].map(function (n) {
        var ok = document.fonts.check("16px '" + n + "'", 'অ') && (st['font_' + n] || fontInstalled(n));
        return '<div class="asset" style="margin-top:10px"><div><b style="font-family:\'' + n + '\'">' + n + ' — আমার সোনার বাংলা</b><br><small style="color:var(--mut)">' + (st['font_' + n] ? '✔ ফাইল আপলোড করা আছে' : (fontInstalled(n) ? '✔ এই কম্পিউটারে ইনস্টল আছে' : '✖ পাওয়া যায়নি, .ttf ফাইল আপলোড করুন')) + '</small><br>' +
          '<input type="file" accept=".ttf,.otf,.woff,.woff2" data-asset="font_' + n + '" style="display:none"><button class="btn sm" data-up="font_' + n + '">⬆ ' + n + '.ttf আপলোড</button> ' + (st['font_' + n] ? '<button class="btn sm red" data-rm="font_' + n + '">সরান</button>' : '') + '</div></div>';
      }).join('') +
      '<div class="foot"><button class="btn pri" id="sfont">✔ সেভ করুন</button></div></div>' +
      '<div class="panel"><h3>কার্ডের লেখা</h3><div class="form" id="sf">' +
      SET_FIELDS.map(function (f) { return '<label class="' + (f[0] === 'qr_text' ? 'full' : '') + '">' + f[1] + '<input name="' + f[0] + '" value="' + esc(st[f[0]]) + '"></label>'; }).join('') +
      '<label class="chk full"><input type="checkbox" name="show_section"' + (st.show_section ? ' checked' : '') + '> কার্ডে শ্রেণির পাশে শাখা দেখাবে, যেমন ৬ষ্ঠ (ক)</label></div>' +
      '<div class="foot"><button class="btn pri" id="ssave">✔ সেভ করুন</button></div></div>' +
      '<div class="panel"><h3>শ্রেণি ও আইডির নিয়ম</h3><p class="help">আইডি = শিক্ষাবর্ষের সালের শেষ ২ অঙ্ক + শ্রেণির কোড + শ্রেণিতে ক্রমিক (৩ অঙ্ক)। যেমন 2027 সালে ৬ষ্ঠ শ্রেণির ১ম জন: <b>276001</b>। প্রতি লাইনে “শ্রেণির নাম=কোড” লিখুন।</p>' +
      '<div class="form"><label class="full"><textarea name="classes" id="scl" rows="8">' + esc(st.classes) + '</textarea></label></div>' +
      '<div class="foot"><button class="btn" id="sregen">↻ সব অটো আইডি আবার তৈরি করুন</button><button class="btn pri" id="scls">✔ সেভ করুন</button></div>' +
      '<p class="help">কোনো শ্রেণির ক্রমিক 001 থেকে নতুন করে সাজাতে: <select id="rnc">' + classList().map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select> <button class="btn sm" id="rn">ক্রমিক সাজান</button></p></div>' +
      '<div class="panel"><h3>PVC প্রিন্ট ক্যালিব্রেশন</h3><p class="help">PVC প্রিন্টে ডিজাইন ডানে/বামে বা উপরে/নিচে সরে গেলে এখানে মিলিমিটারে ঠিক করুন (যেমন 0.5 বা -1)।</p>' +
      '<div class="form" style="grid-template-columns:1fr 1fr 1fr"><label>ডানে সরান (মিমি)<input type="number" step="0.1" name="pvc_offset_x" value="' + esc(st.pvc_offset_x) + '"></label><label>নিচে সরান (মিমি)<input type="number" step="0.1" name="pvc_offset_y" value="' + esc(st.pvc_offset_y) + '"></label><label>স্কেল (%)<input type="number" step="0.5" name="pvc_scale" value="' + esc(st.pvc_scale) + '"></label></div>' +
      '<div class="foot"><button class="btn pri" id="spvc">✔ সেভ করুন</button></div></div>' +
      '<div class="panel"><h3>অটো ব্যাকআপের দ্বিতীয় কপি</h3><p class="help">প্রতিদিনের ব্যাকআপের একটা কপি অন্য জায়গায়ও রাখুন: অন্য ড্রাইভ, পেনড্রাইভ বা Google Drive ফোল্ডার। যেমন <b>D:\\CMAM_Backup</b>। খালি রাখলে শুধু সফটওয়্যারের ভেতরে থাকবে।</p><div class="form"><label class="full">ফোল্ডারের পথ<input name="backup_dir2" value="' + esc(st.backup_dir2 || '') + '" placeholder="D:\\CMAM_Backup"></label></div><div class="foot"><button class="btn pri" id="sbk2">✔ সেভ করুন</button></div></div>' +
      '</div><div><div style="position:sticky;top:80px"><div class="preview-card" style="width:324px;height:514px;margin-bottom:16px" id="sp1"></div><div class="preview-card" style="width:324px;height:514px" id="sp2"></div></div></div></div>';
    function pv() {
      var sample = S.students.find(function (s) { return s.photo && !issues(s).length; }) || S.students[0] || {};
      document.getElementById('sp1').innerHTML = CMCard.front(cardData(sample), cardCfg());
      document.getElementById('sp2').innerHTML = CMCard.back(cardCfg());
      CMCard.fitTexts(m);
    }
    document.fonts.ready.then(pv);
    var sf = document.getElementById('sf');
    sf.addEventListener('input', function () {
      sf.querySelectorAll('input').forEach(function (el) { S.settings[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
      pv();
    });
    function save(obj, msg) { return api('settings', obj).then(function (j) { S.settings = j.settings; toast(msg || 'সেভ হয়েছে ✔'); }); }
    document.getElementById('ssave').onclick = function () {
      var o = {}; sf.querySelectorAll('input').forEach(function (el) { o[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
      save(o).then(function () { render(); });
    };
    document.getElementById('scls').onclick = function () { save({ classes: document.getElementById('scl').value }, 'শ্রেণির তালিকা সেভ হয়েছে। আইডি বদলাতে “সব অটো আইডি আবার তৈরি করুন” চাপুন।'); };
    document.getElementById('sregen').onclick = function () {
      save({ classes: document.getElementById('scl').value }, ' ').then(function () { return api('regen_ids'); }).then(function (j) { toast(j.count + ' জনের আইডি আবার তৈরি হয়েছে'); return api('bootstrap'); }).then(function (j) { S.students = j.students; });
    };
    document.getElementById('rn').onclick = function () {
      var c = document.getElementById('rnc').value;
      if (!confirm(c + ' শ্রেণির সবার ক্রমিক ও আইডি 001 থেকে নতুন করে সাজানো হবে। নিশ্চিত?')) return;
      api('renumber', { 'class': c }).then(function (j) { toast(j.count + ' জনের আইডি নতুন করে সাজানো হয়েছে'); return api('bootstrap'); }).then(function (j) { S.students = j.students; });
    };
    m.querySelectorAll('.fsel').forEach(function (el) { el.onchange = function () { S.settings[el.name] = el.value; applyFonts(); document.fonts.ready.then(pv); }; });
    document.getElementById('sfont').onclick = function () { save({ font_body: S.settings.font_body, font_title: S.settings.font_title }); };
    document.getElementById('spvc').onclick = function () {
      var o = {}; ['pvc_offset_x', 'pvc_offset_y', 'pvc_scale'].forEach(function (k) { o[k] = +m.querySelector('[name=' + k + ']').value || (k === 'pvc_scale' ? 100 : 0); });
      save(o);
    };
    document.getElementById('sbk2').onclick = function () { save({ backup_dir2: m.querySelector('[name=backup_dir2]').value.trim() }); };
    m.querySelectorAll('[data-up]').forEach(function (b) {
      var inp = m.querySelector('[data-asset=' + b.dataset.up + ']');
      b.onclick = function () { inp.click(); };
      inp.onchange = function () {
        if (!inp.files[0]) return;
        var fd = new FormData(); fd.append('kind', b.dataset.up); fd.append('file', inp.files[0]);
        api('asset', fd).then(function (j) { S.settings = j.settings; applyFonts(); toast('আপলোড হয়েছে ✔'); document.fonts.ready.then(render); });
      };
    });
    m.querySelectorAll('[data-rm]').forEach(function (b) {
      b.onclick = function () { var fd = new FormData(); fd.append('kind', b.dataset.rm); fd.append('remove', '1'); api('asset', fd).then(function (j) { S.settings = j.settings; applyFonts(); render(); }); };
    });
  }

  /* ---------- start ---------- */
  fetch('api.php?a=me', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (m) {
    if (m.error) { $app.innerHTML = '<div class="login"><h3>ডেটাবেসে সংযোগ হয়নি</h3><p>XAMPP Control Panel থেকে <b>Apache</b> ও <b>MySQL</b> দুটোই চালু করুন, তারপর পেজ রিফ্রেশ দিন।</p><small style="color:#888">' + esc(m.error) + '</small></div>'; return; }
    if (m.ok) load(); else showLogin();
  }).catch(function () {
    $app.innerHTML = '<div class="login"><h3>সার্ভার চালু নেই</h3><p>XAMPP Control Panel থেকে Apache চালু করে <b>http://localhost/cmam</b> খুলুন। ফাইলটি সরাসরি ডাবল-ক্লিক করে খুললে কাজ করবে না।</p></div>';
  });
})();
