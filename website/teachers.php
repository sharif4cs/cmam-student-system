<?php
require __DIR__ . '/inc/layout.php';
$rows = [];
try {
    $rows = web_db()->query("SELECT id, name_bn, name_en, designation, subject, photo, staff_type, joining_date FROM teachers
        WHERE COALESCE(active,1)=1 AND COALESCE(web_show,'')<>'0' ORDER BY COALESCE(sort_order,9999), id")->fetchAll();
} catch (Throwable $e) { }
$groups = ['শিক্ষক' => [], 'কর্মচারী' => []];
foreach ($rows as $t) $groups[$t['staff_type'] === 'কর্মচারী' ? 'কর্মচারী' : 'শিক্ষক'][] = $t;
page_head('শিক্ষকমণ্ডলী', 'teachers');
?>
<div class="wrap">
<?php foreach (['শিক্ষক' => 'শিক্ষকমণ্ডলী', 'কর্মচারী' => 'কর্মচারীবৃন্দ'] as $g => $title): if (!$groups[$g]) continue; ?>
  <h1 class="h big"><?= e($title) ?></h1>
  <div class="people">
  <?php foreach ($groups[$g] as $t): ?>
    <div class="person card">
      <div class="ph"><?php if ($t['photo']): ?><img loading="lazy" src="<?= e(photo_link('t', $t['id'])) ?>" alt=""><?php else: ?><span>👤</span><?php endif; ?></div>
      <b><?= e($t['name_bn']) ?></b>
      <?php if ($t['name_en']): ?><i><?= e($t['name_en']) ?></i><?php endif; ?>
      <span class="des"><?= e($t['designation']) ?></span>
      <?php if ($t['subject']): ?><span class="mut">বিষয়: <?= e($t['subject']) ?></span><?php endif; ?>
    </div>
  <?php endforeach; ?>
  </div>
<?php endforeach; ?>
<?php if (!$rows): ?><div class="card"><p class="mut">তথ্য শিগগিরই যোগ করা হবে।</p></div><?php endif; ?>
</div>
<?php page_foot();
