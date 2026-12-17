/* CMAM ID card renderer — CR80 portrait, units = 0.1 mm (540 x 856) */
(function (global) {
  'use strict';
  var W = 540, H = 856;
  var F = { body: "SolaimanLipi, 'Hind Siliguri'", title: "SolaimanLipi, 'Hind Siliguri'" };
  function setFonts(body, title) { F.body = body; F.title = title; }
  var GREEN = '#0b5d2a', DARK = '#1d2a22';

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* ---------- shared defs (inserted once per document) ---------- */
  function starTile() {
    // 8-point star lattice tile, 64x64
    var s = '';
    var c = 32, r1 = 30, r2 = 13;
    var pts = [];
    for (var i = 0; i < 16; i++) {
      var a = Math.PI / 8 * i - Math.PI / 2;
      var r = i % 2 === 0 ? r1 : r2;
      pts.push((c + r * Math.cos(a)).toFixed(2) + ',' + (c + r * Math.sin(a)).toFixed(2));
    }
    s += '<polygon points="' + pts.join(' ') + '" fill="none" stroke="#043a17" stroke-opacity=".55" stroke-width="1.6"/>';
    s += '<rect x="19" y="19" width="26" height="26" fill="none" stroke="#2f8f4e" stroke-opacity=".45" stroke-width="1"/>';
    s += '<rect x="19" y="19" width="26" height="26" transform="rotate(45 32 32)" fill="none" stroke="#2f8f4e" stroke-opacity=".45" stroke-width="1"/>';
    s += '<path d="M0,0 L10,10 M64,0 L54,10 M0,64 L10,54 M64,64 L54,54" stroke="#043a17" stroke-opacity=".5" stroke-width="1.4"/>';
    s += '<path d="M32,0 V3 M32,61 V64 M0,32 H3 M61,32 H64" stroke="#043a17" stroke-opacity=".5" stroke-width="1.4"/>';
    return s;
  }

  function sharedDefs() {
    return '<svg class="cm-defs" width="0" height="0" style="position:absolute;width:0;height:0" aria-hidden="true"><defs>' +
      '<linearGradient id="cm-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8e7a8"/><stop offset=".28" stop-color="#d9b451"/><stop offset=".55" stop-color="#a97b1c"/><stop offset=".8" stop-color="#e2c169"/><stop offset="1" stop-color="#b8892a"/></linearGradient>' +
      '<linearGradient id="cm-goldH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b8892a" stop-opacity="0"/><stop offset=".25" stop-color="#c99a32"/><stop offset=".5" stop-color="#f6e3a1"/><stop offset=".75" stop-color="#c99a32"/><stop offset="1" stop-color="#b8892a" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="cm-goldS" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e3a1"/><stop offset=".45" stop-color="#c99a32"/><stop offset=".7" stop-color="#f1d98a"/><stop offset="1" stop-color="#a97b1c"/></linearGradient>' +
      '<linearGradient id="cm-green" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f6b39"/><stop offset="1" stop-color="#073a1f"/></linearGradient>' +
      '<linearGradient id="cm-greenR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#11743e"/><stop offset="1" stop-color="#08452a"/></linearGradient>' +
      '<radialGradient id="cm-glow" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="#ffffff" stop-opacity=".16"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="cm-mosqF" gradientUnits="userSpaceOnUse" x1="0" y1="330" x2="0" y2="600"><stop offset="0" stop-color="#b9e2c4" stop-opacity=".7"/><stop offset=".6" stop-color="#d9f0df" stop-opacity=".45"/><stop offset="1" stop-color="#f1faf3" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="cm-mosqB" gradientUnits="userSpaceOnUse" x1="0" y1="450" x2="0" y2="680"><stop offset="0" stop-color="#b9e2c4" stop-opacity=".65"/><stop offset=".6" stop-color="#d9f0df" stop-opacity=".4"/><stop offset="1" stop-color="#f1faf3" stop-opacity="0"/></linearGradient>' +
      '<pattern id="cm-star" patternUnits="userSpaceOnUse" width="64" height="64">' + starTile() + '</pattern>' +
      '<filter id="cm-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#06331b" flood-opacity=".22"/></filter>' +
      '<clipPath id="cm-photoClip"><rect x="181" y="319" width="178" height="229" rx="10"/></clipPath>' +
      '</defs></svg>';
  }

  /* ---------- decorative pieces ---------- */
  function onion(cx, baseY, r, spire) {
    var d = 'M' + (cx - r) + ',' + baseY +
      ' C' + (cx - r) + ',' + (baseY - r * 1.15) + ' ' + (cx - r * 0.15) + ',' + (baseY - r * 1.25) + ' ' + cx + ',' + (baseY - r * 1.85) +
      ' C' + (cx + r * 0.15) + ',' + (baseY - r * 1.25) + ' ' + (cx + r) + ',' + (baseY - r * 1.15) + ' ' + (cx + r) + ',' + baseY + ' Z';
    var s = '<path d="' + d + '"/>';
    if (spire) s += '<rect x="' + (cx - 1.2) + '" y="' + (baseY - r * 1.85 - spire) + '" width="2.4" height="' + spire + '"/>' +
      '<circle cx="' + cx + '" cy="' + (baseY - r * 1.85 - spire - 3) + '" r="3.2"/>';
    return s;
  }
  function minaret(x, top, base, w) {
    var s = '';
    s += '<rect x="' + (x - w / 2) + '" y="' + (top + w * 1.6) + '" width="' + w + '" height="' + (base - top - w * 1.6) + '"/>';
    s += '<rect x="' + (x - w * 0.85) + '" y="' + (top + w * 1.6) + '" width="' + (w * 1.7) + '" height="3"/>';
    s += '<rect x="' + (x - w * 0.8) + '" y="' + (top + w * 4.2) + '" width="' + (w * 1.6) + '" height="3"/>';
    s += '<rect x="' + (x - w * 0.75) + '" y="' + (top + w * 7) + '" width="' + (w * 1.5) + '" height="3"/>';
    s += onion(x, top + w * 1.6, w * 0.62, 10);
    return s;
  }
  function mosqueCluster(ox, base, flip, fill, sc) {
    sc = sc || 1;
    // drawn for left side in local coords 0..190, mirrored for right side
    var g = '';
    g += minaret(14, base - 250, base + 140, 11);
    g += minaret(176, base - 205, base + 140, 9);
    g += '<rect x="40" y="' + (base - 90) + '" width="102" height="230"/>';
    g += onion(91, base - 90, 46, 14);
    g += '<rect x="122" y="' + (base - 48) + '" width="48" height="190"/>';
    g += onion(146, base - 48, 22, 9);
    g += '<rect x="24" y="' + (base - 40) + '" width="30" height="180"/>';
    g += onion(39, base - 40, 14, 7);
    g += '<rect x="-30" y="' + (base - 6) + '" width="60" height="150"/>';
    g += onion(-8, base - 6, 18, 8);
    var tr = 'translate(' + ox + ',' + base + ') scale(' + (flip ? -sc : sc) + ',' + sc + ') translate(0,' + (-base) + ')';
    return '<g transform="' + tr + '" fill="url(#' + fill + ')">' + g + '</g>';
  }

  function logoPlaceholder() {
    var s = '<g>';
    s += '<circle cx="270" cy="96" r="60" fill="#ffffff" stroke="' + GREEN + '" stroke-width="4"/>';
    // laurels
    var leaves = '';
    for (var i = 0; i < 7; i++) {
      var a = (200 - i * 16) * Math.PI / 180;
      var lx = 270 + 70 * Math.cos(a), ly = 104 + 62 * Math.sin(a);
      var rot = (200 - i * 16) + 90 + 25;
      leaves += '<ellipse cx="' + lx.toFixed(1) + '" cy="' + ly.toFixed(1) + '" rx="4.2" ry="10" transform="rotate(' + rot + ' ' + lx.toFixed(1) + ' ' + ly.toFixed(1) + ')"/>';
    }
    s += '<g fill="#2e8b45">' + leaves + '</g>';
    s += '<g fill="#2e8b45" transform="translate(540,0) scale(-1,1)">' + leaves + '</g>';
    // book
    s += '<path d="M226,118 C240,110 256,110 270,117 L270,82 C256,75 240,75 226,82 Z" fill="url(#cm-gold)" stroke="' + GREEN + '" stroke-width="2.4"/>';
    s += '<path d="M314,118 C300,110 284,110 270,117 L270,82 C284,75 300,75 314,82 Z" fill="url(#cm-gold)" stroke="' + GREEN + '" stroke-width="2.4"/>';
    s += '<path d="M222,122 C240,113 256,114 270,121 C284,114 300,113 318,122" fill="none" stroke="' + GREEN + '" stroke-width="3"/>';
    s += '<g stroke="#8a5f08" stroke-width="1.3" opacity=".8"><path d="M233,90 C243,86 253,86 263,90 M233,98 C243,94 253,94 263,98 M233,106 C243,102 253,102 263,106 M277,90 C287,86 297,86 307,90 M277,98 C287,94 297,94 307,98 M277,106 C287,102 297,102 307,106" fill="none"/></g>';
    // minaret
    s += '<g fill="' + GREEN + '">' + '<rect x="266" y="55" width="8" height="26"/>' + onion(270, 56, 6, 0) +
      '<path d="M270,30 a6,6 0 1,0 5,9 a4.6,4.6 0 1,1 -5,-9 Z"/></g>';
    // ribbon
    s += '<path d="M200,134 L214,138 L214,162 L200,160 L207,147 Z" fill="#064d1f"/>';
    s += '<path d="M340,134 L326,138 L326,162 L340,160 L333,147 Z" fill="#064d1f"/>';
    s += '<path d="M212,136 Q270,128 328,136 L328,160 Q270,152 212,160 Z" fill="url(#cm-green)"/>';
    s += '<text x="270" y="154.5" text-anchor="middle" font-family="Poppins" font-weight="600" font-size="19" fill="#fff" letter-spacing="1">CMAM</text>';
    s += '</g>';
    return s;
  }

  function signaturePlaceholder() {
    return '<path d="M222,700 C232,676 262,660 270,668 C278,676 246,702 238,696 C230,690 270,672 286,676 C296,679 284,694 292,692 C300,690 306,680 312,682 C318,684 310,694 318,692 C328,689 346,676 362,672 M262,690 C290,688 320,684 352,678" fill="none" stroke="#111" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>';
  }

  var ICONS = {
    pin: '<path d="M0,-11 C-6.2,-11 -9.5,-6.6 -9.5,-2.4 C-9.5,4 0,11.5 0,11.5 C0,11.5 9.5,4 9.5,-2.4 C9.5,-6.6 6.2,-11 0,-11 Z" fill="#fff"/><circle cx="0" cy="-2.6" r="3.4" fill="' + GREEN + '"/>',
    phone: '<g transform="translate(-11,-11) scale(0.92)"><path fill="#fff" d="M6.6 10.8c1.4 2.8 3.8 5.1 6.6 6.6l2.2-2.2c.3-.3.7-.4 1-.2 1.1.4 2.3.6 3.6.6.6 0 1 .4 1 1V20c0 .6-.4 1-1 1-9.4 0-17-7.6-17-17 0-.6.4-1 1-1h3.5c.6 0 1 .4 1 1 0 1.3.2 2.5.6 3.6.1.3 0 .7-.2 1L6.6 10.8z"/></g>',
    mail: '<rect x="-10" y="-7" width="20" height="14" rx="1.5" fill="none" stroke="#fff" stroke-width="2"/><path d="M-10,-6 L0,1.5 L10,-6" fill="none" stroke="#fff" stroke-width="2"/>',
    web: '<g fill="none" stroke="#fff" stroke-width="1.8"><circle r="10"/><ellipse rx="4.4" ry="10"/><path d="M-10,0 H10 M-8.6,-5 H8.6 M-8.6,5 H8.6"/></g>'
  };

  var TX = '#16241c', LB = '#5f6d64', EM = '#0b4f2b';
  function topBand(h) {
    return '<rect x="-40" y="-40" width="620" height="' + h + '" fill="url(#cm-green)"/>' +
      '<rect x="-40" y="-40" width="620" height="' + h + '" fill="url(#cm-star)" opacity=".45"/>' +
      '<rect x="-40" y="-40" width="620" height="' + h + '" fill="url(#cm-glow)"/>';
  }
  function bottomBand(top, mid, slogan) {
    var curve = function (dy) { return 'M-40,' + (top + dy) + ' L0,' + (top + dy) + ' C120,' + (mid - 6 + dy) + ' 420,' + (mid - 6 + dy) + ' 540,' + (top + dy) + ' L580,' + (top + dy); };
    var s = '<path d="' + curve(0) + ' L580,900 L-40,900 Z" fill="url(#cm-green)"/>';
    s += '<path d="' + curve(0) + ' L580,900 L-40,900 Z" fill="url(#cm-star)" opacity=".3"/>';
    s += '<path d="' + curve(-1) + '" fill="none" stroke="url(#cm-gold)" stroke-width="5"/>';
    s += '<path d="' + curve(-10) + '" fill="none" stroke="url(#cm-gold)" stroke-width="1.4" opacity=".9"/>';
    return s;
  }
  function diamond(x, y, r, fill) { return '<path d="M' + x + ',' + (y - r) + ' L' + (x + r) + ',' + y + ' L' + x + ',' + (y + r) + ' L' + (x - r) + ',' + y + ' Z" fill="' + (fill || 'url(#cm-goldS)') + '"/>'; }

  /* ---------- FRONT ---------- */
  function front(d, cfg, opt) {
    opt = opt || {};
    var b = opt.bleed || 0;
    var s = '<svg xmlns="http://www.w3.org/2000/svg" class="card-svg" viewBox="' + (-b) + ' ' + (-b) + ' ' + (W + 2 * b) + ' ' + (H + 2 * b) + '">';
    s += '<rect x="-40" y="-40" width="620" height="936" fill="#fff"/>';
    s += topBand(300);
    var dome = 'M-40,212 L0,212 C55,210 104,190 140,142 C176,94 226,58 270,24 C314,58 364,94 400,142 C436,190 485,210 540,212 L580,212';
    s += '<path d="' + dome + ' L580,900 L-40,900 Z" fill="#fff"/>';
    s += mosqueCluster(2, 520, false, 'cm-mosqF', 0.72) + mosqueCluster(538, 520, true, 'cm-mosqF', 0.72);
    s += '<path d="' + dome + '" fill="none" stroke="url(#cm-gold)" stroke-width="7"/>';
    s += '<path d="' + dome + '" fill="none" stroke="url(#cm-gold)" stroke-width="1.3" transform="translate(0,10)" opacity=".85"/>';
    if (cfg.logo) s += '<image href="' + cfg.logo + '" x="190" y="32" width="160" height="136" preserveAspectRatio="xMidYMid meet"/>';
    else s += logoPlaceholder();
    s += '<text x="270" y="219" text-anchor="middle" font-family="' + F.title + '" font-weight="900" font-size="45" fill="' + EM + '" data-fit="460">' + esc(cfg.name1) + '</text>';
    s += '<text x="270" y="267" text-anchor="middle" font-family="' + F.title + '" font-weight="900" font-size="45" fill="' + EM + '" data-fit="460">' + esc(cfg.name2) + '</text>';
    s += '<rect x="40" y="293.6" width="80" height="1.8" fill="url(#cm-goldH)"/><rect x="420" y="293.6" width="80" height="1.8" fill="url(#cm-goldH)"/>' + diamond(120, 294.5, 3.5) + diamond(420, 294.5, 3.5);
    s += '<text x="270" y="301" text-anchor="middle" font-family="' + F.body + '" font-weight="600" font-size="20" fill="#34443a" data-fit="280">' + esc(cfg.address) + '</text>';
    // photo
    s += '<rect x="175" y="313" width="190" height="241" rx="15" fill="url(#cm-goldS)" filter="url(#cm-shadow)"/>';
    s += '<rect x="179" y="317" width="182" height="233" rx="12" fill="#fff"/>';
    s += '<rect x="181" y="319" width="178" height="229" rx="10" fill="#1e88e5"/>';
    if (d.photo) s += '<image href="' + esc(d.photo) + '" x="181" y="319" width="178" height="229" preserveAspectRatio="xMidYMid slice" clip-path="url(#cm-photoClip)"/>';
    else s += '<text x="270" y="440" text-anchor="middle" font-family="' + F.body + '" font-weight="600" font-size="20" fill="#fff">ছবি নেই</text>';
    // name plate
    s += '<rect x="28" y="588.3" width="52" height="1.6" fill="url(#cm-goldH)"/><rect x="460" y="588.3" width="52" height="1.6" fill="url(#cm-goldH)"/>';
    s += '<rect x="80" y="566" width="380" height="46" rx="23" fill="url(#cm-greenR)" stroke="url(#cm-gold)" stroke-width="2.6" filter="url(#cm-shadow)"/>';
    s += diamond(80, 589, 5) + diamond(460, 589, 5);
    s += '<text x="270" y="598" text-anchor="middle" font-family="' + F.body + '" font-weight="700" font-size="28" fill="#fff" data-fit="330">' + esc(d.name) + '</text>';
    // details
    var rows = [['স্টুডেন্ট আইডি', d.id], ['শ্রেণি', d.cls], ['রোল নং', d.roll], ['শিক্ষাবর্ষ', d.session], ['মোবাইল', d.mobile]];
    var y0 = 642, dy = 27;
    rows.forEach(function (r, i) {
      var y = y0 + i * dy, v = r[1] == null ? '' : String(r[1]);
      var latin = /^[\x00-\x7F\u2013\u2014 ]*$/.test(v);
      if (i) s += '<rect x="66" y="' + (y - 21) + '" width="408" height=".8" fill="#e3ebe5"/>';
      s += '<text x="68" y="' + y + '" font-family="' + F.body + '" font-weight="500" font-size="19" fill="' + LB + '">' + r[0] + '</text>';
      s += '<text x="222" y="' + y + '" font-family="' + F.body + '" font-weight="700" font-size="19" fill="#b38a2a">:</text>';
      s += '<text x="242" y="' + y + '" font-family="' + (latin ? 'Poppins' : F.body) + '" font-weight="600" font-size="' + (latin ? 19 : 20) + '" fill="' + TX + '" data-fit="232">' + esc(v) + '</text>';
    });
    s += bottomBand(790, 818);
    s += '<text x="270" y="843" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="17" fill="#f3e3b0" letter-spacing=".4" data-fit="300">' + esc(cfg.slogan) + '</text>';
    s += diamond(150, 837.5, 3, '#d9b451') + diamond(390, 837.5, 3, '#d9b451');
    s += '</svg>';
    return s;
  }

  /* ---------- BACK ---------- */
  function back(cfg, opt) {
    opt = opt || {};
    var b = opt.bleed || 0;
    var s = '<svg xmlns="http://www.w3.org/2000/svg" class="card-svg" viewBox="' + (-b) + ' ' + (-b) + ' ' + (W + 2 * b) + ' ' + (H + 2 * b) + '">';
    s += '<rect x="-40" y="-40" width="620" height="936" fill="#fff"/>';
    s += topBand(240);
    var arch = 'M-40,178 L0,176 Q270,70 540,176 L580,178';
    s += '<path d="' + arch + ' L580,900 L-40,900 Z" fill="#fff"/>';
    s += mosqueCluster(2, 625, false, 'cm-mosqB', 0.68) + mosqueCluster(538, 625, true, 'cm-mosqB', 0.68);
    s += '<path d="' + arch + '" fill="none" stroke="url(#cm-gold)" stroke-width="7"/>';
    s += '<path d="' + arch + '" fill="none" stroke="url(#cm-gold)" stroke-width="1.3" transform="translate(0,10)" opacity=".85"/>';
    s += '<image href="' + (global.CM_BISMILLAH || 'assets/bismillah.png') + '" x="70" y="38" width="400" height="58.3" preserveAspectRatio="xMidYMid meet"/>';
    s += '<text x="270" y="184" text-anchor="middle" font-family="' + F.body + '" font-weight="600" font-size="22" fill="' + EM + '" data-fit="410">' + esc(cfg.quote1) + '</text>';
    s += '<text x="270" y="212" text-anchor="middle" font-family="' + F.body + '" font-weight="600" font-size="22" fill="' + EM + '" data-fit="410">' + esc(cfg.quote2) + '</text>';
    s += '<rect x="90" y="234.2" width="160" height="1.6" fill="url(#cm-goldH)"/><rect x="290" y="234.2" width="160" height="1.6" fill="url(#cm-goldH)"/>' + diamond(270, 235, 7) + diamond(254, 235, 3) + diamond(286, 235, 3);
    var rows = [['pin', cfg.address, F.body, 600, 22], ['phone', cfg.phone, 'Poppins', 500, 21], ['mail', cfg.email, 'Poppins', 500, 21], ['web', cfg.web, 'Poppins', 500, 21]];
    rows.forEach(function (r, i) {
      var y = 282 + i * 43;
      s += '<circle cx="86" cy="' + (y - 7) + '" r="17" fill="url(#cm-greenR)" stroke="url(#cm-gold)" stroke-width="1.6"/>';
      s += '<g transform="translate(86,' + (y - 7) + ') scale(.9)">' + ICONS[r[0]] + '</g>';
      s += '<text x="118" y="' + y + '" font-family="' + r[2] + '" font-weight="' + r[3] + '" font-size="' + r[4] + '" fill="' + TX + '" data-fit="370">' + esc(r[1]) + '</text>';
    });
    s += '<rect x="200" y="440" width="140" height="140" rx="14" fill="#fff" stroke="url(#cm-goldS)" stroke-width="3" filter="url(#cm-shadow)"/>';
    if (cfg.qr) s += '<image href="' + cfg.qr + '" x="212" y="452" width="116" height="116" preserveAspectRatio="xMidYMid meet"/>';
    s += '<rect x="96" y="598" width="348" height="58" rx="14" fill="#eef7f0" stroke="#cfe6d5" stroke-width="1.2"/>';
    s += '<text x="270" y="622" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="18" fill="#2b3a31" data-fit="320">' + esc(cfg.notice1) + '</text>';
    s += '<text x="270" y="645" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="18" fill="#2b3a31" data-fit="320">' + esc(cfg.notice2) + '</text>';
    if (cfg.signature) s += '<image href="' + cfg.signature + '" x="190" y="660" width="160" height="56" preserveAspectRatio="xMidYMid meet"/>';
    else s += signaturePlaceholder();
    s += '<rect x="170" y="717.2" width="200" height="1.6" fill="url(#cm-goldH)"/>';
    s += '<text x="270" y="744" text-anchor="middle" font-family="' + F.body + '" font-weight="700" font-size="24" fill="' + EM + '">' + esc(cfg.principal) + '</text>';
    s += '<text x="270" y="768" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="18" fill="#3d5246" data-fit="380">' + esc(cfg.name1 + ' ' + cfg.name2) + '</text>';
    s += bottomBand(800, 830);
    s += '</svg>';
    return s;
  }

  /* shrink any text marked data-fit that is wider than allowed */
  function fitTexts(root) {
    var els = root.querySelectorAll('text[data-fit]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i], max = +el.getAttribute('data-fit');
      el.removeAttribute('textLength');
      var w = 0;
      try { w = el.getComputedTextLength(); } catch (e) { }
      if (w > max) { el.setAttribute('textLength', max); el.setAttribute('lengthAdjust', 'spacingAndGlyphs'); }
    }
  }

  global.CMCard = { setFonts: setFonts, front: front, back: back, sharedDefs: sharedDefs, fitTexts: fitTexts, W: W, H: H };
})(window);
