<?php
/* AirPoint proxy: for LOCAL use on your own WAMP machine only (see lib/guard.php).
   Fetches a page, makes it embeddable, and points its images/styles back to the original site.
   Scripts are blocked on purpose (CSP header) so third-party code can never touch AirPoint. */
$CA = '';  // optional: full path to cacert.pem to turn on HTTPS certificate checking

require __DIR__ . '/lib/guard.php';
ap_guard();   // localhost peer + localhost Host header + same-origin only

function bad($c, $m) { http_response_code($c); header('Content-Type: text/plain'); exit($m); }

// Only public http(s) addresses: stops the proxy being used to reach your own network
function safe($url) {
  $p = parse_url($url);
  if (!$p || empty($p['host']) || !in_array(strtolower($p['scheme'] ?? ''), ['http', 'https'])) return false;
  $ip = filter_var($p['host'], FILTER_VALIDATE_IP) ? $p['host'] : gethostbyname($p['host']);
  return (bool) filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_NO_PRIV_RANGE | FILTER_FLAG_NO_RES_RANGE);
}

function resolve_url($base, $rel) {
  if (preg_match('#^https?://#i', $rel)) return $rel;
  $p = parse_url($base);
  $o = $p['scheme'] . '://' . $p['host'] . (isset($p['port']) ? ':' . $p['port'] : '');
  if (substr($rel, 0, 2) == '//') return $p['scheme'] . ':' . $rel;
  if ($rel !== '' && $rel[0] == '/') return $o . $rel;
  return $o . preg_replace('#/[^/]*$#', '/', $p['path'] ?? '/') . $rel;
}

$url = $_GET['url'] ?? '';
for ($i = 0; $i < 6; $i++) {              // follow up to 5 redirects, checking each one
  if (!safe($url)) bad(403, 'Blocked or invalid address');
  $ch = curl_init($url);
  curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => 1, CURLOPT_HEADER => 1, CURLOPT_FOLLOWLOCATION => 0,
    CURLOPT_TIMEOUT => 20, CURLOPT_ENCODING => '', CURLOPT_USERAGENT => 'Mozilla/5.0 (AirPoint)',
    CURLOPT_HTTPHEADER => ['Accept-Language: en'],
  ]);
  if ($CA) curl_setopt($ch, CURLOPT_CAINFO, $CA); else curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, 0);
  $r = curl_exec($ch);
  if ($r === false) bad(502, 'Fetch failed: ' . curl_error($ch));
  $code = curl_getinfo($ch, CURLINFO_HTTP_CODE);
  $hs = curl_getinfo($ch, CURLINFO_HEADER_SIZE);
  curl_close($ch);
  $head = substr($r, 0, $hs); $body = substr($r, $hs);
  if ($code >= 300 && $code < 400 && preg_match('/^Location:\s*(\S+)/mi', $head, $m)) { $url = resolve_url($url, $m[1]); continue; }
  break;
}

$ct = preg_match('/^Content-Type:\s*([^\r\n]+)/mi', $head, $m) ? $m[1] : 'application/octet-stream';
header('Content-Type: ' . $ct);
header("Content-Security-Policy: script-src 'none'; object-src 'none'");

if (stripos($ct, 'text/html') !== false) {
  $body = preg_replace('#<base\b[^>]*>#i', '', $body);
  $e = htmlspecialchars($url, ENT_QUOTES);
  $inj = '<base href="' . $e . '"><meta name="ap-url" content="' . $e . '">';
  $body = preg_match('#<head[^>]*>#i', $body)
    ? preg_replace_callback('#<head[^>]*>#i', function ($m) use ($inj) { return $m[0] . $inj; }, $body, 1)
    : $inj . $body;
}
echo $body;
