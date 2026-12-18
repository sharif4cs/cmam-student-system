<?php
/* SMS to guardians through any HTTP SMS gateway (URL template set in System → SMS). */
require_once __DIR__ . '/teachers.php';

function ensure_sms_schema() {
    if (schema_ok()) return;
    static $done = false;
    if ($done) return; $done = true;
    $mysql = cfg()['driver'] === 'mysql';
    $pk = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $txt = $mysql ? 'VARCHAR(255)' : 'TEXT';
    $big = $mysql ? 'TEXT' : 'TEXT';
    $tail = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    db()->exec("CREATE TABLE IF NOT EXISTS sms_log (id $pk, at $txt, number $txt, name $txt, message $big, status $txt, response $big, username $txt)$tail");
}
function sms_number($n) {
    $n = preg_replace('/\D/', '', strtr((string)$n, ['০'=>'0','১'=>'1','২'=>'2','৩'=>'3','৪'=>'4','৫'=>'5','৬'=>'6','৭'=>'7','৮'=>'8','৯'=>'9']));
    if (strlen($n) === 11 && $n[0] === '0') $n = '88' . $n;
    if (strlen($n) === 10 && $n[0] === '1') $n = '880' . $n;
    return preg_match('/^8801[3-9]\d{8}$/', $n) ? $n : '';
}
function sms_http($url) {
    if (function_exists('curl_init')) {
        $c = curl_init($url);
        curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 20, CURLOPT_FOLLOWLOCATION => true]);
        $r = curl_exec($c); $err = curl_error($c); $code = curl_getinfo($c, CURLINFO_HTTP_CODE); curl_close($c);
        if ($r === false) return [false, 'curl: ' . $err];
        return [$code >= 200 && $code < 300, mb_substr((string)$r, 0, 500)];
    }
    $r = @file_get_contents($url, false, stream_context_create(['http' => ['timeout' => 20]]));
    return [$r !== false, $r === false ? 'connection failed' : mb_substr($r, 0, 500)];
}
/* $items: [{number, name, message}] */
function sms_send_many($items) {
    ensure_sms_schema();
    $cfg = card_settings();
    $tpl = trim((string)($cfg['sms_url'] ?? ''));
    $test = empty($tpl);
    $ok = 0; $fail = 0; $out = [];
    foreach ($items as $it) {
        $num = sms_number($it['number'] ?? '');
        $msg = trim((string)($it['message'] ?? ''));
        if (!$num || $msg === '') { $fail++; $status = 'invalid'; $resp = 'নম্বর ঠিক নয়'; }
        elseif ($test) { $fail++; $status = 'test'; $resp = 'গেটওয়ে সেট করা নেই, পাঠানো হয়নি (টেস্ট)'; }
        else {
            $url = strtr($tpl, ['{number}' => rawurlencode($num), '{message}' => rawurlencode($msg)]);
            [$good, $resp] = sms_http($url);
            $status = $good ? 'sent' : 'failed'; $good ? $ok++ : $fail++;
        }
        db()->prepare('INSERT INTO sms_log (at, number, name, message, status, response, username) VALUES (?,?,?,?,?,?,?)')
            ->execute([now(), $num ?: ($it['number'] ?? ''), $it['name'] ?? '', $msg, $status, $resp, $_SESSION['uname'] ?? '']);
    }
    log_action('sms', '', count($items) . 'টি SMS' . ($test ? ' (টেস্ট মোড)' : '') . ": $ok সফল, $fail ব্যর্থ");
    return ['ok' => $ok, 'fail' => $fail, 'test' => $test, 'note' => $test ? 'SMS গেটওয়ে সেট করা নেই, কোনো SMS পাঠানো হয়নি।' : ''];
}
function sms_log_list($limit = 300) {
    ensure_sms_schema();
    $limit = max(1, min(2000, (int)$limit));
    return db()->query("SELECT * FROM sms_log ORDER BY id DESC LIMIT $limit")->fetchAll();
}
