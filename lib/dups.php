<?php
/* Possible duplicate students (same person entered twice, e.g. own list + board registration card).
   Nothing is merged automatically: the person reviews each pair and merges or keeps both. */
require_once __DIR__ . '/registration.php';

function dup_chars($s) { return preg_split('//u', $s, -1, PREG_SPLIT_NO_EMPTY); }
function dup_core($s) {
    $s = preg_replace('/[?？.,:;ঃ\-\(\)\'"]/u', ' ', (string)$s);
    static $stop = ['মোঃ','মো','মোহাম্মদ','মুহাম্মদ','মোহাম্মাদ','মুহাম্মাদ','মোছা','মোসা','মোসাম্মৎ','মোছাম্মৎ','মোসাম্মত','মোছাম্মত','মিস','মিসেস','শ্রী','শ্রীমতি','মৃত','মরহুম','আলহাজ্ব','হাফেজ','মাওলানা','মাওঃ','মৌলভী','বেগম','খাতুন','আক্তার','আখতার','বিবি'];
    $w = array_filter(preg_split('/\s+/u', trim($s)), function ($x) use ($stop) { return $x !== '' && !in_array($x, $stop, true); });
    return strtr(implode('', $w), ['ী' => 'ি', 'ূ' => 'ু', 'ণ' => 'ন', 'ষ' => 'শ', 'স' => 'শ', 'য়' => 'য', 'ড়' => 'র', 'ৎ' => 'ত', 'ঁ' => '', '্' => '', 'জ' => 'য', 'ছ' => 'চ']);
}
/* 0..1, or -1 when one side is empty */
/* name -> one byte per letter (so the built-in levenshtein can be used), cached */
function dup_key($s) {
    static $cache = [], $map = [];
    $s = (string)$s;
    if (isset($cache[$s])) return $cache[$s];
    $out = '';
    foreach (dup_chars(dup_core($s)) as $ch) {
        if (!isset($map[$ch])) $map[$ch] = chr(1 + count($map) % 250);
        $out .= $map[$ch];
    }
    return $cache[$s] = substr($out, 0, 250);
}
function dup_sim($a, $b) {
    $a = dup_key($a); $b = dup_key($b);
    if ($a === '' || $b === '') return -1;
    if ($a === $b) return 1;
    $n = strlen($a); $m = strlen($b);
    if (min($n, $m) / max($n, $m) < 0.4) return 0;   // lengths too different to be the same name
    return 1 - levenshtein($a, $b) / max($n, $m);
}
function dup_ignored() { return array_filter(explode(',', (string)setting_get('dup_ignore', ''))); }

function dup_list() {
    $all = db()->query('SELECT * FROM students')->fetchAll();
    $ign = array_flip(dup_ignored());
    $reg = []; $own = [];
    foreach ($all as $s) { if (trim((string)$s['reg_no']) !== '') $reg[] = $s; else $own[] = $s; }
    $out = [];
    foreach ($reg as $n) {
        $c = [];
        foreach ($own as $o) {
            $sn = dup_sim($n['name_bn'], $o['name_bn']); if ($sn < 0.6) continue;
            $sf = dup_sim($n['father'], $o['father']);
            $sm = dup_sim($n['mother'], $o['mother']);
            $hits = ($sn >= 0.85 ? 1 : 0) + ($sf >= 0.85 ? 1 : 0) + ($sm >= 0.85 ? 1 : 0);
            if (!($sf >= 0.6 || ($sf < 0 && $sn >= 0.85 && $sm >= 0.7))) continue;
            if ($sm >= 0 && $sm < 0.4) continue;
            if (isset($ign[$o['id'] . '-' . $n['id']])) continue;
            $score = $sn * 0.45 + max($sf, 0) * 0.4 + ($sm >= 0 ? $sm * 0.15 : 0.08);
            $c[] = ['own' => $o, 'score' => round($score, 3), 'name' => round($sn, 2), 'father' => round($sf, 2), 'mother' => round($sm, 2),
                'level' => ($sn >= 0.85 && $sf >= 0.85 && ($sm < 0 || $sm >= 0.85)) ? 'full' : 'partial', 'hits' => $hits];
        }
        if (!$c) continue;
        usort($c, function ($a, $b) { return $b['score'] <=> $a['score']; });
        foreach (array_slice($c, 0, 2) as $k) $out[] = $k + ['reg' => $n];
    }
    // two students with the very same registration number are always shown first
    $byReg = [];
    foreach ($reg as $n) $byReg[trim(en_digits($n['reg_no']))][] = $n;
    foreach ($byReg as $rows) {
        if (count($rows) < 2) continue;
        usort($rows, function ($a, $b) { return $a['id'] <=> $b['id']; });
        for ($i = 1; $i < count($rows); $i++) {
            $o = $rows[0]; $n = $rows[$i];
            if (isset($ign[$o['id'] . '-' . $n['id']])) continue;
            $out[] = ['own' => $o, 'reg' => $n, 'score' => 1.0, 'name' => round(max(dup_sim($n['name_bn'], $o['name_bn']), 0), 2), 'father' => round(max(dup_sim($n['father'], $o['father']), 0), 2),
                'mother' => round(max(dup_sim($n['mother'], $o['mother']), 0), 2), 'level' => 'full', 'hits' => 3, 'same_reg' => true];
        }
    }
    usort($out, function ($a, $b) { return $b['score'] <=> $a['score']; });
    // a student already in a full match is not shown again in a weaker pair
    $fo = []; $fr = [];
    foreach ($out as $x) if ($x['level'] === 'full') { $fo[$x['own']['id']] = 1; $fr[$x['reg']['id']] = 1; }
    return array_values(array_filter($out, function ($x) use ($fo, $fr) {
        if ($x['level'] === 'full') return true;
        return $x['score'] >= 0.7 && !isset($fo[$x['own']['id']]) && !isset($fr[$x['reg']['id']]);
    }));
}

/* keep = the person's own student (keeps ID, class, photo unless use_reg_photo); drop = the duplicate (goes to trash) */
function dup_merge($keepId, $dropId, $useRegPhoto = false) {
    $k = get_student((int)$keepId); $d = get_student((int)$dropId);
    if (!$k || !$d || $k['id'] == $d['id']) throw new RuntimeException('শিক্ষার্থী পাওয়া যায়নি');
    backup_safety();
    $u = ['id' => $k['id']];
    foreach (['reg_no', 'board_id', 'birth_reg', 'name_en', 'father_en', 'mother_en', 'reg_session', 'reg_photo', 'dob', 'gender'] as $f)
        if (trim((string)($d[$f] ?? '')) !== '') $u[$f] = $d[$f];
    if (trim((string)$d['roll']) !== '' && trim((string)$k['roll']) === '') $u['roll'] = $d['roll'];
    // Bangla names: keep the person's unless empty or uncertain ("?")
    foreach (['name_bn' => 'name_bn', 'father' => 'father', 'mother' => 'mother'] as $f)
        if ((trim((string)$k[$f]) === '' || has_q($k[$f])) && trim((string)$d[$f]) !== '') $u[$f] = $d[$f];
    foreach (['class', 'section', 'session', 'village', 'ward', 'post_office', 'upazila', 'district', 'mobile', 'village_en'] as $f)
        if (trim((string)($k[$f] ?? '')) === '' && trim((string)($d[$f] ?? '')) !== '') $u[$f] = $d[$f];
    if ((empty($k['photo']) || $useRegPhoto) && !empty($d['photo'])) { $u['photo'] = $d['photo']; $u['photo_pos'] = ''; }
    $rm = trim(preg_replace('/(বোর্ড রেজিস্ট্রেশন কার্ড থেকে যোগ|রেজিস্ট্রেশন মিল অনিশ্চিত, যাচাই করুন|সম্ভবত একই শিক্ষার্থী:[^;।\n]*)/u', '', (string)$k['remarks']));
    $u['remarks'] = trim($rm . ' রেজি. কার্ডের সাথে মার্জ (' . $d['student_id'] . ')');
    trash_student($d);                 // frees the reg no before it is copied; restorable from trash
    upsert_student($u);
    db()->prepare("UPDATE reg_pending SET student_db_id=?, status='matched' WHERE student_db_id=?")->execute([$k['id'], $d['id']]);
    log_action('merge', student_label(get_student($k['id'])), 'ডুপ্লিকেট মার্জ: ' . student_label($d));
    return get_student($k['id']);
}
/* number of pairs for the dashboard; recounted only when the student list changes */
function dup_count_cached() {
    $r = db()->query('SELECT COUNT(*) c, MAX(id) m, MAX(updated_at) u FROM students')->fetch();
    $sig = $r['c'] . '-' . $r['m'] . '-' . $r['u'] . '-' . md5((string)setting_get('dup_ignore', ''));
    $c = setting_get('dup_cache', []);
    if (is_array($c) && ($c['sig'] ?? '') === $sig) return (int)$c['n'];
    $n = count(dup_list());
    setting_set('dup_cache', ['sig' => $sig, 'n' => $n]);
    return $n;
}
function dup_ignore($keepId, $dropId) {
    $l = dup_ignored(); $l[] = (int)$keepId . '-' . (int)$dropId;
    setting_set('dup_ignore', implode(',', array_unique($l)));
}
