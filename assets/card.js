/* CMAM ID card renderer — CR80 portrait, units = 0.1 mm (540 x 856) */
(function (global) {
  'use strict';
  var W = 540, H = 856;
  var F = { body: "SolaimanLipi, 'Hind Siliguri'", title: "'Baloo Da 2', SolaimanLipi" };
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

  function archPath(x, y, w, h, ah) {
    return 'M' + x + ',' + (y + h) + ' L' + x + ',' + (y + ah) + ' C' + x + ',' + (y + ah * 0.42) + ' ' + (x + w * 0.27) + ',' + (y + ah * 0.14) + ' ' + (x + w / 2) + ',' + y +
      ' C' + (x + w * 0.73) + ',' + (y + ah * 0.14) + ' ' + (x + w) + ',' + (y + ah * 0.42) + ' ' + (x + w) + ',' + (y + ah) + ' L' + (x + w) + ',' + (y + h) + ' Z';
  }
  var PH = { x: 186, y: 352, w: 168, h: 212, ah: 58 };
  function sharedDefs() {
    return '<svg class="cm-defs" width="0" height="0" style="position:absolute;width:0;height:0" aria-hidden="true"><defs>' +
      '<linearGradient id="cm-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f8e7a8"/><stop offset=".28" stop-color="#d9b451"/><stop offset=".55" stop-color="#a97b1c"/><stop offset=".8" stop-color="#e2c169"/><stop offset="1" stop-color="#b8892a"/></linearGradient>' +
      '<linearGradient id="cm-goldH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b8892a" stop-opacity="0"/><stop offset=".25" stop-color="#c99a32"/><stop offset=".5" stop-color="#f6e3a1"/><stop offset=".75" stop-color="#c99a32"/><stop offset="1" stop-color="#b8892a" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="cm-goldS" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6e3a1"/><stop offset=".45" stop-color="#c99a32"/><stop offset=".7" stop-color="#f1d98a"/><stop offset="1" stop-color="#a97b1c"/></linearGradient>' +
      '<linearGradient id="cm-green" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0f6b39"/><stop offset="1" stop-color="#073a1f"/></linearGradient>' +
      '<linearGradient id="cm-greenR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#11743e"/><stop offset="1" stop-color="#08452a"/></linearGradient>' +
      '<linearGradient id="cm-glowW" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fffdf8" stop-opacity="0"/><stop offset=".7" stop-color="#fffdf8" stop-opacity=".2"/><stop offset="1" stop-color="#fffdf8" stop-opacity=".9"/></linearGradient>' +
      '<radialGradient id="cm-glow" cx=".5" cy=".35" r=".7"><stop offset="0" stop-color="#ffffff" stop-opacity=".16"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>' +
      '<linearGradient id="cm-mosqF" gradientUnits="userSpaceOnUse" x1="0" y1="330" x2="0" y2="600"><stop offset="0" stop-color="#b9e2c4" stop-opacity=".7"/><stop offset=".6" stop-color="#d9f0df" stop-opacity=".45"/><stop offset="1" stop-color="#f1faf3" stop-opacity="0"/></linearGradient>' +
      '<linearGradient id="cm-mosqB" gradientUnits="userSpaceOnUse" x1="0" y1="450" x2="0" y2="680"><stop offset="0" stop-color="#b9e2c4" stop-opacity=".65"/><stop offset=".6" stop-color="#d9f0df" stop-opacity=".4"/><stop offset="1" stop-color="#f1faf3" stop-opacity="0"/></linearGradient>' +
      '<pattern id="cm-star" patternUnits="userSpaceOnUse" width="64" height="64">' + starTile() + '</pattern>' +
      '<pattern id="cm-starG" patternUnits="userSpaceOnUse" width="48" height="48"><g transform="scale(.75)">' + starTile().replace(/#043a17/g, '#b8892a').replace(/#2f8f4e/g, '#d9b451') + '</g></pattern>' +
      '<filter id="cm-shadow" x="-20%" y="-20%" width="140%" height="140%"><feDropShadow dx="0" dy="4" stdDeviation="6" flood-color="#06331b" flood-opacity=".22"/></filter>' +
      '<clipPath id="cm-photoClip"><rect x="184" y="316" width="172" height="172" rx="12"/></clipPath>' +
      '<clipPath id="cm-archClip"><path d="M178,520 V404 A92,92 0 0 1 362,404 V520 Z"/></clipPath>' +
      '<radialGradient id="cm-stBg" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#145a3c"/><stop offset=".65" stop-color="#0b3d29"/><stop offset="1" stop-color="#06271a"/></radialGradient>' +
      '<linearGradient id="cm-navy" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d3474"/><stop offset="1" stop-color="#0a1635"/></linearGradient>' +
      '<linearGradient id="cm-navyR" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#223c86"/><stop offset="1" stop-color="#0e1e4a"/></linearGradient>' +
      '<pattern id="cm-starN" patternUnits="userSpaceOnUse" width="64" height="64">' + starTile().replace(/#043a17/g, '#050d24').replace(/#2f8f4e/g, '#4a64b0') + '</pattern>' +
      '<clipPath id="cm-domeClip"><path d="' + onionWin(RW.cx, RW.top, RW.w, RW.shoulder, RW.bottom) + '"/></clipPath>' +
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

  /* faint gold Islamic watermark: concentric mihrab arches + star rosette */
  function watermark(cx, cy, sc, op) {
    var g = '<g transform="translate(' + cx + ',' + cy + ') scale(' + sc + ')" fill="none" stroke="#c9a13b" opacity="' + op + '">';
    [0, 18, 36].forEach(function (k, i) {
      var w = 210 - k, h = 300 - k, ah = 120 - k * 0.6;
      g += '<path d="' + archPath(-w, -h, w * 2, h * 2 + 40, ah) + '" stroke-width="' + (i === 0 ? 2.2 : 1.2) + '"/>';
    });
    // rosette
    var pts = [];
    for (var i = 0; i < 32; i++) { var a = Math.PI / 16 * i, r = i % 2 ? 46 : 92; pts.push((r * Math.sin(a)).toFixed(1) + ',' + (-r * Math.cos(a)).toFixed(1)); }
    g += '<polygon points="' + pts.join(' ') + '" stroke-width="1.4"/>';
    g += '<circle r="104" stroke-width="1"/><circle r="38" stroke-width="1"/>';
    for (var j = 0; j < 8; j++) g += '<rect x="-58" y="-58" width="116" height="116" transform="rotate(' + (j * 11.25) + ')" stroke-width=".8"/>';
    // lattice lines inside arch
    for (var y = -150; y <= 260; y += 34) g += '<path d="M-150,' + y + ' L150,' + (y + 60) + ' M150,' + y + ' L-150,' + (y + 60) + '" stroke-width=".5" opacity=".35"/>';
    g += '</g>';
    return g;
  }
  function cornerOrn(x, y, rot) {
    return '<g transform="translate(' + x + ',' + y + ') rotate(' + rot + ')" fill="none" stroke="url(#cm-goldS)" stroke-width="1.6">' +
      '<path d="M0,70 L0,10 Q0,0 10,0 L70,0"/><path d="M10,58 L10,18 Q10,10 18,10 L58,10" stroke-width=".9"/>' +
      '<path d="M22,22 m-6,0 l6,-6 l6,6 l-6,6 z" fill="url(#cm-goldS)" stroke="none"/></g>';
  }
  /* Islamic arched frame: gold lattice in the corners, white centre */
  function archFrame() {
    var A = archPath(34, 36, 472, 900, 146);
    var g = '<rect x="-40" y="-40" width="620" height="300" fill="url(#cm-starG)" opacity=".55"/>';
    g += '<rect x="-40" y="-40" width="620" height="300" fill="url(#cm-glowW)"/>';
    g += '<path d="' + A + '" fill="#fffdf8"/>';
    g += '<path d="' + A + '" fill="none" stroke="url(#cm-goldS)" stroke-width="2.6"/>';
    g += '<path d="' + archPath(42, 47, 456, 900, 138) + '" fill="none" stroke="url(#cm-goldS)" stroke-width=".9"/>';
    // finial at the arch top
    g += diamond(270, 36, 7) + '<circle cx="270" cy="36" r="2.2" fill="#fffdf8"/>';
    // side medallions
    [[34, 330], [506, 330], [34, 560], [506, 560]].forEach(function (p) { g += diamond(p[0], p[1], 5) ; });
    return g;
  }
  function footBar() {
    var top = function (dy) { return 'M-40,' + (818 + dy) + ' L0,' + (818 + dy) + ' Q270,' + (782 + dy) + ' 540,' + (818 + dy) + ' L580,' + (818 + dy); };
    var g = '<path d="' + top(0) + ' L580,900 L-40,900 Z" fill="url(#cm-green)"/>';
    g += '<path d="' + top(0) + ' L580,900 L-40,900 Z" fill="url(#cm-star)" opacity=".28"/>';
    g += '<path d="' + top(0) + '" fill="none" stroke="url(#cm-gold)" stroke-width="3.2"/>';
    g += '<path d="' + top(-8) + '" fill="none" stroke="url(#cm-gold)" stroke-width="1" opacity=".8"/>';
    // centre medallion
    var pts = [];
    for (var i = 0; i < 16; i++) { var an = Math.PI / 8 * i, r = i % 2 ? 7 : 14; pts.push((270 + r * Math.sin(an)).toFixed(1) + ',' + (800 - r * Math.cos(an)).toFixed(1)); }
    g += '<polygon points="' + pts.join(' ') + '" fill="url(#cm-goldS)"/><circle cx="270" cy="800" r="4.5" fill="#fffdf8"/>';
    return g;
  }
  function iconRow(kind) {
    var I = {
      user: '<circle cy="-3.5" r="4.2" fill="#fff"/><path d="M-7.5,7 C-7.5,1 7.5,1 7.5,7 Z" fill="#fff"/>',
      id: '<rect x="-8" y="-6" width="16" height="12" rx="2" fill="none" stroke="#fff" stroke-width="1.8"/><circle cx="-3" cy="-1" r="2" fill="#fff"/><path d="M1,-2 H5 M1,2 H5 M-6,3.5 H0" stroke="#fff" stroke-width="1.4"/>',
      book: '<path d="M-8,-5 Q-4,-7 0,-5 Q4,-7 8,-5 V6 Q4,4 0,6 Q-4,4 -8,6 Z" fill="none" stroke="#fff" stroke-width="1.7"/><path d="M0,-5 V6" stroke="#fff" stroke-width="1.4"/>',
      phone: ICONS.phone
    };
    return I[kind];
  }


  /* ---------- Code 128 (set C for digit pairs, set B otherwise) ---------- */
  var C128 = ['212222','222122','222221','121223','121322','131222','122213','122312','132212','221213','221312','231212','112232','122132','122231','113222','123122','123221','223211','221132','221231','213212','223112','312131','311222','321122','321221','312212','322112','322211','212123','212321','232121','111323','131123','131321','112313','132113','132311','211313','231113','231311','112133','112331','132131','113123','113321','133121','313121','211331','231131','213113','213311','213131','311123','311321','331121','312113','312311','332111','314111','221411','431111','111224','111422','121124','121421','141122','141221','112214','112412','122114','122411','142112','142211','241211','221114','413111','241112','134111','111242','121142','121241','114212','124112','124211','411212','421112','421211','212141','214121','412121','111143','111341','131141','114113','114311','411113','411311','113141','114131','311141','411131','211412','211214','211232','2331112'];
  function code128(txt) {
    txt = String(txt);
    var codes = [], digits = /^\d+$/.test(txt) && txt.length % 2 === 0;
    if (digits) { codes.push(105); for (var i = 0; i < txt.length; i += 2) codes.push(+txt.substr(i, 2)); }
    else { codes.push(104); for (var j = 0; j < txt.length; j++) { var c = txt.charCodeAt(j); codes.push(c >= 32 && c < 128 ? c - 32 : 0); } }
    var sum = codes[0]; for (var k = 1; k < codes.length; k++) sum += codes[k] * k;
    codes.push(sum % 103); codes.push(106);
    return codes.map(function (c) { return C128[c]; }).join('');
  }
  /* vertical barcode, reads bottom -> top; x0..x0+bw is bar length, y range y0..y1 */
  function vBarcode(txt, x0, bw, y0, y1) {
    var pat = code128(txt), mods = 0, i;
    for (i = 0; i < pat.length; i++) mods += +pat[i];
    var u = Math.min(2.4, (y1 - y0) / (mods + 20)), len = u * mods, y = y0 + (y1 - y0 + len) / 2, g = '';
    g += '<rect x="' + (x0 - 4) + '" y="' + (y - len - u * 10) + '" width="' + (bw + 8) + '" height="' + (len + u * 20) + '" rx="4" fill="#fff"/>';
    for (i = 0; i < pat.length; i++) { var w = +pat[i] * u; if (i % 2 === 0) g += '<rect x="' + x0 + '" y="' + (y - w).toFixed(2) + '" width="' + bw + '" height="' + w.toFixed(2) + '" fill="#111"/>'; y -= w; }
    return g;
  }

  /* ---------- FRONT ---------- */
  function frontA(d, cfg, opt, noSig) {
    opt = opt || {};
    var RY = noSig ? 618 : 606, RS = noSig ? 44 : 40;
    var b = opt.bleed || 0;
    var s = '<svg xmlns="http://www.w3.org/2000/svg" class="card-svg" viewBox="' + (-b) + ' ' + (-b) + ' ' + (W + 2 * b) + ' ' + (H + 2 * b) + '">';
    s += '<rect x="-40" y="-40" width="620" height="936" fill="#fffdf8"/>';
    s += archFrame();
    // header
    if (cfg.logo) s += '<image href="' + cfg.logo + '" x="222" y="46" width="96" height="86" preserveAspectRatio="xMidYMid meet"/>';
    else s += '<g transform="translate(270,90) scale(.62) translate(-270,-98)">' + logoPlaceholder() + '</g>';
    s += '<text x="270" y="177" text-anchor="middle" font-family="' + F.title + '" font-weight="800" font-size="39" fill="' + EM + '" data-fit="430">' + esc(cfg.name1) + '</text>';
    s += '<text x="270" y="223" text-anchor="middle" font-family="' + F.title + '" font-weight="800" font-size="39" fill="' + EM + '" data-fit="430">' + esc(cfg.name2) + '</text>';
    s += '<rect x="60" y="242.2" width="72" height="1.6" fill="url(#cm-goldH)"/><rect x="408" y="242.2" width="72" height="1.6" fill="url(#cm-goldH)"/>';
    s += '<text x="270" y="249" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="19.5" fill="#55625a" data-fit="268">' + esc(cfg.address) + '</text>';
    s += '<rect x="150" y="261" width="240" height="32" rx="16" fill="url(#cm-greenR)" stroke="url(#cm-gold)" stroke-width="1.8"/>';
    s += diamond(138, 277, 3.5) + diamond(402, 277, 3.5);
    s += '<text x="270" y="284" text-anchor="middle" font-family="' + F.body + '" font-weight="700" font-size="20" fill="#fff" letter-spacing=".5">' + esc(d.title || cfg.card_title || 'শিক্ষার্থী পরিচয়পত্র') + '</text>';
    // square photo, gold frame with corner brackets
    var px = 184, py = 316, pw = 172;
    s += '<rect x="' + (px - 7) + '" y="' + (py - 7) + '" width="' + (pw + 14) + '" height="' + (pw + 14) + '" rx="17" fill="url(#cm-goldS)" filter="url(#cm-shadow)"/>';
    s += '<rect x="' + (px - 3) + '" y="' + (py - 3) + '" width="' + (pw + 6) + '" height="' + (pw + 6) + '" rx="14" fill="#fff"/>';
    s += '<rect x="' + px + '" y="' + py + '" width="' + pw + '" height="' + pw + '" rx="12" fill="#1e88e5"/>';
    if (d.photo) {
      // per-student photo position: "dx,dy,zoom" (card units, zoom 1 = fit width)
      var pp = String(d.pos || '').split(',').map(Number), dx = pp[0] || 0, dy = pp[1] || 0, z = pp[2] > 0 ? pp[2] : 1;
      var iw = pw * z, ih = pw * 1.29 * z;
      s += '<g clip-path="url(#cm-photoClip)"><image data-photo="1" href="' + esc(d.photo) + '" x="' + (px + dx - (iw - pw) / 2).toFixed(1) + '" y="' + (py - 2 + dy - (iw - pw) * 0.3).toFixed(1) + '" width="' + iw.toFixed(1) + '" height="' + ih.toFixed(1) + '" preserveAspectRatio="xMidYMin slice"/></g>';
    }
    else s += '<text x="270" y="' + (py + 100) + '" text-anchor="middle" font-family="' + F.body + '" font-weight="600" font-size="22" fill="#fff">ছবি নেই</text>';
    var br = function (x, y, sx, sy) { return '<path d="M' + x + ',' + (y + sy * 26) + ' L' + x + ',' + y + ' L' + (x + sx * 26) + ',' + y + '" fill="none" stroke="url(#cm-goldS)" stroke-width="2.4"/>'; };
    s += br(px - 14, py - 14, 1, 1) + br(px + pw + 14, py - 14, -1, 1) + br(px - 14, py + pw + 14, 1, -1) + br(px + pw + 14, py + pw + 14, -1, -1);
    // vertical barcode (student ID) beside the photo, reads bottom to top
    if (d.id && cfg.front_code === 'qr' && global.qrcode) {
      // small QR with the student ID (phone cameras read it natively)
      var qq = global.qrcode(1, 'M'); qq.addData(String(d.id)); qq.make();
      var n = qq.getModuleCount(), qs = 92, m = qs / n, qx = 392, qy = 356, qd = '';
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (qq.isDark(r, c)) qd += 'M' + (qx + c * m).toFixed(2) + ',' + (qy + r * m).toFixed(2) + 'h' + m.toFixed(2) + 'v' + m.toFixed(2) + 'h-' + m.toFixed(2) + 'z';
      s += '<rect x="' + (qx - 9) + '" y="' + (qy - 9) + '" width="' + (qs + 18) + '" height="' + (qs + 18) + '" rx="8" fill="#fff" stroke="url(#cm-goldS)" stroke-width="1.6"/>';
      s += '<path d="' + qd + '" fill="#111" shape-rendering="crispEdges"/>';
      s += '<text x="' + (qx + qs / 2) + '" y="' + (qy + qs + 30) + '" text-anchor="middle" font-family="Poppins" font-weight="600" font-size="14.5" fill="' + TX + '" letter-spacing="1.5">' + esc(d.id) + '</text>';
    } else if (d.id && cfg.front_code !== 'none') {
      s += vBarcode(d.id, 396, 50, 306, 498);
      s += '<text transform="translate(466,402) rotate(-90)" text-anchor="middle" font-family="Poppins" font-weight="600" font-size="15" fill="' + TX + '" letter-spacing="2.5">' + esc(d.id) + '</text>';
    }
    // name
    s += '<text x="270" y="549" text-anchor="middle" font-family="' + F.body + '" font-weight="700" font-size="39" fill="' + EM + '" data-fit="450">' + esc(d.name) + '</text>';
    s += '<rect x="120" y="563.2" width="300" height="1.6" fill="url(#cm-goldH)"/>' + diamond(270, 564, 4.5);
    // details, left to right
    var rows = d.rows || [['user', 'পিতার নাম', d.father], ['id', 'স্টুডেন্ট আইডি', d.id], ['book', 'শ্রেণি', d.cls], ['phone', 'মোবাইল', d.mobile]];
    rows.forEach(function (r2, i) {
      var y = RY + i * RS, v = r2[2] == null ? '' : String(r2[2]);
      var latin = /^[\x00-\x7F\u2013\u2014 ]*$/.test(v);
      s += '<circle cx="68" cy="' + (y - 7) + '" r="14.5" fill="url(#cm-greenR)" stroke="url(#cm-gold)" stroke-width="1.3"/>';
      s += '<g transform="translate(68,' + (y - 7) + ') scale(' + (r2[0] === 'phone' ? .8 : 1.03) + ')">' + iconRow(r2[0]) + '</g>';
      s += '<text x="92" y="' + y + '" font-family="' + F.body + '" font-weight="500" font-size="24" fill="#6b5d3c">' + r2[1] + '</text>';
      s += '<text x="240" y="' + y + '" font-family="' + F.body + '" font-weight="700" font-size="24" fill="#b38a2a">:</text>';
      s += '<text x="254" y="' + y + '" font-family="' + (latin ? 'Poppins' : F.body) + '" font-weight="600" font-size="' + (latin ? 23.5 : 25.5) + '" fill="' + TX + '" data-fit="236">' + esc(v) + '</text>';
      if (i < 3) s += '<rect x="92" y="' + (y + 14) + '" width="394" height=".8" fill="#e8dfc8"/>';
    });
    // signature
    if (!noSig) {
    if (cfg.signature) s += '<image href="' + cfg.signature + '" x="372" y="732" width="124" height="34" preserveAspectRatio="xMidYMid meet"/>';
    else s += '<g transform="translate(434,750) scale(.52) translate(-292,-686)">' + signaturePlaceholder() + '</g>';
    s += '<rect x="382" y="768" width="104" height="1.2" fill="#8a7a55"/>';
    s += '<text x="434" y="785" text-anchor="middle" font-family="' + F.body + '" font-weight="600" font-size="16" fill="' + EM + '">' + esc(cfg.principal) + 'ের স্বাক্ষর</text>';
    }
    s += footBar();
    s += '<text x="270" y="842" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="18" fill="#f3e3b0" letter-spacing=".4" data-fit="400">' + esc(cfg.slogan) + '</text>';
    s += '</svg>';
    return s;
  }

  /* ---------- BACK ---------- */
  function backA(cfg, opt) {
    opt = opt || {};
    var b = opt.bleed || 0;
    var s = '<svg xmlns="http://www.w3.org/2000/svg" class="card-svg" viewBox="' + (-b) + ' ' + (-b) + ' ' + (W + 2 * b) + ' ' + (H + 2 * b) + '">';
    // emerald background with gold lattice (the "inverse" of the front)
    s += '<rect x="-40" y="-40" width="620" height="936" fill="url(#cm-green)"/>';
    s += '<rect x="-40" y="-40" width="620" height="936" fill="url(#cm-starG)" opacity=".35"/>';
    s += '<rect x="-40" y="-40" width="620" height="936" fill="url(#cm-glow)"/>';
    s += '<rect x="30" y="30" width="480" height="796" rx="10" fill="none" stroke="url(#cm-goldS)" stroke-width="1.2"/>';
    s += '<image href="' + (global.CM_BISMILLAH || 'assets/bismillah.png') + '" x="130" y="42" width="280" height="40.8" preserveAspectRatio="xMidYMid meet"/>';
    // white arched panel
    var P = archPath(44, 104, 452, 674, 124);
    s += '<path d="' + P + '" fill="#fffdf8" filter="url(#cm-shadow)"/>';
    s += '<path d="' + P + '" fill="none" stroke="url(#cm-goldS)" stroke-width="3"/>';
    s += '<path d="' + archPath(53, 116, 434, 653, 116) + '" fill="none" stroke="url(#cm-goldS)" stroke-width=".9"/>';
    s += diamond(270, 102, 7) + '<circle cx="270" cy="102" r="2.2" fill="#fffdf8"/>';
    // content
    s += '<text x="270" y="186" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="44" fill="#c9a13b">“</text>';
    s += '<text x="270" y="210" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="21" fill="#2b3a31" data-fit="380">' + esc(cfg.notice1) + '</text>';
    s += '<text x="270" y="238" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="21" fill="#2b3a31" data-fit="400">' + esc(cfg.notice2) + '</text>';
    if (cfg.logo) s += '<image href="' + cfg.logo + '" x="226" y="256" width="88" height="80" preserveAspectRatio="xMidYMid meet"/>';
    else s += '<g transform="translate(270,298) scale(.58) translate(-270,-98)">' + logoPlaceholder() + '</g>';
    s += '<text x="270" y="374" text-anchor="middle" font-family="' + F.title + '" font-weight="800" font-size="26.5" fill="' + EM + '" data-fit="430">' + esc(cfg.name1 + ' ' + cfg.name2) + '</text>';
    s += '<text x="270" y="401" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="19" fill="#55625a" data-fit="400">' + esc(cfg.address) + '</text>';
    s += '<rect x="110" y="414.2" width="320" height="1.6" fill="url(#cm-goldH)"/>' + diamond(270, 415, 4);
    var rows = [['phone', cfg.phone], ['mail', cfg.email], ['web', cfg.web]];
    rows.forEach(function (r, i) {
      var y = 450 + i * 34;
      s += '<circle cx="122" cy="' + (y - 7) + '" r="13" fill="url(#cm-greenR)" stroke="url(#cm-gold)" stroke-width="1.2"/>';
      s += '<g transform="translate(122,' + (y - 7) + ') scale(.7)">' + ICONS[r[0]] + '</g>';
      s += '<text x="146" y="' + y + '" font-family="Poppins" font-weight="500" font-size="20" fill="' + TX + '" data-fit="300">' + esc(r[1]) + '</text>';
    });
    s += '<rect x="205" y="544" width="130" height="130" rx="14" fill="#fff" stroke="url(#cm-goldS)" stroke-width="3" filter="url(#cm-shadow)"/>';
    if (cfg.qr) s += '<image href="' + cfg.qr + '" x="216" y="555" width="108" height="108" preserveAspectRatio="xMidYMid meet"/>';
    s += '<text x="270" y="710" text-anchor="middle" font-family="' + F.body + '" font-weight="600" font-size="20" fill="' + EM + '" data-fit="420">' + esc(cfg.quote1 + ' ' + cfg.quote2) + '</text>';
    s += '<text x="270" y="735" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="16" fill="#8a7a55">— আল-হাদিস</text>';
    // footer on green
    s += '<rect x="170" y="793.2" width="200" height="1.6" fill="url(#cm-goldH)"/>';
    s += '<text x="270" y="816" text-anchor="middle" font-family="Poppins" font-weight="500" font-size="17" fill="#f3e3b0" letter-spacing="1">' + esc(cfg.web) + '</text>';
    s += '</svg>';
    return s;
  }

  /* ================= THEME "royal": dome window, emerald header, tile border ================= */
  function domeEdge(lineY, peakY, L, R) {
    var w = R - L, cx = (L + R) / 2, h = lineY - peakY;
    return 'C' + (L - w * 0.06) + ',' + (lineY - h * 0.45) + ' ' + (cx - w * 0.30) + ',' + (peakY + h * 0.30) + ' ' + (cx - w * 0.035) + ',' + (peakY + h * 0.06) +
      ' L' + cx + ',' + peakY + ' L' + (cx + w * 0.035) + ',' + (peakY + h * 0.06) +
      ' C' + (cx + w * 0.30) + ',' + (peakY + h * 0.30) + ' ' + (R + w * 0.06) + ',' + (lineY - h * 0.45) + ' ' + R + ',' + lineY;
  }
  function onionWin(cx, top, w, shoulder, bottom) {
    var L = cx - w / 2, R = cx + w / 2;
    return 'M' + L + ',' + bottom + ' L' + L + ',' + shoulder + ' ' + domeEdge(shoulder, top, L, R) + ' L' + R + ',' + bottom + ' Z';
  }
  function star8(cx, cy, r, fill) {
    var p = [];
    for (var i = 0; i < 16; i++) { var a = Math.PI / 8 * i, rr = i % 2 ? r * 0.5 : r; p.push((cx + rr * Math.sin(a)).toFixed(1) + ',' + (cy - rr * Math.cos(a)).toFixed(1)); }
    return '<polygon points="' + p.join(' ') + '" fill="' + fill + '"/>';
  }
  function tileStrip(y, x0, x1, step) {
    var g = '';
    for (var x = x0; x <= x1; x += step) g += star8(x, y, 5.5, 'url(#cm-goldS)') + '<circle cx="' + x + '" cy="' + y + '" r="1.6" fill="#0a4a27"/>' + (x + step / 2 <= x1 ? diamond(x + step / 2, y, 2.2) : '');
    return g;
  }
  var RW = { cx: 270, top: 236, w: 172, shoulder: 330, bottom: 492 };

  function frontB(d, cfg, opt) {
    opt = opt || {};
    var b = opt.bleed || 0;
    var s = '<svg xmlns="http://www.w3.org/2000/svg" class="card-svg" viewBox="' + (-b) + ' ' + (-b) + ' ' + (W + 2 * b) + ' ' + (H + 2 * b) + '">';
    s += '<rect x="-40" y="-40" width="620" height="936" fill="#fffdf8"/>';
    // emerald header
    s += '<rect x="-40" y="-40" width="620" height="420" fill="url(#cm-green)"/>';
    s += '<rect x="-40" y="-40" width="620" height="420" fill="url(#cm-starG)" opacity=".28"/>';
    s += '<rect x="-40" y="-40" width="620" height="420" fill="url(#cm-glow)"/>';
    // white body rising into a dome
    var edge = 'M-40,336 L104,336 ' + domeEdge(336, 216, 104, 436) + ' L580,336';
    s += '<path d="' + edge + ' L580,900 L-40,900 Z" fill="#fffdf8"/>';
    s += '<path d="' + edge + '" fill="none" stroke="url(#cm-gold)" stroke-width="4"/>';
    s += '<path d="' + edge + '" fill="none" stroke="url(#cm-gold)" stroke-width="1" transform="translate(0,-9)" opacity=".85"/>';
    // finial
    s += '<rect x="268.8" y="192" width="2.4" height="20" fill="url(#cm-goldS)"/>' + diamond(270, 208, 4.5) + '<path d="M270,180 a8,8 0 1,0 6.5,12.5 a6.2,6.2 0 1,1 -6.5,-12.5 Z" fill="url(#cm-goldS)"/>';
    // header text
    if (cfg.logo) s += '<image href="' + cfg.logo + '" x="240" y="12" width="60" height="54" preserveAspectRatio="xMidYMid meet"/>';
    else s += '<g transform="translate(270,42) scale(.4) translate(-270,-98)"><circle cx="270" cy="96" r="66" fill="#fffdf8"/>' + logoPlaceholder() + '</g>';
    s += '<text x="270" y="104" text-anchor="middle" font-family="' + F.title + '" font-weight="800" font-size="34" fill="#ffffff" data-fit="460">' + esc(cfg.name1) + '</text>';
    s += '<text x="270" y="142" text-anchor="middle" font-family="' + F.title + '" font-weight="800" font-size="34" fill="#ffffff" data-fit="460">' + esc(cfg.name2) + '</text>';
    s += '<rect x="70" y="160.4" width="80" height="1.4" fill="url(#cm-goldH)"/><rect x="390" y="160.4" width="80" height="1.4" fill="url(#cm-goldH)"/>';
    s += '<text x="270" y="167" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="17" fill="#f1dd9c" data-fit="230">' + esc(cfg.address) + '</text>';
    // dome photo window
    s += '<path d="' + onionWin(RW.cx, RW.top - 11, RW.w + 20, RW.shoulder, RW.bottom + 9) + '" fill="url(#cm-goldS)" filter="url(#cm-shadow)"/>';
    s += '<path d="' + onionWin(RW.cx, RW.top - 5, RW.w + 8, RW.shoulder, RW.bottom + 4) + '" fill="#fff"/>';
    s += '<path d="' + onionWin(RW.cx, RW.top, RW.w, RW.shoulder, RW.bottom) + '" fill="#1e88e5"/>';
    if (d.photo) s += '<image href="' + esc(d.photo) + '" x="' + (RW.cx - RW.w / 2) + '" y="' + (RW.top + 18) + '" width="' + RW.w + '" height="' + (RW.bottom - RW.top - 18) + '" preserveAspectRatio="xMidYMin slice" clip-path="url(#cm-domeClip)"/>';
    else s += '<text x="270" y="400" text-anchor="middle" font-family="' + F.body + '" font-weight="600" font-size="22" fill="#fff">ছবি নেই</text>';
    // title ribbon across the bottom of the window
    s += '<rect x="150" y="490" width="240" height="32" rx="16" fill="url(#cm-greenR)" stroke="url(#cm-gold)" stroke-width="1.8"/>';
    s += '<text x="270" y="513" text-anchor="middle" font-family="' + F.body + '" font-weight="700" font-size="19.5" fill="#fff" letter-spacing=".5">' + esc(cfg.card_title || 'শিক্ষার্থী পরিচয়পত্র') + '</text>';
    // name
    s += '<text x="270" y="571" text-anchor="middle" font-family="' + F.body + '" font-weight="700" font-size="38" fill="' + EM + '" data-fit="460">' + esc(d.name) + '</text>';
    s += '<rect x="130" y="585.2" width="280" height="1.6" fill="url(#cm-goldH)"/>' + star8(270, 586, 6, 'url(#cm-goldS)');
    // info rows as soft pills
    var rows = [['পিতার নাম', d.father], ['স্টুডেন্ট আইডি', d.id], ['শ্রেণি', d.cls], ['মোবাইল', d.mobile]];
    rows.forEach(function (r2, i) {
      var y = 626 + i * 36, v = r2[1] == null ? '' : String(r2[1]);
      var latin = /^[\x00-\x7F\u2013\u2014 ]*$/.test(v);
      s += '<rect x="40" y="' + (y - 25) + '" width="460" height="33" rx="16.5" fill="' + (i % 2 ? '#fbf5e3' : '#edf6ef') + '"/>';
      s += diamond(60, y - 8.5, 4.5);
      s += '<text x="74" y="' + y + '" font-family="' + F.body + '" font-weight="500" font-size="23" fill="#5d5136">' + r2[0] + '</text>';
      s += '<text x="228" y="' + y + '" font-family="' + F.body + '" font-weight="700" font-size="23" fill="#b38a2a">:</text>';
      s += '<text x="242" y="' + y + '" font-family="' + (latin ? 'Poppins' : F.body) + '" font-weight="600" font-size="' + (latin ? 22.5 : 24.5) + '" fill="' + TX + '" data-fit="246">' + esc(v) + '</text>';
    });
    // footer: emerald band with gold tile strip
    s += '<rect x="-40" y="782" width="620" height="120" fill="url(#cm-green)"/>';
    s += '<rect x="-40" y="782" width="620" height="120" fill="url(#cm-starG)" opacity=".22"/>';
    s += '<rect x="-40" y="778" width="620" height="4" fill="url(#cm-gold)"/>';
    s += tileStrip(796, 40, 500, 30);
    s += '<text x="270" y="836" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="18" fill="#f3e3b0" data-fit="420">' + esc(cfg.slogan) + '</text>';
    s += '</svg>';
    return s;
  }

  function backB(cfg, opt) {
    opt = opt || {};
    var b = opt.bleed || 0;
    var s = '<svg xmlns="http://www.w3.org/2000/svg" class="card-svg" viewBox="' + (-b) + ' ' + (-b) + ' ' + (W + 2 * b) + ' ' + (H + 2 * b) + '">';
    // emerald tile frame around a cream panel
    s += '<rect x="-40" y="-40" width="620" height="936" fill="url(#cm-green)"/>';
    s += '<rect x="-40" y="-40" width="620" height="936" fill="url(#cm-starG)" opacity=".3"/>';
    s += tileStrip(18, 30, 510, 30) + tileStrip(838, 30, 510, 30);
    var P = 'M36,36 H504 V820 H36 Z';
    s += '<rect x="36" y="36" width="468" height="784" rx="18" fill="#fffdf8" filter="url(#cm-shadow)"/>';
    s += '<rect x="36" y="36" width="468" height="784" rx="18" fill="none" stroke="url(#cm-goldS)" stroke-width="3"/>';
    s += '<rect x="45" y="45" width="450" height="766" rx="13" fill="none" stroke="url(#cm-goldS)" stroke-width=".9"/>';
    // soft dome watermark at top of panel
    s += '<path d="' + onionWin(270, 60, 300, 170, 230) + '" fill="#edf6ef"/>';
    s += '<image href="' + (global.CM_BISMILLAH_G || 'assets/bismillah_green.png') + '" x="140" y="118" width="260" height="37.9" preserveAspectRatio="xMidYMid meet"/>';
    if (cfg.logo) s += '<image href="' + cfg.logo + '" x="234" y="162" width="72" height="64" preserveAspectRatio="xMidYMid meet"/>';
    else s += '<g transform="translate(270,196) scale(.5) translate(-270,-98)">' + logoPlaceholder() + '</g>';
    s += '<text x="270" y="262" text-anchor="middle" font-family="' + F.title + '" font-weight="800" font-size="27" fill="' + EM + '" data-fit="420">' + esc(cfg.name1 + ' ' + cfg.name2) + '</text>';
    s += '<text x="270" y="288" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="18" fill="#55625a" data-fit="380">' + esc(cfg.address) + '</text>';
    // notice box
    s += '<rect x="66" y="306" width="408" height="66" rx="14" fill="url(#cm-greenR)"/>';
    s += '<text x="270" y="333" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="19.5" fill="#fff" data-fit="380">' + esc(cfg.notice1) + '</text>';
    s += '<text x="270" y="359" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="19.5" fill="#fff" data-fit="380">' + esc(cfg.notice2) + '</text>';
    // contacts
    var rows = [['phone', cfg.phone], ['mail', cfg.email], ['web', cfg.web]];
    rows.forEach(function (r, i) {
      var y = 414 + i * 36;
      s += '<circle cx="116" cy="' + (y - 7) + '" r="13.5" fill="url(#cm-greenR)" stroke="url(#cm-gold)" stroke-width="1.2"/>';
      s += '<g transform="translate(116,' + (y - 7) + ') scale(.72)">' + ICONS[r[0]] + '</g>';
      s += '<text x="141" y="' + y + '" font-family="Poppins" font-weight="500" font-size="20" fill="' + TX + '" data-fit="320">' + esc(r[1]) + '</text>';
    });
    // QR (left) + signature (right)
    s += '<rect x="70" y="510" width="150" height="150" rx="14" fill="#fff" stroke="url(#cm-goldS)" stroke-width="3"/>';
    if (cfg.qr) s += '<image href="' + cfg.qr + '" x="82" y="522" width="126" height="126" preserveAspectRatio="xMidYMid meet"/>';
    if (cfg.signature) s += '<image href="' + cfg.signature + '" x="276" y="548" width="170" height="54" preserveAspectRatio="xMidYMid meet"/>';
    else s += '<g transform="translate(361,580) scale(.8) translate(-292,-686)">' + signaturePlaceholder() + '</g>';
    s += '<rect x="282" y="612" width="158" height="1.4" fill="url(#cm-goldH)"/>';
    s += '<text x="361" y="638" text-anchor="middle" font-family="' + F.body + '" font-weight="700" font-size="22" fill="' + EM + '">' + esc(cfg.principal) + '</text>';
    s += '<text x="361" y="660" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="15" fill="#6b5d3c" data-fit="200">' + esc(cfg.name1 + ' ' + cfg.name2) + '</text>';
    // hadith
    s += '<rect x="120" y="690.2" width="300" height="1.6" fill="url(#cm-goldH)"/>' + star8(270, 691, 6, 'url(#cm-goldS)');
    s += '<text x="270" y="733" text-anchor="middle" font-family="' + F.body + '" font-weight="600" font-size="20" fill="' + EM + '" data-fit="420">' + esc(cfg.quote1 + ' ' + cfg.quote2) + '</text>';
    s += '<text x="270" y="760" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="16" fill="#8a7a55">— আল-হাদিস</text>';
    s += '<text x="270" y="796" text-anchor="middle" font-family="Poppins" font-weight="500" font-size="15" fill="#8a7a55" letter-spacing="1">' + esc(cfg.web) + '</text>';
    s += '</svg>';
    return s;
  }


  /* ================= THEME "final": classic front (no signature) + light royal-style back ================= */
  function backF(cfg, opt) {
    opt = opt || {};
    var b = opt.bleed || 0;
    var s = '<svg xmlns="http://www.w3.org/2000/svg" class="card-svg" viewBox="' + (-b) + ' ' + (-b) + ' ' + (W + 2 * b) + ' ' + (H + 2 * b) + '">';
    s += '<rect x="-40" y="-40" width="620" height="936" fill="#fffdf8"/>';
    // emerald cap; white body rises into an onion dome (inverse of the front's arch)
    var edge = 'M-40,178 L120,178 ' + domeEdge(178, 96, 120, 420) + ' L580,178';
    s += '<path d="M-40,-40 L580,-40 L580,178 ' + edge.replace(/^M-40,178 /, 'L-40,178 ').replace(/ L580,178$/, '') + ' Z" fill="none"/>';
    s += '<path d="' + edge + ' L580,-40 L-40,-40 Z" fill="url(#cm-green)"/>';
    s += '<path d="' + edge + ' L580,-40 L-40,-40 Z" fill="url(#cm-starG)" opacity=".28"/>';
    s += '<path d="' + edge + '" fill="none" stroke="url(#cm-gold)" stroke-width="3.4"/>';
    s += '<path d="' + edge + '" fill="none" stroke="url(#cm-gold)" stroke-width="1" transform="translate(0,-8)" opacity=".85"/>';
    s += '<image href="' + (global.CM_BISMILLAH || 'assets/bismillah.png') + '" x="150" y="34" width="240" height="35" preserveAspectRatio="xMidYMid meet"/>';
    // slim gold side rails in the white body
    s += '<path d="M36,196 V770 M504,196 V770" stroke="url(#cm-goldS)" stroke-width="1.4"/><path d="M44,204 V762 M496,204 V762" stroke="url(#cm-goldS)" stroke-width=".7"/>';
    s += diamond(40, 196, 4.5) + diamond(500, 196, 4.5) + diamond(40, 770, 4.5) + diamond(500, 770, 4.5);
    if (cfg.logo) s += '<image href="' + cfg.logo + '" x="236" y="120" width="68" height="60" preserveAspectRatio="xMidYMid meet"/>';
    else s += '<g transform="translate(270,148) scale(.46) translate(-270,-98)">' + logoPlaceholder() + '</g>';
    s += '<text x="270" y="220" text-anchor="middle" font-family="' + F.title + '" font-weight="800" font-size="27" fill="' + EM + '" data-fit="430">' + esc(cfg.name1 + ' ' + cfg.name2) + '</text>';
    s += '<rect x="60" y="239.2" width="72" height="1.6" fill="url(#cm-goldH)"/><rect x="408" y="239.2" width="72" height="1.6" fill="url(#cm-goldH)"/>';
    s += '<text x="270" y="246" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="18.5" fill="#55625a" data-fit="268">' + esc(cfg.address) + '</text>';
    // notice: light box, gold border, green text
    s += '<rect x="66" y="266" width="408" height="68" rx="14" fill="#f2f8f3" stroke="url(#cm-goldS)" stroke-width="1.6"/>';
    s += '<rect x="226" y="259" width="88" height="14" rx="7" fill="#fffdf8"/>' + star8(270, 266, 7, 'url(#cm-goldS)');
    s += '<text x="270" y="297" text-anchor="middle" font-family="' + F.body + '" font-weight="600" font-size="20" fill="' + EM + '" data-fit="380">' + esc(cfg.notice1) + '</text>';
    s += '<text x="270" y="323" text-anchor="middle" font-family="' + F.body + '" font-weight="600" font-size="20" fill="' + EM + '" data-fit="380">' + esc(cfg.notice2) + '</text>';
    // contacts
    var rows = [['phone', cfg.phone], ['mail', cfg.email], ['web', cfg.web]];
    rows.forEach(function (r, i) {
      var y = 380 + i * 38;
      s += '<circle cx="112" cy="' + (y - 7) + '" r="14" fill="url(#cm-greenR)" stroke="url(#cm-gold)" stroke-width="1.2"/>';
      s += '<g transform="translate(112,' + (y - 7) + ') scale(.74)">' + ICONS[r[0]] + '</g>';
      s += '<text x="138" y="' + y + '" font-family="Poppins" font-weight="500" font-size="20.5" fill="' + TX + '" data-fit="330">' + esc(r[1]) + '</text>';
      if (i < 2) s += '<rect x="138" y="' + (y + 13) + '" width="300" height=".8" fill="#e8dfc8"/>';
    });
    // QR (left) + signature (right)
    s += '<rect x="62" y="478" width="168" height="168" rx="14" fill="#fff" stroke="url(#cm-goldS)" stroke-width="3" filter="url(#cm-shadow)"/>';
    if (cfg.qr) s += '<image href="' + cfg.qr + '" x="72" y="488" width="148" height="148" preserveAspectRatio="xMidYMid meet"/>';
    if (cfg.signature) s += '<image href="' + cfg.signature + '" x="264" y="526" width="196" height="58" preserveAspectRatio="xMidYMid meet"/>';
    else s += '<g transform="translate(361,552) scale(.8) translate(-292,-686)">' + signaturePlaceholder() + '</g>';
    s += '<rect x="284" y="586" width="154" height="1.4" fill="#8a7a55"/>';
    s += '<text x="361" y="612" text-anchor="middle" font-family="' + F.body + '" font-weight="700" font-size="22" fill="' + EM + '">' + esc(cfg.principal) + '</text>';
    s += '<text x="361" y="634" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="15" fill="#6b5d3c" data-fit="190">' + esc(cfg.name1 + ' ' + cfg.name2) + '</text>';
    // hadith
    s += '<rect x="120" y="676.2" width="300" height="1.6" fill="url(#cm-goldH)"/>' + star8(270, 677, 6, 'url(#cm-goldS)');
    s += '<text x="270" y="710" text-anchor="middle" font-family="' + F.body + '" font-weight="600" font-size="20.5" fill="' + EM + '" data-fit="420">' + esc(cfg.quote1) + '</text>';
    s += '<text x="270" y="736" text-anchor="middle" font-family="' + F.body + '" font-weight="600" font-size="20.5" fill="' + EM + '" data-fit="420">' + esc(cfg.quote2) + '</text>';
    s += '<text x="270" y="760" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="15.5" fill="#8a7a55">(' + esc(cfg.quote_src || 'আল-হাদিস') + ')</text>';
    // footer: straight emerald band with gold tile strip
    s += '<rect x="-40" y="784" width="620" height="120" fill="url(#cm-green)"/>';
    s += '<rect x="-40" y="784" width="620" height="120" fill="url(#cm-starG)" opacity=".22"/>';
    s += '<rect x="-40" y="780" width="620" height="4" fill="url(#cm-gold)"/>';
    s += tileStrip(798, 45, 495, 30);
    s += '<text x="270" y="840" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="18" fill="#f3e3b0" letter-spacing=".4" data-fit="400">' + esc(cfg.slogan) + '</text>';
    s += '</svg>';
    return s;
  }

  /* ---------- STAFF (teachers & employees): premium dark emerald + gold, arched photo ---------- */
  function frontStaff(d, cfg, opt) {
    opt = opt || {};
    var b = opt.bleed || 0, G = 'url(#cm-goldS)', CR = '#f7ecc8';
    var s = '<svg xmlns="http://www.w3.org/2000/svg" class="card-svg" viewBox="' + (-b) + ' ' + (-b) + ' ' + (W + 2 * b) + ' ' + (H + 2 * b) + '">';
    s += '<rect x="-40" y="-40" width="620" height="936" fill="url(#cm-stBg)"/>';
    s += '<rect x="-40" y="-40" width="620" height="936" fill="url(#cm-starG)" opacity=".10"/>';
    // double gold frame with corner ornaments
    s += '<rect x="16" y="16" width="508" height="824" rx="24" fill="none" stroke="' + G + '" stroke-width="2.6"/>';
    s += '<rect x="25" y="25" width="490" height="806" rx="18" fill="none" stroke="' + G + '" stroke-width=".9" opacity=".8"/>';
    [[16, 16], [524, 16], [16, 840], [524, 840]].forEach(function (c) { s += diamond(c[0], c[1], 7); });
    // header
    s += '<circle cx="270" cy="88" r="50" fill="#fffdf6" stroke="' + G + '" stroke-width="3"/>';
    if (cfg.logo) s += '<image href="' + cfg.logo + '" x="230" y="52" width="80" height="72" preserveAspectRatio="xMidYMid meet"/>';
    else s += '<g transform="translate(270,88) scale(.5) translate(-270,-98)">' + logoPlaceholder() + '</g>';
    s += '<text x="270" y="176" text-anchor="middle" font-family="' + F.title + '" font-weight="800" font-size="36" fill="' + CR + '" data-fit="440">' + esc(cfg.name1) + '</text>';
    s += '<text x="270" y="216" text-anchor="middle" font-family="' + F.title + '" font-weight="800" font-size="36" fill="' + CR + '" data-fit="440">' + esc(cfg.name2) + '</text>';
    s += '<text x="270" y="246" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="18.5" fill="#bcd6c6" data-fit="380">' + esc(cfg.address) + '</text>';
    s += '<rect x="150" y="262" width="240" height="34" rx="17" fill="' + G + '"/>';
    s += diamond(136, 279, 3.5) + diamond(404, 279, 3.5);
    s += '<text x="270" y="286" text-anchor="middle" font-family="' + F.body + '" font-weight="700" font-size="20" fill="#0b3d29" letter-spacing=".4">' + esc(d.title || 'শিক্ষক পরিচয়পত্র') + '</text>';
    // arched (mihrab) photo with gold rim
    s += '<path d="M168,530 V404 A102,102 0 0 1 372,404 V530 Z" fill="' + G + '" filter="url(#cm-shadow)"/>';
    s += '<path d="M173,525 V404 A97,97 0 0 1 367,404 V525 Z" fill="#0b3d29"/>';
    s += '<path d="M178,520 V404 A92,92 0 0 1 362,404 V520 Z" fill="#1e88e5"/>';
    if (d.photo) {
      var pp = String(d.pos || '').split(',').map(Number), dx = pp[0] || 0, dy = pp[1] || 0, z = pp[2] > 0 ? pp[2] : 1;
      var pw = 184, iw = pw * z, ih = pw * 1.29 * z;
      s += '<g clip-path="url(#cm-archClip)"><image data-photo="1" href="' + esc(d.photo) + '" x="' + (178 + dx - (iw - pw) / 2).toFixed(1) + '" y="' + (300 + dy - (iw - pw) * 0.3).toFixed(1) + '" width="' + iw.toFixed(1) + '" height="' + ih.toFixed(1) + '" preserveAspectRatio="xMidYMin slice"/></g>';
    } else s += '<text x="270" y="440" text-anchor="middle" font-family="' + F.body + '" font-weight="600" font-size="22" fill="#fff">ছবি নেই</text>';
    s += diamond(270, 300, 6);
    // staff ID barcode (for attendance), on a light strip
    if (d.id && cfg.front_code !== 'none') {
      s += vBarcode(d.id, 404, 44, 330, 520);
      s += '<text transform="translate(468,425) rotate(-90)" text-anchor="middle" font-family="Poppins" font-weight="600" font-size="14" fill="' + CR + '" letter-spacing="2.5">' + esc(d.id) + '</text>';
    }
    // name + designation
    s += '<text x="270" y="574" text-anchor="middle" font-family="' + F.body + '" font-weight="700" font-size="37" fill="#fff" data-fit="460">' + esc(d.name) + '</text>';
    s += '<text x="270" y="606" text-anchor="middle" font-family="' + F.body + '" font-weight="600" font-size="22" fill="#e2c468" data-fit="440">' + esc(d.designation || '') + '</text>';
    s += '<rect x="130" y="620" width="280" height="1.4" fill="url(#cm-goldH)"/>' + diamond(270, 620.7, 4);
    // details on a cream plate
    var rows = d.rows || [];
    var top = 636, rh = 40, ph = rows.length * rh + 14;
    s += '<rect x="44" y="' + top + '" width="452" height="' + ph + '" rx="14" fill="#fffaf0" stroke="' + G + '" stroke-width="1.4"/>';
    rows.forEach(function (r2, i) {
      var y = top + 34 + i * rh, v = r2[2] == null ? '' : String(r2[2]);
      var latin = /^[\x00-\x7F\u2013\u2014 ]*$/.test(v);
      s += '<circle cx="76" cy="' + (y - 7) + '" r="13.5" fill="url(#cm-greenR)" stroke="url(#cm-gold)" stroke-width="1.2"/>';
      s += '<g transform="translate(76,' + (y - 7) + ') scale(' + (r2[0] === 'phone' ? .76 : .96) + ')">' + iconRow(r2[0]) + '</g>';
      s += '<text x="100" y="' + y + '" font-family="' + F.body + '" font-weight="500" font-size="22" fill="#6b5d3c">' + esc(r2[1]) + '</text>';
      s += '<text x="232" y="' + y + '" font-family="' + F.body + '" font-weight="700" font-size="22" fill="#b38a2a">:</text>';
      s += '<text x="246" y="' + y + '" font-family="' + (latin ? 'Poppins' : F.body) + '" font-weight="600" font-size="' + (latin ? 21.5 : 23.5) + '" fill="' + TX + '" data-fit="236">' + esc(v) + '</text>';
      if (i < rows.length - 1) s += '<rect x="100" y="' + (y + 13) + '" width="380" height=".8" fill="#e8dfc8"/>';
    });
    s += '<text x="270" y="818" text-anchor="middle" font-family="' + F.body + '" font-weight="500" font-size="17" fill="#e2c468" letter-spacing=".4" data-fit="420">' + esc(cfg.slogan) + '</text>';
    s += '</svg>';
    return s;
  }

  /* staff (teachers & employees): same layout as the student card, recoloured royal navy + gold */
  var NAVY_SWAP = [
    ['url(#cm-greenR)', 'url(#cm-navyR)'], ['url(#cm-green)', 'url(#cm-navy)'], ['url(#cm-star)', 'url(#cm-starN)'],
    ['#0b4f2b', '#13275c'], ['#0b5d2a', '#13275c'], ['#2e8b45', '#2f4f9e'], ['#064d1f', '#0d1d47'], ['#0a4a27', '#0d1d47'],
    ['#f2f8f3', '#f1f4fb'], ['#edf6ef', '#eef2fa'], ['#55625a', '#56607a']
  ];
  function navy(svg) {
    NAVY_SWAP.forEach(function (p) { svg = svg.split(p[0]).join(p[1]); });
    return svg;
  }
  function front(d, cfg, opt) {
    var t = (cfg && cfg.card_theme) || 'final';
    if (d && d.staff) return navy(t === 'royal' ? frontB(d, cfg, opt) : frontA(d, cfg, opt, t === 'final'));
    if (t === 'royal') return frontB(d, cfg, opt);
    return frontA(d, cfg, opt, t === 'final');
  }
  function back(cfg, opt) {
    var t = (cfg && cfg.card_theme) || 'final';
    var s = (t === 'royal' ? backB : t === 'classic' ? backA : backF)(cfg, opt);
    return opt && opt.staff ? navy(s) : s;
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

  function logoSvg() { return '<svg viewBox="192 24 156 146" width="100%" height="100%" aria-hidden="true">' + logoPlaceholder() + '</svg>'; }
  global.CMCard = { logoSvg: logoSvg, setFonts: setFonts, front: front, back: back, sharedDefs: sharedDefs, fitTexts: fitTexts, W: W, H: H };
})(window);
