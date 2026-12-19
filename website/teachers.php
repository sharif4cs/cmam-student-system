<?php
require __DIR__ . '/inc/layout.php';
$rows = [];
try {
    $rows = web_db()->query("SELECT id, name_bn, name_en, designation, subject, photo, staff_type, joining_date FROM teachers
        WHERE COALESCE(active,1)=1 AND COALESCE(web_show,'')<>'0' ORDER BY COALESCE(sort_order,9999), id")->fetchAll();
} catch (Throwable $e) { }
$head = null; $teach = []; $lab = []; $staff = [];
foreach ($rows as $t) {
    if (!$head && $t['staff_type'] !== 'কর্মচারী' && preg_match('/^(অধ্যক্ষ|সুপার|প্রিন্সিপাল|ভারপ্রাপ্ত অধ্যক্ষ)/u', trim((string)$t['designation']))) { $head = $t; continue; }
    if (mb_strpos((string)$t['designation'], 'ল্যাব') !== false) $lab[] = $t;   // lab assistants: own row between teachers and staff
    elseif ($t['staff_type'] === 'কর্মচারী') $staff[] = $t; else $teach[] = $t;
}
$pi = principal_info();
function person($t, $cls = '') {
    return '<div class="person card' . $cls . '"><div class="ph">' . ($t['photo'] ? '<img loading="lazy" src="' . e(photo_link('t', $t['id'])) . '" alt="">' : '<span>👤</span>') . '</div>' .
        '<b>' . e($t['name_bn']) . '</b>' . ($t['name_en'] ? '<i>' . e($t['name_en']) . '</i>' : '') . '<span class="des">' . e($t['designation']) . '</span>' .
        ($t['subject'] ? '<span class="mut">বিষয়: ' . e($t['subject']) . '</span>' : '') . '</div>';
}
page_head('শিক্ষকমণ্ডলী', 'teachers');
?>
<div class="wrap">
<?php if ($head): ?>
  <h1 class="sec-t"><span>প্রতিষ্ঠান প্রধান</span></h1>
  <div class="head-row">
    <div class="person card head-card">
      <div class="arch"><div class="arch-in"><?php if ($pi['photo']): ?><img src="<?= e($pi['photo']) ?>" alt=""><?php elseif ($head['photo']): ?><img src="<?= e(photo_link('t', $head['id'])) ?>" alt=""><?php else: ?><span class="noph">ছবি</span><?php endif; ?></div></div>
      <div class="pr-rib"><b><?= e($head['name_bn']) ?></b></div>
      <?php if ($head['name_en']): ?><i><?= e($head['name_en']) ?></i><?php endif; ?>
      <span class="des"><?= e($head['designation']) ?></span>
      <a class="more" href="about.php#bani">অধ্যক্ষের বাণী পড়ুন →</a>
    </div>
  </div>
<?php endif; ?>
<?php if ($teach): ?>
  <h2 class="sec-t"><span>শিক্ষকমণ্ডলী</span></h2>
  <div class="people p4"><?php foreach ($teach as $t) echo person($t); ?></div>
<?php endif; ?>
<?php if ($lab): ?>
  <h2 class="sec-t"><span>ল্যাব ও কারিগরি সহায়ক</span></h2>
  <div class="people staff-row lab-row" style="--n:<?= max(4, count($lab)) ?>"><?php foreach ($lab as $t) echo person($t, ' sm'); ?></div>
<?php endif; ?>
<?php if ($staff): ?>
  <h2 class="sec-t"><span>কর্মচারীবৃন্দ</span></h2>
  <div class="people staff-row" style="--n:<?= count($staff) ?>"><?php foreach ($staff as $t) echo person($t, ' sm'); ?></div>
<?php endif; ?>
<?php if (!$rows): ?><div class="card"><p class="mut">তথ্য শিগগিরই যোগ করা হবে।</p></div><?php endif; ?>
</div>
<?php page_foot();
