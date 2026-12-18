<?php
/* Attendance: one row per student per day when present (absent = no row). */
require_once __DIR__ . '/system.php';

function ensure_attendance_schema() {
    if (schema_ok()) return;
    static $done = false;
    if ($done) return; $done = true;
    $mysql = cfg()['driver'] === 'mysql';
    $pk = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $txt = $mysql ? 'VARCHAR(255)' : 'TEXT';
    $tail = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    db()->exec("CREATE TABLE IF NOT EXISTS attendance (id $pk, day VARCHAR(10), student_db_id INT, status VARCHAR(2), at_time VARCHAR(8), method VARCHAR(10), username $txt)$tail");
    try { db()->exec('CREATE UNIQUE INDEX att_day_student ON attendance (day, student_db_id)'); } catch (Throwable $e) { }
}
function att_valid_day($d) {
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$d)) throw new RuntimeException('তারিখ ঠিক নয়');
    return $d;
}
function att_day($day) {
    ensure_attendance_schema();
    $st = db()->prepare('SELECT student_db_id, status, at_time, method, username FROM attendance WHERE day=?');
    $st->execute([att_valid_day($day)]);
    return $st->fetchAll();
}
/* mark one student; $code may be a student ID (from the barcode) or a database id */
function att_mark($day, $code, $present, $method = 'manual') {
    ensure_attendance_schema();
    att_valid_day($day);
    $code = trim(strtr((string)$code, ['০'=>'0','১'=>'1','২'=>'2','৩'=>'3','৪'=>'4','৫'=>'5','৬'=>'6','৭'=>'7','৮'=>'8','৯'=>'9']));
    if ($method === 'scan') { $st = db()->prepare('SELECT * FROM students WHERE student_id=?'); $st->execute([$code]); }
    else { $st = db()->prepare('SELECT * FROM students WHERE id=?'); $st->execute([(int)$code]); }
    $s = $st->fetch();
    if (!$s) throw new RuntimeException('এই আইডির কোনো শিক্ষার্থী পাওয়া যায়নি: ' . $code);
    $ex = db()->prepare('SELECT at_time FROM attendance WHERE day=? AND student_db_id=?'); $ex->execute([$day, $s['id']]);
    $had = $ex->fetchColumn();
    if ($present) {
        if ($had === false) db()->prepare('INSERT INTO attendance (day, student_db_id, status, at_time, method, username) VALUES (?,?,?,?,?,?)')
            ->execute([$day, $s['id'], 'P', date('H:i:s'), $method, $_SESSION['uname'] ?? '']);
    } else {
        db()->prepare('DELETE FROM attendance WHERE day=? AND student_db_id=?')->execute([$day, $s['id']]);
    }
    return ['student' => $s, 'already' => $present && $had !== false, 'time' => $had !== false ? $had : date('H:i:s')];
}
function att_mark_many($day, $ids, $present) {
    $n = 0;
    foreach ($ids as $id) { att_mark($day, (int)$id, $present); $n++; }
    return $n;
}
/* month summary: present days per student per day for a class */
function att_month($ym, $class) {
    ensure_attendance_schema();
    if (!preg_match('/^\d{4}-\d{2}$/', (string)$ym)) throw new RuntimeException('মাস ঠিক নয়');
    $st = db()->prepare("SELECT a.day, a.student_db_id FROM attendance a JOIN students s ON s.id=a.student_db_id WHERE a.day LIKE ? AND (?='' OR s.class=?)");
    $st->execute([$ym . '-%', $class, $class]);
    $out = [];
    foreach ($st->fetchAll() as $r) $out[$r['student_db_id']][] = (int)substr($r['day'], 8, 2);
    $days = db()->prepare("SELECT DISTINCT day FROM attendance WHERE day LIKE ? ORDER BY day");
    $days->execute([$ym . '-%']);
    return ['present' => $out, 'open_days' => array_map(function ($d) { return (int)substr($d, 8, 2); }, $days->fetchAll(PDO::FETCH_COLUMN))];
}
