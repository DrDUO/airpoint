<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="description" content="AirPoint is touchless gesture control: point, click, double-click, right-click, drag, scroll and zoom with just your hand and a webcam. Includes a gesture-driven browser, file explorer, whiteboard and more." />
<meta name="keywords" content="AirPoint, gesture control, touchless, hand tracking, MediaPipe, webcam, air mouse, pinch to click, accessibility, human-computer interaction" />
<meta name="author" content="Dosumu Ololade"/>
<meta name="theme-color" content="#050a1c">
<title>AirPoint · Touchless Gesture Control</title>
<link rel="icon" type="image/png" href="assets/img/favicon.png">
<link rel="apple-touch-icon" href="assets/img/icon-192.png">
<script>
  /* apply the saved theme before the first paint (no flash). The real value comes from data.php later. */
  try {
    var s = JSON.parse(localStorage.getItem('ap_store') || '{}').settings;
    if (s && (s.theme === 'light' || s.theme === 'dark')) document.documentElement.dataset.theme = s.theme;
  } catch (e) {}
</script>
<link rel="stylesheet" href="assets/css/style.css">
</head>
<body>
<div class="orb orb-a"></div><div class="orb orb-b"></div>

<div class="container">
  <header>
    <div class="brand">
      <div class="logo">
        <img class="logo-light" src="assets/img/logo.png" alt="AirPoint – touchless gesture control" width="142" height="50">
        <img class="logo-dark" src="assets/img/logo-dark.png" alt="" width="142" height="50" aria-hidden="true">
      </div>
      <div class="pill glass" id="mode">Mouse demo mode</div>
    </div>
    <div class="row">
      <button class="btn ghost tgt" data-act="theme" data-name="Change theme" id="themeBtn">Theme: Auto</button>
      <button class="btn ghost tgt" data-act="pg" data-arg="0" data-name="Apps screen">Apps</button>
      <button class="btn ghost tgt" data-act="pg" data-arg="1" data-name="Dashboard screen">Dashboard</button>
    </div>
  </header>

  <main class="scene">
    <div class="pages" id="pages">
      <section class="page"><div class="grid" id="grid"></div></section>

      <section class="page">
        <div class="dash">
          <div class="card glass"><h6>Time</h6><div id="clock">--:--</div><div id="date" style="color:var(--mut)"></div></div>
          <div class="card glass"><h6>Gesture language</h6><ul>
            <li><b>Click</b> · pinch thumb + index</li>
            <li><b>Double-click</b> · pinch twice</li>
            <li><b>Right-click</b> · pinch thumb + middle</li>
            <li><b>Drag</b> · pinch, hold, move</li>
            <li><b>Scroll / zoom</b> · two fingers</li>
            <li><b>Switch screen</b> · open-palm swipe</li>
          </ul></div>
          <div class="card glass"><h6>Quick tools</h6><div class="quick">
            <button class="btn tgt" data-act="app" data-arg="files" data-name="Files">📂 Files</button>
            <button class="btn tgt" data-act="app" data-arg="board" data-name="Whiteboard">🎨 Whiteboard</button>
            <button class="btn tgt" data-act="app" data-arg="timer" data-name="Timer">⏱️ Timer</button>
            <button class="btn tgt" data-act="app" data-arg="tasks" data-name="Tasks">✅ Tasks</button>
            <button class="btn tgt" data-act="app" data-arg="conv" data-name="Converter">🔄 Converter</button>
            <button class="btn tgt" data-act="app" data-arg="train" data-name="Gesture Trainer">👆 Trainer</button>
          </div></div>
        </div>
      </section>
    </div>
  </main>
</div>

<!-- Heads-up display -->
<div class="dock"><div class="hud glass" style="pointer-events:auto">
  <div><small>Gesture</small><strong id="gs">Pointing</strong></div>
  <div><small>Target</small><strong id="tg">Nothing</strong></div>
  <div><small>Pointer</small><strong id="md">Smart</strong></div>
  <div><small>Speed</small><strong id="fps">—</strong></div>
  <div><small>Pinch</small><div id="pinchMeter"><i></i><b></b></div></div>
  <button class="btn tgt" data-act="camera" data-name="Enable camera">🎥 Enable camera</button>
  <button class="btn ghost tgt" data-act="calibrate" data-name="Calibrate">Calibrate</button>
</div></div>

<!-- Camera preview, joystick, messages -->
<div id="cam" class="glass"><canvas id="cv" width="320" height="240"></canvas></div>
<video id="vid" playsinline muted hidden></video>
<div id="joy"><i></i><b></b></div>
<div id="log"></div>
<div id="toast" class="glass"></div>
<div id="warn">Hand not visible</div>

<!-- Window and overlays -->
<section id="win" class="glass" hidden></section>
<div id="ctxm" class="glass"></div>
<div id="calov"><div id="caltgt"></div><div id="caltxt"></div></div>

<!-- Cursor -->
<div id="pr"></div><div id="cur"></div><div id="dot"></div>

<footer class="footer">
  <b>AirPoint</b> &middot; &copy; <?= date('Y') ?> <em>Powered by <a href="https://dosumuololade.netlify.app" style="text-decoration:none; font-weight:bold;" target="_blank">DUO</a></em>. All Right Reserved
</footer>

<script src="https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/hands.js" crossorigin="anonymous"></script>
<script src="assets/js/core.js"></script>
<script src="assets/js/click-engine.js"></script>
<script src="assets/js/hand-tracking.js"></script>
<script src="assets/js/browser-app.js"></script>
<script src="assets/js/files-app.js"></script>
<script src="assets/js/media-apps.js"></script>
<script src="assets/js/tools.js"></script>
<script src="assets/js/apps.js"></script>
<script src="assets/js/main.js"></script>
</body>
</html>
