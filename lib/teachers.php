<?php
/* Teachers & staff. */
require_once __DIR__ . '/fees.php';

const TEACHER_FIELDS = ['staff_id', 'name_bn', 'name_en', 'designation', 'subject', 'mobile', 'email', 'blood_group', 'joining_date', 'nid', 'address', 'photo', 'photo_pos', 'sort_order', 'active'];
function ensure_teacher_schema() {
    static $done = false;
    if ($done) return; $done = true;
    $mysql = cfg()['driver'] === 'mysql';
    $pk = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $txt = $mysql ? 'VARCHAR(255)' : 'TEXT';
    $tail = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    $cols = implode(', ', array_map(function ($c) use ($txt) { return in_array($c, ['sort_order', 'active']) ? "$c INT" : "$c $txt"; }, TEACHER_FIELDS));
    db()->exec("CREATE TABLE IF NOT EXISTS teachers (id $pk, $cols, created_at $txt, updated_at $txt)$tail");
}
function teacher_list() { ensure_teacher_schema(); return db()->query('SELECT * FROM teachers ORDER BY COALESCE(sort_order, 999), id')->fetchAll(); }
function teacher_get($id) { $st = db()->prepare('SELECT * FROM teachers WHERE id=?'); $st->execute([(int)$id]); return $st->fetch(); }
function teacher_save($in) {
    ensure_teacher_schema();
    $t = [];
    foreach (TEACHER_FIELDS as $f) if (array_key_exists($f, $in) && $f !== 'photo') $t[$f] = is_string($in[$f]) ? trim($in[$f]) : $in[$f];
    if (empty($t['name_bn'])) throw new RuntimeException('নাম লিখুন');
    $id = (int)($in['id'] ?? 0);
    if (empty($t['staff_id'])) {
        $n = (int)db()->query("SELECT COUNT(*) FROM teachers")->fetchColumn();
        do { $n++; $sid = 'T' . str_pad((string)$n, 3, '0', STR_PAD_LEFT); $c = db()->prepare('SELECT COUNT(*) FROM teachers WHERE staff_id=? AND id<>?'); $c->execute([$sid, $id]); } while ($c->fetchColumn());
        $t['staff_id'] = $sid;
    }
    $t['active'] = isset($in['active']) ? ($in['active'] ? 1 : 0) : 1;
    $t['updated_at'] = now();
    if ($id) {
        $sets = implode(',', array_map(fn($k) => "$k=?", array_keys($t)));
        db()->prepare("UPDATE teachers SET $sets WHERE id=?")->execute([...array_values($t), $id]);
    } else {
        $t['created_at'] = now();
        insert_row('teachers', $t);
        $id = (int)db()->lastInsertId();
    }
    log_action('teacher', $t['staff_id'] . ' ' . $t['name_bn'], $in['id'] ?? 0 ? 'শিক্ষকের তথ্য আপডেট' : 'নতুন শিক্ষক');
    return $id;
}
function teacher_delete($id) {
    require_admin();
    $t = teacher_get($id);
    if (!$t) return;
    db()->prepare('INSERT INTO trash (at, username, kind, label, data) VALUES (?,?,?,?,?)')->execute([now(), $_SESSION['uname'] ?? '', 'teacher', $t['staff_id'] . ' ' . $t['name_bn'], json_encode($t, JSON_UNESCAPED_UNICODE)]);
    db()->prepare('DELETE FROM teachers WHERE id=?')->execute([$id]);
    log_action('delete', $t['staff_id'] . ' ' . $t['name_bn'], 'শিক্ষক ট্র্যাশে');
}
function teacher_photo($id, $tmp) {
    $t = teacher_get($id);
    if (!$t) throw new RuntimeException('শিক্ষক পাওয়া যায়নি');
    $name = save_photo_upload($tmp, 'tc' . $id);
    delete_photo_files($t['photo']);
    db()->prepare('UPDATE teachers SET photo=?, photo_pos=NULL, updated_at=? WHERE id=?')->execute([$name, now(), $id]);
    return teacher_get($id);
}
