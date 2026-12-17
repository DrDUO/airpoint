<?php
/* AirPoint · data.php   (settings, calibration, notes and tasks in ONE JSON file)

   GET  data.php                           -> { ok, data: { settings, calibration, note, tasks } }
   POST data.php   {"set": {"note": "…"}}  -> merges those keys, returns the whole document
        (header  X-AirPoint: 1  required)

   The file is data/airpoint.json (folder set by 'data_dir' in config.php).
   - only four known keys are accepted, each is validated and size limited
   - writes are atomic (temp file + rename) and serialised with a lock, so two quick saves
     or a crash cannot leave half a file
   - localhost only (lib/guard.php), and data/.htaccess blocks direct access on Apache
*/
require __DIR__ . '/lib/guard.php';
$cfg = ap_guard();
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

$dir  = rtrim($cfg['data_dir'], '/\\');
$file = $dir . '/airpoint.json';
if (!is_dir($dir) && !@mkdir($dir, 0775, true)) ap_fail(500, 'Cannot create the data folder: ' . $dir);
if (!is_writable($dir)) ap_fail(500, 'The data folder is not writable: ' . $dir);

/* ---- validation: returns the cleaned value, or null when invalid ---------------------- */
function clean_settings($v) {
    if (!is_array($v) || count($v) > 60) return null;
    $out = [];
    foreach ($v as $k => $x) {
        if (!is_string($k) || !preg_match('/^[a-z][a-zA-Z0-9]{0,23}$/', $k)) return null;
        if (is_bool($x) || is_int($x) || is_float($x)) $out[$k] = $x;
        elseif (is_string($x) && strlen($x) <= 40) $out[$k] = $x;
        else return null;
    }
    return $out;
}
function clean_calibration($v) {
    if (!is_array($v)) return null;
    $out = [];
    foreach (['x0', 'x1', 'y0', 'y1'] as $k) {
        if (!isset($v[$k]) || !is_numeric($v[$k]) || $v[$k] < 0 || $v[$k] > 1) return null;
        $out[$k] = (float)$v[$k];
    }
    return $out['x1'] > $out['x0'] && $out['y1'] > $out['y0'] ? $out : null;
}
function clean_note($v)  { return is_string($v) && strlen($v) <= 100000 ? $v : null; }
function clean_tasks($v) {
    if (!is_array($v) || count($v) > 500) return null;
    $out = [];
    foreach ($v as $t) {
        if (!is_array($t) || !isset($t['text']) || !is_string($t['text']) || strlen($t['text']) > 300) return null;
        $out[] = ['text' => $t['text'], 'done' => !empty($t['done'])];
    }
    return $out;
}
$CLEAN = ['settings' => 'clean_settings', 'calibration' => 'clean_calibration', 'note' => 'clean_note', 'tasks' => 'clean_tasks'];

function read_doc($file) {
    if (!is_file($file)) return [];
    $j = json_decode((string)file_get_contents($file), true);
    return is_array($j) ? $j : [];
}
function public_doc($doc) { unset($doc['_meta']); return $doc; }

/* ---- GET -------------------------------------------------------------------------------- */
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $doc = read_doc($file);
    echo json_encode(['ok' => true, 'data' => (object)public_doc($doc), 'updated' => $doc['_meta']['updated'] ?? null]);
    exit;
}

/* ---- POST ------------------------------------------------------------------------------- */
if ($_SERVER['REQUEST_METHOD'] !== 'POST') ap_fail(405, 'Use GET or POST');
if (($_SERVER['HTTP_X_AIRPOINT'] ?? '') !== '1') ap_fail(400, 'Missing X-AirPoint header');
$raw = file_get_contents('php://input', false, null, 0, 400001);
if ($raw === false || strlen($raw) > 400000) ap_fail(413, 'Too much data');
$in = json_decode($raw, true);
if (!is_array($in) || !isset($in['set']) || !is_array($in['set'])) ap_fail(400, 'Expected {"set": {...}}');

$clean = [];
foreach ($in['set'] as $key => $value) {
    if (!isset($CLEAN[$key])) ap_fail(400, 'Unknown key: ' . (is_string($key) ? substr($key, 0, 30) : '?'));
    $v = $CLEAN[$key]($value);
    if ($v === null) ap_fail(400, 'Invalid value for ' . $key);
    $clean[$key] = $v;
}

$lock = fopen($dir . '/.lock', 'c');
if (!$lock || !flock($lock, LOCK_EX)) ap_fail(500, 'Could not lock the data file');
$doc = read_doc($file);
foreach ($clean as $k => $v) $doc[$k] = $v;
$doc['_meta'] = ['updated' => time(), 'app' => 'AirPoint', 'version' => 2];
$tmp = $dir . '/airpoint.json.' . bin2hex(random_bytes(4)) . '.tmp';
$ok = file_put_contents($tmp, json_encode($doc, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)) !== false && rename($tmp, $file);
if (!$ok) { @unlink($tmp); flock($lock, LOCK_UN); fclose($lock); ap_fail(500, 'Could not write the data file'); }
flock($lock, LOCK_UN); fclose($lock);

echo json_encode(['ok' => true, 'data' => (object)public_doc($doc), 'updated' => $doc['_meta']['updated']]);
