/* ==========================================================================
   AirPoint · apps
   App registry, the window manager, the context menu (right click) and the
   built-in apps: Photos · Music · Notes · Calculator · Calendar · Settings · Help
   ========================================================================== */
(function () {
  'use strict';
  const { $, cfg, state: S, escape } = AP;
  const win = (AP.winEl = $('#win'));
  const winPos = (AP.winPos = { x: 0, y: 0 });
  const redraw = () => { if (S.appId && !win.hidden) $('.wb').innerHTML = APPS.find(a => a.id === S.appId).html(); };   // re-render the current app

  /* ---- Notes -------------------------------------------------------------------- */
  const notesHtml = () => `<textarea id="ta" placeholder="Click here with a mouse, or use the keyboard below\u2026"></textarea>${AP.kb.html()}`;
  const notesInit = () => {
    const ta = $('#ta');
    ta.value = AP.store.get('note', '');
    ta.addEventListener('input', () => AP.store.set('note', ta.value));
    AP.kb.target = '#ta'; AP.kb.enter = () => { ta.value += '\n'; ta.dispatchEvent(new Event('input')); };
  };

  /* ---- Calculator ----------------------------------------------------------------- */
  let calc = '';
  const calcHtml = () => `<div id="cd" class="glass">${escape(calc) || '0'}</div><div class="calc">` +
    ['C', '\u00f7', '\u00d7', '\u232b', '7', '8', '9', '-', '4', '5', '6', '+', '1', '2', '3', '=', '0', '.'].map(k =>
      `<button class="btn ${/[\d.]/.test(k) ? 'ghost' : ''} tgt" data-act="calc" data-arg="${k}" data-name="${k}" ${k === '=' ? 'style="grid-row:span 2"' : ''}>${k}</button>`).join('') + '</div>';
  AP.act.calc = k => {
    if (k === 'C') calc = '';
    else if (k === '\u232b') calc = calc.slice(0, -1);
    else if (k === '=') {
      try {
        const expr = calc.replace(/\u00d7/g, '*').replace(/\u00f7/g, '/');
        if (/^[\d+\-*/. ()]+$/.test(expr) && expr) calc = String(+Function('"use strict";return (' + expr + ')')().toPrecision(12));
      } catch (_) { calc = 'Error'; }
    } else calc = (calc === 'Error' ? '' : calc) + k;
    const d = $('#cd'); if (d) d.textContent = calc || '0';
  };

  /* ---- Calendar ---------------------------------------------------------------------- */
  let monthShift = 0;
  const calendarHtml = () => {
    const now = new Date(), d = new Date(now.getFullYear(), now.getMonth() + monthShift, 1);
    const days = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    let cells = ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(x => `<div class="h">${x}</div>`).join('') + '<div></div>'.repeat(d.getDay());
    for (let i = 1; i <= days; i++) cells += `<div class="${monthShift === 0 && i === now.getDate() ? 't' : ''}">${i}</div>`;
    return `<div class="calhead"><button class="btn ghost tgt" data-act="calnav" data-arg="-1" data-name="Previous month">\u2039</button><b>${d.toLocaleString(undefined, { month: 'long', year: 'numeric' })}</b><button class="btn ghost tgt" data-act="calnav" data-arg="1" data-name="Next month">\u203a</button></div><div class="cal">${cells}</div>`;
  };
  AP.act.calnav = d => { monthShift += +d; redraw(); };

  /* ---- Settings ------------------------------------------------------------------------- */
  const ANCHORS = ['tip', 'knuckle', 'palm'];
  const fmtVal = v => (typeof v === 'number' ? String(Math.round(v * 100) / 100) : v);
  const stepRow = (key, title, hint, delta) => `<div class="set"><div>${title}<small>${hint}</small></div><div class="st"><button class="btn ghost tgt" data-act="cfgstep" data-arg="${key}|${-delta}" data-name="Decrease ${title}">\u2212</button><b>${fmtVal(cfg[key])}</b><button class="btn ghost tgt" data-act="cfgstep" data-arg="${key}|${delta}" data-name="Increase ${title}">+</button></div></div>`;
  const togRow = (key, title, hint) => `<div class="set"><div>${title}<small>${hint}</small></div><button class="btn ${cfg[key] ? '' : 'ghost'} tgt" data-act="cfgtog" data-arg="${key}" data-name="${title}">${cfg[key] ? 'On' : 'Off'}</button></div>`;
  const settingsHtml = () => `
    <h4 style="margin:0 0 4px;color:var(--amber)">Clicking</h4>
    ${stepRow('pinch', 'Pinch sensitivity', 'Higher = easier to trigger. Lower = fewer accidental clicks.', 0.03)}
    ${stepRow('hold', 'Hold to drag (seconds)', 'How long to hold a pinch before it becomes a drag.', 0.05)}
    ${stepRow('dbl', 'Double-click speed (seconds)', 'Two pinches within this time make a double click.', 0.05)}
    ${togRow('dwell', 'Dwell click', 'Hover on a target for 1.2 s to click it.')}
    ${togRow('knock', 'Knock click (older method)', 'Double-knock the index finger to click.')}
    <h4 style="margin:14px 0 4px;color:var(--amber)">Pointing</h4>
    <div class="set"><div>Pointer anchor<small>Which part of the hand steers the cursor. Knuckle stays still while you pinch.</small></div><button class="btn ghost tgt" data-act="cfganchor" data-name="Pointer anchor">${cfg.anchor}</button></div>
    ${stepRow('smooth', 'Smoothing', 'Steadier cursor, slightly slower.', 0.1)}
    ${stepRow('snap', 'Magnetic snapping', 'Pulls the cursor to nearby buttons.', 0.1)}
    ${togRow('trackpad', 'Smart pointer', 'Hand movement moves the cursor like a trackpad.')}
    ${togRow('joy', 'Joystick mode', 'Distance from the centre sets cursor speed.')}
    ${cfg.joy ? stepRow('joyspd', 'Joystick speed', '', 0.2) + stepRow('dz', 'Dead zone', '', 0.05) : ''}
    <h4 style="margin:14px 0 4px;color:var(--amber)">General</h4>
    ${togRow('speak', 'Voice', 'Reads out what the cursor is over.')}
    ${window.airpoint ? togRow('deskOn', 'Control the real desktop', 'Needs the AirPoint desktop app.') : ''}
    <div class="set"><div>Calibrate hand range<small>Point at four corners with your hand.</small></div><button class="btn tgt" data-act="calibrate" data-name="Calibrate">Start</button></div>
    <div class="set"><div>Reset all settings<small>Back to the defaults.</small></div><button class="btn ghost tgt" data-act="cfgreset" data-name="Reset settings">Reset</button></div>`;

  AP.act.cfgstep = arg => {
    const [key, d] = arg.split('|'), [lo, hi] = AP.LIMITS[key] || [0, 0.9];
    cfg[key] = Math.round(AP.clamp(cfg[key] + +d, lo, hi) * 100) / 100; AP.saveCfg(); redraw();
  };
  AP.act.cfgtog = key => {
    if (key === 'deskOn') S.deskOn = !S.deskOn; else cfg[key] = !cfg[key];
    if (key === 'deskOn') cfg.deskOn = S.deskOn;
    if (key === 'joy' && cfg.joy) cfg.trackpad = false;
    if (key === 'trackpad' && cfg.trackpad) cfg.joy = false;
    AP.hand.resetRelative(); AP.saveCfg(); redraw();
  };
  AP.act.theme = () => { AP.cycleTheme(); if (S.appId === 'set') redraw(); };
  AP.act.cfganchor = () => { cfg.anchor = ANCHORS[(ANCHORS.indexOf(cfg.anchor) + 1) % ANCHORS.length]; AP.saveCfg(); redraw(); };
  AP.act.cfgreset = async () => { await AP.store.setNow('settings', {}); await AP.store.setNow('calibration', { x0: 0.15, x1: 0.85, y0: 0.15, y1: 0.85 }); location.reload(); };
  AP.act.calibrate = () => AP.cal.start();

  /* ---- Help -------------------------------------------------------------------------------- */
  const helpHtml = () => `
    <table class="help-t">
      <tr><th>Action</th><th>Hand</th><th>Mouse (no camera)</th></tr>
      <tr><td><b>Point</b></td><td>Index finger out, other fingers curled</td><td>Move the mouse</td></tr>
      <tr><td><b>Click</b></td><td>Pinch thumb + index, release</td><td>Left click</td></tr>
      <tr><td><b>Double-click</b></td><td>Pinch twice quickly</td><td>Double click</td></tr>
      <tr><td><b>Right-click</b></td><td>Pinch thumb + middle finger, release</td><td>Right click</td></tr>
      <tr><td><b>Drag</b></td><td>Pinch, hold, then move</td><td>Press and move</td></tr>
      <tr><td><b>Scroll</b></td><td>Two fingers up, slide up / down</td><td>\u2014</td></tr>
      <tr><td><b>Zoom</b></td><td>Two fingers up, spread / close</td><td>\u2014</td></tr>
      <tr><td><b>Move window</b></td><td>Pinch the title bar and move (or make a fist)</td><td>Drag the title bar (or hold Shift)</td></tr>
      <tr><td><b>Switch screen</b></td><td>Open palm, swipe left / right</td><td>\u2190 \u2192 keys</td></tr>
      <tr><td><b>Pause / resume</b></td><td>Hold open palm for 1.5 s</td><td>\u2014</td></tr>
      <tr><td><b>Full screen</b></td><td>Double-click the title bar, or the Full button</td><td>F key or F11</td></tr>
    </table>
    <p style="font-size:12px;color:var(--mut)">Tips: keep your hand about an arm\u2019s length from the camera in good light. If clicks fire too easily or not at all, change <b>Pinch sensitivity</b> in Settings and test it in the <b>Gesture Trainer</b>.</p>`;

  /* ---- Registry ------------------------------------------------------------------------------- */
  const APPS = [
    { id: 'photos', n: 'Photos', i: '\ud83d\uddbc\ufe0f', c: '#f472b6,#a855f7', wide: true, html: AP.media.photos.html, init: AP.media.photos.init },
    { id: 'music', n: 'Music', i: '\ud83c\udfb5', c: '#34d399,#0ea5e9', wide: true, html: AP.media.music.html, init: AP.media.music.init },
    { id: 'notes', n: 'Notes', i: '\ud83d\udcdd', c: '#facc15,#f97316', html: notesHtml, init: notesInit },
    { id: 'calc', n: 'Calculator', i: '\ud83e\uddee', c: '#94a3b8,#475569', html: calcHtml },
    { id: 'web', n: 'Browser', i: '\ud83c\udf10', c: '#2f7bff,#0a4fd1', wide: true, html: AP.browser.html, init: AP.browser.init },
    { id: 'cal', n: 'Calendar', i: '\ud83d\udcc5', c: '#fb7185,#e11d48', html: calendarHtml },
    { id: 'files', n: 'Files', i: '\ud83d\udcc2', c: '#fbbf24,#d97706', wide: true, html: AP.files.html, init: AP.files.init },
    { id: 'board', n: 'Whiteboard', i: '\ud83c\udfa8', c: '#a78bfa,#6d28d9', wide: true, html: AP.tools.board.html, init: AP.tools.board.init },
    { id: 'timer', n: 'Timer', i: '\u23f1\ufe0f', c: '#38bdf8,#0369a1', html: AP.tools.timer.html, init: AP.tools.timer.init },
    { id: 'tasks', n: 'Tasks', i: '\u2705', c: '#4ade80,#15803d', html: AP.tools.tasks.html, init: AP.tools.tasks.init },
    { id: 'conv', n: 'Converter', i: '\ud83d\udd04', c: '#f0abfc,#a21caf', html: AP.tools.conv.html, init: AP.tools.conv.init },
    { id: 'train', n: 'Gesture Trainer', i: '\ud83d\udc46', c: '#ffc21a,#ea580c', wide: true, html: AP.tools.trainer.html, init: AP.tools.trainer.init },
    { id: 'help', n: 'Help', i: '\u2753', c: '#22d3ee,#0e7490', wide: true, html: helpHtml },
    { id: 'set', n: 'Settings', i: '\u2699\ufe0f', c: '#64748b,#1e293b', html: settingsHtml }
  ];
  AP.apps = APPS;

  /* ---- Window manager -------------------------------------------------------------------------- */
  const W = (AP.win = {});
  W.open = id => {
    const app = APPS.find(a => a.id === id);
    if (!app) return;
    AP.menu.hide();
    if (S.appId === 'web' && id !== 'web') exitFull();
    S.appId = id; winPos.x = winPos.y = 0; setWinPos(); AP.hand.resetZoom();
    win.className = 'glass' + (app.wide ? ' wide' : '');
    document.body.classList.remove('fullmode');
    win.innerHTML = `<div class="wh" data-dbl="maxwin" data-ctx="win" data-nosnap><h5>${app.i} ${app.n}</h5><div class="wbtns">
        <button class="x max tgt" data-act="full" data-name="Full screen">\u26f6</button>
        <button class="x tgt" data-act="close" data-name="Close window">\u2715</button></div></div>
      <div class="wb">${app.html()}</div>`;
    win.hidden = false; win.style.animation = 'none'; void win.offsetWidth; win.style.animation = '';
    if (app.init) app.init();
    AP.shield(450);                                    // the second click of a double-click must not hit the new window
    AP.log('Opened ' + app.n);
  };
  W.close = () => {
    if (S.appId === 'photos') AP.media.photos.leave();
    win.hidden = true; S.appId = null; AP.kb.target = null; AP.kb.enter = null; AP.kb.intercept = null;
    win.classList.remove('full'); document.body.classList.remove('fullmode'); exitFull();
    win.querySelectorAll('video,audio').forEach(m => m.pause());
    if (!S.hand) AP.hand.resetZoom();
  };
  const exitFull = () => { if (document.fullscreenElement && document.exitFullscreen) document.exitFullscreen().catch(() => {}); };
  /** Maximise the window. `real` also asks the browser for true full screen (only works from a real key press / click). */
  W.toggleFull = real => {
    if (win.hidden) return;
    const on = win.classList.toggle('full');
    document.body.classList.toggle('fullmode', on);
    if (real) {
      if (on && !document.fullscreenElement && document.documentElement.requestFullscreen) document.documentElement.requestFullscreen().catch(() => {});
      else if (!on) exitFull();
    }
  };
  function setWinPos() { win.style.setProperty('--wx', winPos.x + 'px'); win.style.setProperty('--wy', winPos.y + 'px'); }
  W.moveTo = (x, y) => { winPos.x = x; winPos.y = y; setWinPos(); };

  AP.act.app = id => { if (S.appId === id && !win.hidden) return; W.open(id); };
  AP.act.close = W.close;
  AP.act.full = () => W.toggleFull(true);
  AP.act.maxwin = () => W.toggleFull(false);

  /* ---- Landing page ------------------------------------------------------------------------------ */
  AP.renderGrid = () => {
    $('#grid').innerHTML = APPS.map(a => `<div class="icon tgt glass" data-act="app" data-arg="${a.id}" data-ctx="icon" data-name="${a.n}"><div class="g" style="background:linear-gradient(135deg,${a.c})">${a.i}</div><span>${a.n}</span></div>`).join('');
  };
  AP.goPage = n => {
    S.page = AP.clamp(n, 0, 1);
    $('#pages').style.transform = `translateX(${-S.page * 50}%)`;
    AP.log(S.page ? 'Dashboard' : 'Apps');
  };
  AP.act.pg = n => AP.goPage(+n);

  /* ---- Context menu (right click) --------------------------------------------------------------------- */
  const menuEl = $('#ctxm');
  let items = [], menuOpen = false;
  const winItems = () => [
    { label: win.classList.contains('full') ? 'Restore window' : 'Maximise window', run: () => W.toggleFull(false) },
    { label: 'Close window', danger: true, run: W.close }
  ];
  const pageItems = () => [
    { label: 'Back', run: () => AP.browser.back() }, { label: 'Forward', run: () => AP.browser.forward() },
    { label: 'Reload', run: () => AP.browser.reload() }
  ];
  const builders = {
    bg: () => [
      { label: 'Gesture Trainer', run: () => W.open('train') }, { label: 'Calibrate hand range', run: () => AP.cal.start() },
      { label: 'Change theme', run: () => AP.act.theme() }, { label: 'Settings', run: () => W.open('set') }, { label: 'Help', run: () => W.open('help') }
    ],
    icon: i => [{ label: 'Open ' + (APPS.find(a => a.id === i.d.arg) || {}).n, run: () => W.open(i.d.arg) },
      { label: 'Open maximised', run: () => { W.open(i.d.arg); W.toggleFull(false); } }],
    win: () => winItems(),
    winbody: () => (S.appId === 'files' ? AP.files.menuBackground() : S.appId === 'photos' ? AP.media.photos.menuBackground() : S.appId === 'music' ? AP.media.music.menuBackground() : []).concat(S.appId === 'web' ? pageItems() : [], winItems()),
    page: () => pageItems().concat([{ label: 'Full screen', run: () => W.toggleFull(true) }]),
    link: i => [{ label: 'Open link', run: () => AP.browser.go(i.href) },
      { label: 'Copy link address', run: () => (navigator.clipboard ? navigator.clipboard.writeText(i.href) : Promise.reject()).then(() => AP.toast('Link copied'), () => AP.toast(i.href)) }].concat(pageItems()),
    file: i => AP.files.menuFor(+i.d.idx),
    task: i => AP.tools.tasks.menuFor(+i.d.idx),
    trainer: () => AP.tools.trainer.menuFor(),
    photo: i => AP.media.photos.menuFor(i.d),
    track: i => AP.media.music.menuFor(i.d),
    board: () => [{ label: 'Clear board', run: () => AP.tools.board.clear() }, { label: 'Save as PNG', run: AP.act.bsave }]
  };

  AP.menu = {
    isOpen: () => menuOpen,
    show(kind, info, x, y) {
      items = (builders[kind] || builders.bg)(info || {});
      if (!items.length) return this.hide();
      menuEl.innerHTML = items.map((it, i) => `<button class="btn ghost tgt ${it.danger ? 'danger' : ''}" data-act="ctxi" data-arg="${i}" data-name="${escape(it.label)}">${escape(it.label)}</button>`).join('');
      menuEl.style.display = 'flex'; menuOpen = true;
      const r = menuEl.getBoundingClientRect();
      menuEl.style.left = AP.clamp(x, 6, innerWidth - r.width - 6) + 'px';
      menuEl.style.top = AP.clamp(y, 6, innerHeight - r.height - 6) + 'px';
      AP.shield(350);
    },
    hide() { menuEl.style.display = 'none'; menuOpen = false; },
    /** Choose the right menu for whatever is under the cursor. */
    openFor(el, x, y) {
      if (el && el.ownerDocument !== document) {                         // an element inside the proxied web page
        const a = el.closest && el.closest('a[href]');
        return this.show(a ? 'link' : 'page', { href: a ? a.href : '', name: AP.nameOf(el) }, x, y);
      }
      const host = el && el.closest && el.closest('[data-ctx]');
      if (host) return this.show(host.dataset.ctx, { el: host, d: host.dataset }, x, y);
      if (el && el.closest && el.closest('#win')) return this.show('winbody', {}, x, y);
      this.show('bg', {}, x, y);
    }
  };
  AP.act.ctxi = i => { const it = items[+i]; AP.menu.hide(); if (it) it.run(); };
  AP.menu.hide();

  /* ---- Window-body drag (registered like any other drag target) ------------------------------------------ */
  AP.apps.byId = id => APPS.find(a => a.id === id);
})();
