<?php
/* Year-end class promotion. */
require_once __DIR__ . '/attendance.php';

function ensure_alumni_schema() {
    if (schema_ok()) return;
    $mysql = cfg()['driver'] === 'mysql';
    $pk = $mysql ? 'INT AUTO_INCREMENT PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
    $txt = $mysql ? 'VARCHAR(255)' : 'TEXT';
    $big = $mysql ? 'MEDIUMTEXT' : 'TEXT';
    $tail = $mysql ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    db()->exec("CREATE TABLE IF NOT EXISTS alumni (id $pk, at $txt, session $txt, class $txt, student_id $txt, name_bn $txt, data $big)$tail");
}

/*
 * $moves: [{from: class, to: class | '' (stay) | '__out__' (passed out), exclude: [ids staying back]}]
 * Every remaining student gets $session. Classes that change are renumbered 001.. in roll order.
 */
function promote_students($session, $moves, $clearRoll) {
    require_admin();
    ensure_alumni_schema();
    if (!preg_match('/\d{4}/', strtr($session, ['০'=>'0','১'=>'1','২'=>'2','৩'=>'3','৪'=>'4','৫'=>'5','৬'=>'6','৭'=>'7','৮'=>'8','৯'=>'9'])))
        throw new RuntimeException('নতুন শিক্ষাবর্ষ লিখুন (যেমন 2028 – 2029)');
    $safety = class_exists('ZipArchive') ? backup_create('safety')['name'] : '';
    $pdo = db();
    $all = $pdo->query('SELECT * FROM students')->fetchAll();
    $plan = [];
    foreach ($moves as $m) $plan[$m['from'] ?? ''] = ['to' => $m['to'] ?? '', 'exclude' => array_map('intval', $m['exclude'] ?? [])];
    $pdo->beginTransaction();
    $promoted = 0; $out = 0; $stay = 0; $touched = [];
    foreach ($all as $s) {
        $p = $plan[$s['class']] ?? null;
        $to = $s['class'];
        if ($p && $p['to'] !== '' && !in_array((int)$s['id'], $p['exclude'], true)) $to = $p['to'];
        if ($to === '__out__') {
            $pdo->prepare('INSERT INTO alumni (at, session, class, student_id, name_bn, data) VALUES (?,?,?,?,?,?)')
                ->execute([now(), $s['session'], $s['class'], $s['student_id'], $s['name_bn'], json_encode($s, JSON_UNESCAPED_UNICODE)]);
            $pdo->prepare('DELETE FROM students WHERE id=?')->execute([$s['id']]);
            $out++; continue;
        }
        $changed = $to !== $s['class'];
        $changed ? $promoted++ : $stay++;
        $pdo->prepare('UPDATE students SET class=?, session=?' . ($clearRoll && $changed ? ', roll=NULL' : '') . ', updated_at=? WHERE id=?')
            ->execute([$to, $session, now(), $s['id']]);
        $touched[$to] = true;
    }
    // renumber every class: serial 001.. ordered by roll (old roll for promoted students), then old serial
    $n = 0;
    foreach (array_keys($touched) as $class) {
        if ($class === '') continue;
        $st = $pdo->prepare('SELECT * FROM students WHERE class=?'); $st->execute([$class]);
        $rows = $st->fetchAll();
        $oldRoll = [];
        foreach ($all as $o) $oldRoll[$o['id']] = $o['roll'];
        usort($rows, function ($a, $b) use ($oldRoll) {
            $ra = (int)strtr((string)($oldRoll[$a['id']] ?? ''), ['০'=>'0','১'=>'1','২'=>'2','৩'=>'3','৪'=>'4','৫'=>'5','৬'=>'6','৭'=>'7','৮'=>'8','৯'=>'9']) ?: 9999;
            $rb = (int)strtr((string)($oldRoll[$b['id']] ?? ''), ['০'=>'0','১'=>'1','২'=>'2','৩'=>'3','৪'=>'4','৫'=>'5','৬'=>'6','৭'=>'7','৮'=>'8','৯'=>'9']) ?: 9999;
            return $ra <=> $rb ?: ((int)$a['class_serial'] <=> (int)$b['class_serial']) ?: ($a['id'] <=> $b['id']);
        });
        $i = 0;
        foreach ($rows as $r) {
            $i++;
            $sid = empty($r['id_manual']) ? make_student_id($class, $session, $i) : $r['student_id'];
            $pdo->prepare('UPDATE students SET class_serial=?, student_id=? WHERE id=?')->execute([$i, $sid, $r['id']]);
            $n++;
        }
    }
    $pdo->commit();
    $cur = card_settings(); $cur['default_session'] = $session; setting_set('card', $cur);
    log_action('promote', $session, "ক্লাস প্রমোশন: $promoted জন উপরের শ্রেণিতে, $stay জন একই শ্রেণিতে, $out জন উত্তীর্ণ" . ($safety ? " (আগের অবস্থা: $safety)" : ''));
    return ['promoted' => $promoted, 'stay' => $stay, 'out' => $out, 'safety' => $safety];
}
function alumni_list() {
    ensure_alumni_schema();
    return db()->query('SELECT id, at, session, class, student_id, name_bn FROM alumni ORDER BY id DESC')->fetchAll();
}
