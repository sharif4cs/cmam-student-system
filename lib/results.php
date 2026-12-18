<?php
/* Exam marks, grades and marksheets. */
require_once __DIR__ . '/promotion.php';

function ensure_results_schema() {
    if (schema_ok()) return;
    static $done = false;
    if ($done) return; $done = true;
    $mysql = cfg()['driver'] === 'mysql';
    $pk = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $txt = $mysql ? 'VARCHAR(191)' : 'TEXT';
    $tail = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    db()->exec("CREATE TABLE IF NOT EXISTS marks (id $pk, exam $txt, session $txt, student_db_id INT, subject $txt, marks VARCHAR(10), updated_at VARCHAR(20), username VARCHAR(64))$tail");
    try { db()->exec($mysql ? 'CREATE UNIQUE INDEX marks_u ON marks (exam(60), session(20), student_db_id, subject(80))' : 'CREATE UNIQUE INDEX marks_u ON marks (exam, session, student_db_id, subject)'); } catch (Throwable $e) { }
}
function marks_get($exam, $session, $class) {
    ensure_results_schema();
    $st = db()->prepare('SELECT m.student_db_id, m.subject, m.marks FROM marks m JOIN students s ON s.id=m.student_db_id WHERE m.exam=? AND m.session=? AND (?=\'\' OR s.class=?)');
    $st->execute([$exam, $session, $class, $class]);
    $out = [];
    foreach ($st->fetchAll() as $r) $out[$r['student_db_id']][$r['subject']] = $r['marks'];
    return $out;
}
function marks_save($exam, $session, $rows) {
    ensure_results_schema();
    if (trim($exam) === '' || trim($session) === '') throw new RuntimeException('পরীক্ষা ও শিক্ষাবর্ষ বাছাই করুন');
    $pdo = db();
    $pdo->beginTransaction();
    $del = $pdo->prepare('DELETE FROM marks WHERE exam=? AND session=? AND student_db_id=? AND subject=?');
    $ins = $pdo->prepare('INSERT INTO marks (exam, session, student_db_id, subject, marks, updated_at, username) VALUES (?,?,?,?,?,?,?)');
    $n = 0;
    foreach ($rows as $r) {
        $sid = (int)($r['student_db_id'] ?? 0); $sub = trim((string)($r['subject'] ?? ''));
        if (!$sid || $sub === '') continue;
        $m = strtoupper(trim(strtr((string)($r['marks'] ?? ''), ['০'=>'0','১'=>'1','২'=>'2','৩'=>'3','৪'=>'4','৫'=>'5','৬'=>'6','৭'=>'7','৮'=>'8','৯'=>'9'])));
        if ($m !== '' && $m !== 'AB' && !is_numeric($m)) throw new RuntimeException('নম্বর ঠিক নয়: ' . $r['marks']);
        $del->execute([$exam, $session, $sid, $sub]);
        if ($m !== '') { $ins->execute([$exam, $session, $sid, $sub, $m, now(), $_SESSION['uname'] ?? '']); }
        $n++;
    }
    $pdo->commit();
    if ($n) log_action('marks', $exam . ' ' . $session, $n . 'টি নম্বর সেভ');
    return $n;
}
