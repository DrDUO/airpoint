/* ==========================================================================
   AirPoint · hand tracking
   Camera → MediaPipe landmarks → pose → cursor + pinch samples for the
   click engine.  Poses:  point · scroll (two fingers) · fist · palm
   ========================================================================== */
(function () {
  'use strict';
  const { $, cfg, state: S, clamp } = AP;

  const preview = $('#cv'), pctx = preview.getContext('2d'), video = $('#vid');

  /* distance helper – the camera image is 4:3, so x is stretched to keep it isotropic */
  const D = (a, b) => Math.hypot((a.x - b.x) * 1.333, a.y - b.y);

  // A hand pose that looks like a fist but whose index finger is still clearly out is a
  // pinch posture (index curled to the thumb), not a fist. Raise to be stricter.
  const FIST_FINGER_MIN = 0.5;

  const hand = (AP.hand = {
    JOY: { vx: 0, vy: 0 },   // joystick velocity (px/s), read by the main loop
    twoMode: null,           // two-finger gesture: 'zoom' | 'scroll' | null
    scrY: 0,
    rewind
  });

  /* ---- One-Euro filter ----------------------------------------------------
     Heavy smoothing when the hand is slow (precision), almost none when it
     moves fast (no lag). */
  const BETA = 14;
  const fx = { x: null, dx: 0, t: 0 }, fy = { x: null, dx: 0, t: 0 };
  const minCutoff = () => 1.5 - cfg.smooth * 1.2;
  const lowpass = (a, x, prev) => a * x + (1 - a) * prev;
  const alpha = (cutoff, dt) => 1 / (1 + 1 / (2 * Math.PI * cutoff) / dt);
  function oneEuro(f, x, t) {
    if (f.x === null) { f.x = x; f.dx = 0; f.t = t; return x; }
    const dt = Math.max(0.001, (t - f.t) / 1000);
    f.t = t;
    f.dx = lowpass(alpha(1, dt), (x - f.x) / dt, f.dx);
    f.x = lowpass(alpha(minCutoff() + BETA * Math.abs(f.dx), dt), x, f.x);
    return f.x;
  }

  /* ---- Pose analysis ------------------------------------------------------ */
  const palmPoint = lm => {            // wrist + knuckle centre: does not move when you pinch
    let x = 0, y = 0;
    [0, 5, 9, 13, 17].forEach(i => { x += lm[i].x; y += lm[i].y; });
    return { x: x / 5, y: y / 5 };
  };

  function analyze(lm) {
    const extended = (tip, pip) => D(lm[tip], lm[0]) > D(lm[pip], lm[0]) * 1.05;
    const I = extended(8, 6), M = extended(12, 10), R = extended(16, 14), K = extended(20, 18);
    const plen = D(lm[0], lm[9]) || 0.001;                       // palm length = unit of measure
    let pose = 'point';
    if (!I && !M && !R && !K) pose = 'fist';
    else if (I && M && !R && !K) pose = 'scroll';
    else if (I && M && R && K) pose = 'palm';
    return {
      lm, I, M, R, K, plen, pose,
      c: palmPoint(lm),
      ri: D(lm[4], lm[8]) / plen,       // thumb ↔ index tip   (index pinch  = click)
      rm: D(lm[4], lm[12]) / plen,      // thumb ↔ middle tip  (middle pinch = right click)
      f: D(lm[8], lm[5]) / plen,        // index length vs palm: straight ≈ 1, tightly bent ≪ 1
      s: D(lm[8], lm[12]) / plen        // gap between index and middle tips (zoom)
    };
  }

  /* ---- Cursor modes --------------------------------------------------------
     absolute : hand position = screen position (needs calibration)
     smart    : hand movement moves the cursor, faster hand = bigger steps; open palm lifts the "mouse"
     joystick : distance from the centre of your range sets the cursor speed */
  let prevR = null, joyAct = false;
  const joyEl = $('#joy'), joyDot = joyEl.querySelector('b'), joyZone = joyEl.querySelector('i');
  hand.resetRelative = () => { prevR = null; hand.JOY.vx = hand.JOY.vy = 0; joyAct = false; };
  const modeName = () => (cfg.joy ? 'Joystick' : cfg.trackpad ? 'Smart' : 'Absolute');

  function joystickUI(ux, uy) {
    const r = Math.hypot(ux, uy) || 1, k = Math.min(1, r) / r * 45;
    joyDot.style.transform = `translate(${ux * k}px,${uy * k}px)`;
    joyZone.style.width = joyZone.style.height = cfg.dz * 90 + 'px';
  }

  function track(x, y, pose, frozen, t) {
    const reg = S.reg, JOY = hand.JOY;
    if (cfg.joy) {
      const ux = (x - (reg.x0 + reg.x1) / 2) / ((reg.x1 - reg.x0) / 2);
      const uy = (y - (reg.y0 + reg.y1) / 2) / ((reg.y1 - reg.y0) / 2);
      const r = Math.hypot(ux, uy);
      joystickUI(ux, uy);
      if (!joyAct && r > cfg.dz * 1.25) joyAct = true; else if (joyAct && r < cfg.dz * 0.8) joyAct = false;
      if (frozen || pose === 'palm' || !joyAct) { JOY.vx = JOY.vy = 0; return; }
      const m = clamp((r - cfg.dz) / (1 - cfg.dz), 0, 1.4), k = Math.pow(m, 1.6) / r * cfg.joyspd * 1.7;
      JOY.vx = ux * k * innerWidth; JOY.vy = uy * k * innerHeight;
      return;
    }
    JOY.vx = JOY.vy = 0;
    if (cfg.trackpad) {
      if (frozen || pose === 'palm') { prevR = { x, y, t }; return; }
      if (prevR) {
        const dt = Math.max(0.001, (t - prevR.t) / 1000), dx = x - prevR.x, dy = y - prevR.y;
        const gain = 0.5 + Math.min(2.5, Math.hypot(dx * 1.333, dy) / dt * 4);
        S.tgt.x = clamp(S.tgt.x + dx * innerWidth / (reg.x1 - reg.x0) * gain, 0, innerWidth);
        S.tgt.y = clamp(S.tgt.y + dy * innerHeight / (reg.y1 - reg.y0) * gain, 0, innerHeight);
      }
      prevR = { x, y, t };
      return;
    }
    if (!frozen) {
      S.tgt.x = clamp((x - reg.x0) / (reg.x1 - reg.x0), 0, 1) * innerWidth;
      S.tgt.y = clamp((y - reg.y0) / (reg.y1 - reg.y0), 0, 1) * innerHeight;
    }
  }

  /* ---- Position history: lets a click land where you AIMED ---------------- */
  const PHist = [];
  function rewind(t) {
    for (let i = PHist.length - 1; i >= 0; i--) {
      if (PHist[i].t <= t) { S.tgt.x = PHist[i].x; S.tgt.y = PHist[i].y; return; }
    }
  }

  /* ---- Legacy "double knock" click (off by default, Settings → Knock click) */
  const KN = { state: 'up', t0: 0, tl: 0, fRef: 0, deep: false, list: [], holdUntil: 0, lastClick: 0, p0: null };
  function knock(a, tn, allowed) {
    const dt = Math.min(0.2, (tn - (KN.tl || tn)) / 1000); KN.tl = tn;
    KN.fRef = Math.max(a.f, KN.fRef - 0.08 * dt);                 // adaptive "finger fully straight" level
    const f = a.f, start = Math.min(0.9, cfg.ks + 0.15) * KN.fRef, deepLevel = cfg.ks * KN.fRef, back = 0.88 * KN.fRef;
    KN.list = KN.list.filter(t => tn - t < cfg.kw * 1000);
    if (!allowed) { KN.state = 'up'; return false; }
    if (KN.state === 'up') {
      if (f < start) { KN.state = 'dip'; KN.t0 = tn; KN.deep = false; KN.p0 = { x: a.c.x, y: a.c.y }; rewind(tn - 130); }
    } else if (KN.state === 'dip') {
      if (f < deepLevel) KN.deep = true;
      if (f >= back) {
        const dur = tn - KN.t0, moved = Math.hypot((a.c.x - KN.p0.x) * 1.333, a.c.y - KN.p0.y) / a.plen;
        KN.state = 'up'; KN.holdUntil = tn + 120;
        if (KN.deep && dur >= 50 && dur <= 450 && moved < 0.6 && (!KN.list.length || tn - KN.list[KN.list.length - 1] > 150)) {
          KN.list.push(tn);
          if (KN.list.length >= 2 && tn - KN.lastClick > 350) { KN.list.length = 0; KN.lastClick = tn; return true; }
        }
      } else if (tn - KN.t0 > 450) KN.state = 'held';
    } else if (KN.state === 'held' && f >= back) KN.state = 'up';
    return false;
  }

  /* ---- Two-finger gesture: spread/close = zoom, slide = scroll ------------- */
  let tw = null, zoomNow = 1, zoomSent = 1, zoomT = 0;
  hand.resetZoom = () => { zoomNow = zoomSent = 1; };

  function applyZoom(z) {
    if (AP.browser) AP.browser.zoom(z);
    const win = AP.winEl;
    const el = win.hidden ? null : win.querySelector('.big, .zoomable');
    if (el) el.style.transform = `scale(${z})`;
  }

  hand.applyScroll = function () {          // called every animation frame
    if (S.gesture !== 'scroll' || hand.twoMode !== 'scroll') return;
    const el = document.elementFromPoint(S.pos.x, S.pos.y), dy = (S.pos.y - hand.scrY) * 2.5;
    if (el && el.id === 'fr') AP.browser.scroll(dy);
    else { const w = el && el.closest('.wb'); if (w) w.scrollTop += dy; }
    hand.scrY = S.pos.y;
  };

  /* ---- Per-frame processing ---------------------------------------------- */
  let fpsCount = 0, inferMs = 0, palmSince = 0, palmDone = false, candidate = 'point', candSince = 0;
  const swipeHist = []; let swipeAt = 0;
  const meterFill = $('#pinchMeter i'), meterMark = $('#pinchMeter b');
  setInterval(() => { if (S.hand) { $('#fps').textContent = fpsCount + ' fps · ' + Math.round(inferMs) + ' ms'; fpsCount = 0; } }, 1000);

  function noHand() {
    $('#gs').textContent = 'No hand';
    AP.$('#cur').classList.add('lost');
    AP.$('#cur').classList.remove('armed');
    fx.x = null; fy.x = null; prevR = null; tw = null; hand.twoMode = null;
    hand.JOY.vx = hand.JOY.vy = 0; KN.list.length = 0; KN.state = 'up';
    AP.engine.update({ t: performance.now(), ok: false });
  }

  function onResults(r) {
    pctx.drawImage(r.image, 0, 0, preview.width, preview.height); fpsCount++;
    const lm = r.multiHandLandmarks && r.multiHandLandmarks[0], tn = performance.now();
    $('#md').textContent = modeName();
    joyEl.style.display = cfg.joy ? 'block' : 'none';
    if (!lm) return noHand();

    pctx.fillStyle = '#ffc21a';
    lm.forEach(p => { pctx.beginPath(); pctx.arc(p.x * preview.width, p.y * preview.height, 3, 0, 7); pctx.fill(); });
    S.lastSeen = tn;
    const cursor = $('#cur');
    cursor.classList.toggle('lost', S.paused);

    const a = analyze(lm);
    let pose = a.pose;
    S.meter.ri = a.ri; S.meter.rm = a.rm;

    // hold an open palm for 1.5 s to pause / resume
    if (pose === 'palm') {
      if (!palmSince) palmSince = tn;
      else if (!palmDone && tn - palmSince > 1500) {
        palmDone = true; S.paused = !S.paused; cursor.classList.toggle('lost', S.paused);
        AP.toast(S.paused ? 'Paused. Hold your open palm for 1.5 s to resume' : 'Resumed');
      }
    } else { palmSince = 0; palmDone = false; }

    if (S.paused) {
      AP.engine.update({ t: tn, ok: false });
      hand.JOY.vx = hand.JOY.vy = 0; KN.list.length = 0; KN.state = 'up';
      $('#gs').textContent = pose === 'palm' ? 'Paused · hold palm to resume' : 'Paused';
      fx.x = null; fy.x = null; prevR = null; S.pinchGlow = 0;
      return;
    }

    // A pinch curls the index finger, which can look like a fist. Only a TIGHT curl is a fist.
    const nearPinch = a.ri < cfg.pinch * 1.5 || a.rm < cfg.pinch * 1.5 || AP.engine.pressed;
    if (pose === 'fist' && nearPinch && a.f > FIST_FINGER_MIN) pose = 'point';
    if (pose === 'fist' && KN.state === 'dip') pose = 'point';       // the dip of a legacy knock is not a fist

    // pointer: fingertip, knuckle or palm, steadied by the One-Euro filter
    const anchor = cfg.anchor === 'palm' ? a.c : cfg.anchor === 'knuckle' ? lm[5] : lm[8];
    const px = oneEuro(fx, 1 - anchor.x, tn), py = oneEuro(fy, anchor.y, tn);
    S.raw = { x: px, y: py };

    // a pose must hold briefly before it takes over (a fist needs half a second, so a pinch can never trigger it)
    if (pose !== S.gesture) {
      if (pose !== candidate) { candidate = pose; candSince = tn; }
      else if (tn - candSince >= (pose === 'fist' ? 520 : 100)) { AP.setGesture(pose); candidate = pose; }
    } else candidate = pose;

    // two fingers: spread/close = zoom, slide up/down = scroll. Whichever you do first wins until you lower the fingers.
    if (S.gesture === 'scroll') {
      const sf = tw ? tw.sf * 0.6 + a.s * 0.4 : a.s;
      if (!tw) tw = { s0: sf, y0: a.c.y, sf, sL: 0, z0: zoomNow }; else tw.sf = sf;
      if (!hand.twoMode) {
        if (Math.abs(sf - tw.s0) > 0.12) { hand.twoMode = 'zoom'; tw.sL = sf; tw.z0 = zoomNow; }
        else if (Math.abs(a.c.y - tw.y0) / a.plen > 0.35) { hand.twoMode = 'scroll'; hand.scrY = S.pos.y; }
      }
      if (hand.twoMode === 'zoom') {
        const z = clamp(tw.z0 * Math.exp(1.4 * (sf - tw.sL)), 0.5, 3);
        zoomNow = zoomNow * 0.6 + z * 0.4;
        if (Math.abs(zoomNow - zoomSent) > 0.02 && tn - zoomT > 60) { zoomT = tn; zoomSent = zoomNow; applyZoom(zoomNow); }
        $('#gs').textContent = 'Zoom · ' + Math.round(zoomNow * 100) + '%';
      } else $('#gs').textContent = hand.twoMode === 'scroll' ? 'Scroll' : 'Two fingers · spread = zoom, slide = scroll';
    } else { tw = null; hand.twoMode = null; }

    // legacy double-knock click
    if (cfg.knock && knock(a, tn, pose === 'point' && S.gesture === 'point')) AP.actions.click(S.cur, true);

    // pinch language: index pinch = click / double / drag, middle pinch = right click
    AP.engine.update({ t: tn, ri: a.ri, rm: a.rm, ok: pose === 'point' && S.gesture !== 'scroll' });
    S.pinchGlow = AP.engine.pressed ? 0 : clamp((cfg.pinch * 2.2 - a.ri) / (cfg.pinch * 1.2), 0, 1);

    const frozen = KN.state === 'dip' || tn < KN.holdUntil || hand.twoMode === 'zoom' || AP.engine.holding(tn);
    track(px, py, pose, frozen, tn);
    PHist.push({ t: tn, x: S.tgt.x, y: S.tgt.y });
    while (PHist.length && tn - PHist[0].t > 700) PHist.shift();

    // live pinch meter in the HUD
    meterFill.style.width = clamp(1 - (a.ri - 0.08) / 0.82, 0, 1) * 100 + '%';
    meterMark.style.left = clamp(1 - (cfg.pinch - 0.08) / 0.82, 0, 1) * 100 + '%';

    // open-palm swipe = switch screen
    swipeHist.push({ t: tn, x: 1 - lm[9].x });
    while (swipeHist.length && tn - swipeHist[0].t > 350) swipeHist.shift();
    if (pose === 'palm' && tn > swipeAt && swipeHist.length > 3) {
      const dx = swipeHist[swipeHist.length - 1].x - swipeHist[0].x;
      if (Math.abs(dx) > 0.28) { AP.goPage(S.page + (dx < 0 ? 1 : -1)); swipeAt = tn + 900; swipeHist.length = 0; }
    }
  }

  /* ---- Camera + models -----------------------------------------------------
     Engine 1: MediaPipe Tasks (GPU, always the newest camera frame).
     Engine 2: the older Hands library as a fallback. */
  const TASKS = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
  const MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';

  async function startTasks() {
    const { FilesetResolver, HandLandmarker } = await import(TASKS + '/vision_bundle.mjs');
    const fileset = await FilesetResolver.forVisionTasks(TASKS + '/wasm');
    const make = delegate => HandLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numHands: 1,
      minHandDetectionConfidence: 0.6, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5
    });
    let landmarker, device = 'GPU';
    try { landmarker = await make('GPU'); } catch (_) { landmarker = await make('CPU'); device = 'CPU'; }
    let lastTime = -1;
    const next = () => ('requestVideoFrameCallback' in video ? video.requestVideoFrameCallback(step) : requestAnimationFrame(step));
    function step() {
      if (video.readyState >= 2 && video.currentTime !== lastTime) {
        lastTime = video.currentTime;
        try {
          const t0 = performance.now(), res = landmarker.detectForVideo(video, t0);
          inferMs = performance.now() - t0;
          onResults({ image: video, multiHandLandmarks: res.landmarks || [] });
        } catch (e) { console.warn(e); }
      }
      next();
    }
    next();
    return 'new engine (' + device + ')';
  }

  async function startLegacy() {
    if (typeof Hands === 'undefined') throw new Error('no hand-tracking engine could be loaded');
    const h = new Hands({ locateFile: f => `https://cdn.jsdelivr.net/npm/@mediapipe/hands@0.4.1675469240/${f}` });
    h.setOptions({ maxNumHands: 1, modelComplexity: cfg.fast ? 0 : 1, minDetectionConfidence: 0.6, minTrackingConfidence: 0.5 });
    window.HH = h; h.onResults(onResults); await h.initialize();
    if ('requestVideoFrameCallback' in video) {
      const step = async () => { const t0 = performance.now(); await h.send({ image: video }); inferMs = performance.now() - t0; video.requestVideoFrameCallback(step); };
      video.requestVideoFrameCallback(step);
    } else (async function loop() { const t0 = performance.now(); await h.send({ image: video }); inferMs = performance.now() - t0; requestAnimationFrame(loop); })();
    return 'fallback engine';
  }

  hand.start = async function () {
    if (S.hand) return;
    try {
      video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, frameRate: { ideal: 60 } } });
      await video.play();
      let engine;
      try { engine = await startTasks(); } catch (e1) { console.warn('New engine unavailable, using fallback:', e1); engine = await startLegacy(); }
      S.hand = true;
      $('#cam').style.display = 'block';
      $('#mode').textContent = 'Hand tracking · ' + engine;
      AP.toast('Point with your index finger. Pinch thumb + index to click, thumb + middle to right-click. Practise in the Gesture Trainer.');
    } catch (err) {
      if (video.srcObject) video.srcObject.getTracks().forEach(t => t.stop());
      AP.toast('Camera/model unavailable here (' + err.message + '). Staying in mouse demo mode.');
    }
  };

  /* test hook: feed landmarks directly (used by the automated browser tests) */
  hand._feed = onResults;
  hand._analyze = analyze;
})();
