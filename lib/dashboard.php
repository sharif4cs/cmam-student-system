<?php
// Dashboard numbers that the browser does not already have (student numbers are counted in the browser).
function dash_stats() {
    $pdo = db();
    $today = date('Y-m-d');
    $one = function ($sql, $args = []) use ($pdo) { $st = $pdo->prepare($sql); $st->execute($args); return (int)$st->fetchColumn(); };
    $out = ['today' => $today, 'now' => date('Y-m-d H:i:s')];
    // attendance: today and the last 7 days (present rows only; absent = no row)
    $days = [];
    try {
        ensure_attendance_schema();
        for ($i = 6; $i >= 0; $i--) { $d = date('Y-m-d', strtotime("-$i day")); $days[] = ['day' => $d, 'present' => $one("SELECT COUNT(*) FROM attendance WHERE day=? AND status='P'", [$d])]; }
    } catch (Throwable $e) { }
    $out['attendance'] = $days;
    // certificates
    $out['cert_total'] = $one('SELECT COUNT(*) FROM certificates');
    $out['cert_month'] = $one('SELECT COUNT(*) FROM certificates WHERE issued_at LIKE ?', [date('Y-m') . '%']);
    $out['cert_recent'] = $pdo->query('SELECT id, memo, kind, name_bn, class, issued_at FROM certificates ORDER BY id DESC LIMIT 4')->fetchAll();
    // teachers
    try { $out['teachers'] = $one('SELECT COUNT(*) FROM teachers'); } catch (Throwable $e) { $out['teachers'] = 0; }
    // backup and recent work
    $b = function_exists('backup_list') ? backup_list() : [];
    $out['last_backup'] = $b ? $b[0]['at'] : '';
    try { $out['logs'] = $pdo->query('SELECT at, username, action, target FROM logs ORDER BY id DESC LIMIT 6')->fetchAll(); } catch (Throwable $e) { $out['logs'] = []; }
    try { $out['dup_pairs'] = dup_count_cached(); } catch (Throwable $e) { $out['dup_pairs'] = 0; }
    $out['default_password'] = function_exists('any_default_password') && is_admin() && any_default_password();
    return $out;
}

// one-time: subject list per class (৭ম, ৮ম; ৯ম-১০ম later from the person) from the board registration cards (all cards list the same 13 subjects)
function dash_migrate() {
    if (!setting_get('memo_cmam_v1')) {   // person 2026-12-18: every certificate memo = CMAM/Year/Serial
        $cur = card_settings();
        $cur['cert_memo_tpl'] = 'CMAM/{year}/{n}'; $cur['cert_memo_tpl_en'] = 'CMAM/{year}/{n}';
        setting_set('card', $cur); setting_set('memo_cmam_v1', '1');
    }
    if (setting_get('subjects_reg_v1')) return;
    $subs = 'Quran Mazid and Tazbid (101)=100, Aqaid & Fiqh (133)=100, Arabic-I (103)=100, Arabic-II (104)=100, Bangla-I (134)=100, Bangla-II (135)=100, '
          . 'English-I (136)=100, English-II (137)=100, Mathematics (108)=100, Science (117)=100, Bangladesh & Global Studies (143)=100, ICT (140)=100, Agriculture Studies (113)=100';
    $cur = card_settings();
    $keep = [];
    foreach (preg_split('/\r?\n/', (string)($cur['subjects'] ?? '')) as $l) {
        $k = trim(explode(':', $l, 2)[0]);
        if (!in_array($k, ['৭ম', '৮ম'], true) && trim($l) !== '') $keep[] = $l;
    }
    foreach (['৭ম', '৮ম'] as $c) $keep[] = $c . ': ' . $subs;
    $cur['subjects'] = implode("\n", $keep);
    setting_set('card', $cur);
    setting_set('subjects_reg_v1', '1');
}
