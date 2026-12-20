/* CMAM student management + ID card printing */
(function () {
  'use strict';
  var S = { students: [], settings: {}, tab: 'home', q: '', fClass: '', fSection: '', fStatus: '', sort: 'class', sortDir: 1, sel: new Set() };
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
    opt.headers = { 'X-CMAM': '1' };
    if (body instanceof FormData) opt.body = body; else { opt.body = JSON.stringify(body || {}); opt.headers['Content-Type'] = 'application/json'; }
    var ctl = window.AbortController ? new AbortController() : null, slow = /^(backup_|reg_apply_many|import|promote|dup_merge|photos_bulk|backup_restore|regen_ids|clone_site)/.test(action);
    if (ctl) { opt.signal = ctl.signal; setTimeout(function () { ctl.abort(); }, slow ? 600000 : 45000); }
    busy(1);
    return fetch('api.php?a=' + action, opt).then(function (r) { busy(-1); return r; }, function () {
      busy(-1); serverDown(); throw new Error('network');
    }).then(function (r) {
      return r.json().catch(function () { return { error: 'সার্ভার উত্তর দেয়নি (' + r.status + ')। XAMPP-এ Apache ও MySQL চালু আছে কিনা দেখুন।' }; }).then(function (j) {
        if (r.status === 401 && j.error === 'login') { showLogin(j.idle_out ? 'অনেকক্ষণ কাজ না করায় লগআউট হয়েছে। আবার লগইন করুন।' : ''); throw new Error('login'); }
        if (r.status === 403 && j.error === 'change_password') { forcePassword(); throw new Error('change_password'); }
        if (j.error) { toast('⚠ ' + j.error, 4000); throw new Error(j.error); }
        return j;
      });
    });
  }
  /* thin moving line at the top while any request takes longer than 0.3 s */
  var busyN = 0, busyT = null;
  function busy(d) {
    busyN = Math.max(0, busyN + d);
    var el = document.getElementById('topbusy');
    if (!el) { el = document.createElement('div'); el.id = 'topbusy'; document.body.appendChild(el); }
    if (busyN && !busyT && !el.classList.contains('on')) busyT = setTimeout(function () { busyT = null; if (busyN) el.classList.add('on'); }, 300);
    if (!busyN) { clearTimeout(busyT); busyT = null; el.classList.remove('on'); }
  }
  /* the server (XAMPP Apache / MySQL) did not answer */
  function serverDown() {
    if (document.getElementById('srvdown')) return;
    var d = document.createElement('div'); d.id = 'srvdown'; d.setAttribute('role', 'alert');
    d.style.cssText = 'position:fixed;left:50%;top:16px;transform:translateX(-50%);z-index:99999;background:#7a1d12;color:#fff;padding:12px 18px;border-radius:10px;box-shadow:0 6px 24px rgba(0,0,0,.25);font-size:15px;max-width:92vw';
    d.innerHTML = '<b>সার্ভারের সাথে সংযোগ নেই।</b> XAMPP Control Panel খুলে Apache ও MySQL দুটোর পাশে <b>Start</b> চাপুন, তারপর <button class="btn sm" style="margin-left:6px" onclick="location.reload()">রিফ্রেশ</button>';
    document.body.appendChild(d);
  }
  /* admin123 (or another default password) must be changed first */
  function forcePassword() {
    if (document.getElementById('fpw')) return;
    var bg = modal('<form id="fpw"><h2>নতুন পাসওয়ার্ড দিন</h2><p class="help">নিরাপত্তার জন্য পুরনো পাসওয়ার্ড (admin123) বদলাতে হবে। কমপক্ষে ৮ অক্ষর দিন এবং কোথাও লিখে রাখুন।</p>' +
      '<label style="display:block;margin:10px 0;font-weight:600">বর্তমান পাসওয়ার্ড<input style="display:block;width:100%;margin-top:4px;padding:9px 10px;border:1px solid #cfd8d2;border-radius:8px;font-size:15px" type="password" id="fo" autocomplete="current-password" required></label>' +
      '<label style="display:block;margin:10px 0;font-weight:600">নতুন পাসওয়ার্ড<input style="display:block;width:100%;margin-top:4px;padding:9px 10px;border:1px solid #cfd8d2;border-radius:8px;font-size:15px" type="password" id="fn" autocomplete="new-password" minlength="8" required></label>' +
      '<label style="display:block;margin:10px 0;font-weight:600">আবার নতুন পাসওয়ার্ড<input style="display:block;width:100%;margin-top:4px;padding:9px 10px;border:1px solid #cfd8d2;border-radius:8px;font-size:15px" type="password" id="fn2" autocomplete="new-password" minlength="8" required></label>' +
      '<div class="foot"><button type="button" class="btn" id="fout">লগআউট</button><button class="btn pri">পাসওয়ার্ড বদলান</button></div></form>');
    bg.onmousedown = null; bg.addEventListener('mousedown', function (e) { e.stopImmediatePropagation(); }, true);
    var f = bg.querySelector('#fpw');
    bg.querySelector('#fout').onclick = function () { api('logout').then(function () { bg.remove(); showLogin(); }); };
    f.onsubmit = function (e) {
      e.preventDefault();
      var n1 = f.querySelector('#fn').value, n2 = f.querySelector('#fn2').value;
      if (n1 !== n2) return toast('⚠ দুইবার একই পাসওয়ার্ড দিন', 3000);
      api('password', { old: f.querySelector('#fo').value, password: n1 }).then(function () { bg.remove(); toast('পাসওয়ার্ড বদলানো হয়েছে ✔'); load(); }).catch(function () { });
    };
    setTimeout(function () { f.querySelector('#fo').focus(); }, 50);
  }
  /* the Excel library (880 KB) is loaded only when Excel import/export is used */
  var xlsxP = null;
  function needXlsx() {
    if (window.XLSX) return Promise.resolve();
    return xlsxP || (xlsxP = new Promise(function (ok, bad) { var sc = document.createElement('script'); sc.src = 'assets/xlsx.full.min.js?v=' + (window.CMAM_VER || ''); sc.onload = ok; sc.onerror = function () { xlsxP = null; bad(new Error('Excel লাইব্রেরি লোড হয়নি')); }; document.head.appendChild(sc); }));
  }
  var BN = '০১২৩৪৫৬৭৮৯';
  function toEn(s) { return String(s == null ? '' : s).replace(/[০-৯]/g, function (d) { return BN.indexOf(d); }); }
  function classList() {
    return String(S.settings.classes || '').split(/\r?\n/).map(function (l) { return l.split('=')[0].trim(); }).filter(Boolean);
  }
  function classOrder(c) { var i = classList().indexOf(c); return i < 0 ? 999 : i; }
  function photoUrl(s) { return s.photo ? 'uploads/photos/' + encodeURIComponent(s.photo) : ''; }
  function padRoll(r) { r = toEn(r).trim(); return /^\d$/.test(r) ? '0' + r : r; }
  /* class name -> English, from the number in Settings > classes (৭ম=7 -> Seven) */
  var EN_NUM = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Alim 1st Year', 'Alim 2nd Year'];
  function classNum(c) {
    var m = String(S.settings.classes || '').split(/\r?\n/).map(function (l) { return l.split('='); }).filter(function (p) { return p[0].trim() === c; })[0];
    return m && m[1] ? m[1].trim() : toEn(c || '').replace(/\D/g, '');
  }
  function classEn(c) { var n = +classNum(c); return EN_NUM[n] || c || ''; }
  function cardLang() { return (S.cardLang || S.settings.card_lang) === 'en' ? 'en' : 'bn'; }
  function cardData(s) {
    var cls = s['class'] || '', en = cardLang() === 'en';
    if (en) cls = classEn(cls);
    if (S.settings.show_section && s.section) cls += ' (' + (en ? ({ 'ক': 'A', 'খ': 'B', 'গ': 'C', 'ঘ': 'D', 'ঙ': 'E' }[s.section] || s.section) : s.section) + ')';
    var idv = s.reg_no || s.student_id || '';
    var dob = toEn(s.dob || '');
    var rows = en ? [['user', "Father's Name", s.father_en || s.father || ''], ['id', s.reg_no ? 'Reg. No' : 'Student ID', idv], ['book', 'Class', cls], ['cal', 'Date of Birth', dob], ['phone', 'Mobile', toEn(s.mobile)]]
      : [['user', 'পিতার নাম', s.father || ''], ['id', s.reg_no ? 'রেজি. নং' : 'স্টুডেন্ট আইডি', idv], ['book', 'শ্রেণি', cls], ['cal', 'জন্ম তারিখ', dob], ['phone', 'মোবাইল', toEn(s.mobile)]];
    return { rows: rows, name: en ? (s.name_en || s.name_bn || '') : (s.name_bn || s.name_en || ''), father: s.father || '', id: s.student_id || '', cls: cls, roll: padRoll(s.roll), session: s.session || S.settings.default_session, mobile: toEn(s.mobile), photo: photoUrl(s), pos: s.photo_pos || '' };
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
    home: '<path d="M4 20V10.5C4 6.4 7.6 3.6 12 3c4.4.6 8 3.4 8 7.5V20"/><path d="M9 20v-5.5a3 3 0 0 1 6 0V20M3 20h18"/>',
    phone: '<rect x="7" y="3" width="10" height="18" rx="2.2"/><path d="M11 17.5h2"/>',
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
    grade: '<path d="M3 9l9-4.5L21 9l-9 4.5z"/><path d="M7 11.2v4.3c1.4 1.3 3.1 2 5 2s3.6-.7 5-2v-4.3M21 9v5"/>',
    money: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/>',
    phone2: '<rect x="6.5" y="2.5" width="11" height="19" rx="2.2"/><path d="M10.5 18.5h3"/>',
    shield: '<path d="M12 3.5l7 2.8v5.2c0 4.3-3 7.7-7 9-4-1.3-7-4.7-7-9V6.3z"/><path d="M9 12l2.2 2.2L15.5 10"/>',
    restore: '<path d="M4 12a8 8 0 1 0 2.4-5.7M4 4.5v4h4"/>',
    clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7.5V12l3 2"/>',
    user: '<circle cx="12" cy="8.5" r="3.8"/><path d="M5 20a7 7 0 0 1 14 0"/>',
    verify: '<rect x="4" y="3.5" width="16" height="17" rx="2"/><path d="M8.5 12.2l2.3 2.3 4.7-4.7"/>',
    doc: '<path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z"/><path d="M14 3.5v5h5M8.5 13h7M8.5 16.5h5"/>'
  };
  function ic(n) { return '<span class="ic" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + (ICO[n] || '') + '</svg></span>'; }
  /* swap the emoji glyphs used in button / heading text for line icons */
  var EMO = [['📊', 'sheet'], ['🎓', 'up'], ['🛡', 'shield'], ['♻', 'restore'], ['🕘', 'clock'], ['👤', 'user'], ['🔍', 'verify'], ['🪪', 'card'], ['🖼', 'photo'], ['📷', 'photo'], ['⧉', 'copy'], ['⬇', 'down'], ['⬆', 'up'], ['🗑', 'trash'], ['✏️', 'edit'], ['✎', 'edit'], ['＋', 'plus'], ['🖨', 'print'], ['📁', 'folder'], ['✔', 'check'], ['📄', 'doc'], ['📋', 'doc']];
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
  function showLogin(note) {
    var st = S.settings || {};
    $app.innerHTML = '<div class="login-wrap"><div class="login-art"><div class="bigarch"><div class="lg">' + (st.logo ? '<img src="' + esc(st.logo) + '" alt="">' : CMCard.logoSvg()) + '</div>' +
      '<h1>' + esc(st.name1 || '') + '<br>' + esc(st.name2 || '') + '</h1><p>' + esc(st.address || '') + '</p></div>' +
      '<div class="cap">শিক্ষার্থীর তথ্য, ছবি আর আইডি কার্ড এক জায়গায়।</div></div>' +
      '<div class="login"><form id="lf"><h2>লগইন</h2><p>শিক্ষার্থী ব্যবস্থাপনায় প্রবেশ করতে ইউজারনেম আর পাসওয়ার্ড দিন।</p>' + (typeof note === 'string' && note ? '<p class="help" role="status" style="color:#8a4b00">' + esc(note) + '</p>' : '') +
      '<label for="un">ইউজারনেম</label><input id="un" autocomplete="username" autocapitalize="off" spellcheck="false" value="' + esc(localStorage.getItem('cmam_last_user') || '') + '" placeholder="admin">' +
      '<label for="pw">পাসওয়ার্ড</label><input type="password" id="pw" autocomplete="current-password">' +
      '<button class="btn pri">প্রবেশ করুন</button></form></div></div>';
    document.getElementById('lf').onsubmit = function (e) {
      e.preventDefault();
      var un = document.getElementById('un').value.trim();
      api('login', { username: un, password: document.getElementById('pw').value }).then(function (j) { localStorage.setItem('cmam_last_user', un); if (j.must_change) return forcePassword(); return load(); }).catch(function () { });
    };
    document.getElementById(document.getElementById('un').value ? 'pw' : 'un').focus();
  }
  function load() {
    return api('bootstrap').then(function (j) {
      S.students = j.students; S.settings = j.settings; S.user = j.user || { role: 'admin', username: 'admin' }; S.trashCount = j.trash_count || 0;
      if (!isAdmin() && (S.tab === 'settings' || S.tab === 'system')) S.tab = 'home';
      applyFonts();
      render();
      fetch('api.php?a=me', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (m) {
        if (m.default_password) toast('নিরাপত্তার জন্য সিস্টেম পাতা থেকে admin এর পাসওয়ার্ড বদলে নিন (এখন admin123)', 5000);
      });
    });
  }

  /* ---------- layout ---------- */
  var PAGES = {
    home: ['ড্যাশবোর্ড', 'home', 'এক নজরে মাদ্রাসার সব হিসাব: শিক্ষার্থী, হাজিরা, বাকি কাজ আর সাম্প্রতিক কাজ।'],
    teachers: ['শিক্ষক', 'user', 'শিক্ষক ও কর্মচারীর তালিকা আর তথ্য।'],
    students: ['শিক্ষার্থী', 'users', 'নাম, রোল বা আইডি দিয়ে খুঁজুন, তথ্য ঠিক করুন, কার্ড প্রিন্ট করুন।'],
    attend: ['হাজিরা', 'cal', 'কার্ড স্ক্যান করে বা ক্লিক করে উপস্থিতি নিন, মাসিক রিপোর্ট দেখুন।'],
    result: ['রেজাল্ট', 'grade', 'পরীক্ষার নম্বর দিন, GPA আর মেধাক্রম নিজে থেকে হবে, মার্কশিট প্রিন্ট করুন।'],
    exam: ['পরীক্ষা', 'doc', 'পরীক্ষার রুটিন সেট করুন, এডমিট কার্ড, আসন স্টিকার আর হাজিরা শিট প্রিন্ট করুন।'],
    fees: ['বেতন ও ফি', 'money', 'আইডি স্ক্যান বা নাম দিয়ে শিক্ষার্থী খুঁজে টাকা নিন, রসিদ প্রিন্ট করুন, বকেয়া দেখুন।'],
    print: ['আইডি কার্ড প্রিন্ট', 'print', 'শিক্ষার্থী বা শিক্ষক খুঁজুন, কার্ড দেখে প্রিন্ট করুন।'],
    cert: ['প্রত্যয়ন', 'verify', 'শিক্ষার্থী খুঁজে প্রত্যয়নপত্র, প্রশংসাপত্র বা ছাড়পত্র প্রিন্ট করুন।'],
    data: ['ইমপোর্ট ও এক্সপোর্ট', 'swap', 'এক্সেল থেকে তথ্য আনুন, এক্সেলে নামান, ছবি একসাথে বসান।'],
    passport: ['পাসপোর্ট ছবি', 'photo', 'পাসপোর্ট সাইজ ছবি নিয়ে কাজের নতুন অংশ।'],
    settings: ['সেটিংস', 'gear', 'কার্ডের লেখা, লোগো, স্বাক্ষর, ফন্ট, প্রত্যয়নের লেখা।'],
    system: ['সিস্টেম', 'shield', 'ব্যাকআপ, ইউজার, কাজের লগ আর ট্র্যাশ।']
  };
  var ADMIN_PAGES = ['settings', 'system'];
  /* F-PATCH-19h F4: grouped sidebar; fees and passport stay hidden until built */
  var NAV_GROUPS = [['দৈনন্দিন', ['home', 'attend']], ['শিক্ষক ও শিক্ষার্থী', ['teachers', 'students']], ['পরীক্ষা', ['exam', 'result']], ['প্রিন্ট', ['print', 'cert']], ['ব্যবস্থাপনা', ['data', 'settings', 'system']]];
  function navHtml() {
    return NAV_GROUPS.map(function (g) {
      var ks = g[1].filter(function (k) { return PAGES[k] && (isAdmin() || ADMIN_PAGES.indexOf(k) < 0); });
      return ks.length ? '<div class="ng">' + g[0] + '</div>' + ks.map(function (k) { return '<button data-tab="' + k + '" class="' + (S.tab === k ? 'on' : '') + '"' + (S.tab === k ? ' aria-current="page"' : '') + '>' + ic(PAGES[k][1]) + '<span>' + PAGES[k][0] + '</span></button>'; }).join('') : '';
    }).join('');
  }
  function isAdmin() { return !S.user || S.user.role === 'admin'; }
  function render() {
    var st = S.settings;
    var logo = st.logo ? '<img src="' + esc(st.logo) + '" alt="">' : CMCard.logoSvg();
    var pg = PAGES[S.tab];
    $app.innerHTML = '<div class="shell"><aside class="side"><div class="brand"><div class="arch">' + logo + '</div><div><h1>' + esc(st.name1) + '<br>' + esc(st.name2) + '</h1><small>শিক্ষার্থী ব্যবস্থাপনা ও আইডি কার্ড</small></div></div>' +
      '<nav class="nav">' + navHtml() + '</nav>' +
      '<div class="side-foot"><span>' + (S.user ? '<b class="who">' + esc(S.user.username) + '</b> · ' + (S.user.role === 'admin' ? 'অ্যাডমিন' : 'অপারেটর') + '<br>' : '') + 'শিক্ষাবর্ষ ' + esc(toBn(st.default_session || '')) + '</span><button id="logout" title="লগআউট">' + ic('out') + '<span>লগআউট</span></button></div></aside>' +
      '<main class="main"><header class="phead"><div><h2>' + pg[0] + '</h2><p>' + pg[2] + '</p></div><div class="acts" id="pacts"></div><a class="btn web-btn" href="' + esc(st.web_admin_url || '../cmam.edu.bd/admin/') + '" target="_blank" rel="noopener" title="ওয়েবসাইটের নোটিশ, ছবি ও লেখা (আলাদা লগইন)">🌐 ওয়েবসাইট ম্যানেজ</a></header><div class="wrap" id="main"></div><footer class="pfoot">Developed by <a href="https://www.facebook.com/cse.sharif" target="_blank" rel="noopener noreferrer">Sharif Ahmed</a></footer></main></div>';
    $app.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { S.tab = b.dataset.tab; render(); window.scrollTo(0, 0); }; });
    document.getElementById('logout').onclick = function () { api('logout').then(showLogin); };
    document.body.classList.toggle('is-operator', !isAdmin());
    setTimeout(a11yNames, 0);
    ({ exam: renderExam, home: renderHome, students: renderStudents, attend: renderAttend, result: renderResult, fees: renderFeesMaint, passport: renderPassportMaint, teachers: renderTeachers, print: renderPrintTab, cert: renderCertTab, data: renderData, settings: renderSettings, system: renderSystem })[S.tab]();
  }
  function a11yNames() {
    document.querySelectorAll('button[title]:not([aria-label]),a[title]:not([aria-label])').forEach(function (b) { if (!b.textContent.trim()) b.setAttribute('aria-label', b.title); });
  }
  /* F5: dates typed and shown as দিন/মাস/বছর; the native date input stays underneath for the picker and the code */
  function dmyOf(v) { var m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(v || ''); return m ? m[3] + '/' + m[2] + '/' + m[1] : ''; }
  function enhanceDates() {
    document.querySelectorAll('input[type=date]:not([data-dmy])').forEach(function (n) {
      n.setAttribute('data-dmy', '1');
      var w = document.createElement('span'); w.className = 'dmy';
      var t = document.createElement('input'); t.type = 'text'; t.className = 'dmy-t'; t.placeholder = 'দিন/মাস/বছর'; t.inputMode = 'numeric'; t.autocomplete = 'off';
      t.value = dmyOf(n.value); t.setAttribute('aria-label', 'তারিখ (দিন/মাস/বছর)');
      n.parentNode.insertBefore(w, n); w.appendChild(t); w.appendChild(n);
      n.tabIndex = -1; n.classList.add('dmy-n'); n.setAttribute('aria-hidden', 'true');
      function fire() { n.dispatchEvent(new Event('input', { bubbles: true })); n.dispatchEvent(new Event('change', { bubbles: true })); }
      n.addEventListener('change', function () { t.value = dmyOf(n.value); t.classList.remove('bad'); });
      n.addEventListener('click', function () { try { n.showPicker(); } catch (e) { } });
      t.addEventListener('focus', function () { if (n.value) t.value = dmyOf(n.value); });
      function commit() {
        var v = toEn(t.value.trim());
        if (!v) { if (n.value) { n.value = ''; fire(); } return; }
        var m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})$/.exec(v), iso = '';
        if (m) { iso = (m[3].length === 2 ? '20' + m[3] : m[3]) + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[1]).slice(-2); var d = new Date(iso + 'T00:00:00'); if (isNaN(d) || d.getDate() !== +m[1] || d.getMonth() + 1 !== +m[2]) iso = ''; }
        if (iso && ((n.max && iso > n.max) || (n.min && iso < n.min))) iso = '';
        if (!iso) { t.classList.add('bad'); toast('তারিখ দিন/মাস/বছর আকারে লিখুন, যেমন ১৯/১২/২০২৬' + (n.max ? ' (আজকের পরের তারিখ নয়)' : '')); return; }
        t.classList.remove('bad'); t.value = dmyOf(iso);
        if (iso !== n.value) { n.value = iso; fire(); }
      }
      t.addEventListener('change', function (e) { e.stopPropagation(); commit(); });
      t.addEventListener('input', function (e) { e.stopPropagation(); });
      t.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
    });
  }
  setInterval(function () { document.querySelectorAll('input.dmy-n').forEach(function (n) { var t = n.previousSibling; if (t && document.activeElement !== t && dmyOf(n.value) !== t.value && !t.classList.contains('bad')) t.value = dmyOf(n.value); }); }, 1500);
  if (window.MutationObserver) { var a11yT = 0; new MutationObserver(function () { clearTimeout(a11yT); a11yT = setTimeout(function () { a11yNames(); enhanceDates(); }, 120); }).observe(document.documentElement, { childList: true, subtree: true }); }
  function dashCtx() {
    return { S: S, api: api, esc: esc, toBn: toBn, ic: ic, classList: classList, genderOf: genderOf, actBn: ACT_BN,
      go: function (t) { S.tab = t; render(); window.scrollTo(0, 0); }, addStudent: function () { openEdit(null); }, openCertRegister: openCertRegister };
  }
  function renderExam() { if (window.CMAdmit) CMAdmit.render(Object.assign(dashCtx(), { subjectsFor: subjectsFor, padHead: padHead, CERT_CSS: CERT_CSS, runPrint: runPrint, hiresUrl: printUrl, progressBox: progressBox, modal: modal, toast: toast, isAdmin: isAdmin })); }
  function renderHome() { if (window.CMDash) CMDash.render(dashCtx()); else renderStudents(); }
  function renderPassportMaint() { if (window.CMDash) CMDash.maint(dashCtx(), 'পাসপোর্ট ছবি'); }
  function renderFeesMaint() { if (window.CMDash) CMDash.maint(dashCtx(), 'বেতন ও ফি'); else renderFees(); }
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
      if (S.fStatus === 'nomobile' && String(s.mobile || '').replace(/\D/g, '')) return false;
      if (S.fStatus === 'nodob' && s.dob) return false;
      if (S.fStatus === 'dup' && !(S.dupIds && S.dupIds[s.id])) return false;
      if (S.fStatus && S.fStatus.indexOf('g:') === 0 && genderOf(s) !== S.fStatus.slice(2)) return false;
      if (S.fStatus === 'noreg' && String(s.reg_no || '').trim()) return false;
      if (S.fStatus === 'noclass' && s['class']) return false;
      if (S.fReg === 'has' && !String(s.reg_no || '').trim()) return false;
      if (S.fReg === 'none' && String(s.reg_no || '').trim()) return false;
      if (!q) return true;
      if (/^\d{1,3}$/.test(qe)) return toEn(s.roll).trim() === qe || toEn(s.roll).trim() === String(+qe);
      var hay = [s.name_bn, s.name_en, s.father, s.mother, s.student_id, s.mobile, s.roll, s.excel_serial, s.reg_no].join(' ').toLowerCase();
      if (hay.indexOf(q) >= 0 || toEn(hay).indexOf(qe) >= 0) return true;
      return toEn(s.roll).trim() === qe;
    });
    var k = S.sort, d = S.sortDir;
    list.sort(function (a, b) {
      var r;
      if (k === 'class') r = classOrder(a['class']) - classOrder(b['class']) || (a.class_serial || 9999) - (b.class_serial || 9999);
      else if (k === 'roll') r = (+toEn(a.roll) || 9999) - (+toEn(b.roll) || 9999);
      else if (k === 'reg_no') r = (+toEn(a.reg_no) || 1e12) - (+toEn(b.reg_no) || 1e12);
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
    var LEFT = S.fStatus === 'left'; /* INACT-19i */
    if (S.leftN == null) loadLeftN(function () { var e = document.getElementById('leftn'); if (e) e.textContent = toBn(S.leftN); });
    m.innerHTML =
      '<div class="stats act-tabs" role="tablist"><button class="stat' + on(!LEFT) + '" data-act2="a" role="tab">সক্রিয় <b>' + toBn(all.length) + '</b></button><button class="stat' + on(LEFT) + '" data-act2="i" role="tab">নিষ্ক্রিয় <b id="leftn">' + (S.leftN == null ? '…' : toBn(S.leftN)) + '</b></button></div>' +
      (LEFT ? '' : '<div class="stats">' +
      '<button class="stat' + on(!S.fClass && !S.fStatus) + '" data-st="">সব</button>' +
      Object.keys(byClass).filter(function (c) { return c !== '—'; }).sort(function (a, b) { return classOrder(a) - classOrder(b); }).map(function (c) {
        return '<button class="stat' + on(S.fClass === c) + '" data-cl="' + esc(c) + '">' + esc(c) + ' <b>' + toBn(byClass[c]) + '</b></button>';
      }).join('') + '</div>') +
      '<div id="todo"></div>' +
      '<div class="bar"><div class="search">' + ic('search') + '<input type="search" id="q" placeholder="নাম, রোল, আইডি, রেজি বা মোবাইল  ( / চাপুন )" aria-label="শিক্ষার্থী খুঁজুন" value="' + esc(S.q) + '"><span class="scan">' + ic('barcode') + 'স্ক্যান করুন</span></div>' +
      '<select id="fc" aria-label="শ্রেণি"><option value="">সব শ্রেণি</option>' + classes.filter(function (c) { return byClass[c] || LEFT; }).map(function (c) { return '<option' + (S.fClass === c ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select>' +
      (LEFT ? '</div>' : '<select id="ft" aria-label="অবস্থা"><option value="">সব শিক্ষার্থী</option><option value="g:ছাত্র">শুধু ছাত্র</option><option value="g:ছাত্রী">শুধু ছাত্রী</option><option value="check">যাচাই দরকার</option><option value="nophoto">ছবি নেই</option><option value="nomobile">মোবাইল নেই</option><option value="noreg">রেজি নং নেই</option><option value="dup">সম্ভাব্য ডুপ্লিকেট</option><option value="noclass">শ্রেণি নেই</option></select></div>') +
      '<div class="selbar" id="selbar"><span class="cnt" id="selcnt"></span>' +
      (isAdmin() ? '<button class="btn" id="pbulk">' + ic('edit') + 'শ্রেণি / শাখা বদল</button>' : '') +
      '<button class="btn" id="pleave">' + ic('out') + 'নিষ্ক্রিয় করুন</button><button class="btn ghost" id="pclear">বাছাই বাতিল</button></div>' +
      '<div id="tbl"></div>';
    var ftEl = document.getElementById('ft'); if (ftEl) ftEl.value = S.fStatus;
    m.querySelectorAll('[data-act2]').forEach(function (b) { b.onclick = function () { var to = b.dataset.act2 === 'i' ? 'left' : ''; if ((S.fStatus === 'left') === (to === 'left')) return; S.fStatus = to; S.fClass = ''; S.sel.clear(); renderStudents(); }; });
    var q = document.getElementById('q');
    q.oninput = function () { S.q = q.value; drawTable(); scanCheck(q, false); };
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter') scanCheck(q, true); });
    S.fSection = '';
    document.getElementById('fc').onchange = function (e) { S.fClass = e.target.value; S.sel.clear(); renderStudents(); };
    if (ftEl) ftEl.onchange = function (e) { var was = S.fStatus === 'left'; S.fStatus = e.target.value; if (S.fStatus === 'dup') loadDupIds(true); if (was || S.fStatus === 'left') { S.sel.clear(); return renderStudents(); } drawTable(); };

    m.querySelectorAll('[data-st]').forEach(function (el) { el.onclick = function () { S.fStatus = el.dataset.st; S.fClass = ''; renderStudents(); }; });
    m.querySelectorAll('[data-cl]').forEach(function (el) { el.onclick = function () { S.fClass = el.dataset.cl; S.fStatus = ''; renderStudents(); }; });
    document.getElementById('add').onclick = function () { openEdit(null); };
    var vs = document.getElementById('vstart'); if (vs) vs.onclick = function () { openVerify(); };
    var pb = document.getElementById('pbulk'); if (pb) pb.onclick = function () { openBulkSet(selectedList()); };
    loadDupIds(false);
    document.getElementById('pleave').onclick = function () { openLeave(selectedList()); };
    document.getElementById('pclear').onclick = function () { S.sel.clear(); drawTable(); };
    drawTable();
  }
  function selectedList() { return S.students.filter(function (s) { return S.sel.has(s.id); }); }
  /* selection if any, else what is on screen */
  function targets() { var s = selectedList(); return s.length ? s : filtered(); }

  var PAGE = 150;
  function drawTable(more) {
    refreshTodo();
    if (S.fStatus === 'left') return drawLeft();
    var list = filtered();
    var lk = [S.q, S.fClass, S.fSection, S.fStatus, S.sort, S.sortDir].join('|');
    if (more) S.limit = (S.limit || PAGE) + 300; else if (lk !== S._lk || !S.limit) S.limit = PAGE;
    S._lk = lk;
    var cnt = document.getElementById('selcnt');
    cnt.textContent = toBn(S.sel.size) + ' জন বাছাই করা হয়েছে';
    document.getElementById('selbar').classList.toggle('has', S.sel.size > 0);
    var cols = [['', ''], ['photo', 'ছবি'], ['student_id', 'আইডি'], ['name_bn', 'নাম'], ['father', 'পিতার নাম'], ['class', 'শ্রেণি'], ['section', 'শাখা'], ['reg_no', 'রেজি নং'], ['mobile', 'মোবাইল'], ['status', 'অবস্থা'], ['', '']];
    var hide = {};  // all columns shown; on phones .mh columns hide (CSS)
    var show = function (k) { return !hide[k]; };
    if (!list.length) { document.getElementById('tbl').innerHTML = '<div class="empty">কোনো শিক্ষার্থী পাওয়া যায়নি</div>'; return; }
    var h = '<table class="list"><thead><tr>' + cols.map(function (c, i) {
      if (i === 0) return '<th style="width:30px"><input type="checkbox" id="ckall" aria-label="তালিকার সবাই"></th>';
      if (hide[c[0]]) return '';
      var mc = MOB_HIDE.indexOf(c[0]) >= 0 ? ' class="mh"' : '';
      if (c[0] === 'status' || !c[0]) return '<th' + mc + '>' + c[1] + '</th>';
      var arrow = S.sort === c[0] ? (S.sortDir > 0 ? ' ▲' : ' ▼') : '';
      return '<th' + mc + ' data-sort="' + c[0] + '">' + c[1] + arrow + '</th>';
    }).join('') + '</tr></thead><tbody>';
    list.slice(0, S.limit).forEach(function (s) {
      var p = photoUrl(s);
      var dupOf = S.dupIds && S.dupIds[s.id];
      h += '<tr data-id="' + s.id + '" class="' + (S.sel.has(s.id) ? 'sel' : '') + '">' +
        '<td><input type="checkbox" class="ck"' + (S.sel.has(s.id) ? ' checked' : '') + ' aria-label="বাছাই"></td>' +
        (show('photo') ? '<td>' + (p ? '<img class="th" loading="lazy" src="' + p + '" alt="">' : '<div class="noimg">ছবি<br>নেই</div>') + '</td>' : '') +
        '<td class="id">' + esc(s.student_id || '—') + '</td>' +
        '<td class="nm"><button class="nmb" data-act="prof" title="প্রোফাইল দেখুন"><b>' + esc(s.name_bn) + '</b><small>' + esc(s.name_en) + '</small></button></td>' +
        '<td class="mh">' + esc(s.father) + '</td><td>' + esc(s['class']) + '</td><td class="mh">' + esc(s.section) + '</td>' +
        '<td class="mono mh">' + esc(s.reg_no || '') + '</td>' +
        '<td class="mono mh">' + (s.mobile ? '<button class="mob" data-act="mob" title="ক্লিক করলে কপি হবে">' + esc(s.mobile) + '</button>' : '') + '</td>' +
        '<td class="mh">' + statusCell(s, dupOf) + '</td>' +
        '<td class="acts mh"><button class="btn sm" data-act="edit">' + ic('edit') + 'এডিট</button></td></tr>';
    });
    h += '</tbody></table>';
    if (list.length > S.limit) h += '<div class="more-row" style="text-align:center;padding:14px"><button class="btn" id="tmore">আরও ' + toBn(Math.min(300, list.length - S.limit)) + ' জন দেখান</button> <button class="btn" id="tall">সবাই দেখান (' + toBn(list.length) + ')</button> <span class="help">তালিকায় মোট ' + toBn(list.length) + ' জন, দেখানো হচ্ছে ' + toBn(S.limit) + ' জন। খুঁজলে সবার মধ্যে থেকে খোঁজে।</span></div>';
    var tbl = document.getElementById('tbl');
    tbl.innerHTML = h;
    var tm = document.getElementById('tmore'); if (tm) tm.onclick = function () { var y = window.scrollY; drawTable(true); window.scrollTo(0, y); };
    var ta = document.getElementById('tall'); if (ta) ta.onclick = function () { var y = window.scrollY; S.limit = list.length - 300; drawTable(true); window.scrollTo(0, y); };
    var all = document.getElementById('ckall');
    all.checked = list.every(function (s) { return S.sel.has(s.id); });
    all.onchange = function () { list.forEach(function (s) { all.checked ? S.sel.add(s.id) : S.sel.delete(s.id); }); drawTable(); };
    tbl.querySelectorAll('th[data-sort]').forEach(function (th) {
      if (!th.dataset.sort || th.dataset.sort === 'photo') return;
      th.onclick = function () { var k = th.dataset.sort; S.sortDir = S.sort === k ? -S.sortDir : 1; S.sort = k; try { localStorage.setItem('cmam_sort', JSON.stringify([S.sort, S.sortDir])); } catch (e) { } drawTable(); };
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
      if (act && act.dataset.act === 'prof') return openProfile(s);
      if (act && act.dataset.act === 'mob') return copyText(s.mobile, 'মোবাইল নম্বর কপি হয়েছে');
      if (act && act.dataset.act === 'dup') return openDupReview();
      if (act && act.dataset.act === 'menu') return rowMenu(act, s);
      if (act || e.target.closest('td:first-child')) return;
      // clicking anywhere else on the row opens the profile; only the tick box selects
      openProfile(s);
    };
  }
  function drawTableCount() {
    document.getElementById('selcnt').textContent = toBn(S.sel.size) + ' জন বাছাই করা হয়েছে';
    document.getElementById('selbar').classList.toggle('has', S.sel.size > 0);
  }
  var MOB_HIDE = ['father', 'section', 'reg_no', 'mobile', 'status', ''];
  try { var so = JSON.parse(localStorage.getItem('cmam_sort') || 'null'); if (so && so[0]) { S.sort = so[0]; S.sortDir = so[1] || 1; } } catch (e) { }
  /* S2: status as small dots in the normal list; full tags only while a status filter is on */
  function statusCell(s, dupOf) {
    var t = issues(s);
    if (S.fStatus) return t.map(function (x) { return '<span class="tag ' + x[0] + '">' + x[1] + '</span>'; }).join('') +
      (dupOf ? '<button class="tag d" data-act="dup" title="সম্ভাব্য ডুপ্লিকেট — রিভিউ পেজ খুলুন">ডুপ্লিকেট?</button>' : '');
    var tip = t.map(function (x) { return x[1]; }).concat(dupOf ? ['সম্ভাব্য ডুপ্লিকেট'] : []).join(', ');
    return tip ? '<span class="sdots" title="' + esc(tip) + '" aria-label="' + esc(tip) + '">' + t.map(function (x) { return '<i class="sd ' + x[0] + '"></i>'; }).join('') + (dupOf ? '<i class="sd d"></i>' : '') + '</span>' : '<span class="sd-ok" title="সব তথ্য আছে">✓</span>';
  }
  /* A2: one short line of what still needs fixing */
  function todoLine(all) {
    var noCls = all.filter(function (s) { return !s['class']; }).length;
    var noPh = all.filter(function (s) { return !s.photo; }).length;
    var pairs = S.dupIds ? Math.round(Object.keys(S.dupIds).length / 2) : 0;
    var it = [];
    if (noCls) it.push('<button data-todo="noclass">শ্রেণি নেই <b>' + toBn(noCls) + '</b> জন</button>');
    if (pairs) it.push('<button data-todo="dup">ডুপ্লিকেট <b>' + toBn(pairs) + '</b> জোড়া</button><button data-todo="review" class="lnk">মিলিয়ে দেখুন</button>');
    if (noPh) it.push('<button data-todo="nophoto">ছবি নেই <b>' + toBn(noPh) + '</b> জন</button>');
    var lg = '<span class="sd-legend"><i class="sd w"></i>যাচাই দরকার <i class="sd r"></i>ছবি/আইডি/শ্রেণি নেই <i class="sd d"></i>ডুপ্লিকেট <span class="sd-ok">✓</span> সব ঠিক</span>';
    return '<div class="todo">' + (it.length ? '<span>ঠিক করা বাকি:</span>' + it.join('<i>·</i>') : '') + (S.fStatus ? '' : lg) + '</div>';
  }
  function refreshTodo() {
    var el = document.getElementById('todo'); if (!el) return;
    var h = todoLine(S.students); if (el.innerHTML === h) return;
    el.innerHTML = h;
    el.querySelectorAll('[data-todo]').forEach(function (b) { b.onclick = function () { var k = b.dataset.todo; if (k === 'review') return openDupReview(); S.fStatus = k; S.fClass = ''; S.sel.clear(); if (k === 'dup') loadDupIds(true); renderStudents(); }; });
  }
  /* A1: students who left (TC) or passed out; can be brought back */
  function drawLeft() {
    document.getElementById('selbar').classList.remove('has');
    var tbl = document.getElementById('tbl');
    tbl.innerHTML = '<div class="empty">লোড হচ্ছে…</div>';
    api('left_list').then(function (j) {
      var q = S.q.trim().toLowerCase();
      S.leftItems = j.items || []; S.leftN = S.leftItems.length; var ln = document.getElementById('leftn'); if (ln) ln.textContent = toBn(S.leftN);
      var L = S.leftItems.filter(function (a) { return (!S.fClass || a['class'] === S.fClass) && (!q || [a.name_bn, a.student_id, a.reg_no, a.father].join(' ').toLowerCase().indexOf(q) >= 0); });
      if (!L.length) { tbl.innerHTML = '<div class="empty">' + (q || S.fClass ? 'কেউ মেলেনি' : 'কোনো নিষ্ক্রিয় শিক্ষার্থী নেই') + '</div>'; return; }
      tbl.innerHTML = '<p class="help left-help">নিষ্ক্রিয়দের এডমিট, হাজিরা, রেজাল্ট বা আইডি কার্ড হয় না, মোট সংখ্যাতেও ধরা হয় না। প্রত্যয়ন বা TC দেওয়া যাবে “প্রত্যয়ন” পাতা থেকে।</p><table class="list"><thead><tr><th>আইডি</th><th>নাম</th><th class="mh">পিতার নাম</th><th>শ্রেণি</th><th class="mh">কারণ</th><th class="mh">তারিখ</th><th></th></tr></thead><tbody>' +
        L.map(function (a) {
          return '<tr><td class="id">' + esc(a.student_id || '—') + '</td><td class="nm"><b>' + esc(a.name_bn || '') + '</b></td><td class="mh">' + esc(a.father || '') + '</td><td>' + esc(a['class'] || '') + '</td><td class="mh">' + esc(a.reason || 'উত্তীর্ণ') + '</td><td class="mh">' + fmtAt(a.at) + '</td>' +
            '<td class="acts"><button class="btn sm" data-ret="' + a.id + '">' + ic('restore') + 'সক্রিয় করুন</button></td></tr>';
        }).join('') + '</tbody></table>';
      tbl.querySelectorAll('[data-ret]').forEach(function (b) {
        b.onclick = function () {
          b.disabled = true;
          api('student_return', { id: +b.dataset.ret }).then(function (r) { S.students = r.students; S.leftN = null; toast('আবার সক্রিয় করা হয়েছে ✔'); renderStudents(); }, function () { b.disabled = false; });
        };
      });
    });
  }
  function loadLeftN(cb) { api('left_list').then(function (j) { S.leftItems = j.items || []; S.leftN = S.leftItems.length; if (cb) cb(); }).catch(function () { }); }
  function openLeave(list) {
    if (!list.length) return;
    var bg = modal('<h2>' + toBn(list.length) + ' জনকে নিষ্ক্রিয় করুন</h2>' +
      '<p class="help">নিষ্ক্রিয় করলে তথ্য মুছে যায় না, শ্রেণিসহ সব সেভ থাকে। তবে সক্রিয় তালিকা, হাজিরা, এডমিট, রেজাল্ট আর আইডি কার্ডে আসবে না। শিক্ষার্থী পাতার “নিষ্ক্রিয়” ট্যাব থেকে যেকোনো সময় আবার সক্রিয় করা যাবে।</p>' +
      '<div class="pk-sel">' + list.slice(0, 12).map(function (s) { return '<span class="pk-chip">' + esc(s.name_bn) + ' <small>' + esc(s.student_id || '') + '</small></span>'; }).join('') + (list.length > 12 ? '<span class="help">আরও ' + toBn(list.length - 12) + ' জন</span>' : '') + '</div>' +
      '<b>কারণ</b><div class="opt-row"><label><input type="radio" name="lr" value="পড়া ছেড়ে দিয়েছে" checked> পড়া ছেড়ে দিয়েছে</label><label><input type="radio" name="lr" value="TC নিয়েছে"> TC নিয়েছে</label><label><input type="radio" name="lr" value="অন্য কারণ"> অন্য কারণ</label></div>' +
      '<label class="full">নোট (ইচ্ছা করলে)<input id="lnote" maxlength="120" style="width:100%"></label>' +
      '<div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn pri" data-x="yes">নিষ্ক্রিয় করুন</button></div>');
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    bg.querySelector('[data-x=yes]').onclick = function () {
      var r = bg.querySelector('[name=lr]:checked').value, n = bg.querySelector('#lnote').value.trim();
      this.disabled = true;
      api('student_leave', { ids: list.map(function (s) { return s.id; }), reason: r + (n ? ' — ' + n : '') }).then(function (j) {
        S.students = j.students; S.leftN = null; S.sel.clear(); bg.remove(); toast(toBn(j.left) + ' জনকে নিষ্ক্রিয় করা হয়েছে'); renderStudents();
      }, function () { bg.remove(); });
    };
  }

  /* ---------- student list helpers: columns, menus, duplicates, profile, bulk change ---------- */
  function go(t) { S.tab = t; render(); window.scrollTo(0, 0); }
  var STU_COLS = [['photo', 'ছবি'], ['father', 'পিতার নাম'], ['section', 'শাখা'], ['reg_no', 'রেজি নং'], ['mobile', 'মোবাইল'], ['status', 'অবস্থা']];
  function colPrefs() { try { return JSON.parse(localStorage.getItem('cmam_cols') || '{}') || {}; } catch (e) { return {}; } }
  function colOn(k) { var o = colPrefs(); return o[k] !== 0; }
  function dd(id, label, inner) {
    return '<div class="dd" id="dd-' + id + '"><button class="btn" data-dd aria-haspopup="menu" aria-expanded="false">' + label + ' <span class="dd-car">▾</span></button><div class="dd-m" role="menu">' + inner + '</div></div>';
  }
  function closeDd(except) { document.querySelectorAll('.dd.open').forEach(function (d) { if (d !== except) { d.classList.remove('open'); var b = d.querySelector('[data-dd]'); if (b) b.setAttribute('aria-expanded', 'false'); } }); var rm = document.getElementById('rowmenu'); if (rm && rm !== except) rm.remove(); }
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-dd]');
    if (t) {
      var d = t.parentNode, o = !d.classList.contains('open'); closeDd(d);
      if (o) { var mm = d.querySelector('.dd-m'), r = t.getBoundingClientRect(); mm.style.visibility = 'hidden'; d.classList.add('open');
        var w = mm.offsetWidth, h = mm.offsetHeight, top = r.bottom + 6; if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
        mm.style.top = top + 'px'; mm.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + 'px'; mm.style.visibility = ''; }
      else d.classList.remove('open');
      t.setAttribute('aria-expanded', o ? 'true' : 'false'); return;
    }
    if (!e.target.closest('.dd-m') && !e.target.closest('#rowmenu') && !e.target.closest('[data-act=menu]')) closeDd();
  });
  window.addEventListener('resize', function () { closeDd(); });
  window.addEventListener('scroll', function () { if (document.querySelector('.dd.open,#rowmenu')) closeDd(); }, { passive: true });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { closeDd(); var pr = document.getElementById('profile'); if (pr) pr.remove(); }
    if (e.key === '/' && S.tab === 'students' && !/INPUT|TEXTAREA|SELECT/.test((document.activeElement || {}).tagName || '') && !document.querySelector('.modal-bg')) {
      var q = document.getElementById('q'); if (q) { e.preventDefault(); q.focus(); q.select(); }
    }
  });
  function copyText(t, msg) {
    var done = function () { toast(msg || 'কপি হয়েছে ✔'); };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(done, fallback); else fallback();
    function fallback() { var a = document.createElement('textarea'); a.value = t; a.style.position = 'fixed'; a.style.opacity = '0'; document.body.appendChild(a); a.select(); try { document.execCommand('copy'); done(); } catch (e) { toast('কপি করা যায়নি'); } a.remove(); }
  }
  function rowMenu(btn, s) {
    closeDd();
    var m = document.createElement('div'); m.id = 'rowmenu'; m.className = 'dd-m rowmenu'; m.setAttribute('role', 'menu');
    m.innerHTML = '<button data-r="prof">' + ic('users') + 'প্রোফাইল দেখুন</button><button data-r="view">' + ic('card') + 'আইডি কার্ড দেখুন</button><button data-r="cert">' + ic('doc') + 'প্রত্যয়নপত্র</button>' +
      '<button data-r="copy">' + ic('copy') + 'তথ্য কপি</button>' + (s.photo ? '<button data-r="dl">' + ic('down') + 'ছবি ডাউনলোড</button>' : '');
    m.style.visibility = 'hidden'; document.body.appendChild(m);
    var r = btn.getBoundingClientRect(), h = m.offsetHeight, top = r.bottom + 4;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 4);
    m.style.top = top + 'px'; m.style.left = Math.max(8, r.right - m.offsetWidth) + 'px'; m.style.visibility = '';
    m.onclick = function (e) {
      var b = e.target.closest('[data-r]'); if (!b) return; m.remove();
      ({ prof: openProfile, view: openView, cert: openCertificate, copy: copyOne, dl: function (x) { downloadPhotos([x]); } })[b.dataset.r](s);
    };
    var f = m.querySelector('button'); if (f) f.focus({ preventScroll: true });
  }
  function loadDupIds(force) {
    if (S.dupLoading || (S.dupIds && !force && Date.now() - S.dupAt < 300000)) return;
    S.dupLoading = true;
    api('dup_ids').then(function (j) { S.dupIds = j.ids || {}; S.dupAt = Date.now(); S.dupLoading = false; if (S.tab === 'students' && document.getElementById('tbl')) drawTable(); })
      .catch(function () { S.dupLoading = false; });
  }
  function openDupReview() { go('data'); setTimeout(function () { var d = document.getElementById('dupopen'); if (d) d.click(); }, 400); }

  /* everything that can be done for one student, used by the profile panel and the edit dialog */
  var SERVICES = [
    ['ms', 'grade', 'মার্কশিট প্রিন্ট', 'যেকোনো পরীক্ষার ট্রান্সক্রিপ্ট'],
    ['admit', 'doc', 'এডমিট কার্ড', 'রুটিনসহ এই শিক্ষার্থীর প্রবেশপত্র'],
    ['att', 'cal', 'আজ উপস্থিত', 'আজকের হাজিরায় যোগ করুন'],
    ['dl', 'down', 'ছবি ডাউনলোড', 'আসল মানের ছবি'],
    ['fix', 'photo', 'ছবি ঠিক করুন', 'ঘোরানো, কাটা, উজ্জ্বলতা']
  ];
  function serviceGrid(s, compact) {
    return '<div class="svc' + (compact ? ' c' : '') + '">' + SERVICES.filter(function (x) { return !((x[0] === 'dl' || x[0] === 'fix') && !s.photo); }).map(function (x) {
      return '<button type="button" data-svc="' + x[0] + '">' + ic(x[1]) + '<span><b>' + x[2] + '</b>' + (compact ? '' : '<small>' + x[3] + '</small>') + '</span></button>';
    }).join('') + '</div>';
  }
  function runService(k, s, done) {
    var close = function () { if (done) done(); };
    if (k === 'card') { close(); openCardPrint([s]); }
    else if (k === 'view') { close(); openView(s); }
    else if (k === 'cert') { close(); openCertificate(s); }
    else if (k === 'ms') pickMarksheet(s, close);
    else if (k === 'admit') pickAdmit(s);
    else if (k === 'att') api('att_mark', { code: s.id, present: true, method: 'manual' }).then(function (j) { toast(j.already ? 'আজ আগেই উপস্থিত দেওয়া আছে' : 'আজ উপস্থিত ✔ (' + toBn(j.time || '') + ')'); });
    else if (k === 'sms') { close(); openSms([s], ''); }
    else if (k === 'dl') downloadPhotos([s]);
    else if (k === 'copy') copyOne(s);
    else if (k === 'fix') { close(); openPhotoFix(s, function (st) { var i = S.students.findIndex(function (x) { return x.id == st.id; }); if (i >= 0) S.students[i] = st; if (S.tab === 'students') renderStudents(); }); }
  }
  function bindServices(box, s, done) { box.querySelectorAll('[data-svc]').forEach(function (b) { b.onclick = function () { runService(b.dataset.svc, s, done); }; }); }
  /* marksheet of one student; merit position is worked out against the whole class */
  function admitCtx() { return Object.assign(dashCtx(), { subjectsFor: subjectsFor, padHead: padHead, CERT_CSS: CERT_CSS, runPrint: runPrint, hiresUrl: printUrl, progressBox: progressBox, modal: modal, toast: toast, isAdmin: isAdmin }); }
  /* admit for one student: every exam shown; printable only after its routine is saved and until the last exam date */
  function pickAdmit(s) {
    if (!window.CMAdmit || !CMAdmit.printOne) return toast('এডমিট কার্ড অংশ লোড হয়নি');
    api('exam_cfg').then(function (cfg) {
      S.examCfg = cfg;
      var exams = String(S.settings.exams || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean), today = todayStr(), first = '';
      var st = exams.map(function (e) {
        var r = ((cfg.routines || {})[e] || {})[s['class']] || [], ds = r.map(function (x) { return x.date || ''; }).filter(Boolean).sort();
        var last = ds[ds.length - 1] || '';
        var k = !r.length ? 'np' : (last && last < today) ? 'over' : 'ok';
        if (k === 'ok' && !first) first = e;
        return { e: e, k: k, last: last };
      });
      var bg = modal('<h2>এডমিট কার্ড — ' + esc(s.name_bn || '') + '</h2><b>পরীক্ষা</b><div class="adm-pick">' + st.map(function (x) {
        var note = x.k === 'np' ? 'এডমিট প্রকাশিত হয়নি' : x.k === 'over' ? 'পরীক্ষা শেষ, এডমিট আর পাওয়া যাবে না' : (x.last ? 'শেষ পরীক্ষা ' + bnDate(new Date(x.last + 'T00:00:00')) : 'প্রিন্ট করা যাবে');
        return '<label class="adm-o ' + x.k + '"><input type="radio" name="ax" value="' + esc(x.e) + '"' + (x.k !== 'ok' ? ' disabled' : '') + (x.e === first ? ' checked' : '') + '><span><b>' + esc(x.e) + '</b><small>' + note + '</small></span></label>';
      }).join('') + '</div>' +
        (first ? '<b>ভাষা</b><div class="opt-row"><label><input type="radio" name="al" value="bn" checked> বাংলা</label><label><input type="radio" name="al" value="en"> English</label></div>' : '<p class="help">এখন কোনো পরীক্ষার এডমিট প্রিন্ট করার সময় নয়। “পরীক্ষা” পাতায় রুটিন সেভ করলে এডমিট প্রকাশিত হবে।</p>') +
        '<div class="foot"><button class="btn" data-x="no">বন্ধ</button>' + (first ? '<button class="btn gold" data-x="go">' + ic('print') + 'প্রিন্ট</button>' : '') + '</div>');
      bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
      var go = bg.querySelector('[data-x=go]');
      if (go) go.onclick = function () { var c = bg.querySelector('[name=ax]:checked'); if (!c) return; var en = bg.querySelector('[name=al]:checked').value === 'en'; bg.remove(); CMAdmit.printOne(admitCtx(), s, c.value, en); };
    });
  }
  function printOneMarksheet(s, exam, session) {
    var L = S.students.filter(function (x) { return x['class'] === s['class']; });
    api('marks_get&exam=' + encodeURIComponent(exam) + '&session=' + encodeURIComponent(session) + '&class=' + encodeURIComponent(s['class'] || '')).then(function (j) {
      var mk = j.marks || {}; if (!mk[s.id]) return toast('এই পরীক্ষায় এর কোনো নম্বর দেওয়া নেই');
      printMarksheets(L, subjectsFor(s['class']), mk, exam, session, s.id);
    });
  }
  function pickMarksheet(s, close) {
    api('student_profile&id=' + s.id).then(function (j) {
      var ex = Object.keys(j.marks || {});
      if (!ex.length) return toast('এই শিক্ষার্থীর কোনো পরীক্ষার নম্বর দেওয়া নেই', 3500);
      if (ex.length === 1) { var k = ex[0].split('|'); return printOneMarksheet(s, k[0], k[1]); }
      var bg = modal('<h2>কোন পরীক্ষার মার্কশিট?</h2><div class="svc c">' + ex.map(function (k) { var a = k.split('|'); return '<button type="button" data-k="' + esc(k) + '">' + ic('grade') + '<span><b>' + esc(a[0]) + '</b><small>' + esc(toBn(a[1] || '')) + '</small></span></button>'; }).join('') + '</div><div class="foot"><button class="btn" data-x="no">বাতিল</button></div>');
      bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
      bg.querySelectorAll('[data-k]').forEach(function (b) { b.onclick = function () { var a = b.dataset.k.split('|'); bg.remove(); printOneMarksheet(s, a[0], a[1]); }; });
    });
  }
  function resultTable(s, marks) {
    var subs = subjectsFor(s['class']), ex = Object.keys(marks || {});
    if (!ex.length) return '<p class="help">এখনো কোনো পরীক্ষার নম্বর দেওয়া হয়নি।</p>';
    return '<table class="prof-t2"><thead><tr><th>পরীক্ষা</th><th>মোট</th><th>GPA</th><th>গ্রেড</th><th></th></tr></thead><tbody>' + ex.map(function (k) {
      var mm = {}; mm[s.id] = marks[k]; var r = computeResults([s], subs, mm)[s.id] || {}, a = k.split('|');
      return '<tr><td>' + esc(a[0]) + '<small>' + esc(toBn(a[1] || '')) + '</small></td><td>' + toBn(r.tot || 0) + '/' + toBn(r.full || 0) + '</td><td>' + (r.complete ? gpaTxt(r.gpa || 0) : '—') + '</td><td><span class="tag ' + (r.grade === 'F' ? 'r' : 'g') + '">' + esc(r.complete ? r.grade : 'অসম্পূর্ণ') + '</span></td>' +
        '<td><button class="btn sm" type="button" data-ms="' + esc(k) + '" title="মার্কশিট প্রিন্ট">' + ic('print') + 'মার্কশিট</button></td></tr>';
    }).join('') + '</tbody></table>';
  }
  function bindResults(box, s) { box.querySelectorAll('[data-ms]').forEach(function (b) { b.onclick = function () { var a = b.dataset.ms.split('|'); printOneMarksheet(s, a[0], a[1]); }; }); }
  function attHtml(a) {
    var pct = a.open ? Math.round(a.present / a.open * 100) : 0;
    return a.open ? '<div class="prof-att"><div class="prof-bar"><i style="width:' + pct + '%"></i></div><b>' + toBn(pct) + '%</b></div><p class="help">' + toBn(a.open) + ' দিনের মধ্যে ' + toBn(a.present) + ' দিন উপস্থিত' + (a.last ? ' · শেষ উপস্থিতি ' + toBn(a.last) : '') + '</p>' : '<p class="help">এ বছর এখনো হাজিরা নেওয়া হয়নি।</p>';
  }
  function certListHtml(c) {
    return c.length ? '<ul class="prof-ul">' + c.map(function (x) { return '<li><b>' + esc(x.memo || '') + '</b><span>' + esc(x.kind || '') + '</span><em>' + esc(toBn(String(x.issued_at || '').slice(0, 10))) + '</em></li>'; }).join('') + '</ul>' : '<p class="help">এখনো কোনো প্রত্যয়ন দেওয়া হয়নি।</p>';
  }

  function openProfile(s) {
    var old = document.getElementById('profile'); if (old) old.remove();
    var el = document.createElement('aside'); el.id = 'profile'; el.className = 'prof'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'শিক্ষার্থীর প্রোফাইল');
    var row = function (k, v) { return v ? '<div><dt>' + k + '</dt><dd>' + esc(v) + '</dd></div>' : ''; };
    var addr = [s.village, s.ward ? 'ওয়ার্ড ' + s.ward : '', s.post_office, s.upazila, s.district].filter(Boolean).join(', ');
    el.innerHTML = '<div class="prof-h"><button class="prof-x" aria-label="বন্ধ করুন" title="বন্ধ করুন (Esc)">✕</button>' +
      '<div class="prof-ph">' + (s.photo ? '<img src="' + printUrl(s) + '" alt="">' : '<span>ছবি নেই</span>') + '</div>' +
      '<div class="prof-t"><h3>' + esc(s.name_bn || '') + '</h3><p>' + esc(s.name_en || '') + '</p>' +
      '<div class="prof-ids"><span>আইডি <b>' + esc(s.student_id || '—') + '</b></span>' + (s.reg_no ? '<span>রেজি <b>' + esc(s.reg_no) + '</b></span>' : '') + '<span>' + esc(s['class'] || 'শ্রেণি নেই') + (s.section ? ' · ' + esc(s.section) : '') + '</span></div>' +
      (issues(s).length ? '<div class="prof-tags">' + issues(s).map(function (t) { return '<span class="tag ' + t[0] + '">' + t[1] + '</span>'; }).join('') + '</div>' : '') + '</div></div>' +
      '<div class="prof-b">' +
      (s.needs_check == 1 ? '<div class="prof-note"><div><b>যাচাই দরকার</b>' + (s.remarks ? '<p>' + esc(s.remarks) + '</p>' : '') + '</div><button class="btn sm" type="button" id="pf-ok">' + ic('check') + 'যাচাই হয়েছে</button></div>' : '') +
      '<section><dl class="prof-dl">' +
        row('পিতা', s.father) + row('মাতা', s.mother) + row('রোল', s.roll) + row('মোবাইল', s.mobile) + row('জন্ম তারিখ', s.dob ? toBn(s.dob) : '') +
        (addr ? '<div class="full"><dt>ঠিকানা</dt><dd>' + esc(addr) + '</dd></div>' : '') +
        (s.needs_check == 1 ? '' : row('মন্তব্য', s.remarks)) + '</dl></section>' +
      '<section class="prof-q"><h4>এই শিক্ষার্থীর প্রিন্ট</h4><div><button class="btn" type="button" data-q="cert">' + ic('verify') + 'প্রত্যয়ন</button><button class="btn" type="button" data-q="ms">' + ic('grade') + 'রেজাল্ট</button><button class="btn" type="button" data-q="admit">' + ic('doc') + 'এডমিট</button></div></section>' +
      '<section id="pf-res" hidden></section>' +
      (s.reg_photo && s.needs_check == 1 ? '<section><h4>রেজিস্ট্রেশন কার্ডের ছবি</h4><div class="prof-cmp"><figure><img src="uploads/reg/' + encodeURIComponent(s.reg_photo) + '" alt=""><figcaption>রেজি কার্ড</figcaption></figure>' +
        (s.photo ? '<figure><img src="' + photoUrl(s) + '" alt=""><figcaption>বর্তমান</figcaption></figure>' : '') + '</div></section>' : '') +
      '</div><div class="prof-f"><button class="btn pri" data-p="edit">' + ic('edit') + 'এডিট</button><button class="btn" data-p="close">বন্ধ</button></div>';
    document.body.appendChild(el);
    el.querySelector('.prof-x').onclick = function () { el.remove(); };
    el.querySelector('.prof-x').focus();
    var okB = el.querySelector('#pf-ok');
    if (okB) okB.onclick = function () {
      okB.disabled = true;
      api('save', { id: s.id, name_bn: s.name_bn, needs_check: 0 }).then(function (j) {
        var i = S.students.findIndex(function (x) { return x.id == s.id; }); if (i >= 0) S.students[i] = j.student;
        toast('যাচাই হয়েছে ✔'); if (S.tab === 'students') drawTable(); openProfile(j.student);
      }, function () { okB.disabled = false; });
    };
    el.querySelectorAll('[data-p]').forEach(function (b) { b.onclick = function () { var k = b.dataset.p; el.remove(); if (k === 'edit') openEdit(s); }; });
    el.querySelectorAll('[data-q]').forEach(function (b) { b.onclick = function () { var k = b.dataset.q; if (k === 'cert') { el.remove(); openCertificate(s); } else if (k === 'ms') pickMarksheet(s); else pickAdmit(s); }; });
    api('student_profile&id=' + s.id).then(function (j) {
      if (!document.body.contains(el)) return;
      var a = j.att || {};
      if (a.open) { var pc = Math.round((a.present || 0) * 100 / a.open); var sp = document.createElement('span'); sp.className = 'prof-hz'; sp.title = toBn(a.open) + ' দিনের মধ্যে ' + toBn(a.present || 0) + ' দিন উপস্থিত'; sp.innerHTML = 'হাজিরা <b>' + toBn(pc) + '%</b>'; el.querySelector('.prof-ids').appendChild(sp); }
      if (j.marks && Object.keys(j.marks).length) { var rs = el.querySelector('#pf-res'); rs.hidden = false; rs.innerHTML = '<h4>রেজাল্ট</h4>' + resultTable(s, j.marks); bindResults(rs, s); }
    }).catch(function () { });
  }

  function openBulkSet(list) {
    if (!list.length) return toast('আগে তালিকা থেকে শিক্ষার্থী বাছাই করুন (সারিতে ক্লিক করুন)', 4000);
    var secs = Array.from(new Set(S.students.map(function (x) { return x.section || ''; }).filter(Boolean))).sort();
    var bg = modal('<h2>শ্রেণি / শাখা একসাথে বদল — ' + toBn(list.length) + ' জন</h2>' +
      '<div class="form"><label>নতুন শ্রেণি<select id="bk-c"><option value="">— বদলাবেন না —</option>' + classList().map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select></label>' +
      '<label>নতুন শাখা<select id="bk-s"><option value="__">— বদলাবেন না —</option><option value="">(শাখা খালি)</option>' + secs.map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="warnbox" id="bk-w" hidden>শ্রেণি বদলালে এদের <b>স্টুডেন্ট আইডি নতুন হবে</b> (নতুন শ্রেণির নম্বরে)। আইডি কার্ড আবার প্রিন্ট করতে হবে। বদলের আগে নিজে থেকে একটা ব্যাকআপ নেওয়া হবে।</div>' +
      '<p class="help">' + list.slice(0, 12).map(function (x) { return esc(x.name_bn || x.name_en || ''); }).join(', ') + (list.length > 12 ? ' … আরও ' + toBn(list.length - 12) + ' জন' : '') + '</p>' +
      '<div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn pri" data-x="go">✔ বদল করুন</button></div>');
    var c = bg.querySelector('#bk-c'); c.onchange = function () { bg.querySelector('#bk-w').hidden = !c.value; };
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    bg.querySelector('[data-x=go]').onclick = function () {
      var body = { ids: list.map(function (x) { return x.id; }) }, sv = bg.querySelector('#bk-s').value;
      if (c.value) body['class'] = c.value;
      if (sv !== '__') body.section = sv;
      if (!body['class'] && body.section === undefined) return toast('শ্রেণি বা শাখা বাছাই করুন');
      var go = this; go.disabled = true; go.textContent = 'বদল হচ্ছে…';
      api('bulk_set', body).then(function (j) {
        (j.students || []).forEach(function (st) { var i = S.students.findIndex(function (x) { return x.id == st.id; }); if (i >= 0) S.students[i] = st; });
        bg.remove(); S.sel.clear(); toast(toBn(j.changed || 0) + ' জনের তথ্য বদল হয়েছে ✔', 3500); renderStudents();
      }).catch(function () { go.disabled = false; go.textContent = '✔ বদল করুন'; });
    };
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
  /* student ID inside scanned text: a bare 6-7 digit ID, or a QR line "ID: 278027" */
  function scanId(txt) { txt = toEn(String(txt || '')); var m = /ID\s*[:：]\s*(\d{6,7})\b/i.exec(txt) || /^\s*(\d{6,7})\s*$/.exec(txt); return m ? m[1] : ''; }
  function scanCheck(q, enter) {
    var v = scanId(q.value) || toEn(q.value).trim();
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
      '<div class="foot"><button class="btn" data-x="edit">✏️ এডিট</button><button class="btn gold" data-x="close">বন্ধ</button></div>');
    bg.classList.add('scan');
    bg.querySelector('[data-x=close]').onclick = function () { bg.remove(); };
    bg.querySelector('[data-x=edit]').onclick = function () { bg.remove(); openEdit(s); };
  }

  function openView(s) {
    var bg = modal('<h2>' + esc(s.name_bn) + ' — আইডি কার্ড</h2><div class="cards-pair"><div class="preview-card">' + CMCard.front(cardData(s), cardCfg()) + '</div><div class="preview-card">' + CMCard.back(cardCfg()) + '</div></div>' +
      '<div class="foot"><button class="btn gold" data-x="print">🪪 এই কার্ড প্রিন্ট</button><button class="btn" data-x="close">বন্ধ</button></div>', true);
    document.fonts.ready.then(function () { CMCard.fitTexts(bg); });
    bg.querySelector('[data-x=close]').onclick = function () { bg.remove(); };
    bg.querySelector('[data-x=print]').onclick = function () { bg.remove(); openCardPrint([s]); };
  }

  var FIELDS = [
    ['name_bn', 'শিক্ষার্থীর নাম (বাংলা) *'], ['name_en', 'Student Name (English)'],
    ['father', 'পিতার নাম'], ['mother', 'মাতার নাম'],
    ['class', 'শ্রেণি *', 'class'], ['section', 'শাখা'],
    ['roll', 'রোল'], ['mobile', 'অভিভাবকের মোবাইল'],
    ['session', 'শিক্ষাবর্ষ'], ['blood_group', 'রক্তের গ্রুপ', 'blood'],
    ['gender', 'ছাত্র / ছাত্রী', 'gender'], ['village', 'গ্রাম'],
    ['ward', 'ওয়ার্ড নং'], ['post_office', 'ডাকঘর (কোডসহ, যেমন নুরাবাদ - ৮৩৪০)'],
    ['upazila', 'উপজেলা'], ['district', 'জেলা'], ['dob', 'জন্ম তারিখ (যেমন ০৫/০৩/২০১৪)'],
    ['father_en', "Father's Name (English)"], ['mother_en', "Mother's Name (English)"],
    ['reg_no', 'রেজিস্ট্রেশন নং (বোর্ড)'],
    ['birth_reg', 'জন্ম নিবন্ধন নং'], ['reg_session', 'রেজি. সেশন']
  ];
  /* ---------- English -> Bangla names ---------- */
  function nameDict() {
    var d = Object.assign({}, window.CM_NAMEDICT || {});
    String(S.settings.name_dict || '').split(/\r?\n/).forEach(function (l) { var p = l.split('='); if (p.length === 2 && p[0].trim()) d[p[0].trim().toLowerCase().replace(/\.+$/, '')] = p[1].trim(); });
    return d;
  }
  /* rough phonetic fallback for a word that is not in the list (should be checked by a person) */
  var PH_C = [['chh', 'ছ'], ['kh', 'খ'], ['gh', 'ঘ'], ['ch', 'চ'], ['jh', 'ঝ'], ['th', 'থ'], ['dh', 'ধ'], ['ph', 'ফ'], ['bh', 'ভ'], ['sh', 'শ'], ['ng', 'ং'],
    ['k', 'ক'], ['g', 'গ'], ['j', 'জ'], ['z', 'জ'], ['t', 'ত'], ['d', 'দ'], ['n', 'ন'], ['p', 'প'], ['b', 'ব'], ['m', 'ম'], ['y', 'য়'], ['r', 'র'], ['l', 'ল'],
    ['s', 'স'], ['h', 'হ'], ['f', 'ফ'], ['v', 'ভ'], ['w', 'ও'], ['q', 'ক'], ['x', 'ক্স'], ['c', 'ক']];
  var PH_V = [['ee', 'ঈ', 'ী'], ['oo', 'উ', 'ু'], ['ai', 'আই', 'াই'], ['ei', 'এই', 'েই'], ['ou', 'ঔ', 'ৌ'], ['a', 'আ', 'া'], ['i', 'ই', 'ি'], ['e', 'এ', 'ে'], ['o', 'অ', ''], ['u', 'উ', 'ু']];
  function phonetic(w) {
    var out = '', i = 0, afterC = false;
    w = String(w).toLowerCase().replace(/[^a-z]/g, '');
    while (i < w.length) {
      var hit = null;
      for (var a = 0; a < PH_V.length; a++) if (w.substr(i, PH_V[a][0].length) === PH_V[a][0]) { hit = PH_V[a]; break; }
      if (hit) { out += afterC ? hit[2] : (i === 0 && hit[0] === 'o' ? 'ও' : hit[1]); i += hit[0].length; afterC = false; continue; }
      for (var b = 0; b < PH_C.length; b++) if (w.substr(i, PH_C[b][0].length) === PH_C[b][0]) { hit = PH_C[b]; break; }
      if (hit) { out += hit[1]; i += hit[0].length; afterC = true; continue; }
      i++;
    }
    return out;
  }
  function bnName(en) {
    if (!en) return '';
    var d = nameDict();
    return String(en).trim().split(/\s+/).map(function (w) { var k = w.toLowerCase().replace(/\.+$/, ''); return d[k] || phonetic(k); }).join(' ');
  }
  /* ---------- Bangla -> English (for English documents; always editable) ---------- */
  var BL_V = { 'া': 'a', 'ি': 'i', 'ী': 'i', 'ু': 'u', 'ূ': 'u', 'ৃ': 'ri', 'ে': 'e', 'ৈ': 'oi', 'ো': 'o', 'ৌ': 'ou' };
  var BL_IV = { 'অ': 'O', 'আ': 'A', 'ই': 'I', 'ঈ': 'I', 'উ': 'U', 'ঊ': 'U', 'ঋ': 'Ri', 'এ': 'E', 'ঐ': 'Oi', 'ও': 'O', 'ঔ': 'Ou' };
  var BL_C = { 'ক': 'k', 'খ': 'kh', 'গ': 'g', 'ঘ': 'gh', 'ঙ': 'ng', 'চ': 'ch', 'ছ': 'chh', 'জ': 'j', 'ঝ': 'jh', 'ঞ': 'n', 'ট': 't', 'ঠ': 'th', 'ড': 'd', 'ঢ': 'dh', 'ণ': 'n',
    'ত': 't', 'থ': 'th', 'দ': 'd', 'ধ': 'dh', 'ন': 'n', 'প': 'p', 'ফ': 'f', 'ব': 'b', 'ভ': 'bh', 'ম': 'm', 'য': 'z', 'র': 'r', 'ল': 'l', 'শ': 'sh', 'ষ': 'sh', 'স': 's', 'হ': 'h',
    'ড়': 'r', 'ঢ়': 'rh', 'য়': 'y', 'ৎ': 't', 'ং': 'ng', 'ঃ': '', 'ঁ': '' };
  function latinWord(w) {
    var ch = Array.from(String(w).normalize('NFD')), NUK = { 'ড': 'r', 'ঢ': 'rh', 'য': 'y' };
    // tokens: {c: consonant sound, v: vowel sound or null (bare), h: halant}
    var tk = [], out = '';
    for (var i = 0; i < ch.length; i++) {
      var c = ch[i], nx = ch[i + 1];
      if (BL_C[c] != null && 'ংঃঁ'.indexOf(c) < 0) {
        var snd = BL_C[c];
        if (nx === '়' && NUK[c]) { snd = NUK[c]; i++; nx = ch[i + 1]; }
        else if ((c === 'য' || c === 'ব') && tk.length && tk[tk.length - 1].h && tk[tk.length - 1].c !== 'ng') snd = c === 'য' ? '' : (tk[tk.length - 1].c === 'b' ? 'b' : '');   // য-ফলা / ব-ফলা
        var t = { c: snd, v: null, h: false };
        if (nx === '্') { t.h = true; i++; }
        else if (BL_V[nx] != null) { t.v = BL_V[nx]; i++; }
        tk.push(t); continue;
      }
      if (BL_IV[c]) { tk.push({ c: '', v: BL_IV[c].toLowerCase(), h: false }); continue; }
      if (c === 'ং') { tk.push({ c: 'ng', v: '', h: true }); continue; }
      if ('ঃঁ়'.indexOf(c) >= 0) continue;
      if (/[০-৯]/.test(c)) { tk.push({ c: toEn(c), v: '', h: true }); continue; }
      tk.push({ c: c, v: '', h: true });
    }
    // inherent "o": at word start, and alternately after a dropped one; never on the last letter
    var dropped = false;
    tk.forEach(function (t, k) {
      if (t.v === null && !t.h) {
        var last = k === tk.length - 1;
        if (last) { t.v = ''; }
        else if (k === 0 || dropped) { t.v = 'o'; dropped = false; }
        else { t.v = ''; dropped = true; }
      } else dropped = !!t.h;
    });
    // a word ending in two bare consonants ("ভূষণ") keeps the vowel between them
    var n = tk.length;
    if (n >= 2 && tk[n - 1].v === '' && !tk[n - 1].h && tk[n - 2].v === '' && !tk[n - 2].h && /[a-z]/.test(tk[n - 2].c)) tk[n - 2].v = 'o';
    tk.forEach(function (t) { out += t.c + (t.v || ''); });
    return out.charAt(0).toUpperCase() + out.slice(1);
  }
  function enName(bn) {
    if (!bn) return '';
    if (/^[\x00-\x7F]*$/.test(bn)) return bn;
    var d = window.CM_NAMEDICT_BN || {}, nd = nameDict(), rev = {};
    Object.keys(nd).forEach(function (k) { if (!rev[nd[k]]) rev[nd[k]] = k.charAt(0).toUpperCase() + k.slice(1); });
    return String(bn).trim().split(/\s+/).map(function (w) { return d[w] || rev[w] || latinWord(w); }).join(' ');
  }
  function genderOf(s) {
    if (s.gender) return s.gender;
    return /^\s*(মোসা|মোছা|মোসাম্মত|মোছাম্মৎ|মিস|মিসেস|কুমারী|Mst|Mosa|Most)/i.test(s.name_bn || s.name_en || '') ? 'ছাত্রী' : 'ছাত্র';
  }
  function openEdit(s) {
    var isNew = !s;
    s = s || { session: S.settings.default_session, needs_check: 0, id_manual: 0, post_office: S.settings.def_post_office || '', upazila: S.settings.def_upazila || '', district: S.settings.def_district || '' };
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
    f += '<div class="full" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><button class="btn sm" type="button" id="tobn">অ→অ ইংরেজি থেকে বাংলা নাম বসান</button><span class="help" style="margin:0">ফাঁকা বা “?” থাকা বাংলা নামের ঘরগুলো ইংরেজি নাম দেখে পূরণ হবে, পরে নিজে ঠিক করতে পারবেন।</span></div>';
    f += '<label>স্টুডেন্ট আইডি<input name="student_id" value="' + esc(s.student_id || '') + '"' + (s.id_manual == 1 ? '' : ' readonly style="background:#f3f6f4"') + '></label>' +
      '<label class="chk" style="align-self:end"><input type="checkbox" name="id_manual"' + (s.id_manual == 1 ? ' checked' : '') + '> নিজে আইডি লিখব (অটো বন্ধ)</label>' +
      '<label class="full">মন্তব্য<textarea name="remarks" rows="2">' + esc(s.remarks || '') + '</textarea></label>' +
      '<label class="chk full"><input type="checkbox" name="needs_check"' + (s.needs_check == 1 ? ' checked' : '') + '> তথ্য যাচাই দরকার (যাচাই হলে টিক তুলে দিন)</label>' +
      '<input type="hidden" name="photo_pos" value="' + esc(s.photo_pos || '') + '"></div>';
    var right = '<div><div class="preview-card" id="pv" title="ছবি ড্র্যাগ করে সরান"></div>' +
      '<div class="pos-bar"><span>✥ কার্ডে ছবি ড্র্যাগ করে সরান</span><label>জুম <input type="range" id="pzoom" min="0.8" max="1.8" step="0.01"></label><button class="btn sm" id="preset" type="button">রিসেট</button></div>' +
      '<div class="photo-box">' +
      '<img id="pimg" src="' + (photoUrl(s) || 'data:image/gif;base64,R0lGODlhAQABAAAAACw=') + '"><div><input type="file" id="pfile" accept="image/*" style="display:none">' +
      '<button class="btn" id="pbtn">📷 ছবি ' + (s.photo ? 'বদলান' : 'দিন') + '</button>' + (s.photo ? ' <a class="btn" style="text-decoration:none;margin-top:6px" href="' + hiresUrl(s) + '&dl=1">⬇ ডাউনলোড</a> <button class="btn" id="pfix" type="button" style="margin-top:6px">✂ ছবি ঠিক করুন</button>' : '') + '<div style="font-size:12px;color:var(--mut);margin-top:4px">নীল ব্যাকগ্রাউন্ড, পাসপোর্ট সাইজ</div></div></div></div>';
    var tabs = '';
    var head = isNew ? '<div class="ed-new"><h2>নতুন শিক্ষার্থী</h2><button class="btn sm" type="button" id="blankform">' + ic('print') + 'ফাঁকা ভর্তি ফরম প্রিন্ট</button></div>' : '<div class="ed-head"><div class="ed-ph">' + (s.photo ? '<img src="' + photoUrl(s) + '" alt="">' : '') + '</div><div><h2>' + esc(s.name_bn || '') + '</h2><p>' + esc(s.student_id || '—') + (s.reg_no ? ' · রেজি ' + esc(s.reg_no) : '') + ' · ' + esc(s['class'] || 'শ্রেণি নেই') + (s.section ? ' (' + esc(s.section) + ')' : '') + '</p></div></div>';
    var bg = modal(head + tabs + '<div class="edit-grid" id="ed-info">' + f + right + '</div><div id="ed-x" hidden></div>' +
      '<div class="foot">' + (isNew ? '' : '<span class="foot-l">' + (isAdmin() ? '<button class="btn red ghost" data-x="del">🗑 ডিলিট</button>' : '') + '<button class="btn" data-x="leave">নিষ্ক্রিয় করুন</button></span>') +
      '<button class="btn" data-x="close">বাতিল</button><button class="btn pri" data-x="save">✔ সেভ করুন</button></div>', true);
    var form = bg.querySelector('.form');
    var newPhoto = null;
    bg.querySelector('.modal').classList.add('ed-modal');
    if (isNew) bg.querySelector('#blankform').onclick = function () { openAdmission(null); };
    else bg.querySelector('[data-x=leave]').onclick = function () { bg.remove(); openLeave([s]); };
    bg.querySelector('#tobn').onclick = function () {
      var n = 0;
      [['name_en', 'name_bn'], ['father_en', 'father'], ['mother_en', 'mother']].forEach(function (p) {
        var src = form.querySelector('[name=' + p[0] + ']'), dst = form.querySelector('[name=' + p[1] + ']');
        if (src && dst && src.value.trim() && (!dst.value.trim() || dst.value.indexOf('?') >= 0)) { dst.value = bnName(src.value); n++; }
      });
      toast(n ? toBn(n) + 'টি নাম বাংলায় বসানো হয়েছে, দেখে নিন' : 'পূরণ করার মতো ফাঁকা ঘর নেই');
      if (typeof preview === 'function') preview();
    };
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
    var pfx = bg.querySelector('#pfix');
    if (pfx) pfx.onclick = function () { openPhotoFix(s, function (st) { bg.remove(); var i = S.students.findIndex(function (x) { return x.id == st.id; }); if (i >= 0) S.students[i] = st; renderStudents(); openEdit(st); }); };
    bg.querySelector('#pbtn').onclick = function () { pf.click(); };
    pf.onchange = function () {
      if (!pf.files[0]) return;
      newPhoto = { file: pf.files[0], url: URL.createObjectURL(pf.files[0]) };
      setPos(0, 0, 1);
      bg.querySelector('#pimg').src = newPhoto.url; preview();
    };
    bg.querySelector('[data-x=close]').onclick = function () { bg.remove(); };
    var delB = bg.querySelector('[data-x=del]'); if (delB) delB.onclick = function () { deleteStudents([s], function () { bg.remove(); }); };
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
    ['father_en', "Father's Name (English)"], ['mother_en', "Mother's Name (English)"], ['reg_no', 'রেজিস্ট্রেশন নং'], ['board_id', 'বোর্ড আইডি'],
    ['birth_reg', 'জন্ম নিবন্ধন নং'], ['reg_session', 'রেজি. সেশন'],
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
    if (!window.XLSX) return needXlsx().then(function () { exportExcel(list); }, function (e) { toast('⚠ ' + e.message, 4000); });
    var rows = list.map(function (s) { var o = {}; XCOLS.forEach(function (c) { o[c[1]] = c[0] === 'needs_check' ? (s.needs_check == 1 ? 'হ্যাঁ' : '') : (s[c[0]] == null ? '' : s[c[0]]); }); return o; });
    var ws = XLSX.utils.json_to_sheet(rows, { header: XCOLS.map(function (c) { return c[1]; }) });
    ws['!cols'] = XCOLS.map(function (c) { return { wch: ['name_bn', 'name_en', 'father', 'mother', 'remarks', 'photo_src'].indexOf(c[0]) >= 0 ? 24 : 12 }; });
    var wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Students');
    XLSX.writeFile(wb, 'CMAM_Students_' + new Date().toISOString().slice(0, 10) + '.xlsx');
  }

  /* ---------- printing ---------- */
  /* load images a few at a time; onStep(done, total) after each one */
  function preload(urls, onStep, isStopped) {
    var list = urls.filter(Boolean).filter(function (u, i, a) { return a.indexOf(u) === i; }), done = 0, next = 0, total = list.length;
    return new Promise(function (resolve) {
      if (!total) return resolve();
      function one() {
        if (isStopped && isStopped()) return resolve();
        if (next >= total) return;
        var u = list[next++], i = new Image();
        i.onload = i.onerror = function () { done++; if (onStep) onStep(done, total); if (done >= total) resolve(); else one(); };
        i.src = u;
      }
      for (var k = 0; k < Math.min(6, total); k++) one();
    });
  }
  /* progress window for long work: shows %, then a print button when ready */
  function progressBox(title) {
    var old = document.getElementById('pgbox'); if (old) old.remove();
    var bg = document.createElement('div'); bg.id = 'pgbox'; bg.className = 'pg-bg'; bg.setAttribute('role', 'dialog'); bg.setAttribute('aria-live', 'polite');
    bg.innerHTML = '<div class="pg-card"><h3>' + esc(title) + '</h3><div class="pg-bar"><i style="width:0%"></i></div>' +
      '<div class="pg-txt"><b>০%</b> <span>অপেক্ষা করুন…</span></div><div class="pg-foot"><button class="btn" data-x="no">বাতিল</button></div></div>';
    document.body.appendChild(bg);
    var P = { stopped: false, el: bg };
    P.set = function (pct, txt) {
      pct = Math.max(0, Math.min(100, Math.round(pct)));
      bg.querySelector('.pg-bar i').style.width = pct + '%';
      bg.querySelector('.pg-txt b').textContent = toBn(pct) + '%';
      if (txt) bg.querySelector('.pg-txt span').textContent = txt;
    };
    P.ready = function (txt, label, fn) {
      P.set(100, txt);
      bg.classList.add('done');
      var f = bg.querySelector('.pg-foot');
      f.innerHTML = '<button class="btn" data-x="no">বাতিল</button><button class="btn gold" data-x="go">' + esc(label) + '</button>';
      f.querySelector('[data-x=no]').onclick = P.close;
      var go = f.querySelector('[data-x=go]'); go.onclick = function () { P.close(true); fn(); }; go.focus();
    };
    P.close = function (keep) { P.stopped = !keep; bg.remove(); if (!keep) document.getElementById('print-root').innerHTML = ''; };
    bg.querySelector('[data-x=no]').onclick = function () { P.close(); };
    return P;
  }
  function runPrint(pageCss, html, imgs, title) {
    var root = document.getElementById('print-root');
    var P = progressBox(title || 'প্রিন্ট তৈরি হচ্ছে');
    P.set(2, 'পাতা সাজানো হচ্ছে…');
    return new Promise(function (r) { setTimeout(r, 30); }).then(function () {
      root.innerHTML = html;
      document.getElementById('page-style').textContent = pageCss;
      return document.fonts.ready;
    }).then(function () {
      var n = imgs.filter(Boolean).length;
      P.set(5, n ? 'ছবি লোড হচ্ছে… ০/' + toBn(n) : 'তৈরি হচ্ছে…');
      return preload(imgs, function (d, t) { P.set(5 + d / t * 90, 'ছবি লোড হচ্ছে… ' + toBn(d) + '/' + toBn(t)); }, function () { return P.stopped; });
    }).then(function () {
      if (P.stopped) return;
      root.style.display = 'block'; root.style.position = 'absolute'; root.style.left = '-99999px';
      CMCard.fitTexts(root);
      root.style.cssText = '';
      P.ready('তৈরি হয়েছে। এখন প্রিন্ট করুন।', '🖨 প্রিন্ট করুন', function () { window.print(); });
    });
  }
  /* smaller photo for prints that show it small (admit card, seat sticker, certificate, marksheet) */
  function printUrl(s) { return hiresUrl(s) + '&w=480'; }
  window.addEventListener('afterprint', function () { document.getElementById('print-root').innerHTML = ''; });

  function openCardPrint(list, toData) {
    if (!list.length) return toast('কোনো শিক্ষার্থী নেই');
    var bad = toData ? 0 : list.filter(function (s) { return issues(s).length; }).length;
    var bg = modal('<h2>🪪 আইডি কার্ড প্রিন্ট — ' + list.length + ' জন</h2>' +
      (bad ? '<div class="warnbox">' + bad + ' জনের তথ্যে সমস্যা আছে (যাচাই দরকার / ছবি নেই / আইডি নেই)। চাইলে এখনই প্রিন্ট করতে পারেন, অথবা আগে ঠিক করে নিন।</div>' : '') +
      '<b>কোথায় প্রিন্ট করবেন</b><div class="opt-row"><label><input type="radio" name="mode" value="pvc" checked> PVC কার্ড (প্রতি পাতায় ১টি, CR80 সাইজ)</label><label><input type="radio" name="mode" value="a4"> A4 শিট (৯টি কার্ড, কাটিং মার্ক সহ)</label></div>' +
      '<div id="gapRow" hidden><b>A4-এ কার্ডের মাঝে গ্যাপ</b><div class="opt-row"><label><input type="radio" name="gap" value="0"' + (S.cardGap ? '' : ' checked') + '> নেই (ট্রিমার দিয়ে কাটার জন্য)</label><label><input type="radio" name="gap" value="3"' + (S.cardGap ? ' checked' : '') + '> ৩ মিমি (কাঁচি দিয়ে কাটার জন্য)</label></div></div>' +
      (toData ? '' : '<b>তথ্যের ভাষা</b><div class="opt-row"><label><input type="radio" name="clang" value="bn"' + (cardLang() === 'bn' ? ' checked' : '') + '> বাংলা</label><label><input type="radio" name="clang" value="en"' + (cardLang() === 'en' ? ' checked' : '') + '> English</label></div>') +
      '<b>কোন দিক</b><div class="opt-row"><label><input type="radio" name="side" value="both" checked> সামনে + পেছনে</label><label><input type="radio" name="side" value="front"> শুধু সামনে</label><label><input type="radio" name="side" value="back"> শুধু পেছনে</label></div>' +
      '<div class="opt-row" id="orderRow"><label><input type="radio" name="order" value="alt" checked> প্রতিটা কার্ডের সামনে-পেছনে পরপর (ডুপ্লেক্স)</label><label><input type="radio" name="order" value="split"> আগে সব সামনে, পরে সব পেছনে</label></div>' +
      '<p class="help" style="color:var(--mut);font-size:13px">প্রিন্ট উইন্ডো খুললে: “More settings” চাপুন, Margins = None, Scale = 100 দিন, আর “Background graphics” এ টিক দিন। PVC প্রিন্টারে কার্ড সরে গেলে সেটিংস → প্রিন্ট ক্যালিব্রেশন থেকে ঠিক করুন।</p>' +
      '<div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn gold" data-x="go">🖨 প্রিন্ট</button></div>');
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    var gapRow = bg.querySelector('#gapRow');
    try { S.cardGap = +(localStorage.getItem('cmam_cardgap') || 0); } catch (e) { }
    bg.querySelectorAll('[name=mode]').forEach(function (r) { r.onchange = function () { gapRow.hidden = bg.querySelector('[name=mode]:checked').value !== 'a4'; }; });
    bg.querySelector('[data-x=go]').onclick = function () {
      var g = bg.querySelector('[name=gap]:checked'); S.cardGap = g ? +g.value : 0; try { localStorage.setItem('cmam_cardgap', S.cardGap); } catch (e) { }
      var mode = bg.querySelector('[name=mode]:checked').value, side = bg.querySelector('[name=side]:checked').value, order = bg.querySelector('[name=order]:checked').value;
      var cl = bg.querySelector('[name=clang]:checked'); if (cl) S.cardLang = cl.value;
      bg.remove();
      printCards(list, mode, side, order, toData);
    };
  }

  function printCards(list, mode, side, order, toData) {
    var cfg = toData && toData.cfg ? toData.cfg() : cardCfg();
    toData = toData || cardData;
    var backSvg = CMCard.back(cfg, { bleed: mode === 'a4' ? 30 : 0 });
    var html = '', css;
    if (mode === 'pvc') {
      var ox = +S.settings.pvc_offset_x || 0, oy = +S.settings.pvc_offset_y || 0, sc = (+S.settings.pvc_scale || 100) / 100;
      css = '@page{size:54mm 85.6mm;margin:0} .pg{width:54mm;height:85.6mm} .pg svg{width:54mm;height:85.6mm;transform:translate(' + ox + 'mm,' + oy + 'mm) scale(' + sc + ');transform-origin:center}';
      var fronts = list.map(function (s) { return '<div class="pg">' + CMCard.front(toData(s), cfg) + '</div>'; });
      var backs = list.map(function () { return '<div class="pg">' + backSvg + '</div>'; });
      if (side === 'front') html = fronts.join('');
      else if (side === 'back') html = backs.join('');
      else if (order === 'alt') html = fronts.map(function (f, i) { return f + backs[i]; }).join('');
      else html = fronts.join('') + backs.join('');
    } else {
      // A4: 3 x 3 cells of 60 x 91.6 mm (card 54 x 85.6 + 3 mm bleed)
      // optional white gap G between cells (for cutting by hand); grid stays centred on the page
      var G = +S.cardGap || 0, CW = 60, CH = 91.6, B = 3, SX = CW + G, SY = CH + G;
      var L = (210 - (3 * CW + 2 * G)) / 2, T = (297 - (3 * CH + 2 * G)) / 2;
      css = '@page{size:210mm 297mm;margin:0} .pg{width:210mm;height:297mm} .cell{position:absolute;width:' + CW + 'mm;height:' + CH + 'mm} .cell svg{width:100%;height:100%} .marks{position:absolute;left:0;top:0;width:210mm;height:297mm}';
      var marks = '<svg class="marks" viewBox="0 0 210 297">';
      for (var c = 0; c < 3; c++) [L + c * SX + B, L + c * SX + B + 54].forEach(function (x) { marks += '<line x1="' + x + '" y1="2" x2="' + x + '" y2="' + (T - 1) + '" stroke="#000" stroke-width=".15"/><line x1="' + x + '" y1="' + (T + 3 * CH + 2 * G + 1) + '" x2="' + x + '" y2="295" stroke="#000" stroke-width=".15"/>'; });
      for (var r = 0; r < 3; r++) [T + r * SY + B, T + r * SY + B + 85.6].forEach(function (y) { marks += '<line x1="2" y1="' + y + '" x2="' + (L - 1) + '" y2="' + y + '" stroke="#000" stroke-width=".15"/><line x1="' + (L + 3 * CW + 2 * G + 1) + '" y1="' + y + '" x2="208" y2="' + y + '" stroke="#000" stroke-width=".15"/>'; });
      marks += '</svg>';
      var cell = function (i, svg, mirror) {
        var col = i % 3, row = Math.floor(i / 3);
        if (mirror) col = 2 - col; // long-edge duplex: backs mirrored left-right
        return '<div class="cell" style="left:' + (L + col * SX) + 'mm;top:' + (T + row * SY) + 'mm">' + svg + '</div>';
      };
      for (var p = 0; p < list.length; p += 9) {
        var chunk = list.slice(p, p + 9);
        var fp = '<div class="pg">' + chunk.map(function (s, i) { return cell(i, CMCard.front(toData(s), cfg, { bleed: 30 })); }).join('') + marks + '</div>';
        var bp = '<div class="pg">' + chunk.map(function (s, i) { return cell(i, backSvg, true); }).join('') + marks + '</div>';
        if (side !== 'back') html += fp;
        if (side !== 'front') html += bp;
      }
    }
    runPrint(css, html, list.map(photoUrl).concat([cfg.logo, cfg.signature, S.settings.qr, 'assets/bismillah.png']));
  }

  /* full-quality photo (original if kept) */
  function hiresUrl(s) { return 'api.php?a=photo_file&id=' + s.id + '&v=' + encodeURIComponent(s.photo || ''); }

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
    var P = progressBox('ছবি ডাউনলোড (ZIP) — ' + toBn(list.length) + ' জন');
    var used = {}, files = [], i = 0;
    function next() {
      if (P.stopped) return;
      P.set(i / list.length * 100, 'ছবি জোগাড় হচ্ছে… ' + toBn(i) + '/' + toBn(list.length));
      if (i >= list.length) {
        var zip = makeZip(files), nm = 'passport_photos_' + new Date().toISOString().slice(0, 10) + '.zip';
        return P.ready(toBn(files.length) + 'টি ছবি তৈরি', '⬇ ডাউনলোড করুন', function () { saveBlob(zip, nm); });
      }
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
      'শিক্ষাবর্ষ': s.session ? toBn(s.session) : '', 'রেজি': s.reg_no ? toBn(s.reg_no) : '', 'জন্মনিবন্ধন': s.birth_reg ? toBn(s.birth_reg) : '', 'মোবাইল': s.mobile ? toBn(s.mobile) : '', 'ছাত্রছাত্রী': (s.gender || genderOf(s)) === 'ছাত্রী' ? 'ছাত্রী' : 'ছাত্র'
    };
    return esc(tpl || '').replace(/\{([^}]+)\}/g, function (m, k) { var v = map[k]; return v == null || String(v).trim() === '' ? blank : '<b>' + esc(v) + '</b>'; });
  }
  function enAddr(s, k) {
    var v = s[k] || '';
    if (v && v === S.settings['def_' + k]) return S.settings['def_' + k + '_en'] || enName(v);
    return enName(v);
  }
  function certTextEn(tpl, s) {
    var blank = '<span class="blank">............</span>';
    var girl = (s.gender || genderOf(s)) === 'ছাত্রী';
    var cap = function (w) { return w.charAt(0).toUpperCase() + w.slice(1); };
    var map = {
      name: s.name_en || enName(s.name_bn), father: s.father_en || enName(s.father), mother: s.mother_en || enName(s.mother), village: s.village_en || enName(s.village),
      ward: s.ward ? toEn(s.ward) : '', post: enAddr(s, 'post_office'), upazila: enAddr(s, 'upazila'), district: enAddr(s, 'district'),
      'class': classEn(s['class']), roll: s.roll ? toEn(s.roll) : '', session: s.session ? toEn(s.session) : '', dob: s.dob ? toEn(s.dob) : '',
      reg: s.reg_no || '', id: s.student_id || '', mobile: toEn(s.mobile || ''), section: s.section || '',
      son: girl ? 'daughter' : 'son', he: girl ? 'she' : 'he', his: girl ? 'her' : 'his', him: girl ? 'her' : 'him'
    };
    return esc(tpl || '').replace(/\{([^}]+)\}/g, function (m, k) {
      var low = k.toLowerCase(), v = map[k] != null ? map[k] : map[low];
      if (v != null && /^[A-Z]/.test(k) && ['he', 'his', 'him', 'son'].indexOf(low) >= 0) v = cap(v);
      if (['son', 'he', 'his', 'him'].indexOf(low) >= 0) return esc(v);
      return v == null || String(v).trim() === '' ? blank : '<b>' + esc(v) + '</b>';
    });
  }
  function enDate(d) { var p = function (n) { return (n < 10 ? '0' : '') + n; }; return p(d.getDate()) + '/' + p(d.getMonth() + 1) + '/' + d.getFullYear(); }
  var DOC_EN = { cert: 'CERTIFICATE', test: 'TESTIMONIAL', tc: 'TRANSFER CERTIFICATE' };
  var DOC_KINDS = {
    cert: { name: 'প্রত্যয়ন', title: 'প্রত্যয়নপত্র', body: 'cert_body', wish: 'cert_wish' },
    test: { name: 'প্রশংসাপত্র', title: 'প্রশংসাপত্র', body: 'test_body', wish: 'cert_wish' },
    tc: { name: 'ছাড়পত্র', title: 'ছাড়পত্র', body: 'tc_body', wish: 'cert_wish' }
  };
  function certPage(s, st) {
    var K = DOC_KINDS[st._kind || 'cert'], en = st._lang === 'en';
    var txt = function (key) { return en ? certTextEn(st[key + '_en'], s) : certText(st[key], s); };
    var logo = st.logo || 'uploads/assets/logo_cmam.png', ph = s.photo ? printUrl(s) : '';
    return '<div class="cert-page c-doc' + (en ? ' c-enpage' : '') + '">' +
      '<div class="c-bism">بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ</div>' +
      '<div class="c-head"><img class="c-logo" src="' + esc(logo) + '" alt=""><div class="c-titles">' +
      '<div class="c-bn">' + esc(st.name1 + ' ' + st.name2) + '</div><div class="c-en">' + esc(st.pad_name_en || '') + '</div>' +
      '<div class="c-estd">' + esc(st.pad_estd || '') + '</div><div class="c-addr">' + esc(st.pad_address || '') + '</div><div class="c-contact">' + esc(st.pad_contact || '') + '</div></div></div>' +
      '<div class="c-rule"></div>' +
      '<div class="c-meta"><span>' + (en ? 'Memo No: ' : 'স্মারকঃ ') + '<span class="c-edit c-memo" contenteditable="true">' + esc(st._memo || '') + '</span></span><span>' + (en ? 'Date: ' : 'তারিখঃ ') + '<span class="c-edit" contenteditable="true">' + (en ? enDate(new Date()) : bnDate(new Date())) + '</span></span></div>' +
      (ph ? '<div class="c-photo"><img src="' + ph + '" alt=""></div>' : '<div class="c-photo c-nophoto">' + (en ? 'Photo' : 'ছবি') + '</div>') +
      '<div class="c-title">' + (en ? DOC_EN[st._kind || 'cert'] : K.title) + '</div>' +
      '<div class="c-body c-edit" contenteditable="true">' + txt(K.body) + '</div>' +
      '<div class="c-wish c-edit" contenteditable="true">' + txt(K.wish) + '</div>' +
      '<div class="c-sign">' + (false && st.signature ? /* 20-12: no principal signature on documents */ '<img src="' + esc(st.signature) + '" alt="">' : '<div style="height:16mm"></div>') +
      '<div class="c-sline"></div><b>' + esc(en ? (st.principal_en || 'Principal') : (st.principal || 'অধ্যক্ষ')) + '</b><div>' + esc(en ? (st.pad_name_en || '') : (st.name1 + ' ' + st.name2)) + '</div><div>' + esc(en ? (st.pad_sign_place_en || '') : (st.pad_sign_place || '')) + '</div></div>' +
      '</div>';
  }
  var CERT_CSS = '.cert-page.c-doc{padding-left:25.4mm;padding-right:25.4mm}.c-doc .c-photo{right:25.4mm}.c-doc .c-sign{right:25.4mm}.cert-page.c-doc .c-bism,.cert-page.c-doc .c-head,.cert-page.c-doc .c-rule{margin-left:-9.4mm;margin-right:-9.4mm}' + '.cert-page{position:relative;width:210mm;height:297mm;box-sizing:border-box;padding:12mm 16mm 14mm;background:#fff;color:#111;font-family:SolaimanLipi,"Hind Siliguri",sans-serif;overflow:hidden}' +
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
    '.c-edit{outline:none}.cert-wrap .c-edit:hover{background:#fffbe6}.cert-wrap .c-edit:focus{background:#fff6cc}' +
    '.c-enpage .c-meta,.c-enpage .c-title,.c-enpage .c-body,.c-enpage .c-wish,.c-enpage .c-sign{font-family:"Times New Roman",Times,serif}.c-enpage .c-title{font-size:22pt;letter-spacing:1pt}' +
    '.c-enpage .c-body{font-size:14pt;line-height:1.95}.c-enpage .c-wish{font-size:14pt}' +
    '.c-qr{position:absolute;left:25.4mm;top:84mm;width:30mm;text-align:center;font:9pt "Times New Roman",serif;line-height:1.25}.c-qr img{width:26mm;height:26mm;display:block;margin:0 auto 1mm}.c-qr b{display:block;font:700 9.5pt monospace;letter-spacing:.5pt}.c-qr span{display:block;font-family:SolaimanLipi,serif;font-size:8.5pt}';
  // স্মারক template: {বছর} = session start year, {শ্রেণি} = class, {n} = running serial (filled by server at print)
  function memoTplEn(s) {
    var yr = (toEn(String(S.settings.default_session || '')).match(/\d{4}/) || [String(new Date().getFullYear())])[0];
    return String(S.settings.cert_memo_tpl_en || 'CMAM/{year}/{class}/{n}').replace(/\{year\}/g, yr).replace(/\{class\}/g, classNum(s['class']) || '');
  }
  function memoTpl(s) {
    if (S.certLangNow === 'en') return memoTplEn(s);
    var yr = (toEn(String(S.settings.default_session || '')).match(/\d{4}/) || [String(new Date().getFullYear())])[0]; /* memo_cmam: same format in BN and EN */
    return String(S.settings.cert_memo_tpl || 'CMAM/{year}/{n}').replace(/\{বছর\}|\{year\}/g, yr).replace(/\{শ্রেণি\}/g, s['class'] || '').replace(/\{class\}/g, classNum(s['class']) || '');
  }
  function docTabs(kind) {
    return '<div class="stats doc-tabs">' + [['cert', 'প্রত্যয়নপত্র'], ['test', 'প্রশংসাপত্র'], ['tc', 'ছাড়পত্র (TC)'], ['admit', 'ভর্তি ফরম']].map(function (k) { return '<button class="stat' + (k[0] === kind ? ' on' : '') + '" data-dk="' + k[0] + '">' + k[1] + '</button>'; }).join('') + '</div>';
  }
  function bindDocTabs(bg, s) {
    bg.querySelectorAll('[data-dk]').forEach(function (b) { b.onclick = function () { bg.remove(); if (b.dataset.dk === 'admit') openAdmission(s); else openCertificate(s, b.dataset.dk); }; });
  }
  var CERT_EDIT = [['village', 'গ্রাম'], ['ward', 'ওয়ার্ড নং'], ['post_office', 'ডাকঘর'], ['upazila', 'উপজেলা'], ['district', 'জেলা'], ['mother', 'মাতার নাম'], ['reg_no', 'রেজিস্ট্রেশন নং'], ['dob', 'জন্ম তারিখ']];
  var CERT_EDIT_EN = [['name_en', 'Name (English)'], ['father_en', "Father's Name (English)"], ['mother_en', "Mother's Name (English)"], ['village_en', 'Village (English)']];
  function openCertificate(s0, kind, lang) {
    kind = kind || 'cert';
    lang = lang || S.certLang || S.settings.cert_lang || 'bn';
    S.certLangNow = lang;
    var en = lang === 'en';
    var K = DOC_KINDS[kind];
    var s = Object.assign({}, s0);
    var st = Object.assign({}, S.settings);
    st._kind = kind; st._lang = lang;
    st._memo = memoTpl(s).replace('{n}', '…');
    var fields = CERT_EDIT.concat(en ? CERT_EDIT_EN : []);
    var form = '<div class="cert-fields"><b>প্রিন্টের আগে তথ্য ঠিক করুন</b>' + fields.map(function (f) {
      var v = s[f[0]] || '', auto = '';
      if (!v && en && /_en$/.test(f[0])) { auto = enName(s[f[0] === 'name_en' ? 'name_bn' : f[0].replace(/_en$/, '')] || ''); }
      return '<label>' + f[1] + (auto ? ' <small style="color:#8a7a55">(অটো, ঠিক করে নিতে পারেন)</small>' : '') + '<input data-cf="' + f[0] + '" value="' + esc(v || auto) + '"' + (auto ? ' data-auto="1"' : '') + '></label>';
    }).join('') + '<label class="chk"><input type="checkbox" id="cfsave" checked> শিক্ষার্থীর তথ্যেও সেভ হবে</label></div>';
    var bg = modal('<h2>📄 ' + K.title + ': ' + esc(s.name_bn) + '</h2>' + docTabs(kind) +
      '<div class="lang-sw"><button class="btn sm' + (en ? '' : ' on') + '" data-lang="bn">বাংলা</button><button class="btn sm' + (en ? ' on' : '') + '" data-lang="en">English</button></div>' +
      '<div class="cert-split">' + form +
      '<div class="cert-wrap" style="background:#e9eeeb;border-radius:14px;padding:18px;overflow:auto;max-height:70vh"><div class="cert-scale" style="width:' + 210 * 0.62 * 3.7795 + 'px;height:' + 297 * 0.62 * 3.7795 + 'px;margin:0 auto"><div class="cert-holder" style="transform:scale(.62);transform-origin:0 0;box-shadow:0 4px 18px rgba(0,0,0,.18)">' + certPage(s, st) + '</div></div></div></div>' +
      '<div class="foot"><button class="btn" data-x="list">📋 প্রত্যয়ন লিস্ট</button><span style="flex:1"></span><button class="btn" data-x="no">বন্ধ</button><button class="btn" data-x="save" title="প্রিন্ট বা ডাউনলোড না করে প্রত্যয়ন লিস্টে রেখে দিন">💾 সেভ</button><button class="btn" data-x="pdf">⬇ PDF ডাউনলোড</button><button class="btn gold" data-x="go">🖨 প্রিন্ট (A4)</button></div>', true);
    var style = document.getElementById('cert-style');
    if (!style) { style = document.createElement('style'); style.id = 'cert-style'; document.head.appendChild(style); }
    style.textContent = CERT_CSS;
    bg.querySelector('[data-x=list]').onclick = function () { openCertRegister(); };
    bg.querySelector('.modal').style.width = 'min(1240px,100%)';
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    bindDocTabs(bg, s0);
    bg.querySelectorAll('[data-lang]').forEach(function (b) { b.onclick = function () { if (b.dataset.lang === lang) return; S.certLang = b.dataset.lang; bg.remove(); openCertificate(s0, kind, b.dataset.lang); }; });
    var holder = bg.querySelector('.cert-holder'), changed = {};
    function memoEl() { return holder.querySelector('.c-memo'); }
    bg.querySelectorAll('[data-cf]').forEach(function (inp) {
      inp.oninput = function () {
        var k = inp.dataset.cf; s[k] = inp.value.trim(); changed[k] = s[k];
        var keep = memoEl().textContent;
        holder.innerHTML = certPage(s, st);
        memoEl().textContent = keep;
        if (issued) memoEl().removeAttribute('contenteditable');
      };
    });
    bg.querySelectorAll('[data-auto]').forEach(function (inp) { changed[inp.dataset.cf] = inp.value; });
    function saveChanged() {
      if (!Object.keys(changed).length || !bg.querySelector('#cfsave').checked) return Promise.resolve();
      var o = Object.assign({ id: s0.id }, changed); changed = {};
      return api('save', o).then(function (j) {
        var i = S.students.findIndex(function (x) { return x.id == s0.id; }); if (i >= 0) S.students[i] = j.student;
        Object.assign(s0, j.student);
      }).catch(function () { });
    }
    var autoMemo = '';
    api('cert_next').then(function (j) {
      autoMemo = memoTpl(s).replace('{n}', /^[\x00-\x7F]*$/.test(memoTpl(s)) ? String(j.seq).padStart(3, '0') : toBn(String(j.seq).padStart(3, '0')));
      if (memoEl().textContent === st._memo) memoEl().textContent = autoMemo;
    }).catch(function () { });
    var issued = null;
    function issue() {
      if (issued) return Promise.resolve(issued);
      var me = memoEl().textContent.trim();
      var custom = me !== autoMemo && me !== st._memo;
      saveChanged();
      return api('cert_issue', { lang: lang, memo_tpl: custom ? me : memoTpl(s), id: s.id, student_id: s.student_id || '', name_bn: s.name_bn || '', 'class': s['class'] || '', kind: K.name + (en ? ' (English)' : ''), body: '' }).then(function (j) {
        issued = j; st._memo = j.memo; memoEl().textContent = j.memo; memoEl().removeAttribute('contenteditable'); addVerifyQr(bg.querySelector('.cert-page'), j); return j;
      });
    }
    function finalPage(j) {
      var page = bg.querySelector('.cert-page').cloneNode(true);
      page.querySelectorAll('[contenteditable]').forEach(function (el) { el.removeAttribute('contenteditable'); });
      page.querySelectorAll('.blank').forEach(function (el) { el.style.color = '#111'; });
      api('cert_body', { id: j.cid, body: page.outerHTML }).catch(function () { });
      return page.outerHTML;
    }
    function act(btn, fn) {
      btn.onclick = function () {
        var b = this; b.disabled = true;
        issue().then(function (j) { return fn(j, finalPage(j)); }).then(function () { b.disabled = false; }, function () { b.disabled = false; });
      };
    }
    act(bg.querySelector('[data-x=go]'), function (j, html) { runPrint('@page{size:210mm 297mm;margin:0}' + CERT_CSS, html, imgsOf(html)); });
    act(bg.querySelector('[data-x=pdf]'), function (j, html) { return certPdf(html, CERT_CSS, pdfName(j.memo, s.name_bn)); });
    act(bg.querySelector('[data-x=save]'), function (j) { toast('সেভ হয়েছে (' + j.memo + '). পরে "প্রত্যয়ন লিস্ট" থেকে প্রিন্ট বা ডাউনলোড করুন', 4000); });
  }
  /* verification QR on the left (opposite the photo): opens the website's check page for this certificate */
  function addVerifyQr(page, j) {
    if (!page || !j.code || page.querySelector('.c-qr')) return;
    var url = String(S.settings.site_url || 'https://cmam.edu.bd').replace(/\/+$/, '') + '/verify.php?c=' + j.code;
    qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
    var q = qrcode(0, 'M'); q.addData(url, 'Byte'); q.make();
    var svg = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    var d = document.createElement('div'); d.className = 'c-qr';
    d.innerHTML = '<img alt="" src="data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg))) + '"><b>' + j.code.slice(0, 5) + '-' + j.code.slice(5) + '</b><span>' + (st0Lang(page) ? 'Scan to verify' : 'স্ক্যান করে যাচাই করুন') + '</span>';
    page.appendChild(d);
  }
  function st0Lang(page) { return page.classList.contains('c-enpage'); }
  function imgsOf(html) { var t = document.createElement('div'); t.innerHTML = html; return Array.prototype.map.call(t.querySelectorAll('img'), function (i) { return i.getAttribute('src'); }); }
  function pdfName(memo, name) { return (String(memo || '') + '_' + String(name || '')).replace(/[\\\/:*?"<>|\s]+/g, '_') + '.pdf'; }
  function loadScript(src) {
    return new Promise(function (res, rej) { var e = document.createElement('script'); e.src = src; e.onload = res; e.onerror = rej; document.head.appendChild(e); });
  }
  function pdfLibs() {
    return (window.jspdf ? Promise.resolve() : loadScript('assets/vendor/jspdf.umd.min.js')).then(function () { return window.html2canvas ? 0 : loadScript('assets/vendor/html2canvas.min.js'); });
  }
  /* A4 page html -> PDF file download (renders the page off-screen at full size) */
  function certPdf(html, css, name) {
    toast('PDF তৈরি হচ্ছে…', 2500);
    var host = document.createElement('div');
    host.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;background:#fff;z-index:-1';
    host.innerHTML = '<style>' + css + '</style>' + html;
    document.body.appendChild(host);
    var page = host.querySelector('.cert-page');
    return Promise.all([pdfLibs(), document.fonts.ready, preload(imgsOf(html))]).then(function () {
      return window.html2canvas(page, { scale: 3, backgroundColor: '#ffffff', useCORS: true, logging: false });
    }).then(function (cv) {
      var pdf = new window.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
      pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297);
      pdf.save(name);
      host.remove(); toast('PDF ডাউনলোড হয়েছে');
    }).catch(function (e) { host.remove(); toast('PDF তৈরি করা যায়নি'); throw e; });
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
    var ph = s.photo ? printUrl(s) : '';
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
      row('যে শ্রেণিতে ভর্তি', s['class']) + row('শাখা', s.section) + row('রেজিস্ট্রেশন নং', s.reg_no ? toBn(s.reg_no) : '') + row('পূর্ববর্তী প্রতিষ্ঠান', '') +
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
      var items = j.items || [];
      function rowsHtml(q) {
        q = (q || '').trim().toLowerCase();
        return items.filter(function (c) {
          return !q || [c.memo, c.kind, c.name_bn, c.student_id, c['class'], toBn(String(c.issued_at || ''))].join(' ').toLowerCase().indexOf(q) >= 0;
        }).map(function (c) {
          return '<tr><td>' + esc(c.memo) + '</td><td>' + esc(c.kind || '') + '</td><td>' + esc(c.name_bn) + '<div style="font-size:12px;color:var(--mut)">' + esc(c.student_id || '') + '</div></td><td>' + esc(c['class'] || '') + '</td><td>' + esc(fmtAt(c.issued_at)) + '</td>' +
            '<td style="white-space:nowrap"><button class="btn sm" data-rp="' + c.id + '">🖨 প্রিন্ট</button> <button class="btn sm" data-rd="' + c.id + '">⬇ PDF</button></td></tr>';
        }).join('');
      }
      var bg = modal('<h2>📋 প্রত্যয়ন লিস্ট (' + toBn(items.length) + 'টি)</h2>' +
        (items.length ? '<div class="bar" style="margin-bottom:10px"><label class="search"><input type="search" id="crq" placeholder="নাম, আইডি, স্মারক বা শ্রেণি দিয়ে খুঁজুন"></label></div>' +
          '<div style="max-height:60vh;overflow:auto"><table class="reg"><thead><tr><th>স্মারক</th><th>ধরন</th><th>শিক্ষার্থী</th><th>শ্রেণি</th><th>তারিখ</th><th></th></tr></thead><tbody id="crb">' + rowsHtml('') + '</tbody></table></div>'
          : '<p class="help">এখনো কোনো প্রত্যয়নপত্র প্রিন্ট বা ডাউনলোড হয়নি। “প্রত্যয়ন” পাতা থেকে প্রিন্ট, সেভ বা PDF ডাউনলোড করলে এখানে জমা হবে।</p>') +
        '<div class="foot"><button class="btn" data-x="no">বন্ধ</button></div>', true);
      bg.querySelector('.modal').style.width = 'min(900px,100%)';
      bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
      function get(id) {
        return api('cert_get&id=' + id).then(function (k) {
          if (!k.item || !k.item.body) { toast('এই প্রত্যয়নের কপি সংরক্ষিত নেই'); throw 0; }
          return k.item;
        });
      }
      function bind() {
        bg.querySelectorAll('[data-rp]').forEach(function (b) {
          b.onclick = function () { get(b.dataset.rp).then(function (it) { runPrint('@page{size:210mm 297mm;margin:0}' + CERT_CSS, it.body, imgsOf(it.body)); }, function () { }); };
        });
        bg.querySelectorAll('[data-rd]').forEach(function (b) {
          b.onclick = function () { b.disabled = true; get(b.dataset.rd).then(function (it) { return certPdf(it.body, CERT_CSS, pdfName(it.memo, it.name_bn)); }).then(function () { b.disabled = false; }, function () { b.disabled = false; }); };
        });
      }
      bind();
      var q = bg.querySelector('#crq');
      if (q) q.oninput = function () { bg.querySelector('#crb').innerHTML = rowsHtml(q.value); bind(); };
    });
  }


  /* ---------- print tab ---------- */
  function renderPrintTab() {
    var m = document.getElementById('main'), T = S.ppWho === 't';
    if (T && !S.teachers) { m.innerHTML = '<div class="panel"><p class="help">লোড হচ্ছে…</p></div>'; api('teacher_list').then(function (j) { S.teachers = j.items || []; if (S.tab === 'print') renderPrintTab(); }); return; }
    var pool = T ? S.teachers.filter(function (t) { return t.active != 0; }) : S.students;
    var classes = classList().filter(function (c) { return S.students.some(function (s) { return s['class'] === c; }); });
    var who = '<div class="stats pp-who" role="tablist"><button class="stat' + (T ? '' : ' on') + '" data-who="s">শিক্ষার্থী</button><button class="stat' + (T ? ' on' : '') + '" data-who="t">শিক্ষক</button></div>';
    m.innerHTML = who + '<div class="panel pp"><div class="search pp-q">' + ic('search') + '<input type="search" id="pkq" placeholder="' + (T ? 'শিক্ষকের নাম, ইনডেক্স নং বা আইডি লিখুন' : 'শিক্ষার্থীর নাম, আইডি বা রেজি নং লিখুন') + '" aria-label="খুঁজুন" autocomplete="off"></div><div id="pkres" class="pk-res"></div></div>' +
      '<div id="pkcards"></div>' +
      (T ? '<details class="panel pp-more"><summary>সব শিক্ষকের কার্ড একসাথে</summary><div class="plist"><div class="prow"><b>সব শিক্ষক ও কর্মচারী</b><span>' + toBn(pool.length) + ' জন</span><button class="btn sm" id="pkall">' + ic('print') + 'প্রিন্ট</button></div></div></details>'
        : '<details class="panel pp-more"><summary>পুরো শ্রেণির কার্ড একসাথে</summary><div class="plist">' +
        classes.map(function (c) {
          var n = S.students.filter(function (s) { return s['class'] === c; }).length;
          return '<div class="prow"><b>' + esc(c) + '</b><span>' + toBn(n) + ' জন</span><button class="btn sm" data-pc="' + esc(c) + '">' + ic('print') + 'প্রিন্ট</button></div>';
        }).join('') + '</div></details>');
    m.querySelectorAll('[data-who]').forEach(function (b) { b.onclick = function () { S.ppWho = b.dataset.who; renderPrintTab(); }; });
    function byClass(c) { return S.students.filter(function (s) { return !c || s['class'] === c; }).sort(function (a, b) { return classOrder(a['class']) - classOrder(b['class']) || (a.class_serial || 0) - (b.class_serial || 0); }); }
    m.querySelectorAll('[data-pc]').forEach(function (b) { b.onclick = function () { openCardPrint(byClass(b.dataset.pc)); }; });
    var pa = document.getElementById('pkall'); if (pa) pa.onclick = function () { if (pool.length) openCardPrint(pool.slice(), teacherCard); else toast('আগে শিক্ষক যোগ করুন'); };
    var pick = [];
    var pkq = document.getElementById('pkq'), pkres = document.getElementById('pkres'), box = document.getElementById('pkcards');
    function sub(s) { return T ? esc(s.mpo_index || s.staff_id || '') + ' · ' + esc(s.designation || '') : esc(s.student_id || '') + ' · ' + esc(s['class'] || ''); }
    function draw() {
      if (!pick.length) { box.innerHTML = ''; return; }
      box.innerHTML = '<div class="panel"><div class="pp-head"><b>' + toBn(pick.length) + ' জনের কার্ড</b><span class="help">আরও কাউকে যোগ করতে ওপরে খুঁজুন</span><button class="btn" id="pkclr">সব সরান</button><button class="btn gold" id="pkgo">' + ic('print') + 'প্রিন্ট করুন</button></div>' +
        pick.map(function (s) {
          var f = T ? CMCard.front(teacherCard(s), staffCfg()) : CMCard.front(cardData(s), cardCfg()), bk = T ? CMCard.back(staffCfg()) : CMCard.back(cardCfg());
          return '<div class="pp-card"><div class="pp-name"><b>' + esc(s.name_bn) + '</b><small>' + sub(s) + '</small><button class="btn sm" data-rm="' + s.id + '">সরান</button></div>' +
            '<div class="cards-pair"><div class="preview-card">' + f + '</div><div class="preview-card">' + bk + '</div></div></div>';
        }).join('') + '</div>';
      document.fonts.ready.then(function () { CMCard.fitTexts(box); });
      document.getElementById('pkgo').onclick = function () { T ? openCardPrint(pick.slice(), teacherCard) : openCardPrint(pick.slice()); };
      document.getElementById('pkclr').onclick = function () { pick = []; draw(); pkq.focus(); };
      box.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { pick = pick.filter(function (s) { return s.id != b.dataset.rm; }); draw(); }; });
    }
    function add(s) { if (s && pick.indexOf(s) < 0) pick.push(s); pkq.value = ''; pkres.innerHTML = ''; draw(); pkq.focus(); }
    var keys = T ? ['name_bn', 'name_en', 'staff_id', 'mpo_index', 'designation'] : ['name_bn', 'name_en', 'student_id', 'reg_no'];
    function find(q) { q = q.trim().toLowerCase(); var qe = toEn(q); return !q ? [] : pool.filter(function (s) { return keys.some(function (k) { var v = String(s[k] || '').toLowerCase(); return v.indexOf(q) >= 0 || (qe !== q && v.indexOf(qe) >= 0); }); }).slice(0, 8); }
    pkq.oninput = function () {
      var r = find(pkq.value);
      pkres.innerHTML = !pkq.value.trim() ? '' : r.length ? r.map(function (s) { return '<button type="button" data-add="' + s.id + '"><b>' + esc(s.name_bn) + '</b> <small>' + sub(s) + (!T && s.father ? ' · পিতা: ' + esc(s.father) : '') + '</small></button>'; }).join('') : '<div class="help">কেউ মেলেনি</div>';
    };
    pkq.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return; e.preventDefault();
      var v = toEn(pkq.value.trim()), ex = pool.find(function (s) { return (T ? (s.staff_id === v || s.mpo_index === v) : s.student_id === v) || String(s.id) === v; });
      if (ex) return add(ex);
      var r = find(pkq.value); if (r.length === 1) add(r[0]);
    });
    pkres.onclick = function (e) { var b = e.target.closest('[data-add]'); if (!b) return; add(pool.find(function (x) { return x.id == b.dataset.add; })); };
    pkq.focus();
  }

  /* ---------- F3: certificate page (প্রত্যয়ন / প্রশংসাপত্র / ছাড়পত্র) ---------- */
  function renderCertTab() {
    var m = document.getElementById('main');
    document.getElementById('pacts').innerHTML = '<button class="btn" id="crlist">' + ic('sheet') + 'প্রত্যয়ন লিস্ট</button>';
    document.getElementById('crlist').onclick = openCertRegister;
    m.innerHTML = '<div class="panel pp"><div class="search pp-q">' + ic('search') + '<input type="search" id="ckq" placeholder="শিক্ষার্থীর নাম, আইডি বা রেজি নং লিখুন" aria-label="শিক্ষার্থী খুঁজুন" autocomplete="off"></div><div id="ckres" class="pk-res"></div></div><div id="ckone"></div>';
    var q = document.getElementById('ckq'), res = document.getElementById('ckres'), one = document.getElementById('ckone');
    var pool = S.students.slice();
    loadLeftN(function () { pool = S.students.concat(S.leftItems.map(function (x) { return Object.assign({}, x.s || {}, { _inact: x.reason || 'উত্তীর্ণ', _aid: x.id }); }).filter(function (s) { return s.name_bn; })); });
    var tagI = function (s) { return s._inact ? ' <span class="tag w">নিষ্ক্রিয়</span>' : ''; };
    function find(v) { v = v.trim().toLowerCase(); var ve = toEn(v); return !v ? [] : pool.filter(function (s) { return [s.name_bn, s.name_en, s.student_id, s.reg_no].some(function (x) { x = String(x || '').toLowerCase(); return x.indexOf(v) >= 0 || (ve !== v && x.indexOf(ve) >= 0); }); }).sort(function (a, b) { return (b.student_id === ve) - (a.student_id === ve); }).slice(0, 8); }
    function pickS(s) {
      q.value = ''; res.innerHTML = '';
      one.innerHTML = '<div class="panel ck-one"><div class="ck-who">' + (s.photo ? '<img src="' + photoUrl(s) + '" alt="">' : '') + '<div><b>' + esc(s.name_bn) + tagI(s) + '</b><small>' + esc(s.student_id || '') + ' · ' + esc(s['class'] || '') + (s.father ? ' · পিতা: ' + esc(s.father) : '') + (s._inact ? ' · ' + esc(s._inact) : '') + '</small></div><button class="btn sm ghost" id="ckx">অন্য কেউ</button></div>' +
        '<div class="ck-btns">' + [['cert', 'প্রত্যয়নপত্র'], ['test', 'প্রশংসাপত্র'], ['tc', 'ছাড়পত্র (TC)']].map(function (k) { return '<button class="btn gold" data-ck="' + k[0] + '">' + ic('doc') + k[1] + '</button>'; }).join('') + '</div>' +
        '<p class="help">বাংলা না ইংরেজি, সেটা পরের ধাপে বেছে নিতে পারবেন। প্রিন্ট বা সেভ করলে “প্রত্যয়ন লিস্ট”-এ জমা থাকবে।</p></div>';
      one.querySelectorAll('[data-ck]').forEach(function (b) { b.onclick = function () { openCertificate(s, b.dataset.ck); }; });
      document.getElementById('ckx').onclick = function () { one.innerHTML = ''; q.focus(); };
    }
    q.oninput = function () {
      var r = find(q.value);
      res.innerHTML = !q.value.trim() ? '' : r.length ? r.map(function (s) { return '<button type="button" data-ps="' + pool.indexOf(s) + '"><b>' + esc(s.name_bn) + '</b>' + tagI(s) + ' <small>' + esc(s.student_id || '') + ' · ' + esc(s['class'] || '') + (s.father ? ' · পিতা: ' + esc(s.father) : '') + '</small></button>'; }).join('') : '<div class="help">কেউ মেলেনি</div>';
    };
    q.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return; e.preventDefault();
      var v = toEn(q.value.trim()), ex = pool.find(function (s) { return s.student_id && (s.student_id === v || toEn(scanId(q.value)) === s.student_id); });
      if (ex) return pickS(ex);
      var r = find(q.value); if (r.length === 1) pickS(r[0]);
    });
    res.onclick = function (e) { var b = e.target.closest('[data-ps]'); if (!b) return; pickS(pool[+b.dataset.ps]); };
    q.focus();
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

  /* ---------- board registration data: load, match with students, apply ---------- */
  function loadRegPanel() {
    var el = document.getElementById('regbody'); if (!el) return;
    Promise.all([api('reg_batches'), api('reg_list')]).then(function (r) {
      var b = (r[0].batches || []).filter(function (x) { return +x.count > 0 && !/regplan/i.test(String(x.file || '') + String(x.title || '')); }), items = r[1].items || [];
      var bNew = b.filter(function (x) { return !x.loaded; }), bDone = b.filter(function (x) { return x.loaded; });
      var rowOf = function (x) { return '<div class="prow"><b>' + esc(x.title) + '</b><span>' + toBn(x.count) + ' জন</span>' + (x.loaded ? '<span>লোড হয়েছে</span>' : '<button class="btn gold sm admin-only" data-rl="' + esc(x.file) + '">লোড করুন</button>') + '</div>'; };
      var cnt = function (st) { return items.filter(function (x) { return x.status === st; }).length; };
      el.innerHTML = (b.length ? bNew.map(rowOf).join('') + (bDone.length ? '<details class="reg-done"><summary>লোড হয়ে গেছে: ' + toBn(bDone.length) + 'টি ফাইল</summary>' + bDone.map(rowOf).join('') + '</details>' : '') : '<p class="help">এখনো কোনো রেজিস্ট্রেশন ফাইল নেই।</p>') +
        (items.length ? '<p style="margin:10px 0 6px">বাকি: <b>' + toBn(cnt('pending')) + '</b> &nbsp; মেলানো: <b>' + toBn(cnt('matched')) + '</b> &nbsp; নতুন যোগ: <b>' + toBn(cnt('new')) + '</b> &nbsp; বাদ: <b>' + toBn(cnt('skipped')) + '</b></p>' +
          '<button class="btn pri" id="regopen">🔍 মিলিয়ে দেখুন ও বসান</button> <button class="btn gold admin-only" id="dupopen">👥 ডুপ্লিকেট রিভিউ ও মার্জ</button>' : '');
      el.querySelectorAll('[data-rl]').forEach(function (btn) {
        btn.onclick = function () { btn.disabled = true; api('reg_load', { file: btn.dataset.rl }).then(function (j) { toast(toBn(j.loaded) + ' জনের তথ্য লোড হয়েছে'); loadRegPanel(); }, function () { btn.disabled = false; }); };
      });
      var o = document.getElementById('regopen'); if (o) o.onclick = openRegMatch;
      var dp = document.getElementById('dupopen'); if (dp) dp.onclick = openDupReview;
    }).catch(function () { el.textContent = 'রেজিস্ট্রেশন তথ্য আনা যায়নি'; });
  }
  /* ---------- possible duplicates: own list vs board registration (person reviews, nothing automatic) ---------- */
  function openDupReview() {
    var bg = modal('<h2>👥 ডুপ্লিকেট রিভিউ</h2><p class="help">বাঁয়ে আপনার নিজের যুক্ত করা শিক্ষার্থী, ডানে বোর্ড রেজিস্ট্রেশন কার্ড থেকে আসা। নিজের নাম, বাবা ও মায়ের নাম মিলিয়ে দেখানো হচ্ছে। <b>মার্জ</b> করলে বাঁয়ের শিক্ষার্থী থাকবে (তার আইডি ও ছবি), রেজি. নং, জন্ম তারিখ, ইংরেজি নাম ইত্যাদি তার সাথে যোগ হবে, আর ডানেরটি ট্র্যাশে যাবে (চাইলে ফেরত আনা যাবে)।</p>' +
      '<div class="opt-row" id="dupf"><label><input type="radio" name="dupf" value="all" checked> সব</label><label><input type="radio" name="dupf" value="full"> তিনটিই / পুরো মিল</label><label><input type="radio" name="dupf" value="partial"> আংশিক মিল</label></div>' +
      '<div id="dupl" style="max-height:66vh;overflow:auto"><p class="help">খোঁজা হচ্ছে…</p></div><div class="foot"><button class="btn" data-x="no">বন্ধ</button></div>', true);
    bg.querySelector('.modal').style.width = 'min(1200px,100%)';
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    var items = [], filt = 'all';
    var mk = function (v) { return v < 0 ? '<span class="dm dm-n" title="এক পাশে নাম নেই">—</span>' : v >= 0.85 ? '<span class="dm dm-y">✓ মিলেছে</span>' : '<span class="dm dm-p">≈ আংশিক</span>'; };
    var card = function (x, side) {
      return '<div class="dupc"><img src="' + (photoUrl(x) || 'data:image/gif;base64,R0lGODlhAQABAAAAACw=') + '" onerror="this.style.visibility=\'hidden\'"><div><div class="dup-id">' + esc(x.student_id || 'আইডি নেই') + ' · ' + esc(x['class'] || 'শ্রেণি নেই') + (x.roll ? ' · রোল ' + esc(toBn(x.roll)) : '') + (side === 'r' && x.reg_no ? ' · রেজি. ' + esc(x.reg_no) : '') + '</div>' +
        '<b>' + esc(x.name_bn || '') + '</b><div>পিতা: ' + esc(x.father || '—') + '</div><div>মাতা: ' + esc(x.mother || '—') + '</div></div></div>';
    };
    function draw() {
      var list = items.filter(function (it) { return filt === 'all' || it.level === filt; });
      var el = bg.querySelector('#dupl');
      if (!list.length) { el.innerHTML = '<p class="help">এই ভাগে কোনো সম্ভাব্য ডুপ্লিকেট নেই।</p>'; return; }
      el.innerHTML = list.map(function (it, i) {
        return '<div class="dup-row" data-i="' + items.indexOf(it) + '"><div class="dup-head"><span class="tag ' + (it.level === 'full' ? 'act-add' : 'act-login') + '">' + (it.level === 'full' ? 'পুরো মিল' : 'আংশিক মিল') + '</span> নাম ' + mk(it.name) + ' &nbsp; পিতা ' + mk(it.father) + ' &nbsp; মাতা ' + mk(it.mother) + '<span style="flex:1"></span><span class="help">মিল ' + toBn(Math.round(it.score * 100)) + '%</span></div>' +
          '<div class="dup-pair">' + card(it.own, 'l') + '<div class="dup-arrow">⇆</div>' + card(it.reg, 'r') + '</div>' +
          '<div class="dup-act"><label class="chk"><input type="checkbox" class="dup-ph"> রেজি. কার্ডের ছবি ব্যবহার করুন</label><span style="flex:1"></span><button class="btn sm" data-ig>আলাদা রাখুন</button><button class="btn sm pri" data-mg>✔ মার্জ করুন</button></div></div>';
      }).join('');
      el.querySelectorAll('.dup-row').forEach(function (row) {
        var it = items[+row.dataset.i];
        row.querySelector('[data-mg]').onclick = function () {
          var b = this; b.disabled = true;
          api('dup_merge', { keep: it.own.id, drop: it.reg.id, use_reg_photo: row.querySelector('.dup-ph').checked }).then(function (j) {
            toast('মার্জ হয়েছে: ' + (j.student.student_id || '') + ' ' + j.student.name_bn);
            items = items.filter(function (x) { return x.own.id != it.own.id && x.reg.id != it.reg.id; });
            var k = S.students.findIndex(function (x) { return x.id == it.own.id; }); if (k >= 0) S.students[k] = j.student;
            S.students = S.students.filter(function (x) { return x.id != it.reg.id; });
            draw();
          }, function () { b.disabled = false; });
        };
        row.querySelector('[data-ig]').onclick = function () {
          api('dup_ignore', { keep: it.own.id, drop: it.reg.id }).then(function () { items.splice(items.indexOf(it), 1); draw(); });
        };
      });
    }
    bg.querySelectorAll('[name=dupf]').forEach(function (r) { r.onchange = function () { filt = r.value; draw(); }; });
    api('dup_list').then(function (j) {
      items = j.items || [];
      var nf = items.filter(function (x) { return x.level === 'full'; }).length;
      bg.querySelector('#dupf').insertAdjacentHTML('beforeend', '<span class="help">মোট ' + toBn(items.length) + ' জোড়া (পুরো মিল ' + toBn(nf) + ', আংশিক ' + toBn(items.length - nf) + ')</span>');
      draw();
    });
  }
  function normBn(t) {
    return String(t || '').replace(/^\s*(মোঃ|মো:|মোঃ|মো\.|মোছাঃ|মোছা:|মোসাঃ|মোসা:|মোসাম্মৎ|মোছাম্মৎ|মোহাম্মদ|মুহাম্মদ|মিসেস)\s*/, '')
      .replace(/[ড়ঢ়]/g, 'র').replace(/য়/g, 'য').replace(/ী/g, 'ি').replace(/ূ/g, 'ু').replace(/[শষ]/g, 'স').replace(/ণ/g, 'ন').replace(/য/g, 'জ').replace(/ৎ/g, 'ত')
      .replace(/[্‌‍\s\.:ঃ?\-–,()]/g, '');
  }
  function normEn(t) {
    return String(t || '').toLowerCase().replace(/^\s*(md|mst|mosammat|most|mohammad|mohammed|muhammad|ms|mrs)\.?\s+/, '')
      .replace(/[^a-z]/g, '').replace(/ph/g, 'f').replace(/z/g, 'j').replace(/v/g, 'b').replace(/ee/g, 'i').replace(/oo/g, 'u').replace(/y/g, 'i').replace(/(.)\1+/g, '$1');
  }
  function lev(a, b) {
    a = Array.from(a); b = Array.from(b);
    if (!a.length || !b.length) return Math.max(a.length, b.length);
    var prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      for (j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = cur;
    }
    return prev[b.length];
  }
  function sim(a, b) { if (!a || !b) return 0; var m = Math.max(Array.from(a).length, Array.from(b).length); return 1 - lev(a, b) / m; }
  // common last words that make different fathers look alike
  var NAME_STOP_BN = /(^|\s)(মোঃ|মো:|মোছাঃ|মোহাম্মদ|মুহাম্মদ|হোসেন|হোসাইন|ইসলাম|আলম|উদ্দিন|উদ্দীন|মিয়া|মিয়া|বেগম|রহমান|আলী|আহমেদ|আহম্মদ|খান|হাওলাদার|মাতাব্বর|বিবি|আক্তার|খাতুন)(?=\s|$)/g;
  var NAME_STOP_EN = /\b(md|mst|mohammad|mohammed|muhammad|hossen|hossain|hosen|hossin|islam|alam|alom|uddin|miya|mia|begum|rahman|rahaman|ali|ahmed|khan|howlader|matabbar|bibi|akter|aktar|khatun)\b/g;
  function coreBn(t) { var c = String(t || '').replace(NAME_STOP_BN, ' '); return normBn(c) || normBn(t); }
  function coreEn(t) { var c = String(t || '').toLowerCase().replace(NAME_STOP_EN, ' '); return normEn(c) || normEn(t); }
  function regScore(r, s) {
    var nm = Math.max(sim(normEn(r.name_en), normEn(s.name_en)), sim(normBn(r.name_bn), normBn(s.name_bn)));
    var fa = Math.max(sim(coreBn(r.father_bn), coreBn(s.father)), sim(coreEn(r.father_en), coreEn(s.father_en)));
    return { name: nm, father: fa, score: 0.55 * nm + 0.45 * fa };
  }
  function regPhoto(r) { return r.photo ? 'uploads/reg/' + encodeURIComponent(r.photo) : ''; }
  function openRegMatch() {
    api('reg_list').then(function (j) {
      var items = j.items || [];
      var taken = {};
      items.forEach(function (r) { if (r.status === 'matched' && r.student_db_id) taken[r.student_db_id] = 1; });
      S.students.forEach(function (s) { if (s.reg_no) taken[s.id] = 1; });
      // candidates for every pending row, then one-to-one by best score first
      var pend = items.filter(function (r) { return r.status === 'pending'; });
      var pairs = [];
      pend.forEach(function (r) {
        r._c = S.students.filter(function (s) { return !taken[s.id]; }).map(function (s) {
          var sc = regScore(r, s); if (s['class'] !== r.class_new) sc.score -= 0.08; return { s: s, sc: sc };
        }).filter(function (c) { return c.sc.score >= 0.5; }).sort(function (a, b) { return b.sc.score - a.sc.score; }).slice(0, 6);
        r._c.forEach(function (c) { pairs.push({ r: r, c: c }); });
      });
      pairs.sort(function (a, b) { return b.c.sc.score - a.c.sc.score; });
      var used = {};
      pairs.forEach(function (p) { if (!p.r._pick && !used[p.c.s.id]) { p.r._pick = p.c; used[p.c.s.id] = 1; } });
      pend.forEach(function (r) {
        var p = r._pick;
        r._grp = !p || p.sc.score < 0.6 ? 'new' : (p.sc.name >= 0.85 && p.sc.father >= 0.7 && p.s['class'] === r.class_new ? 'sure' : 'check');
      });
      var tab = pend.some(function (r) { return r._grp === 'sure'; }) ? 'sure' : 'check';
      var bg = modal('<h2>🎓 রেজিস্ট্রেশন তথ্য মেলানো</h2><div class="rg-tabs" id="rgt"></div><div class="opt-row" id="rgbulk"></div><div class="rg-list" id="rgl"></div>' +
        '<div class="foot"><span class="help" style="margin-right:auto">বাঁয়ে রেজিস্ট্রেশন কার্ডের ছবি ও তথ্য, ডানে সফটওয়্যারে থাকা শিক্ষার্থী। এখন ভালো ছবি থাকলে সেটাই থাকবে।</span><button class="btn" data-x="no">বন্ধ</button></div>', true);
      bg.querySelector('.modal').style.width = 'min(1200px,100%)';
      bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); loadRegPanel(); };
      var TABS = [['sure', 'নিশ্চিত মিল'], ['check', 'দেখা দরকার'], ['new', 'নতুন শিক্ষার্থী'], ['done', 'সম্পন্ন']];
      function inTab(r, t) { return t === 'done' ? r.status !== 'pending' : (r.status === 'pending' && r._grp === t); }
      function card(s) {
        if (!s) return '<div class="rg-nop">—</div><div class="rg-info help">মিল পাওয়া যায়নি, নতুন শিক্ষার্থী হিসেবে যোগ হবে।</div>';
        return (s.photo ? '<img loading="lazy" src="' + photoUrl(s) + '" alt="">' : '<div class="rg-nop">ছবি নেই</div>') +
          '<div class="rg-info"><b>' + esc(s.name_bn || '') + '</b> <span style="color:var(--mut)">' + esc(s.name_en || '') + '</span><br>পিতা: ' + esc(s.father || '') +
          '<br>' + [s['class'] || 'শ্রেণি নেই', s.roll ? 'রোল ' + toBn(s.roll) : '', s.student_id || ''].filter(Boolean).map(esc).join(' · ') + '</div>';
      }
      function row(r) {
        var done = r.status !== 'pending', p = r._grp === 'new' && !r._chosen ? null : r._pick, st = done ? S.students.find(function (x) { return x.id == r.student_db_id; }) : (p && p.s);
        var opts = done ? '' : '<select data-pick="' + r.id + '"><option value="">— কেউ না (নতুন) —</option>' + (r._c || []).map(function (c) {
          return '<option value="' + c.s.id + '"' + (p && p.s.id === c.s.id ? ' selected' : '') + '>' + esc(c.s.name_bn || c.s.name_en) + ' / ' + esc(c.s.father || '') + (c.s['class'] ? ' (' + esc(c.s['class']) + ')' : '') + ' ' + Math.round(c.sc.score * 100) + '%</option>';
        }).join('') + '</select>';
        var scl = p ? (p.sc.score >= 0.78 ? 'hi' : 'mid') : '';
        var stat = { matched: 'মেলানো হয়েছে', 'new': 'নতুন যোগ হয়েছে', skipped: 'বাদ দেওয়া' }[r.status] || '';
        return '<div class="rg-row' + (done ? ' rg-done' : '') + '" data-rid="' + r.id + '">' +
          (r.photo ? '<img loading="lazy" src="' + regPhoto(r) + '" alt="">' : '<div class="rg-nop">ছবি নেই</div>') +
          '<div class="rg-info"><b>' + esc(r.name_en) + '</b> · রোল ' + esc(r.roll) + ' · রেজি. ' + esc(r.reg_no) +
          '<br>পিতা: ' + esc(r.father_en) + ' · মাতা: ' + esc(r.mother_en) + '<br>জন্ম: ' + esc(r.dob || '') +
          (done ? '<br>' + esc(r.name_bn) : '<input data-bn="name_bn" value="' + esc(r.name_bn || '') + '" title="বাংলা নাম"><input data-bn="father_bn" value="' + esc(r.father_bn || '') + '" title="পিতার নাম (বাংলা)"><input data-bn="mother_bn" value="' + esc(r.mother_bn || '') + '" title="মাতার নাম (বাংলা)">') + '</div>' +
          '<div style="display:contents">' + card(st) + '</div>' +
          '<div class="rg-acts">' + (done ? '<span class="rg-score">' + stat + '</span><button class="btn sm" data-undo="' + r.id + '">আবার দেখুন</button>'
            : (p ? '<span class="rg-score ' + scl + '">মিল ' + Math.round(p.sc.score * 100) + '%</span>' : '') + opts +
              '<button class="btn pri sm" data-go="match">✓ একই জন</button><button class="btn sm" data-go="new">+ নতুন হিসেবে</button><button class="btn sm" data-go="skip">বাদ</button>' +
              (st && st.photo ? '<label class="help" style="margin:0;font-size:12px"><input type="checkbox" data-rp> রেজি. ছবি বসান</label>' : '')) + '</div></div>';
      }
      function draw() {
        bg.querySelector('#rgt').innerHTML = TABS.map(function (t) { return '<button class="btn sm' + (t[0] === tab ? ' pri' : '') + '" data-tab2="' + t[0] + '">' + t[1] + ' (' + toBn(items.filter(function (r) { return inTab(r, t[0]); }).length) + ')</button>'; }).join('');
        var list = items.filter(function (r) { return inTab(r, tab); });
        var bulk = bg.querySelector('#rgbulk');
        bulk.innerHTML = tab === 'sure' && list.length ? '<button class="btn gold" id="rgall">✓ সব নিশ্চিত মিল একসাথে বসান (' + toBn(list.length) + ')</button>'
          : tab === 'new' && list.length ? '<button class="btn gold" id="rgall">+ সবাইকে নতুন শিক্ষার্থী হিসেবে যোগ করুন (' + toBn(list.length) + ')</button>' : '';
        bg.querySelector('#rgl').innerHTML = list.length ? list.map(row).join('') : '<p class="help">এখানে কিছু নেই।</p>';
        bg.querySelectorAll('[data-tab2]').forEach(function (b) { b.onclick = function () { tab = b.dataset.tab2; draw(); }; });
        var all = bg.querySelector('#rgall');
        if (all) all.onclick = function () {
          if (!confirm(toBn(list.length) + ' জনের তথ্য একসাথে বসানো হবে। আগে একটা ব্যাকআপ নেওয়া হবে। চালিয়ে যাবেন?')) return;
          all.disabled = true; toast('বসানো হচ্ছে…', 4000);
          var its = list.map(function (r) { var el = bg.querySelector('[data-rid="' + r.id + '"]'); var o = { pid: r.id, action: tab === 'sure' ? 'match' : 'new', sid: tab === 'sure' && r._pick ? r._pick.s.id : 0 }; if (el) el.querySelectorAll('[data-bn]').forEach(function (i) { o[i.dataset.bn] = i.value; }); return o; });
          api('reg_apply_many', { items: its }).then(function (k) { toast(toBn(k.done) + ' জনের কাজ হয়েছে' + (k.errors.length ? ', ' + toBn(k.errors.length) + 'টি সমস্যা' : '')); refresh(); }, function () { all.disabled = false; });
        };
        bg.querySelectorAll('.rg-row').forEach(function (el) {
          var r = items.find(function (x) { return x.id == el.dataset.rid; });
          var sel = el.querySelector('[data-pick]');
          if (sel) sel.onchange = function () {
            var c = (r._c || []).find(function (c) { return c.s.id == sel.value; });
            r._pick = c || null; r._chosen = 1; draw();
          };
          el.querySelectorAll('[data-go]').forEach(function (b) {
            b.onclick = function () {
              var act = b.dataset.go;
              var pk = r._grp === 'new' && !r._chosen ? null : r._pick;
              if (act === 'match' && !pk) return toast('আগে ডানের তালিকা থেকে শিক্ষার্থী বাছাই করুন');
              var o = { pid: r.id, action: act, sid: pk ? pk.s.id : 0 };
              el.querySelectorAll('[data-bn]').forEach(function (i) { o[i.dataset.bn] = i.value; });
              var rp = el.querySelector('[data-rp]'); if (rp && rp.checked) o.use_reg_photo = 1;
              b.disabled = true;
              api('reg_apply', o).then(function () { refresh(); }, function () { b.disabled = false; });
            };
          });
          var u = el.querySelector('[data-undo]');
          if (u) u.onclick = function () { api('reg_apply', { pid: r.id, action: 'undo' }).then(refresh); };
        });
      }
      function refresh() {
        api('bootstrap').then(function (k) { S.students = k.students; bg.remove(); openRegMatch(); });
      }
      draw();
    });
  }
  function renderData() {
    var m = document.getElementById('main');
    m.innerHTML =
      '<div class="panel" id="regpanel"><h3>🎓 বোর্ড রেজিস্ট্রেশন কার্ডের তথ্য</h3><p class="help">বোর্ডের রেজিস্ট্রেশন কার্ড থেকে নেওয়া তথ্য (রেজি. নং, জন্ম নিবন্ধন, জন্ম তারিখ, পিতা-মাতার নাম, ছবি) এখানে মিলিয়ে শিক্ষার্থীদের তথ্যে বসান।</p><div id="regbody" class="help">লোড হচ্ছে…</div></div>' +
      '<div class="panel"><h3>⬇ এক্সেল ডাউনলোড</h3><p class="help">সব শিক্ষার্থীর তথ্য এক্সেল ফাইলে নামবে। শ্রেণি বেছে নিলে শুধু সেই শ্রেণি।</p><div class="opt-row"><select id="xcls" aria-label="শ্রেণি"><option value="">সব শ্রেণি</option>' + classList().map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select><button class="btn pri" id="xall">⬇ এক্সেল ডাউনলোড</button><button class="btn" id="xzip">⬇ ছবি ডাউনলোড (ZIP)</button></div></div>' +
      '<div class="panel admin-only"><h3>⬆ এক্সেল থেকে ইমপোর্ট</h3><p class="help">পুরনো মাস্টার লিস্ট বা এই সফটওয়্যার থেকে ডাউনলোড করা এক্সেল দিন। “?” চিহ্ন থাকা তথ্য “যাচাই দরকার” হিসেবে চিহ্নিত হবে।</p>' +
      '<div class="opt-row"><label class="btn filebtn">📄 এক্সেল ফাইল বাছাই করুন<input type="file" id="xf" accept=".xlsx,.xls,.csv" hidden></label><span class="fname"></span></div><div id="xprev"></div></div>' +
      '<div class="panel"><h3>📷 ছবি একসাথে আপলোড</h3><p class="help">ছবির ফোল্ডার (যেমন Photoshop ফোল্ডার) বাছাই করুন। ফাইলের নাম এক্সেলের ছবির ফাইলের নাম বা ক্রমিক (001_…) দিয়ে মিলিয়ে প্রতিটা শিক্ষার্থীর সাথে বসানো হবে।</p>' +
      '<div class="opt-row"><label class="btn filebtn">📁 পুরো ফোল্ডার বাছাই<input type="file" id="pfolder" webkitdirectory multiple hidden></label><span class="fname"></span><label class="btn filebtn">🖼 অথবা ছবিগুলো বাছাই<input type="file" id="pfiles" accept="image/*" multiple hidden></label><span class="fname"></span></div><div id="pprog"></div></div>' +
      '<div class="panel admin-only" id="tbpanel" hidden><h3>👥 শিক্ষকদের MPO তালিকা</h3><p class="help">তালিকা যোগ করলে শিক্ষক পাতায় সবার নাম, পদবি ও ইনডেক্স নং চলে আসবে। ছবি পরে প্রত্যেকের এডিট থেকে দিতে পারবেন।</p><div id="tbbody"></div></div>';
    m.querySelectorAll('.filebtn input').forEach(function (i) { i.addEventListener('change', function () { var sp = i.parentNode.nextElementSibling; if (sp && sp.classList.contains('fname')) sp.textContent = i.files.length > 1 ? toBn(i.files.length) + 'টি ফাইল' : (i.files[0] ? i.files[0].name : ''); }); });
    (function loadTb() {
      api('teacher_batches').then(function (k) {
        var tb = (k.batches || []).filter(function (x) { return x.loaded < x.count; }), p = document.getElementById('tbpanel'); if (!p) return;
        p.hidden = !tb.length;
        p.querySelector('#tbbody').innerHTML = tb.map(function (x) { return '<div class="prow"><b>' + esc(x.title) + '</b><span>' + toBn(x.count) + ' জন</span><button class="btn gold sm" data-tl="' + esc(x.file) + '">তালিকায় যোগ করুন</button></div>'; }).join('');
        p.querySelectorAll('[data-tl]').forEach(function (b) { b.onclick = function () { b.disabled = true; api('teacher_load', { file: b.dataset.tl }).then(function (j) { toast(toBn(j.loaded) + ' জন শিক্ষক যোগ হয়েছে'); S.teachers = null; loadTb(); }, function () { b.disabled = false; }); }; });
      }).catch(function () { });
    })();
    loadRegPanel();
    var xList = function () { var c = document.getElementById('xcls').value; return S.students.filter(function (s) { return !c || s['class'] === c; }).sort(function (a, b) { return classOrder(a['class']) - classOrder(b['class']) || (a.class_serial || 0) - (b.class_serial || 0); }); };
    document.getElementById('xall').onclick = function () { exportExcel(xList()); };
    document.getElementById('xzip').onclick = function () { var L = xList().filter(function (s) { return s.photo; }); if (!L.length) return toast('এই শ্রেণিতে কারো ছবি নেই'); downloadPhotos(L); };
    document.getElementById('xf').onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      Promise.all([f.arrayBuffer(), needXlsx()]).then(function (res) {
        var buf = res[0], rows;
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
    ['quote1', 'পেছনের উক্তি (১ম লাইন)'], ['quote2', 'পেছনের উক্তি (২য় লাইন)'], ['quote_src', 'হাদিসের সূত্র'], ['pad_name_en', 'প্যাড: ইংরেজি নাম'], ['pad_estd', 'প্যাড: স্থাপিত'], ['pad_address', 'প্যাড: ঠিকানা লাইন'], ['pad_contact', 'প্যাড: ইমেইল ও মোবাইল'], ['pad_sign_place', 'প্রত্যয়নে স্বাক্ষরের নিচে ঠিকানা'], ['cert_body', 'প্রত্যয়নপত্রের লেখা ({নাম}, {পিতা}, {মাতা}, {গ্রাম}, {ওয়ার্ড}, {ডাকঘর}, {উপজেলা}, {জেলা}, {শ্রেণি}, {রোল}, {সে}, {তার})'], ['cert_wish', 'প্রত্যয়নের শেষ লাইন'], ['test_body', 'প্রশংসাপত্রের লেখা (আরও: {জন্মতারিখ}, {শিক্ষাবর্ষ}, {ছাত্রছাত্রী}, {তাকে})'], ['tc_body', 'ছাড়পত্রের (TC) লেখা'], ['pass_mark', 'পাস নম্বর (%)'], ['fee_monthly', 'মাসিক বেতন (যেমন *=300; ৯ম=400; ১০ম=400)'], ['cert_memo_tpl', 'স্মারক নম্বরের ধরন ({বছর}, {শ্রেণি}, {n} = ক্রমিক)'], ['phone', 'ফোন'], ['email', 'ইমেইল'], ['web', 'ওয়েবসাইট'],
    ['notice1', 'নোটিশ (১ম লাইন)'], ['notice2', 'নোটিশ (২য় লাইন)'], ['principal', 'স্বাক্ষরের নিচে পদবি'], ['default_session', 'ডিফল্ট শিক্ষাবর্ষ'], ['qr_text', 'QR কোড: খালি রাখলে মাদ্রাসার নাম, ঠিকানা, ফোন, ইমেইল, ওয়েব দিয়ে কন্টাক্ট কার্ড হবে; চাইলে অন্য লেখা/লিংক দিন']
  ];







  /* ---------- SMS ---------- */
  function smsFill(tpl, s, extra) {
    var map = Object.assign({ 'নাম': s.name_bn || '', 'শ্রেণি': s['class'] || '', 'রোল': s.roll ? toBn(s.roll) : '', 'আইডি': s.student_id || '', 'তারিখ': bnDate(new Date()) }, extra || {});
    return String(tpl || '').replace(/\{([^}]+)\}/g, function (m, k) { return map[k] != null ? map[k] : m; });
  }
  function smsParts(t) { var uni = /[^\x00-\x7F]/.test(t), n = t.length; return uni ? (n <= 70 ? 1 : Math.ceil(n / 67)) : (n <= 160 ? 1 : Math.ceil(n / 153)); }
  function openSms(list, tpl, extra) {
    if (!list.length) return toast('কাউকে পাওয়া যায়নি');
    var valid = list.filter(function (s) { return /^(?:\+?88)?01[3-9]\d{8}$/.test(toEn(s.mobile || '').replace(/[\s-]/g, '')); });
    var bg = modal('<h2>অভিভাবককে SMS (' + toBn(valid.length) + ' জন)</h2>' +
      (valid.length < list.length ? '<div class="warnbox">' + toBn(list.length - valid.length) + ' জনের মোবাইল নম্বর নেই বা ঠিক নয়, তাদের পাঠানো যাবে না।</div>' : '') +
      (S.settings.sms_url ? '' : '<div class="warnbox">SMS গেটওয়ে এখনো সেট করা নেই, তাই এখন শুধু টেস্ট হবে (আসলে পাঠানো হবে না)। সিস্টেম → SMS থেকে সেট করুন।</div>') +
      '<div class="form"><label class="full">মেসেজ <small style="color:var(--mut)">({নাম}, {শ্রেণি}, {রোল}, {আইডি}, {তারিখ}' + (extra && extra['মাস'] ? ', {মাস}' : '') + ' নিজে থেকে বসবে)</small><textarea id="smt" rows="4">' + esc(tpl || '') + '</textarea></label></div>' +
      '<div class="sms-prev"><b>নমুনা:</b> <span id="smp"></span><div id="smc" class="help"></div></div>' +
      '<div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn pri" data-x="go">পাঠান</button></div>');
    var t = bg.querySelector('#smt');
    function pv() { var x = smsFill(t.value, valid[0] || list[0], extra); bg.querySelector('#smp').textContent = x; var p = smsParts(x); bg.querySelector('#smc').textContent = toBn(x.length) + ' অক্ষর · প্রতি জনে ' + toBn(p) + 'টি SMS · মোট প্রায় ' + toBn(p * valid.length) + 'টি'; }
    t.oninput = pv; pv();
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    bg.querySelector('[data-x=go]').onclick = function () {
      if (!t.value.trim() || !valid.length) return toast('মেসেজ লিখুন');
      var b = this; b.disabled = true; toast('পাঠানো হচ্ছে…', 3000);
      api('sms_send', { items: valid.map(function (s) { return { number: s.mobile, name: s.name_bn, message: smsFill(t.value, s, extra) }; }) }).then(function (j) {
        bg.remove(); toast(j.test ? '⚠ SMS পাঠানো হয়নি: SMS গেটওয়ে সেট করা নেই (সিস্টেম > SMS)' : toBn(j.ok) + 'টি সফল' + (j.fail ? ', ' + toBn(j.fail) + 'টি ব্যর্থ' : ' ✔'), 6000);
      }).catch(function () { b.disabled = false; });
    };
  }
  function sysClone(el) {
    el.innerHTML = '<div class="panel"><h3>অন্য প্রতিষ্ঠানের জন্য আলাদা সফটওয়্যার</h3><p class="help">আপনার প্রিন্টের ব্যবসার জন্য: অন্য কোনো স্কুল বা মাদ্রাসার কার্ড, রেজাল্ট বা ফি-এর কাজ করতে এখান থেকে একই সফটওয়্যারের একটা আলাদা কপি তৈরি করুন। নতুন কপির ডেটাবেস, ছবি, ইউজার, সেটিংস সবকিছু সম্পূর্ণ আলাদা থাকবে, এই মাদ্রাসার কোনো তথ্য সেখানে যাবে না।</p>' +
      '<div class="form"><label>প্রতিষ্ঠানের নাম (বাংলায়)<input id="cnm" placeholder="যেমন আহাম্মদপুর উচ্চ বিদ্যালয়"></label><label>ফোল্ডারের নাম (ইংরেজি, ছোট অক্ষর)<input id="csl" placeholder="যেমন ahmadpur_school" autocapitalize="off"></label></div>' +
      '<div class="foot"><button class="btn pri" id="cgo">＋ নতুন কপি তৈরি করুন</button></div><div id="cres"></div></div>';
    el.querySelector('#cgo').onclick = function () {
      var b = this; b.disabled = true;
      api('clone_site', { slug: el.querySelector('#csl').value.trim(), title: el.querySelector('#cnm').value.trim() }).then(function (j) {
        var url = new URL(j.url, location.href).href;
        el.querySelector('#cres').innerHTML = '<div class="sms-prev"><b>তৈরি হয়েছে ✔</b><br>ঠিকানা: <a href="' + esc(url) + '" target="_blank">' + esc(url) + '</a><br>লগইন: ইউজারনেম <b>admin</b>, পাসওয়ার্ড <b>admin123</b> (প্রথমেই বদলে নিন)। এরপর সেটিংস থেকে নাম, ঠিকানা, লোগো, স্বাক্ষর দিন আর এক্সেল থেকে শিক্ষার্থী ইমপোর্ট করুন।</div>';
        b.disabled = false;
      }).catch(function () { b.disabled = false; });
    };
  }
  function sysSms(el) {
    el.innerHTML = '<div class="panel"><h3>SMS গেটওয়ে</h3><p class="help">বাংলাদেশের যেকোনো SMS কোম্পানির (যেমন BulkSMSBD, SSL Wireless, Alpha SMS) API লিংক এখানে দিন। লিংকে নম্বরের জায়গায় <b>{number}</b> আর মেসেজের জায়গায় <b>{message}</b> লিখুন। কোম্পানি থেকে API key আর Sender ID পাবেন।<br>উদাহরণ: <code>https://bulksmsbd.net/api/smsapi?api_key=আপনার_KEY&amp;type=text&amp;number={number}&amp;senderid=আপনার_ID&amp;message={message}</code></p>' +
      '<div class="form"><label class="full">API লিংক<input id="surl" value="' + esc(S.settings.sms_url || '') + '" placeholder="https://...{number}...{message}"></label>' +
      '<label class="full">অনুপস্থিতির মেসেজ<textarea id="sabs" rows="2">' + esc(S.settings.sms_absent || '') + '</textarea></label><label class="full">বকেয়ার মেসেজ<textarea id="sdue" rows="2">' + esc(S.settings.sms_due || '') + '</textarea></label></div>' +
      '<div class="foot"><input id="stn" placeholder="টেস্ট নম্বর 01XXXXXXXXX" style="padding:8px 10px;border:1.5px solid var(--line);border-radius:10px;font:inherit;margin-right:auto"><button class="btn" id="stest">টেস্ট SMS পাঠান</button><button class="btn pri" id="ssave">✔ সেভ করুন</button></div></div>' +
      '<div class="panel"><h3>পাঠানো SMS</h3><div id="slog"><p class="help">লোড হচ্ছে…</p></div></div>';
    el.querySelector('#ssave').onclick = function () { api('settings', { sms_url: el.querySelector('#surl').value.trim(), sms_absent: el.querySelector('#sabs').value, sms_due: el.querySelector('#sdue').value }).then(function (j) { S.settings = j.settings; toast('সেভ হয়েছে ✔'); }); };
    el.querySelector('#stest').onclick = function () {
      var n = el.querySelector('#stn').value.trim(); if (!n) return toast('টেস্ট নম্বর লিখুন');
      api('sms_send', { items: [{ number: n, name: 'টেস্ট', message: 'CMAM টেস্ট SMS ✔' }] }).then(function (j) { toast(j.test ? 'গেটওয়ে সেট করা নেই (আগে সেভ করুন)' : j.ok ? 'পাঠানো হয়েছে ✔' : 'ব্যর্থ, নিচের লগ দেখুন', 4000); sysSms(el); });
    };
    api('sms_log&limit=200').then(function (j) {
      var ST = { sent: 'পাঠানো', failed: 'ব্যর্থ', test: 'টেস্ট', invalid: 'ভুল নম্বর' };
      el.querySelector('#slog').innerHTML = j.items.length ? '<div style="max-height:50vh;overflow:auto"><table class="reg"><thead><tr><th>সময়</th><th>নম্বর</th><th>নাম</th><th>মেসেজ</th><th>অবস্থা</th></tr></thead><tbody>' +
        j.items.map(function (r) { return '<tr><td style="white-space:nowrap">' + fmtAt(r.at) + '</td><td>' + esc(r.number) + '</td><td>' + esc(r.name || '') + '</td><td style="font-size:13px">' + esc(r.message) + '</td><td title="' + esc(r.response || '') + '"><span class="tag ' + (r.status === 'sent' ? 'act-add' : r.status === 'test' ? 'act-login' : 'act-delete') + '">' + (ST[r.status] || r.status) + '</span></td></tr>'; }).join('') + '</tbody></table></div>' : '<p class="help">এখনো কোনো SMS পাঠানো হয়নি।</p>';
    });
  }

  /* ---------- teachers ---------- */
  function staffCfg() {
    var c = cardCfg(), st = S.settings;
    ['name1', 'name2', 'address', 'slogan', 'notice1', 'notice2', 'quote1', 'quote2', 'quote_src', 'principal'].forEach(function (k) { if (st[k + '_en']) c[k] = st[k + '_en']; });
    c.staff_en = 1;
    return c;
  }
  function teacherCard(t) {
    var staff = t.staff_type === 'কর্মচারী';
    var subj = t.subject_en || (/^[\x00-\x7F]*$/.test(t.subject || '') ? t.subject : '');
    var mid = subj ? ['book', 'Subject', subj] : (t.blood_group ? ['book', 'Blood Group', t.blood_group] : null);
    var idx = t.mpo_index || t.staff_id || '';
    return { staff: true, en: true, name: t.name_en || t.name_bn || '', designation: t.designation_en || t.designation || '', id: idx, photo: photoUrl(t), pos: t.photo_pos || '',
      title: staff ? 'STAFF ID CARD' : 'TEACHER ID CARD',
      rows: [['user', 'Designation', t.designation_en || t.designation || ''], ['id', 'Index No', idx], mid, ['phone', 'Mobile', toEn(t.mobile || '')]].filter(Boolean).slice(0, 4) };
  }
  teacherCard.cfg = staffCfg;
  var TFIELDS = [['name_bn', 'নাম (বাংলা) *'], ['name_en', 'Name (English)'], ['staff_type', 'শিক্ষক / কর্মচারী'], ['web_show', 'ওয়েবসাইটে দেখাবে'], ['designation', 'পদবি (যেমন সহকারী শিক্ষক)'], ['designation_en', 'Designation (English, কার্ডে)'], ['subject', 'বিষয়'], ['subject_en', 'Subject (English, কার্ডে)'], ['dob', 'জন্ম তারিখ'], ['mpo_index', 'MPO ইনডেক্স নং (কার্ডে)'], ['mobile', 'মোবাইল'], ['email', 'ইমেইল'], ['blood_group', 'রক্তের গ্রুপ'], ['joining_date', 'যোগদানের তারিখ'], ['nid', 'জাতীয় পরিচয়পত্র নং'], ['staff_id', 'শিক্ষক আইডি (খালি রাখলে নিজে থেকে)'], ['sort_order', 'তালিকায় ক্রম (১, ২, ৩…)'], ['address', 'ঠিকানা']];
  function renderTeachers() {
    var m = document.getElementById('main');
    document.getElementById('pacts').innerHTML = '<button class="btn pri" id="tadd">' + ic('plus') + 'নতুন শিক্ষক</button>';
    m.innerHTML = '<div class="panel"><p class="help">লোড হচ্ছে…</p></div>';
    Promise.all([api('teacher_list'), api('teacher_batches').catch(function () { return { batches: [] }; })]).then(function (rr) {
      var j = rr[0], tb = (rr[1].batches || []).filter(function (x) { return x.loaded < x.count; });
      S.teachers = j.items;
      m.innerHTML = (tb.length ? '<p class="help t-mpo">শিক্ষকদের MPO তালিকা যোগ করা বাকি আছে: “ইমপোর্ট ও এক্সপোর্ট” পাতা থেকে যোগ করুন।</p>' : '') + '<div class="panel">' + (j.items.length ? '<table class="reg"><thead><tr><th></th><th>আইডি</th><th>নাম</th><th>পদবি</th><th>বিষয়</th><th>মোবাইল</th><th></th></tr></thead><tbody>' +
        j.items.map(function (t) { return '<tr><td style="width:46px">' + (t.photo ? '<img src="' + photoUrl(t) + '" class="att-ph">' : '') + '</td><td>' + esc(t.staff_id || '') + '</td><td><b>' + esc(t.name_bn) + '</b><div style="font-size:12px;color:var(--mut)">' + esc(t.name_en || '') + '</div></td><td>' + esc(t.designation || '') + '</td><td>' + esc(t.subject || '') + '</td><td>' + esc(t.mobile || '') + '</td><td style="text-align:right;white-space:nowrap"><button class="btn sm" data-te="' + t.id + '">✏️ এডিট</button></td></tr>'; }).join('') +
        '</tbody></table>' : '<p class="help">এখনো কোনো শিক্ষক যোগ করা হয়নি। উপরের “নতুন শিক্ষক” বাটন চাপুন।</p>') + '</div>';
      m.querySelectorAll('[data-te]').forEach(function (b) { b.onclick = function () { openTeacher(S.teachers.find(function (t) { return t.id == b.dataset.te; })); }; });
    });
    document.getElementById('tadd').onclick = function () { openTeacher(null); };
  }
  function openTeacher(t) {
    var isNew = !t; t = t || {};
    var f = '<div class="form">' + TFIELDS.map(function (fd) { if (fd[0] === 'web_show') return '<label>' + fd[1] + '<select name="web_show"><option value="">হ্যাঁ</option><option value="0"' + (String(t.web_show) === '0' ? ' selected' : '') + '>না</option></select></label>'; if (fd[0] === 'staff_type') return '<label>' + fd[1] + '<select name="staff_type">' + ['শিক্ষক', 'কর্মচারী'].map(function (o) { return '<option' + ((t.staff_type || 'শিক্ষক') === o ? ' selected' : '') + '>' + o + '</option>'; }).join('') + '</select></label>'; return '<label' + (fd[0] === 'address' ? ' class="full"' : '') + '>' + fd[1] + '<input name="' + fd[0] + '" value="' + esc(t[fd[0]] == null ? '' : t[fd[0]]) + '"></label>'; }).join('') + '<input type="hidden" name="photo_pos" value="' + esc(t.photo_pos || '') + '"></div>';
    var bg = modal('<h2>' + (isNew ? 'নতুন শিক্ষক' : 'শিক্ষকের তথ্য: ' + esc(t.name_bn)) + '</h2><div class="edit-grid">' + f +
      '<div><div class="preview-card" id="tpv" title="ছবি ড্র্যাগ করে সরান"></div><div class="pos-bar"><span>✥ কার্ডে ছবি ড্র্যাগ করে সরান</span><label>জুম <input type="range" id="tpzoom" min="0.8" max="1.8" step="0.01"></label><button class="btn sm" id="tpreset" type="button">রিসেট</button></div><div class="photo-box"><img id="tpimg" src="' + (photoUrl(t) || 'data:image/gif;base64,R0lGODlhAQABAAAAACw=') + '"><div><input type="file" id="tpf" accept="image/*" style="display:none"><button class="btn" id="tpb" type="button">📷 ছবি ' + (t.photo ? 'বদলান' : 'দিন') + '</button></div></div></div></div>' +
      '<div class="foot">' + (isNew || !isAdmin() ? '' : '<button class="btn red" data-x="del" style="margin-right:auto">🗑 ডিলিট</button>') + '<button class="btn" data-x="no">বাতিল</button><button class="btn pri" data-x="yes">✔ সেভ করুন</button></div>', true);
    var newPhoto = null;
    function vals() { var o = {}; bg.querySelectorAll('.form input,.form select').forEach(function (i) { o[i.name] = i.value.trim(); }); return o; }
    function pv() { var o = Object.assign({}, t, vals()); var d = teacherCard(o); if (newPhoto) d.photo = newPhoto.url; bg.querySelector('#tpv').innerHTML = CMCard.front(d, staffCfg()); CMCard.fitTexts(bg.querySelector('#tpv')); }
    bg.querySelector('.form').addEventListener('input', pv); bg.querySelector('.form').addEventListener('change', pv); document.fonts.ready.then(pv);
    var posIn = bg.querySelector('.form [name=photo_pos]'), zIn = bg.querySelector('#tpzoom'), tpv = bg.querySelector('#tpv'), drag = null;
    function getPos() { var a = String(posIn.value || '').split(',').map(Number); return [a[0] || 0, a[1] || 0, a[2] > 0 ? a[2] : 1]; }
    function setPos(x, y, z) {
      z = Math.max(0.8, Math.min(1.8, z));
      var lim = 172 * z;
      x = Math.max(-lim / 2, Math.min(lim / 2, x)); y = Math.max(-lim / 2, Math.min(lim / 2, y));
      posIn.value = (x === 0 && y === 0 && z === 1) ? '' : [Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(z * 100) / 100].join(',');
      zIn.value = z;
    }
    zIn.value = getPos()[2];
    function unit() { var sv = tpv.querySelector('svg'); return sv ? 540 / sv.getBoundingClientRect().width : 1; }
    tpv.addEventListener('pointerdown', function (e) {
      if (!e.target.closest('[data-photo]')) return;
      e.preventDefault(); tpv.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, p: getPos(), u: unit() };
    });
    tpv.addEventListener('pointermove', function (e) { if (!drag) return; setPos(drag.p[0] + (e.clientX - drag.x) * drag.u, drag.p[1] + (e.clientY - drag.y) * drag.u, drag.p[2]); pv(); });
    tpv.addEventListener('pointerup', function () { drag = null; });
    tpv.addEventListener('wheel', function (e) {
      if (!e.target.closest('[data-photo]')) return;
      e.preventDefault(); var p = getPos(); setPos(p[0], p[1], p[2] * (e.deltaY < 0 ? 1.04 : 1 / 1.04)); pv();
    }, { passive: false });
    zIn.oninput = function () { var p = getPos(); setPos(p[0], p[1], +zIn.value); pv(); };
    bg.querySelector('#tpreset').onclick = function () { setPos(0, 0, 1); pv(); };
    var pf = bg.querySelector('#tpf');
    bg.querySelector('#tpb').onclick = function () { pf.click(); };
    pf.onchange = function () { if (!pf.files[0]) return; newPhoto = { file: pf.files[0], url: URL.createObjectURL(pf.files[0]) }; bg.querySelector('#tpimg').src = newPhoto.url; setPos(0, 0, 1); pv(); };
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    var del = bg.querySelector('[data-x=del]');
    if (del) del.onclick = function () { api('teacher_delete', { id: t.id }).then(function () { bg.remove(); toast('ট্র্যাশে গেছে'); renderTeachers(); }); };
    bg.querySelector('[data-x=yes]').onclick = function () {
      var o = vals(); if (!o.name_bn) return toast('নাম লিখুন');
      if (!isNew) o.id = t.id;
      api('teacher_save', o).then(function (j) {
        if (!newPhoto) return j;
        var fd = new FormData(); fd.append('id', j.item.id); fd.append('file', newPhoto.file);
        return api('teacher_photo', fd).then(function (k) { return o.photo_pos ? api('teacher_save', Object.assign({}, o, { id: j.item.id })) : k; });
      }).then(function () { bg.remove(); toast('সেভ হয়েছে ✔'); renderTeachers(); }).catch(function () { });
    };
  }

  /* ---------- fees ---------- */
  var BN_MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
  function monthBn(ym) { return ym ? BN_MONTHS[+ym.slice(5, 7) - 1] + ' ' + toBn(ym.slice(0, 4)) : ''; }
  function monthlyFee(cls) {
    var def = 0, hit = null;
    String(S.settings.fee_monthly || '').split(/[;\n]/).forEach(function (p) { var kv = p.split('='); if (kv.length < 2) return; var k = kv[0].trim(), v = +toEn(kv[1].trim()) || 0; if (k === '*') def = v; else if (k === cls) hit = v; });
    return hit != null ? hit : def;
  }
  function sessionYear() { return +((toEn(S.settings.default_session || '').match(/\d{4}/) || [new Date().getFullYear()])[0]); }
  function taka(n) { return '৳' + toBn((+n).toLocaleString('en-IN', { maximumFractionDigits: 2 })); }
  function renderFees() {
    var m = document.getElementById('main');
    S.feeTab = S.feeTab || 'collect';
    m.innerHTML = '<div class="stats sys-tabs">' + [['collect', 'টাকা নিন'], ['report', 'আদায়ের হিসাব'], ['due', 'বকেয়া তালিকা']].map(function (t) { return '<button class="stat' + (S.feeTab === t[0] ? ' on' : '') + '" data-ft="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><div id="feeb"></div>';
    m.querySelectorAll('[data-ft]').forEach(function (b) { b.onclick = function () { S.feeTab = b.dataset.ft; renderFees(); }; });
    ({ collect: feeCollect, report: feeReport, due: feeDue })[S.feeTab](document.getElementById('feeb'));
  }
  function feeCollect(el) {
    el.innerHTML = '<div class="fee-grid"><div class="panel"><div class="bar" style="margin:0"><div class="search">' + ic('search') + '<input type="search" id="fq" placeholder="আইডি স্ক্যান করুন বা নাম/রোল লিখুন" style="padding-right:14px" autocomplete="off"></div></div><div id="fsug" class="fsug"></div><div id="fstu"><p class="help" style="margin-top:14px">শিক্ষার্থী বাছাই করলে মাসিক বেতনের হিসাব দেখাবে।</p></div></div><div class="panel" id="fhist"><h3>লেনদেন</h3><p class="help">—</p></div></div>';
    var q = el.querySelector('#fq'); q.focus();
    function pick(s) { el.querySelector('#fsug').innerHTML = ''; q.value = ''; S.feeStu = s.id; showStudent(s); }
    q.oninput = function () {
      var v = q.value.trim().toLowerCase(), ve = toEn(v);
      if (v.length < 2) { el.querySelector('#fsug').innerHTML = ''; return; }
      var L = S.students.filter(function (s) { return (s.student_id || '') === ve || [s.name_bn, s.name_en, s.student_id].join(' ').toLowerCase().indexOf(v) >= 0; }).slice(0, 8);
      el.querySelector('#fsug').innerHTML = L.map(function (s) { return '<button data-pk="' + s.id + '">' + (s.photo ? '<img src="' + photoUrl(s) + '">' : '<span class="ph"></span>') + '<b>' + esc(s.name_bn) + '</b><small>' + esc(s.student_id || '') + ' · ' + esc(s['class'] || '') + (s.roll ? ' · রোল ' + esc(s.roll) : '') + '</small></button>'; }).join('');
      el.querySelectorAll('[data-pk]').forEach(function (b) { b.onclick = function () { pick(S.students.find(function (s) { return s.id == b.dataset.pk; })); }; });
    };
    q.onkeydown = function (e) { if (e.key !== 'Enter') return; var v = toEn(q.value.trim()), s = S.students.find(function (x) { return x.student_id === v; }); if (s) pick(s); else { var f = el.querySelector('[data-pk]'); if (f) f.click(); } };
    function showStudent(s) {
      api('fee_student&id=' + s.id).then(function (j) {
        var paid = {}; j.items.forEach(function (p) { if (p.fee_month) paid[p.fee_month] = p; });
        var y = sessionYear(), fee = monthlyFee(s['class']), now = new Date(), curYm = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
        var months = []; for (var i = 1; i <= 12; i++) months.push(y + '-' + String(i).padStart(2, '0'));
        var sel = {};
        months.forEach(function (mm) { if (!paid[mm] && mm <= curYm) sel[mm] = true; });
        var heads = String(S.settings.fee_heads || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
        el.querySelector('#fstu').innerHTML = '<div class="fee-stu">' + (s.photo ? '<img src="' + photoUrl(s) + '">' : '') + '<div><b>' + esc(s.name_bn) + '</b><span>' + esc(s.student_id || '') + ' · ' + esc(s['class'] || '') + (s.roll ? ' · রোল ' + esc(toBn(s.roll)) : '') + ' · পিতা: ' + esc(s.father || '—') + '</span></div></div>' +
          '<h3 style="margin-top:14px">মাসিক বেতন (' + toBn(y) + ', প্রতি মাসে ' + taka(fee) + ')</h3><div class="mgrid">' + months.map(function (mm) {
            var p = paid[mm];
            return '<button class="mcell ' + (p ? 'paid' : mm <= curYm ? 'due' : 'fut') + (sel[mm] ? ' sel' : '') + '" data-mm="' + mm + '"' + (p ? ' disabled title="রসিদ ' + p.receipt_no + '"' : '') + '><b>' + BN_MONTHS[+mm.slice(5) - 1] + '</b><small>' + (p ? 'পরিশোধিত' : mm <= curYm ? 'বকেয়া' : 'অগ্রিম') + '</small></button>';
          }).join('') + '</div><p class="help">বকেয়া মাসগুলো নিজে থেকে বাছাই হয়েছে। ক্লিক করে বাদ দিন বা অগ্রিম মাস যোগ করুন।</p>' +
          '<h3>অন্যান্য ফি</h3><div id="oth"></div><button class="btn sm" id="addoth" type="button">＋ আরেকটি ফি</button>' +
          '<div class="fee-pay"><label>তারিখ <input type="date" id="fdate" value="' + todayStr() + '"></label><label style="flex:1">নোট <input id="fnote" placeholder="ঐচ্ছিক"></label><div class="ftot">মোট <b id="ftot"></b></div><button class="btn pri" id="fgo">✔ টাকা নিন ও রসিদ</button></div>';
        var oth = el.querySelector('#oth');
        function addOther() { var d = document.createElement('div'); d.className = 'orow'; d.innerHTML = '<select>' + heads.map(function (h) { return '<option>' + esc(h) + '</option>'; }).join('') + '</select><input type="number" min="0" placeholder="টাকা"><button type="button" class="btn sm">✕</button>'; d.querySelector('button').onclick = function () { d.remove(); total(); }; d.querySelector('input').oninput = total; oth.appendChild(d); }
        function total() {
          var t = Object.keys(sel).filter(function (k) { return sel[k]; }).length * fee;
          oth.querySelectorAll('.orow input').forEach(function (i) { t += +i.value || 0; });
          el.querySelector('#ftot').textContent = taka(t); return t;
        }
        el.querySelector('#addoth').onclick = function () { addOther(); };
        el.querySelectorAll('.mcell:not([disabled])').forEach(function (b) { b.onclick = function () { sel[b.dataset.mm] = !sel[b.dataset.mm]; b.classList.toggle('sel', sel[b.dataset.mm]); total(); }; });
        total();
        el.querySelector('#fgo').onclick = function () {
          var items = Object.keys(sel).filter(function (k) { return sel[k]; }).sort().map(function (mm) { return { head: 'মাসিক বেতন', month: mm, amount: fee }; });
          oth.querySelectorAll('.orow').forEach(function (r) { var a = +r.querySelector('input').value || 0; if (a > 0) items.push({ head: r.querySelector('select').value, month: '', amount: a }); });
          if (!items.length || !total()) return toast('কোন মাস বা ফি নেবেন বাছাই করুন');
          var b = this; b.disabled = true;
          api('fee_pay', { student_db_id: s.id, items: items, date: el.querySelector('#fdate').value, note: el.querySelector('#fnote').value }).then(function (k) {
            toast('রসিদ নং ' + toBn(k.receipt_no) + ' ✔', 3000); printReceipt(k.items); showStudent(s);
          }).catch(function () { b.disabled = false; });
        };
        var byNo = {}; j.items.forEach(function (p) { (byNo[p.receipt_no] = byNo[p.receipt_no] || []).push(p); });
        el.querySelector('#fhist').innerHTML = '<h3>লেনদেন: ' + esc(s.name_bn) + '</h3>' + (Object.keys(byNo).length ? '<table class="reg"><thead><tr><th>রসিদ</th><th>তারিখ</th><th>বিবরণ</th><th>টাকা</th><th></th></tr></thead><tbody>' +
          Object.keys(byNo).sort(function (a, b) { return b - a; }).map(function (no) { var L = byNo[no], t = L.reduce(function (a, p) { return a + +p.amount; }, 0); return '<tr><td>' + toBn(no) + '</td><td>' + toBn(L[0].pay_date) + '</td><td style="font-size:13px">' + L.map(function (p) { return esc(p.head) + (p.fee_month ? ' (' + monthBn(p.fee_month) + ')' : ''); }).join(', ') + '</td><td><b>' + taka(t) + '</b></td><td style="white-space:nowrap"><button class="btn sm" data-rp="' + no + '">🖨</button>' + (isAdmin() ? ' <button class="btn sm" data-vd="' + no + '" title="রসিদ বাতিল">✕</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="help">এখনো কোনো লেনদেন নেই।</p>');
        el.querySelectorAll('[data-rp]').forEach(function (b) { b.onclick = function () { printReceipt(byNo[b.dataset.rp]); }; });
        el.querySelectorAll('[data-vd]').forEach(function (b) {
          b.onclick = function () {
            var bg = modal('<h2>রসিদ ' + toBn(b.dataset.vd) + ' বাতিল করবেন?</h2><p>ভুল এন্ট্রি হলে বাতিল করুন। হিসাব থেকে বাদ যাবে, তবে লগে থাকবে।</p><div class="foot"><button class="btn" data-x="no">না</button><button class="btn pri" style="background:var(--red);border-color:var(--red)" data-x="yes">বাতিল করুন</button></div>');
            bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
            bg.querySelector('[data-x=yes]').onclick = function () { api('fee_void', { no: b.dataset.vd }).then(function () { bg.remove(); showStudent(s); }); };
          };
        });
      });
    }
    if (S.feeStu) { var cur = S.students.find(function (x) { return x.id == S.feeStu; }); if (cur) showStudent(cur); }
  }
  function printReceipt(items) {
    if (!items || !items.length) return;
    var st = S.settings, p0 = items[0], t = items.reduce(function (a, p) { return a + +p.amount; }, 0);
    var logo = st.logo || 'uploads/assets/logo_cmam.png';
    function copy(label) {
      return '<div class="rc"><div class="rc-h"><img src="' + esc(logo) + '"><div><b>' + esc(st.name1 + ' ' + st.name2) + '</b><span>' + esc(st.address || '') + ' · ' + esc(toBn(st.phone || '')) + '</span></div><em>' + label + '</em></div>' +
        '<div class="rc-t">টাকা জমার রসিদ</div><div class="rc-m"><span>রসিদ নং: <b>' + toBn(p0.receipt_no) + '</b></span><span>তারিখ: <b>' + toBn(p0.pay_date.split('-').reverse().join('/')) + '</b></span></div>' +
        '<div class="rc-m"><span>নাম: <b>' + esc(p0.name_bn) + '</b></span><span>আইডি: <b>' + esc(p0.student_id || '') + '</b></span><span>শ্রেণি: <b>' + esc(p0['class'] || '') + '</b></span></div>' +
        '<table><thead><tr><th>ক্রম</th><th>বিবরণ</th><th>টাকা</th></tr></thead><tbody>' + items.map(function (p, i) { return '<tr><td>' + toBn(i + 1) + '</td><td>' + esc(p.head) + (p.fee_month ? ' (' + monthBn(p.fee_month) + ')' : '') + '</td><td class="r">' + toBn((+p.amount).toFixed(0)) + '</td></tr>'; }).join('') +
        '<tr class="tot"><td></td><td>মোট</td><td class="r">' + toBn(t.toFixed(0)) + '</td></tr></tbody></table>' + (p0.note ? '<div class="rc-n">নোট: ' + esc(p0.note) + '</div>' : '') +
        '<div class="rc-s"><span>গ্রহণকারী: ' + esc(p0.username || '') + '</span><span><i></i>হিসাবরক্ষক / অধ্যক্ষ</span></div></div>';
    }
    var css = '@page{size:A4;margin:8mm}body{font-family:SolaimanLipi,"Hind Siliguri",sans-serif;color:#111}.rc{height:136mm;box-sizing:border-box;padding:4mm 6mm;position:relative}.rc+.rc{border-top:.4mm dashed #888}' +
      '.rc-h{display:flex;align-items:center;gap:3mm;border-bottom:.4mm solid #1f7a4d;padding-bottom:2mm}.rc-h img{width:14mm;height:14mm;object-fit:contain}.rc-h b{display:block;font-size:15pt}.rc-h span{font-size:9.5pt}.rc-h em{margin-left:auto;font-style:normal;font-size:9pt;border:.3mm solid #999;padding:.5mm 2mm;border-radius:1mm}' +
      '.rc-t{text-align:center;font-weight:700;font-size:13pt;margin:2.5mm 0}.rc-m{display:flex;gap:8mm;font-size:11pt;margin-bottom:1.5mm}' +
      'table{width:100%;border-collapse:collapse;font-size:11pt;margin-top:2mm}th,td{border:.25mm solid #777;padding:1.3mm 2mm;text-align:left}th{background:#eef3ef}th:first-child{width:12mm}td.r{text-align:right;width:28mm}tr.tot td{font-weight:700}' +
      '.rc-n{font-size:10pt;margin-top:2mm}.rc-s{position:absolute;left:6mm;right:6mm;bottom:5mm;display:flex;justify-content:space-between;align-items:flex-end;font-size:10pt}.rc-s i{display:block;border-top:.3mm solid #444;width:45mm;margin-bottom:1mm}';
    runPrint(css, copy('অফিস কপি') + copy('শিক্ষার্থী কপি'), [logo]);
  }
  function feeReport(el) {
    var from = S.feeFrom || todayStr().slice(0, 8) + '01', to = S.feeTo || todayStr();
    el.innerHTML = '<div class="panel"><div class="opt-row"><label>থেকে <input type="date" id="ff" value="' + from + '"></label><label>পর্যন্ত <input type="date" id="ftt" value="' + to + '"></label><button class="btn" id="fpr">🖨 প্রিন্ট</button></div><div id="fres"><p class="help">লোড হচ্ছে…</p></div></div>';
    var last = '';
    function run() {
      S.feeFrom = el.querySelector('#ff').value; S.feeTo = el.querySelector('#ftt').value;
      api('fee_list&from=' + S.feeFrom + '&to=' + S.feeTo).then(function (j) {
        var ok = j.items.filter(function (p) { return p.void != 1; }), byHead = {}, tot = 0;
        ok.forEach(function (p) { byHead[p.head] = (byHead[p.head] || 0) + +p.amount; tot += +p.amount; });
        last = '<div class="fsum">' + Object.keys(byHead).map(function (h) { return '<div><span>' + esc(h) + '</span><b>' + taka(byHead[h]) + '</b></div>'; }).join('') + '<div class="all"><span>মোট আদায়</span><b>' + taka(tot) + '</b></div></div>' +
          '<table class="reg"><thead><tr><th>রসিদ</th><th>তারিখ</th><th>শিক্ষার্থী</th><th>শ্রেণি</th><th>বিবরণ</th><th>টাকা</th><th>গ্রহণকারী</th></tr></thead><tbody>' +
          j.items.map(function (p) { return '<tr' + (p.void == 1 ? ' class="void"' : '') + '><td>' + toBn(p.receipt_no) + '</td><td>' + toBn(p.pay_date) + '</td><td>' + esc(p.name_bn) + ' <small>' + esc(p.student_id || '') + '</small></td><td>' + esc(p['class'] || '') + '</td><td>' + esc(p.head) + (p.fee_month ? ' (' + monthBn(p.fee_month) + ')' : '') + (p.void == 1 ? ' — বাতিল' : '') + '</td><td>' + taka(p.amount) + '</td><td>' + esc(p.username || '') + '</td></tr>'; }).join('') + '</tbody></table>';
        el.querySelector('#fres').innerHTML = j.items.length ? last : '<p class="help">এই সময়ে কোনো আদায় নেই।</p>';
      });
    }
    el.querySelector('#ff').onchange = run; el.querySelector('#ftt').onchange = run;
    el.querySelector('#fpr').onclick = function () { runPrint('@page{size:A4;margin:10mm}body{font-family:SolaimanLipi,"Hind Siliguri",sans-serif}h2{text-align:center;font-size:14pt}.fsum{display:flex;flex-wrap:wrap;gap:4mm;margin-bottom:4mm}.fsum div{border:.3mm solid #999;padding:2mm 3mm}.fsum span{display:block;font-size:9pt}table{width:100%;border-collapse:collapse;font-size:9.5pt}th,td{border:.25mm solid #888;padding:1mm 1.5mm;text-align:left}.void{color:#999;text-decoration:line-through}', '<h2>' + esc(S.settings.name1 + ' ' + S.settings.name2) + '<br><small>আদায়ের হিসাব: ' + toBn(S.feeFrom) + ' থেকে ' + toBn(S.feeTo) + '</small></h2>' + last, []); };
    run();
  }
  function feeDue(el) {
    var now = new Date(), ym = S.dueYm || now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
    var cls = S.dueCls || '';
    el.innerHTML = '<div class="panel"><div class="opt-row"><label>মাস <input type="month" id="dym" value="' + ym + '"></label><label>শ্রেণি <select id="dcl"><option value="">সব শ্রেণি</option>' + classList().map(function (c) { return '<option' + (c === cls ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label><button class="btn" id="dpr">🖨 প্রিন্ট</button><button class="btn" id="dsms">বকেয়াদের SMS</button></div><div id="dres"></div></div>';
    var last = '', L = [];
    function run() {
      S.dueYm = el.querySelector('#dym').value; S.dueCls = el.querySelector('#dcl').value;
      api('fee_paid_month&month=' + S.dueYm).then(function (j) {
        L = S.students.filter(function (s) { return (!S.dueCls || s['class'] === S.dueCls) && j.ids.indexOf(+s.id) < 0; }).sort(function (a, b) { return classOrder(a['class']) - classOrder(b['class']) || (parseInt(toEn(a.roll)) || 999) - (parseInt(toEn(b.roll)) || 999); });
        var sum = L.reduce(function (a, s) { return a + monthlyFee(s['class']); }, 0);
        last = '<p><b>' + monthBn(S.dueYm) + '</b> মাসের বেতন বাকি: <b>' + toBn(L.length) + ' জন</b>, মোট ' + taka(sum) + '</p><table class="reg"><thead><tr><th>আইডি</th><th>নাম</th><th>শ্রেণি</th><th>রোল</th><th>অভিভাবকের মোবাইল</th><th>টাকা</th></tr></thead><tbody>' +
          L.map(function (s) { return '<tr><td>' + esc(s.student_id || '') + '</td><td>' + esc(s.name_bn) + '</td><td>' + esc(s['class'] || '') + '</td><td>' + esc(toBn(s.roll || '')) + '</td><td>' + esc(s.mobile || '') + '</td><td>' + taka(monthlyFee(s['class'])) + '</td></tr>'; }).join('') + '</tbody></table>';
        el.querySelector('#dres').innerHTML = last;
      });
    }
    el.querySelector('#dym').onchange = run; el.querySelector('#dcl').onchange = run;
    el.querySelector('#dsms').onclick = function () { openSms(L, S.settings.sms_due, { 'মাস': monthBn(S.dueYm) }); };
    el.querySelector('#dpr').onclick = function () { runPrint('@page{size:A4;margin:10mm}body{font-family:SolaimanLipi,"Hind Siliguri",sans-serif}h2{text-align:center;font-size:14pt}table{width:100%;border-collapse:collapse;font-size:10pt}th,td{border:.25mm solid #888;padding:1.2mm 2mm;text-align:left}', '<h2>' + esc(S.settings.name1 + ' ' + S.settings.name2) + '<br><small>বকেয়া তালিকা' + (S.dueCls ? ': ' + esc(S.dueCls) + ' শ্রেণি' : '') + '</small></h2>' + last, []); };
    run();
  }

  /* ---------- results ---------- */
  function subjectsFor(cls) {
    var lines = String(S.settings.subjects || '').split(/\r?\n/), def = [], hit = null;
    lines.forEach(function (l) {
      var i = l.indexOf(':'); if (i < 0) return;
      var k = l.slice(0, i).trim(), list = l.slice(i + 1).split(',').map(function (x) { var p = x.split('='), q = String(p[1] || '100').split('/'); return { name: p[0].trim(), full: +toEn(q[0]) || 100, pass: +toEn(q[1] || '') || 0 }; }).filter(function (x) { return x.name; });
      if (k === '*') def = list; else if (k === cls) hit = list;
    });
    return hit || def;
  }
  /* ---------- subjects and exams: table editor (stored in settings.subjects / settings.exams as text) ---------- */
  function parseSubjectText(txt) {
    var out = {}, order = [];
    String(txt || '').split(/\r?\n/).forEach(function (l) {
      var i = l.indexOf(':'); if (i < 0) return;
      var k = l.slice(0, i).trim(); if (!k) return;
      out[k] = l.slice(i + 1).split(',').map(function (x) {
        var p = x.split('='), q = String(p[1] || '').split('/'), nm = p[0].trim(), m = /\s*\((\d{2,4})\)\s*$/.exec(nm);
        return { name: m ? nm.slice(0, m.index).trim() : nm, code: m ? m[1] : '', full: toEn(q[0] || '100').trim(), pass: toEn(q[1] || '').trim() };
      }).filter(function (x) { return x.name; });
      order.push(k);
    });
    return { map: out, order: order };
  }
  function subjectText(map, order) {
    return order.filter(function (k) { return map[k] && map[k].length; }).map(function (k) {
      return k + ': ' + map[k].map(function (x) { return x.name.replace(/[,:=]/g, ' ').trim() + (x.code ? ' (' + x.code + ')' : '') + '=' + (x.full || 100) + (x.pass ? '/' + x.pass : ''); }).join(', ');
    }).join('\n');
  }
  function subjectEditor(box, startCls) {
    var P = parseSubjectText(S.settings.subjects), map = P.map, order = P.order.slice();
    var exams = String(S.settings.exams || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    var orig = JSON.stringify(map), origEx = exams.slice();
    var tabs = classList().filter(function (k) { return map[k] || k === startCls || S.students.some(function (s) { return s['class'] === k; }); }); tabs.push('*');
    var cur = tabs.indexOf(startCls) >= 0 ? startCls : tabs[0], dirty = false;
    var oldNames = {}; Object.keys(map).forEach(function (k) { map[k].forEach(function (x) { oldNames[k + '|' + x.name] = 1; }); });
    function lbl(k) { return k === '*' ? 'সাধারণ তালিকা' : k; }
    function own(k) { return map[k] && map[k].length; }
    function mark() { dirty = true; box.querySelector('#se-save').disabled = false; box.querySelector('#se-state').textContent = 'সেভ করা হয়নি'; }
    function problems(list) {
      var p = {}, codes = {}, names = {};
      list.forEach(function (x, i) {
        var e = [], f = +x.full, ps = x.pass === '' ? 0 : +x.pass;
        if (!x.name.trim()) e.push('নাম দিন');
        if (names[x.name.trim().toLowerCase()]) e.push('একই নাম দুবার'); names[x.name.trim().toLowerCase()] = 1;
        if (x.code && !/^\d{2,4}$/.test(x.code)) e.push('কোড ২-৪ অঙ্কের');
        if (x.code && codes[x.code]) e.push('একই কোড দুবার'); if (x.code) codes[x.code] = 1;
        if (!(f > 0)) e.push('পূর্ণমান দিন');
        if (x.pass !== '' && !(ps > 0)) e.push('পাসমার্ক সংখ্যা হবে');
        if (ps && f && ps > f) e.push('পাসমার্ক পূর্ণমানের বেশি');
        if (e.length) p[i] = e;
      });
      return p;
    }
    function draw() {
      var list = map[cur] || [], usesDef = cur !== '*' && !own(cur), bad = problems(list);
      box.innerHTML = '<div class="se-head"><h3>বিষয় ও পরীক্ষা</h3><span class="se-state" id="se-state">' + (dirty ? 'সেভ করা হয়নি' : '') + '</span>' +
        '<button class="btn pri" id="se-save"' + (dirty ? '' : ' disabled') + '>✔ সেভ করুন</button></div>' +
        '<div class="se-tabs" role="tablist">' + tabs.map(function (k) { return '<button role="tab" aria-selected="' + (k === cur) + '" class="stat' + (k === cur ? ' on' : '') + '" data-setab="' + esc(k) + '">' + esc(lbl(k)) + ' <b>' + toBn((map[k] || []).length || (k !== '*' ? '—' : 0)) + '</b></button>'; }).join('') + '</div>' +
        (usesDef ? '<div class="se-empty"><p><b>' + esc(cur) + '</b> শ্রেণির আলাদা তালিকা নেই, তাই “সাধারণ তালিকা”র ' + toBn((map['*'] || []).length) + 'টি বিষয় ব্যবহার হচ্ছে।</p>' +
          '<div class="opt-row"><button class="btn" id="se-mk">＋ এই শ্রেণির আলাদা তালিকা বানান</button>' + copyFrom() + '</div></div>' :
          '<p class="help">' + (cur === '*' ? 'যেসব শ্রেণির আলাদা তালিকা নেই, তারা এই তালিকা ব্যবহার করে। ' : '') + 'পাসমার্ক খালি রাখলে সাধারণ নিয়ম (' + toBn(S.settings.pass_mark || 33) + '%) চলবে।</p>' +
          '<table class="se-t"><thead><tr><th>#</th><th>বিষয়ের নাম</th><th>কোড</th><th>পূর্ণমান</th><th>পাসমার্ক</th><th></th></tr></thead><tbody>' +
          list.map(function (x, i) {
            var renamed = !oldNames[cur + '|' + x.name] && x._was;
            return '<tr data-i="' + i + '"' + (bad[i] ? ' class="bad"' : '') + '><td>' + toBn(i + 1) + '</td>' +
              '<td><input data-k="name" value="' + esc(x.name) + '" aria-label="বিষয়ের নাম">' + (bad[i] ? '<small class="se-err">' + esc(bad[i].join(' · ')) + '</small>' : renamed ? '<small class="se-warn">নাম বদলালে এই বিষয়ের আগের মার্ক দেখাবে না</small>' : '') + '</td>' +
              '<td><input data-k="code" value="' + esc(x.code) + '" inputmode="numeric" class="n" aria-label="কোড"></td>' +
              '<td><input data-k="full" value="' + esc(x.full) + '" inputmode="numeric" class="n" aria-label="পূর্ণমান"></td>' +
              '<td><input data-k="pass" value="' + esc(x.pass) + '" inputmode="numeric" class="n" placeholder="—" aria-label="পাসমার্ক"></td>' +
              '<td class="se-acts"><button class="btn sm" data-up="' + i + '" title="উপরে নিন"' + (i ? '' : ' disabled') + '>▲</button><button class="btn sm" data-dn="' + i + '" title="নিচে নিন"' + (i < list.length - 1 ? '' : ' disabled') + '>▼</button><button class="btn sm" data-rm="' + i + '" title="বিষয়টি মুছুন">✕</button></td></tr>';
          }).join('') + '</tbody></table>' +
          '<div class="opt-row"><button class="btn" id="se-add">＋ বিষয় যোগ করুন</button>' + copyFrom() +
          (cur !== '*' ? '<button class="btn" id="se-def" style="margin-left:auto">সাধারণ তালিকায় ফেরত নিন</button>' : '') + '</div>') +
        '<h4 class="se-h4">পরীক্ষার নাম</h4><div class="se-ex">' + exams.map(function (e, i) {
          return '<span class="se-chip"><input data-ex="' + i + '" value="' + esc(e) + '" size="' + Math.max(8, e.length) + '" aria-label="পরীক্ষার নাম"><button data-exrm="' + i + '" title="তালিকা থেকে সরান" aria-label="সরান">✕</button></span>';
        }).join('') + '<button class="btn sm" id="se-exadd">＋ পরীক্ষা যোগ করুন</button></div>' +
        '<p class="help">পরীক্ষা তালিকা থেকে সরালেও সেই পরীক্ষার দেওয়া মার্ক মুছে যায় না; নাম আবার যোগ করলে ফিরে আসবে।</p>';
      bind();
    }
    function copyFrom() {
      var src = tabs.filter(function (k) { return k !== cur && own(k); });
      return src.length ? '<label class="se-copy">অন্য শ্রেণি থেকে কপি <select id="se-cp"><option value="">বাছুন…</option>' + src.map(function (k) { return '<option value="' + esc(k) + '">' + esc(lbl(k)) + ' (' + toBn(map[k].length) + ')</option>'; }).join('') + '</select></label>' : '';
    }
    function clone(l) { return l.map(function (x) { return { name: x.name, code: x.code, full: x.full, pass: x.pass }; }); }
    function ensure() { if (!order.includes(cur)) order.push(cur); if (!map[cur]) map[cur] = []; }
    function bind() {
      box.querySelectorAll('[data-setab]').forEach(function (b) { b.onclick = function () { cur = b.dataset.setab; draw(); }; });
      var mk = box.querySelector('#se-mk'); if (mk) mk.onclick = function () { ensure(); map[cur] = clone(map['*'] || []); if (!map[cur].length) map[cur].push({ name: '', code: '', full: '100', pass: '' }); mark(); draw(); };
      var cp = box.querySelector('#se-cp'); if (cp) cp.onchange = function () {
        if (!cp.value) return; ensure(); var add = clone(map[cp.value]);
        var have = {}; map[cur].forEach(function (x) { have[x.name.toLowerCase()] = 1; });
        add.forEach(function (x) { if (!have[x.name.toLowerCase()]) map[cur].push(x); });
        toast(lbl(cp.value) + ' থেকে কপি হয়েছে — সেভ করতে ভুলবেন না'); mark(); draw();
      };
      var ad = box.querySelector('#se-add'); if (ad) ad.onclick = function () { ensure(); map[cur].push({ name: '', code: '', full: '100', pass: '' }); mark(); draw(); var ins = box.querySelectorAll('.se-t tbody tr:last-child input'); if (ins[0]) ins[0].focus(); };
      var df = box.querySelector('#se-def'); if (df) df.onclick = function () { map[cur] = []; mark(); draw(); };
      box.querySelectorAll('.se-t input').forEach(function (inp) {
        inp.onchange = function () {
          var i = +inp.closest('tr').dataset.i, x = map[cur][i], k = inp.dataset.k, v = inp.value.trim();
          if (k !== 'name') v = toEn(v).replace(/[^\d]/g, '');
          if (k === 'name' && x.name && !x._was) x._was = x.name;
          x[k] = v; mark(); draw();
        };
      });
      box.querySelectorAll('[data-up]').forEach(function (b) { b.onclick = function () { var i = +b.dataset.up, l = map[cur]; l.splice(i - 1, 0, l.splice(i, 1)[0]); mark(); draw(); }; });
      box.querySelectorAll('[data-dn]').forEach(function (b) { b.onclick = function () { var i = +b.dataset.dn, l = map[cur]; l.splice(i + 1, 0, l.splice(i, 1)[0]); mark(); draw(); }; });
      box.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { map[cur].splice(+b.dataset.rm, 1); mark(); draw(); }; });
      box.querySelectorAll('[data-ex]').forEach(function (inp) { inp.onchange = function () { exams[+inp.dataset.ex] = inp.value.trim(); exams = exams.filter(Boolean); mark(); draw(); }; });
      box.querySelectorAll('[data-exrm]').forEach(function (b) { b.onclick = function () { exams.splice(+b.dataset.exrm, 1); mark(); draw(); }; });
      box.querySelector('#se-exadd').onclick = function () { exams.push('নতুন পরীক্ষা'); mark(); draw(); var l = box.querySelectorAll('[data-ex]'); var x = l[l.length - 1]; x.focus(); x.select(); };
      box.querySelector('#se-save').onclick = save;
    }
    function save() {
      var badCls = Object.keys(map).filter(function (k) { return Object.keys(problems(map[k])).length; });
      if (badCls.length) { cur = badCls[0]; draw(); return toast('⚠ ' + lbl(badCls[0]) + ' শ্রেণির লাল দাগ দেওয়া ঘর ঠিক করুন', 4000); }
      if (!exams.length) return toast('⚠ অন্তত একটি পরীক্ষার নাম দিন', 4000);
      var dupEx = exams.filter(function (e, i) { return exams.indexOf(e) !== i; });
      if (dupEx.length) return toast('⚠ একই পরীক্ষার নাম দুবার: ' + dupEx[0], 4000);
      api('settings', { subjects: subjectText(map, order), exams: exams.join('\n') }).then(function (j) {
        S.settings = j.settings; dirty = false; toast('বিষয় ও পরীক্ষা সেভ হয়েছে ✔'); renderResult();
      });
    }
    draw();
  }
  function gradeOf(pct) {
    if (pct >= 80) return ['A+', 5]; if (pct >= 70) return ['A', 4]; if (pct >= 60) return ['A-', 3.5]; if (pct >= 50) return ['B', 3];
    if (pct >= 40) return ['C', 2]; if (pct >= (+S.settings.pass_mark || 33)) return ['D', 1]; return ['F', 0];
  }
  /* totals, GPA and merit position for every student of a class */
  function computeResults(L, subs, marks) {
    var res = {};
    L.forEach(function (s) {
      var m = marks[s.id] || {}, tot = 0, full = 0, pts = 0, fail = false, any = false, cnt = 0, rows = [];
      subs.forEach(function (sub) {
        var v = m[sub.name], has = v != null && v !== '';
        full += sub.full;
        if (!has) { rows.push({ sub: sub, v: '', g: '', p: '' }); fail = true; return; }
        any = true; cnt++;
        var num = String(v).toUpperCase() === 'AB' ? 0 : +v;
        var g = sub.pass && num < sub.pass ? ['F', 0] : gradeOf(num / sub.full * 100);
        if (g[1] === 0) fail = true;
        tot += num; pts += g[1];
        rows.push({ sub: sub, v: v, g: g[0], p: g[1] });
      });
      var gpa = fail ? 0 : (subs.length ? pts / subs.length : 0);
      res[s.id] = { tot: tot, full: full, gpa: gpa, grade: !any ? '' : fail ? 'F' : gpaLetter(gpa), rows: rows, any: any, complete: cnt === subs.length };
    });
    var ranked = L.filter(function (s) { return res[s.id].any; }).sort(function (a, b) { var x = res[a.id], y = res[b.id]; return (y.gpa - x.gpa) || (y.tot - x.tot); });
    ranked.forEach(function (s, i) { var prev = i && ranked[i - 1]; res[s.id].pos = prev && res[prev.id].gpa === res[s.id].gpa && res[prev.id].tot === res[s.id].tot ? res[prev.id].pos : i + 1; });
    return res;
  }
  function gpaLetter(g) { return g >= 5 ? 'A+' : g >= 4 ? 'A' : g >= 3.5 ? 'A-' : g >= 3 ? 'B' : g >= 2 ? 'C' : g >= 1 ? 'D' : 'F'; }
  function gpaTxt(g) { return toBn(g.toFixed(2)); }
  function examYear() { return (S.examCfg && S.examCfg.year) || (toEn(S.settings.default_session || '').match(/\d{4}/) || [''])[0]; }
  function renderResult() {
    if (!S.examCfg) api('exam_cfg').then(function (j) { S.examCfg = j; }).catch(function () { });
    var m = document.getElementById('main');
    var exams = String(S.settings.exams || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    var classes = classList().filter(function (c) { return S.students.some(function (s) { return s['class'] === c; }); });
    S.rExam = exams.indexOf(S.rExam) >= 0 ? S.rExam : exams[0] || '';
    S.rClass = classes.indexOf(S.rClass) >= 0 ? S.rClass : classes[0] || '';
    var session = S.settings.default_session || '';
    document.getElementById('pacts').innerHTML = '<button class="btn" id="rms">' + ic('print') + 'মার্কশিট প্রিন্ট</button><button class="btn" id="rml">' + ic('sheet') + 'মেধা তালিকা</button>';
    m.innerHTML = '<div class="panel"><div class="opt-row res-pick"><label>পরীক্ষা <select id="rex">' + exams.map(function (e) { return '<option' + (e === S.rExam ? ' selected' : '') + '>' + esc(e) + '</option>'; }).join('') + '</select></label>' +
      '<label>শ্রেণি <select id="rcl2">' + classes.map(function (c) { return '<option' + (c === S.rClass ? ' selected' : '') + '>' + esc(c) + '</option>'; }).join('') + '</select></label><span class="help" style="margin:0">শিক্ষাবর্ষ ' + esc(toBn(session)) + ' · অনুপস্থিত হলে AB লিখুন · Enter চাপলে নিচের ঘরে যাবে</span>' +
      '<span style="margin-left:auto"></span><button class="btn pri" id="rsave" disabled>✔ সেভ করুন</button></div><div id="rgrid"><p class="help">লোড হচ্ছে…</p></div>' +
      (isAdmin() ? '<p class="help" style="margin-top:12px">বিষয় আর পূর্ণমান বদলাতে নিচের “বিষয় ও পরীক্ষা” অংশ দেখুন।</p>' : '') + '</div>' +
      (isAdmin() ? '<div class="panel" id="subed"></div>' : '');
    var marks = {}, dirty = {}, L = [], subs = [];
    function load() {
      L = S.students.filter(function (s) { return s['class'] === S.rClass; }).sort(function (a, b) { return (parseInt(toEn(a.roll)) || 999) - (parseInt(toEn(b.roll)) || 999) || (a.class_serial || 0) - (b.class_serial || 0); });
      subs = subjectsFor(S.rClass);
      dirty = {}; updSave();
      api('marks_get&exam=' + encodeURIComponent(S.rExam) + '&session=' + encodeURIComponent(session) + '&class=' + encodeURIComponent(S.rClass)).then(function (j) { marks = j.marks || {}; draw(); });
    }
    function draw() {
      var res = computeResults(L, subs, marks), pass = +S.settings.pass_mark || 33;
      document.getElementById('rgrid').innerHTML = !subs.length ? '<p class="help">এই শ্রেণির বিষয় দেওয়া নেই।</p>' : '<div class="res-wrap"><table class="reg res-tbl"><thead><tr><th>রোল</th><th class="nm">নাম</th>' +
        subs.map(function (x) { return '<th class="sb" title="' + esc(x.name) + '">' + esc(x.name) + '<small>' + toBn(x.full) + '</small></th>'; }).join('') + '<th>মোট</th><th>GPA</th><th>গ্রেড</th><th>মেধা</th></tr></thead><tbody>' +
        L.map(function (s, ri) {
          var r = res[s.id], mm = marks[s.id] || {};
          return '<tr><td>' + esc(s.roll || '') + '</td><td class="nm"><b>' + esc(s.name_bn) + '</b></td>' + subs.map(function (x, ci) {
            var v = mm[x.name] == null ? '' : mm[x.name], low = v !== '' && (String(v).toUpperCase() === 'AB' || +v / x.full * 100 < pass);
            return '<td><input class="mk' + (low ? ' low' : '') + '" data-s="' + s.id + '" data-sub="' + esc(x.name) + '" data-r="' + ri + '" data-c="' + ci + '" value="' + esc(v) + '" inputmode="numeric"></td>';
          }).join('') + '<td data-tot="' + s.id + '">' + (r.any ? toBn(r.tot) : '') + '</td><td data-gpa="' + s.id + '">' + (r.any ? gpaTxt(r.gpa) : '') + '</td><td data-gr="' + s.id + '" class="gr' + (r.grade === 'F' ? ' f' : '') + '">' + r.grade + '</td><td data-pos="' + s.id + '">' + (r.pos ? toBn(r.pos) : '') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
      document.querySelectorAll('.mk').forEach(function (inp) {
        inp.oninput = function () {
          var sid = inp.dataset.s, sub = inp.dataset.sub, v = inp.value.trim();
          marks[sid] = marks[sid] || {}; marks[sid][sub] = v;
          dirty[sid + '|' + sub] = { student_db_id: +sid, subject: sub, marks: v };
          var full = (subs.find(function (x) { return x.name === sub; }) || {}).full || 100, nv = +toEn(v);
          inp.classList.toggle('low', v !== '' && (v.toUpperCase() === 'AB' || nv / full * 100 < pass));
          inp.classList.toggle('bad', v !== '' && v.toUpperCase() !== 'AB' && (isNaN(nv) || nv > full || nv < 0));
          refreshTotals(); updSave();
        };
        inp.onkeydown = function (e) {
          if (e.key !== 'Enter' && e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
          e.preventDefault();
          var r = +inp.dataset.r + (e.key === 'ArrowUp' ? -1 : 1), n = document.querySelector('.mk[data-r="' + r + '"][data-c="' + inp.dataset.c + '"]');
          if (n) { n.focus(); n.select(); }
        };
      });
    }
    function refreshTotals() {
      var res = computeResults(L, subs, marks);
      L.forEach(function (s) {
        var r = res[s.id];
        document.querySelector('[data-tot="' + s.id + '"]').textContent = r.any ? toBn(r.tot) : '';
        document.querySelector('[data-gpa="' + s.id + '"]').textContent = r.any ? gpaTxt(r.gpa) : '';
        var g = document.querySelector('[data-gr="' + s.id + '"]'); g.textContent = r.grade; g.classList.toggle('f', r.grade === 'F');
        document.querySelector('[data-pos="' + s.id + '"]').textContent = r.pos ? toBn(r.pos) : '';
      });
    }
    function updSave() { var n = Object.keys(dirty).length, b = document.getElementById('rsave'); b.disabled = !n; b.classList.toggle('saved', !n); b.lastChild.nodeValue = n ? ' সেভ করুন (' + toBn(n) + 'টি বদল)' : ' সব সেভ করা আছে'; }
    function save() {
      var rows = Object.keys(dirty).map(function (k) { return dirty[k]; });
      if (!rows.length) return Promise.resolve();
      if (document.querySelector('.mk.bad')) { toast('লাল ঘরের নম্বর ঠিক করুন (পূর্ণমানের বেশি বা ভুল)'); return Promise.reject(); }
      return api('marks_save', { exam: S.rExam, session: session, rows: rows }).then(function () { dirty = {}; updSave(); toast('নম্বর সেভ হয়েছে ✔'); });
    }
    function guard(fn) { if (Object.keys(dirty).length) save().then(fn).catch(function () { }); else fn(); }
    document.getElementById('rsave').onclick = function () { save().catch(function () { }); };
    document.getElementById('rex').onchange = function (e) { var v = e.target.value; guard(function () { S.rExam = v; load(); }); };
    document.getElementById('rcl2').onchange = function (e) { var v = e.target.value; guard(function () { S.rClass = v; load(); }); };
    document.getElementById('rms').onclick = function () { guard(function () { printMarksheets(L, subs, marks, S.rExam, session); }); };
    document.getElementById('rml').onclick = function () { guard(function () { printTabulation(L, subs, marks, S.rExam, session); }); };
    var se = document.getElementById('subed');
    if (se) subjectEditor(se, S.rClass);
    load();
  }
  var MS_CSS = '.ms-page{width:210mm;height:297mm;box-sizing:border-box;padding:12mm 15mm;position:relative;page-break-after:always;font-family:SolaimanLipi,"Hind Siliguri",sans-serif;color:#111;overflow:hidden}' +
    '.ms-title{text-align:center;margin:2mm 0 4mm}.ms-title b{display:inline-block;font-size:18pt;border:.5mm solid #1f7a4d;color:#1f7a4d;padding:1mm 8mm;border-radius:2mm}.ms-title div{font-size:12.5pt;margin-top:2mm}' +
    '.ms-info{display:flex;gap:6mm;align-items:flex-start;margin-bottom:4mm}.ms-info table{flex:1;font-size:12pt;border-collapse:collapse}.ms-info td{padding:1mm 2mm}.ms-info td:first-child{color:#444;width:32mm}' +
    '.ms-photo{width:26mm;height:33mm;border:.3mm solid #555;object-fit:cover}' +
    '.ms-tbl{width:100%;border-collapse:collapse;font-size:12pt}.ms-tbl th,.ms-tbl td{border:.3mm solid #666;padding:1.3mm 2mm;text-align:center}.ms-tbl th{background:#eef3ef}.ms-tbl td.l{text-align:left}.ms-tbl .f{color:#b3261e;font-weight:700}' +
    '.ms-sum{display:flex;justify-content:space-between;margin-top:4mm;font-size:13pt;border:.3mm solid #666;padding:2.5mm 4mm;background:#fafcfa}.ms-sum b{font-size:14pt}' +
    '.ms-scale{margin-top:4mm;font-size:9.5pt;color:#444}.ms-signs{margin-top:8mm;display:flex;align-items:flex-end;justify-content:space-between;font-size:11.5pt;text-align:center}.ms-signs div{width:30%}.ms-signs i{display:block;border-top:.3mm solid #444;margin-bottom:1mm}.ms-signs img{height:13mm;display:block;margin:0 auto -1mm}';
  function printMarksheets(L, subs, marks, exam, session, onlyId) {
    var res = computeResults(L, subs, marks), st = S.settings, list = L.filter(function (s) { return res[s.id].any && (!onlyId || s.id == onlyId); });
    if (!list.length) return toast('এই শ্রেণির কোনো নম্বর দেওয়া নেই');
    var html = list.map(function (s) {
      var r = res[s.id];
      return '<div class="ms-page">' + padHead(st) + '<div class="ms-title"><b>একাডেমিক ট্রান্সক্রিপ্ট</b><div>' + esc(exam) + ' - ' + toBn(examYear()) + '</div></div>' +
        '<div class="ms-info"><table><tr><td>শিক্ষার্থীর নাম</td><td><b>' + esc(s.name_bn) + '</b></td></tr><tr><td>পিতার নাম</td><td>' + esc(s.father || '') + '</td></tr><tr><td>শ্রেণি / শাখা</td><td>' + esc(s['class'] || '') + (s.section ? ' / ' + esc(s.section) : '') + '</td></tr><tr><td>রেজিস্ট্রেশন নং</td><td>' + esc(s.reg_no ? toBn(s.reg_no) : '—') + '</td></tr></table>' +
        (s.photo ? '<img class="ms-photo" src="' + printUrl(s) + '">' : '') + '</div>' +
        '<table class="ms-tbl"><thead><tr><th>ক্রম</th><th>বিষয়</th><th>পূর্ণমান</th><th>প্রাপ্ত নম্বর</th><th>গ্রেড</th><th>গ্রেড পয়েন্ট</th></tr></thead><tbody>' +
        r.rows.map(function (x, i) { var f = x.g === 'F'; return '<tr><td>' + toBn(i + 1) + '</td><td class="l">' + esc(x.sub.name) + '</td><td>' + toBn(x.sub.full) + '</td><td' + (f ? ' class="f"' : '') + '>' + (x.v === '' ? '—' : esc(toBn(x.v))) + '</td><td' + (f ? ' class="f"' : '') + '>' + (x.g || '—') + '</td><td>' + (x.p === '' ? '—' : toBn(x.p.toFixed(2))) + '</td></tr>'; }).join('') +
        '</tbody></table><div class="ms-sum"><span>মোট: <b>' + toBn(r.tot) + '</b> / ' + toBn(r.full) + '</span><span>GPA: <b>' + gpaTxt(r.gpa) + '</b></span><span>গ্রেড: <b' + (r.grade === 'F' ? ' class="f" style="color:#b3261e"' : '') + '>' + r.grade + '</b></span><span>মেধাক্রম: <b>' + (r.pos ? toBn(r.pos) : '—') + '</b> / ' + toBn(Object.keys(res).filter(function (k) { return res[k].any; }).length) + '</span></div>' +
        '<div class="ms-scale">গ্রেডিং: ৮০-১০০ A+ (৫.০০), ৭০-৭৯ A (৪.০০), ৬০-৬৯ A- (৩.৫০), ৫০-৫৯ B (৩.০০), ৪০-৪৯ C (২.০০), ' + toBn(+st.pass_mark || 33) + '-৩৯ D (১.০০), এর কম F (০.০০)। কোনো বিষয়ে F হলে GPA ০.০০।</div>' +
        '<div class="ms-signs"><div><i></i>শ্রেণি শিক্ষক</div><div><i></i>অভিভাবক</div><div>' + (false && st.signature ? /* 20-12: no principal signature on documents */ '<img src="' + esc(st.signature) + '">' : '') + '<i></i>' + esc(st.principal || 'অধ্যক্ষ') + '</div></div></div>';
    }).join('');
    var imgs = []; html.replace(/src="([^"]+)"/g, function (m, u) { imgs.push(u); });
    runPrint('@page{size:210mm 297mm;margin:0}' + CERT_CSS + MS_CSS, html, imgs);
  }
  /* merit list = full tabulation sheet: every student of the class in merit order, marks + grade per subject, A4 landscape */
  function printTabulation(L, subs, marks, exam, session) {
    if (!L.length) return toast('এই শ্রেণিতে কোনো শিক্ষার্থী নেই');
    if (!subs.length) return toast('এই শ্রেণির বিষয় দেওয়া নেই');
    var res = computeResults(L, subs, marks), st = S.settings;
    var list = L.slice().sort(function (a, b) { return (res[a.id].pos || 99999) - (res[b.id].pos || 99999) || (a.class_serial || 0) - (b.class_serial || 0); });
    var sat = list.filter(function (s) { return res[s.id].any; }), pass = sat.filter(function (s) { return res[s.id].grade !== 'F'; }).length;
    var short = function (n) { return String(n).replace(/\s*\(\d{2,4}\)\s*$/, ''); };
    var per = 16, pages = [], np = Math.ceil(list.length / per);
    var head = '<thead><tr><th rowspan="2">মেধা</th><th rowspan="2">রেজি. নং / আইডি</th><th rowspan="2" class="l">শিক্ষার্থীর নাম</th>' +
      subs.map(function (x) { return '<th class="sb">' + esc(short(x.name)) + '<small>' + toBn(x.full) + '</small></th>'; }).join('') +
      '<th rowspan="2">মোট<small>' + toBn(subs.reduce(function (a, x) { return a + x.full; }, 0)) + '</small></th><th rowspan="2">GPA</th><th rowspan="2">গ্রেড</th><th rowspan="2">ফলাফল</th></tr>' +
      '<tr>' + subs.map(function () { return '<th class="ng">নম্বর · গ্রেড</th>'; }).join('') + '</tr></thead>';
    for (var p = 0; p < np; p++) {
      pages.push('<div class="tb-pg"><div class="tb-h"><div><b>' + esc(st.name1 + ' ' + st.name2) + '</b><span>' + esc(st.pad_address || st.address || '') + '</span></div>' +
        '<div class="tb-t"><b>মেধা তালিকা ও ট্যাবুলেশন শিট</b><span>' + esc(exam) + ' - ' + toBn(examYear()) + ' · ' + esc(S.rClass) + ' শ্রেণি' + '</span></div><div class="tb-pn">পাতা ' + toBn(p + 1) + ' / ' + toBn(np) + '</div></div>' +
        '<table>' + head + '<tbody>' + list.slice(p * per, p * per + per).map(function (s, i) {
          var r = res[s.id], f = r.grade === 'F';
          return '<tr><td><b>' + (r.pos ? toBn(r.pos) : '—') + '</b></td><td>' + esc(toBn(s.reg_no || s.student_id || '')) + '</td><td class="l">' + esc(s.name_bn || '') + '</td>' +
            r.rows.map(function (x) { var bad = x.g === 'F'; return '<td' + (bad ? ' class="f"' : '') + '>' + (x.v === '' ? '<span class="na">—</span>' : esc(toBn(x.v)) + '<small>' + x.g + '</small>') + '</td>'; }).join('') +
            '<td><b>' + (r.any ? toBn(r.tot) : '—') + '</b></td><td>' + (r.any ? gpaTxt(r.gpa) : '—') + '</td><td' + (f ? ' class="f"' : '') + '>' + (r.grade || '—') + '</td>' +
            '<td' + (f ? ' class="f"' : '') + '>' + (!r.any ? 'অনুপস্থিত' : f ? 'অকৃতকার্য' : 'উত্তীর্ণ') + '</td></tr>';
        }).join('') + '</tbody></table>' +
        (p === np - 1 ? '<div class="tb-sum">মোট শিক্ষার্থী: <b>' + toBn(list.length) + '</b> · পরীক্ষায় অংশ নিয়েছে: <b>' + toBn(sat.length) + '</b> · উত্তীর্ণ: <b>' + toBn(pass) + '</b> · অকৃতকার্য: <b>' + toBn(sat.length - pass) + '</b>' +
          (sat.length ? ' · পাসের হার: <b>' + toBn((pass / sat.length * 100).toFixed(1)) + '%</b>' : '') + '</div>' : '') +
        '<div class="tb-sg"><div><i></i>শ্রেণি শিক্ষক</div><div><i></i>পরীক্ষা নিয়ন্ত্রক</div><div>' + (false && st.signature ? /* 20-12: no principal signature on documents */ '<img src="' + esc(st.signature) + '">' : '') + '<i></i>' + esc(st.principal || 'অধ্যক্ষ') + '</div></div></div>');
    }
    var css = '@page{size:297mm 210mm;margin:0}.tb-pg{width:297mm;height:210mm;box-sizing:border-box;padding:8mm 9mm;page-break-after:always;font-family:SolaimanLipi,"Hind Siliguri",sans-serif;color:#111;display:flex;flex-direction:column}' +
      '.tb-h{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:.6mm solid #0E3B2C;padding-bottom:1.5mm;margin-bottom:2mm}.tb-h b{display:block;font-size:15pt}.tb-h span{font-size:9pt;color:#444}' +
      '.tb-t{text-align:center}.tb-t b{font-size:13pt;color:#0E3B2C}.tb-t span{display:block}.tb-pn{font-size:9pt;color:#444;min-width:30mm;text-align:right}' +
      'table{width:100%;border-collapse:collapse;font-size:8.6pt;table-layout:fixed}th,td{border:.25mm solid #666;padding:.6mm .5mm;text-align:center;line-height:1.15;overflow:hidden}' +
      'th{background:#eef3ef;font-weight:700}th small,td small{display:block;font-size:7pt;color:#444;font-weight:400}th.sb{font-size:6.8pt;word-break:break-word;hyphens:auto}th.ng{font-size:6.3pt;font-weight:400;color:#555}' +
      'th:nth-child(1){width:7mm}th:nth-child(2){width:20mm}th:nth-child(3){width:38mm}td.l,th.l{text-align:left;white-space:nowrap;text-overflow:ellipsis}' +
      'tbody tr:nth-child(even) td{background:#f7f9f7}.f{color:#b3261e;font-weight:700}.f small{color:#b3261e}.na{color:#999}' +
      '.tb-sum{margin-top:2mm;font-size:10pt}.tb-sg{margin-top:auto;display:flex;justify-content:space-between;align-items:flex-end;font-size:10pt;text-align:center}.tb-sg div{width:55mm}.tb-sg i{display:block;border-top:.3mm solid #444;margin-bottom:.8mm}.tb-sg img{height:11mm;display:block;margin:0 auto -1mm}';
    var html = pages.join(''), imgs = st.signature ? [st.signature] : [];
    runPrint(css, html, imgs);
  }
  function printMerit(L, subs, marks, exam, session) {
    var res = computeResults(L, subs, marks), st = S.settings;
    var list = L.filter(function (s) { return res[s.id].any; }).sort(function (a, b) { return res[a.id].pos - res[b.id].pos; });
    if (!list.length) return toast('এই শ্রেণির কোনো নম্বর দেওয়া নেই');
    var css = '@page{size:A4 landscape;margin:8mm}body{font-family:SolaimanLipi,"Hind Siliguri",sans-serif}.h{text-align:center;margin-bottom:3mm}.h b{display:block;font-size:16pt}.h span{font-size:11pt}' +
      'table{width:100%;border-collapse:collapse;font-size:9.5pt}th,td{border:.25mm solid #777;padding:1.2mm 1mm;text-align:center}th{background:#eee}td.l{text-align:left;white-space:nowrap}.f{color:#b3261e;font-weight:700}';
    var html = '<div class="h"><b>' + esc(st.name1 + ' ' + st.name2) + '</b><span>মেধা তালিকা ও ফলাফল: ' + esc(exam) + ' - ' + toBn(examYear()) + ', ' + esc(S.rClass) + ' শ্রেণি' + '</span></div><table><thead><tr><th>মেধা</th><th>রোল</th><th>নাম</th>' +
      subs.map(function (x) { return '<th>' + esc(x.name) + '</th>'; }).join('') + '<th>মোট</th><th>GPA</th><th>গ্রেড</th></tr></thead><tbody>' +
      list.map(function (s) { var r = res[s.id]; return '<tr><td><b>' + toBn(r.pos) + '</b></td><td>' + esc(toBn(s.roll || '')) + '</td><td class="l">' + esc(s.name_bn) + '</td>' + r.rows.map(function (x) { return '<td' + (x.g === 'F' ? ' class="f"' : '') + '>' + (x.v === '' ? '—' : esc(toBn(x.v))) + '</td>'; }).join('') + '<td><b>' + toBn(r.tot) + '</b></td><td>' + gpaTxt(r.gpa) + '</td><td' + (r.grade === 'F' ? ' class="f"' : '') + '>' + r.grade + '</td></tr>'; }).join('') +
      '</tbody></table><p style="font-size:10pt;margin-top:3mm">পরীক্ষার্থী: ' + toBn(list.length) + ' জন · পাস: ' + toBn(list.filter(function (s) { return res[s.id].grade !== 'F'; }).length) + ' জন · ফেল: ' + toBn(list.filter(function (s) { return res[s.id].grade === 'F'; }).length) + ' জন</p>';
    runPrint(css, html, []);
  }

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
    m.innerHTML = '<div class="att-top"><div class="panel att-scan"><label for="attq">কার্ডের বারকোড স্ক্যান করুন</label><div class="att-in">' + ic('barcode') + '<input id="attq" autocomplete="off" placeholder="স্ক্যানার দিয়ে স্ক্যান করুন বা আইডি লিখে Enter চাপুন"></div><div class="cam-row"><button class="btn sm" id="attcam" type="button">📷 মোবাইল/ক্যামেরা দিয়ে স্ক্যান</button></div><div id="camwrap" class="camwrap" hidden><video id="camv" playsinline muted></video><i class="camline"></i></div><div id="attlast" class="att-last"><p class="help">স্ক্যান করলেই এখানে শিক্ষার্থীর ছবি ও নাম দেখাবে, আর উপস্থিতি জমা হবে।</p></div></div>' +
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
      var all = S.students, np = all.filter(function (s) { return present[s.id]; }).length, started = np > 0, abw = started ? 'অনুপস্থিত' : 'বাকি';
      document.getElementById('attsum').innerHTML = '<div class="att-date">' + bnDate(new Date(S.attDay + 'T00:00:00')) + (S.attDay === todayStr() ? ' (আজ)' : '') + '</div>' +
        (started ? '<div class="att-nums"><div><b>' + toBn(np) + '</b><span>উপস্থিত</span></div><div class="ab"><b>' + toBn(all.length - np) + '</b><span>অনুপস্থিত</span></div><div><b>' + (all.length ? toBn(Math.round(np / all.length * 100)) : '০') + '%</b><span>হার</span></div></div>' : '<div class="att-wait"><b>হাজিরা শুরু হয়নি</b><span>কার্ড স্ক্যান করলে বা নামের পাশে “বাকি” চাপলে হাজিরা শুরু হবে। মোট ' + toBn(all.length) + ' জন।</span></div>');
      var byC = {};
      all.forEach(function (s) { var c = s['class'] || '—'; byC[c] = byC[c] || [0, 0]; byC[c][0]++; if (present[s.id]) byC[c][1]++; });
      document.getElementById('attcls').innerHTML = '<button class="stat' + (!S.attClass ? ' on' : '') + '" data-ac="">সব</button>' + Object.keys(byC).sort(function (a, b) { return classOrder(a) - classOrder(b); }).map(function (c) {
        var v = c === '—' ? '' : c;
        return v ? '<button class="stat' + (S.attClass === v ? ' on' : '') + '" data-ac="' + esc(v) + '">' + esc(c) + ' <b>' + toBn(byC[c][1]) + '/' + toBn(byC[c][0]) + '</b></button>' : '';
      }).join('');
      document.querySelectorAll('[data-ac]').forEach(function (b) { b.onclick = function () { S.attClass = b.dataset.ac; draw(); }; });
      var L = list();
      document.getElementById('atttbl').innerHTML = '<div class="att-bulk"><span>' + esc(S.attClass || 'সব শ্রেণি') + ': ' + toBn(L.filter(function (s) { return present[s.id]; }).length) + ' জন উপস্থিত, ' + toBn(L.filter(function (s) { return !present[s.id]; }).length) + ' জন ' + abw + '</span>' +
        (S.attClass ? '<button class="btn sm" id="allp">✔ সবাইকে উপস্থিত</button><button class="btn sm" id="alla">সবাইকে অনুপস্থিত</button>' : '') + '<button class="btn sm" id="abpr"' + (started ? '' : ' disabled') + '>🖨 অনুপস্থিতদের তালিকা</button><button class="btn sm" id="absms"' + (started ? '' : ' disabled title="হাজিরা শুরু হলে চালু হবে"') + '>অনুপস্থিতদের SMS</button></div>' +
        '<table class="reg att-tbl"><thead><tr><th></th><th>আইডি</th><th>নাম</th><th>শ্রেণি</th><th>রোল</th><th>অবস্থা</th><th>সময়</th></tr></thead><tbody>' +
        L.map(function (s) {
          var p = present[s.id];
          return '<tr class="' + (p ? 'p' : '') + '"><td style="width:44px">' + (s.photo ? '<img src="' + photoUrl(s) + '" class="att-ph" loading="lazy">' : '') + '</td><td>' + esc(s.student_id || '') + '</td><td><b>' + esc(s.name_bn) + '</b></td><td>' + esc(s['class'] || '') + '</td><td>' + esc(s.roll || '') + '</td>' +
            '<td><button class="att-tg' + (p ? ' on' : started ? '' : ' wait') + '" data-tg="' + s.id + '">' + (p ? 'উপস্থিত' : abw) + '</button></td><td style="color:var(--mut);font-size:13px">' + (p ? toBn(String(p.at_time).slice(0, 5)) + (p.method === 'scan' ? ' · স্ক্যান' : '') : '') + '</td></tr>';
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
      document.getElementById('absms').onclick = function () {
        var A = L.filter(function (s) { return !present[s.id]; });
        if (!A.length) return toast('কেউ অনুপস্থিত নেই');
        var cb = modal('<h2>অনুপস্থিতদের SMS</h2><p>' + esc(S.attClass || 'সব শ্রেণি') + ': <b>' + toBn(A.length) + ' জন</b> অনুপস্থিত শিক্ষার্থীর অভিভাবককে SMS যাবে।</p><p class="help">হাজিরা নেওয়া শেষ হলে তবেই পাঠান, না হলে উপস্থিত শিক্ষার্থীর বাড়িতেও “অনুপস্থিত” SMS চলে যাবে।</p><div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn pri" data-x="yes">হাজিরা শেষ, এগিয়ে যান</button></div>');
        cb.querySelector('[data-x=no]').onclick = function () { cb.remove(); };
        cb.querySelector('[data-x=yes]').onclick = function () { cb.remove(); openSms(A, S.settings.sms_absent, { 'তারিখ': bnDate(new Date(S.attDay + 'T00:00:00')) }); };
      };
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
      var raw = q.value.trim(), code = scanId(raw) || (/^\d+$/.test(toEn(raw)) ? toEn(raw) : ''); q.value = '';
      if (code) doScan(code);
    });
    function doScan(code) {
      api('att_mark', { day: S.attDay, code: code, present: true, method: 'scan' }).then(function (j) {
        var s = j.student; present[s.id] = present[s.id] || { at_time: j.time, method: 'scan' };
        beep(!j.already);
        document.getElementById('attlast').innerHTML = '<div class="att-card' + (j.already ? ' again' : '') + '">' + (s.photo ? '<img src="' + photoUrl(s) + '">' : '<div class="att-noph">ছবি নেই</div>') +
          '<div><b>' + esc(s.name_bn) + '</b><span>' + esc(s.student_id) + ' · ' + esc(s['class'] || '') + (s.roll ? ' · রোল ' + esc(s.roll) : '') + '</span><em>' + (j.already ? 'আগেই উপস্থিত (' + toBn(String(j.time).slice(0, 5)) + ')' : '✔ উপস্থিত, ' + toBn(String(j.time).slice(0, 5))) + '</em></div></div>';
        draw();
      }).catch(function () { beep(false); document.getElementById('attlast').innerHTML = '<div class="att-card bad"><div><b>পাওয়া যায়নি</b><span>' + esc(code) + '</span><em>আবার স্ক্যান করুন</em></div></div>'; });
    }
    // phone / webcam scanning (Chrome on Android; needs HTTPS or localhost)
    var stream = null, camTimer = null, lastCode = '', lastAt = 0;
    function stopCam() { if (camTimer) clearInterval(camTimer); camTimer = null; if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; var w = document.getElementById('camwrap'); if (w) w.hidden = true; var b = document.getElementById('attcam'); if (b) b.lastChild.nodeValue = ' মোবাইল/ক্যামেরা দিয়ে স্ক্যান'; }
    document.getElementById('attcam').onclick = function () {
      if (stream) return stopCam();
      if (!window.isSecureContext) return toast('ক্যামেরা চালাতে HTTPS লাগে। এই পিসিতে (localhost) বা হোস্টিংয়ে নেওয়ার পর ফোনে কাজ করবে।', 6000);
      if (!('BarcodeDetector' in window)) return toast('এই ব্রাউজারে ক্যামেরা স্ক্যান নেই। ফোনে Chrome দিয়ে খুলুন, অথবা USB স্ক্যানার ব্যবহার করুন।', 6000);
      var det = new BarcodeDetector({ formats: ['code_128', 'qr_code'] });
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (st) {
        stream = st; var v = document.getElementById('camv'); v.srcObject = st; v.play();
        document.getElementById('camwrap').hidden = false; document.getElementById('attcam').lastChild.nodeValue = ' ক্যামেরা বন্ধ করুন';
        camTimer = setInterval(function () {
          if (v.readyState < 2) return;
          det.detect(v).then(function (r) {
            if (!r.length) return;
            var c = String(r[0].rawValue || '').trim(), now = Date.now();
            if (!/^[0-9A-Za-z]{3,12}$/.test(c) || (c === lastCode && now - lastAt < 4000)) return;
            lastCode = c; lastAt = now; doScan(c);
          }).catch(function () { });
        }, 300);
      }).catch(function () { toast('ক্যামেরা চালু করা যায়নি (অনুমতি দিন)'); });
    };
    var obs = new MutationObserver(function () { if (!document.getElementById('attcam')) { stopCam(); obs.disconnect(); } });
    obs.observe(document.getElementById('app'), { childList: true, subtree: true });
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


  /* ---------- photo fix: crop, rotate, brightness, contrast ---------- */
  function openPhotoFix(s, done) {
    var bg = modal('<h2>✂ ছবি ঠিক করুন: ' + esc(s.name_bn) + '</h2><div class="pfx"><div class="pfx-c"><canvas id="pfc" width="350" height="450"></canvas><p class="help">ছবি টেনে সরান, মাউস হুইল বা স্লাইডারে ছোট-বড় করুন। ফ্রেমের ভেতরের অংশটাই থাকবে (৩৫×৪৫ মাপ)।</p></div>' +
      '<div class="pfx-o"><label>জুম<input type="range" id="pz" min="1" max="3" step="0.01" value="1"></label><label>উজ্জ্বলতা<input type="range" id="pbr" min="-60" max="60" value="0"></label><label>কনট্রাস্ট<input type="range" id="pct" min="-50" max="50" value="0"></label><label>রঙ (স্যাচুরেশন)<input type="range" id="psa" min="-50" max="50" value="0"></label>' +
      '<div class="opt-row"><button class="btn sm" id="prl" type="button">⟲ ঘোরান</button><button class="btn sm" id="prs" type="button">রিসেট</button></div><p class="help">সেভ করলে নতুন ছবিটা কার্ড, পাসপোর্ট প্রিন্ট আর ডাউনলোডে ব্যবহার হবে।</p></div></div>' +
      '<div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn pri" data-x="yes">✔ সেভ করুন</button></div>', true);
    bg.querySelector('.modal').style.width = 'min(760px,100%)';
    var cv = bg.querySelector('#pfc'), cx = cv.getContext('2d'), img = new Image(), st = { z: 1, x: 0, y: 0, r: 0, br: 0, ct: 0, sa: 0 };
    var AR = 45 / 35;
    function dims() { var rw = st.r % 2 ? img.naturalHeight : img.naturalWidth, rh = st.r % 2 ? img.naturalWidth : img.naturalHeight; var base = Math.max(cv.width / rw, cv.height / rh); return { rw: rw, rh: rh, k: base * st.z }; }
    function clamp() { var d = dims(), mx = Math.max(0, (d.rw * d.k - cv.width) / 2), my = Math.max(0, (d.rh * d.k - cv.height) / 2); st.x = Math.max(-mx, Math.min(mx, st.x)); st.y = Math.max(-my, Math.min(my, st.y)); }
    function paint(ctx, W, H, scale) {
      var d = dims(), k = d.k * scale;
      ctx.save(); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
      ctx.filter = 'brightness(' + (100 + st.br) + '%) contrast(' + (100 + st.ct) + '%) saturate(' + (100 + st.sa) + '%)';
      ctx.translate(W / 2 + st.x * scale, H / 2 + st.y * scale); ctx.rotate(st.r * Math.PI / 2);
      ctx.drawImage(img, -img.naturalWidth * k / 2, -img.naturalHeight * k / 2, img.naturalWidth * k, img.naturalHeight * k);
      ctx.restore();
    }
    function draw() { clamp(); paint(cx, cv.width, cv.height, 1); }
    img.onload = draw; img.src = hiresUrl(s);
    var drag = null;
    cv.addEventListener('pointerdown', function (e) { cv.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, sx: st.x, sy: st.y, u: cv.width / cv.getBoundingClientRect().width }; });
    cv.addEventListener('pointermove', function (e) { if (!drag) return; st.x = drag.sx + (e.clientX - drag.x) * drag.u; st.y = drag.sy + (e.clientY - drag.y) * drag.u; draw(); });
    cv.addEventListener('pointerup', function () { drag = null; });
    cv.addEventListener('wheel', function (e) { e.preventDefault(); st.z = Math.max(1, Math.min(3, st.z * (e.deltaY < 0 ? 1.05 : 1 / 1.05))); bg.querySelector('#pz').value = st.z; draw(); }, { passive: false });
    [['#pz', 'z'], ['#pbr', 'br'], ['#pct', 'ct'], ['#psa', 'sa']].forEach(function (p) { bg.querySelector(p[0]).oninput = function (e) { st[p[1]] = +e.target.value; draw(); }; });
    bg.querySelector('#prl').onclick = function () { st.r = (st.r + 3) % 4; st.x = st.y = 0; draw(); };
    bg.querySelector('#prs').onclick = function () { st = { z: 1, x: 0, y: 0, r: 0, br: 0, ct: 0, sa: 0 }; ['#pz', '#pbr', '#pct', '#psa'].forEach(function (q) { bg.querySelector(q).value = q === '#pz' ? 1 : 0; }); draw(); };
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    bg.querySelector('[data-x=yes]').onclick = function () {
      var d = dims(), srcW = cv.width / d.k; // source pixels inside the frame width
      var W = Math.round(Math.max(413, Math.min(900, srcW))), H = Math.round(W * AR);
      var out = document.createElement('canvas'); out.width = W; out.height = H;
      paint(out.getContext('2d'), W, H, W / cv.width);
      var b = this; b.disabled = true;
      out.toBlob(function (blob) {
        var fd = new FormData(); fd.append('id', s.id); fd.append('file', blob, 'fixed.jpg');
        api('photo', fd).then(function (j) { bg.remove(); toast('ছবি সেভ হয়েছে ✔'); done(j.student); }).catch(function () { b.disabled = false; });
      }, 'image/jpeg', 0.95);
    };
  }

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
  function fmtAt(t) { var s = String(t || '').slice(0, 16).replace('T', ' '), m = /^(\d{4})-(\d\d)-(\d\d)(.*)$/.exec(s); return toBn(m ? m[3] + '/' + m[2] + '/' + m[1] + m[4] : s); }
  var BN_MON = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
  /* F2: readable backup name from its time, e.g. "১৯ ডিসেম্বর ২০২৬, সকাল ১০:২২" */
  function bkName(b) {
    var m = /(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d)/.exec(String(b.at || ''));
    if (!m) return b.name;
    var h = +m[4], part = h < 5 ? 'রাত' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকাল' : h < 20 ? 'সন্ধ্যা' : 'রাত';
    return toBn(+m[3]) + ' ' + BN_MON[+m[2] - 1] + ' ' + toBn(m[1]) + ', ' + part + ' ' + toBn((h % 12 || 12) + ':' + m[5]);
  }
  var ACT_BN = { leave: 'বাদ/TC', 'return': 'ফেরত', login: 'লগইন', logout: 'লগআউট', add: 'যোগ', edit: 'এডিট', delete: 'ডিলিট', restore: 'ফেরত', photo: 'ছবি', import: 'ইমপোর্ট', settings: 'সেটিংস', cert: 'প্রত্যয়ন', backup: 'ব্যাকআপ', user: 'ইউজার', password: 'পাসওয়ার্ড', purge: 'স্থায়ী মুছা', login_fail: 'ভুল লগইন', promote: 'প্রমোশন', clone: 'নতুন কপি', sms: 'SMS', fee: 'ফি', marks: 'নম্বর', teacher: 'শিক্ষক' };
  function renderSystem() {
    var m = document.getElementById('main');
    S.sysTab = S.sysTab || 'backup';
    var tabs = [['backup', '🛡 ব্যাকআপ'], ['users', '👤 ইউজার'], ['promote', '🎓 বছর শেষে প্রমোশন'], ['sms', 'SMS'], ['clone', 'অন্য প্রতিষ্ঠান'], ['log', '🕘 কাজের লগ'], ['trash', '🗑 ট্র্যাশ' + (S.trashCount ? ' (' + toBn(S.trashCount) + ')' : '')]];
    m.innerHTML = '<div class="stats sys-tabs">' + tabs.map(function (t) { return '<button class="stat' + (S.sysTab === t[0] ? ' on' : '') + '" data-st="' + t[0] + '">' + t[1] + '</button>'; }).join('') + '</div><div id="sysb"></div>';
    m.querySelectorAll('[data-st]').forEach(function (b) { b.onclick = function () { S.sysTab = b.dataset.st; renderSystem(); }; });
    ({ backup: sysBackup, users: sysUsers, promote: sysPromote, sms: sysSms, clone: sysClone, log: sysLog, trash: sysTrash })[S.sysTab](document.getElementById('sysb'));
  }
  function sysBackup(el) {
    el.innerHTML = '<div class="panel"><p class="help">লোড হচ্ছে…</p></div>';
    api('backup_list').then(function (j) {
      var last = j.items[0];
      el.innerHTML = '<div class="panel"><h3>🛡 ব্যাকআপ</h3><p class="help">প্রতিদিন প্রথমবার সফটওয়্যার খুললেই নিজে থেকে একটা ব্যাকআপ হয় (শেষ ১৪টি রাখা হয়)। এতে সব শিক্ষার্থীর তথ্য, ছবি, সেটিংস, প্রত্যয়ন রেজিস্টার আর ইউজার থাকে।' +
        (S.settings.backup_dir2 ? ' দ্বিতীয় কপি যায়: <b>' + esc(S.settings.backup_dir2) + '</b>' : ' সেটিংস থেকে পেনড্রাইভ বা অন্য ড্রাইভে দ্বিতীয় কপির ফোল্ডার দিতে পারেন।') + '</p>' +
        (j.zip ? '' : '<div class="warnbox">এই পিসির PHP তে zip চালু নেই, তাই ব্যাকআপ হচ্ছে না।</div>') +
        '<div class="sys-stat"><div><b>' + (last ? fmtAt(last.at) : '—') + '</b><span>শেষ ব্যাকআপ</span></div><div><b>' + toBn(j.items.length) + 'টি</b><span>সংরক্ষিত</span></div></div>' +
        '<div class="opt-row"><button class="btn pri" id="bknow">🛡 এখনই ব্যাকআপ নিন</button><label class="btn red" style="cursor:pointer">⬆ ব্যাকআপ ফাইল থেকে রিস্টোর<input type="file" id="bkup" accept=".zip" style="display:none"></label></div>' +
        '<table class="reg"><thead><tr><th>ব্যাকআপ</th><th>ধরন</th><th>সাইজ</th><th></th></tr></thead><tbody>' +
        j.items.map(function (b) {
          var kind = /_auto\./.test(b.name) ? 'অটো' : /_safety\./.test(b.name) ? 'রিস্টোরের আগের অবস্থা' : 'নিজে নেওয়া';
          return '<tr><td><b>' + esc(bkName(b)) + '</b><div class="bk-file">' + esc(b.name) + '</div></td><td>' + kind + '</td><td>' + fmtSize(b.size) + '</td><td style="white-space:nowrap;text-align:right"><a class="btn sm" href="api.php?a=backup_download&name=' + encodeURIComponent(b.name) + '">⬇ ডাউনলোড</a> <button class="btn sm red" data-rs="' + esc(b.name) + '" data-lb="' + esc(bkName(b)) + '">♻ রিস্টোর</button></td></tr>';
        }).join('') + '</tbody></table>' + (j.items.length ? '' : '<p class="help">এখনো কোনো ব্যাকআপ নেই।</p>') + '</div>';
      el.querySelector('#bknow').onclick = function () {
        var b = this; b.disabled = true; toast('ব্যাকআপ নেওয়া হচ্ছে…', 3000);
        api('backup_create').then(function (k) { toast('ব্যাকআপ হয়েছে ✔ ' + fmtSize(k.created.size) + (k.created.copied_to ? ', কপি: ' + k.created.copied_to : ''), 4000); sysBackup(el); }).catch(function () { b.disabled = false; });
      };
      function confirmRestore(label, run) {
        var bg = modal('<h2>রিস্টোর নিশ্চিত করুন</h2><p><b>' + esc(label) + '</b> এর সময়ের অবস্থায় সব তথ্য ফিরে যাবে। এর পরে যা বদলানো হয়েছে তা চলে যাবে।</p><p class="help">ভয় নেই: রিস্টোরের ঠিক আগের অবস্থার একটা ব্যাকআপ নিজে থেকে রাখা হবে, ভুল হলে সেটা দিয়ে আবার ফেরা যাবে।</p>' +
          '<div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn danger" data-x="yes">♻ রিস্টোর করুন</button></div>');
        bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
        bg.querySelector('[data-x=yes]').onclick = function () {
          this.disabled = true; toast('রিস্টোর হচ্ছে…', 4000);
          run().then(function () { bg.remove(); toast('রিস্টোর হয়েছে ✔', 4000); return load(); }).catch(function () { bg.remove(); });
        };
      }
      el.querySelectorAll('[data-rs]').forEach(function (b) { b.onclick = function () { confirmRestore(b.dataset.lb || b.dataset.rs, function () { return api('backup_restore', { name: b.dataset.rs }); }); }; });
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

  /* F12: settings split into tabs (panels grouped by their heading) */
  var SET_TABS = [['org', 'প্রতিষ্ঠান', ['ভাষা, ঠিকানা ও নাম', 'লোগো, QR ও স্বাক্ষর']], ['card', 'আইডি কার্ড', ['কার্ডের লেখা', 'শ্রেণি ও আইডির নিয়ম', 'PVC প্রিন্ট ক্যালিব্রেশন']], ['font', 'ফন্ট', ['বাংলা ফন্ট']], ['bk', 'ব্যাকআপ', ['অটো ব্যাকআপের দ্বিতীয় কপি']]];
  function renderSettings() {
    renderSettingsBase();
    var m = document.getElementById('main'), col = m.querySelector('.edit-grid > div'); if (!col) return;
    var panels = [].slice.call(col.children).filter(function (p) { return p.classList.contains('panel'); });
    panels.forEach(function (p) {
      var h = p.querySelector('h3'), t = h ? h.textContent.trim() : '', k = 'org';
      SET_TABS.forEach(function (g) { if (g[2].indexOf(t) >= 0) k = g[0]; });
      p.dataset.stab = k;
    });
    S.setTab = S.setTab || 'org';
    var bar = document.createElement('div'); bar.className = 'stats set-tabs'; bar.setAttribute('role', 'tablist');
    bar.innerHTML = SET_TABS.map(function (g) { return '<button class="stat" role="tab" data-stb="' + g[0] + '">' + g[1] + '</button>'; }).join('');
    m.insertBefore(bar, m.firstChild);
    function show() {
      bar.querySelectorAll('[data-stb]').forEach(function (b) { var on = b.dataset.stb === S.setTab; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
      panels.forEach(function (p) { p.hidden = p.dataset.stab !== S.setTab; });
    }
    bar.onclick = function (e) { var b = e.target.closest('[data-stb]'); if (!b) return; S.setTab = b.dataset.stb; show(); };
    show();
  }
  function renderSettingsBase() {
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
        return '<div class="asset" style="margin-top:10px"><div><b style="font-family:\'' + n + '\'">' + n + ' — আমার সোনার বাংলা</b><br><small style="color:var(--mut)">' + (st['font_' + n] ? '✔ ফাইল আপলোড করা আছে' : (fontInstalled(n) ? '✔ এই কম্পিউটারে ইনস্টল আছে' : 'এই কম্পিউটারে নেই (দরকার হলে .ttf আপলোড করুন)')) + '</small><br>' +
          '<input type="file" accept=".ttf,.otf,.woff,.woff2" data-asset="font_' + n + '" style="display:none"><button class="btn sm" data-up="font_' + n + '">⬆ ' + n + '.ttf আপলোড</button> ' + (st['font_' + n] ? '<button class="btn sm red" data-rm="font_' + n + '">সরান</button>' : '') + '</div></div>';
      }).join('') +
      '<div class="foot"><button class="btn pri" id="sfont">✔ সেভ করুন</button></div></div>' +
      '<div class="panel"><h3>কার্ডের লেখা</h3><div class="form" id="sf">' +
      SET_FIELDS.map(function (f) { if (f[0] === 'qr_text') return '<label class="full">' + f[1] + '<textarea name="qr_text" rows="7">' + esc(st.qr_text || '') + '</textarea></label>'; return '<label>' + f[1] + '<input name="' + f[0] + '" value="' + esc(st[f[0]]) + '"></label>'; }).join('') +
      '<label class="chk full"><input type="checkbox" name="show_section"' + (st.show_section ? ' checked' : '') + '> কার্ডে শ্রেণির পাশে শাখা দেখাবে, যেমন ৬ষ্ঠ (ক)</label></div>' +
      '<div class="foot"><button class="btn pri" id="ssave">✔ সেভ করুন</button></div></div>' +
      '<div class="panel"><h3>শ্রেণি ও আইডির নিয়ম</h3><p class="help">আইডি = শিক্ষাবর্ষের সালের শেষ ২ অঙ্ক + শ্রেণির কোড + শ্রেণিতে ক্রমিক (৩ অঙ্ক)। যেমন 2027 সালে ৬ষ্ঠ শ্রেণির ১ম জন: <b>276001</b>। প্রতি লাইনে “শ্রেণির নাম=কোড” লিখুন।</p>' +
      '<div class="form"><label class="full"><textarea name="classes" id="scl" rows="8">' + esc(st.classes) + '</textarea></label></div>' +
      '<div class="foot"><button class="btn" id="sregen">↻ সব অটো আইডি আবার তৈরি করুন</button><button class="btn pri" id="scls">✔ সেভ করুন</button></div>' +
      '<p class="help">কোনো শ্রেণির ক্রমিক 001 থেকে নতুন করে সাজাতে: <select id="rnc">' + classList().map(function (c) { return '<option>' + esc(c) + '</option>'; }).join('') + '</select> <button class="btn sm" id="rn">ক্রমিক সাজান</button></p></div>' +
      '<div class="panel"><h3>PVC প্রিন্ট ক্যালিব্রেশন</h3><p class="help">PVC প্রিন্টে ডিজাইন ডানে/বামে বা উপরে/নিচে সরে গেলে এখানে মিলিমিটারে ঠিক করুন (যেমন 0.5 বা -1)।</p>' +
      '<div class="form" style="grid-template-columns:1fr 1fr 1fr"><label>ডানে সরান (মিমি)<input type="number" step="0.1" name="pvc_offset_x" value="' + esc(st.pvc_offset_x) + '"></label><label>নিচে সরান (মিমি)<input type="number" step="0.1" name="pvc_offset_y" value="' + esc(st.pvc_offset_y) + '"></label><label>স্কেল (%)<input type="number" step="0.5" name="pvc_scale" value="' + esc(st.pvc_scale) + '"></label></div>' +
      '<p class="help">কীভাবে: আগে “টেস্ট কার্ড প্রিন্ট” দিন। কার্ডে কালো ফ্রেমটা কার্ডের কিনারা থেকে কতটুকু সরে আছে, পাশের মিলিমিটার দাগ দেখে মাপুন। ফ্রেম বাঁয়ে সরে থাকলে “ডানে সরান”-এ সেই মাপ দিন (উপরে সরে থাকলে “নিচে সরান”)। সেভ করে আবার টেস্ট দিন।</p>' +
      '<div class="foot"><button class="btn" id="spvt">🖨 টেস্ট কার্ড প্রিন্ট</button><button class="btn pri" id="spvc">✔ সেভ করুন</button></div></div>' +
      '<div class="panel admin-only" id="lpanel"><h3>ভাষা, ঠিকানা ও নাম</h3><p class="help">নতুন শিক্ষার্থীর ঠিকানা ফাঁকা থাকলে ডিফল্ট ঠিকানা বসে, পরে প্রত্যেকের এডিট থেকে বদলানো যায়। ইংরেজি লেখায় {name}, {father}, {mother}, {village}, {ward}, {post}, {upazila}, {district}, {class}, {roll}, {session}, {dob}, {reg}, {son}, {he}/{He}, {his}/{His}, {him} ব্যবহার করা যায়।</p><div class="form">' +
        '<label>আইডি কার্ডে তথ্যের ভাষা<select name="card_lang"><option value="bn"' + (st.card_lang === 'en' ? '' : ' selected') + '>বাংলা</option><option value="en"' + (st.card_lang === 'en' ? ' selected' : '') + '>English</option></select></label>' +
        '<label>প্রত্যয়নের ভাষা<select name="cert_lang"><option value="bn"' + (st.cert_lang === 'en' ? '' : ' selected') + '>বাংলা</option><option value="en"' + (st.cert_lang === 'en' ? ' selected' : '') + '>English</option></select></label>' +
        '<label>ডিফল্ট ডাকঘর<input name="def_post_office" value="' + esc(st.def_post_office || '') + '"></label>' + '<label>ডিফল্ট উপজেলা<input name="def_upazila" value="' + esc(st.def_upazila || '') + '"></label>' + '<label>ডিফল্ট জেলা<input name="def_district" value="' + esc(st.def_district || '') + '"></label>' + '<label>Post Office (English)<input name="def_post_office_en" value="' + esc(st.def_post_office_en || '') + '"></label>' + '<label>Upazila (English)<input name="def_upazila_en" value="' + esc(st.def_upazila_en || '') + '"></label>' + '<label>District (English)<input name="def_district_en" value="' + esc(st.def_district_en || '') + '"></label>' + '<label>Principal (English)<input name="principal_en" value="' + esc(st.principal_en || '') + '"></label>' + '<label>Place under signature (English)<input name="pad_sign_place_en" value="' + esc(st.pad_sign_place_en || '') + '"></label>' + '<label>English memo ({year}, {class}, {n})<input name="cert_memo_tpl_en" value="' + esc(st.cert_memo_tpl_en || '') + '"></label>' +
        '<label class="full">Certificate text (English)<textarea name="cert_body_en" rows="3">' + esc(st.cert_body_en || '') + '</textarea></label>' + '<label class="full">Wish line (English)<textarea name="cert_wish_en" rows="3">' + esc(st.cert_wish_en || '') + '</textarea></label>' + '<label class="full">Testimonial text (English)<textarea name="test_body_en" rows="3">' + esc(st.test_body_en || '') + '</textarea></label>' + '<label class="full">Transfer certificate text (English)<textarea name="tc_body_en" rows="3">' + esc(st.tc_body_en || '') + '</textarea></label>' + '<label class="full">নামের তালিকায় নতুন শব্দ (প্রতি লাইনে: english=বাংলা)<textarea name="name_dict" rows="6">' + esc(st.name_dict || '') + '</textarea></label>' +
        '</div><div class="foot"><button class="btn pri" id="slang">✔ সেভ করুন</button></div></div>' +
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
      sf.querySelectorAll('input,textarea').forEach(function (el) { S.settings[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
      pv();
    });
    function save(obj, msg) { return api('settings', obj).then(function (j) { S.settings = j.settings; toast(msg || 'সেভ হয়েছে ✔'); }); }
    document.getElementById('ssave').onclick = function () {
      var o = {}; sf.querySelectorAll('input,textarea').forEach(function (el) { o[el.name] = el.type === 'checkbox' ? el.checked : el.value; });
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
    document.getElementById('spvt').onclick = function () {
      var ox = +m.querySelector('[name=pvc_offset_x]').value || 0, oy = +m.querySelector('[name=pvc_offset_y]').value || 0, sc = (+m.querySelector('[name=pvc_scale]').value || 100) / 100;
      var t = '';
      for (var i = 0; i <= 54; i++) t += '<line x1="' + i + '" y1="0" x2="' + i + '" y2="' + (i % 5 ? 1.5 : 3) + '" stroke="#000" stroke-width=".12"/><line x1="' + i + '" y1="85.6" x2="' + i + '" y2="' + (85.6 - (i % 5 ? 1.5 : 3)) + '" stroke="#000" stroke-width=".12"/>';
      for (var j = 0; j <= 85; j++) t += '<line x1="0" y1="' + j + '" x2="' + (j % 5 ? 1.5 : 3) + '" y2="' + j + '" stroke="#000" stroke-width=".12"/><line x1="54" y1="' + j + '" x2="' + (54 - (j % 5 ? 1.5 : 3)) + '" y2="' + j + '" stroke="#000" stroke-width=".12"/>';
      var svg = '<svg viewBox="0 0 54 85.6" xmlns="http://www.w3.org/2000/svg"><rect x="3" y="3" width="48" height="79.6" fill="none" stroke="#000" stroke-width=".3"/>' + t +
        '<line x1="27" y1="38.8" x2="27" y2="46.8" stroke="#c00" stroke-width=".2"/><line x1="23" y1="42.8" x2="31" y2="42.8" stroke="#c00" stroke-width=".2"/>' +
        '<text x="27" y="22" font-size="3.4" text-anchor="middle" font-family="sans-serif">PVC TEST</text><text x="27" y="27" font-size="2.4" text-anchor="middle" font-family="sans-serif">frame = 3 mm from edge</text>' +
        '<text x="27" y="60" font-size="2.4" text-anchor="middle" font-family="sans-serif">X ' + ox + ' mm · Y ' + oy + ' mm · ' + Math.round(sc * 100) + '%</text></svg>';
      runPrint('@page{size:54mm 85.6mm;margin:0} .pg{width:54mm;height:85.6mm;overflow:hidden} .pg svg{width:54mm;height:85.6mm;transform:translate(' + ox + 'mm,' + oy + 'mm) scale(' + sc + ');transform-origin:center}', '<div class="pg">' + svg + '</div>', []);
    };
    document.getElementById('spvc').onclick = function () {
      var o = {}; ['pvc_offset_x', 'pvc_offset_y', 'pvc_scale'].forEach(function (k) { o[k] = +m.querySelector('[name=' + k + ']').value || (k === 'pvc_scale' ? 100 : 0); });
      save(o);
    };
    document.getElementById('slang').onclick = function () {
      var o = {}; document.querySelectorAll('#lpanel [name]').forEach(function (el) { o[el.name] = el.value; });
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
    if (m.brand) { S.settings = Object.assign(S.settings || {}, m.brand); document.title = 'শিক্ষার্থী ব্যবস্থাপনা — ' + m.brand.name1 + ' ' + m.brand.name2; }
    if (m.ok) load(); else showLogin();
  }).catch(function () {
    $app.innerHTML = '<div class="login"><h3>সার্ভার চালু নেই</h3><p>XAMPP Control Panel থেকে Apache চালু করে <b>http://localhost/cmam</b> খুলুন। ফাইলটি সরাসরি ডাবল-ক্লিক করে খুললে কাজ করবে না।</p></div>';
  });
})();
