<?php
/* Public verification: student (ID + birth date), certificate (QR / code), admit card (exam + class + roll + birth date).
   Shows only a few facts; never mobile, address or the birth date itself. Max 6 lookups a minute per address. */
require __DIR__ . '/inc/layout.php';
require_once wcfg()['app_dir'] . '/lib/admit.php';
const VERIFY_LIMIT = 6;
$tab = in_array($_GET['tab'] ?? '', ['student', 'cert', 'admit'], true) ? $_GET['tab'] : 'student';
$code = strtoupper(preg_replace('/[^A-Za-z0-9]/', '', (string)($_GET['c'] ?? $_POST['code'] ?? '')));
if ($code !== '') $tab = 'cert';
$post = $_SERVER['REQUEST_METHOD'] === 'POST';
if ($post && in_array($_POST['tab'] ?? '', ['student', 'cert', 'admit'], true)) $tab = $_POST['tab'];
$err = ''; $res = null;
function norm_roll($r) { return ltrim(en_digits(trim((string)$r)), '0'); }
function in_v($k) { return trim((string)($_POST[$k] ?? '')); }

$cfg = exam_cfg();
$exams = [];
foreach ($cfg['routines'] as $ex => $byClass) foreach ((array)$byClass as $cl => $rows) if ($rows) $exams[$ex][] = $cl;

if (($post || $code !== '') && $tab) {
    if (too_many('verify', $tab === 'cert' ? 20 : VERIFY_LIMIT)) $err = 'অনেকবার চেষ্টা করা হয়েছে। এক মিনিট পরে আবার চেষ্টা করুন।';
    elseif ($tab === 'student') {
        $id = en_digits(in_v('sid')); $dob = norm_date(in_v('dob'));
        if ($id === '' || $dob === '') $err = 'আইডি এবং জন্ম তারিখ দুটোই দিন।';
        else {
            $st = web_db()->prepare('SELECT * FROM students WHERE student_id=? OR reg_no=?'); $st->execute([$id, $id]);
            foreach ($st->fetchAll() as $s) if (norm_date($s['dob']) === $dob) { $res = ['type' => 'student', 's' => $s, 'active' => true]; break; }
            if (!$res) {
                try {
                    $st = web_db()->prepare('SELECT * FROM alumni WHERE student_id=?'); $st->execute([$id]);
                    foreach ($st->fetchAll() as $a) { $d = json_decode($a['data'], true) ?: []; if (norm_date($d['dob'] ?? '') === $dob) { $res = ['type' => 'student', 's' => $d + ['class' => $a['class'], 'student_id' => $a['student_id'], 'name_bn' => $a['name_bn']], 'active' => false, 'reason' => $a['reason'] ?? '']; break; } }
                } catch (Throwable $e) { }
            }
            web_log('verify', 'student ' . $id, (bool)$res);
            if (!$res) $err = 'এই আইডি ও জন্ম তারিখের সাথে কোনো শিক্ষার্থী মেলেনি। তথ্য ঠিকমতো লিখে আবার চেষ্টা করুন।';
        }
    } elseif ($tab === 'cert') {
        if (strlen($code) < 8) $err = 'প্রত্যয়নপত্রের যাচাই কোডটি ঠিকমতো লিখুন (QR কোডের নিচে লেখা আছে)।';
        else {
            $st = web_db()->prepare('SELECT * FROM certificates WHERE verify_code=?'); $st->execute([$code]);
            $c = $st->fetch();
            web_log('verify', 'cert ' . $code, (bool)$c);
            if ($c) {
                $s = null;
                if ($c['student_db_id']) { $q = web_db()->prepare('SELECT id, father, photo FROM students WHERE id=?'); $q->execute([$c['student_db_id']]); $s = $q->fetch() ?: null; }
                $res = ['type' => 'cert', 'c' => $c, 's' => $s];
            } else $err = 'fake';
        }
    } elseif ($tab === 'admit') {
        $ex = in_v('exam'); $cl = in_v('class'); $roll = norm_roll(in_v('roll')); $dob = norm_date(in_v('dob'));
        if (!isset($exams[$ex]) || !in_array($cl, $exams[$ex], true) || $roll === '' || $dob === '') $err = 'পরীক্ষা, শ্রেণি, রোল ও জন্ম তারিখ সব দিন।';
        else {
            $st = web_db()->prepare('SELECT * FROM students WHERE class=?'); $st->execute([$cl]);
            foreach ($st->fetchAll() as $s) if (norm_roll($s['roll']) === $roll && norm_date($s['dob']) === $dob) { $res = ['type' => 'admit', 's' => $s, 'exam' => $ex, 'rows' => $cfg['routines'][$ex][$cl]]; break; }
            web_log('verify', "admit $ex $cl $roll", (bool)$res);
            if (!$res) $err = 'এই রোল ও জন্ম তারিখের সাথে কোনো প্রবেশপত্র মেলেনি।';
        }
    }
}
page_head('অনলাইন যাচাই', 'verify');
$tabs = ['student' => '👤 শিক্ষার্থী', 'cert' => '📜 প্রত্যয়নপত্র', 'admit' => '🎫 প্রবেশপত্র'];
function row($k, $v) { return $v === '' || $v === null ? '' : '<tr><th>' . e($k) . '</th><td>' . e($v) . '</td></tr>'; }
?>
<div class="wrap verify">
  <section class="card">
    <h1 class="h">অনলাইন যাচাই</h1>
    <div class="tabs"><?php foreach ($tabs as $k => $t): ?><a href="verify.php?tab=<?= $k ?>"<?= $k === $tab ? ' class="on"' : '' ?>><?= $t ?></a><?php endforeach; ?></div>

    <?php if ($tab === 'student'): ?>
    <form method="post" class="vform" autocomplete="off">
      <input type="hidden" name="tab" value="student">
      <label>স্টুডেন্ট আইডি / রেজিস্ট্রেশন নং<input name="sid" required inputmode="numeric" value="<?= e(in_v('sid')) ?>" placeholder="যেমন 278001"></label>
      <label>জন্ম তারিখ<input type="date" name="dob" required value="<?= e(norm_date(in_v('dob'))) ?>"></label>
      <button class="btn">যাচাই করুন</button>
    </form>
    <?php elseif ($tab === 'cert'): ?>
    <form method="get" class="vform" autocomplete="off">
      <input type="hidden" name="tab" value="cert">
      <label>যাচাই কোড (প্রত্যয়নপত্রের QR কোডের নিচে)<input name="c" required value="<?= e($code) ?>" placeholder="যেমন K7QX2-M9PLD" style="text-transform:uppercase"></label>
      <button class="btn">যাচাই করুন</button>
    </form>
    <p class="mut">প্রত্যয়নপত্রের বাম পাশের QR কোডটি মোবাইলের ক্যামেরা দিয়ে স্ক্যান করলেও সরাসরি এই পাতায় ফলাফল আসবে।</p>
    <?php else: ?>
    <?php if (!$exams): ?><p class="mut">এখন কোনো পরীক্ষার প্রবেশপত্র প্রকাশিত হয়নি।</p><?php else: ?>
    <form method="post" class="vform" autocomplete="off">
      <input type="hidden" name="tab" value="admit">
      <label>পরীক্ষা<select name="exam" id="vexam" required><?php foreach ($exams as $ex => $cls): ?><option<?= in_v('exam') === $ex ? ' selected' : '' ?>><?= e($ex) ?></option><?php endforeach; ?></select></label>
      <label>শ্রেণি<select name="class" id="vclass" required></select></label>
      <label>রোল নং<input name="roll" required inputmode="numeric" value="<?= e(in_v('roll')) ?>"></label>
      <label>জন্ম তারিখ<input type="date" name="dob" required value="<?= e(norm_date(in_v('dob'))) ?>"></label>
      <button class="btn">যাচাই করুন</button>
    </form>
    <script>(function(){var M=<?= json_encode($exams, JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) ?>,cur=<?= json_encode(in_v('class'), JSON_UNESCAPED_UNICODE | JSON_HEX_TAG) ?>,e=document.getElementById('vexam'),c=document.getElementById('vclass');
    function fill(){c.innerHTML='';(M[e.value]||[]).forEach(function(x){var o=document.createElement('option');o.textContent=x;if(x===cur)o.selected=true;c.appendChild(o);});}e.onchange=fill;fill();})();</script>
    <?php endif; ?>
    <?php endif; ?>

    <?php if ($err === 'fake'): ?>
      <div class="result bad"><div class="stamp">✖</div><div><h2>জাল বা অবৈধ</h2><p>এই কোডের কোনো প্রত্যয়নপত্র মাদ্রাসা থেকে ইস্যু করা হয়নি। সন্দেহ হলে অফিসে যোগাযোগ করুন: <?= e(site()['phone']) ?></p></div></div>
    <?php elseif ($err): ?>
      <div class="result warn"><p><?= e($err) ?></p></div>
    <?php endif; ?>

    <?php if ($res && $res['type'] === 'student'): $s = $res['s']; ?>
      <div class="result ok">
        <?php if (!empty($s['photo']) && !empty($s['id']) && $res['active']): ?><img class="rph" src="<?= e(photo_link('s', $s['id'])) ?>" alt=""><?php endif; ?>
        <div>
          <h2><?= $res['active'] ? '✔ নিবন্ধিত শিক্ষার্থী' : 'ℹ প্রাক্তন / নিষ্ক্রিয় শিক্ষার্থী' ?></h2>
          <table class="kv"><?= row('নাম', $s['name_bn'] ?? '') . row('Name', $s['name_en'] ?? '') . row('পিতার নাম', $s['father'] ?? '') . row('স্টুডেন্ট আইডি', $s['student_id'] ?? '') . row('শ্রেণি', ($s['class'] ?? '') . (!empty($s['section']) ? ' (' . $s['section'] . ')' : '')) . row('রোল', $s['roll'] ?? '') . row('শিক্ষাবর্ষ', $s['session'] ?? '') . row('অবস্থা', $res['active'] ? 'অধ্যয়নরত' : ('অধ্যয়নরত নয়' . (!empty($res['reason']) ? ' (' . $res['reason'] . ')' : ''))) ?></table>
        </div>
      </div>
    <?php elseif ($res && $res['type'] === 'cert'): $c = $res['c']; $s = $res['s']; ?>
      <div class="result ok">
        <?php if ($s && !empty($s['photo'])): ?><img class="rph" src="<?= e(photo_link('s', $s['id'])) ?>" alt=""><?php endif; ?>
        <div>
          <h2>✔ আসল প্রত্যয়নপত্র</h2>
          <p class="mut">এটি মাদ্রাসা থেকে ইস্যু করা। হাতে থাকা কাগজের তথ্যের সাথে নিচের তথ্য মিলিয়ে দেখুন; না মিললে কাগজটি জাল।</p>
          <table class="kv"><?= row('ধরন', $c['kind']) . row('স্মারক নং', $c['memo']) . row('ইস্যুর তারিখ', bn_date($c['issued_at'])) . row('শিক্ষার্থীর নাম', $c['name_bn']) . row('পিতার নাম', $s['father'] ?? '') . row('স্টুডেন্ট আইডি', $c['student_id']) . row('শ্রেণি', $c['class']) ?></table>
        </div>
      </div>
    <?php elseif ($res && $res['type'] === 'admit'): $s = $res['s']; $rows = $res['rows'];
        $last = max(array_merge([''], array_column($rows, 'date'))); $valid = $last === '' || $last >= date('Y-m-d'); ?>
      <div class="result <?= $valid ? 'ok' : 'warn' ?>">
        <?php if (!empty($s['photo'])): ?><img class="rph" src="<?= e(photo_link('s', $s['id'])) ?>" alt=""><?php endif; ?>
        <div>
          <h2><?= $valid ? '✔ বৈধ প্রবেশপত্র' : 'ℹ পরীক্ষা শেষ হয়ে গেছে' ?></h2>
          <table class="kv"><?= row('পরীক্ষা', $res['exam'] . ' - ' . bn($cfg['year'])) . row('নাম', $s['name_bn']) . row('পিতার নাম', $s['father']) . row('শ্রেণি', $s['class']) . row('রোল', $s['roll']) . row('স্টুডেন্ট আইডি', $s['student_id']) ?></table>
        </div>
      </div>
      <table class="tbl"><thead><tr><th>তারিখ</th><th>বিষয়</th><th>সময়</th></tr></thead><tbody>
      <?php foreach ($rows as $r): ?><tr><td class="nowrap"><?= e(bn_date($r['date'])) ?></td><td><?= e($r['subject']) ?><?= $r['code'] ? ' (' . e(bn($r['code'])) . ')' : '' ?></td><td class="nowrap"><?= e(bn(trim($r['start'] . ($r['end'] ? ' - ' . $r['end'] : '')))) ?></td></tr><?php endforeach; ?>
      </tbody></table>
    <?php endif; ?>
  </section>
</div>
<?php page_foot();
