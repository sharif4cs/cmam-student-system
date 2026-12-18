<?php
/* Student and teacher photos are shown only to someone who is logged in.
   uploads/photos, uploads/originals and uploads/reg are routed here by .htaccess. */
session_name('CMAMSESS');
session_start(['read_and_close' => true]);
if (empty($_SESSION['uid'])) { http_response_code(403); header('Content-Type: text/plain; charset=utf-8'); exit('লগইন করুন'); }
if (!empty($_SESSION['last']) && time() - $_SESSION['last'] > 3600) { http_response_code(403); exit; }
$dir = $_GET['d'] ?? '';
$name = basename((string)($_GET['f'] ?? ''));
if (!in_array($dir, ['photos', 'originals', 'reg'], true) || $name === '' || $name[0] === '.' || !preg_match('/\.(jpe?g|png|webp|gif|bmp)$/i', $name)) { http_response_code(404); exit; }
$f = __DIR__ . '/uploads/' . $dir . '/' . $name;
if (!is_file($f)) { http_response_code(404); exit; }
$types = ['jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'png' => 'image/png', 'webp' => 'image/webp', 'gif' => 'image/gif', 'bmp' => 'image/bmp'];
$mt = filemtime($f); $etag = '"' . dechex($mt) . '-' . dechex(filesize($f)) . '"';
header('Cache-Control: private, max-age=86400');
header('ETag: ' . $etag);
header('X-Content-Type-Options: nosniff');
if (($_SERVER['HTTP_IF_NONE_MATCH'] ?? '') === $etag) { http_response_code(304); exit; }
header('Content-Type: ' . ($types[strtolower(pathinfo($name, PATHINFO_EXTENSION))] ?? 'application/octet-stream'));
header('Content-Length: ' . filesize($f));
readfile($f);
