<?php
require __DIR__ . '/lib/students.php';
session_start();
header('Content-Type: application/json; charset=utf-8');

function out($data, $code = 200) {
    http_response_code($code);
    echo json_encode($data, JSON_UNESCAPED_UNICODE);
    exit;
}
function cert_last_seq() {
    return (int)db()->query('SELECT COALESCE(MAX(seq),0) FROM certificates')->fetchColumn();
}
function bn_digits($s) { return strtr((string)$s, ['0'=>'০','1'=>'১','2'=>'২','3'=>'৩','4'=>'৪','5'=>'৫','6'=>'৬','7'=>'৭','8'=>'৮','9'=>'৯']); }
function body() {
    static $b = null;
    if ($b === null) $b = json_decode(file_get_contents('php://input'), true) ?: [];
    return $b;
}
$a = $_GET['a'] ?? '';
if (php_sapi_name() === 'cli-server' && getenv('CMAM_DEV')) $_SESSION['ok'] = 1; // local testing only
try {
    if ($a === 'login') {
        $ok = password_verify(body()['password'] ?? '', password_hash_setting());
        if ($ok) { $_SESSION['ok'] = 1; out(['ok' => true]); }
        out(['error' => 'পাসওয়ার্ড ভুল'], 401);
    }
    if ($a === 'me') out(['ok' => !empty($_SESSION['ok']), 'default_password' => password_verify('admin123', password_hash_setting())]);
    if (empty($_SESSION['ok'])) out(['error' => 'login'], 401);

    switch ($a) {
        case 'logout':
            session_destroy(); out(['ok' => true]);

        case 'password':
            $p = body()['password'] ?? '';
            if (mb_strlen($p) < 6) out(['error' => 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন'], 400);
            setting_set('admin_password', password_hash($p, PASSWORD_DEFAULT));
            out(['ok' => true]);

        case 'bootstrap':
            maybe_seed();
            out([
                'students' => db()->query('SELECT * FROM students ORDER BY id')->fetchAll(),
                'settings' => card_settings(),
            ]);

        case 'cert_next':
            out(['seq' => cert_last_seq() + 1]);

        case 'cert_issue':
            // assign the next serial in print order and log it
            $in = body();
            $pdo = db();
            $pdo->beginTransaction();
            $seq = cert_last_seq() + 1;
            $memo = str_replace('{n}', bn_digits(str_pad((string)$seq, 3, '0', STR_PAD_LEFT)), (string)($in['memo_tpl'] ?? ''));
            $pdo->prepare('INSERT INTO certificates (seq, memo, kind, student_db_id, student_id, name_bn, class, issued_at, body) VALUES (?,?,?,?,?,?,?,?,?)')
                ->execute([$seq, $memo, $in['kind'] ?? 'প্রত্যয়ন', (int)($in['id'] ?? 0), $in['student_id'] ?? '', $in['name_bn'] ?? '', $in['class'] ?? '', date('Y-m-d H:i:s'), $in['body'] ?? '']);
            $cid = (int)$pdo->lastInsertId();
            $pdo->commit();
            out(['seq' => $seq, 'memo' => $memo, 'cid' => $cid]);

        case 'cert_body':
            db()->prepare('UPDATE certificates SET body=? WHERE id=?')->execute([body()['body'] ?? '', (int)(body()['id'] ?? 0)]);
            out(['ok' => true]);

        case 'cert_list':
            out(['items' => db()->query('SELECT id, seq, memo, kind, student_db_id, student_id, name_bn, class, issued_at FROM certificates ORDER BY id DESC')->fetchAll()]);

        case 'cert_get':
            $st = db()->prepare('SELECT * FROM certificates WHERE id=?'); $st->execute([(int)($_GET['id'] ?? 0)]);
            out(['item' => $st->fetch()]);

        case 'save':
            $id = upsert_student(body());
            out(['student' => get_student($id)]);

        case 'delete':
            $ids = array_map('intval', body()['ids'] ?? []);
            foreach ($ids as $id) {
                $s = get_student($id);
                if ($s) delete_photo_files($s['photo']);
                db()->prepare('DELETE FROM students WHERE id=?')->execute([$id]);
            }
            out(['ok' => true, 'deleted' => count($ids)]);

        case 'renumber':
            // reassign serials 001.. for one class, in current list order (id order)
            $class = body()['class'] ?? '';
            $st = db()->prepare('SELECT id FROM students WHERE class=? ORDER BY class_serial, id');
            $st->execute([$class]);
            $n = 0;
            foreach ($st->fetchAll(PDO::FETCH_COLUMN) as $id) {
                $n++;
                $s = get_student($id);
                db()->prepare('UPDATE students SET class_serial=?, student_id=? WHERE id=?')
                    ->execute([$n, make_student_id($class, $s['session'], $n), $id]);
            }
            out(['ok' => true, 'count' => $n]);

        case 'photo':
            $id = (int)($_POST['id'] ?? 0);
            $s = get_student($id);
            if (!$s || empty($_FILES['file'])) out(['error' => 'শিক্ষার্থী বা ফাইল পাওয়া যায়নি'], 400);
            $name = save_photo_upload($_FILES['file']['tmp_name'], 'st' . $id);
            delete_photo_files($s['photo']);
            db()->prepare('UPDATE students SET photo=?, updated_at=? WHERE id=?')->execute([$name, now(), $id]);
            out(['student' => get_student($id)]);

        case 'photo_file':
            // full-quality photo (original if kept); ?dl=1 downloads with a readable file name
            $s = get_student((int)($_GET['id'] ?? 0));
            $f = $s ? photo_best_path($s['photo']) : null;
            if (!$f) out(['error' => 'ছবি নেই'], 404);
            $mime = @mime_content_type($f) ?: 'image/jpeg';
            header('Content-Type: ' . $mime);
            header('Content-Length: ' . filesize($f));
            header('Cache-Control: private, max-age=86400');
            if (!empty($_GET['dl'])) {
                $ext = pathinfo($f, PATHINFO_EXTENSION);
                $nm = preg_replace('/[^A-Za-z0-9_-]+/', '_', trim($s['name_en'] ?: 'student'));
                $fn = ($s['student_id'] ?: ('st' . $s['id'])) . '_' . trim($nm, '_') . '.' . $ext;
                header('Content-Disposition: attachment; filename="' . $fn . '"');
            }
            readfile($f);
            exit;

        case 'photos_bulk':
            // match uploaded files to students by photo_src file name
            $rows = db()->query("SELECT id, photo, photo_src, excel_serial FROM students")->fetchAll();
            $bySrc = []; $bySerial = [];
            foreach ($rows as $r) {
                if ($r['photo_src']) $bySrc[mb_strtolower($r['photo_src'])] = $r;
                if ($r['excel_serial']) $bySerial[$r['excel_serial']] = $r;
            }
            $matched = 0; $unmatched = [];
            $files = $_FILES['files'] ?? null;
            if ($files) foreach ($files['name'] as $i => $fname) {
                $base = basename($fname);
                $r = $bySrc[mb_strtolower($base)] ?? null;
                if (!$r && preg_match('/^(\d{3})_/', $base, $m)) $r = $bySerial[$m[1]] ?? null;
                if (!$r) { $unmatched[] = $base; continue; }
                $name = save_photo_upload($files['tmp_name'][$i], 'st' . $r['id']);
                delete_photo_files($r['photo']);
                db()->prepare('UPDATE students SET photo=?, updated_at=? WHERE id=?')->execute([$name, now(), $r['id']]);
                $matched++;
            }
            out(['matched' => $matched, 'unmatched' => $unmatched]);

        case 'import':
            $b = body();
            $pdo = db();
            $pdo->beginTransaction();
            if (!empty($b['replace'])) $pdo->exec('DELETE FROM students');
            $n = 0;
            foreach ($b['rows'] ?? [] as $row) { unset($row['id']); upsert_student($row, empty($row['student_id'])); $n++; }
            $pdo->commit();
            out(['imported' => $n]);

        case 'settings':
            $cur = card_settings();
            foreach (body() as $k => $v) if (array_key_exists($k, default_card_settings())) $cur[$k] = $v;
            setting_set('card', $cur);
            out(['settings' => $cur]);

        case 'asset':
            // logo / qr / signature upload, stored as files
            $kind = $_POST['kind'] ?? '';
            if (!in_array($kind, ['logo', 'qr', 'signature', 'font_SolaimanLipi', 'font_Nikosh'], true)) out(['error' => 'bad kind'], 400);
            $cur = card_settings();
            if (!empty($_POST['remove'])) { $cur[$kind] = ''; setting_set('card', $cur); out(['settings' => $cur]); }
            $f = $_FILES['file'] ?? null;
            $ext = strtolower(pathinfo($f['name'] ?? '', PATHINFO_EXTENSION));
            if (strpos($kind, 'font_') === 0) {
                if (!$f || !in_array($ext, ['ttf', 'otf', 'woff', 'woff2'], true)) out(['error' => 'ফন্ট ফাইল দিন (.ttf)'], 400);
            } else {
                if (!$f || !@getimagesize($f['tmp_name'])) out(['error' => 'ছবি ফাইল দিন (PNG/JPG)'], 400);
                if (!in_array($ext, ['png', 'jpg', 'jpeg', 'webp'], true)) $ext = 'png';
            }
            $name = $kind . '_' . time() . '.' . $ext;
            move_uploaded_file($f['tmp_name'], __DIR__ . '/uploads/assets/' . $name);
            $cur[$kind] = 'uploads/assets/' . $name;
            setting_set('card', $cur);
            out(['settings' => $cur]);

        case 'regen_ids':
            // recompute every automatic ID (e.g. after changing class codes or session)
            $n = 0;
            foreach (db()->query('SELECT * FROM students WHERE id_manual=0 OR id_manual IS NULL')->fetchAll() as $s) {
                $id = make_student_id($s['class'], $s['session'], $s['class_serial']);
                db()->prepare('UPDATE students SET student_id=? WHERE id=?')->execute([$id, $s['id']]);
                $n++;
            }
            out(['count' => $n]);
    }
    out(['error' => 'unknown action'], 404);
} catch (Throwable $e) {
    if (db()->inTransaction()) db()->rollBack();
    out(['error' => $e->getMessage()], 500);
}
