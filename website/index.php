<?php
require __DIR__ . '/inc/layout.php';
$pdo = web_db();
$slides = $pdo->query('SELECT * FROM web_slides WHERE active=1 ORDER BY sort, id DESC')->fetchAll();
$notices = $pdo->query('SELECT id, title, notice_date, pinned FROM web_notices WHERE published=1 ORDER BY pinned DESC, notice_date DESC, id DESC LIMIT 6')->fetchAll();
$pics = $pdo->query('SELECT * FROM web_gallery ORDER BY id DESC LIMIT 8')->fetchAll();
$about = web_page('about'); $pr = web_page('principal');
$nst = (int)$pdo->query('SELECT COUNT(*) FROM students')->fetchColumn();
$nt = 0; try { $nt = (int)$pdo->query("SELECT COUNT(*) FROM teachers WHERE COALESCE(active,1)=1 AND COALESCE(staff_type,'')<>'কর্মচারী'")->fetchColumn(); } catch (Throwable $e) { }
$s = site();
function excerpt($t, $n = 320) { $t = trim(preg_replace('/\s+/u', ' ', (string)$t)); return mb_strlen($t) > $n ? mb_substr($t, 0, $n) . '…' : $t; }
page_head('', 'index');
?>
<section class="hero">
  <?php if ($slides): ?>
  <div class="slides">
    <?php foreach ($slides as $i => $sl): ?>
    <figure class="slide<?= $i ? '' : ' on' ?>" style="background-image:url('<?= e(upload_url($sl['file'])) ?>')">
      <?php if ($sl['title'] || $sl['subtitle']): ?><figcaption><b><?= e($sl['title']) ?></b><span><?= e($sl['subtitle']) ?></span></figcaption><?php endif; ?>
    </figure>
    <?php endforeach; ?>
  </div>
  <?php if (count($slides) > 1): ?><script>(function(){var s=document.querySelectorAll('.slide'),i=0;setInterval(function(){s[i].classList.remove('on');i=(i+1)%s.length;s[i].classList.add('on');},5000);})();</script><?php endif; ?>
  <?php else: ?>
  <div class="hero-plain"><div class="wrap"><h1><?= e($s['site_name']) ?></h1><p><?= e($s['tagline']) ?></p></div></div>
  <?php endif; ?>
</section>

<div class="wrap grid-home">
  <section class="card">
    <h2 class="h"><?= e($about['title']) ?></h2>
    <p><?= e(excerpt($about['body'])) ?></p>
    <a class="more" href="about.php">বিস্তারিত পড়ুন →</a>
    <div class="stats">
      <div><b><?= e(bn($nst)) ?></b><span>শিক্ষার্থী</span></div>
      <div><b><?= e(bn($nt)) ?></b><span>শিক্ষক</span></div>
      <div><b><?= e(bn(preg_replace('/\D/', '', en_digits($s['estd'])) ?: '১৯৭৫')) ?></b><span>প্রতিষ্ঠাকাল</span></div>
    </div>
  </section>
  <aside class="card notice-box">
    <h2 class="h">নোটিশ বোর্ড</h2>
    <?php if (!$notices): ?><p class="mut">এখনো কোনো নোটিশ নেই।</p><?php endif; ?>
    <ul class="nlist">
      <?php foreach ($notices as $n): ?>
      <li><a href="notices.php?id=<?= (int)$n['id'] ?>"><span class="nd"><?= e(bn_date($n['notice_date'])) ?></span><?= $n['pinned'] ? '📌 ' : '' ?><?= e($n['title']) ?></a></li>
      <?php endforeach; ?>
    </ul>
    <a class="more" href="notices.php">সব নোটিশ →</a>
  </aside>
</div>

<div class="wrap grid-home">
  <section class="card principal">
    <?php if ($pr['photo']): ?><img src="<?= e(upload_url($pr['photo'])) ?>" alt=""><?php endif; ?>
    <div><h2 class="h"><?= e($pr['title']) ?></h2><p><?= e(excerpt($pr['body'], 420)) ?></p><a class="more" href="about.php?p=principal">বিস্তারিত →</a></div>
  </section>
  <aside class="card verify-box">
    <h2 class="h">অনলাইন যাচাই</h2>
    <p class="mut">শিক্ষার্থীর তথ্য, প্রত্যয়নপত্র বা প্রবেশপত্র আসল কিনা যাচাই করুন।</p>
    <a class="btn" href="verify.php">👤 শিক্ষার্থী যাচাই</a>
    <a class="btn" href="verify.php?tab=cert">📜 প্রত্যয়নপত্র যাচাই</a>
    <a class="btn" href="verify.php?tab=admit">🎫 প্রবেশপত্র যাচাই</a>
  </aside>
</div>

<?php if ($pics): ?>
<div class="wrap"><section class="card">
  <h2 class="h">গ্যালারি</h2>
  <div class="gal small"><?php foreach ($pics as $p): ?><a href="<?= e(upload_url($p['file'])) ?>" target="_blank"><img loading="lazy" src="<?= e(thumb_url($p['file'])) ?>" alt="<?= e($p['title']) ?>"></a><?php endforeach; ?></div>
  <a class="more" href="gallery.php">সব ছবি →</a>
</section></div>
<?php endif; ?>
<?php page_foot();
