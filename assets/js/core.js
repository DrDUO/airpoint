/* ==========================================================================
   AirPoint · core
   Namespace, user settings, shared state and small helpers.
   Every other module hangs its public API off the global `AP` object.
   ========================================================================== */
(function () {
  'use strict';

  const AP = (window.AP = {
    act: {},        // named click actions, called from data-act="name" (see main.js)
    drag: [],       // drag handlers registered by apps (whiteboard, trainer …)
    tools: {}       // small tool apps register themselves here
  });

  AP.$ = (selector, root = document) => root.querySelector(selector);
  AP.$$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  AP.clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  /* ---- Settings ---------------------------------------------------------
     Everything here can be changed live in the Settings app. */
  AP.cfg = {
    // pointing
    smooth: 0.5,          // cursor smoothing: 0 = raw, 0.9 = very smooth
    snap: 0.5,            // magnetic pull towards the nearest target
    anchor: 'knuckle',    // landmark that steers the cursor: tip | knuckle | palm
    trackpad: true,       // "smart pointer": hand movement moves the cursor (relative)
    joy: false,           // joystick mode: distance from centre = cursor speed
    joyspd: 1,
    dz: 0.15,             // joystick dead zone
    // clicking (pinch language)
    pinch: 0.3,           // thumb-to-finger distance, in palm lengths, that counts as a pinch
    hold: 0.35,           // seconds a pinch is held before it becomes a drag
    dbl: 0.4,             // max seconds between two pinches for a double click
    // alternatives
    dwell: false,         // click by hovering
    knock: false,         // legacy: double "knock" of the index finger = click
    kw: 2, ks: 0.65,      // legacy knock window (s) and sensitivity
    // misc
    speak: true,          // read targets aloud
    fast: true,           // lighter hand model (legacy engine only)
    theme: 'auto'         // auto (follow the system) | light | dark
  };

  /* min / max used by the +/- steppers in Settings */
  AP.LIMITS = {
    smooth: [0, 0.9], snap: [0, 1], pinch: [0.15, 0.45], hold: [0.2, 0.8], dbl: [0.25, 0.7],
    kw: [0.8, 3.5], ks: [0.4, 0.85], dz: [0, 0.4], joyspd: [0.2, 3]
  };

  /* ---- Shared runtime state -------------------------------------------- */
  AP.state = {
    pos: { x: innerWidth / 2, y: innerHeight / 2 },   // smoothed cursor position
    tgt: { x: innerWidth / 2, y: innerHeight / 2 },   // where the cursor wants to be
    cur: { x: innerWidth / 2, y: innerHeight / 2 },   // cursor as drawn (after snapping)
    hover: null,          // element (or stand-in object) under the cursor
    hand: false,          // true once hand tracking runs
    paused: false,        // open palm held 1.5 s
    lastSeen: 0,          // last time a hand was visible
    pinchGlow: 0,         // 0..1 shown by the ring that shrinks as you pinch
    meter: { ri: 1, rm: 1 }, // live thumb-index / thumb-middle distances
    gesture: 'point',     // committed hand pose: point | scroll | fist | palm
    page: 0,              // landing page (0 = apps, 1 = dashboard)
    appId: null,
    calStep: -1,          // calibration step (-1 = not calibrating)
    deskOn: false,        // Electron: drive the real desktop cursor
    raw: { x: 0.5, y: 0.5 },                           // filtered hand position, 0..1
    reg: { x0: 0.15, x1: 0.85, y0: 0.15, y1: 0.85 }    // calibrated hand range
  };
  AP.shieldUntil = 0;                       // ignore clicks until this time (stops accidental double-activation)
  AP.shield = ms => { AP.shieldUntil = performance.now() + ms; };

  /* ---- Storage ------------------------------------------------------------
     Settings, calibration, notes and tasks live in ONE JSON file on your
     server (data/airpoint.json, written by data.php). If PHP cannot be
     reached the browser's localStorage is used instead, so nothing is lost.
       AP.store.get('note', '')            read (after AP.store.load())
       AP.store.set('note', 'text')        save (batched, ~0.4 s)
       AP.store.setNow('settings', cfg)    save and wait                      */
  const MIRROR = 'ap_store';
  AP.store = {
    data: {}, server: false, loaded: false, _queue: {}, _timer: 0,

    async load() {
      let local = {};
      try { local = JSON.parse(localStorage.getItem(MIRROR)) || {}; } catch (_) { /* empty */ }
      try {
        const res = await fetch('data.php', { cache: 'no-store' }), json = await res.json();
        if (json && json.ok) { this.server = true; this.data = json.data || {}; }
      } catch (_) { /* PHP not reachable */ }
      if (!this.server) this.data = local;
      else if (!Object.keys(this.data).length) {                       // first run with the file: bring over older browser data
        const old = this._legacy();
        const merged = Object.assign({}, local, old);
        if (Object.keys(merged).length) { this.data = merged; Object.keys(merged).forEach(k => { this._queue[k] = merged[k]; }); this.flush(); }
      }
      this._mirror();
      this.loaded = true;
      return this.data;
    },

    /* data saved by earlier versions straight into localStorage */
    _legacy() {
      const out = {}, get = k => { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } };
      const cfg = get('ap_cfg'), reg = get('ap_reg'), tasks = get('ap_tasks'), note = localStorage.getItem('ap_note');
      if (cfg && typeof cfg === 'object') out.settings = cfg;
      if (reg && reg.x1 > reg.x0) out.calibration = reg;
      if (Array.isArray(tasks)) out.tasks = tasks;
      if (note) out.note = note;
      return out;
    },

    get(key, fallback) { return key in this.data ? this.data[key] : fallback; },

    set(key, value) {
      this.data[key] = value; this._queue[key] = value; this._mirror();
      clearTimeout(this._timer);
      this._timer = setTimeout(() => this.flush(), 400);
    },
    setNow(key, value) { this.set(key, value); return this.flush(); },

    _mirror() { try { localStorage.setItem(MIRROR, JSON.stringify(this.data)); } catch (_) { /* private mode */ } },

    async flush() {
      clearTimeout(this._timer);
      const batch = this._queue; this._queue = {};
      if (!this.server || !Object.keys(batch).length) return !!this.server;
      try {
        const res = await fetch('data.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-AirPoint': '1' }, body: JSON.stringify({ set: batch }) });
        const json = await res.json();
        if (!json.ok) throw new Error(json.error || 'save failed');
        return true;
      } catch (e) {
        Object.assign(batch, this._queue); this._queue = batch;          // keep it and try again later
        this._timer = setTimeout(() => this.flush(), 5000);
        return false;
      }
    }
  };
  addEventListener('pagehide', () => { if (AP.store.server && Object.keys(AP.store._queue).length) { try { navigator.sendBeacon && fetch('data.php', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json', 'X-AirPoint': '1' }, body: JSON.stringify({ set: AP.store._queue }) }); } catch (_) { /* ignore */ } } });

  /* ---- Theme -------------------------------------------------------------- */
  AP.applyTheme = () => {
    const root = document.documentElement;
    if (AP.cfg.theme === 'light' || AP.cfg.theme === 'dark') root.dataset.theme = AP.cfg.theme; else delete root.dataset.theme;
    const btn = document.getElementById('themeBtn');
    if (btn) btn.textContent = 'Theme: ' + { auto: 'Auto', light: 'Light', dark: 'Dark' }[AP.cfg.theme];
  };
  AP.cycleTheme = () => {
    AP.cfg.theme = { auto: 'light', light: 'dark', dark: 'auto' }[AP.cfg.theme] || 'auto';
    AP.applyTheme(); AP.saveCfg();
  };
  AP.saveCfg = () => AP.store.set('settings', AP.cfg);

  /* ---- Feedback helpers ------------------------------------------------- */
  AP.log = text => {
    const line = document.createElement('div');
    line.textContent = '• ' + text;
    AP.$('#log').prepend(line);
    setTimeout(() => line.remove(), 4000);
  };

  let toastTimer = 0;
  AP.toast = text => {
    const el = AP.$('#toast');
    el.textContent = text;
    el.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.style.display = 'none'; }, 5000);
  };

  AP.speak = text => {
    if (AP.cfg.speak && window.speechSynthesis) {
      speechSynthesis.cancel();
      speechSynthesis.speak(new SpeechSynthesisUtterance(text));
    }
  };

  /* Human-readable name of whatever the cursor is over. */
  AP.nameOf = el => {
    if (!el) return 'Nothing';
    const prefix = el.ownerDocument && el.ownerDocument !== document && el.tagName === 'A' ? 'Link: ' : '';
    const label =
      (el.dataset && el.dataset.name) ||
      (el.getAttribute && el.getAttribute('aria-label')) ||
      el.title || el.alt || el.value ||
      (el.textContent || '').trim().slice(0, 40) || 'Control';
    return prefix + label;
  };

  AP.escape = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
})();
