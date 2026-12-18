/* CMAM dashboard: one-glance overview. Student numbers come from the loaded list; the rest from api('dash'). */
(function () {
  var BN_MONTH = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
  var BN_DAY = ['রবিবার', 'সোমবার', 'মঙ্গলবার', 'বুধবার', 'বৃহস্পতিবার', 'শুক্রবার', 'শনিবার'];
  var LOG_BN = { reg_new: 'রেজিস্ট্রেশন থেকে যোগ', reg_match: 'রেজিস্ট্রেশন মিলানো', reg_load: 'রেজিস্ট্রেশন লোড', merge: 'ডুপ্লিকেট মার্জ', teacher_load: 'শিক্ষক তালিকা' };
  var BN_DAY_S = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];

  function girl(s, X) {
    var g = s.gender || (X.genderOf ? X.genderOf(s) : '');
    return /ছাত্রী|female|মহিলা/i.test(g || '');
  }
  function ago(at, X) {
    if (!at) return '';
    var t = new Date(String(at).replace(' ', 'T')), m = Math.round((Date.now() - t.getTime()) / 60000);
    if (isNaN(m)) return X.toBn(at);
    if (m < 1) return 'এইমাত্র';
    if (m < 60) return X.toBn(m) + ' মিনিট আগে';
    if (m < 1440) return X.toBn(Math.round(m / 60)) + ' ঘণ্টা আগে';
    return X.toBn(Math.round(m / 1440)) + ' দিন আগে';
  }
  function ring(pct) {
    var r = 46, c = 2 * Math.PI * r, off = c * (1 - Math.max(0, Math.min(1, pct)));
    return '<svg class="d-ring" viewBox="0 0 110 110" aria-hidden="true"><circle cx="55" cy="55" r="' + r + '" class="t"/>' +
      '<circle cx="55" cy="55" r="' + r + '" class="v" stroke-dasharray="' + c.toFixed(1) + '" stroke-dashoffset="' + off.toFixed(1) + '" transform="rotate(-90 55 55)"/></svg>';
  }

  function render(X) {
    var S = X.S, esc = X.esc, toBn = X.toBn, m = document.getElementById('main');
    var L = S.students, now = new Date();
    var nGirl = L.filter(function (s) { return girl(s, X); }).length, nBoy = L.length - nGirl;
    var classes = X.classList().filter(function (c) { return L.some(function (s) { return s['class'] === c; }); });
    L.forEach(function (s) { if (s['class'] && classes.indexOf(s['class']) < 0) classes.push(s['class']); });
    var per = classes.map(function (c) {
      var a = L.filter(function (s) { return s['class'] === c; }), g = a.filter(function (s) { return girl(s, X); }).length;
      return { c: c, n: a.length, g: g, b: a.length - g };
    });
    var maxN = Math.max.apply(null, per.map(function (p) { return p.n; }).concat([1]));
    var todo = [
      ['check', 'তথ্য যাচাই বাকি', L.filter(function (s) { return s.needs_check == 1; }).length, 'verify'],
      ['nophoto', 'ছবি নেই', L.filter(function (s) { return !s.photo; }).length, 'photo'],
      ['nomobile', 'মোবাইল নম্বর নেই', L.filter(function (s) { return !String(s.mobile || '').replace(/\D/g, ''); }).length, 'phone'],
      ['nodob', 'জন্ম তারিখ নেই', L.filter(function (s) { return !s.dob; }).length, 'cal']
    ];
    var dateLine = BN_DAY[now.getDay()] + ', ' + toBn(now.getDate()) + ' ' + BN_MONTH[now.getMonth()] + ' ' + toBn(now.getFullYear());

    document.getElementById('pacts').innerHTML =
      '<button class="btn" data-go="attend">' + X.ic('cal') + 'হাজিরা নিন</button>' +
      '<button class="btn" data-go="print">' + X.ic('print') + 'কার্ড প্রিন্ট</button>' +
      '<button class="btn pri" id="d-add">' + X.ic('plus') + 'নতুন শিক্ষার্থী</button>';

    m.innerHTML =
      '<section class="d-hero">' +
        '<div class="d-hero-l"><p class="d-date">' + dateLine + '</p>' +
          '<div class="d-total"><b>' + toBn(L.length) + '</b><span>জন শিক্ষার্থী</span></div>' +
          '<div class="d-split"><span><i class="dot b"></i>ছাত্র ' + toBn(nBoy) + '</span><span><i class="dot g"></i>ছাত্রী ' + toBn(nGirl) + '</span>' +
          '<span>শ্রেণি ' + toBn(classes.length) + '</span><span id="d-tch">শিক্ষক ও কর্মচারী …</span></div></div>' +
        '<div class="d-hero-r" id="d-att"><div class="d-att-empty">হাজিরার তথ্য আসছে…</div></div>' +
        '<svg class="d-arch" viewBox="0 0 200 240" aria-hidden="true"><path d="M20 240V110C20 55 60 18 100 6c40 12 80 49 80 104v130"/><path d="M50 240V118c0-38 24-66 50-76 26 10 50 38 50 76v122"/></svg>' +
      '</section>' +

      '<div class="d-grid">' +
        '<section class="panel d-classes"><div class="d-h"><h3>শ্রেণিভিত্তিক শিক্ষার্থী</h3><span class="d-legend"><i class="dot b"></i>ছাত্র <i class="dot g"></i>ছাত্রী</span></div>' +
          '<div class="d-bars">' + per.map(function (p) {
            return '<button class="d-bar" data-cls="' + esc(p.c) + '" title="' + esc(p.c) + ': ছাত্র ' + toBn(p.b) + ', ছাত্রী ' + toBn(p.g) + '">' +
              '<b>' + toBn(p.n) + '</b><span class="col" style="height:' + Math.max(4, Math.round(p.n / maxN * 100)) + '%">' +
              '<i class="g" style="height:' + (p.n ? (p.g / p.n * 100).toFixed(1) : 0) + '%"></i></span><em>' + esc(p.c) + '</em></button>';
          }).join('') + '</div></section>' +

        '<section class="panel d-todo"><div class="d-h"><h3>যে কাজগুলো বাকি</h3></div><ul id="d-todo">' +
          todo.map(function (t) {
            return '<li class="' + (t[2] ? '' : 'ok') + '"><button data-todo="' + t[0] + '">' + X.ic(t[3]) + '<span>' + t[1] + '</span><b>' + (t[2] ? toBn(t[2]) : '✓') + '</b></button></li>';
          }).join('') + '</ul></section>' +

        '<section class="panel d-cert" id="d-cert"><div class="d-h"><h3>প্রত্যয়ন পত্র</h3><button class="lnk" id="d-certlist">সব দেখুন</button></div><p class="help">লোড হচ্ছে…</p></section>' +
        '<section class="panel d-sys" id="d-sys"><div class="d-h"><h3>সাম্প্রতিক কাজ</h3></div><p class="help">লোড হচ্ছে…</p></section>' +
      '</div>';

    m.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { X.go(b.dataset.go); }; });
    document.querySelectorAll('#pacts [data-go]').forEach(function (b) { b.onclick = function () { X.go(b.dataset.go); }; });
    document.getElementById('d-add').onclick = function () { X.addStudent(); };
    m.querySelectorAll('[data-cls]').forEach(function (b) { b.onclick = function () { S.fClass = b.dataset.cls; S.fStatus = ''; S.q = ''; X.go('students'); }; });
    m.querySelectorAll('[data-todo]').forEach(function (b) {
      b.onclick = function () {
        var k = b.dataset.todo;
        if (k === 'dups') { X.go('data'); setTimeout(function () { var d = document.getElementById('dupopen'); if (d) d.click(); }, 400); return; }
        if (k === 'pass') { X.go('system'); return; }
        S.fClass = ''; S.q = ''; S.fStatus = k;
        X.go('students');
      };
    });
    document.getElementById('d-certlist').onclick = function () { X.openCertRegister(); };

    X.api('dash').then(function (d) { fill(X, d, L); }).catch(function () {
      ['d-att', 'd-cert', 'd-sys'].forEach(function (id) { var e = document.getElementById(id); if (e) e.querySelector('.help, .d-att-empty').textContent = 'তথ্য আনা যায়নি'; });
    });
  }

  function fill(X, d, L) {
    var esc = X.esc, toBn = X.toBn;
    var tch = document.getElementById('d-tch'); if (tch) tch.textContent = 'শিক্ষক ও কর্মচারী ' + toBn(d.teachers || 0);
    // attendance
    var att = document.getElementById('d-att');
    if (att) {
      var days = d.attendance || [], today = days.length ? days[days.length - 1].present : 0, total = L.length || 1;
      var mx = Math.max.apply(null, days.map(function (x) { return x.present; }).concat([1]));
      att.innerHTML = '<div class="d-att">' + ring(today / total) +
        '<div class="d-att-n"><b>' + toBn(today) + '</b><span>আজ উপস্থিত</span><small>' + (today ? toBn(Math.round(today / total * 100)) + '% শিক্ষার্থী' : 'আজ এখনো হাজিরা নেওয়া হয়নি') + '</small></div></div>' +
        '<div class="d-week" aria-label="গত ৭ দিনের উপস্থিতি">' + days.map(function (x) {
          var dt = new Date(x.day + 'T00:00:00');
          return '<span title="' + toBn(x.day) + ': ' + toBn(x.present) + ' জন"><i style="height:' + Math.max(3, Math.round(x.present / mx * 100)) + '%"></i><em>' + BN_DAY_S[dt.getDay()] + '</em></span>';
        }).join('') + '</div>';
    }
    // extra to-do rows from the server
    var ul = document.getElementById('d-todo');
    if (ul) {
      var extra = [['dups', 'সম্ভাব্য ডুপ্লিকেট জোড়া', d.dup_pairs || 0, 'users']];
      var lastB = d.last_backup ? (Date.now() - new Date(String(d.last_backup).replace(' ', 'T')).getTime()) / 86400000 : 99;
      extra.push(['pass', lastB > 2 ? 'ব্যাকআপ নেওয়া দরকার' : 'শেষ ব্যাকআপ ' + ago(d.last_backup, X), lastB > 2 ? 1 : 0, 'shield']);
      if (d.default_password) extra.push(['pass', 'অ্যাডমিন পাসওয়ার্ড বদলান', 1, 'shield']);
      ul.insertAdjacentHTML('beforeend', extra.map(function (t) {
        var badge = t[0] === 'dups' ? (t[2] ? toBn(t[2]) : '✓') : (t[2] ? '!' : '✓');
        return '<li class="' + (t[2] ? '' : 'ok') + '"><button data-todo="' + t[0] + '">' + X.ic(t[3]) + '<span>' + esc(t[1]) + '</span><b>' + badge + '</b></button></li>';
      }).join(''));
      ul.querySelectorAll('[data-todo=dups],[data-todo=pass]').forEach(function (b) {
        b.onclick = function () {
          if (b.dataset.todo === 'dups') { X.go('data'); setTimeout(function () { var e = document.getElementById('dupopen'); if (e) e.click(); }, 500); }
          else X.go('system');
        };
      });
    }
    // certificates
    var c = document.getElementById('d-cert');
    if (c) {
      c.querySelector('.help').outerHTML = '<div class="d-cnum"><div><b>' + toBn(d.cert_month || 0) + '</b><span>এই মাসে</span></div><div><b>' + toBn(d.cert_total || 0) + '</b><span>মোট</span></div></div>' +
        ((d.cert_recent || []).length ? '<ul class="d-list">' + d.cert_recent.map(function (r) {
          return '<li><span><b>' + esc(r.name_bn || '') + '</b><small>' + esc(r.kind || '') + ' · ' + esc(r.memo || '') + '</small></span><em>' + esc(ago(r.issued_at, X)) + '</em></li>';
        }).join('') + '</ul>' : '<p class="help">এখনো কোনো প্রত্যয়ন দেওয়া হয়নি।</p>');
    }
    // recent activity
    var sy = document.getElementById('d-sys');
    if (sy) {
      var logs = d.logs || [];
      sy.querySelector('.help').outerHTML = logs.length ? '<ul class="d-list">' + logs.map(function (l) {
        return '<li><span><b>' + esc(LOG_BN[l.action] || (X.actBn && X.actBn[l.action]) || l.action || '') + '</b><small>' + esc(l.target || '') + '</small></span><em>' + esc(l.username || '') + ' · ' + esc(ago(l.at, X)) + '</em></li>';
      }).join('') + '</ul>' : '<p class="help">এখনো কোনো কাজের লগ নেই।</p>';
    }
  }

  function maint(X, title) {
    document.getElementById('pacts').innerHTML = '';
    document.getElementById('main').innerHTML =
      '<section class="panel d-maint"><svg viewBox="0 0 200 240" aria-hidden="true"><path d="M20 240V110C20 55 60 18 100 6c40 12 80 49 80 104v130"/></svg>' +
      '<h3>' + X.esc(title) + ' এখন রক্ষণাবেক্ষণে আছে</h3><p>এই অংশটি আপাতত বন্ধ রাখা হয়েছে। আগের কোনো তথ্য মুছে যায়নি, চালু হলে সব আগের মতোই পাবেন।</p>' +
      '<button class="btn pri" data-go="home">ড্যাশবোর্ডে ফিরে যান</button></section>';
    document.querySelector('.d-maint [data-go]').onclick = function () { X.go('home'); };
  }

  window.CMDash = { render: render, maint: maint };
})();
