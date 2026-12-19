<?php
require __DIR__ . '/inc/layout.php';
$slug = in_array($_GET['p'] ?? '', ['about', 'history', 'admission'], true) ? $_GET['p'] : 'about';   // অধ্যক্ষের বাণী is shown inside পরিচিতি
$pg = web_page($slug);
page_head($pg['title'], $slug === 'admission' ? 'admission' : 'about');
?>
<div class="wrap page2<?= $slug === 'about' ? ' page3' : '' ?>">
  <aside class="side card">
    <a href="about.php"<?= $slug === 'about' ? ' class="on"' : '' ?>><?= e(web_page('about')['title']) ?></a>
    <a href="about.php#bani"><?= e(web_page('principal')['title']) ?></a>
    <a href="about.php?p=history"<?= $slug === 'history' ? ' class="on"' : '' ?>><?= e(web_page('history')['title']) ?></a>
    <a href="about.php?p=admission"<?= $slug === 'admission' ? ' class="on"' : '' ?>><?= e(web_page('admission')['title']) ?></a>
  </aside>
  <article class="card prose">
    <h1 class="h"><?= e($pg['title']) ?></h1>
    <?php if ($pg['photo']): ?><img class="pg-photo" src="<?= e(upload_url($pg['photo'])) ?>" alt=""><?php endif; ?>
    <?= paras($pg['body']) ?>
    <?php if ($slug === 'about'): $pi = principal_info(); ?>
    <section id="bani" class="bani">
      <h2 class="h"><?= e($pi['title']) ?></h2>
      <?= paras($pi['body']) ?>
      <p class="sig"><b><?= e($pi['name'] ?: $pi['des']) ?></b><br><?= e($pi['des']) ?><br><?= e(site()['site_name']) ?></p>
    </section>
    <?php endif; ?>
  </article>
  <?php if ($slug === 'about'): ?><div class="about-side"><?= principal_card(false) ?></div><?php endif; ?>
</div>
<?php page_foot();
