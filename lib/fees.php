<?php
/* Fees: payments with receipt numbers. */
require_once __DIR__ . '/results.php';

function ensure_fee_schema() {
    if (schema_ok()) return;
    static $done = false;
    if ($done) return; $done = true;
    $mysql = cfg()['driver'] === 'mysql';
    $pk = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $txt = $mysql ? 'VARCHAR(191)' : 'TEXT';
    $tail = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    db()->exec("CREATE TABLE IF NOT EXISTS payments (id $pk, receipt_no INT, student_db_id INT, student_id $txt, name_bn $txt, class $txt, pay_date VARCHAR(10), head $txt, fee_month VARCHAR(7), amount DECIMAL(10,2), note $txt, username VARCHAR(64), created_at VARCHAR(20), void INT DEFAULT 0)$tail");
}
function fee_student($id) {
    ensure_fee_schema();
    $st = db()->prepare('SELECT * FROM payments WHERE student_db_id=? AND void=0 ORDER BY id DESC'); $st->execute([(int)$id]);
    return $st->fetchAll();
}
function fee_pay($in) {
    ensure_fee_schema();
    $s = get_student((int)($in['student_db_id'] ?? 0));
    if (!$s) throw new RuntimeException('শিক্ষার্থী পাওয়া যায়নি');
    $items = array_values(array_filter((array)($in['items'] ?? []), function ($i) { return (float)($i['amount'] ?? 0) > 0 && trim($i['head'] ?? '') !== ''; }));
    if (!$items) throw new RuntimeException('টাকার পরিমাণ দিন');
    $date = preg_match('/^\d{4}-\d{2}-\d{2}$/', $in['date'] ?? '') ? $in['date'] : date('Y-m-d');
    $pdo = db();
    counter_init('receipt', 'SELECT COALESCE(MAX(receipt_no),0) FROM payments');
    $pdo->beginTransaction();
    $no = next_counter('receipt', 'SELECT COALESCE(MAX(receipt_no),0) FROM payments');
    $ins = $pdo->prepare('INSERT INTO payments (receipt_no, student_db_id, student_id, name_bn, class, pay_date, head, fee_month, amount, note, username, created_at, void) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,0)');
    $total = 0;
    foreach ($items as $i) {
        $m = preg_match('/^\d{4}-\d{2}$/', $i['month'] ?? '') ? $i['month'] : '';
        $ins->execute([$no, $s['id'], $s['student_id'], $s['name_bn'], $s['class'], $date, trim($i['head']), $m, round((float)$i['amount'], 2), trim($in['note'] ?? ''), $_SESSION['uname'] ?? '', now()]);
        $total += (float)$i['amount'];
    }
    $pdo->commit();
    log_action('fee', student_label($s), 'রসিদ ' . $no . ': ' . $total . ' টাকা');
    return $no;
}
function fee_receipt($no) {
    ensure_fee_schema();
    $st = db()->prepare('SELECT * FROM payments WHERE receipt_no=? ORDER BY id'); $st->execute([(int)$no]);
    return $st->fetchAll();
}
function fee_void($no) {
    require_admin();
    db()->prepare('UPDATE payments SET void=1 WHERE receipt_no=?')->execute([(int)$no]);
    log_action('fee', 'রসিদ ' . $no, 'রসিদ বাতিল');
}
function fee_list($from, $to) {
    ensure_fee_schema();
    $st = db()->prepare('SELECT * FROM payments WHERE pay_date BETWEEN ? AND ? ORDER BY receipt_no DESC, id'); $st->execute([$from, $to]);
    return $st->fetchAll();
}
function fee_paid_month($month) {
    ensure_fee_schema();
    $st = db()->prepare("SELECT DISTINCT student_db_id FROM payments WHERE fee_month=? AND void=0"); $st->execute([$month]);
    return array_map('intval', $st->fetchAll(PDO::FETCH_COLUMN));
}
