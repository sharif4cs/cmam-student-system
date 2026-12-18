<?php
/* Users & roles, activity log, trash (undo delete), backups. */
require_once __DIR__ . '/students.php';

const ROOT_DIR = __DIR__ . '/..';
const BACKUP_DIR = ROOT_DIR . '/data/backups';
const BACKUP_TABLES = ['students', 'settings', 'certificates', 'users', 'logs', 'trash', 'attendance', 'alumni', 'marks', 'payments', 'teachers', 'reg_pending', 'sms_log', 'counters'];
const BACKUP_DIRS = ['photos', 'originals', 'assets', 'reg'];

function ensure_system_schema() {
    if (schema_ok()) return;
    static $done = false;
    if ($done) return; $done = true;
    $pdo = db();
    $mysql = cfg()['driver'] === 'mysql';
    $pk = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $txt = $mysql ? 'VARCHAR(255)' : 'TEXT';
    $big = $mysql ? 'MEDIUMTEXT' : 'TEXT';
    $tail = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    $pdo->exec("CREATE TABLE IF NOT EXISTS users (id $pk, username $txt, name $txt, pass $txt, role $txt, active INT DEFAULT 1, created_at $txt, last_login $txt)$tail");
    $pdo->exec("CREATE TABLE IF NOT EXISTS logs (id $pk, at $txt, username $txt, action $txt, target $txt, detail $big)$tail");
    $pdo->exec("CREATE TABLE IF NOT EXISTS trash (id $pk, at $txt, username $txt, kind $txt, label $txt, data $big)$tail");
    // first run: create the admin account from the old single password
    if (!(int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn()) {
        $pdo->prepare('INSERT INTO users (username, name, pass, role, active, created_at) VALUES (?,?,?,?,1,?)')
            ->execute(['admin', 'অ্যাডমিন', password_hash_setting(), 'admin', now()]);
    }
}

/* ---------- users ---------- */
function current_user() {
    return empty($_SESSION['uid']) ? null : ['id' => $_SESSION['uid'], 'username' => $_SESSION['uname'] ?? '', 'name' => $_SESSION['name'] ?? '', 'role' => $_SESSION['role'] ?? 'operator'];
}
function is_admin() { return ($_SESSION['role'] ?? '') === 'admin'; }
function require_admin() {
    if (!is_admin()) throw new RuntimeException('এই কাজটি শুধু অ্যাডমিন করতে পারেন');
}
function user_login($username, $password) {
    ensure_system_schema();
    $username = trim($username) ?: 'admin';
    $st = db()->prepare('SELECT * FROM users WHERE username=? AND active=1');
    $st->execute([$username]);
    $u = $st->fetch();
    if (!$u || !password_verify($password, $u['pass'])) return null;
    session_regenerate_id(true);
    $_SESSION['ok'] = 1; $_SESSION['uid'] = (int)$u['id']; $_SESSION['uname'] = $u['username'];
    $_SESSION['name'] = $u['name']; $_SESSION['role'] = $u['role'];
    db()->prepare('UPDATE users SET last_login=? WHERE id=?')->execute([now(), $u['id']]);
    log_action('login', '', 'লগইন');
    return $u;
}
function users_list() {
    return db()->query('SELECT id, username, name, role, active, created_at, last_login FROM users ORDER BY id')->fetchAll();
}
function user_save($in) {
    require_admin();
    $id = (int)($in['id'] ?? 0);
    $username = trim($in['username'] ?? '');
    $role = ($in['role'] ?? '') === 'admin' ? 'admin' : 'operator';
    if (!preg_match('/^[A-Za-z0-9_.-]{3,30}$/', $username)) throw new RuntimeException('ইউজারনেম ৩-৩০ অক্ষরের ইংরেজি হতে হবে (a-z, 0-9)');
    $st = db()->prepare('SELECT id FROM users WHERE username=? AND id<>?'); $st->execute([$username, $id]);
    if ($st->fetch()) throw new RuntimeException('এই ইউজারনেম আগেই আছে');
    $pass = (string)($in['password'] ?? '');
    if (!$id && mb_strlen($pass) < 8) throw new RuntimeException('কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন');
    if ($pass !== '' && mb_strlen($pass) < 8) throw new RuntimeException('কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন');
    $active = isset($in['active']) ? ($in['active'] ? 1 : 0) : 1;
    if ($id && ($role !== 'admin' || !$active) && admin_count_except($id) === 0) throw new RuntimeException('অন্তত একজন সক্রিয় অ্যাডমিন থাকতে হবে');
    if ($id) {
        db()->prepare('UPDATE users SET username=?, name=?, role=?, active=? WHERE id=?')->execute([$username, trim($in['name'] ?? ''), $role, $active, $id]);
        if ($pass !== '') db()->prepare('UPDATE users SET pass=? WHERE id=?')->execute([password_hash($pass, PASSWORD_DEFAULT), $id]);
    } else {
        db()->prepare('INSERT INTO users (username, name, pass, role, active, created_at) VALUES (?,?,?,?,?,?)')
            ->execute([$username, trim($in['name'] ?? ''), password_hash($pass, PASSWORD_DEFAULT), $role, $active, now()]);
        $id = (int)db()->lastInsertId();
    }
    log_action('user', $username, ($in['id'] ?? 0) ? 'ইউজার আপডেট' : 'নতুন ইউজার (' . $role . ')');
    return $id;
}
function admin_count_except($id) {
    $st = db()->prepare("SELECT COUNT(*) FROM users WHERE role='admin' AND active=1 AND id<>?"); $st->execute([$id]);
    return (int)$st->fetchColumn();
}
function user_delete($id) {
    require_admin();
    if ($id == ($_SESSION['uid'] ?? 0)) throw new RuntimeException('নিজের অ্যাকাউন্ট মুছতে পারবেন না');
    if (admin_count_except($id) === 0) throw new RuntimeException('অন্তত একজন সক্রিয় অ্যাডমিন থাকতে হবে');
    $st = db()->prepare('SELECT username FROM users WHERE id=?'); $st->execute([$id]);
    db()->prepare('DELETE FROM users WHERE id=?')->execute([$id]);
    log_action('user', (string)$st->fetchColumn(), 'ইউজার মুছে ফেলা');
}
function change_own_password($old, $new) {
    $st = db()->prepare('SELECT pass FROM users WHERE id=?'); $st->execute([$_SESSION['uid'] ?? 0]);
    $h = $st->fetchColumn();
    if (!$h || !password_verify($old, $h)) throw new RuntimeException('বর্তমান পাসওয়ার্ড ভুল');
    if (mb_strlen($new) < 8) throw new RuntimeException('কমপক্ষে ৮ অক্ষরের পাসওয়ার্ড দিন');
    if ($new === 'admin123' || password_verify($new, $h)) throw new RuntimeException('নতুন পাসওয়ার্ড আগেরটা থেকে আলাদা হতে হবে');
    db()->prepare('UPDATE users SET pass=? WHERE id=?')->execute([password_hash($new, PASSWORD_DEFAULT), $_SESSION['uid']]);
    log_action('password', $_SESSION['uname'] ?? '', 'পাসওয়ার্ড বদল');
}
function any_default_password() {
    foreach (db()->query("SELECT pass FROM users WHERE role='admin' AND active=1")->fetchAll() as $r)
        if (password_verify('admin123', $r['pass'])) return true;
    return false;
}

/* ---------- activity log ---------- */
function log_action($action, $target, $detail) {
    try {
        db()->prepare('INSERT INTO logs (at, username, action, target, detail) VALUES (?,?,?,?,?)')
            ->execute([now(), $_SESSION['uname'] ?? '', $action, mb_substr((string)$target, 0, 250), (string)$detail]);
    } catch (Throwable $e) { /* logging must never break the request */ }
}
function student_label($s) { return trim(($s['student_id'] ?? '') . ' ' . ($s['name_bn'] ?? '')); }
function student_diff($old, $new) {
    $names = ['name_bn' => 'নাম', 'name_en' => 'ইংরেজি নাম', 'father' => 'পিতা', 'mother' => 'মাতা', 'class' => 'শ্রেণি', 'section' => 'শাখা',
        'roll' => 'রোল', 'mobile' => 'মোবাইল', 'session' => 'শিক্ষাবর্ষ', 'student_id' => 'আইডি', 'village' => 'গ্রাম', 'ward' => 'ওয়ার্ড',
        'post_office' => 'ডাকঘর', 'upazila' => 'উপজেলা', 'district' => 'জেলা', 'gender' => 'ছাত্র/ছাত্রী', 'needs_check' => 'যাচাই', 'photo_pos' => 'ছবির পজিশন', 'remarks' => 'মন্তব্য'];
    $out = [];
    foreach ($names as $k => $label) {
        $a = (string)($old[$k] ?? ''); $b = (string)($new[$k] ?? '');
        if ($a !== $b) $out[] = $label . ': ' . ($a === '' ? '—' : $a) . ' → ' . ($b === '' ? '—' : $b);
    }
    return implode('; ', $out);
}
function logs_list($limit = 300, $q = '') {
    $limit = max(1, min(2000, (int)$limit));
    if ($q !== '') {
        $st = db()->prepare("SELECT * FROM logs WHERE target LIKE ? OR detail LIKE ? OR username LIKE ? ORDER BY id DESC LIMIT $limit");
        $like = '%' . $q . '%'; $st->execute([$like, $like, $like]);
        return $st->fetchAll();
    }
    return db()->query("SELECT * FROM logs ORDER BY id DESC LIMIT $limit")->fetchAll();
}

/* ---------- trash ---------- */
function trash_student($s) {
    db()->prepare('INSERT INTO trash (at, username, kind, label, data) VALUES (?,?,?,?,?)')
        ->execute([now(), $_SESSION['uname'] ?? '', 'student', student_label($s), json_encode($s, JSON_UNESCAPED_UNICODE)]);
    db()->prepare('DELETE FROM students WHERE id=?')->execute([$s['id']]);
    log_action('delete', student_label($s), 'ট্র্যাশে পাঠানো হয়েছে');
}
function trash_list() {
    $rows = db()->query("SELECT id, at, username, kind, label, data FROM trash ORDER BY id DESC")->fetchAll();
    foreach ($rows as &$r) { $d = json_decode($r['data'], true) ?: []; $r['photo'] = $d['photo'] ?? ''; $r['class'] = $d['class'] ?? ''; unset($r['data']); }
    return $rows;
}
function trash_restore($tid) {
    $st = db()->prepare('SELECT * FROM trash WHERE id=?'); $st->execute([$tid]);
    $t = $st->fetch();
    if (!$t) throw new RuntimeException('ট্র্যাশে পাওয়া যায়নি');
    $s = json_decode($t['data'], true);
    if ($t['kind'] === 'teacher') {
        $row = array_intersect_key($s, array_flip(table_columns('teachers')));
        $ex = db()->prepare('SELECT COUNT(*) FROM teachers WHERE id=?'); $ex->execute([$row['id'] ?? 0]);
        if ($ex->fetchColumn()) unset($row['id']);
        insert_row('teachers', $row);
        db()->prepare('DELETE FROM trash WHERE id=?')->execute([$tid]);
        log_action('restore', $t['label'], 'শিক্ষক ট্র্যাশ থেকে ফেরত');
        return;
    }
    $cols = table_columns('students');
    $s = array_intersect_key($s, array_flip($cols));
    $exists = db()->prepare('SELECT COUNT(*) FROM students WHERE id=?'); $exists->execute([$s['id']]);
    if ($exists->fetchColumn()) unset($s['id']);
    // the student ID may have been reused meanwhile
    if (!empty($s['student_id'])) {
        $dup = db()->prepare('SELECT COUNT(*) FROM students WHERE student_id=?'); $dup->execute([$s['student_id']]);
        if ($dup->fetchColumn()) { $s['class_serial'] = next_class_serial($s['class']); $s['student_id'] = make_student_id($s['class'], $s['session'], $s['class_serial']); }
    }
    insert_row('students', $s);
    db()->prepare('DELETE FROM trash WHERE id=?')->execute([$tid]);
    log_action('restore', student_label($s), 'ট্র্যাশ থেকে ফেরত আনা হয়েছে');
}
function trash_purge($tid = 0, $olderThanDays = 0) {
    $rows = $tid ? db()->prepare('SELECT * FROM trash WHERE id=?') : db()->prepare('SELECT * FROM trash WHERE at < ?');
    $rows->execute([$tid ?: date('Y-m-d H:i:s', time() - $olderThanDays * 86400)]);
    $n = 0;
    foreach ($rows->fetchAll() as $t) {
        $d = json_decode($t['data'], true) ?: [];
        if (!empty($d['photo'])) {
            $used = db()->prepare('SELECT COUNT(*) FROM students WHERE photo=?'); $used->execute([$d['photo']]);
            if (!$used->fetchColumn()) delete_photo_files($d['photo']);
        }
        db()->prepare('DELETE FROM trash WHERE id=?')->execute([$t['id']]);
        $n++;
    }
    return $n;
}

/* ---------- generic table helpers ---------- */
function table_columns($table) {
    $cols = [];
    if (cfg()['driver'] === 'mysql') { foreach (db()->query("SHOW COLUMNS FROM `$table`") as $c) $cols[] = $c['Field']; }
    else { foreach (db()->query("PRAGMA table_info($table)") as $c) $cols[] = $c['name']; }
    return $cols;
}
function insert_row($table, $row) {
    $keys = array_keys($row);
    $sql = 'INSERT INTO ' . $table . ' (' . implode(',', $keys) . ') VALUES (' . implode(',', array_fill(0, count($keys), '?')) . ')';
    db()->prepare($sql)->execute(array_values($row));
}

/* ---------- backups ---------- */
function backup_dirs() {
    $dirs = [BACKUP_DIR];
    $extra = trim((string)(card_settings()['backup_dir2'] ?? ''));
    if ($extra !== '') $dirs[] = rtrim($extra, '\\/');
    return $dirs;
}
function backup_create($kind = 'manual') {
    if (!class_exists('ZipArchive')) throw new RuntimeException('PHP zip এক্সটেনশন চালু নেই (php.ini তে extension=zip)');
    if (!is_dir(BACKUP_DIR)) mkdir(BACKUP_DIR, 0775, true);
    $data = ['app' => 'cmam', 'version' => 1, 'created' => now(), 'driver' => cfg()['driver'], 'tables' => []];
    foreach (BACKUP_TABLES as $t) {
        try { $data['tables'][$t] = db()->query("SELECT * FROM $t")->fetchAll(); } catch (Throwable $e) { }
    }
    $name = 'cmam_' . date('Ymd_His') . '_' . $kind . '.zip';
    $path = BACKUP_DIR . '/' . $name;
    $z = new ZipArchive();
    if ($z->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) throw new RuntimeException('ব্যাকআপ ফাইল তৈরি করা যায়নি');
    $z->addFromString('database.json', json_encode($data, JSON_UNESCAPED_UNICODE));
    foreach (BACKUP_DIRS as $sub) {
        $dir = ROOT_DIR . '/uploads/' . $sub;
        foreach (glob($dir . '/*') ?: [] as $f) if (is_file($f)) { $z->addFile($f, 'uploads/' . $sub . '/' . basename($f)); $z->setCompressionName('uploads/' . $sub . '/' . basename($f), ZipArchive::CM_STORE); }
    }
    $z->close();
    $copied = '';
    foreach (array_slice(backup_dirs(), 1) as $d) {
        if (@is_dir($d) || @mkdir($d, 0775, true)) { if (@copy($path, $d . '/' . $name)) $copied = $d; }
    }
    backup_prune();
    if ($kind !== 'auto') log_action('backup', $name, 'ব্যাকআপ তৈরি' . ($copied ? ' (কপি: ' . $copied . ')' : ''));
    return ['name' => $name, 'size' => filesize($path), 'copied_to' => $copied];
}
/* a safety backup before a risky change; several changes in a row (e.g. merging many pairs) share one backup */
function backup_safety($minutes = 15) {
    foreach (backup_list() as $b) if (substr($b['name'], -11) === '_safety.zip') { if (time() - strtotime($b['at']) < $minutes * 60) return $b; break; }
    return backup_create('safety');
}
function backup_list() {
    $out = [];
    foreach (glob(BACKUP_DIR . '/cmam_*.zip') ?: [] as $f) $out[] = ['name' => basename($f), 'size' => filesize($f), 'at' => date('Y-m-d H:i:s', filemtime($f))];
    usort($out, function ($a, $b) { return strcmp($b['name'], $a['name']); });
    return $out;
}
function backup_prune() {
    $keep = ['auto' => 14, 'safety' => 20];
    $groups = [];
    foreach (backup_list() as $b) { if (preg_match('/_(auto|safety)\.zip$/', $b['name'], $m)) $groups[$m[1]][] = $b['name']; }
    foreach ($groups as $k => $names) foreach (array_slice($names, $keep[$k]) as $n) @unlink(BACKUP_DIR . '/' . $n);
}
function backup_auto_if_due() {
    $list = backup_list();
    $last = $list ? filemtime(BACKUP_DIR . '/' . $list[0]['name']) : 0;
    if (time() - $last < 20 * 3600) return null;
    if (!(int)db()->query('SELECT COUNT(*) FROM students')->fetchColumn()) return null;
    try { return backup_create('auto'); } catch (Throwable $e) { return null; }
}
function backup_path($name) {
    $name = basename((string)$name);
    if (!preg_match('/^cmam_[\w-]+\.zip$/', $name) || !is_file(BACKUP_DIR . '/' . $name)) throw new RuntimeException('ব্যাকআপ পাওয়া যায়নি');
    return BACKUP_DIR . '/' . $name;
}
function backup_restore_file($zipPath) {
    require_admin();
    $z = new ZipArchive();
    if ($z->open($zipPath) !== true) throw new RuntimeException('ব্যাকআপ ফাইল খোলা যায়নি');
    $json = $z->getFromName('database.json');
    $data = $json ? json_decode($json, true) : null;
    if (!$data || ($data['app'] ?? '') !== 'cmam') { $z->close(); throw new RuntimeException('এটা এই সফটওয়্যারের ব্যাকআপ নয়'); }
    $safety = backup_create('safety');   // so a wrong restore can be undone
    $pdo = db();
    $pdo->beginTransaction();
    foreach ($data['tables'] as $t => $rows) {
        if (!in_array($t, BACKUP_TABLES, true)) continue;
        $cols = array_flip(table_columns($t));
        $pdo->exec("DELETE FROM $t");
        foreach ($rows as $r) insert_row($t, array_intersect_key($r, $cols));
    }
    $pdo->commit();
    // restore image files (only our three folders, never anything else)
    for ($i = 0; $i < $z->numFiles; $i++) {
        $n = $z->getNameIndex($i);
        if (!preg_match('#^uploads/(photos|originals|assets|reg)/([^/\\\\]+)$#', $n, $m) || $m[2][0] === '.') continue;
        if (!is_dir(ROOT_DIR . '/uploads/' . $m[1])) @mkdir(ROOT_DIR . '/uploads/' . $m[1], 0775, true);
        file_put_contents(ROOT_DIR . '/uploads/' . $m[1] . '/' . $m[2], $z->getFromIndex($i));
    }
    $z->close();
    log_action('restore', basename($zipPath), 'ব্যাকআপ থেকে রিস্টোর (আগের অবস্থা: ' . $safety['name'] . ')');
    return $safety['name'];
}

/* ---------- a separate copy of the software for another institution ---------- */
function clone_site($slug, $title) {
    require_admin();
    $slug = strtolower(trim($slug));
    if (!preg_match('/^[a-z][a-z0-9_-]{2,30}$/', $slug)) throw new RuntimeException('ফোল্ডারের নাম ইংরেজি ছোট অক্ষরে দিন (যেমন abc_school)');
    $root = realpath(ROOT_DIR);
    $dest = dirname($root) . DIRECTORY_SEPARATOR . $slug;
    if (file_exists($dest)) throw new RuntimeException('এই নামে ফোল্ডার আগেই আছে: ' . $dest);
    $copy = function ($src, $dst) use (&$copy) {
        if (is_dir($src)) { @mkdir($dst, 0775, true); foreach (scandir($src) as $f) if ($f !== '.' && $f !== '..') $copy("$src/$f", "$dst/$f"); }
        else copy($src, $dst);
    };
    if (!@mkdir($dest, 0775, true)) throw new RuntimeException('ফোল্ডার তৈরি করা যায়নি: ' . $dest);
    foreach (['index.html', 'api.php', 'setup.php', '.htaccess', 'assets', 'lib'] as $f) if (file_exists("$root/$f")) $copy("$root/$f", "$dest/$f");
    foreach (['data', 'uploads/photos', 'uploads/originals', 'uploads/assets'] as $d) @mkdir("$dest/$d", 0775, true);
    copy("$root/data/.htaccess", "$dest/data/.htaccess");
    if (is_file("$root/uploads/.htaccess")) copy("$root/uploads/.htaccess", "$dest/uploads/.htaccess");
    $c = cfg();
    $c['mysql']['name'] = 'cmam_' . preg_replace('/[^a-z0-9_]/', '_', $slug);
    $conf = "<?php\nreturn [\n    'driver' => " . var_export($c['driver'], true) . ",\n    'sqlite' => __DIR__ . '/data/school.sqlite',\n    'mysql' => " . var_export($c['mysql'], true) . ",\n];\n";
    file_put_contents("$dest/config.php", $conf);
    file_put_contents("$dest/data/new_site.json", json_encode(['title' => trim($title)], JSON_UNESCAPED_UNICODE));
    log_action('clone', $slug, 'নতুন প্রতিষ্ঠানের কপি: ' . $title);
    return ['folder' => $dest, 'url' => '../' . $slug . '/', 'db' => $c['driver'] === 'mysql' ? $c['mysql']['name'] : 'sqlite'];
}
/* first run of a cloned copy: blank institution settings, admin/admin123 */
function init_new_site() {
    $f = ROOT_DIR . '/data/new_site.json';
    if (!is_file($f)) return;
    $j = json_decode(file_get_contents($f), true) ?: [];
    $t = trim($j['title'] ?? '');
    $parts = preg_split('/\s+/u', $t);
    $half = (int)ceil(count($parts) / 2);
    setting_set('card', array_merge(default_card_settings(), [
        'name1' => implode(' ', array_slice($parts, 0, $half)), 'name2' => implode(' ', array_slice($parts, $half)),
        'address' => '', 'phone' => '', 'email' => '', 'web' => '', 'pad_name_en' => '', 'pad_estd' => '', 'pad_address' => '', 'pad_contact' => '',
        'pad_sign_place' => '', 'logo' => '', 'signature' => '', 'qr' => '', 'backup_dir2' => '', 'sms_url' => '',
        'sms_absent' => 'আপনার সন্তান {নাম} আজ {তারিখ} অনুপস্থিত। -' . $t, 'sms_due' => '{নাম} এর {মাস} মাসের বেতন বাকি। -' . $t,
    ]));
    setting_set('seeded', true);
    @unlink($f);
}
