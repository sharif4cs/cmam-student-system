<?php
// Optional: open http://localhost/cmam/setup.php once to create the database and load the students.
require __DIR__ . '/lib/students.php';
header('Content-Type: text/html; charset=utf-8');
try {
    maybe_seed();
    $n = db()->query('SELECT COUNT(*) FROM students')->fetchColumn();
    echo "<h2>ডেটাবেস প্রস্তুত ✔</h2><p>মোট শিক্ষার্থী: $n</p><p><a href='index.html'>সফটওয়্যার খুলুন →</a></p>";
} catch (Throwable $e) {
    echo "<h2>ডেটাবেসে সংযোগ হয়নি</h2><p>XAMPP Control Panel থেকে <b>MySQL</b> চালু আছে কিনা দেখুন, অথবা config.php ঠিক করুন।</p><pre>" . htmlspecialchars($e->getMessage()) . "</pre>";
}
