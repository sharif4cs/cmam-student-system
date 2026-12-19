<?php
require __DIR__ . '/inc/layout.php';
$slug = in_array($_GET['p'] ?? '', ['about', 'principal', 'history', 'admission'], true) ? $_GET['p'] : 'about';
$pg = web_page($slug);
page_head($pg['title'], $slug === 'admission' ? 'admission' : 'about');
?>
<div class="wrap page2">
  <aside class="side card">
    <a href="about.php"<?= $slug === 'about' ? ' class="on"' : '' ?>><?= e(web_page('about')['title']) ?></a>
    <a href="about.php?p=principal"<?= $slug === 'principal' ? ' class="on"' : '' ?>><?= e(web_page('principal')['title']) ?></a>
    <a href="about.php?p=history"<?= $slug === 'history' ? ' class="on"' : '' ?>><?= e(web_page('history')['title']) ?></a>
    <a href="about.php?p=admission"<?= $slug === 'admission' ? ' class="on"' : '' ?>><?= e(web_page('admission')['title']) ?></a>
  </aside>
  <article class="card prose">
    <h1 class="h"><?= e($pg['title']) ?></h1>
    <?php if ($pg['photo']): ?><img class="pg-photo" src="<?= e(upload_url($pg['photo'])) ?>" alt=""><?php endif; ?>
    <?= paras($pg['body']) ?>
    <?php if ($slug === 'principal'): ?><p class="sig"><b><?= e(site()['principal']) ?></b><br><?= e(site()['site_name']) ?></p><?php endif; ?>
  </article>
</div>
<?php page_foot();
