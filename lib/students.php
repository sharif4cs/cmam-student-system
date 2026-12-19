<?php
require_once __DIR__ . '/db.php';
function now() { return date('Y-m-d H:i:s'); }

function password_hash_setting() {
    $h = setting_get('admin_password');
    if (!$h) { $h = password_hash('admin123', PASSWORD_DEFAULT); setting_set('admin_password', $h); }
    return $h;
}

function save_photo_upload($tmp, $basename) {
    $info = @getimagesize($tmp);
    if (!$info) throw new Exception('ছবি পড়া যায়নি');
    if (!function_exists('imagecreatefromstring')) {
        // PHP image library (GD) is off: keep the file as it is
        $name = $basename . '_' . time() . mt_rand(100, 999) . '.jpg';
        copy($tmp, __DIR__ . '/../uploads/photos/' . $name);
        $odir = __DIR__ . '/../uploads/originals/';
        if (!is_dir($odir)) @mkdir($odir, 0775, true);
        copy($tmp, $odir . $name);
        return $name;
    }
    $src = @imagecreatefromstring(file_get_contents($tmp));
    if (!$src) throw new Exception('ছবি পড়া যায়নি');
    $w = imagesx($src); $h = imagesy($src);
    $max = 900;
    if ($h > $max) {
        $nh = $max; $nw = (int)round($w * $max / $h);
        $dst = imagecreatetruecolor($nw, $nh);
        imagecopyresampled($dst, $src, 0, 0, 0, 0, $nw, $nh, $w, $h);
        $src = $dst;
    }
    $name = $basename . '_' . time() . mt_rand(100, 999) . '.jpg';
    imagejpeg($src, __DIR__ . '/../uploads/photos/' . $name, 92);
    // keep the untouched original for full-quality printing and download
    $odir = __DIR__ . '/../uploads/originals/';
    if (!is_dir($odir)) @mkdir($odir, 0775, true);
    $ext = image_type_to_extension($info[2], false) ?: 'jpg';
    @copy($tmp, $odir . preg_replace('/\.jpg$/', '', $name) . '.' . ($ext === 'jpeg' ? 'jpg' : $ext));
    return $name;
}

/* path of the best-quality file we have for a student photo */
/* a JPEG copy $w px wide for printing, kept in data/cache/p$w; falls back to the original */
function photo_print_copy($src, $w) {
    if (!function_exists('imagecreatefromstring')) return $src;
    $dir = __DIR__ . '/../data/cache/p' . $w;
    $dst = $dir . '/' . md5($src) . '.jpg';
    if (is_file($dst) && filemtime($dst) >= filemtime($src)) return $dst;
    $info = @getimagesize($src);
    if (!$info || $info[0] <= $w) return $src;
    $im = @imagecreatefromstring(file_get_contents($src));
    if (!$im) return $src;
    $h = (int)round($info[1] * $w / $info[0]);
    $out = imagecreatetruecolor($w, $h);
    imagefill($out, 0, 0, imagecolorallocate($out, 255, 255, 255));
    imagecopyresampled($out, $im, 0, 0, 0, 0, $w, $h, $info[0], $info[1]);
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    $tmp = $dst . '.' . getmypid() . '.tmp';
    $ok = @imagejpeg($out, $tmp, 90) && @rename($tmp, $dst);
    imagedestroy($im); imagedestroy($out);
    if (!$ok) { @unlink($tmp); return $src; }
    return $dst;
}
function photo_best_path($photo) {
    if (!$photo) return null;
    $stem = preg_replace('/\.jpg$/', '', basename($photo));
    foreach (['jpg', 'png', 'webp', 'gif', 'bmp'] as $e) {
        $f = __DIR__ . '/../uploads/originals/' . $stem . '.' . $e;
        if (is_file($f)) return $f;
    }
    $f = __DIR__ . '/../uploads/photos/' . basename($photo);
    return is_file($f) ? $f : null;
}
function delete_photo_files($photo) {
    if (!$photo) return;
    $stem = preg_replace('/\.jpg$/', '', basename($photo));
    @unlink(__DIR__ . '/../uploads/photos/' . basename($photo));
    foreach (glob(__DIR__ . '/../uploads/originals/' . $stem . '.*') ?: [] as $f) @unlink($f);
}

function clean_student($in) {
    $s = [];
    foreach (STUDENT_FIELDS as $f) if (array_key_exists($f, $in)) $s[$f] = is_string($in[$f]) ? trim($in[$f]) : $in[$f];
    foreach (['needs_check', 'id_manual'] as $f) if (isset($s[$f])) $s[$f] = $s[$f] ? 1 : 0;
    return $s;
}

/* refuse a second student with the same registration number or the same (typed) student ID */
function student_unique_check($in, $selfId = 0) {
    $reg = trim(en_digits($in['reg_no'] ?? ''));
    if ($reg !== '') {
        $st = db()->prepare('SELECT student_id, name_bn FROM students WHERE reg_no=? AND id<>? LIMIT 1'); $st->execute([$reg, $selfId]);
        if ($r = $st->fetch()) throw new RuntimeException('এই রেজিস্ট্রেশন নম্বর আগেই আছে: ' . trim($r['student_id'] . ' ' . $r['name_bn']) . '। ডুপ্লিকেট রিভিউ থেকে মিলিয়ে নিন।');
    }
    $sid = trim(en_digits($in['student_id'] ?? ''));
    if ($sid !== '' && !empty($in['id_manual'])) {
        $st = db()->prepare('SELECT name_bn FROM students WHERE student_id=? AND id<>? LIMIT 1'); $st->execute([$sid, $selfId]);
        if ($r = $st->fetch()) throw new RuntimeException('এই স্টুডেন্ট আইডি আগেই আছে: ' . $r['name_bn']);
    }
}

function get_student($id) {
    $st = db()->prepare('SELECT * FROM students WHERE id=?');
    $st->execute([$id]);
    return $st->fetch();
}

/* insert or update one student, handling automatic ID */
function upsert_student($in, $autoId = true) {
    $pdo = db();
    $s = clean_student($in);
    $id = isset($in['id']) ? (int)$in['id'] : 0;
    $old = $id ? get_student($id) : null;
    $class = $s['class'] ?? ($old['class'] ?? '');
    $session = $s['session'] ?? ($old['session'] ?? '');
    if (empty($session)) $session = $s['session'] = card_settings()['default_session'];

    // new class serial when added, or when the class changes
    if (!$old || ($old['class'] !== $class) || empty($old['class_serial'])) {
        if (empty($s['class_serial']) || ($old && $old['class'] !== $class)) $s['class_serial'] = $class !== '' ? next_class_serial($class, $id) : null;
    }
    $serial = $s['class_serial'] ?? ($old['class_serial'] ?? null);
    $manual = !empty($s['id_manual'] ?? ($old['id_manual'] ?? 0));
    if ($autoId && !$manual) $s['student_id'] = make_student_id($class, $session, $serial);

    $s['updated_at'] = now();
    if ($old) {
        $sets = implode(',', array_map(fn($k) => "$k=?", array_keys($s)));
        $pdo->prepare("UPDATE students SET $sets WHERE id=?")->execute([...array_values($s), $id]);
        return $id;
    }
    $s['created_at'] = now();
    $cfg = card_settings();
    foreach (['post_office', 'upazila', 'district'] as $k) if (trim((string)($s[$k] ?? '')) === '') $s[$k] = $cfg['def_' . $k] ?? '';
    $cols = implode(',', array_keys($s));
    $qs = implode(',', array_fill(0, count($s), '?'));
    $pdo->prepare("INSERT INTO students ($cols) VALUES ($qs)")->execute(array_values($s));
    return (int)$pdo->lastInsertId();
}


/* first run: load the students from data/seed.json (made from the old Excel list) */
function maybe_seed() {
    $f = __DIR__ . '/../data/seed.json';
    if (setting_get('seeded') || !is_file($f)) return;
    $pdo = db();
    if ((int)$pdo->query('SELECT COUNT(*) FROM students')->fetchColumn() === 0) {
        $pdo->beginTransaction();
        foreach (json_decode(file_get_contents($f), true) as $row) upsert_student($row);
        $pdo->commit();
    }
    setting_set('seeded', true);
}
