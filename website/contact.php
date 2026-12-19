<?php
require __DIR__ . '/inc/layout.php';
$s = site();
$map = preg_match('~^https://(www\.)?google\.com/maps/embed\?~', $s['map']) ? $s['map'] : '';
page_head('যোগাযোগ', 'contact');
?>
<div class="wrap grid-home">
  <section class="card prose">
    <h1 class="h">যোগাযোগ</h1>
    <p><b><?= e($s['site_name']) ?></b><br><?= e($s['site_name_en']) ?></p>
    <p>📍 <?= e($s['address']) ?></p>
    <p>📞 <a href="tel:<?= e(preg_replace('/[^\d+]/', '', en_digits($s['phone']))) ?>"><?= e($s['phone']) ?></a></p>
    <p>✉ <a href="mailto:<?= e($s['email']) ?>"><?= e($s['email']) ?></a></p>
    <p>EIIN: <?= e(bn($s['eiin'])) ?> · মাদ্রাসা কোড: <?= e(bn($s['code'])) ?></p>
    <?php if (safe_url($s['facebook'])): ?><p><a href="<?= e(safe_url($s['facebook'])) ?>" target="_blank" rel="noopener">ফেসবুক পেজ</a></p><?php endif; ?>
  </section>
  <aside class="card"><?php if ($map): ?><iframe class="map" src="<?= e($map) ?>" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe><?php else: ?><p class="mut">ম্যাপ শিগগিরই যোগ করা হবে।</p><?php endif; ?></aside>
</div>
<?php page_foot();
