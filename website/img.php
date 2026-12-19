<?php
/* Pictures from the internal app that the public may see:
   ?logo=1 institution logo, ?t=<id> teacher photo (only teachers shown on the site),
   ?s=<id>&e=&k= student photo, only through a signed link made after a correct ID + birth date. */
require __DIR__ . '/inc/boot.php';
function nf() { http_response_code(404); exit; }
$app = wcfg()['app_dir'];
$file = '';
$private = false;
if (isset($_GET['logo'])) {
    $l = card_settings()['logo'] ?? '';
    if ($l) $file = $app . '/' . $l;
} elseif (isset($_GET['t'])) {
    $st = web_db()->prepare("SELECT photo FROM teachers WHERE id=? AND COALESCE(active,1)=1 AND COALESCE(web_show,'')<>'0'");
    $st->execute([(int)$_GET['t']]);
    $p = basename((string)$st->fetchColumn());
    if ($p !== '') $file = $app . '/uploads/photos/' . $p;
} elseif (isset($_GET['s'])) {
    $id = (int)$_GET['s']; $exp = (int)($_GET['e'] ?? 0);
    $k = (string)($_GET['k'] ?? '');
    if ($exp < time() || !hash_equals(substr(hash_hmac('sha256', "s$id|$exp", web_secret()), 0, 24), $k)) nf();
    $st = web_db()->prepare('SELECT photo FROM students WHERE id=?'); $st->execute([$id]);
    $p = basename((string)$st->fetchColumn());
    if ($p !== '') $file = $app . '/uploads/photos/' . $p;
    $private = true;
}
if ($file === '' || !is_file($file) || !preg_match('/\.(jpe?g|png|webp|gif)$/i', $file)) nf();
$types = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'gif' => 'image/gif'];
header('Content-Type: ' . $types[strtolower(pathinfo($file, PATHINFO_EXTENSION))]);
header('Cache-Control: ' . ($private ? 'private, no-store' : 'public, max-age=86400'));
header('X-Content-Type-Options: nosniff');
header('Content-Length: ' . filesize($file));
readfile($file);
