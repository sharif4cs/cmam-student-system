<?php
/* Teachers & staff. */
require_once __DIR__ . '/fees.php';

const TEACHER_FIELDS = ['staff_id', 'name_bn', 'name_en', 'designation', 'subject', 'mobile', 'email', 'blood_group', 'joining_date', 'nid', 'address', 'photo', 'photo_pos', 'sort_order', 'active', 'dob', 'mpo_index', 'staff_type', 'designation_en', 'subject_en', 'web_show'];
function ensure_teacher_schema() {
    if (schema_ok()) return;
    static $done = false;
    if ($done) return; $done = true;
    $mysql = cfg()['driver'] === 'mysql';
    $pk = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $txt = $mysql ? 'VARCHAR(255)' : 'TEXT';
    $tail = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    $cols = implode(', ', array_map(function ($c) use ($txt) { return in_array($c, ['sort_order', 'active']) ? "$c INT" : "$c $txt"; }, TEACHER_FIELDS));
    db()->exec("CREATE TABLE IF NOT EXISTS teachers (id $pk, $cols, created_at $txt, updated_at $txt)$tail");
    $have = table_columns('teachers');
    foreach (TEACHER_FIELDS as $c) if (!in_array($c, $have, true)) db()->exec("ALTER TABLE teachers ADD COLUMN $c " . (in_array($c, ['sort_order', 'active']) ? 'INT' : $txt));
}
/* staff lists prepared from the MPO sheet: data/reg_import/staff_*.json */
function teacher_batches() {
    ensure_teacher_schema();
    $out = [];
    foreach (glob(__DIR__ . '/../data/reg_import/staff_*.json') ?: [] as $f) {
        $j = json_decode(file_get_contents($f), true);
        $idx = array_filter(array_column($j['records'] ?? [], 'mpo_index'));
        $done = 0;
        foreach ($idx as $i) { $c = db()->prepare("SELECT COUNT(*) FROM teachers WHERE mpo_index=? AND COALESCE(name_en,'')<>'' AND COALESCE(designation_en,'')<>''"); $c->execute([$i]); $done += (int)$c->fetchColumn() > 0 ? 1 : 0; }
        $out[] = ['file' => basename($f), 'title' => $j['title'] ?? basename($f), 'count' => count($j['records'] ?? []), 'loaded' => $done];
    }
    return $out;
}
function teacher_load($file) {
    $path = __DIR__ . '/../data/reg_import/' . basename($file);
    if (!is_file($path)) throw new RuntimeException('ফাইল পাওয়া যায়নি');
    $j = json_decode(file_get_contents($path), true);
    $n = 0;
    foreach ($j['records'] ?? [] as $r) {
        if (!empty($r['mpo_index'])) {
            $c = db()->prepare('SELECT * FROM teachers WHERE mpo_index=?'); $c->execute([$r['mpo_index']]);
            $old = $c->fetch();
            if ($old) {
                // already in the list: only fill English fields that are still empty
                foreach (['name_en', 'designation_en', 'subject_en'] as $k) {
                    if (trim((string)($old[$k] ?? '')) === '' && !empty($r[$k])) db()->prepare("UPDATE teachers SET $k=? WHERE id=?")->execute([$r[$k], $old['id']]);
                }
                continue;
            }
        }
        teacher_save($r); $n++;
    }
    log_action('teacher_load', basename($file), $n . ' জন শিক্ষক-কর্মচারী যোগ');
    return $n;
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
