<?php
// Copy to config.php and fill in. config.php is not stored in Git.
return [
    'driver' => 'mysql',
    'sqlite' => __DIR__ . '/data/cmam.sqlite',
    'mysql' => ['host' => 'localhost', 'name' => 'cmam_students', 'user' => 'cmam_app', 'pass' => 'CHANGE_ME'],
];
