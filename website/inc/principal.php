<?php
require_once __DIR__ . '/boot.php';
/* head of the institution: photo from the website admin (অধ্যক্ষের বাণী page), else the teacher list (অধ্যক্ষ / সুপার) */
function principal_info() {
    $pr = web_page('principal');
    $head = null;
    try {
        foreach (web_db()->query("SELECT id, name_bn, designation, photo FROM teachers WHERE COALESCE(active,1)=1 ORDER BY COALESCE(sort_order,9999), id")->fetchAll() as $t)
            if (preg_match('/^(অধ্যক্ষ|সুপার|সুপারিনটেনডেন্ট|প্রিন্সিপাল|ভারপ্রাপ্ত অধ্যক্ষ|ভারপ্রাপ্ত সুপার)/u', trim((string)$t['designation']))) { $head = $t; break; }
    } catch (Throwable $e) { }
    return [
        'photo' => $pr['photo'] ? upload_url($pr['photo']) : (is_file(WEB_DIR . '/uploads/pages/principal_default.jpg') ? upload_url('pages/principal_default.jpg') : ($head && $head['photo'] ? photo_link('t', $head['id']) : '')),
        'name' => (string)wget('pr_name', '') !== '' ? wget('pr_name') : ($head['name_bn'] ?? ''),
        'des' => (string)wget('pr_des', '') !== '' ? wget('pr_des') : ($head ? ($head['designation'] ?: site()['principal']) : site()['principal']),
        'title' => $pr['title'], 'body' => $pr['body'],
    ];
}
