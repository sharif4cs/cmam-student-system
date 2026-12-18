<?php
require __DIR__ . '/lib/db.php';
$c = setting_get('card', []) ?: [];
$d = default_card_settings();
foreach (['quote1', 'quote2', 'quote_src'] as $k) $c[$k] = $d[$k];
setting_set('card', $c);
echo "quote updated: " . $c['quote1'] . ' ' . $c['quote2'] . ' (' . $c['quote_src'] . ")\n";
