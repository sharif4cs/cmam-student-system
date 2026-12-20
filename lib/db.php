<?php
date_default_timezone_set(getenv("CMAM_TZ") ?: "Asia/Dhaka");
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
    // tables and columns are checked only when the schema version changes (not on every request)
    $GLOBALS['CMAM_SCHEMA_OK'] = false;
    try { $GLOBALS['CMAM_SCHEMA_OK'] = $pdo->query("SELECT v FROM settings WHERE k='schema_ver'")->fetchColumn() === json_encode(SCHEMA_VER); } catch (Throwable $e) { }
    if (!$GLOBALS['CMAM_SCHEMA_OK']) ensure_schema($pdo);
    return $pdo;
}

const SCHEMA_VER = '2026121901';
function schema_ok() { return !empty($GLOBALS['CMAM_SCHEMA_OK']); }
/* Bangla digits -> English digits */
function en_digits($s) { return strtr((string)$s, ['০'=>'0','১'=>'1','২'=>'2','৩'=>'3','৪'=>'4','৫'=>'5','৬'=>'6','৭'=>'7','৮'=>'8','৯'=>'9']); }

const STUDENT_FIELDS = [
    'student_id', 'class_serial', 'name_bn', 'name_en', 'father', 'mother', 'class', 'section', 'roll',
    'mobile', 'session', 'blood_group', 'photo', 'photo_src', 'remarks', 'needs_check', 'excel_serial', 'id_manual',
    'gender', 'village', 'ward', 'post_office', 'upazila', 'district', 'photo_pos', 'dob',
    'reg_no', 'board_id', 'birth_reg', 'father_en', 'mother_en', 'reg_session', 'reg_photo', 'village_en'
];
const EXTRA_COLUMNS = ['gender', 'village', 'ward', 'post_office', 'upazila', 'district', 'photo_pos', 'dob',
    'reg_no', 'board_id', 'birth_reg', 'father_en', 'mother_en', 'reg_session', 'reg_photo', 'village_en'];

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
    // issued certificates register (স্মারক numbering)
    $pdo->exec("CREATE TABLE IF NOT EXISTS certificates (
        id $pk, seq INT, memo $txt, kind $txt, student_db_id INT, student_id $txt, name_bn $txt, class $txt,
        issued_at $txt, body $big
    )$tail");
    // website verification code printed as QR on each certificate
    $cc = [];
    if ($mysql) { foreach ($pdo->query('SHOW COLUMNS FROM certificates') as $c) $cc[] = $c['Field']; }
    else { foreach ($pdo->query('PRAGMA table_info(certificates)') as $c) $cc[] = $c['name']; }
    if (!in_array('verify_code', $cc, true)) $pdo->exec("ALTER TABLE certificates ADD COLUMN verify_code $txt");
    // columns added later (address for certificates); add to older databases
    $have = [];
    if ($mysql) { foreach ($pdo->query('SHOW COLUMNS FROM students') as $c) $have[] = $c['Field']; }
    else { foreach ($pdo->query('PRAGMA table_info(students)') as $c) $have[] = $c['name']; }
    foreach (EXTRA_COLUMNS as $c) if (!in_array($c, $have, true)) $pdo->exec("ALTER TABLE students ADD COLUMN $c $txt");
    // running numbers (certificate memo, fee receipt) are taken from a locked counter row, so two users never get the same number
    $pdo->exec("CREATE TABLE IF NOT EXISTS counters (name VARCHAR(32) PRIMARY KEY, val INT NOT NULL DEFAULT 0)$tail");
    // lookup indexes (each is tried once per schema version; an existing one is skipped)
    $idx = [
        'CREATE INDEX st_class ON students (class' . ($mysql ? '(64)' : '') . ')',
        'CREATE INDEX st_sid ON students (student_id' . ($mysql ? '(32)' : '') . ')',
        'CREATE INDEX st_reg ON students (reg_no' . ($mysql ? '(32)' : '') . ')',
        'CREATE UNIQUE INDEX cert_seq ON certificates (seq)',
    ];
    foreach ($idx as $q) { try { $pdo->exec($q); } catch (Throwable $e) { } }
}

/* next running number for a series, safe when several users press the button at the same moment.
   Must be called inside a transaction. $start = SQL that gives the current highest number (first use only). */
function counter_init($name, $start) {
    // run outside the transaction: creates the counter row once, from the current highest number
    $pdo = db();
    $st = $pdo->prepare('SELECT COUNT(*) FROM counters WHERE name=?'); $st->execute([$name]);
    if ((int)$st->fetchColumn()) return;
    $cur = (int)$pdo->query($start)->fetchColumn();
    try { $pdo->prepare('INSERT INTO counters (name, val) VALUES (?, ?)')->execute([$name, $cur]); } catch (Throwable $e) { /* another user created it at the same moment */ }
}
function next_counter($name, $start) {
    $pdo = db();
    $mysql = cfg()['driver'] === 'mysql';
    $st = $pdo->prepare('SELECT val FROM counters WHERE name=?' . ($mysql ? ' FOR UPDATE' : ''));
    $st->execute([$name]);
    $v = max((int)$st->fetchColumn(), (int)$pdo->query($start)->fetchColumn()) + 1;
    $pdo->prepare('UPDATE counters SET val=? WHERE name=?')->execute([$v, $name]);
    return $v;
}

function setting_get($k, $default = null) {
    $st = db()->prepare('SELECT v FROM settings WHERE k=?');
    $st->execute([$k]);
    $v = $st->fetchColumn();
    return $v === false ? $default : json_decode($v, true);
}

function setting_set($k, $v) {
    $pdo = db();
    $own = !$pdo->inTransaction();
    if ($own) $pdo->beginTransaction();   // delete + insert together, never one without the other
    try {
        $pdo->prepare('DELETE FROM settings WHERE k=?')->execute([$k]);
        $pdo->prepare('INSERT INTO settings (k, v) VALUES (?, ?)')->execute([$k, json_encode($v, JSON_UNESCAPED_UNICODE)]);
        if ($own) $pdo->commit();
    } catch (Throwable $e) { if ($own && $pdo->inTransaction()) $pdo->rollBack(); throw $e; }
}

function default_card_settings() {
    return [
        'card_title' => 'শিক্ষার্থী পরিচয়পত্র',
        'pad_name_en' => 'CHOWMUHANI MAHMUDIA ALIM MADRASHA',
        'pad_estd' => 'স্থাপিতঃ ১৯৭৫খ্রি.',
        'pad_address' => 'পোঃ নুরাবাদ, উপজেলা: চরফ্যাশন, জেলা: ভোলা  EIIN N-101380  মাদরাসা কোড-১৬৯১২',
        'pad_contact' => 'E-mail: mad101380@gmail.com, Mobile: 01309101380',
        'pad_sign_place' => 'চরফ্যাশন, ভোলা',
        'cert_body' => 'এই মর্মে প্রত্যয়ন করা যাচ্ছে যে, {নাম}, পিতা: {পিতা}, মাতা: {মাতা}, গ্রাম: {গ্রাম}, ওয়ার্ড নং- {ওয়ার্ড}, ডাকঘর: {ডাকঘর}, উপজেলা: {উপজেলা}, জেলা: {জেলা}। {সে} অত্র প্রতিষ্ঠানের {শ্রেণি} শ্রেণীর একজন নিয়মিত শিক্ষার্থী। {তার} রেজিস্ট্রেশন নং- {রেজি}, {তার} আচার-আচরণ ও নৈতিক চরিত্র প্রশংসনীয়। {তার} আবেদনের প্রেক্ষিতে প্রয়োজনীয় কাজে ব্যবহারের জন্য এই প্রত্যয়ন প্রদান করা হলো।',
        'cert_wish' => 'আমি {তার} উজ্জ্বল ভবিষ্যৎ ও সর্বাঙ্গীণ সাফল্য কামনা করি।',
        'cert_memo_tpl' => 'চৌ/{বছর}/{শ্রেণি}/{n}',
        'test_body' => 'এই মর্মে প্রশংসাপত্র প্রদান করা যাচ্ছে যে, {নাম}, পিতা: {পিতা}, মাতা: {মাতা}, গ্রাম: {গ্রাম}, ওয়ার্ড নং- {ওয়ার্ড}, ডাকঘর: {ডাকঘর}, উপজেলা: {উপজেলা}, জেলা: {জেলা}। {সে} অত্র মাদ্রাসায় {শিক্ষাবর্ষ} শিক্ষাবর্ষে {শ্রেণি} শ্রেণীর একজন নিয়মিত {ছাত্রছাত্রী} ছিল। {তার} রেজিস্ট্রেশন নং- {রেজি}, জন্ম তারিখ: {জন্মতারিখ}। অত্র প্রতিষ্ঠানে অধ্যয়নকালে {সে} রাষ্ট্র বা সমাজবিরোধী কোনো কার্যকলাপে লিপ্ত ছিল বলে আমার জানা নেই। {তার} স্বভাব-চরিত্র ও আচার-আচরণ অত্যন্ত ভালো।',
        'tc_body' => 'এই মর্মে ছাড়পত্র প্রদান করা যাচ্ছে যে, {নাম}, পিতা: {পিতা}, মাতা: {মাতা}, গ্রাম: {গ্রাম}, ওয়ার্ড নং- {ওয়ার্ড}, ডাকঘর: {ডাকঘর}, উপজেলা: {উপজেলা}, জেলা: {জেলা}। {সে} অত্র মাদ্রাসার {শ্রেণি} শ্রেণীর একজন নিয়মিত {ছাত্রছাত্রী} ছিল। {তার} রেজিস্ট্রেশন নং- {রেজি}, জন্ম তারিখ: {জন্মতারিখ}। {তার} অভিভাবকের আবেদনের প্রেক্ষিতে এবং মাদ্রাসার যাবতীয় পাওনা পরিশোধ সাপেক্ষে {তাকে} এই ছাড়পত্র প্রদান করা হলো। মাদ্রাসা ত্যাগের কারণ: ....................................।',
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
        'site_url' => 'https://cmam.edu.bd', 'web_admin_url' => '../cmam.edu.bd/admin/',
        'notice1' => 'কার্ডটি হারানো অবস্থায় পাওয়া গেলে',
        'notice2' => 'নিচের ঠিকানায় যোগাযোগ করুন',
        'principal' => 'অধ্যক্ষ',
        'qr_text' => '',
        'logo' => 'uploads/assets/logo_cmam.png', 'qr' => '', 'signature' => 'uploads/assets/signature_principal.png',
        'default_session' => '2027 – 2028',
        'show_section' => true,
        'classes' => "১ম=1\n২য়=2\n৩য়=3\n৪র্থ=4\n৫ম=5\n৬ষ্ঠ=6\n৭ম=7\n৮ম=8\n৯ম=9\n১০ম=10\nআলিম ১ম বর্ষ=11\nআলিম ২য় বর্ষ=12",
        'font_body' => 'SolaimanLipi', 'font_title' => 'Baloo Da 2', 'font_SolaimanLipi' => '', 'font_Nikosh' => '',
        'pvc_offset_x' => 0, 'pvc_offset_y' => 0, 'pvc_scale' => 100,
        'backup_dir2' => '',
        'exams' => "প্রথম সাময়িক পরীক্ষা\nদ্বিতীয় সাময়িক পরীক্ষা\nবার্ষিক পরীক্ষা",
        'subjects' => "*: কুরআন মাজিদ ও তাজবীদ=100, হাদিস শরীফ=100, আকাইদ ও ফিকহ=100, আরবি ১ম পত্র=100, আরবি ২য় পত্র=100, বাংলা=100, ইংরেজি=100, গণিত=100, বিজ্ঞান=100, বাংলাদেশ ও বিশ্বপরিচয়=100",
        'pass_mark' => 33,
        'sms_url' => '',
        'sms_absent' => 'আপনার সন্তান {নাম} আজ {তারিখ} মাদ্রাসায় অনুপস্থিত। -চৌমুহনী মাদ্রাসা',
        'sms_due' => '{নাম} এর {মাস} মাসের বেতন বাকি। অনুগ্রহ করে পরিশোধ করুন। -চৌমুহনী মাদ্রাসা',
        'fee_monthly' => "*=300",
        'fee_heads' => "ভর্তি ফি\nপরীক্ষা ফি\nসেশন ফি\nআইডি কার্ড ফি\nঅন্যান্য",
        // default address for every student (editable per student)
        'def_post_office' => 'নুরাবাদ - ৮৩৪০', 'def_upazila' => 'চরফ্যাশন', 'def_district' => 'ভোলা',
        'def_post_office_en' => 'Nurabad - 8340', 'def_upazila_en' => 'Charfashion', 'def_district_en' => 'Bhola',
        // language of student info on the ID card and of certificates: bn | en
        'card_lang' => 'bn', 'cert_lang' => 'bn',
        // English text for staff (teacher/employee) cards, which are printed fully in English
        'name1_en' => 'Chowmuhani Mahmudia', 'name2_en' => 'Alim Madrasha', 'address_en' => 'Ahammadpur, Charfashion, Bhola',
        'slogan_en' => 'Seeking knowledge is our goal', 'notice1_en' => 'If this card is found,', 'notice2_en' => 'please contact the address below',
        'quote1_en' => '“Whoever follows a path in search of knowledge,', 'quote2_en' => 'Allah makes easy for him a path to Paradise”', 'quote_src_en' => 'Sahih Muslim',
        'name_dict' => '',
        'principal_en' => 'Principal', 'pad_sign_place_en' => 'Charfashion, Bhola',
        'cert_memo_tpl_en' => 'CMAM/{year}/{class}/{n}',
        'cert_body_en' => 'This is to certify that {name}, {son} of {father} and {mother}, Village: {village}, Ward No: {ward}, Post Office: {post}, Upazila: {upazila}, District: {district}, is a regular student of Class {class} of this institution. {His} registration number is {reg}. {His} character and conduct are commendable. This certificate is issued at {his} request for necessary use.',
        'cert_wish_en' => 'I wish {him} every success in life.',
        'test_body_en' => 'This is to certify that {name}, {son} of {father} and {mother}, Village: {village}, Ward No: {ward}, Post Office: {post}, Upazila: {upazila}, District: {district}, was a regular student of Class {class} of this madrasah in the session {session}. {His} registration number is {reg} and {his} date of birth is {dob}. To the best of my knowledge, {he} did not take part in any activity against the state or society. {His} character and conduct are very good.',
        'tc_body_en' => 'This is to certify that {name}, {son} of {father} and {mother}, Village: {village}, Ward No: {ward}, Post Office: {post}, Upazila: {upazila}, District: {district}, was a regular student of Class {class} of this madrasah. {His} registration number is {reg} and {his} date of birth is {dob}. On the application of {his} guardian and on clearance of all dues, this Transfer Certificate is issued to {him}. Reason for leaving: ....................................',
    ];
}

function card_settings() {
    $d = default_card_settings();
    $m = array_merge($d, setting_get('card', []) ?: []);
    foreach (['signature', 'logo'] as $k) {
        if (empty($m[$k])) $m[$k] = $d[$k];
        if ($m[$k] && !is_file(__DIR__ . '/../' . $m[$k])) $m[$k] = '';   // e.g. a new institution without these files yet
    }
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
