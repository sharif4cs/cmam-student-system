<?php
/* Website admin: its own users and login (not the internal app's).
   Manages only the website's notices, pictures, slides, page texts and contact details.
   It never changes students, teachers or certificates. */
require __DIR__ . '/../inc/boot.php';
require_once __DIR__ . '/../inc/principal.php';
$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_set_cookie_params(['lifetime' => 0, 'path' => wbase() . 'admin/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => $https]);
session_name('CMAMWEB');
session_start();
header('Content-Type: text/html; charset=utf-8');
header('Cache-Control: no-store');
header('X-Frame-Options: DENY');
const IDLE = 3600;
const UP_MAX = 10 * 1024 * 1024;

function csrf() { if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(16)); return $_SESSION['csrf']; }
function csrf_field() { return '<input type="hidden" name="csrf" value="' . e(csrf()) . '">'; }
function go($p, $msg = '') { if ($msg !== '') $_SESSION['flash'] = $msg; header('Location: index.php' . ($p ? '?p=' . $p : '')); exit; }
function me() { return $_SESSION['wuid'] ?? 0; }
function post($k, $d = '') { return isset($_POST[$k]) ? trim((string)$_POST[$k]) : $d; }

/* pictures are re-encoded (any hidden script is lost) and made smaller; PDFs are checked by their first bytes */
function save_upload($field, $dir, $allowPdf = false, $maxW = 1600, $idx = null) {
    $f = $_FILES[$field] ?? null;
    if (!$f) return null;
    $tmp = $idx === null ? $f['tmp_name'] : $f['tmp_name'][$idx];
    $err = $idx === null ? $f['error'] : $f['error'][$idx];
    $size = $idx === null ? $f['size'] : $f['size'][$idx];
    $orig = $idx === null ? $f['name'] : $f['name'][$idx];
    if ($err === UPLOAD_ERR_NO_FILE) return null;
    if ($err !== UPLOAD_ERR_OK || !is_uploaded_file($tmp)) throw new RuntimeException('ফাইল আপলোড হয়নি (সাইজ সর্বোচ্চ ১০ MB)।');
    if ($size > UP_MAX) throw new RuntimeException('ফাইল ১০ MB এর বেশি বড়।');
    $path = WEB_DIR . '/uploads/' . $dir;
    if (!is_dir($path)) mkdir($path, 0775, true);
    $name = date('Ymd') . '_' . bin2hex(random_bytes(6));
    $head = (string)file_get_contents($tmp, false, null, 0, 5);
    if ($allowPdf && $head === '%PDF-') {
        move_uploaded_file($tmp, "$path/$name.pdf");
        return ['file' => "$dir/$name.pdf", 'name' => mb_substr(basename($orig), 0, 120)];
    }
    $info = @getimagesize($tmp);
    if (!$info || !in_array($info[2], [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP, IMAGETYPE_GIF], true)) throw new RuntimeException($allowPdf ? 'শুধু ছবি (JPG, PNG) অথবা PDF দেওয়া যাবে।' : 'শুধু ছবি (JPG, PNG) দেওয়া যাবে।');
    if (!function_exists('imagecreatefromstring')) throw new RuntimeException('সার্ভারে GD চালু নেই।');
    $src = imagecreatefromstring(file_get_contents($tmp));
    if (!$src) throw new RuntimeException('ছবিটি পড়া যায়নি।');
    if ($info[2] === IMAGETYPE_JPEG && function_exists('exif_read_data')) {   // phone photos: turn upright
        $o = (int)(@exif_read_data($tmp)['Orientation'] ?? 1);
        $rot = [3 => 180, 6 => -90, 8 => 90][$o] ?? 0;
        if ($rot) { $r = imagerotate($src, $rot, 0); if ($r) { imagedestroy($src); $src = $r; } }
    }
    $out = function ($img, $w, $file) {
        $sw = imagesx($img); $sh = imagesy($img);
        $nw = min($w, $sw); $nh = (int)round($sh * $nw / $sw);
        $d = imagecreatetruecolor($nw, $nh);
        imagefill($d, 0, 0, imagecolorallocate($d, 255, 255, 255));
        imagecopyresampled($d, $img, 0, 0, 0, 0, $nw, $nh, $sw, $sh);
        imagejpeg($d, $file, 84);
        imagedestroy($d);
    };
    $out($src, $maxW, "$path/$name.jpg");
    $out($src, 480, "$path/t_$name.jpg");
    imagedestroy($src);
    return ['file' => "$dir/$name.jpg", 'name' => mb_substr(basename($orig), 0, 120)];
}
function drop_file($f) {
    $f = (string)$f;
    if ($f === '' || strpos($f, '..') !== false) return;
    @unlink(WEB_DIR . '/uploads/' . $f);
    @unlink(WEB_DIR . '/uploads/' . dirname($f) . '/t_' . basename($f));
}

$pdo = web_db();
$p = $_GET['p'] ?? 'dash';
// idle logout
if (me() && time() - ($_SESSION['wlast'] ?? 0) > IDLE) { $_SESSION = []; session_regenerate_id(true); }
if (me()) $_SESSION['wlast'] = time();

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!hash_equals(csrf(), (string)($_POST['csrf'] ?? ''))) go($p, 'পাতাটির মেয়াদ শেষ। আবার চেষ্টা করুন।');
    try {
        $act = $_POST['act'] ?? '';
        if ($act === 'login') {
            if (too_many('login', 5)) go('', 'অনেকবার ভুল হয়েছে। এক মিনিট পরে চেষ্টা করুন।');
            $st = $pdo->prepare('SELECT * FROM web_users WHERE username=? AND active=1'); $st->execute([post('username')]);
            $u = $st->fetch();
            if (!$u || !password_verify((string)($_POST['password'] ?? ''), $u['pass'])) { web_log('login', post('username'), false); go('', 'ইউজারনেম বা পাসওয়ার্ড ভুল।'); }
            session_regenerate_id(true);
            $_SESSION['wuid'] = (int)$u['id']; $_SESSION['wname'] = $u['name'] ?: $u['username']; $_SESSION['wlast'] = time(); $_SESSION['must'] = (int)$u['must_change'];
            $pdo->prepare('UPDATE web_users SET last_login=? WHERE id=?')->execute([web_now(), $u['id']]);
            web_log('login', $u['username'], true);
            go($u['must_change'] ? 'password' : 'dash');
        }
        if (!me()) go('');
        if ($act === 'logout') { $_SESSION = []; session_regenerate_id(true); go(''); }
        if ($act === 'password') {
            $st = $pdo->prepare('SELECT pass FROM web_users WHERE id=?'); $st->execute([me()]);
            if (!password_verify((string)($_POST['old'] ?? ''), (string)$st->fetchColumn())) throw new RuntimeException('বর্তমান পাসওয়ার্ড ভুল।');
            $n = (string)($_POST['new'] ?? '');
            if (mb_strlen($n) < 8) throw new RuntimeException('নতুন পাসওয়ার্ড অন্তত ৮ অক্ষরের দিন।');
            if ($n !== (string)($_POST['new2'] ?? '')) throw new RuntimeException('দুইবার একই পাসওয়ার্ড লিখুন।');
            $pdo->prepare('UPDATE web_users SET pass=?, must_change=0 WHERE id=?')->execute([password_hash($n, PASSWORD_DEFAULT), me()]);
            $_SESSION['must'] = 0;
            go('dash', 'পাসওয়ার্ড বদলানো হয়েছে।');
        }
        if (!empty($_SESSION['must'])) go('password', 'আগে পাসওয়ার্ড বদলান।');
        switch ($act) {
            case 'notice_save':
                $id = (int)post('id');
                if (post('title') === '') throw new RuntimeException('শিরোনাম লিখুন।');
                $d = post('notice_date') ?: date('Y-m-d');
                if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $d)) throw new RuntimeException('তারিখ ঠিক নয়।');
                $up = save_upload('file', 'notices', true);
                $row = [post('title'), post('body'), $d, isset($_POST['pinned']) ? 1 : 0, isset($_POST['published']) ? 1 : 0, web_now()];
                if ($id) {
                    $old = $pdo->prepare('SELECT file FROM web_notices WHERE id=?'); $old->execute([$id]); $oldf = (string)$old->fetchColumn();
                    $pdo->prepare('UPDATE web_notices SET title=?, body=?, notice_date=?, pinned=?, published=?, updated_at=? WHERE id=?')->execute([...$row, $id]);
                    if ($up || isset($_POST['nofile'])) { $pdo->prepare('UPDATE web_notices SET file=?, file_name=? WHERE id=?')->execute([$up['file'] ?? '', $up['name'] ?? '', $id]); drop_file($oldf); }
                } else {
                    $pdo->prepare('INSERT INTO web_notices (title, body, notice_date, pinned, published, updated_at, file, file_name, created_by, created_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
                        ->execute([...$row, $up['file'] ?? '', $up['name'] ?? '', $_SESSION['wname'], web_now()]);
                }
                go('notices', 'নোটিশ সেভ হয়েছে।');
            case 'notice_delete':
                $st = $pdo->prepare('SELECT file FROM web_notices WHERE id=?'); $st->execute([(int)post('id')]); drop_file($st->fetchColumn());
                $pdo->prepare('DELETE FROM web_notices WHERE id=?')->execute([(int)post('id')]);
                go('notices', 'নোটিশ মুছে ফেলা হয়েছে।');
            case 'gallery_add':
                $n = 0;
                foreach (array_keys((array)($_FILES['files']['name'] ?? [])) as $i) {
                    $up = save_upload('files', 'gallery', false, 1600, $i);
                    if (!$up) continue;
                    $pdo->prepare('INSERT INTO web_gallery (album, title, file, sort, created_at) VALUES (?,?,?,0,?)')->execute([post('album'), post('title'), $up['file'], web_now()]);
                    $n++;
                }
                go('gallery', $n ? bn($n) . 'টি ছবি যোগ হয়েছে।' : 'কোনো ছবি বাছাই করা হয়নি।');
            case 'gallery_delete':
                $st = $pdo->prepare('SELECT file FROM web_gallery WHERE id=?'); $st->execute([(int)post('id')]); drop_file($st->fetchColumn());
                $pdo->prepare('DELETE FROM web_gallery WHERE id=?')->execute([(int)post('id')]);
                go('gallery', 'ছবি মুছে ফেলা হয়েছে।');
            case 'slide_add':
                $up = save_upload('file', 'slides', false, 1920);
                if (!$up) throw new RuntimeException('একটি ছবি বাছাই করুন।');
                $pdo->prepare('INSERT INTO web_slides (title, subtitle, file, sort, active, created_at) VALUES (?,?,?,?,1,?)')->execute([post('title'), post('subtitle'), $up['file'], (int)post('sort'), web_now()]);
                go('slides', 'ব্যানার যোগ হয়েছে।');
            case 'slide_save':
                $pdo->prepare('UPDATE web_slides SET title=?, subtitle=?, sort=?, active=? WHERE id=?')->execute([post('title'), post('subtitle'), (int)post('sort'), isset($_POST['active']) ? 1 : 0, (int)post('id')]);
                go('slides', 'সেভ হয়েছে।');
            case 'slide_delete':
                $st = $pdo->prepare('SELECT file FROM web_slides WHERE id=?'); $st->execute([(int)post('id')]); drop_file($st->fetchColumn());
                $pdo->prepare('DELETE FROM web_slides WHERE id=?')->execute([(int)post('id')]);
                go('slides', 'ব্যানার মুছে ফেলা হয়েছে।');
            case 'page_save':
                $slug = post('slug');
                $pg = web_page($slug);
                if (!in_array($slug, ['about', 'principal', 'history', 'admission'], true)) throw new RuntimeException('পাতা পাওয়া যায়নি।');
                $up = save_upload('photo', 'pages', false, 1000);
                $photo = $pg['photo'];
                if ($up || isset($_POST['nophoto'])) { drop_file($photo); $photo = $up['file'] ?? ''; }
                $pdo->prepare('UPDATE web_pages SET title=?, body=?, photo=?, updated_at=? WHERE slug=?')->execute([post('title') ?: $pg['title'], post('body'), $photo, web_now(), $slug]);
                header('Location: index.php?p=pages&slug=' . $slug); $_SESSION['flash'] = 'পাতা সেভ হয়েছে।'; exit;
            case 'bani_save':
                $pg = web_page('principal');
                $up = save_upload('photo', 'pages', false, 1000);
                $photo = $pg['photo'];
                if ($up || isset($_POST['nophoto'])) { drop_file($photo); $photo = $up['file'] ?? ''; }
                if (post('body') === '') throw new RuntimeException('বাণীর লেখা খালি রাখা যাবে না।');
                $pdo->prepare('UPDATE web_pages SET title=?, body=?, photo=?, updated_at=? WHERE slug=?')->execute([post('title') ?: 'অধ্যক্ষের বাণী', post('body'), $photo, web_now(), 'principal']);
                wset('pr_name', post('pr_name')); wset('pr_des', post('pr_des'));
                go('bani', 'অধ্যক্ষের বাণী সেভ হয়েছে।');
            case 'settings':
                foreach (array_keys(SITE_FIELDS) as $k) wset('site_' . $k, post($k));
                go('settings', 'সেটিংস সেভ হয়েছে।');
            case 'user_add':
                $u = post('username');
                if (!preg_match('/^[a-zA-Z0-9_.]{3,32}$/', $u)) throw new RuntimeException('ইউজারনেম ৩-৩২ অক্ষরের ইংরেজি হতে হবে।');
                if (mb_strlen((string)($_POST['password'] ?? '')) < 8) throw new RuntimeException('পাসওয়ার্ড অন্তত ৮ অক্ষরের দিন।');
                $c = $pdo->prepare('SELECT COUNT(*) FROM web_users WHERE username=?'); $c->execute([$u]);
                if ($c->fetchColumn()) throw new RuntimeException('এই ইউজারনেম আগেই আছে।');
                $pdo->prepare('INSERT INTO web_users (username, pass, name, active, must_change, created_at) VALUES (?,?,?,1,1,?)')->execute([$u, password_hash($_POST['password'], PASSWORD_DEFAULT), post('name'), web_now()]);
                go('users', 'ইউজার যোগ হয়েছে। প্রথম লগইনে পাসওয়ার্ড বদলাতে হবে।');
            case 'user_toggle':
                $id = (int)post('id');
                if ($id === me()) throw new RuntimeException('নিজেকে বন্ধ করা যাবে না।');
                $pdo->prepare('UPDATE web_users SET active=1-active WHERE id=?')->execute([$id]);
                go('users', 'সেভ হয়েছে।');
            case 'user_reset':
                if (mb_strlen((string)($_POST['password'] ?? '')) < 8) throw new RuntimeException('পাসওয়ার্ড অন্তত ৮ অক্ষরের দিন।');
                $pdo->prepare('UPDATE web_users SET pass=?, must_change=1 WHERE id=?')->execute([password_hash($_POST['password'], PASSWORD_DEFAULT), (int)post('id')]);
                go('users', 'নতুন পাসওয়ার্ড সেট হয়েছে।');
        }
    } catch (RuntimeException $e) {
        $_SESSION['flash'] = '⚠ ' . $e->getMessage();
        header('Location: ' . ($_SERVER['REQUEST_URI'] ?? 'index.php')); exit;
    }
}

$flash = $_SESSION['flash'] ?? ''; unset($_SESSION['flash']);
$s = site();
$MENU = ['dash' => '🏠 ড্যাশবোর্ড', 'notices' => '📢 নোটিশ', 'gallery' => '🖼 গ্যালারি', 'slides' => '🎞 ব্যানার', 'bani' => '🕌 অধ্যক্ষের বাণী', 'pages' => '📝 পাতার লেখা', 'settings' => '⚙ যোগাযোগ ও তথ্য', 'log' => '🔎 যাচাই লগ', 'users' => '👥 ইউজার', 'password' => '🔑 পাসওয়ার্ড'];
?><!DOCTYPE html>
<html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>ওয়েবসাইট অ্যাডমিন | <?= e($s['site_name']) ?></title>
<link rel="icon" href="../img.php?logo=1">
<link rel="stylesheet" href="../assets/fonts.css?v=1">
<link rel="stylesheet" href="../assets/admin.css?v=20261219b">
</head><body>
<?php if (!me()): ?>
<div class="login"><form method="post" class="box">
  <?php if ($s['has_logo']): ?><img src="../img.php?logo=1" alt=""><?php endif; ?>
  <h1>ওয়েবসাইট অ্যাডমিন</h1><p class="mut"><?= e($s['site_name']) ?></p>
  <?php if ($flash): ?><div class="flash"><?= e($flash) ?></div><?php endif; ?>
  <?= csrf_field() ?><input type="hidden" name="act" value="login">
  <label>ইউজারনেম<input name="username" required autofocus autocomplete="username"></label>
  <label>পাসওয়ার্ড<input type="password" name="password" required autocomplete="current-password"></label>
  <button class="btn">লগইন</button>
  <p class="mut small">এটি শুধু ওয়েবসাইটের নোটিশ, ছবি ও লেখা পরিচালনার জন্য। সফটওয়্যারের লগইন এখানে চলবে না।</p>
  <a class="small" href="../index.php">← ওয়েবসাইটে ফিরে যান</a>
</form></div>
<?php else: if (!empty($_SESSION['must'])) $p = 'password'; if (!isset($MENU[$p])) $p = 'dash'; ?>
<div class="shell">
<aside class="sb">
  <div class="sb-h"><?php if ($s['has_logo']): ?><img src="../img.php?logo=1" alt=""><?php endif; ?><b>ওয়েবসাইট অ্যাডমিন</b></div>
  <?php foreach ($MENU as $k => $t): ?><a href="?p=<?= $k ?>"<?= $k === $p ? ' class="on"' : '' ?>><?= $t ?></a><?php endforeach; ?>
  <a href="../index.php" target="_blank">🌐 ওয়েবসাইট দেখুন</a>
  <form method="post"><?= csrf_field() ?><input type="hidden" name="act" value="logout"><button class="lo">⎋ লগআউট (<?= e($_SESSION['wname']) ?>)</button></form>
</aside>
<main class="mn">
<?php if ($flash): ?><div class="flash"><?= e($flash) ?></div><?php endif; ?>
<?php
switch ($p) {
case 'dash':
    $c = fn($sql) => (int)$pdo->query($sql)->fetchColumn();
    $today = date('Y-m-d');
    echo '<h1>ড্যাশবোর্ড</h1><div class="tiles">';
    foreach ([['নোটিশ', $c('SELECT COUNT(*) FROM web_notices'), 'notices'], ['গ্যালারির ছবি', $c('SELECT COUNT(*) FROM web_gallery'), 'gallery'], ['ব্যানার', $c('SELECT COUNT(*) FROM web_slides WHERE active=1'), 'slides'],
              ['আজ যাচাই', $c("SELECT COUNT(*) FROM web_log WHERE kind='verify' AND at>='$today'"), 'log']] as $t)
        echo '<a class="tile" href="?p=' . $t[2] . '"><b>' . bn($t[1]) . '</b><span>' . e($t[0]) . '</span></a>';
    echo '</div><div class="panel"><h2>দ্রুত কাজ</h2><p><a class="btn" href="?p=notices&edit=0">➕ নতুন নোটিশ</a> <a class="btn ghost" href="?p=gallery">🖼 ছবি যোগ করুন</a> <a class="btn ghost" href="?p=bani">🕌 অধ্যক্ষের বাণী</a> <a class="btn ghost" href="?p=pages">📝 পাতার লেখা বদলান</a></p>
      <p class="mut">শিক্ষকদের তথ্য সফটওয়্যার থেকে আসে, এখান থেকে বদলানো যায় না। কোনো শিক্ষককে ওয়েবসাইটে লুকাতে সফটওয়্যারের শিক্ষক এডিট পাতায় "ওয়েবসাইটে দেখাবে: না" করুন।</p></div>';
    break;

case 'notices':
    if (isset($_GET['edit'])) {
        $n = ['id' => 0, 'title' => '', 'body' => '', 'notice_date' => date('Y-m-d'), 'pinned' => 0, 'published' => 1, 'file' => '', 'file_name' => ''];
        if ((int)$_GET['edit']) { $st = $pdo->prepare('SELECT * FROM web_notices WHERE id=?'); $st->execute([(int)$_GET['edit']]); $n = $st->fetch() ?: $n; }
        echo '<h1>' . ($n['id'] ? 'নোটিশ এডিট' : 'নতুন নোটিশ') . '</h1><form method="post" enctype="multipart/form-data" class="panel form">' . csrf_field() . '<input type="hidden" name="act" value="notice_save"><input type="hidden" name="id" value="' . (int)$n['id'] . '">
          <label class="full">শিরোনাম *<input name="title" required maxlength="250" value="' . e($n['title']) . '"></label>
          <label>তারিখ<input type="date" name="notice_date" value="' . e($n['notice_date']) . '"></label>
          <label>ফাইল (PDF বা ছবি, ঐচ্ছিক)<input type="file" name="file" accept=".pdf,image/*"></label>
          <label class="full">বিস্তারিত<textarea name="body" rows="9">' . e($n['body']) . '</textarea></label>
          <div class="full checks"><label><input type="checkbox" name="pinned"' . ($n['pinned'] ? ' checked' : '') . '> 📌 উপরে পিন করে রাখুন</label><label><input type="checkbox" name="published"' . ($n['published'] ? ' checked' : '') . '> ওয়েবসাইটে প্রকাশ করুন</label>' .
          ($n['file'] ? '<label><input type="checkbox" name="nofile"> সংযুক্ত ফাইল মুছুন (<a href="' . e(upload_url($n['file'])) . '" target="_blank">' . e($n['file_name'] ?: 'ফাইল') . '</a>)</label>' : '') . '</div>
          <div class="full"><button class="btn">✔ সেভ করুন</button> <a class="btn ghost" href="?p=notices">বাতিল</a></div></form>';
        break;
    }
    $rows = $pdo->query('SELECT * FROM web_notices ORDER BY pinned DESC, notice_date DESC, id DESC')->fetchAll();
    echo '<div class="ph"><h1>নোটিশ</h1><a class="btn" href="?p=notices&edit=0">➕ নতুন নোটিশ</a></div><div class="panel">';
    if (!$rows) echo '<p class="mut">এখনো কোনো নোটিশ নেই।</p>';
    else {
        echo '<table class="tbl"><tr><th>তারিখ</th><th>শিরোনাম</th><th>অবস্থা</th><th></th></tr>';
        foreach ($rows as $n) echo '<tr><td class="nw">' . e(bn_date($n['notice_date'])) . '</td><td>' . ($n['pinned'] ? '📌 ' : '') . e($n['title']) . ($n['file'] ? ' 📎' : '') . '</td><td>' . ($n['published'] ? '<span class="ok">প্রকাশিত</span>' : '<span class="off">খসড়া</span>') . '</td><td class="nw r"><a class="btn sm ghost" href="?p=notices&edit=' . (int)$n['id'] . '">✏ এডিট</a> <form method="post" class="inl" onsubmit="return confirm(\'নোটিশটি মুছে ফেলবেন?\')">' . csrf_field() . '<input type="hidden" name="act" value="notice_delete"><input type="hidden" name="id" value="' . (int)$n['id'] . '"><button class="btn sm red">🗑</button></form></td></tr>';
        echo '</table>';
    }
    echo '</div>';
    break;

case 'gallery':
    $albums = array_column($pdo->query("SELECT DISTINCT album FROM web_gallery WHERE COALESCE(album,'')<>'' ORDER BY album")->fetchAll(), 'album');
    echo '<h1>গ্যালারি</h1><form method="post" enctype="multipart/form-data" class="panel form">' . csrf_field() . '<input type="hidden" name="act" value="gallery_add">
      <label>অ্যালবাম (যেমন বার্ষিক ক্রীড়া ২০২৭)<input name="album" list="albums"><datalist id="albums">' . implode('', array_map(fn($a) => '<option value="' . e($a) . '">', $albums)) . '</datalist></label>
      <label>ক্যাপশন (ঐচ্ছিক)<input name="title"></label>
      <label class="full">ছবি (একসাথে অনেকগুলো বাছাই করা যাবে)<input type="file" name="files[]" accept="image/*" multiple required></label>
      <div class="full"><button class="btn">⬆ আপলোড করুন</button></div></form><div class="panel"><div class="gal">';
    foreach ($pdo->query('SELECT * FROM web_gallery ORDER BY id DESC')->fetchAll() as $g)
        echo '<div class="gi"><img loading="lazy" src="' . e(thumb_url($g['file'])) . '" alt=""><span>' . e(trim($g['album'] . ' · ' . $g['title'], ' ·')) . '</span><form method="post" onsubmit="return confirm(\'ছবিটি মুছে ফেলবেন?\')">' . csrf_field() . '<input type="hidden" name="act" value="gallery_delete"><input type="hidden" name="id" value="' . (int)$g['id'] . '"><button class="btn sm red">🗑</button></form></div>';
    echo '</div></div>';
    break;

case 'slides':
    echo '<h1>হোম পেজের ব্যানার</h1><p class="mut">চওড়া ছবি দিন (যেমন ১৯২০×৮০০)। একাধিক থাকলে ৫ সেকেন্ড পরপর বদলাবে। কোনো ব্যানার না থাকলে প্রতিষ্ঠানের নাম দেখাবে।</p>
      <form method="post" enctype="multipart/form-data" class="panel form">' . csrf_field() . '<input type="hidden" name="act" value="slide_add">
      <label>শিরোনাম<input name="title"></label><label>নিচের লেখা<input name="subtitle"></label><label>ক্রম<input type="number" name="sort" value="0"></label>
      <label>ছবি *<input type="file" name="file" accept="image/*" required></label><div class="full"><button class="btn">➕ ব্যানার যোগ করুন</button></div></form>';
    foreach ($pdo->query('SELECT * FROM web_slides ORDER BY sort, id DESC')->fetchAll() as $sl)
        echo '<div class="panel slide-row"><img src="' . e(thumb_url($sl['file'])) . '" alt=""><form method="post" class="form">' . csrf_field() . '<input type="hidden" name="act" value="slide_save"><input type="hidden" name="id" value="' . (int)$sl['id'] . '">
          <label>শিরোনাম<input name="title" value="' . e($sl['title']) . '"></label><label>নিচের লেখা<input name="subtitle" value="' . e($sl['subtitle']) . '"></label><label>ক্রম<input type="number" name="sort" value="' . (int)$sl['sort'] . '"></label>
          <label class="ck"><input type="checkbox" name="active"' . ($sl['active'] ? ' checked' : '') . '> দেখাবে</label><div class="full"><button class="btn sm">✔ সেভ</button></div></form>
          <form method="post" onsubmit="return confirm(\'ব্যানারটি মুছে ফেলবেন?\')">' . csrf_field() . '<input type="hidden" name="act" value="slide_delete"><input type="hidden" name="id" value="' . (int)$sl['id'] . '"><button class="btn sm red">🗑 মুছুন</button></form></div>';
    break;

case 'pages':
    if (($_GET['slug'] ?? '') === 'principal') { header('Location: index.php?p=bani'); exit; }
    $slug = in_array($_GET['slug'] ?? '', ['about', 'history', 'admission'], true) ? $_GET['slug'] : 'about';
    $pg = web_page($slug);
    echo '<h1>পাতার লেখা</h1><div class="chips">';
    foreach (['about', 'history', 'admission'] as $k) echo '<a href="?p=pages&slug=' . $k . '"' . ($k === $slug ? ' class="on"' : '') . '>' . e(web_page($k)['title']) . '</a>';
    echo '</div><form method="post" enctype="multipart/form-data" class="panel form">' . csrf_field() . '<input type="hidden" name="act" value="page_save"><input type="hidden" name="slug" value="' . e($slug) . '">
      <label class="full">পাতার নাম<input name="title" value="' . e($pg['title']) . '"></label>
      <label class="full">লেখা (একটি খালি লাইন দিলে নতুন অনুচ্ছেদ)<textarea name="body" rows="16">' . e($pg['body']) . '</textarea></label>
      <label>ছবি (ঐচ্ছিক' . ($slug === 'principal' ? ', অধ্যক্ষের ছবি' : '') . ')<input type="file" name="photo" accept="image/*"></label>' .
      ($pg['photo'] ? '<div><img src="' . e(thumb_url($pg['photo'])) . '" style="height:110px;border-radius:8px" alt=""><label class="ck"><input type="checkbox" name="nophoto"> ছবি মুছুন</label></div>' : '') .
      '<div class="full"><button class="btn">✔ সেভ করুন</button> <a class="btn ghost" target="_blank" href="../about.php?p=' . e($slug) . '">👁 দেখুন</a></div></form>';
    break;

case 'bani':
    $pg = web_page('principal'); $pi = principal_info();
    echo '<h1>অধ্যক্ষের বাণী</h1><p class="mut">এখানে যা লিখবেন তা ওয়েবসাইটের "পরিচিতি" পাতায় দেখাবে, আর হোম পেজের ডান পাশে ছবিসহ অধ্যক্ষের প্যানেল থাকবে।</p>
      <form method="post" enctype="multipart/form-data" class="panel form bani-form">' . csrf_field() . '<input type="hidden" name="act" value="bani_save">
      <div class="bani-ph"><img src="' . e($pi['photo'] ?: '') . '" alt="" onerror="this.style.visibility=\'hidden\'"><label>নতুন ছবি<input type="file" name="photo" accept="image/*"></label>' . ($pg['photo'] ? '<label class="ck"><input type="checkbox" name="nophoto"> আপলোড করা ছবি মুছুন</label>' : '') . '</div>
      <div class="bani-f">
        <label>অধ্যক্ষের নাম<input name="pr_name" value="' . e((string)wget('pr_name', '')) . '" placeholder="' . e($pi['name']) . '"></label>
        <label>পদবি<input name="pr_des" value="' . e((string)wget('pr_des', '')) . '" placeholder="' . e($pi['des']) . '"></label>
        <label class="full">শিরোনাম<input name="title" value="' . e($pg['title']) . '"></label>
        <label class="full">বাণী (একটি খালি লাইন দিলে নতুন অনুচ্ছেদ)<textarea name="body" rows="14" required>' . e($pg['body']) . '</textarea></label>
        <div class="full"><button class="btn">✔ সেভ করুন</button> <a class="btn ghost" target="_blank" href="../about.php#bani">👁 ওয়েবসাইটে দেখুন</a></div>
      </div></form>';
    break;

case 'settings':
    echo '<h1>যোগাযোগ ও প্রতিষ্ঠানের তথ্য</h1><p class="mut">খালি রাখলে সফটওয়্যারের সেটিংস (প্যাড/কার্ড) থেকে নেওয়া তথ্য দেখাবে। অধ্যক্ষের বাণী ও ছবি বদলাতে <a href="?p=bani">🕌 অধ্যক্ষের বাণী</a> পাতায় যান।</p><form method="post" class="panel form">' . csrf_field() . '<input type="hidden" name="act" value="settings">';
    foreach (SITE_FIELDS as $k => $label) {
        $v = (string)wget('site_' . $k, '');
        echo in_array($k, ['ticker', 'footer', 'map'], true) ? '<label class="full">' . e($label) . '<input name="' . $k . '" value="' . e($v) . '" placeholder="' . e($s[$k]) . '"></label>'
            : '<label>' . e($label) . '<input name="' . $k . '" value="' . e($v) . '" placeholder="' . e($s[$k]) . '"></label>';
    }
    echo '<div class="full"><button class="btn">✔ সেভ করুন</button></div></form>';
    break;

case 'log':
    $rows = $pdo->query("SELECT * FROM web_log WHERE kind='verify' ORDER BY id DESC LIMIT 200")->fetchAll();
    echo '<h1>যাচাই লগ</h1><p class="mut">ওয়েবসাইটে কে কী যাচাই করেছে (শেষ ২০০টি)।</p><div class="panel"><table class="tbl"><tr><th>সময়</th><th>কী খোঁজা হয়েছে</th><th>ফল</th><th>IP</th></tr>';
    foreach ($rows as $r) echo '<tr><td class="nw">' . e(bn($r['at'])) . '</td><td>' . e($r['q']) . '</td><td>' . ($r['ok'] ? '<span class="ok">মিলেছে</span>' : '<span class="off">মেলেনি</span>') . '</td><td>' . e($r['ip']) . '</td></tr>';
    echo '</table></div>';
    break;

case 'users':
    echo '<h1>ওয়েবসাইট অ্যাডমিন ইউজার</h1><p class="mut">এই ইউজাররা শুধু ওয়েবসাইট পরিচালনা করতে পারবেন। সফটওয়্যারের ইউজার আলাদা।</p><div class="panel"><table class="tbl"><tr><th>ইউজারনেম</th><th>নাম</th><th>শেষ লগইন</th><th>অবস্থা</th><th></th></tr>';
    foreach ($pdo->query('SELECT * FROM web_users ORDER BY id')->fetchAll() as $u)
        echo '<tr><td>' . e($u['username']) . '</td><td>' . e($u['name']) . '</td><td class="nw">' . e(bn((string)$u['last_login'])) . '</td><td>' . ($u['active'] ? '<span class="ok">চালু</span>' : '<span class="off">বন্ধ</span>') . '</td><td class="nw r">' .
            ((int)$u['id'] === me() ? '' : '<form method="post" class="inl">' . csrf_field() . '<input type="hidden" name="act" value="user_toggle"><input type="hidden" name="id" value="' . (int)$u['id'] . '"><button class="btn sm ghost">' . ($u['active'] ? 'বন্ধ করুন' : 'চালু করুন') . '</button></form> ') .
            '<form method="post" class="inl">' . csrf_field() . '<input type="hidden" name="act" value="user_reset"><input type="hidden" name="id" value="' . (int)$u['id'] . '"><input name="password" type="password" placeholder="নতুন পাসওয়ার্ড" minlength="8" required style="width:140px"><button class="btn sm ghost">সেট</button></form></td></tr>';
    echo '</table></div><form method="post" class="panel form">' . csrf_field() . '<input type="hidden" name="act" value="user_add"><h2 class="full">নতুন ইউজার</h2>
      <label>ইউজারনেম (ইংরেজি)<input name="username" required pattern="[a-zA-Z0-9_.]{3,32}"></label><label>নাম<input name="name"></label><label>পাসওয়ার্ড (অন্তত ৮ অক্ষর)<input type="password" name="password" minlength="8" required></label>
      <div class="full"><button class="btn">➕ যোগ করুন</button></div></form>';
    break;

case 'password':
    echo '<h1>পাসওয়ার্ড বদলান</h1>' . (!empty($_SESSION['must']) ? '<p class="flash">নিরাপত্তার জন্য প্রথমবার লগইনের পর পাসওয়ার্ড বদলাতে হবে।</p>' : '') .
      '<form method="post" class="panel form narrow">' . csrf_field() . '<input type="hidden" name="act" value="password">
      <label class="full">বর্তমান পাসওয়ার্ড<input type="password" name="old" required autocomplete="current-password"></label>
      <label class="full">নতুন পাসওয়ার্ড (অন্তত ৮ অক্ষর)<input type="password" name="new" minlength="8" required autocomplete="new-password"></label>
      <label class="full">নতুন পাসওয়ার্ড আবার<input type="password" name="new2" minlength="8" required autocomplete="new-password"></label>
      <div class="full"><button class="btn">✔ বদলান</button></div></form>';
    break;
}
?>
</main></div>
<?php endif; ?>
</body></html>
