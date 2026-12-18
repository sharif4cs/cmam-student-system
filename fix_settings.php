<?php
require __DIR__ . '/lib/db.php';
$c = setting_get('card', []) ?: [];
$c['card_theme'] = 'final';
if (isset($c['classes'])) $c['classes'] = trim(preg_replace("/\r?\n?হিফজুল কুরআন=0/u", '', $c['classes']));
setting_set('card', $c);
$n = db()->query("select count(*) from students where class like '%হিফজ%'")->fetchColumn();
echo "settings fixed; classes now:\n" . card_settings()['classes'] . "\nhifz students: $n\n";
