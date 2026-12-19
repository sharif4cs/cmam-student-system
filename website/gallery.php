<?php
require __DIR__ . '/inc/layout.php';
$pdo = web_db();
$albums = array_column($pdo->query("SELECT DISTINCT album FROM web_gallery WHERE COALESCE(album,'')<>'' ORDER BY album")->fetchAll(), 'album');
$al = (string)($_GET['album'] ?? '');
if ($al !== '' && in_array($al, $albums, true)) { $st = $pdo->prepare('SELECT * FROM web_gallery WHERE album=? ORDER BY sort, id DESC'); $st->execute([$al]); $rows = $st->fetchAll(); }
else { $al = ''; $rows = $pdo->query('SELECT * FROM web_gallery ORDER BY sort, id DESC')->fetchAll(); }
page_head('গ্যালারি', 'gallery');
?>
<div class="wrap"><section class="card">
  <h1 class="h">ফটো গ্যালারি</h1>
  <?php if ($albums): ?><div class="chips"><a href="gallery.php"<?= $al === '' ? ' class="on"' : '' ?>>সব</a><?php foreach ($albums as $a): ?><a href="?album=<?= e(rawurlencode($a)) ?>"<?= $a === $al ? ' class="on"' : '' ?>><?= e($a) ?></a><?php endforeach; ?></div><?php endif; ?>
  <?php if (!$rows): ?><p class="mut">এখনো কোনো ছবি নেই।</p><?php endif; ?>
  <div class="gal"><?php foreach ($rows as $p): ?><a href="<?= e(upload_url($p['file'])) ?>" target="_blank"><img loading="lazy" src="<?= e(thumb_url($p['file'])) ?>" alt="<?= e($p['title']) ?>"><?php if ($p['title']): ?><span><?= e($p['title']) ?></span><?php endif; ?></a><?php endforeach; ?></div>
</section></div>
<?php page_foot();
