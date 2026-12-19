<?php
// Copy to config.php. The website uses the same database as the internal app:
// app_dir = folder of the internal app (its config.php holds the database login).
return [
    'app_dir' => __DIR__ . '/../cmam',
    // address printed in certificate QR codes (no slash at the end)
    'site_url' => 'https://cmam.edu.bd',
];
