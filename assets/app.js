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
    return { name: s.name_bn || s.name_en || '', father: s.father || '', id: s.student_id || '', cls: cls, roll: padRoll(s.roll), session: s.session || S.settings.default_session, mobile: toEn(s.mobile), photo: photoUrl(s) };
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
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>'
  };
  function ic(n) { return '<span class="ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (ICO[n] || '') + '</svg></span>'; }
  /* swap the emoji glyphs used in button / heading text for line icons */
  var EMO = [['🪪', 'card'], ['🖼', 'photo'], ['📷', 'photo'], ['⧉', 'copy'], ['⬇', 'down'], ['⬆', 'up'], ['🗑', 'trash'], ['✏️', 'edit'], ['✎', 'edit'], ['＋', 'plus'], ['🖨', 'print'], ['📁', 'folder'], ['✔', 'check']];
  function iconize(root) {
    if (!root.querySelectorAll) return;
    root.querySelectorAll('button, h3, label, .btn').forEach(function (el) {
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
  new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) { iconize(n); if (n.matches && n.matches('button,h3,label')) iconize(n.parentNode); } }); }); }).observe(document.body, { childList: true, subtree: true });

  /* ---------- login ---------- */
  function showLogin() {
    var st = S.settings || {};
    $app.innerHTML = '<div class="login-wrap"><div class="login-art"><div class="bigarch"><div class="lg">' + (st.logo ? '<img src="' + esc(st.logo) + '" alt="">' : CMCard.logoSvg()) + '</div>' +
      '<h1>চৌমুহনী মাহমুদিয়া<br>আলিম মাদ্রাসা</h1><p>আহাম্মদপুর, চরফ্যাশন, ভোলা</p></div>' +
      '<div class="cap">শিক্ষার্থীর তথ্য, ছবি আর আইডি কার্ড এক জায়গায়।</div></div>' +
      '<div class="login"><form id="lf"><h2>লগইন</h2><p>শিক্ষার্থী ব্যবস্থাপনায় প্রবেশ করতে পাসওয়ার্ড দিন।</p>' +
      '<label for="pw">পাসওয়ার্ড</label><input type="password" id="pw" autocomplete="current-password" autofocus>' +
      '<button class="btn pri">প্রবেশ করুন</button></form></div></div>';
    document.getElementById('lf').onsubmit = function (e) {
      e.preventDefault();
      api('login', { password: document.getElementById('pw').value }).then(load).catch(function () { });
    };
  }
  function load() {
    return api('bootstrap').then(function (j) {
      S.students = j.students; S.settings = j.settings;
      applyFonts();
      render();
      fetch('api.php?a=me', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (m) {
        if (m.default_password) toast('নিরাপত্তার জন্য সেটিংস থেকে পাসওয়ার্ড বদলে নিন (এখন admin123)', 5000);
      });
    });
  }

  /* ---------- layout ---------- */
  var PAGES = {
    students: ['শিক্ষার্থী', 'users', 'নাম, রোল বা আইডি দিয়ে খুঁজুন, তথ্য ঠিক করুন, কার্ড প্রিন্ট করুন।'],
    print: ['প্রিন্ট', 'print', 'পুরো শ্রেণির আইডি কার্ড বা পাসপোর্ট ছবি এক ক্লিকে প্রিন্ট করুন।'],
    data: ['ইমপোর্ট ও এক্সপোর্ট', 'swap', 'এক্সেল থেকে তথ্য আনুন, এক্সেলে নামান, ছবি একসাথে বসান।'],
    settings: ['সেটিংস', 'gear', 'কার্ডের লেখা, লোগো, স্বাক্ষর, ফন্ট আর পাসওয়ার্ড।']
  };
  function render() {
    var st = S.settings;
    var logo = st.logo ? '<img src="' + esc(st.logo) + '" alt="">' : CMCard.logoSvg();
    var pg = PAGES[S.tab];
    $app.innerHTML = '<div class="shell"><aside class="side"><div class="brand"><div class="arch">' + logo + '</div><div><h1>' + esc(st.name1) + '<br>' + esc(st.name2) + '</h1><small>শিক্ষার্থী ব্যবস্থাপনা ও আইডি কার্ড</small></div></div>' +
      '<nav class="nav">' + Object.keys(PAGES).map(function (k) { return '<button data-tab="' + k + '" class="' + (S.tab === k ? 'on' : '') + '"' + (S.tab === k ? ' aria-current="page"' : '') + '>' + ic(PAGES[k][1]) + '<span>' + PAGES[k][0] + '</span></button>'; }).join('') + '</nav>' +
      '<div class="side-foot"><span>শিক্ষাবর্ষ<br>' + esc(toBn(st.default_session || '')) + '</span><button id="logout" title="লগআউট">' + ic('out') + '<span>লগআউট</span></button></div></aside>' +
      '<main class="main"><header class="phead"><div><h2>' + pg[0] + '</h2><p>' + pg[2] + '</p></div><div class="acts" id="pacts"></div></header><div class="wrap" id="main"></div></main></div>';
    $app.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { S.tab = b.dataset.tab; render(); window.scrollTo(0, 0); }; });
    document.getElementById('logout').onclick = function () { api('logout').then(showLogin); };
    ({ students: renderStudents, print: renderPrintTab, data: renderData, settings: renderSettings })[S.tab]();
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
    document.getElementById('pacts').innerHTML = '<button class="btn pri" id="add">' + ic('plus') + 'নতুন শিক্ষার্থী</button>';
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
      '<button class="btn ghost" id="selall">সব বাছাই</button><button class="btn ghost" id="selnone">বাছাই বাতিল</button>' +
      '<button class="btn gold" id="pcard">' + ic('card') + 'আইডি কার্ড প্রিন্ট</button><button class="btn" id="ppass">' + ic('photo') + 'পাসপোর্ট ছবি</button>' +
      '<button class="btn" id="pcopy">' + ic('copy') + 'কপি</button><button class="btn" id="pxls">' + ic('sheet') + 'এক্সেল</button><button class="btn red" id="pdel">' + ic('trash') + 'ডিলিট</button></div>' +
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
    document.getElementById('selall').onclick = function () { filtered().forEach(function (s) { S.sel.add(s.id); }); drawTable(); };
    document.getElementById('selnone').onclick = function () { S.sel.clear(); drawTable(); };
    document.getElementById('pcard').onclick = function () { openCardPrint(targets()); };
    document.getElementById('ppass').onclick = function () { openPassportPrint(targets()); };
    document.getElementById('pcopy').onclick = function () { copyRows(targets()); };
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
    document.getElementById('selnone').style.display = S.sel.size ? '' : 'none';
    document.getElementById('pdel').disabled = !S.sel.size;
    var cols = [['', ''], ['photo', 'ছবি'], ['student_id', 'আইডি'], ['name_bn', 'নাম'], ['father', 'পিতার নাম'], ['class', 'শ্রেণি'], ['section', 'শাখা'], ['roll', 'রোল'], ['mobile', 'মোবাইল'], ['', 'অবস্থা'], ['', '']];
    if (!list.length) { document.getElementById('tbl').innerHTML = '<div class="empty">কোনো শিক্ষার্থী পাওয়া যায়নি</div>'; return; }
    var h = '<table class="list"><thead><tr>' + cols.map(function (c, i) {
      if (i === 0) return '<th style="width:30px"><input type="checkbox" id="ckall"></th>';
      var arrow = S.sort === c[0] ? (S.sortDir > 0 ? ' ▲' : ' ▼') : '';
      return '<th data-sort="' + c[0] + '">' + c[1] + arrow + '</th>';
    }).join('') + '</tr></thead><tbody>';
    list.forEach(function (s) {
      var p = photoUrl(s);
      h += '<tr data-id="' + s.id + '" class="' + (S.sel.has(s.id) ? 'sel' : '') + '">' +
        '<td><input type="checkbox" class="ck"' + (S.sel.has(s.id) ? ' checked' : '') + '></td>' +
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
      openEdit(s);
    };
  }
  function drawTableCount() {
    document.getElementById('selcnt').textContent = S.sel.size ? toBn(S.sel.size) + ' জন বাছাই করা হয়েছে' : 'তালিকার ' + toBn(filtered().length) + ' জনের জন্য';
    document.getElementById('selbar').classList.toggle('has', S.sel.size > 0);
    document.getElementById('selnone').style.display = S.sel.size ? '' : 'none';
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
  ];
  function openEdit(s) {
    var isNew = !s;
    s = s || { session: S.settings.default_session, needs_check: 0, id_manual: 0 };
    var f = '<div class="form">';
    FIELDS.forEach(function (fd) {
      var v = s[fd[0]] == null ? '' : s[fd[0]];
      if (fd[2] === 'class') {
        var cl = classList(); if (v && cl.indexOf(v) < 0) cl.push(v);
        f += '<label>' + fd[1] + '<select name="class"><option value="">— বাছাই করুন —</option>' + cl.map(function (c) { return '<option' + (c === v ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label>';
      } else if (fd[2] === 'blood') {
        f += '<label>' + fd[1] + '<select name="blood_group">' + ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map(function (b) { return '<option' + (b === v ? ' selected' : '') + '>' + b + '</option>'; }).join('') + '</select></label>';
      } else f += '<label>' + fd[1] + '<input name="' + fd[0] + '" value="' + esc(v) + '"></label>';
    });
    f += '<label>স্টুডেন্ট আইডি<input name="student_id" value="' + esc(s.student_id || '') + '"' + (s.id_manual == 1 ? '' : ' readonly style="background:#f3f6f4"') + '></label>' +
      '<label class="chk" style="align-self:end"><input type="checkbox" name="id_manual"' + (s.id_manual == 1 ? ' checked' : '') + '> নিজে আইডি লিখব (অটো বন্ধ)</label>' +
      '<label class="full">মন্তব্য<textarea name="remarks" rows="2">' + esc(s.remarks || '') + '</textarea></label>' +
      '<label class="chk full"><input type="checkbox" name="needs_check"' + (s.needs_check == 1 ? ' checked' : '') + '> তথ্য যাচাই দরকার (যাচাই হলে টিক তুলে দিন)</label></div>';
    var right = '<div><div class="preview-card" id="pv"></div><div class="photo-box">' +
      '<img id="pimg" src="' + (photoUrl(s) || 'data:image/gif;base64,R0lGODlhAQABAAAAACw=') + '"><div><input type="file" id="pfile" accept="image/*" style="display:none">' +
      '<button class="btn" id="pbtn">📷 ছবি ' + (s.photo ? 'বদলান' : 'দিন') + '</button><div style="font-size:12px;color:var(--mut);margin-top:4px">নীল ব্যাকগ্রাউন্ড, পাসপোর্ট সাইজ</div></div></div></div>';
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
    var pf = bg.querySelector('#pfile');
    bg.querySelector('#pbtn').onclick = function () { pf.click(); };
    pf.onchange = function () {
      if (!pf.files[0]) return;
      newPhoto = { file: pf.files[0], url: URL.createObjectURL(pf.files[0]) };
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
    var bg = modal('<h2>ডিলিট নিশ্চিত করুন</h2><p>' + list.length + ' জন শিক্ষার্থী স্থায়ীভাবে মুছে যাবে: <b>' + esc(names) + '</b></p><p class="warnbox">এটা ফেরত আনা যাবে না। চাইলে আগে এক্সেল ডাউনলোড করে রাখুন।</p>' +
      '<div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn pri" style="background:var(--red);border-color:var(--red)" data-x="yes">হ্যাঁ, ডিলিট করুন</button></div>');
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    bg.querySelector('[data-x=yes]').onclick = function () {
      var ids = list.map(function (s) { return s.id; });
      api('delete', { ids: ids }).then(function () {
        S.students = S.students.filter(function (s) { return ids.indexOf(s.id) < 0; });
        ids.forEach(function (i) { S.sel.delete(i); });
        bg.remove(); if (done) done(); toast(ids.length + ' জন ডিলিট হয়েছে'); renderStudents();
      });
    };
  }

  /* ---------- copy & excel ---------- */
  var XCOLS = [
    ['excel_serial', 'ক্রমিক'], ['student_id', 'স্টুডেন্ট আইডি'], ['class_serial', 'শ্রেণি ক্রমিক'], ['name_bn', 'শিক্ষার্থীর নাম (বাংলা)'], ['name_en', 'Student Name (English)'],
    ['father', 'পিতার নাম'], ['mother', 'মাতার নাম'], ['class', 'শ্রেণি'], ['section', 'শাখা'], ['roll', 'রোল'], ['mobile', 'অভিভাবকের মোবাইল'],
    ['session', 'শিক্ষাবর্ষ'], ['blood_group', 'রক্তের গ্রুপ'], ['photo_src', 'ছবির ফাইল'], ['remarks', 'মন্তব্য'], ['needs_check', 'যাচাই দরকার']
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

  function openPassportPrint(list) {
    if (!list.length) return toast('কোনো শিক্ষার্থী নেই');
    var withPhoto = list.filter(function (s) { return s.photo; });
    var bg = modal('<h2>🖼 পাসপোর্ট ছবি প্রিন্ট (40 × 50 মিমি)</h2><p>' + withPhoto.length + ' জনের ছবি আছে' + (withPhoto.length < list.length ? ', ' + (list.length - withPhoto.length) + ' জনের ছবি নেই (বাদ যাবে)' : '') + '।</p>' +
      '<div class="form" style="grid-template-columns:1fr 1fr"><label>প্রতি জনের কপি<input type="number" name="copies" value="1" min="1" max="20"></label>' +
      '<label>সাইজ (মিমি)<select name="size"><option value="40x50" selected>40 × 50</option><option value="35x45">35 × 45</option><option value="30x40">30 × 40</option><option value="25x30">25 × 30 (স্ট্যাম্প)</option></select></label>' +
      '<label class="chk full"><input type="checkbox" name="cap"> ছবির নিচে নাম ও রোল লিখবে</label></div>' +
      '<div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn gold" data-x="go">🖨 প্রিন্ট (A4)</button></div>');
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    bg.querySelector('[data-x=go]').onclick = function () {
      var copies = Math.max(1, +bg.querySelector('[name=copies]').value || 1);
      var sz = bg.querySelector('[name=size]').value.split('x').map(Number);
      var cap = bg.querySelector('[name=cap]').checked;
      bg.remove();
      var pw = sz[0], ph = sz[1], gap = 4, capH = cap ? 6 : 0;
      var cols = Math.floor((210 - 16 + gap) / (pw + gap)), rows = Math.floor((297 - 16 + gap) / (ph + capH + gap));
      var per = cols * rows;
      var L = (210 - (cols * pw + (cols - 1) * gap)) / 2, T = (297 - (rows * (ph + capH) + (rows - 1) * gap)) / 2;
      var items = [];
      withPhoto.forEach(function (s) { for (var k = 0; k < copies; k++) items.push(s); });
      var html = '';
      for (var p = 0; p < items.length; p += per) {
        html += '<div class="pg">' + items.slice(p, p + per).map(function (s, i) {
          var c = i % cols, r = Math.floor(i / cols);
          return '<div class="pp" style="left:' + (L + c * (pw + gap)) + 'mm;top:' + (T + r * (ph + capH + gap)) + 'mm"><img src="' + photoUrl(s) + '">' +
            (cap ? '<div class="cap">' + esc(s.name_bn) + (s.roll ? ' — রোল ' + esc(s.roll) : '') + '</div>' : '') + '</div>';
        }).join('') + '</div>';
      }
      var css = '@page{size:210mm 297mm;margin:0} .pg{width:210mm;height:297mm} .pp{position:absolute;width:' + pw + 'mm} .pp img{display:block;width:' + pw + 'mm;height:' + ph + 'mm;object-fit:cover;outline:.15mm solid #bbb} .pp .cap{font-family:"Hind Siliguri";font-size:7pt;text-align:center;height:' + capH + 'mm;line-height:' + capH + 'mm;white-space:nowrap;overflow:hidden}';
      runPrint(css, html, withPhoto.map(photoUrl));
    };
  }

  /* ---------- print tab ---------- */
  function renderPrintTab() {
    var m = document.getElementById('main');
    var classes = classList().filter(function (c) { return S.students.some(function (s) { return s['class'] === c; }); });
    m.innerHTML = '<div class="panel"><h3>দ্রুত প্রিন্ট</h3><p class="help">পুরো শ্রেণি বা সব শিক্ষার্থীর কার্ড এক ক্লিকে প্রিন্ট করুন। নির্দিষ্ট কয়েকজনের জন্য “শিক্ষার্থী” ট্যাবে বাছাই করে প্রিন্ট দিন।</p>' +
      '<div class="opt-row"><button class="btn gold" data-pc="">🪪 সব শিক্ষার্থীর কার্ড (' + toBn(S.students.length) + ' জন)</button><button class="btn" data-pp="">🖼 সবার পাসপোর্ট ছবি</button></div><div class="plist">' +
      classes.map(function (c) {
        var n = S.students.filter(function (s) { return s['class'] === c; }).length;
        return '<div class="prow"><b>' + esc(c) + '</b><span>' + toBn(n) + ' জন</span><button class="btn gold sm" data-pc="' + esc(c) + '">🪪 আইডি কার্ড</button><button class="btn sm" data-pp="' + esc(c) + '">🖼 পাসপোর্ট ছবি</button></div>';
      }).join('') + '</div></div>' +
      '<div class="panel"><h3>কার্ডের নমুনা</h3><div class="cards-pair"><div class="preview-card" id="s1"></div><div class="preview-card" id="s2"></div></div></div>';
    function byClass(c) { return S.students.filter(function (s) { return !c || s['class'] === c; }).sort(function (a, b) { return classOrder(a['class']) - classOrder(b['class']) || (a.class_serial || 0) - (b.class_serial || 0); }); }
    m.querySelectorAll('[data-pc]').forEach(function (b) { b.onclick = function () { openCardPrint(byClass(b.dataset.pc)); }; });
    m.querySelectorAll('[data-pp]').forEach(function (b) { b.onclick = function () { openPassportPrint(byClass(b.dataset.pp)); }; });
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
    ['session', /সেশন|শিক্ষাবর্ষ/], ['blood_group', /রক্ত/], ['photo_src', /photoshop|ছবির ফাইল/i], ['photo_src2', /gemini/i], ['photo_src3', /পাসপোর্ট/], ['remarks', /মন্তব্য/], ['needs_check', /যাচাই দরকার/]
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
      '<div class="panel"><h3>⬆ এক্সেল থেকে ইমপোর্ট</h3><p class="help">পুরনো মাস্টার লিস্ট বা এই সফটওয়্যার থেকে ডাউনলোড করা এক্সেল দিন। “?” চিহ্ন থাকা তথ্য “যাচাই দরকার” হিসেবে চিহ্নিত হবে।</p>' +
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
    ['quote1', 'পেছনের উক্তি (১ম লাইন)'], ['quote2', 'পেছনের উক্তি (২য় লাইন)'], ['quote_src', 'হাদিসের সূত্র'], ['phone', 'ফোন'], ['email', 'ইমেইল'], ['web', 'ওয়েবসাইট'],
    ['notice1', 'নোটিশ (১ম লাইন)'], ['notice2', 'নোটিশ (২য় লাইন)'], ['principal', 'স্বাক্ষরের নিচে পদবি'], ['default_session', 'ডিফল্ট শিক্ষাবর্ষ'], ['qr_text', 'QR কোড: খালি রাখলে মাদ্রাসার নাম, ঠিকানা, ফোন, ইমেইল, ওয়েব দিয়ে কন্টাক্ট কার্ড হবে; চাইলে অন্য লেখা/লিংক দিন']
  ];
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
      '<div class="panel"><h3>কার্ডের ডিজাইন</h3><div class="opt-row">' +
      [['final', 'ফাইনাল (ক্লাসিক ফ্রন্ট + স্বাক্ষরসহ ব্যাক)'], ['classic', 'ক্লাসিক (মেহরাব খিলান, সাদা)'], ['royal', 'রয়্যাল (গম্বুজ ছবি, সবুজ হেডার)']].map(function (t) { return '<label><input type="radio" name="card_theme" value="' + t[0] + '"' + ((st.card_theme || 'final') === t[0] ? ' checked' : '') + '> ' + t[1] + '</label>'; }).join('') +
      '</div></div>' +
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
      '<div class="panel"><h3>পাসওয়ার্ড বদল</h3><div class="form"><label>নতুন পাসওয়ার্ড<input type="password" id="np"></label></div><div class="foot"><button class="btn pri" id="spw">✔ বদলান</button></div></div>' +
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
    m.querySelectorAll('[name=card_theme]').forEach(function (el) { el.onchange = function () { S.settings.card_theme = el.value; pv(); save({ card_theme: el.value }, 'ডিজাইন বদলানো হয়েছে ✔'); }; });
    m.querySelectorAll('.fsel').forEach(function (el) { el.onchange = function () { S.settings[el.name] = el.value; applyFonts(); document.fonts.ready.then(pv); }; });
    document.getElementById('sfont').onclick = function () { save({ font_body: S.settings.font_body, font_title: S.settings.font_title }); };
    document.getElementById('spvc').onclick = function () {
      var o = {}; ['pvc_offset_x', 'pvc_offset_y', 'pvc_scale'].forEach(function (k) { o[k] = +m.querySelector('[name=' + k + ']').value || (k === 'pvc_scale' ? 100 : 0); });
      save(o);
    };
    document.getElementById('spw').onclick = function () { api('password', { password: document.getElementById('np').value }).then(function () { toast('পাসওয়ার্ড বদলানো হয়েছে ✔'); }); };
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
