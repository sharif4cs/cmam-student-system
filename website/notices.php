<?php
require __DIR__ . '/inc/layout.php';
$pdo = web_db();
$id = (int)($_GET['id'] ?? 0);
if ($id) {
    $st = $pdo->prepare('SELECT * FROM web_notices WHERE id=? AND published=1'); $st->execute([$id]);
    $n = $st->fetch();
    if (!$n) { http_response_code(404); }
    page_head($n ? $n['title'] : 'নোটিশ পাওয়া যায়নি', 'notices');
    echo '<div class="wrap"><article class="card prose">';
    if (!$n) echo '<h1 class="h">নোটিশ পাওয়া যায়নি</h1><p><a href="notices.php">← সব নোটিশ</a></p>';
    else {
        echo '<p class="mut">' . e(bn_date($n['notice_date'])) . '</p><h1 class="h">' . e($n['title']) . '</h1>' . paras($n['body']);
        if ($n['file']) {
            $u = upload_url($n['file']);
            if (preg_match('/\.pdf$/i', $n['file'])) echo '<p><a class="btn" href="' . e($u) . '" target="_blank">📄 ' . e($n['file_name'] ?: 'সংযুক্ত ফাইল') . ' (PDF)</a></p><iframe class="pdf" src="' . e($u) . '"></iframe>';
            else echo '<p><a href="' . e($u) . '" target="_blank"><img class="notice-img" src="' . e($u) . '" alt=""></a></p>';
        }
        echo '<p><a href="notices.php">← সব নোটিশ</a></p>';
    }
    echo '</article></div>';
    page_foot(); exit;
}
$per = 20; $pg = max(1, (int)($_GET['page'] ?? 1));
$total = (int)$pdo->query('SELECT COUNT(*) FROM web_notices WHERE published=1')->fetchColumn();
$rows = $pdo->query('SELECT id, title, notice_date, pinned, file FROM web_notices WHERE published=1 ORDER BY pinned DESC, notice_date DESC, id DESC LIMIT ' . $per . ' OFFSET ' . (($pg - 1) * $per))->fetchAll();
page_head('নোটিশ বোর্ড', 'notices');
?>
<div class="wrap"><section class="card">
  <h1 class="h">নোটিশ বোর্ড</h1>
  <?php if (!$rows): ?><p class="mut">এখনো কোনো নোটিশ নেই।</p><?php else: ?>
  <table class="tbl"><thead><tr><th>তারিখ</th><th>শিরোনাম</th><th></th></tr></thead><tbody>
  <?php foreach ($rows as $n): ?>
    <tr><td class="nowrap"><?= e(bn_date($n['notice_date'])) ?></td><td><a href="notices.php?id=<?= (int)$n['id'] ?>"><?= $n['pinned'] ? '📌 ' : '' ?><?= e($n['title']) ?></a></td><td><?= $n['file'] ? '📎' : '' ?></td></tr>
  <?php endforeach; ?>
  </tbody></table>
  <?php endif; ?>
  <?php if ($total > $per): ?><div class="pager"><?php for ($i = 1; $i <= ceil($total / $per); $i++): ?><a href="?page=<?= $i ?>"<?= $i === $pg ? ' class="on"' : '' ?>><?= bn($i) ?></a><?php endfor; ?></div><?php endif; ?>
</section></div>
<?php page_foot();
