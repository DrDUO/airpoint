<?php
/* AirPoint · files.php  (READ-ONLY local file browser)

   GET files.php?action=roots
   GET files.php?action=list&root=desktop&path=Sub/Folder
   GET files.php?action=get &root=desktop&path=Sub/file.png   [&dl=1 to force download]
   GET files.php?action=text&root=desktop&path=Sub/notes.txt  (first part of a text file)
   GET files.php?action=find &root=pictures&kind=image|audio&path=&depth=3   (photos or music, searched in sub-folders)
   GET files.php?action=thumb&root=pictures&path=Trip/a.jpg&w=260            (small preview of a photo)

   Safety: localhost only (lib/guard.php) · only folders listed in config.php ·
   every path is resolved with realpath() and must stay inside its root ·
   nothing is ever written, moved, deleted or executed · HTML/SVG are served
   inert (sandboxed / as plain text).
*/
require __DIR__ . '/lib/guard.php';
$cfg = ap_guard();
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$action = $_GET['action'] ?? '';
$rootId = $_GET['root'] ?? '';
$rel    = (string)($_GET['path'] ?? '');

function json_out($data) {
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function starts_with_path($full, $prefix) {
    return PHP_OS_FAMILY === 'Windows' ? strncasecmp($full, $prefix, strlen($prefix)) === 0 : strncmp($full, $prefix, strlen($prefix)) === 0;
}

/* Resolve root + relative path, refusing anything that escapes the root. */
function resolve_in_root($cfg, $rootId, $rel) {
    if (!isset($cfg['roots'][$rootId])) ap_fail(404, 'Unknown folder');
    if (strpos($rel, "\0") !== false) ap_fail(400, 'Bad path');
    $base = realpath($cfg['roots'][$rootId]['path']);
    if ($base === false) ap_fail(404, 'Folder not found');
    $rel  = trim(str_replace('\\', '/', $rel), '/');
    $full = realpath($rel === '' ? $base : $base . '/' . $rel);
    if ($full === false) ap_fail(404, 'Not found');
    $b = rtrim(str_replace('\\', '/', $base), '/');
    $f = str_replace('\\', '/', $full);
    if ($f !== $b && !starts_with_path($f, $b . '/')) ap_fail(403, 'Outside the allowed folder');
    return [$full, $rel];
}

function is_hidden($cfg, $name) {
    return $name === '' || $name[0] === '.' || in_array(strtolower($name), $cfg['hidden_names'], true);
}

/* Types that are safe to show inline. Anything else is offered as a download. */
$MIME = [
    'png' => 'image/png', 'jpg' => 'image/jpeg', 'jpeg' => 'image/jpeg', 'gif' => 'image/gif', 'webp' => 'image/webp',
    'bmp' => 'image/bmp', 'avif' => 'image/avif', 'ico' => 'image/x-icon', 'svg' => 'image/svg+xml',
    'mp3' => 'audio/mpeg', 'wav' => 'audio/wav', 'ogg' => 'audio/ogg', 'oga' => 'audio/ogg', 'm4a' => 'audio/mp4',
    'aac' => 'audio/aac', 'flac' => 'audio/flac', 'opus' => 'audio/ogg',
    'mp4' => 'video/mp4', 'm4v' => 'video/mp4', 'webm' => 'video/webm', 'ogv' => 'video/ogg', 'mov' => 'video/quicktime',
    'pdf' => 'application/pdf',
];
$TEXT = ['txt','md','markdown','json','csv','tsv','log','js','mjs','css','html','htm','php','py','xml','yml','yaml','ini','cfg','conf','sql','sh','bat','ts','tsx','jsx','java','c','cpp','h','cs','go','rs','rb'];

/* ---- diagnose: what can PHP see? (open this in the browser if a folder does not show) ---- */
if ($action === 'diagnose') {
    $user = function_exists('posix_getpwuid') && function_exists('posix_geteuid') ? (posix_getpwuid(posix_geteuid())['name'] ?? '') : (getenv('USERNAME') ?: get_current_user());
    $tips = [];
    if (!$cfg['diag']['home_exists']) $tips[] = 'AirPoint could not find your user folder. In config.php set  $HOME_OVERRIDE = \'C:/Users/YourName\';  (use your own name).';
    foreach (['pictures', 'music'] as $need) if (!isset($cfg['roots'][$need])) $tips[] = "The '$need' folder was not found. Check the paths listed under tried.$need below, or add the full path in config.php.";
    if (!function_exists('imagecreatetruecolor')) $tips[] = 'PHP GD is off, so Photos shows full-size images. Enable extension=gd in php.ini (WAMP: PHP settings > extensions > php_gd).';
    json_out(['ok' => true, 'php' => PHP_VERSION, 'os' => PHP_OS_FAMILY, 'php_runs_as' => $user, 'gd' => function_exists('imagecreatetruecolor'),
              'home' => $cfg['diag']['home'], 'home_exists' => $cfg['diag']['home_exists'],
              'folders_found' => array_map(fn($r) => $r['path'], $cfg['roots']), 'tried' => $cfg['diag']['tried'], 'what_to_do' => $tips ?: ['Everything looks fine.']]);
}

/* ---- roots ---------------------------------------------------------------- */
if ($action === 'roots') {
    $out = [];
    foreach ($cfg['roots'] as $id => $r) $out[] = ['id' => $id, 'label' => $r['label'], 'icon' => $r['icon']];
    json_out(['ok' => true, 'roots' => $out]);
}

/* ---- list ----------------------------------------------------------------- */
if ($action === 'list') {
    [$dir, $rel] = resolve_in_root($cfg, $rootId, $rel);
    if (!is_dir($dir)) ap_fail(400, 'Not a folder');
    $names = @scandir($dir);
    if ($names === false) ap_fail(403, 'This folder cannot be read');
    $items = [];
    foreach ($names as $n) {
        if ($n === '.' || $n === '..' || is_hidden($cfg, $n)) continue;
        $p = $dir . DIRECTORY_SEPARATOR . $n;
        if (!@is_readable($p)) continue;
        $isDir = is_dir($p);
        $items[] = ['name' => $n, 'type' => $isDir ? 'dir' : 'file', 'size' => $isDir ? null : @filesize($p), 'mtime' => @filemtime($p) ?: null];
    }
    usort($items, function ($a, $b) {
        if ($a['type'] !== $b['type']) return $a['type'] === 'dir' ? -1 : 1;
        return strnatcasecmp($a['name'], $b['name']);
    });
    $truncated = count($items) > $cfg['max_items'];
    $items = array_slice($items, 0, $cfg['max_items']);
    $parts = $rel === '' ? [] : explode('/', $rel);
    json_out(['ok' => true, 'root' => $rootId, 'path' => $rel, 'parent' => $parts ? implode('/', array_slice($parts, 0, -1)) : null, 'items' => $items, 'truncated' => $truncated]);
}

/* ---- text preview ----------------------------------------------------------- */
if ($action === 'text') {
    [$file] = resolve_in_root($cfg, $rootId, $rel);
    if (!is_file($file)) ap_fail(400, 'Not a file');
    $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
    if (!in_array($ext, $TEXT, true)) ap_fail(415, 'Not a text file');
    header('Content-Type: text/plain; charset=utf-8');
    echo file_get_contents($file, false, null, 0, $cfg['max_text_bytes']);
    exit;
}

/* ---- find: photos or music inside a folder and its sub-folders ---------------------------- */
$KINDS = [
    'image' => ['png', 'jpg', 'jpeg', 'gif', 'webp', 'bmp', 'avif'],
    'audio' => ['mp3', 'wav', 'ogg', 'oga', 'm4a', 'aac', 'flac', 'opus'],
];
if ($action === 'find') {
    $kind = $_GET['kind'] ?? '';
    if (!isset($KINDS[$kind])) ap_fail(400, 'kind must be image or audio');
    [$dir, $rel] = resolve_in_root($cfg, $rootId, $rel);
    if (!is_dir($dir)) ap_fail(400, 'Not a folder');
    $maxDepth = max(0, min(5, (int)($_GET['depth'] ?? 3)));
    $limit    = max(1, min(1000, (int)($_GET['limit'] ?? 400)));
    $found = []; $truncated = false;
    $scan = function ($d, $depth, $prefix) use (&$scan, &$found, &$truncated, $cfg, $KINDS, $kind, $maxDepth, $limit) {
        $names = @scandir($d);
        if ($names === false) return;
        foreach ($names as $n) {
            if ($n === '.' || $n === '..' || is_hidden($cfg, $n)) continue;
            if (count($found) >= $limit) { $truncated = true; return; }
            $p = $d . DIRECTORY_SEPARATOR . $n;
            if (is_link($p)) continue;                                   // never follow links out of the folder
            if (is_dir($p)) { if ($depth < $maxDepth) $scan($p, $depth + 1, $prefix . $n . '/'); continue; }
            $ext = strtolower(pathinfo($n, PATHINFO_EXTENSION));
            if (in_array($ext, $KINDS[$kind], true) && @is_readable($p)) {
                $found[] = ['name' => $n, 'path' => $prefix . $n, 'size' => @filesize($p), 'mtime' => @filemtime($p) ?: 0];
            }
        }
    };
    $scan($dir, 0, $rel === '' ? '' : $rel . '/');
    if ($kind === 'image') usort($found, fn($a, $b) => $b['mtime'] <=> $a['mtime']);             // newest photos first
    else usort($found, fn($a, $b) => strnatcasecmp($a['path'], $b['path']));
    json_out(['ok' => true, 'root' => $rootId, 'kind' => $kind, 'items' => $found, 'truncated' => $truncated]);
}

/* ---- thumb: a small JPEG preview (needs the GD extension; otherwise the original is sent) ---- */
if ($action === 'thumb') {
    [$file] = resolve_in_root($cfg, $rootId, $rel);
    if (!is_file($file) || !is_readable($file)) ap_fail(404, 'Not a readable file');
    $ext = strtolower(pathinfo($file, PATHINFO_EXTENSION));
    if (!in_array($ext, $KINDS['image'], true)) ap_fail(415, 'Not a photo');
    $w = max(80, min(800, (int)($_GET['w'] ?? 260)));
    $loaders = ['jpg' => 'imagecreatefromjpeg', 'jpeg' => 'imagecreatefromjpeg', 'png' => 'imagecreatefrompng', 'gif' => 'imagecreatefromgif', 'webp' => 'imagecreatefromwebp', 'bmp' => 'imagecreatefrombmp', 'avif' => 'imagecreatefromavif'];
    $fn = $loaders[$ext] ?? null;
    if ($fn && function_exists($fn) && function_exists('imagecreatetruecolor') && filesize($file) < 60 * 1048576) {
        @ini_set('memory_limit', '512M');
        $src = @$fn($file);
        if ($src) {
            if (in_array($ext, ['jpg', 'jpeg'], true) && function_exists('exif_read_data')) {        // respect the camera's rotation
                $ex = @exif_read_data($file);
                $deg = [3 => 180, 6 => -90, 8 => 90][$ex['Orientation'] ?? 0] ?? 0;
                if ($deg && function_exists('imagerotate')) { $r = imagerotate($src, $deg, 0); if ($r) { imagedestroy($src); $src = $r; } }
            }
            $sw = imagesx($src); $sh = imagesy($src);
            $tw = min($w, $sw); $th = max(1, (int)round($sh * $tw / $sw));
            $dst = imagecreatetruecolor($tw, $th);
            imagefill($dst, 0, 0, imagecolorallocate($dst, 255, 255, 255));
            imagecopyresampled($dst, $src, 0, 0, 0, 0, $tw, $th, $sw, $sh);
            header('Content-Type: image/jpeg');
            header('Cache-Control: private, max-age=3600');
            imagejpeg($dst, null, 80);
            exit;
        }
    }
    $action = 'get';            // no GD or unreadable image: fall back to the original file
}

/* ---- file download / inline view ---------------------------------------------- */
if ($action === 'get') {
    [$file] = resolve_in_root($cfg, $rootId, $rel);
    if (!is_file($file) || !is_readable($file)) ap_fail(404, 'Not a readable file');
    $ext  = strtolower(pathinfo($file, PATHINFO_EXTENSION));
    $name = basename($file);
    $download = isset($_GET['dl']);

    if (isset($MIME[$ext])) { $mime = $MIME[$ext]; $inline = !$download; }
    elseif (in_array($ext, $TEXT, true)) { $mime = 'text/plain; charset=utf-8'; $inline = !$download; }   // html/php are shown as text, never run
    else { $mime = 'application/octet-stream'; $inline = false; }

    if ($ext === 'svg') header("Content-Security-Policy: sandbox; default-src 'none'; style-src 'unsafe-inline'");

    $size = filesize($file); $start = 0; $end = $size - 1; $status = 200;
    header('Accept-Ranges: bytes');
    if (isset($_SERVER['HTTP_RANGE']) && preg_match('/bytes=(\d*)-(\d*)/', $_SERVER['HTTP_RANGE'], $m) && ($m[1] !== '' || $m[2] !== '')) {
        if ($m[1] === '') { $start = max(0, $size - (int)$m[2]); }
        else { $start = (int)$m[1]; if ($m[2] !== '') $end = min($end, (int)$m[2]); }
        if ($start > $end || $start >= $size) { http_response_code(416); header("Content-Range: bytes */$size"); exit; }
        $status = 206; header("Content-Range: bytes $start-$end/$size");
    }
    http_response_code($status);
    header('Content-Type: ' . $mime);
    header('Content-Length: ' . ($end - $start + 1));
    header('Content-Disposition: ' . ($inline ? 'inline' : 'attachment') . "; filename*=UTF-8''" . rawurlencode($name));
    $fp = fopen($file, 'rb'); fseek($fp, $start);
    $left = $end - $start + 1;
    while ($left > 0 && !feof($fp)) { $chunk = fread($fp, min(65536, $left)); echo $chunk; $left -= strlen($chunk); flush(); }
    fclose($fp);
    exit;
}

ap_fail(400, 'Unknown action');
