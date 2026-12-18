<?php
/* Board registration-card data: batches prepared from the board PDF (data/reg_import/*.json,
   photos in uploads/reg/), reviewed in the app, then matched to existing students or added as new. */
require_once __DIR__ . '/sms.php';

const REG_DIR = __DIR__ . '/../data/reg_import/';
const REG_PHOTO_DIR = __DIR__ . '/../uploads/reg/';

function ensure_reg_schema() {
    if (schema_ok()) return;
    $pdo = db();
    $mysql = cfg()['driver'] === 'mysql';
    $pk = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $txt = $mysql ? 'VARCHAR(255)' : 'TEXT';
    $tail = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    $pdo->exec("CREATE TABLE IF NOT EXISTS reg_pending (
        id $pk, batch $txt, page INT, reg_no $txt, board_id $txt, birth_reg $txt,
        name_en $txt, father_en $txt, mother_en $txt, name_bn $txt, father_bn $txt, mother_bn $txt,
        gender $txt, dob $txt, roll $txt, reg_session $txt, class_reg $txt, class_new $txt, photo $txt,
        status $txt, student_db_id INT, done_at $txt, username $txt
    )$tail");
    apply_address_defaults();
}

/* one time: give every student without an address the madrasa's default post office / upazila / district */
function apply_address_defaults() {
    if (!setting_get('en_name_v2')) {   // official English name (person 2026-12-18), stored in the card settings
        $c = setting_get('card', []) ?: [];
        $c['pad_name_en'] = 'CHOWMUHANI MAHMUDIA ALIM MADRASHA';
        $c['name1_en'] = 'Chowmuhani Mahmudia'; $c['name2_en'] = 'Alim Madrasha';
        setting_set('card', $c);
        setting_set('en_name_v2', date('Y-m-d H:i:s'));
    }
    if (!setting_get('qr_text_v1')) {   // back QR = plain text like an NID QR (person 2026-12-18)
        $c = setting_get('card', []) ?: [];
        $c['qr_text'] = "চৌমুহনী মাহমুদিয়া আলিম মাদ্রাসা\nআহাম্মদপুর, চরফ্যাশন, ভোলা\nকার্ডটি হারানো অবস্থায় পাওয়া গেলে\nনিচের ঠিকানায় যোগাযোগ করুন\nমোবাইলঃ +8801309101380\nই-মেইলঃ mad101380@gmail.com\nওয়েবসাইটঃ www.cmam.edu.bd";
        $c['qr'] = '';   // a QR picture would override the text
        setting_set('card', $c);
        setting_set('qr_text_v1', date('Y-m-d H:i:s'));
    }
    if (setting_get('addr_defaults_v1')) return;
    $c = card_settings();
    foreach (['post_office', 'upazila', 'district'] as $k) {
        db()->prepare("UPDATE students SET $k=? WHERE $k IS NULL OR $k=''")->execute([$c['def_' . $k]]);
    }
    setting_set('addr_defaults_v1', date('Y-m-d H:i:s'));
}

function reg_batches() {
    $out = [];
    foreach (glob(REG_DIR . '*.json') ?: [] as $f) {
        if (strpos(basename($f), 'staff_') === 0) continue;
        $j = json_decode(file_get_contents($f), true);
        $name = basename($f);
        $st = db()->prepare('SELECT COUNT(*) FROM reg_pending WHERE batch=?'); $st->execute([$name]);
        $out[] = ['file' => $name, 'title' => $j['title'] ?? $name, 'count' => count($j['records'] ?? []), 'loaded' => (int)$st->fetchColumn()];
    }
    return $out;
}

function reg_load($file) {
    $file = basename($file);
    $path = REG_DIR . $file;
    if (strpos($file, 'staff_') === 0 || !is_file($path)) throw new RuntimeException('ফাইল পাওয়া যায়নি');
    $j = json_decode(file_get_contents($path), true);
    if (!$j || empty($j['records'])) throw new RuntimeException('ফাইলে কোনো তথ্য নেই');
    $pdo = db();
    $have = [];
    foreach ($pdo->query('SELECT reg_no FROM reg_pending') as $r) $have[$r['reg_no']] = 1;
    $cols = ['batch', 'page', 'reg_no', 'board_id', 'birth_reg', 'name_en', 'father_en', 'mother_en', 'name_bn', 'father_bn', 'mother_bn',
        'gender', 'dob', 'roll', 'reg_session', 'class_reg', 'class_new', 'photo', 'status'];
    $ins = $pdo->prepare('INSERT INTO reg_pending (' . implode(',', $cols) . ') VALUES (' . implode(',', array_fill(0, count($cols), '?')) . ')');
    $n = 0;
    $pdo->beginTransaction();
    foreach ($j['records'] as $r) {
        if (empty($r['reg_no']) || isset($have[$r['reg_no']])) continue;
        $r['batch'] = $file; $r['status'] = 'pending';
        $ins->execute(array_map(fn($c) => isset($r[$c]) ? (string)$r[$c] : null, $cols));
        $have[$r['reg_no']] = 1; $n++;
    }
    $pdo->commit();
    log_action('reg_load', $file, $n . ' জনের রেজিস্ট্রেশন তথ্য লোড');
    return $n;
}

function reg_list() {
    return db()->query('SELECT * FROM reg_pending ORDER BY batch, page')->fetchAll();
}

/* copy a registration photo into the student photo store (it is already 472x591 = 40x50 mm at 300 dpi) */
function reg_photo_to_student($photo) {
    $src = REG_PHOTO_DIR . basename((string)$photo);
    if (!$photo || !is_file($src)) return '';
    $name = 'rg_' . preg_replace('/\W+/', '', pathinfo($photo, PATHINFO_FILENAME)) . '_' . time() . mt_rand(100, 999) . '.jpg';
    copy($src, __DIR__ . '/../uploads/photos/' . $name);
    $od = __DIR__ . '/../uploads/originals/';
    if (!is_dir($od)) @mkdir($od, 0775, true);
    copy($src, $od . $name);
    return $name;
}

function has_q($v) { return $v === null || trim((string)$v) === '' || strpos((string)$v, '?') !== false; }

/* action: match (fill an existing student) | new (add as a student) | skip | undo */
function reg_apply($pid, $action, $sid = 0, $opts = []) {
    $st = db()->prepare('SELECT * FROM reg_pending WHERE id=?'); $st->execute([$pid]);
    $r = $st->fetch();
    if (!$r) throw new RuntimeException('রেকর্ড পাওয়া যায়নি');
    // Bangla names corrected on the review screen
    foreach (['name_bn', 'father_bn', 'mother_bn'] as $k) {
        if (isset($opts[$k]) && trim((string)$opts[$k]) !== '' && trim((string)$opts[$k]) !== $r[$k]) {
            $r[$k] = trim((string)$opts[$k]);
            db()->prepare("UPDATE reg_pending SET $k=? WHERE id=?")->execute([$r[$k], $pid]);
        }
    }
    $user = $_SESSION['uname'] ?? '';
    $mark = function ($status, $sid) use ($pid, $user) {
        db()->prepare('UPDATE reg_pending SET status=?, student_db_id=?, done_at=?, username=? WHERE id=?')
            ->execute([$status, $sid ?: null, date('Y-m-d H:i:s'), $user, $pid]);
    };
    if ($action === 'skip') { $mark('skipped', 0); return ['status' => 'skipped']; }
    if ($action === 'undo') { $mark('pending', 0); return ['status' => 'pending']; }

    $base = [
        'reg_no' => $r['reg_no'], 'board_id' => $r['board_id'], 'birth_reg' => $r['birth_reg'],
        'name_en' => $r['name_en'], 'father_en' => $r['father_en'], 'mother_en' => $r['mother_en'],
        'dob' => $r['dob'], 'reg_session' => $r['reg_session'], 'roll' => $r['roll'],
        'gender' => strtolower((string)$r['gender']) === 'female' ? 'ছাত্রী' : 'ছাত্র',
        'reg_photo' => $r['photo'],
    ];
    if ($action === 'match') {
        $old = get_student((int)$sid);
        if (!$old) throw new RuntimeException('শিক্ষার্থী পাওয়া যায়নি');
        $u = $base + ['id' => $old['id']];
        // Bangla names: keep what is there unless it is empty or uncertain ("?")
        if (has_q($old['name_bn']) && $r['name_bn']) $u['name_bn'] = $r['name_bn'];
        if (has_q($old['father']) && $r['father_bn']) $u['father'] = $r['father_bn'];
        if (has_q($old['mother']) && $r['mother_bn']) $u['mother'] = $r['mother_bn'];
        if (empty($old['photo'])) $u['photo'] = reg_photo_to_student($r['photo']);
        if (!empty($opts['use_reg_photo']) && !empty($old['photo'])) { $u['photo'] = reg_photo_to_student($r['photo']); $u['photo_pos'] = ''; }
        $id = upsert_student($u);
        $d = student_diff($old, get_student($id));
        log_action('reg_match', student_label(get_student($id)), 'রেজি. ' . $r['reg_no'] . ' মেলানো' . ($d !== '' ? ': ' . $d : ''));
        $mark('matched', $id);
        return ['status' => 'matched', 'student' => get_student($id)];
    }
    if ($action === 'new') {
        $dup = db()->prepare('SELECT student_id, name_bn FROM students WHERE reg_no=? LIMIT 1'); $dup->execute([$r['reg_no']]);
        if ($x = $dup->fetch()) throw new RuntimeException('রেজি. ' . $r['reg_no'] . ' আগেই আছে: ' . trim($x['student_id'] . ' ' . $x['name_bn']));
        $n = $base + [
            'name_bn' => $r['name_bn'], 'father' => $r['father_bn'], 'mother' => $r['mother_bn'],
            'class' => $r['class_new'], 'session' => card_settings()['default_session'],
            'photo' => reg_photo_to_student($r['photo']), 'needs_check' => 0,
            'remarks' => 'বোর্ড রেজিস্ট্রেশন কার্ড থেকে যোগ',
        ];
        $id = upsert_student($n);
        log_action('reg_new', student_label(get_student($id)), 'রেজি. ' . $r['reg_no'] . ' থেকে নতুন শিক্ষার্থী');
        $mark('new', $id);
        return ['status' => 'new', 'student' => get_student($id)];
    }
    throw new RuntimeException('অজানা কাজ');
}
