<?php
require_once __DIR__ . '/boot.php';
header('Content-Type: text/html; charset=utf-8');
const NAV = [
    'index' => ['index.php', 'হোম'], 'about' => ['about.php', 'পরিচিতি'], 'teachers' => ['teachers.php', 'শিক্ষকমণ্ডলী'],
    'notices' => ['notices.php', 'নোটিশ বোর্ড'], 'gallery' => ['gallery.php', 'গ্যালারি'], 'admission' => ['about.php?p=admission', 'ভর্তি'],
    'verify' => ['verify.php', 'যাচাই'], 'contact' => ['contact.php', 'যোগাযোগ'],
];
function page_head($title, $active = '') {
    $s = site();
    $b = wbase();
    $full = $title ? $title . ' | ' . $s['site_name'] : $s['site_name'];
    $ticker = trim($s['ticker']);
    if ($ticker === '') {
        $rows = web_db()->query("SELECT id, title FROM web_notices WHERE published=1 ORDER BY pinned DESC, notice_date DESC, id DESC LIMIT 5")->fetchAll();
        $ticker = $rows ? implode('   ◆   ', array_column($rows, 'title')) : '';
    }
    ?><!DOCTYPE html>
<html lang="bn">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= e($full) ?></title>
<meta name="description" content="<?= e($s['site_name'] . ' - ' . $s['address']) ?>">
<link rel="icon" href="<?= $b ?>img.php?logo=1">
<link rel="stylesheet" href="<?= $b ?>assets/fonts.css?v=1">
<link rel="stylesheet" href="<?= $b ?>assets/site.css?v=20261219d">
</head>
<body>
<div class="topbar"><div class="wrap">
  <span>📞 <?= e($s['phone']) ?></span><span>✉ <?= e($s['email']) ?></span>
  <span class="tb-r">EIIN: <?= e(bn($s['eiin'])) ?> · মাদ্রাসা কোড: <?= e(bn($s['code'])) ?></span>
</div></div>
<header class="brand"><div class="wrap">
  <a class="logo" href="<?= $b ?>index.php"><?php if ($s['has_logo']): ?><img src="<?= $b ?>img.php?logo=1" alt=""><?php endif; ?>
    <span><b><?= e($s['site_name']) ?></b><i><?= e($s['site_name_en']) ?></i><small><?= e($s['estd']) ?> · <?= e($s['address']) ?></small></span></a>
  <a class="brand-cta" href="<?= $b ?>verify.php">✔ সনদ / শিক্ষার্থী যাচাই</a>
</div></header>
<nav class="nav"><div class="wrap">
  <input type="checkbox" id="navt" hidden><label for="navt" class="nav-t">☰ মেনু</label>
  <ul><?php foreach (NAV as $k => $n): ?><li><a href="<?= $b . $n[0] ?>"<?= $k === $active ? ' class="on"' : '' ?>><?= e($n[1]) ?></a></li><?php endforeach; ?></ul>
</div></nav>
<?php if ($ticker !== ''): ?>
<div class="ticker"><div class="wrap"><b>সর্বশেষ</b><div class="tk"><span><?= e($ticker) ?></span></div></div></div>
<?php endif; ?>
<main>
<?php
}
function page_foot() {
    $s = site();
    $b = wbase();
    ?>
</main>
<footer class="foot"><div class="wrap">
  <div><h4><?= e($s['site_name']) ?></h4><p><?= e($s['address']) ?></p><p><?= e($s['estd']) ?></p><p>EIIN: <?= e(bn($s['eiin'])) ?></p></div>
  <div><h4>যোগাযোগ</h4><p>📞 <?= e($s['phone']) ?></p><p>✉ <?= e($s['email']) ?></p><?php if (safe_url($s['facebook'])): ?><p><a href="<?= e(safe_url($s['facebook'])) ?>" target="_blank" rel="noopener">ফেসবুক পেজ</a></p><?php endif; ?></div>
  <div><h4>দ্রুত লিংক</h4><p><a href="<?= $b ?>notices.php">নোটিশ বোর্ড</a></p><p><a href="<?= $b ?>verify.php">শিক্ষার্থী যাচাই</a></p><p><a href="<?= $b ?>verify.php?tab=cert">প্রত্যয়নপত্র যাচাই</a></p><p><a href="<?= $b ?>verify.php?tab=admit">প্রবেশপত্র যাচাই</a></p></div>
</div>
<div class="copy"><?= e($s['footer'] ?: '© ' . bn(date('Y')) . ' ' . $s['site_name'] . '। সর্বস্বত্ব সংরক্ষিত।') ?></div>
</footer>
</body>
</html>
<?php
}
function safe_url($u) { return preg_match('~^https?://~i', (string)$u) ? $u : ''; }

/* head of the institution: photo from the website admin (অধ্যক্ষের বাণী page), else the teacher list (অধ্যক্ষ / সুপার) */
function principal_info() {
    $pr = web_page('principal');
    $head = null;
    try {
        foreach (web_db()->query("SELECT id, name_bn, designation, photo FROM teachers WHERE COALESCE(active,1)=1 ORDER BY COALESCE(sort_order,9999), id")->fetchAll() as $t)
            if (preg_match('/^(অধ্যক্ষ|সুপার|সুপারিনটেনডেন্ট|প্রিন্সিপাল|ভারপ্রাপ্ত অধ্যক্ষ|ভারপ্রাপ্ত সুপার)/u', trim((string)$t['designation']))) { $head = $t; break; }
    } catch (Throwable $e) { }
    return [
        'photo' => $pr['photo'] ? upload_url($pr['photo']) : (is_file(WEB_DIR . '/uploads/pages/principal_default.jpg') ? upload_url('pages/principal_default.jpg') : ($head && $head['photo'] ? photo_link('t', $head['id']) : '')),
        'name' => $head['name_bn'] ?? '',
        'des' => $head ? ($head['designation'] ?: site()['principal']) : site()['principal'],
        'title' => $pr['title'], 'body' => $pr['body'],
    ];
}
function principal_card($link = true) {
    $p = principal_info();
    $b = wbase();
    return '<aside class="card pr-card"><div class="pr-top">প্রতিষ্ঠান প্রধান</div><div class="arch"><div class="arch-in">' . ($p['photo'] ? '<img src="' . e($p['photo']) . '" alt="' . e($p['name']) . '">' : '<span class="noph">ছবি</span>') . '</div></div>' .
        '<div class="pr-rib"><b>' . e($p['name'] ?: $p['des']) . '</b></div><span class="pr-des">' . e($p['des']) . '</span><small>' . e(site()['site_name']) . '</small>' .
        ($link ? '<a class="btn gold" href="' . $b . 'about.php#bani">' . e($p['title']) . ' পড়ুন</a>' : '') . '</aside>';
}
