<?php
function cfg() {
    static $c = null;
    if ($c === null) { $c = require __DIR__ . '/../config.php'; if (getenv('CMAM_DB')) $c['driver'] = getenv('CMAM_DB'); }
    return $c;
}

function db() {
    static $pdo = null;
    if ($pdo) return $pdo;
    $c = cfg();
    if ($c['driver'] === 'mysql') {
        $m = $c['mysql'];
        try {
            $pdo = new PDO("mysql:host={$m['host']};dbname={$m['name']};charset=utf8mb4", $m['user'], $m['pass']);
        } catch (PDOException $e) {
            if (strpos($e->getMessage(), '1049') === false) throw $e;   // 1049 = database does not exist yet
            $tmp = new PDO("mysql:host={$m['host']};charset=utf8mb4", $m['user'], $m['pass']);
            $tmp->exec("CREATE DATABASE `{$m['name']}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
            $pdo = new PDO("mysql:host={$m['host']};dbname={$m['name']};charset=utf8mb4", $m['user'], $m['pass']);
        }
    } else {
        $dir = dirname($c['sqlite']);
        if (!is_dir($dir)) mkdir($dir, 0775, true);
        $pdo = new PDO('sqlite:' . $c['sqlite']);
        $pdo->exec('PRAGMA journal_mode=WAL');
    }
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    ensure_schema($pdo);
    return $pdo;
}

const STUDENT_FIELDS = [
    'student_id', 'class_serial', 'name_bn', 'name_en', 'father', 'mother', 'class', 'section', 'roll',
    'mobile', 'session', 'blood_group', 'photo', 'photo_src', 'remarks', 'needs_check', 'excel_serial', 'id_manual'
];

function ensure_schema($pdo) {
    $mysql = cfg()['driver'] === 'mysql';
    $pk = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $txt = $mysql ? 'VARCHAR(255)' : 'TEXT';
    $big = $mysql ? 'MEDIUMTEXT' : 'TEXT';
    $tail = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    $pdo->exec("CREATE TABLE IF NOT EXISTS students (
        id $pk,
        student_id $txt, class_serial INT, name_bn $txt, name_en $txt, father $txt, mother $txt,
        class $txt, section $txt, roll $txt, mobile $txt, session $txt, blood_group $txt,
        photo $txt, photo_src $txt, remarks $big, needs_check INT DEFAULT 0, excel_serial $txt, id_manual INT DEFAULT 0,
        created_at $txt, updated_at $txt
    )$tail");
    $pdo->exec("CREATE TABLE IF NOT EXISTS settings (k VARCHAR(64) PRIMARY KEY, v $big)$tail");
}

function setting_get($k, $default = null) {
    $st = db()->prepare('SELECT v FROM settings WHERE k=?');
    $st->execute([$k]);
    $v = $st->fetchColumn();
    return $v === false ? $default : json_decode($v, true);
}

function setting_set($k, $v) {
    $pdo = db();
    $pdo->prepare('DELETE FROM settings WHERE k=?')->execute([$k]);
    $pdo->prepare('INSERT INTO settings (k, v) VALUES (?, ?)')->execute([$k, json_encode($v, JSON_UNESCAPED_UNICODE)]);
}

function default_card_settings() {
    return [
        'card_title' => 'শিক্ষার্থী পরিচয়পত্র',
        'card_theme' => 'final',
        'name1' => 'চৌমুহনী মাহমুদিয়া',
        'name2' => 'আলিম মাদ্রাসা',
        'address' => 'আহাম্মদপুর, চরফ্যাশন, ভোলা',
        'slogan' => 'জ্ঞান অর্জন করাই আমাদের লক্ষ্য',
        'quote1' => '“যে ব্যক্তি জ্ঞান অর্জনের পথে চলে, আল্লাহ',
        'quote2' => 'তার জন্য জান্নাতের পথ সহজ করে দেন”', 'quote_src' => 'সহীহ মুসলিম',
        'phone' => '+8801309101380',
        'email' => 'mad101380@gmail.com',
        'web' => 'www.cmam.edu.bd',
        'notice1' => 'কার্ডটি হারানো অবস্থায় পাওয়া গেলে',
        'notice2' => 'নিচের ঠিকানায় যোগাযোগ করুন',
        'principal' => 'অধ্যক্ষ',
        'qr_text' => '',
        'logo' => '', 'qr' => '', 'signature' => 'uploads/assets/signature_principal.png',
        'default_session' => '2027 – 2028',
        'show_section' => true,
        'classes' => "১ম=1\n২য়=2\n৩য়=3\n৪র্থ=4\n৫ম=5\n৬ষ্ঠ=6\n৭ম=7\n৮ম=8\n৯ম=9\n১০ম=10\nআলিম ১ম বর্ষ=11\nআলিম ২য় বর্ষ=12\nহিফজুল কুরআন=0",
        'font_body' => 'SolaimanLipi', 'font_title' => 'Baloo Da 2', 'font_SolaimanLipi' => '', 'font_Nikosh' => '',
        'pvc_offset_x' => 0, 'pvc_offset_y' => 0, 'pvc_scale' => 100,
    ];
}

function card_settings() {
    $d = default_card_settings();
    $m = array_merge($d, setting_get('card', []) ?: []);
    foreach (['signature'] as $k) if (empty($m[$k])) $m[$k] = $d[$k];
    return $m;
}

function class_codes() {
    $map = [];
    foreach (preg_split('/\r?\n/', card_settings()['classes']) as $line) {
        $p = explode('=', $line, 2);
        if (count($p) === 2 && trim($p[0]) !== '') $map[trim($p[0])] = trim($p[1]);
    }
    return $map;
}

/* ID = last two digits of session start year + class code + 3-digit serial within class */
function make_student_id($class, $session, $serial) {
    $codes = class_codes();
    if (!isset($codes[$class]) || !$serial) return '';
    $digits = strtr((string)$session, ['০'=>'0','১'=>'1','২'=>'2','৩'=>'3','৪'=>'4','৫'=>'5','৬'=>'6','৭'=>'7','৮'=>'8','৯'=>'9']);
    if (!preg_match('/(\d{4})/', $digits, $m)) return '';
    return substr($m[1], 2, 2) . $codes[$class] . str_pad((string)$serial, 3, '0', STR_PAD_LEFT);
}

function next_class_serial($class, $excludeId = 0) {
    $st = db()->prepare('SELECT MAX(class_serial) FROM students WHERE class=? AND id<>?');
    $st->execute([$class, $excludeId]);
    return ((int)$st->fetchColumn()) + 1;
}
