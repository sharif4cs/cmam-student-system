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
function excerpt($t, $n = 320) { $t = plain($t); return mb_strlen($t) > $n ? mb_substr($t, 0, $n) . '…' : $t; }
$estd = preg_replace('/\D/', '', en_digits($s['estd'])) ?: '1975';
$staff = [];
try { $staff = $pdo->query("SELECT id, name_bn, designation, photo FROM teachers WHERE COALESCE(active,1)=1 AND COALESCE(web_show,'')<>'0' AND COALESCE(staff_type,'')<>'কর্মচারী' ORDER BY COALESCE(sort_order,9999), id LIMIT 9")->fetchAll(); $staff = array_slice(array_values(array_filter($staff, fn($t) => !preg_match('/^(অধ্যক্ষ|সুপার|প্রিন্সিপাল)/u', trim((string)$t['designation'])))), 0, 8); } catch (Throwable $e) { }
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
    <div><i>🎓</i><b data-n="<?= $nst ?>"><?= e(bn($nst)) ?></b><span>শিক্ষার্থী</span></div>
    <div><i>👨‍🏫</i><b data-n="<?= $nt ?>"><?= e(bn($nt)) ?></b><span>শিক্ষক</span></div>
    <div><i>🏫</i><b data-n="<?= $ncl ?>"><?= e(bn($ncl)) ?></b><span>শ্রেণি</span></div>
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

<section class="ayah">
  <div class="wrap">
    <div class="ar">اِقْرَأْ بِاسْمِ رَبِّكَ الَّذِيْ خَلَقَ</div>
    <p>“পড়ো তোমার প্রভুর নামে, যিনি সৃষ্টি করেছেন।”</p>
    <span>সূরা আলাক, আয়াত ১</span>
  </div>
</section>

<div class="wrap">
  <h2 class="sec-t"><span>কেন আমাদের মাদ্রাসা</span></h2>
  <div class="feats">
    <div><i>📖</i><b>দ্বীনি শিক্ষা</b><p>কুরআন, হাদিস, ফিকহ ও আরবি ভাষায় বিশুদ্ধ ও মানসম্মত পাঠদান।</p></div>
    <div><i>🔬</i><b>আধুনিক শিক্ষা</b><p>বাংলা, ইংরেজি, গণিত ও বিজ্ঞানে যুগোপযোগী শিক্ষা।</p></div>
    <div><i>💻</i><b>তথ্যপ্রযুক্তি ও কারিগরি</b><p>কম্পিউটার ও ট্রেড কোর্সে হাতে-কলমে কর্মমুখী শিক্ষা।</p></div>
    <div><i>🤝</i><b>নৈতিকতা ও শৃঙ্খলা</b><p>চরিত্র গঠন, শৃঙ্খলাবোধ ও মানবিক মূল্যবোধের চর্চা।</p></div>
  </div>
</div>

<?php if ($staff): ?>
<div class="wrap">
  <h2 class="sec-t"><span>আমাদের শিক্ষকমণ্ডলী</span></h2>
  <div class="tstrip">
    <?php foreach ($staff as $t): ?>
    <a href="teachers.php"><span class="tph"><?php if ($t['photo']): ?><img loading="lazy" src="<?= e(photo_link('t', $t['id'])) ?>" alt=""><?php else: ?><em><?= e(mb_substr(preg_replace('/^(মোঃ|মোছাঃ|মুহাম্মদ|মোহাম্মদ)\s*/u', '', $t['name_bn']), 0, 1)) ?></em><?php endif; ?></span><b><?= e($t['name_bn']) ?></b><small><?= e($t['designation']) ?></small></a>
    <?php endforeach; ?>
  </div>
  <p class="center"><a class="btn line-g" href="teachers.php">সকল শিক্ষক দেখুন →</a></p>
</div>
<?php endif; ?>

<script>(function(){var bn='০১২৩৪৫৬৭৮৯';function t(n){return String(n).replace(/\d/g,function(d){return bn[d];});}
var els=document.querySelectorAll('.statbar [data-n]');if(!('IntersectionObserver' in window))return;
var io=new IntersectionObserver(function(es){es.forEach(function(en){if(!en.isIntersecting)return;io.unobserve(en.target);var el=en.target,to=+el.dataset.n,s=performance.now();
(function f(now){var k=Math.min(1,(now-s)/1200);el.textContent=t(Math.round(to*(1-Math.pow(1-k,3))));if(k<1)requestAnimationFrame(f);})(s);});});els.forEach(function(e){io.observe(e);});})();</script>

<?php if ($pics): ?>
<div class="wrap"><section class="card">
  <h2 class="h">গ্যালারি</h2>
  <div class="gal small"><?php foreach ($pics as $p): ?><a href="<?= e(upload_url($p['file'])) ?>" target="_blank"><img loading="lazy" src="<?= e(thumb_url($p['file'])) ?>" alt="<?= e($p['title']) ?>"></a><?php endforeach; ?></div>
  <a class="more" href="gallery.php">সব ছবি →</a>
</section></div>
<?php endif; ?>
<?php page_foot();
