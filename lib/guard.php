<?php
/* AirPoint · request guard
   Every AirPoint service (proxy.php, files.php) is for LOCAL use on your own
   machine. This file refuses anything that does not look like it.

   Three independent checks:
     1. the TCP peer must be the machine itself (127.0.0.1 / ::1)
     2. the Host header must be localhost  -> stops DNS-rebinding attacks
     3. if the browser sends Sec-Fetch-Site, it must be "same-origin" or "none"
        -> stops other websites from making your browser call these services
*/
function ap_fail($code, $message) {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    echo json_encode(['ok' => false, 'error' => $message]);
    exit;
}

function ap_guard() {
    $cfg = require __DIR__ . '/../config.php';

    $peer = $_SERVER['REMOTE_ADDR'] ?? '';
    if (!in_array($peer, ['127.0.0.1', '::1'], true)) ap_fail(403, 'Local use only');

    $host = strtolower(preg_replace('/:\d+$/', '', $_SERVER['HTTP_HOST'] ?? ''));
    if (!in_array($host, $cfg['allow_hosts'], true)) ap_fail(403, 'Open AirPoint through http://localhost/');

    $site = $_SERVER['HTTP_SEC_FETCH_SITE'] ?? '';
    if ($site !== '' && !in_array($site, ['same-origin', 'none'], true)) ap_fail(403, 'Cross-site request refused');

    return $cfg;
}
