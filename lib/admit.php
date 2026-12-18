<?php
// Exam routine + admit card settings. Kept in one setting 'exam_cfg':
// { routines: { "<exam>": { "<class>": [ {subject, code, date, start, end}, ... ] } }, rules_bn, rules_en, year }
function exam_cfg() {
    $c = setting_get('exam_cfg', []);
    if (!is_array($c)) $c = [];
    $c += [
        'routines' => [],
        'rules_bn' => "পরীক্ষা শুরুর ১৫ মিনিট আগে আসন গ্রহণ করতে হবে।\nপ্রবেশপত্র ছাড়া পরীক্ষার হলে প্রবেশ করা যাবে না।\nপরীক্ষার হলে মোবাইল ফোন, নোট বা কোনো কাগজ আনা নিষেধ।\nপ্রবেশপত্রটি পরীক্ষা শেষ হওয়া পর্যন্ত যত্ন করে রাখতে হবে।",
        'rules_en' => "Take your seat 15 minutes before the exam starts.\nNo entry to the exam hall without this admit card.\nMobile phones, notes or any papers are not allowed in the hall.\nKeep this admit card safe until the exams are over.",
        'year' => exam_default_year(),
    ];
    if (!is_array($c['routines'])) $c['routines'] = [];
    return $c;
}
function exam_default_year() {
    $ds = strtr((string)(card_settings()['default_session'] ?? ''), ['০'=>'0','১'=>'1','২'=>'2','৩'=>'3','৪'=>'4','৫'=>'5','৬'=>'6','৭'=>'7','৮'=>'8','৯'=>'9']);
    return preg_match('/(\d{4})/', $ds, $m) ? $m[1] : date('Y');
}
function exam_valid_time($t) { return $t === '' || preg_match('/^\d{2}:\d{2}$/', $t); }
function routine_save($exam, $classes, $rows) {
    $exam = trim((string)$exam);
    if ($exam === '') throw new RuntimeException('পরীক্ষা বাছাই করুন');
    if (!is_array($classes) || !$classes) throw new RuntimeException('শ্রেণি বাছাই করুন');
    $clean = [];
    foreach ((array)$rows as $r) {
        $sub = trim((string)($r['subject'] ?? ''));
        if ($sub === '') continue;
        $d = trim((string)($r['date'] ?? ''));
        if ($d !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $d)) throw new RuntimeException('তারিখ ঠিক নয়: ' . $sub);
        $s = trim((string)($r['start'] ?? '')); $e = trim((string)($r['end'] ?? ''));
        if (!exam_valid_time($s) || !exam_valid_time($e)) throw new RuntimeException('সময় ঠিক নয়: ' . $sub);
        $clean[] = ['subject' => $sub, 'code' => trim((string)($r['code'] ?? '')), 'date' => $d, 'start' => $s, 'end' => $e];
    }
    $c = exam_cfg();
    foreach ($classes as $cl) { $cl = trim((string)$cl); if ($cl !== '') $c['routines'][$exam][$cl] = $clean; }
    setting_set('exam_cfg', $c);
    log_action('routine', $exam, implode(', ', $classes) . ': ' . count($clean) . ' বিষয়');
    return $c;
}
function exam_cfg_save($in) {
    $c = exam_cfg();
    foreach (['rules_bn', 'rules_en', 'year'] as $k) if (array_key_exists($k, $in)) $c[$k] = trim((string)$in[$k]);
    setting_set('exam_cfg', $c);
    return $c;
}
