<?php
require __DIR__ . '/inc/layout.php';
$pdo = web_db();
$slides = $pdo->query('SELECT * FROM web_slides WHERE active=1 ORDER BY sort, id DESC')->fetchAll();
$notices = $pdo->query('SELECT id, title, notice_date, pinned FROM web_notices WHERE published=1 ORDER BY pinned DESC, notice_date DESC, id DESC LIMIT 6')->fetchAll();
$pics = $pdo->query('SELECT * FROM web_gallery ORDER BY id DESC LIMIT 8')->fetchAll();
$about = web_page('about');
$nst = (int)$pdo->query('SELECT COUNT(*) FROM students')->fetchColumn();
$ncl = (int)$pdo->query("SELECT COUNT(DISTINCT class) FROM students WHERE COALESCE(class,'')<>''")->fetchColumn();
$nt = 0; try { $nt = (int)$pdo->query("SELECT COUNT(*) FROM teachers WHERE COALESCE(active,1)=1 AND COALESCE(staff_type,'')<>'কর্মচারী'")->fetchColumn(); } catch (Throwable $e) { }
$s = site();
function excerpt($t, $n = 320) { $t = trim(preg_replace('/\s+/u', ' ', (string)$t)); return mb_strlen($t) > $n ? mb_substr($t, 0, $n) . '…' : $t; }
$estd = preg_replace('/\D/', '', en_digits($s['estd'])) ?: '1975';
page_head('', 'index');
?>
<?php if ($slides): ?>
<section class="hero">
  <div class="slides">
    <?php foreach ($slides as $i => $sl): ?>
    <figure class="slide<?= $i ? '' : ' on' ?>" style="background-image:url('<?= e(upload_url($sl['file'])) ?>')">
      <?php if ($sl['title'] || $sl['subtitle']): ?><figcaption><b><?= e($sl['title']) ?></b><span><?= e($sl['subtitle']) ?></span></figcaption><?php endif; ?>
    </figure>
    <?php endforeach; ?>
  </div>
  <?php if (count($slides) > 1): ?><script>(function(){var s=document.querySelectorAll('.slide'),i=0;setInterval(function(){s[i].classList.remove('on');i=(i+1)%s.length;s[i].classList.add('on');},5000);})();</script><?php endif; ?>
</section>
<?php endif; ?>

<div class="wrap">
  <div class="statbar">
    <div><i>🎓</i><b><?= e(bn($nst)) ?></b><span>শিক্ষার্থী</span></div>
    <div><i>👨‍🏫</i><b><?= e(bn($nt)) ?></b><span>শিক্ষক</span></div>
    <div><i>🏫</i><b><?= e(bn($ncl)) ?></b><span>শ্রেণি</span></div>
    <div><i>🕌</i><b><?= e(bn($estd)) ?></b><span>প্রতিষ্ঠাকাল</span></div>
  </div>
</div>

<div class="wrap home2">
  <div class="home-main">
    <section class="card">
      <h2 class="h"><?= e($about['title']) ?></h2>
      <p><?= e(excerpt($about['body'], 600)) ?></p>
      <a class="more" href="about.php">বিস্তারিত পড়ুন →</a>
    </section>
    <div class="services">
      <a href="verify.php"><i>👤</i><b>শিক্ষার্থী যাচাই</b><span>আইডি ও জন্ম তারিখ দিয়ে</span></a>
      <a href="verify.php?tab=cert"><i>📜</i><b>প্রত্যয়নপত্র যাচাই</b><span>QR কোড বা যাচাই কোড দিয়ে</span></a>
      <a href="verify.php?tab=admit"><i>🎫</i><b>প্রবেশপত্র যাচাই</b><span>পরীক্ষা, শ্রেণি ও রোল দিয়ে</span></a>
      <a href="teachers.php"><i>👨‍🏫</i><b>শিক্ষকমণ্ডলী</b><span>আমাদের শিক্ষক ও কর্মচারী</span></a>
    </div>
  </div>
  <div class="home-side">
    <?= principal_card() ?>
    <aside class="card notice-box">
      <h2 class="h">নোটিশ বোর্ড</h2>
      <?php if (!$notices): ?><p class="mut">এখনো কোনো নোটিশ নেই।</p><?php endif; ?>
      <ul class="nlist">
        <?php foreach ($notices as $n): $t = strtotime($n['notice_date']); ?>
        <li><a href="notices.php?id=<?= (int)$n['id'] ?>"><span class="ndate"><b><?= e(bn(date('d', $t))) ?></b><?= e(['জানু','ফেব্রু','মার্চ','এপ্রি','মে','জুন','জুলা','আগ','সেপ্টে','অক্টো','নভে','ডিসে'][(int)date('n', $t) - 1]) ?></span><span class="nt"><?= $n['pinned'] ? '📌 ' : '' ?><?= e($n['title']) ?></span></a></li>
        <?php endforeach; ?>
      </ul>
      <a class="more" href="notices.php">সব নোটিশ →</a>
    </aside>
  </div>
</div>

<?php if ($pics): ?>
<div class="wrap"><section class="card">
  <h2 class="h">গ্যালারি</h2>
  <div class="gal small"><?php foreach ($pics as $p): ?><a href="<?= e(upload_url($p['file'])) ?>" target="_blank"><img loading="lazy" src="<?= e(thumb_url($p['file'])) ?>" alt="<?= e($p['title']) ?>"></a><?php endforeach; ?></div>
  <a class="more" href="gallery.php">সব ছবি →</a>
</section></div>
<?php endif; ?>
<?php page_foot();
