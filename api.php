<?php
require __DIR__ . '/lib/dups.php';
require __DIR__ . '/lib/dashboard.php';
require __DIR__ . '/lib/admit.php';
$https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => $https]);
session_name('CMAMSESS');
session_start();
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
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
if (php_sapi_name() === 'cli-server' && getenv('CMAM_DEV') && empty($_SESSION['uid'])) { // local testing only
    $_SESSION['ok'] = 1; $_SESSION['uid'] = 1; $_SESSION['uname'] = 'admin'; $_SESSION['name'] = 'অ্যাডমিন'; $_SESSION['role'] = getenv('CMAM_ROLE') ?: 'admin';
}
// actions an operator (non-admin) may not use
const ADMIN_ONLY = ['dup_merge', 'dup_ignore', 'reg_load', 'teacher_load', 'delete', 'renumber', 'import', 'settings', 'asset', 'regen_ids', 'users_list', 'user_save', 'user_delete',
    'logs', 'clone_site', 'fee_void', 'teacher_delete', 'promote', 'alumni_list', 'trash_restore', 'trash_purge', 'backup_list', 'backup_create', 'backup_download', 'backup_restore'];
try {
    ensure_system_schema(); init_new_site(); ensure_attendance_schema(); ensure_alumni_schema(); ensure_results_schema(); ensure_fee_schema(); ensure_teacher_schema(); ensure_sms_schema(); ensure_reg_schema();
    // requests that change data must come from this app (a custom header cannot be sent by another site)
    if ($_SERVER['REQUEST_METHOD'] === 'POST' && empty($_SERVER['HTTP_X_CMAM'])) out(['error' => 'অনুমতি নেই'], 403);
    if ($a === 'login') {
        $ip = $_SERVER['REMOTE_ADDR'] ?? '';
        $st = db()->prepare("SELECT COUNT(*) FROM logs WHERE action='login_fail' AND target=? AND at > ?");
        $st->execute([$ip, date('Y-m-d H:i:s', time() - 600)]);
        if ((int)$st->fetchColumn() >= 8) out(['error' => 'অনেকবার ভুল পাসওয়ার্ড দেওয়া হয়েছে। ১০ মিনিট পরে চেষ্টা করুন।'], 429);
        $u = user_login(body()['username'] ?? '', body()['password'] ?? '');
        if ($u) out(['ok' => true, 'user' => current_user()]);
        log_action('login_fail', $ip, 'ভুল পাসওয়ার্ড: ' . mb_substr((string)(body()['username'] ?? ''), 0, 30));
        usleep(400000);
        out(['error' => 'ইউজারনেম বা পাসওয়ার্ড ভুল'], 401);
    }
    if ($a === 'me') { $c = card_settings(); out(['ok' => !empty($_SESSION['uid']), 'user' => current_user(), 'default_password' => !empty($_SESSION['uid']) && is_admin() && any_default_password(), 'brand' => ['name1' => $c['name1'], 'name2' => $c['name2'], 'address' => $c['address'], 'logo' => $c['logo']]]); }
    if (empty($_SESSION['uid'])) out(['error' => 'login'], 401);
    if (in_array($a, ADMIN_ONLY, true) && !is_admin()) out(['error' => 'এই কাজটি শুধু অ্যাডমিন করতে পারেন'], 403);

    try { dash_migrate(); } catch (Throwable $e) { }
    switch ($a) {
        case 'exam_cfg':
            out(exam_cfg());
        case 'routine_save':
            $b = body(); out(routine_save($b['exam'] ?? '', $b['classes'] ?? [], $b['rows'] ?? []));
        case 'exam_cfg_save':
            if (!is_admin()) out(['error' => 'এই কাজটি শুধু অ্যাডমিন করতে পারেন'], 403);
            out(exam_cfg_save(body()));
        case 'dash':
            out(dash_stats());
        case 'logout':
            log_action('logout', '', 'লগআউট');
            session_destroy(); out(['ok' => true]);

        case 'password':
            change_own_password(body()['old'] ?? '', body()['password'] ?? '');
            out(['ok' => true]);

        case 'bootstrap':
            maybe_seed();
            $auto = backup_auto_if_due();
            trash_purge(0, 30);
            out([
                'students' => db()->query('SELECT * FROM students ORDER BY id')->fetchAll(),
                'settings' => card_settings(),
                'user' => current_user(),
                'trash_count' => (int)db()->query('SELECT COUNT(*) FROM trash')->fetchColumn(),
                'auto_backup' => $auto ? $auto['name'] : null,
            ]);

        case 'att_day':
            out(['items' => att_day($_GET['day'] ?? date('Y-m-d'))]);
        case 'att_mark':
            $r = att_mark(body()['day'] ?? date('Y-m-d'), body()['code'] ?? '', !isset(body()['present']) || body()['present'], body()['method'] ?? 'manual');
            out(['student' => $r['student'], 'already' => $r['already'], 'time' => $r['time']]);
        case 'att_many':
            $n = att_mark_many(body()['day'] ?? date('Y-m-d'), (array)(body()['ids'] ?? []), !empty(body()['present']));
            out(['count' => $n, 'items' => att_day(body()['day'] ?? date('Y-m-d'))]);
        case 'att_month':
            out(att_month($_GET['ym'] ?? date('Y-m'), $_GET['class'] ?? ''));

        case 'promote':
            $r = promote_students(trim(body()['session'] ?? ''), (array)(body()['moves'] ?? []), !empty(body()['clear_roll']));
            out($r + ['students' => db()->query('SELECT * FROM students ORDER BY id')->fetchAll(), 'settings' => card_settings()]);
        case 'alumni_list':
            out(['items' => alumni_list()]);

        case 'marks_get':
            out(['marks' => marks_get($_GET['exam'] ?? '', $_GET['session'] ?? '', $_GET['class'] ?? '')]);
        case 'marks_save':
            out(['saved' => marks_save(body()['exam'] ?? '', body()['session'] ?? '', (array)(body()['rows'] ?? []))]);

        case 'fee_student':
            out(['items' => fee_student($_GET['id'] ?? 0)]);
        case 'fee_pay':
            $no = fee_pay(body()); out(['receipt_no' => $no, 'items' => fee_receipt($no)]);
        case 'fee_receipt':
            out(['items' => fee_receipt($_GET['no'] ?? 0)]);
        case 'fee_void':
            fee_void(body()['no'] ?? 0); out(['ok' => true]);
        case 'fee_list':
            out(['items' => fee_list($_GET['from'] ?? date('Y-m-d'), $_GET['to'] ?? date('Y-m-d'))]);
        case 'fee_paid_month':
            out(['ids' => fee_paid_month($_GET['month'] ?? date('Y-m'))]);

        case 'teacher_list':
            out(['items' => teacher_list()]);
        case 'teacher_save':
            $id = teacher_save(body()); out(['item' => teacher_get($id)]);
        case 'teacher_delete':
            teacher_delete((int)(body()['id'] ?? 0)); out(['ok' => true]);
        case 'teacher_photo':
            if (empty($_FILES['file'])) out(['error' => 'ছবি দিন'], 400);
            out(['item' => teacher_photo((int)($_POST['id'] ?? 0), $_FILES['file']['tmp_name'])]);

        case 'sms_send':
            out(sms_send_many((array)(body()['items'] ?? [])));
        case 'sms_log':
            out(['items' => sms_log_list($_GET['limit'] ?? 300)]);

        case 'clone_site':
            out(clone_site(body()['slug'] ?? '', body()['title'] ?? ''));

        case 'users_list':
            out(['users' => users_list()]);
        case 'user_save':
            out(['id' => user_save(body()), 'users' => users_list()]);
        case 'user_delete':
            user_delete((int)(body()['id'] ?? 0)); out(['users' => users_list()]);

        case 'logs':
            out(['items' => logs_list($_GET['limit'] ?? 300, trim($_GET['q'] ?? ''))]);

        case 'trash_list':
            out(['items' => trash_list()]);
        case 'trash_restore':
            foreach ((array)(body()['ids'] ?? []) as $tid) trash_restore((int)$tid);
            out(['students' => db()->query('SELECT * FROM students ORDER BY id')->fetchAll(), 'items' => trash_list()]);
        case 'trash_purge':
            $n = 0; foreach ((array)(body()['ids'] ?? []) as $tid) $n += trash_purge((int)$tid);
            log_action('purge', '', $n . ' জন ট্র্যাশ থেকে স্থায়ীভাবে মুছে ফেলা');
            out(['items' => trash_list()]);

        case 'backup_list':
            out(['items' => backup_list(), 'dir' => realpath(BACKUP_DIR) ?: BACKUP_DIR, 'zip' => class_exists('ZipArchive')]);
        case 'backup_create':
            $b = backup_create('manual'); out(['created' => $b, 'items' => backup_list()]);
        case 'backup_download':
            $f = backup_path($_GET['name'] ?? '');
            header('Content-Type: application/zip');
            header('Content-Length: ' . filesize($f));
            header('Content-Disposition: attachment; filename="' . basename($f) . '"');
            readfile($f); exit;
        case 'backup_restore':
            if (!empty($_FILES['file']['tmp_name'])) $safety = backup_restore_file($_FILES['file']['tmp_name']);
            else $safety = backup_restore_file(backup_path(body()['name'] ?? ''));
            out(['ok' => true, 'safety' => $safety]);

        case 'cert_next':
            out(['seq' => cert_last_seq() + 1]);

        case 'cert_issue':
            // assign the next serial in print order and log it
            $in = body();
            $pdo = db();
            $pdo->beginTransaction();
            $seq = cert_last_seq() + 1;
            $num = str_pad((string)$seq, 3, '0', STR_PAD_LEFT);
            $tpl = (string)($in['memo_tpl'] ?? '');
            $memo = str_replace('{n}', (($in['lang'] ?? '') === 'en' || !preg_match('/[^\x00-\x7F]/', $tpl)) ? $num : bn_digits($num), $tpl);
            $pdo->prepare('INSERT INTO certificates (seq, memo, kind, student_db_id, student_id, name_bn, class, issued_at, body) VALUES (?,?,?,?,?,?,?,?,?)')
                ->execute([$seq, $memo, $in['kind'] ?? 'প্রত্যয়ন', (int)($in['id'] ?? 0), $in['student_id'] ?? '', $in['name_bn'] ?? '', $in['class'] ?? '', date('Y-m-d H:i:s'), $in['body'] ?? '']);
            $cid = (int)$pdo->lastInsertId();
            $pdo->commit();
            log_action('cert', trim(($in['student_id'] ?? '') . ' ' . ($in['name_bn'] ?? '')), 'প্রত্যয়ন প্রিন্ট: ' . $memo);
            out(['seq' => $seq, 'memo' => $memo, 'cid' => $cid]);

        case 'dup_list':
            out(['items' => dup_list()]);
        case 'dup_merge':
            $in = body();
            out(['student' => dup_merge($in['keep'] ?? 0, $in['drop'] ?? 0, !empty($in['use_reg_photo']))]);
        case 'dup_ignore':
            $in = body(); dup_ignore($in['keep'] ?? 0, $in['drop'] ?? 0); out(['ok' => true]);
        case 'teacher_batches':
            out(['batches' => teacher_batches()]);
        case 'teacher_load':
            out(['loaded' => teacher_load(body()['file'] ?? '')]);
        case 'reg_batches':
            out(['batches' => reg_batches()]);
        case 'reg_load':
            out(['loaded' => reg_load(body()['file'] ?? '')]);
        case 'reg_list':
            out(['items' => reg_list()]);
        case 'reg_apply':
            $in = body();
            out(reg_apply((int)($in['pid'] ?? 0), (string)($in['action'] ?? ''), (int)($in['sid'] ?? 0), $in));
        case 'reg_apply_many':
            // many at once (e.g. all sure matches, or all remaining as new); safety backup first
            $in = body();
            backup_create('safety');
            $done = 0; $err = [];
            foreach (($in['items'] ?? []) as $it) {
                try { reg_apply((int)$it['pid'], (string)$it['action'], (int)($it['sid'] ?? 0), $it); $done++; }
                catch (Throwable $e) { $err[] = $e->getMessage(); }
            }
            out(['done' => $done, 'errors' => $err]);

        case 'cert_body':
            db()->prepare('UPDATE certificates SET body=? WHERE id=?')->execute([body()['body'] ?? '', (int)(body()['id'] ?? 0)]);
            out(['ok' => true]);

        case 'cert_list':
            out(['items' => db()->query('SELECT id, seq, memo, kind, student_db_id, student_id, name_bn, class, issued_at FROM certificates ORDER BY id DESC')->fetchAll()]);

        case 'cert_get':
            $st = db()->prepare('SELECT * FROM certificates WHERE id=?'); $st->execute([(int)($_GET['id'] ?? 0)]);
            out(['item' => $st->fetch()]);

        case 'save':
            $old = !empty(body()['id']) ? get_student((int)body()['id']) : null;
            $id = upsert_student(body());
            $new = get_student($id);
            if ($old) { $d = student_diff($old, $new); if ($d !== '') log_action('edit', student_label($new), $d); }
            else log_action('add', student_label($new), 'নতুন শিক্ষার্থী যোগ');
            out(['student' => $new]);

        case 'delete':
            $ids = array_map('intval', body()['ids'] ?? []);
            foreach ($ids as $id) { $s = get_student($id); if ($s) trash_student($s); }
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
            db()->prepare('UPDATE students SET photo=?, photo_pos=NULL, updated_at=? WHERE id=?')->execute([$name, now(), $id]);
            log_action('photo', student_label($s), 'ছবি বদল');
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
            if (!empty($b['replace']) && class_exists('ZipArchive')) backup_create('safety');
            $pdo->beginTransaction();
            if (!empty($b['replace'])) $pdo->exec('DELETE FROM students');
            $n = 0;
            foreach ($b['rows'] ?? [] as $row) { unset($row['id']); upsert_student($row, empty($row['student_id'])); $n++; }
            $pdo->commit();
            log_action('import', '', $n . ' জন এক্সেল থেকে ইমপোর্ট' . (!empty($b['replace']) ? ' (আগের তালিকা বাদ দিয়ে)' : ''));
            out(['imported' => $n]);

        case 'settings':
            $cur = card_settings();
            foreach (body() as $k => $v) if (array_key_exists($k, default_card_settings())) $cur[$k] = $v;
            setting_set('card', $cur);
            log_action('settings', '', 'সেটিংস বদল: ' . implode(', ', array_keys(body())));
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
    out(['error' => $e->getMessage()], $e instanceof RuntimeException ? 400 : 500);
}
