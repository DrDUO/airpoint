<?php
/* AirPoint · configuration
   Edit this file (not index.php). It is read by files.php and proxy.php.

   ---------------------------------------------------------------------------
   Folder not showing? Open  http://localhost/airpoint/files.php?action=roots  to see
   which folders AirPoint found. You can list a FULL path as a candidate, for example
        'music' => ['Music', "\xF0\x9F\x8E\xB5", ['C:/Users/dosum/Music', 'Music']],
   (forward slashes are easiest; C:\Users\dosum\Music also works)
   ---------------------------------------------------------------------------
   WAMP / Apache tip: if Apache runs as a Windows SERVICE it may run as SYSTEM,
   whose "home" is not yours. In that case set your real folder here, e.g.
        $HOME_OVERRIDE = 'C:/Users/YourName';
   or set an AIRPOINT_HOME environment variable.
   --------------------------------------------------------------------------- */
$HOME_OVERRIDE = '';

$home = $HOME_OVERRIDE ?: (getenv('AIRPOINT_HOME') ?: (getenv('USERPROFILE') ?: (getenv('HOME') ?: '')));
$home = rtrim(str_replace('\\', '/', $home), '/');

/* The folders AirPoint may SHOW (read-only). Each entry lists candidate sub-paths;
   the first one that exists is used. Add your own in 'extra_roots' below. */
$places = [
    'desktop'   => ['Desktop',   "\xF0\x9F\x96\xA5\xEF\xB8\x8F", ['Desktop', 'OneDrive/Desktop']],
    'documents' => ['Documents', "\xF0\x9F\x93\x84",             ['Documents', 'OneDrive/Documents']],
    'downloads' => ['Downloads', "\xE2\xAC\x87\xEF\xB8\x8F",     ['Downloads']],
    'pictures'  => ['Pictures',  "\xF0\x9F\x96\xBC\xEF\xB8\x8F", ['Pictures', 'OneDrive/Pictures']],
    'music'     => ['Music',     "\xF0\x9F\x8E\xB5",             ['Music']],
    'videos'    => ['Videos',    "\xF0\x9F\x8E\xAC",             ['Videos', 'Movies']],
];

$roots = [];
$tried = [];     // id => [ [path, exists], ... ]   (shown by files.php?action=diagnose)
if ($home !== '') {
    foreach ($places as $id => [$label, $icon, $candidates]) {
        foreach ($candidates as $c) {
            // a full path (C:\Users\you\Music, D:/Songs or /home/you/Music) is used as written;
            // anything else is looked for inside your home folder
            $isFull = preg_match('~^([A-Za-z]:[\\\\/]|/)~', $c) === 1;
            $p = $isFull ? rtrim(str_replace('\\', '/', $c), '/') : $home . '/' . $c;
            $tried[$id][] = ['path' => $p, 'exists' => is_dir($p)];
            if (is_dir($p)) { $roots[$id] = ['label' => $label, 'icon' => $icon, 'path' => $p]; break; }
        }
    }
}

/* Extra folders, e.g.  'projects' => ['label' => 'Projects', 'icon' => "\xF0\x9F\x92\xBB", 'path' => 'D:/Projects'], */
$extra_roots = [
];
foreach ($extra_roots as $id => $r) { $tried[$id][] = ['path' => $r['path'], 'exists' => is_dir($r['path'])]; if (is_dir($r['path'])) $roots[$id] = $r; }

return [
    // Where settings, calibration, notes and tasks are kept (one JSON file). Must be writable by PHP.
    'data_dir'       => getenv('AIRPOINT_DATA_DIR') ?: __DIR__ . '/data',
    // Host names AirPoint may be opened with (stops DNS-rebinding)
    'allow_hosts'    => ['localhost', '127.0.0.1', '[::1]', '::1'],
    'roots'          => $roots,
    'diag'           => ['home' => $home, 'home_exists' => $home !== '' && is_dir($home), 'tried' => $tried],
    'max_items'      => 600,        // entries returned per folder
    'max_text_bytes' => 40000,      // text preview size
    'hidden_names'   => ['desktop.ini', 'thumbs.db', '$recycle.bin', 'system volume information'],
];
