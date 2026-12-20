/* CMAM exams: routine per exam and class, A4 admit cards (1 per page) with routine, seat stickers, hall attendance sheet, routine notice. */
(function () {
  var DAY_BN = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
  var DAY_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  var CLASS_EN = { '৬ষ্ঠ': 'Six', '৭ম': 'Seven', '৮ম': 'Eight', '৯ম': 'Nine', '১০ম': 'Ten', 'আলিম ১ম বর্ষ': 'Alim 1st Year', 'আলিম ২য় বর্ষ': 'Alim 2nd Year' };
  var EXAM_EN = { 'প্রথম সাময়িক পরীক্ষা': 'First Terminal Examination', 'দ্বিতীয় সাময়িক পরীক্ষা': 'Second Terminal Examination', 'বার্ষিক পরীক্ষা': 'Annual Examination' };

  /* Code 128 (B / C), horizontal SVG */
  var C128 = ['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112'];
  function barcode(txt, h) {
    txt = String(txt || ''); if (!txt) return '';
    var codes = [], dg = /^\d+$/.test(txt) && txt.length % 2 === 0, i;
    if (dg) { codes.push(105); for (i = 0; i < txt.length; i += 2) codes.push(+txt.substr(i, 2)); }
    else { codes.push(104); for (i = 0; i < txt.length; i++) { var c = txt.charCodeAt(i); codes.push(c >= 32 && c < 128 ? c - 32 : 0); } }
    var sum = codes[0]; for (i = 1; i < codes.length; i++) sum += codes[i] * i; codes.push(sum % 103); codes.push(106);
    var pat = codes.map(function (c) { return C128[c]; }).join(''), x = 10, bars = '';
    for (i = 0; i < pat.length; i++) { var w = +pat[i]; if (i % 2 === 0) bars += '<rect x="' + x + '" y="0" width="' + w + '" height="' + h + '"/>'; x += w; }
    return '<svg class="a-bc" viewBox="0 0 ' + (x + 10) + ' ' + h + '" preserveAspectRatio="none">' + bars + '</svg>';
  }

  /* subject codes from the board registration cards; also matched by name when the list has no code in brackets */
  var REG_CODES = { 'quran mazid and tazbid': '101', 'aqaid & fiqh': '133', 'arabic-i': '103', 'arabic-ii': '104', 'bangla-i': '134', 'bangla-ii': '135', 'english-i': '136', 'english-ii': '137',
    'mathematics': '108', 'science': '117', 'bangladesh & global studies': '143', 'ict': '140', 'agriculture studies': '113',
    'কুরআন মাজিদ ও তাজবীদ': '101', 'আকাইদ ও ফিকহ': '133', 'আরবি ১ম পত্র': '103', 'আরবি ২য় পত্র': '104', 'বাংলা ১ম পত্র': '134', 'বাংলা ২য় পত্র': '135',
    'ইংরেজি ১ম পত্র': '136', 'ইংরেজি ২য় পত্র': '137', 'গণিত': '108', 'বিজ্ঞান': '117', 'বাংলাদেশ ও বিশ্বপরিচয়': '143', 'তথ্য ও যোগাযোগ প্রযুক্তি': '140', 'কৃষি শিক্ষা': '113' };
  /* QR (plain text, English so USB scanners type it correctly): phone shows the info, the app's scan box reads the "ID:" line */
  function qrText(X, s, en) {
    var cfg = X.S.examCfg;
    return ['CMAM ADMIT CARD', 'ID: ' + (s.student_id || ''), 'Name: ' + (s.name_en || ''), 'Class: ' + clsName(s['class'], true) + (s.section ? ' (' + s.section + ')' : ''),
      s.reg_no ? 'Reg: ' + s.reg_no : '', 'Exam: ' + examTitle(X.S.exExam, true, cfg.year || '', X)].filter(Boolean).join('\n');
  }
  function qrSvg(txt) {
    if (!window.qrcode) return '';
    try {
      if (qrcode.stringToBytesFuncs) qrcode.stringToBytes = qrcode.stringToBytesFuncs['UTF-8'];
      var q = qrcode(0, 'M'); q.addData(txt, 'Byte'); q.make();
      var n = q.getModuleCount(), d = '';
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (q.isDark(r, c)) d += 'M' + (c + 2) + ' ' + (r + 2) + 'h1v1h-1z';
      return '<svg class="a-qr" viewBox="0 0 ' + (n + 4) + ' ' + (n + 4) + '" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="' + d + '"/></svg>';
    } catch (e) { return ''; }
  }
  function codeOf(name) { var m = /\((\d{2,4})\)\s*$/.exec(name || ''); return m ? m[1] : (REG_CODES[String(name || '').trim().toLowerCase()] || ''); }
  function bareName(name) { return String(name || '').replace(/\s*\(\d{2,4}\)\s*$/, ''); }
  function fmtDate(d, en, X) {
    if (!d) return '';
    var p = d.split('-'); var s = p[2] + '-' + p[1] + '-' + p[0];
    return en ? s : X.toBn(s);
  }
  function dayOf(d, en) { if (!d) return ''; var t = new Date(d + 'T00:00:00'); return (en ? DAY_EN : DAY_BN)[t.getDay()]; }
  function fmtTime(t, en, X) {
    if (!t) return '';
    var h = +t.slice(0, 2), mm = t.slice(3, 5), h12 = ((h + 11) % 12) + 1;
    if (en) return h12 + ':' + mm + (h < 12 ? ' AM' : ' PM');
    var part = h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকাল' : 'সন্ধ্যা';
    return part + ' ' + X.toBn(h12 + ':' + mm);
  }
  function timeRange(r, en, X) { return r.start ? fmtTime(r.start, en, X) + (r.end ? ' – ' + fmtTime(r.end, en, X) : '') : ''; }
  function examTitle(exam, en, year, X) { return (en ? (EXAM_EN[exam] || exam) : exam) + (year ? ' - ' + (en ? year : X.toBn(year)) : ''); }
  function clsName(c, en) { return en ? (CLASS_EN[c] || c) : c; }
  function sorted(rows) { return rows.slice().sort(function (a, b) { return (a.date || '9999').localeCompare(b.date || '9999') || (a.start || '').localeCompare(b.start || ''); }); }
  function exams(X) { return String(X.S.settings.exams || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean); }
  function classStudents(X, c) {
    return X.S.students.filter(function (s) { return s['class'] === c; }).sort(function (a, b) {
      return (parseInt(a.roll, 10) || 9999) - (parseInt(b.roll, 10) || 9999) || (a.class_serial || 0) - (b.class_serial || 0);
    });
  }
  function routineFor(X, exam, c) {
    var R = (X.S.examCfg.routines[exam] || {})[c];
    if (R && R.length) return R.map(function (r) { return r.code ? r : Object.assign({}, r, { code: codeOf(r.subject) }); });
    return X.subjectsFor(c).map(function (s) { return { subject: s.name, code: codeOf(s.name), date: '', start: '', end: '' }; });
  }
  function warnings(rows, X) {
    var w = [], seen = {};
    rows.forEach(function (r) {
      if (!r.date) return;
      if (new Date(r.date + 'T00:00:00').getDay() === 5) w.push(bareName(r.subject) + ': শুক্রবার পড়েছে');
      var k = r.date + ' ' + (r.start || '');
      if (seen[k]) w.push(X.toBn(fmtDate(r.date, false, X)) + ': একই সময়ে দুটি পরীক্ষা (' + bareName(seen[k]) + ', ' + bareName(r.subject) + ')');
      seen[k] = r.subject;
    });
    var miss = rows.filter(function (r) { return !r.date; }).length;
    if (miss) w.push(X.toBn(miss) + 'টি বিষয়ের তারিখ দেওয়া হয়নি');
    return w;
  }

  /* ---------- page ---------- */
  function render(X) {
    var S = X.S, m = document.getElementById('main');
    document.getElementById('pacts').innerHTML = '';
    if (!S.examCfg) {
      m.innerHTML = '<div class="panel"><p class="help">লোড হচ্ছে…</p></div>';
      X.api('exam_cfg').then(function (j) { S.examCfg = j; render(X); }).catch(function () { m.innerHTML = '<div class="panel"><p class="help">তথ্য আনা যায়নি</p></div>'; });
      return;
    }
    var EX = exams(X), classes = X.classList().filter(function (c) { return S.students.some(function (s) { return s['class'] === c; }); });
    if (EX.indexOf(S.exExam) < 0) S.exExam = EX[0] || '';
    if (classes.indexOf(S.exClass) < 0) S.exClass = classes[0] || '';
    S.exLang = S.exLang || 'bn';
    var rows = routineFor(X, S.exExam, S.exClass).map(function (r) { return Object.assign({}, r); });
    var n = classStudents(X, S.exClass).length, esc = X.esc, toBn = X.toBn;
    var noSubs = !X.subjectsFor(S.exClass).length && !(S.examCfg.routines[S.exExam] || {})[S.exClass];

    m.innerHTML =
      '<div class="panel ex-pick"><div class="ex-row"><span class="ex-lbl">পরীক্ষা</span>' + EX.map(function (e) { return '<button class="stat' + (e === S.exExam ? ' on' : '') + '" data-ex="' + esc(e) + '">' + esc(e) + '</button>'; }).join('') + '</div>' +
      '<div class="ex-row"><span class="ex-lbl">শ্রেণি</span>' + classes.map(function (c) { return '<button class="stat' + (c === S.exClass ? ' on' : '') + '" data-cl="' + esc(c) + '">' + esc(c) + ' <b>' + toBn(classStudents(X, c).length) + '</b></button>'; }).join('') + '</div></div>' +

      '<div class="ex-grid"><section class="panel"><div class="d-h"><h3>রুটিন: ' + esc(S.exExam) + ', ' + esc(S.exClass) + ' শ্রেণি</h3></div>' +
      (noSubs ? '<div class="warnbox">এই শ্রেণির বিষয়ের তালিকা নেই। রেজাল্ট পেজের "বিষয় ও পরীক্ষা" থেকে বিষয় যোগ করুন, অথবা নিচে নিজে লিখুন।</div>' : '') +
      '<div class="ex-same"><span>সব বিষয়ে একই সময়:</span><input type="time" id="ex-s" value="10:00"> থেকে <input type="time" id="ex-e" value="13:00"><button class="btn" id="ex-sameb">বসিয়ে দিন</button></div>' +
      '<table class="ex-tbl"><thead><tr><th>বিষয়</th><th>কোড</th><th>তারিখ</th><th>বার</th><th>শুরু</th><th>শেষ</th><th></th></tr></thead><tbody id="ex-rows"></tbody></table>' +
      '<button class="lnk" id="ex-addrow">+ বিষয় যোগ করুন</button>' +
      '<div id="ex-warn"></div>' +
      '<div class="ex-copy"><b>একই রুটিন অন্য শ্রেণিতেও:</b> ' + classes.filter(function (c) { return c !== S.exClass; }).map(function (c) { return '<label><input type="checkbox" value="' + esc(c) + '"> ' + esc(c) + '</label>'; }).join('') + '</div>' +
      '<div class="foot"><button class="btn pri" id="ex-save">' + X.ic('check') + 'রুটিন সেভ করুন</button></div></section>' +

      '<section class="panel ex-print"><div class="d-h"><h3>প্রিন্ট (A4)</h3></div>' +
      '<div class="opt-row"><label><input type="radio" name="exlang" value="bn"' + (S.exLang === 'bn' ? ' checked' : '') + '> বাংলা</label><label><input type="radio" name="exlang" value="en"' + (S.exLang === 'en' ? ' checked' : '') + '> English</label></div>' +
      '<button class="ex-big" id="ex-admit">' + X.ic('doc') + '<span><b>এডমিট কার্ড, পুরো শ্রেণি</b><small>' + toBn(n) + ' জন, প্রতি পাতায় ১টি, রুটিনসহ</small></span></button>' +
      '<button class="ex-big" id="ex-pick">' + X.ic('users') + '<span><b>এডমিট কার্ড, বাছাই করে</b><small>এক বা কয়েকজন শিক্ষার্থী</small></span></button>' +
      '<button class="ex-big" id="ex-seat">' + X.ic('print') + '<span><b>আসন স্টিকার</b><small>বেঞ্চে লাগানোর জন্য, প্রতি পাতায় ১৪টি</small></span></button>' +
      '<button class="ex-big" id="ex-hall">' + X.ic('verify') + '<span><b>পরীক্ষার হলের হাজিরা শিট</b><small>প্রতিটি বিষয়ের স্বাক্ষরের ঘর</small></span></button>' +
      '<button class="ex-big" id="ex-notice">' + X.ic('cal') + '<span><b>রুটিন নোটিশ</b><small>নোটিশ বোর্ডের জন্য</small></span></button>' +
      '<p class="help">প্রিন্টের আগে রুটিন সেভ করুন। প্রিন্ট উইন্ডো খুললে “More settings” চাপুন, Margins = None দিন, আর “Background graphics” এ টিক দিন।</p></section></div>' +

      (X.isAdmin() ? '<section class="panel"><div class="d-h"><h3>এডমিট কার্ডের নিয়মাবলি</h3></div><div class="form">' +
        '<label>শিক্ষাবর্ষ / পরীক্ষার সাল<input id="ex-year" value="' + esc(S.examCfg.year || '') + '"></label><span></span>' +
        '<label class="full">নিয়মাবলি (বাংলা, প্রতি লাইনে একটি)<textarea id="ex-rbn" rows="4">' + esc(S.examCfg.rules_bn || '') + '</textarea></label>' +
        '<label class="full">Rules (English, one per line)<textarea id="ex-ren" rows="4">' + esc(S.examCfg.rules_en || '') + '</textarea></label></div>' +
        '<div class="foot"><button class="btn pri" id="ex-rsave">' + X.ic('check') + 'সেভ করুন</button></div></section>' : '');

    function drawRows() {
      var tb = document.getElementById('ex-rows');
      tb.innerHTML = rows.map(function (r, i) {
        var fri = r.date && new Date(r.date + 'T00:00:00').getDay() === 5;
        return '<tr data-i="' + i + '"><td><input data-k="subject" value="' + esc(r.subject) + '"></td><td><input data-k="code" class="sm" value="' + esc(r.code || '') + '"></td>' +
          '<td><input type="date" data-k="date" value="' + esc(r.date || '') + '"></td><td class="day' + (fri ? ' bad' : '') + '">' + dayOf(r.date, false) + '</td>' +
          '<td><input type="time" data-k="start" value="' + esc(r.start || '') + '"></td><td><input type="time" data-k="end" value="' + esc(r.end || '') + '"></td>' +
          '<td><button class="lnk del" title="বাদ দিন" data-del="' + i + '">✕</button></td></tr>';
      }).join('');
      tb.querySelectorAll('input').forEach(function (inp) {
        inp.onchange = function () { var i = +inp.closest('tr').dataset.i; rows[i][inp.dataset.k] = inp.value.trim(); if (inp.dataset.k === 'subject' && !rows[i].code) rows[i].code = codeOf(inp.value); if (inp.dataset.k === 'date' || inp.dataset.k === 'subject') drawRows(); else drawWarn(); };
      });
      tb.querySelectorAll('[data-del]').forEach(function (b) { b.onclick = function () { rows.splice(+b.dataset.del, 1); drawRows(); }; });
      drawWarn();
    }
    function drawWarn() {
      var w = warnings(rows, X);
      document.getElementById('ex-warn').innerHTML = w.length ? '<ul class="ex-w">' + w.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '';
    }
    drawRows();

    m.querySelectorAll('[data-ex]').forEach(function (b) { b.onclick = function () { S.exExam = b.dataset.ex; render(X); }; });
    m.querySelectorAll('[data-cl]').forEach(function (b) { b.onclick = function () { S.exClass = b.dataset.cl; render(X); }; });
    m.querySelectorAll('[name=exlang]').forEach(function (r) { r.onchange = function () { S.exLang = r.value; }; });
    document.getElementById('ex-sameb').onclick = function () {
      var s = document.getElementById('ex-s').value, e = document.getElementById('ex-e').value;
      rows.forEach(function (r) { r.start = s; r.end = e; }); drawRows();
    };
    document.getElementById('ex-addrow').onclick = function () { rows.push({ subject: '', code: '', date: '', start: '', end: '' }); drawRows(); };
    document.getElementById('ex-save').onclick = function () {
      var cls = [S.exClass].concat(Array.prototype.map.call(m.querySelectorAll('.ex-copy input:checked'), function (c) { return c.value; }));
      X.api('routine_save', { exam: S.exExam, classes: cls, rows: rows }).then(function (j) { S.examCfg = j; X.toast('রুটিন সেভ হয়েছে (' + cls.join(', ') + ')'); render(X); });
    };
    var rs = document.getElementById('ex-rsave');
    if (rs) rs.onclick = function () {
      X.api('exam_cfg_save', { year: document.getElementById('ex-year').value, rules_bn: document.getElementById('ex-rbn').value, rules_en: document.getElementById('ex-ren').value })
        .then(function (j) { S.examCfg = j; X.toast('সেভ হয়েছে'); });
    };
    function saved() {
      var R = (S.examCfg.routines[S.exExam] || {})[S.exClass];
      if (!R || !R.length) { X.toast('আগে রুটিন সেভ করুন', 3000); return null; }
      return R.map(function (r) { return r.code ? r : Object.assign({}, r, { code: codeOf(r.subject) }); });
    }
    var lang = function () { return S.exLang === 'en'; };
    document.getElementById('ex-admit').onclick = function () { var R = saved(); if (R) printAdmit(X, classStudents(X, S.exClass), R, lang()); };
    document.getElementById('ex-pick').onclick = function () { var R = saved(); if (R) pickStudents(X, R, lang()); };
    document.getElementById('ex-seat').onclick = function () { printSeats(X, classStudents(X, S.exClass), lang()); };
    document.getElementById('ex-hall').onclick = function () { var R = saved(); if (R) printHall(X, classStudents(X, S.exClass), R, lang()); };
    document.getElementById('ex-notice').onclick = function () { var R = saved(); if (R) printNotice(X, R, lang()); };
  }

  function pickStudents(X, R, en) {
    var S = X.S, L = classStudents(X, S.exClass), esc = X.esc;
    var bg = X.modal('<h2>এডমিট কার্ড: শিক্ষার্থী বাছাই (' + esc(S.exClass) + ')</h2><input id="ex-q" placeholder="নাম, রোল বা আইডি দিয়ে খুঁজুন" style="width:100%;margin-bottom:10px">' +
      '<div class="ex-pl">' + L.map(function (s) { return '<label data-t="' + esc([s.name_bn, s.name_en, s.roll, s.student_id, s.reg_no].join(' ').toLowerCase()) + '"><input type="checkbox" value="' + s.id + '"> <b>' + esc(s.name_bn || '') + '</b> <small>' + esc(s.student_id || '') + (s.reg_no ? ' · রেজি ' + esc(s.reg_no) : '') + '</small></label>'; }).join('') + '</div>' +
      '<div class="foot"><button class="btn" data-x="no">বাতিল</button><button class="btn gold" data-x="go">প্রিন্ট</button></div>');
    bg.querySelector('#ex-q').oninput = function () { var q = this.value.trim().toLowerCase(); bg.querySelectorAll('.ex-pl label').forEach(function (l) { l.style.display = !q || l.dataset.t.indexOf(q) >= 0 ? '' : 'none'; }); };
    bg.querySelector('[data-x=no]').onclick = function () { bg.remove(); };
    bg.querySelector('[data-x=go]').onclick = function () {
      var ids = Array.prototype.map.call(bg.querySelectorAll('.ex-pl input:checked'), function (c) { return +c.value; });
      if (!ids.length) return X.toast('কাউকে বাছাই করা হয়নি');
      bg.remove(); printAdmit(X, L.filter(function (s) { return ids.indexOf(+s.id) >= 0; }), R, en);
    };
  }

  /* ---------- admit card page ---------- */
  function admitPage(X, s, R, en) {
    var st = X.S.settings, cfg = X.S.examCfg, esc = X.esc, toBn = X.toBn;
    var num = function (v) { return en ? String(v || '') : toBn(v || ''); };
    var L = en ? { title: 'ADMIT CARD', name: 'Student\'s Name', father: 'Father\'s Name', mother: 'Mother\'s Name', cls: 'Class', reg: 'Registration No', sid: 'Student ID', sec: 'Section',
      date: 'Date', day: 'Day', sub: 'Subject', code: 'Code', time: 'Time', sl: 'SL', rules: 'Instructions', t: 'Class Teacher', p: 'Principal', routine: 'Examination Routine' }
      : { title: 'প্রবেশপত্র', name: 'শিক্ষার্থীর নাম', father: 'পিতার নাম', mother: 'মাতার নাম', cls: 'শ্রেণি', reg: 'রেজিস্ট্রেশন নং', sid: 'স্টুডেন্ট আইডি', sec: 'শাখা',
      date: 'তারিখ', day: 'বার', sub: 'বিষয়', code: 'কোড', time: 'সময়', sl: 'ক্রম', rules: 'পরীক্ষার্থীদের জন্য নির্দেশনা', t: 'শ্রেণি শিক্ষক', p: st.principal || 'অধ্যক্ষ', routine: 'পরীক্ষার রুটিন' };
    var name = en ? (s.name_en || s.name_bn) : s.name_bn, father = en ? (s.father_en || s.father) : s.father, mother = en ? (s.mother_en || s.mother) : s.mother;
    var info = [[L.name, name, 1], [L.father, father], [L.mother, mother], [L.cls, clsName(s['class'], en) + (s.section ? ' (' + s.section + ')' : '')], [L.reg, num(s.reg_no)], [L.sid, num(s.student_id)]]
      .filter(function (r) { return r[1]; });
    var rules = String((en ? cfg.rules_en : cfg.rules_bn) || '').split(/\r?\n/).map(function (x) { return x.trim(); }).filter(Boolean);
    var ph = s.photo ? X.hiresUrl(s) : '';
    return '<div class="cert-page adm">' + X.padHead(st) +
      '<div class="adm-title"><span>' + L.title + '</span><em>' + esc(examTitle(X.S.exExam, en, cfg.year || '', X)) + '</em></div>' +
      '<div class="adm-top"><table class="adm-info">' + info.map(function (r) { return '<tr><th>' + r[0] + '</th><td>:</td><td' + (r[2] ? ' class="nm"' : '') + '>' + esc(r[1] || '') + '</td></tr>'; }).join('') + '</table>' +
      (s.student_id ? '<div class="adm-qr">' + qrSvg(qrText(X, s, en)) + '<small>' + (en ? 'Scan for details' : 'স্ক্যান করুন') + '</small></div>' : '') + '<div class="adm-ph">' + (ph ? '<img src="' + ph + '" alt="">' : '<div class="none">' + (en ? 'Photo' : 'ছবি') + '</div>') + '</div></div>' +
      '<div class="adm-sec">' + L.routine + '</div>' +
      '<table class="adm-rt' + (R.length + info.length > 16 ? ' tight' : '') + '"><thead><tr><th>' + L.sl + '</th><th>' + L.date + '</th><th>' + L.day + '</th><th class="l">' + L.sub + '</th><th>' + L.code + '</th><th>' + L.time + '</th></tr></thead><tbody>' +
      sorted(R).map(function (r, i) { return '<tr><td>' + num(i + 1) + '</td><td>' + fmtDate(r.date, en, X) + '</td><td>' + dayOf(r.date, en) + '</td><td class="l">' + esc(bareName(r.subject)) + '</td><td>' + num(r.code || '') + '</td><td>' + timeRange(r, en, X) + '</td></tr>'; }).join('') +
      '</tbody></table>' +
      (rules.length ? '<div class="adm-rules"><b>' + L.rules + '</b><ol>' + rules.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ol></div>' : '') +
      '<div class="adm-sign"><div><i></i>' + L.t + '</div><div>' + (false && st.signature ? /* 20-12: no principal signature on documents */ '<img src="' + esc(st.signature) + '" alt="">' : '') + '<i></i>' + esc(L.p) + '</div></div>' +
      '</div>';
  }
  var ADM_CSS = '.adm{padding:9mm 14mm 9mm;display:flex;flex-direction:column}.adm .c-rule{margin:2.4mm 0 3mm}' +
    '.adm-title{text-align:center;margin:0 0 3mm}.adm-title span{display:inline-block;font:800 19pt "Baloo Da 2","Hind Siliguri",SolaimanLipi,sans-serif;letter-spacing:.5pt;color:#fff;background:#0E3B2C;padding:.6mm 10mm;border-radius:2mm}' +
    '.adm-title em{display:block;font-style:normal;font-weight:700;font-size:13.5pt;margin-top:1.6mm}' +
    '.adm-top{display:flex;gap:6mm;align-items:flex-start}.adm-info{flex:1;border-collapse:collapse;font-size:12.5pt}' +
    '.adm-info th{text-align:left;font-weight:400;color:#333;white-space:nowrap;padding:.7mm 0;width:36mm}.adm-info td{padding:.7mm 1.5mm;font-weight:700;border-bottom:.25mm dotted #888}.adm-info td:nth-child(2){border:0;width:2mm;padding:0}' +
    '.adm-info .nm{font-size:14pt}' +
    '.adm-ph{width:27mm;flex:none;text-align:center}.adm-ph img,.adm-ph .none{width:27mm;height:34mm;object-fit:cover;border:.4mm solid #333;display:block;box-sizing:border-box}' +
    '.adm-ph .none{display:grid;place-items:center;color:#999;font-size:10pt}.adm-qr{width:24mm;flex:none;text-align:center;align-self:flex-end}.a-qr{display:block;width:24mm;height:24mm}.adm-qr small{font-size:7.5pt;color:#555}' +
    '.adm-sec{margin:3mm 0 1.4mm;font-weight:700;font-size:12.5pt;border-left:1.2mm solid #B8892A;padding-left:2.5mm}' +
    '.adm-rt{width:100%;border-collapse:collapse;font-size:11pt}.adm-rt th,.adm-rt td{border:.25mm solid #555;padding:.55mm 2mm;text-align:center}.adm-rt th{background:#eef3ef;font-weight:700}' +
    '.adm-rt .l{text-align:left}.adm-rt.tight{font-size:10pt}.adm-rt.tight th,.adm-rt.tight td{padding:.2mm 2mm}.adm-rt tbody tr:nth-child(even) td{background:#fafbfa}' +
    '.adm-rules{margin-top:2.5mm;border:.25mm solid #999;border-radius:1.5mm;padding:1.5mm 4mm;font-size:10pt;line-height:1.35}.adm-rules ol{margin:1mm 0 0;padding-left:5mm}.adm-rules li{margin:.4mm 0}' +
    '.adm-sign{margin-top:auto;padding-top:2mm;display:flex;justify-content:space-between;font-size:11.5pt;text-align:center}' +
    '.adm-sign div{width:58mm;display:flex;flex-direction:column;justify-content:flex-end;min-height:15mm}.adm-sign img{height:13mm;max-width:50mm;object-fit:contain;margin:0 auto -1mm}.adm-sign i{display:block;border-top:.3mm solid #444;margin-bottom:1mm}';
  function imgsOf(html) { var t = document.createElement('div'); t.innerHTML = html; return Array.prototype.map.call(t.querySelectorAll('img'), function (i) { return i.getAttribute('src'); }); }
  function printAdmit(X, list, R, en) {
    if (!list.length) return X.toast('এই শ্রেণিতে কোনো শিক্ষার্থী নেই');
    var html = list.map(function (s) { return admitPage(X, s, R, en); }).join('');
    X.runPrint('@page{size:210mm 297mm;margin:0}' + X.CERT_CSS + ADM_CSS, html, imgsOf(html));
  }

  /* ---------- seat stickers: 2 x 7 per A4 ---------- */
  function printSeats(X, list, en) {
    if (!list.length) return X.toast('এই শ্রেণিতে কোনো শিক্ষার্থী নেই');
    var st = X.S.settings, cfg = X.S.examCfg, esc = X.esc, toBn = X.toBn, pages = [];
    var num = function (v) { return en ? String(v || '') : toBn(v || ''); };
    for (var i = 0; i < list.length; i += 14) {
      pages.push('<div class="seat-pg">' + list.slice(i, i + 14).map(function (s) {
        var ph = s.photo ? X.hiresUrl(s) : '';
        return '<div class="seat">' + (ph ? '<img src="' + ph + '" alt="">' : '<div class="noph"></div>') + '<div class="sx"><small>' + esc(en ? (st.pad_name_en || '') : (st.name1 + ' ' + st.name2)) + '</small>' +
          '<em>' + esc(examTitle(X.S.exExam, en, cfg.year || '', X)) + '</em><b>' + esc(en ? (s.name_en || s.name_bn) : s.name_bn) + '</b>' +
          '<span>' + (en ? 'Class: ' : 'শ্রেণি: ') + esc(clsName(s['class'], en)) + '</span><span>' + (s.reg_no ? (en ? 'Reg: ' : 'রেজি: ') + num(s.reg_no) : (en ? 'ID: ' : 'আইডি: ') + num(s.student_id)) + '</span></div></div>';
      }).join('') + '</div>');
    }
    var css = '@page{size:210mm 297mm;margin:0}.seat-pg{width:210mm;height:297mm;box-sizing:border-box;padding:8mm 8mm;display:grid;grid-template-columns:1fr 1fr;grid-template-rows:repeat(7,1fr);gap:3mm;page-break-after:always;font-family:SolaimanLipi,"Hind Siliguri",sans-serif;color:#111}' +
      '.seat{border:.4mm solid #0E3B2C;border-radius:2.5mm;display:flex;gap:3mm;padding:2.5mm;overflow:hidden;border-left:3mm solid #0E3B2C}.seat img,.seat .noph{width:21mm;height:27mm;object-fit:cover;border:.25mm solid #999;flex:none}' +
      '.sx{display:flex;flex-direction:column;min-width:0;line-height:1.25}.sx small{font-size:8pt;color:#444;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sx em{font-style:normal;font-size:8.5pt;color:#7A5410;font-weight:700}' +
      '.sx b{font-size:13pt;margin:.6mm 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sx span{font-size:10.5pt}';
    var html = pages.join('');
    X.runPrint(css, html, imgsOf(html));
  }

  /* ---------- hall attendance sheet: landscape, signature box per subject ---------- */
  function printHall(X, list, R, en) {
    if (!list.length) return X.toast('এই শ্রেণিতে কোনো শিক্ষার্থী নেই');
    var st = X.S.settings, cfg = X.S.examCfg, esc = X.esc, toBn = X.toBn, rows = sorted(R), per = 18, pages = [];
    var num = function (v) { return en ? String(v || '') : toBn(v || ''); };
    for (var i = 0; i < list.length; i += per) {
      pages.push('<div class="hall-pg"><div class="hh"><b>' + esc(en ? (st.pad_name_en || '') : (st.name1 + ' ' + st.name2)) + '</b><span>' + esc(examTitle(X.S.exExam, en, cfg.year || '', X)) + ' · ' + (en ? 'Attendance Sheet · Class ' : 'হাজিরা শিট · শ্রেণি: ') + esc(clsName(X.S.exClass, en)) + '</span></div>' +
        '<table><thead><tr><th>' + (en ? 'SL' : 'ক্রম') + '</th><th>' + (en ? 'Reg / ID' : 'রেজি / আইডি') + '</th><th class="l">' + (en ? 'Name' : 'নাম') + '</th>' +
        rows.map(function (r) { return '<th class="sg"><span>' + esc(bareName(r.subject)) + '</span><small>' + fmtDate(r.date, en, X) + '</small></th>'; }).join('') + '</tr></thead><tbody>' +
        list.slice(i, i + per).map(function (s, k) { return '<tr><td>' + num(i + k + 1) + '</td><td>' + num(s.reg_no || s.student_id) + '</td><td class="l">' + esc(en ? (s.name_en || s.name_bn) : s.name_bn) + '</td>' + rows.map(function () { return '<td></td>'; }).join('') + '</tr>'; }).join('') +
        '</tbody></table><div class="hf"><span>' + (en ? 'Invigilator\'s signature' : 'পরিদর্শকের স্বাক্ষর') + '</span></div></div>');
    }
    var css = '@page{size:297mm 210mm;margin:0}.hall-pg{width:297mm;height:210mm;box-sizing:border-box;padding:9mm 9mm;page-break-after:always;font-family:SolaimanLipi,"Hind Siliguri",sans-serif;color:#111;position:relative}' +
      '.hh{display:flex;justify-content:space-between;align-items:baseline;border-bottom:.5mm solid #111;padding-bottom:1.5mm;margin-bottom:2mm}.hh b{font-size:14pt}.hh span{font-size:11pt}' +
      'table{width:100%;border-collapse:collapse;font-size:9.5pt;table-layout:fixed}th,td{border:.25mm solid #555;padding:1mm;text-align:center;height:8mm}th{background:#eef3ef}' +
      'th:nth-child(1){width:9mm}th:nth-child(2){width:24mm}th:nth-child(3){width:48mm}.l{text-align:left}th.sg span{display:block;font-size:7.5pt;line-height:1.1}th.sg small{display:block;font-size:7pt;color:#444}' +
      '.hf{position:absolute;right:12mm;bottom:8mm;border-top:.3mm solid #444;width:55mm;text-align:center;font-size:10pt;padding-top:1mm}';
    X.runPrint(css, pages.join(''), []);
  }

  /* ---------- routine notice: classes with the same routine on one page ---------- */
  function printNotice(X, R, en) {
    var S = X.S, cfg = S.examCfg, st = S.settings, esc = X.esc, toBn = X.toBn, key = JSON.stringify(R);
    var same = Object.keys(cfg.routines[S.exExam] || {}).filter(function (c) { return JSON.stringify(cfg.routines[S.exExam][c]) === key; })
      .sort(function (a, b) { return X.classList().indexOf(a) - X.classList().indexOf(b); });
    var num = function (v) { return en ? String(v || '') : toBn(v || ''); };
    var html = '<div class="cert-page adm">' + X.padHead(st) +
      '<div class="adm-title"><span>' + (en ? 'NOTICE' : 'নোটিশ') + '</span><em>' + esc(examTitle(S.exExam, en, cfg.year || '', X)) + (en ? ' Routine' : ' এর রুটিন') + '</em></div>' +
      '<p style="font-size:12.5pt;margin:0 0 3mm">' + (en ? 'Class: ' : 'শ্রেণি: ') + esc(same.map(function (c) { return clsName(c, en); }).join(', ')) + '</p>' +
      '<table class="adm-rt"><thead><tr><th>' + (en ? 'SL' : 'ক্রম') + '</th><th>' + (en ? 'Date' : 'তারিখ') + '</th><th>' + (en ? 'Day' : 'বার') + '</th><th class="l">' + (en ? 'Subject' : 'বিষয়') + '</th><th>' + (en ? 'Code' : 'কোড') + '</th><th>' + (en ? 'Time' : 'সময়') + '</th></tr></thead><tbody>' +
      sorted(R).map(function (r, i) { return '<tr><td>' + num(i + 1) + '</td><td>' + fmtDate(r.date, en, X) + '</td><td>' + dayOf(r.date, en) + '</td><td class="l">' + esc(bareName(r.subject)) + '</td><td>' + num(r.code || '') + '</td><td>' + timeRange(r, en, X) + '</td></tr>'; }).join('') +
      '</tbody></table><div class="adm-sign"><div></div><div>' + (false && st.signature ? /* 20-12: no principal signature on documents */ '<img src="' + esc(st.signature) + '" alt="">' : '') + '<i></i>' + esc(en ? 'Principal' : (st.principal || 'অধ্যক্ষ')) + '</div></div></div>';
    X.runPrint('@page{size:210mm 297mm;margin:0}' + X.CERT_CSS + ADM_CSS, html, imgsOf(html));
  }

  /* one student's admit card (from the student profile); uses the routine saved for the class */
  function printOne(X, s, exam, en) {
    var R = ((X.S.examCfg.routines || {})[exam] || {})[s['class']];
    if (!R || !R.length) return X.toast('আগে “পরীক্ষা” পেজে ' + exam + ' — ' + (s['class'] || '') + ' শ্রেণির রুটিন সেভ করুন', 4500);
    R = R.map(function (r) { return r.code ? r : Object.assign({}, r, { code: codeOf(r.subject) }); });
    var keep = X.S.exExam; X.S.exExam = exam;
    printAdmit(X, [s], R, en);
    X.S.exExam = keep;
  }
  window.CMAdmit = { render: render, printOne: printOne };
})();
