<?php
/* Public website + website admin. Same database as the internal app (its lib/db.php and config.php).
   The website only READS students, teachers, certificates and exam settings;
   it writes only its own web_* tables. */
define('WEB_DIR', dirname(__DIR__));
function wcfg() {
    static $c = null;
    if ($c === null) {
        $f = WEB_DIR . '/config.php';
        $c = (is_file($f) ? require $f : []) + ['app_dir' => WEB_DIR . '/../cmam', 'site_url' => 'https://cmam.edu.bd'];
        $c['app_dir'] = rtrim($c['app_dir'], '/\\');
    }
    return $c;
}
require_once wcfg()['app_dir'] . '/lib/db.php';

const PRINCIPAL_BANI = <<<'TXT'
বিসমিল্লাহির রাহমানির রাহিম।

সকল প্রশংসা মহান আল্লাহ তাআলার, যিনি মানুষকে জ্ঞান অর্জনের মাধ্যমে আলোকিত জীবন গড়ার সুযোগ দিয়েছেন। দরুদ ও সালাম বর্ষিত হোক প্রিয় নবী হযরত মুহাম্মদ (সা.)-এর উপর, যিনি মানবজাতির শ্রেষ্ঠ শিক্ষক।

পবিত্র কুরআনের প্রথম নির্দেশই ছিল, "পড়ো তোমার প্রভুর নামে, যিনি সৃষ্টি করেছেন" (সূরা আলাক: ১)। আর প্রিয় নবী (সা.) বলেছেন, "জ্ঞান অর্জন করা প্রত্যেক মুসলিমের উপর ফরজ" (ইবনে মাজাহ)। এই শিক্ষাকে ধারণ করেই আমাদের পথচলা।

শিক্ষা জাতির মেরুদণ্ড এবং একটি সুন্দর, আদর্শ ও নৈতিক সমাজ গঠনের প্রধান হাতিয়ার। আমাদের লক্ষ্য শুধু শিক্ষার্থীদের পাঠ্যপুস্তকভিত্তিক শিক্ষা প্রদান নয়; বরং তাদের নৈতিকতা, ধর্মীয় মূল্যবোধ, শৃঙ্খলাবোধ, মানবিকতা ও আধুনিক জ্ঞান-বিজ্ঞানে দক্ষ করে গড়ে তোলা।

আমরা বিশ্বাস করি, প্রতিটি শিক্ষার্থীই সম্ভাবনাময়। সঠিক দিকনির্দেশনা, আন্তরিক পরিচর্যা এবং মানসম্মত শিক্ষার মাধ্যমে তাদের সুপ্ত প্রতিভার বিকাশ ঘটানো সম্ভব। এ লক্ষ্যকে সামনে রেখে আমাদের প্রতিষ্ঠান নিরলসভাবে কাজ করে যাচ্ছে।

দ্বীনি শিক্ষার পাশাপাশি কম্পিউটার, তথ্যপ্রযুক্তি ও কারিগরি শিক্ষায় শিক্ষার্থীদের দক্ষ করে তুলতে আমরা সচেষ্ট। নিয়মিত পাঠদান, পরীক্ষা ও মূল্যায়ন, শ্রেণিকক্ষে উপস্থিতি এবং সহশিক্ষা কার্যক্রমের মাধ্যমে আমরা শিক্ষার্থীদের পূর্ণাঙ্গ মানুষ হিসেবে গড়ে তুলতে চাই।

আমাদের ওয়েবসাইটের মাধ্যমে শিক্ষার্থী, অভিভাবক, শিক্ষক ও শুভানুধ্যায়ীরা প্রতিষ্ঠানের শিক্ষা কার্যক্রম, গুরুত্বপূর্ণ নোটিশ, ফলাফল, ভর্তি তথ্য এবং বিভিন্ন কার্যক্রম সম্পর্কে সহজেই জানতে পারবেন। এখান থেকে শিক্ষার্থীর তথ্য, প্রত্যয়নপত্র ও প্রবেশপত্র অনলাইনে যাচাই করাও সম্ভব।

সম্মানিত অভিভাবকদের প্রতি বিনীত অনুরোধ, আপনার সন্তানের পড়াশোনা ও আচার-আচরণের খোঁজখবর নিয়মিত রাখুন এবং প্রতিষ্ঠানের সাথে যোগাযোগ বজায় রাখুন। আপনাদের সচেতনতাই শিক্ষার্থীর সাফল্যের সবচেয়ে বড় সহায়ক।

আমি আশা করি, সম্মানিত অভিভাবকবৃন্দ, শিক্ষক-শিক্ষিকা, শিক্ষার্থী ও এলাকাবাসীর সম্মিলিত সহযোগিতায় আমাদের প্রতিষ্ঠান জ্ঞান, নৈতিকতা ও আদর্শের এক অনন্য শিক্ষাকেন্দ্র হিসেবে প্রতিষ্ঠিত হবে।

মহান আল্লাহ আমাদের এই মহৎ প্রচেষ্টা কবুল করুন এবং সকল শিক্ষার্থীকে সুশিক্ষিত, আদর্শবান ও দেশপ্রেমিক মানুষ হিসেবে গড়ে ওঠার তাওফিক দান করুন। আমিন।
TXT;
const ABOUT_TEXT = <<<'TXT'
## আমাদের কথা
চৌমুহনী মাহমুদিয়া আলিম মাদ্রাসা ভোলা জেলার চরফ্যাশন উপজেলার আহাম্মদপুরে অবস্থিত একটি ঐতিহ্যবাহী দ্বীনি শিক্ষা প্রতিষ্ঠান। ১৯৭৫ খ্রিষ্টাব্দে প্রতিষ্ঠার পর থেকে এই মাদ্রাসা কুরআন-সুন্নাহর আলোয় আলোকিত, নৈতিকতাসম্পন্ন ও আধুনিক জ্ঞানে দক্ষ মানুষ গড়ার কাজ করে যাচ্ছে।

প্রতিষ্ঠানটি বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ডের অধীনে পরিচালিত। দ্বীনি শিক্ষার পাশাপাশি বাংলা, ইংরেজি, গণিত, বিজ্ঞান, তথ্যপ্রযুক্তি ও কারিগরি শিক্ষার সমন্বয়ে এখানে শিক্ষার্থীদের যুগোপযোগী করে গড়ে তোলা হয়। এলাকার হাজারো শিক্ষার্থী এই প্রতিষ্ঠান থেকে শিক্ষা গ্রহণ করে দেশ ও সমাজের বিভিন্ন ক্ষেত্রে অবদান রাখছেন।

## শিক্ষা স্তর
- ইবতেদায়ী: ১ম থেকে ৫ম শ্রেণি
- দাখিল: ৬ষ্ঠ থেকে ১০ম শ্রেণি
- আলিম: একাদশ ও দ্বাদশ শ্রেণি
- কারিগরি ট্রেড: কম্পিউটার ও তথ্যপ্রযুক্তি, খাদ্য প্রক্রিয়াজাতকরণ ও সংরক্ষণ

## লক্ষ্য ও উদ্দেশ্য
- কুরআন, হাদিস, ফিকহ ও আরবি ভাষায় বিশুদ্ধ জ্ঞান প্রদান
- শিক্ষার্থীদের চরিত্রবান, সৎ ও দায়িত্বশীল নাগরিক হিসেবে গড়ে তোলা
- আধুনিক বিজ্ঞান ও তথ্যপ্রযুক্তিতে দক্ষ করে কর্মমুখী শিক্ষা নিশ্চিত করা
- দেশপ্রেম, শৃঙ্খলা ও মানবিক মূল্যবোধের চর্চা

## আমাদের বৈশিষ্ট্য
- অভিজ্ঞ ও নিবেদিতপ্রাণ শিক্ষকমণ্ডলী
- কম্পিউটার ও বিজ্ঞানাগারে হাতে-কলমে শিক্ষা
- নিয়মিত পাঠদান, পরীক্ষা ও ফলাফল মূল্যায়ন
- শিক্ষার্থীর ডিজিটাল পরিচয়পত্র এবং অনলাইনে তথ্য, প্রত্যয়নপত্র ও প্রবেশপত্র যাচাই
- অভিভাবকদের সাথে নিয়মিত যোগাযোগ
TXT;
const WEB_SCHEMA_VER = '2026121904';
function web_now() { return date('Y-m-d H:i:s'); }
function e($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }
function bn($s) { return strtr((string)$s, ['0'=>'০','1'=>'১','2'=>'২','3'=>'৩','4'=>'৪','5'=>'৫','6'=>'৬','7'=>'৭','8'=>'৮','9'=>'৯']); }
function bn_date($d) {
    $t = strtotime((string)$d); if (!$t) return '';
    $m = ['জানুয়ারি','ফেব্রুয়ারি','মার্চ','এপ্রিল','মে','জুন','জুলাই','আগস্ট','সেপ্টেম্বর','অক্টোবর','নভেম্বর','ডিসেম্বর'];
    return bn(date('j', $t)) . ' ' . $m[(int)date('n', $t) - 1] . ' ' . bn(date('Y', $t));
}
function paras($s) {   // plain text -> HTML: blank line = paragraph, "## " = heading, "- " lines = list (no HTML from the editor is ever printed)
    $out = '';
    foreach (preg_split("/\R{2,}/u", trim((string)$s)) as $p) {
        $p = trim($p); if ($p === '') continue;
        $lines = preg_split("/\R/u", $p); $buf = []; $list = [];
        $flush = function () use (&$buf, &$list, &$out) {
            if ($buf) { $out .= '<p>' . implode('<br>', array_map('e', $buf)) . '</p>'; $buf = []; }
            if ($list) { $out .= '<ul class="ticks">' . implode('', array_map(fn($x) => '<li>' . e($x) . '</li>', $list)) . '</ul>'; $list = []; }
        };
        foreach ($lines as $l) {
            $l = trim($l);
            if (strpos($l, '## ') === 0) { $flush(); $out .= '<h3 class="sub">' . e(substr($l, 3)) . '</h3>'; }
            elseif (preg_match('/^[-•]\s+(.*)$/u', $l, $m)) { if ($buf) { $t = $list; $list = []; $flush(); $list = $t; } $list[] = $m[1]; }
            else { if ($list) { $t = $buf; $buf = []; $flush(); $buf = $t; } $buf[] = $l; }
        }
        $flush();
    }
    return $out;
}
/* text for short previews: drops the "## " and "- " marks */
function plain($s) { return trim(preg_replace(['/^##\s+.*$/mu', '/^[-•]\s+/mu', '/\s+/u'], ['', '', ' '], (string)$s)); }
function client_ip() { return substr((string)($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45); }

function web_db() {
    static $ok = false;
    $pdo = db();
    if (!$ok) {
        $ok = true;
        $v = false;
        try { $v = $pdo->query("SELECT v FROM web_settings WHERE k='schema_ver'")->fetchColumn(); } catch (Throwable $e) { }
        if ($v !== WEB_SCHEMA_VER) web_ensure_schema($pdo);
    }
    return $pdo;
}
function web_ensure_schema($pdo) {
    $mysql = cfg()['driver'] === 'mysql';
    $pk = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $txt = $mysql ? 'VARCHAR(255)' : 'TEXT';
    $big = $mysql ? 'MEDIUMTEXT' : 'TEXT';
    $tail = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    $pdo->exec("CREATE TABLE IF NOT EXISTS web_settings (k VARCHAR(64) PRIMARY KEY, v $big)$tail");
    $pdo->exec("CREATE TABLE IF NOT EXISTS web_users (id $pk, username VARCHAR(64) UNIQUE, pass $txt, name $txt, active INT DEFAULT 1, must_change INT DEFAULT 0, last_login $txt, created_at $txt)$tail");
    $pdo->exec("CREATE TABLE IF NOT EXISTS web_notices (id $pk, title $txt, body $big, file $txt, file_name $txt, notice_date $txt, pinned INT DEFAULT 0, published INT DEFAULT 1, created_by $txt, created_at $txt, updated_at $txt)$tail");
    $pdo->exec("CREATE TABLE IF NOT EXISTS web_gallery (id $pk, album $txt, title $txt, file $txt, sort INT DEFAULT 0, created_at $txt)$tail");
    $pdo->exec("CREATE TABLE IF NOT EXISTS web_slides (id $pk, title $txt, subtitle $txt, file $txt, sort INT DEFAULT 0, active INT DEFAULT 1, created_at $txt)$tail");
    $pdo->exec("CREATE TABLE IF NOT EXISTS web_pages (slug VARCHAR(32) PRIMARY KEY, title $txt, body $big, photo $txt, updated_at $txt)$tail");
    // every lookup on the verification page and every login attempt (also used to limit tries per minute)
    $pdo->exec("CREATE TABLE IF NOT EXISTS web_log (id $pk, kind VARCHAR(16), ip VARCHAR(45), q $txt, ok INT DEFAULT 0, at $txt)$tail");
    try { $pdo->exec('CREATE INDEX web_log_ip ON web_log (ip, at)'); } catch (Throwable $e) { }
    // columns the website needs in the app's tables (the app adds them too)
    try {
        $have = $mysql ? array_column($pdo->query('SHOW COLUMNS FROM certificates')->fetchAll(), 'Field') : array_column($pdo->query('PRAGMA table_info(certificates)')->fetchAll(), 'name');
        if (!in_array('verify_code', $have, true)) $pdo->exec("ALTER TABLE certificates ADD COLUMN verify_code $txt");
    } catch (Throwable $e) { }
    try {
        $have = $mysql ? array_column($pdo->query('SHOW COLUMNS FROM teachers')->fetchAll(), 'Field') : array_column($pdo->query('PRAGMA table_info(teachers)')->fetchAll(), 'name');
        if ($have && !in_array('web_show', $have, true)) $pdo->exec("ALTER TABLE teachers ADD COLUMN web_show $txt");
    } catch (Throwable $e) { }
    // first website admin (password must be changed at first login)
    if (!(int)$pdo->query('SELECT COUNT(*) FROM web_users')->fetchColumn()) {
        $pdo->prepare('INSERT INTO web_users (username, pass, name, active, must_change, created_at) VALUES (?,?,?,1,1,?)')
            ->execute(['webadmin', password_hash('cmam@2027', PASSWORD_DEFAULT), 'ওয়েবসাইট অ্যাডমিন', web_now()]);
    }
    $pages = [
        'about' => ['প্রতিষ্ঠান পরিচিতি', "চৌমুহনী মাহমুদিয়া আলিম মাদ্রাসা ভোলা জেলার চরফ্যাশন উপজেলার একটি ঐতিহ্যবাহী দ্বীনি শিক্ষা প্রতিষ্ঠান। ১৯৭৫ সালে প্রতিষ্ঠার পর থেকে প্রতিষ্ঠানটি আধুনিক ও দ্বীনি শিক্ষার সমন্বয়ে শিক্ষার্থীদের গড়ে তুলছে।\n\nএই লেখাটি ওয়েবসাইট অ্যাডমিন থেকে বদলানো যাবে।"],
        'principal' => ['অধ্যক্ষের বাণী', PRINCIPAL_BANI],
        'history' => ['ইতিহাস', 'এখানে প্রতিষ্ঠানের ইতিহাস লিখুন।'],
        'admission' => ['ভর্তি তথ্য', 'ভর্তি সংক্রান্ত তথ্য এখানে লিখুন।'],
    ];
    foreach ($pages as $slug => $p) {
        $c = $pdo->prepare('SELECT COUNT(*) FROM web_pages WHERE slug=?'); $c->execute([$slug]);
        if (!$c->fetchColumn()) $pdo->prepare('INSERT INTO web_pages (slug, title, body, photo, updated_at) VALUES (?,?,?,?,?)')->execute([$slug, $p[0], $p[1], '', web_now()]);
    }
    // 2026121902: principal's message supplied by the person (only replaces the first placeholder text)
    $pdo->prepare("UPDATE web_pages SET body=?, updated_at=? WHERE slug='principal' AND body LIKE ?")->execute([PRINCIPAL_BANI, web_now(), '%এই লেখাটি ওয়েবসাইট অ্যাডমিন থেকে বদলানো যাবে%']);
    $d = $pdo->query("SELECT v FROM web_settings WHERE k='pr_des'")->fetchColumn();
    if ($d === false || $d === '') { $pdo->prepare("DELETE FROM web_settings WHERE k='pr_des'")->execute(); $pdo->prepare("INSERT INTO web_settings (k, v) VALUES ('pr_des', 'অধ্যক্ষ')")->execute(); }
    // 2026121903: one-time fix asked by the person: head of the institution is অধ্যক্ষ, correct name
    try {
        $pdo->prepare("UPDATE teachers SET designation='অধ্যক্ষ', name_bn='আবুল খায়ের মোঃ মফিজুল ইসলাম' WHERE designation='সুপার' AND name_bn LIKE ?")->execute(['%মফিজুল ইসলাম%']);
    } catch (Throwable $e) { }
    // 2026121904: institution introduction (only replaces the first placeholder text)
    $pdo->prepare("UPDATE web_pages SET body=?, updated_at=? WHERE slug='about' AND body LIKE ?")->execute([ABOUT_TEXT, web_now(), '%এই লেখাটি ওয়েবসাইট অ্যাডমিন থেকে বদলানো যাবে%']);
    wset('schema_ver', WEB_SCHEMA_VER, $pdo);
}
function wget($k, $default = null) {
    $st = web_db()->prepare('SELECT v FROM web_settings WHERE k=?'); $st->execute([$k]);
    $v = $st->fetchColumn();
    return $v === false ? $default : $v;
}
function wset($k, $v, $pdo = null) {
    $pdo = $pdo ?: web_db();
    $pdo->prepare('DELETE FROM web_settings WHERE k=?')->execute([$k]);
    $pdo->prepare('INSERT INTO web_settings (k, v) VALUES (?,?)')->execute([$k, (string)$v]);
}
/* site texts: website admin value, else the app's card/pad settings */
const SITE_FIELDS = [
    'site_name' => 'প্রতিষ্ঠানের নাম', 'site_name_en' => 'Name (English)', 'tagline' => 'স্লোগান', 'estd' => 'স্থাপিত',
    'eiin' => 'EIIN', 'code' => 'মাদ্রাসা কোড', 'board' => 'শিক্ষা বোর্ড', 'level' => 'স্তর', 'address' => 'ঠিকানা', 'phone' => 'মোবাইল', 'email' => 'ইমেইল',
    'facebook' => 'ফেসবুক পেজের লিংক', 'map' => 'গুগল ম্যাপ এমবেড লিংক (https://www.google.com/maps/embed?...)',
    'ticker' => 'চলমান লেখা (খালি থাকলে নতুন নোটিশের শিরোনাম চলবে)', 'footer' => 'ফুটারের লেখা',
];
function site() {
    static $s = null;
    if ($s !== null) return $s;
    $c = card_settings();
    $d = [
        'site_name' => trim(($c['name1'] ?? '') . ' ' . ($c['name2'] ?? '')), 'site_name_en' => $c['pad_name_en'] ?? '',
        'tagline' => $c['slogan'] ?? '', 'estd' => $c['pad_estd'] ?? '', 'eiin' => '101380', 'code' => '১৬৯১২', 'board' => 'বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ড', 'level' => 'ইবতেদায়ী, দাখিল ও আলিম',
        'address' => $c['address'] ?? '', 'phone' => $c['phone'] ?? '', 'email' => $c['email'] ?? '',
        'facebook' => '', 'map' => '', 'ticker' => '', 'footer' => '',
    ];
    $s = [];
    foreach (SITE_FIELDS as $k => $label) { $v = wget('site_' . $k); $s[$k] = ($v === null || $v === '') ? $d[$k] : $v; }
    $s['principal'] = $c['principal'] ?? 'অধ্যক্ষ';
    $s['has_logo'] = !empty($c['logo']);
    return $s;
}
function web_page($slug) {
    $st = web_db()->prepare('SELECT * FROM web_pages WHERE slug=?'); $st->execute([$slug]);
    return $st->fetch() ?: ['slug' => $slug, 'title' => '', 'body' => '', 'photo' => ''];
}
/* tries in the last minute from this address; used to stop guessing */
function too_many($kind, $limit) {
    $st = web_db()->prepare('SELECT COUNT(*) FROM web_log WHERE kind=? AND ip=? AND at>=?');
    $st->execute([$kind, client_ip(), date('Y-m-d H:i:s', time() - 60)]);
    return (int)$st->fetchColumn() >= $limit;
}
function web_log($kind, $q, $ok) {
    web_db()->prepare('INSERT INTO web_log (kind, ip, q, ok, at) VALUES (?,?,?,?,?)')->execute([$kind, client_ip(), mb_substr((string)$q, 0, 200), $ok ? 1 : 0, web_now()]);
}
/* signed, short-lived link to a student's photo (shown only after a correct ID + birth date) */
function web_secret() {
    $k = wget('secret');
    if (!$k) { $k = bin2hex(random_bytes(24)); wset('secret', $k); }
    return $k;
}
function photo_link($kind, $id) {
    if ($kind === 't') return wbase() . 'img.php?t=' . (int)$id;
    $exp = time() + 1800;
    return wbase() . 'img.php?s=' . (int)$id . '&e=' . $exp . '&k=' . substr(hash_hmac('sha256', "s$id|$exp", web_secret()), 0, 24);
}
/* birth date written in any of the usual ways -> Y-m-d */
function norm_date($s) {
    $s = en_digits(trim((string)$s));
    if (!preg_match_all('/\d+/', $s, $m) || count($m[0]) < 3) return '';
    [$a, $b, $c] = array_map('intval', array_slice($m[0], 0, 3));
    if (strlen($m[0][0]) === 4) { $y = $a; $mo = $b; $d = $c; } else { $d = $a; $mo = $b; $y = $c; }
    if ($y < 100) $y += $y > 50 ? 1900 : 2000;
    return checkdate($mo, $d, $y) ? sprintf('%04d-%02d-%02d', $y, $mo, $d) : '';
}
/* URL path of the website folder (also right when called from admin/) */
function wbase() {
    $d = str_replace('\\', '/', dirname($_SERVER['SCRIPT_NAME'] ?? '/'));
    if (substr($d, -6) === '/admin') $d = substr($d, 0, -6);
    return rtrim($d, '/') . '/';
}
function upload_url($f) { return wbase() . 'uploads/' . str_replace('%2F', '/', rawurlencode((string)$f)); }
/* small copy made at upload (t_<name>); falls back to the picture itself */
function thumb_url($f) {
    $t = dirname((string)$f) . '/t_' . basename((string)$f);
    return is_file(WEB_DIR . '/uploads/' . $t) ? upload_url($t) : upload_url($f);
}
