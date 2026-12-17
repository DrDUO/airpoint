/* ==========================================================================
   AirPoint · main
   Wires everything together:
     click engine → actions (click / double / context / drag)
     animation-frame loop (cursor, snapping, hover, dwell)
     mouse demo mode, keyboard shortcuts, calibration, start-up
   ========================================================================== */
(function () {
  'use strict';
  const { $, $$, cfg, state: S, clamp } = AP;
  const cursor = $('#cur'), dot = $('#dot'), ring = $('#pr'), tip = $('#tg'), warn = $('#warn');

  /* ---- Firing events at the thing under the cursor ------------------------------ */
  AP.fire = {
    click(el) { if (el.apClick) el.apClick(); else el.click(); },
    dbl(el) {
      if (el.apDbl) return el.apDbl();
      const view = (el.ownerDocument && el.ownerDocument.defaultView) || window;
      el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, view, detail: 2 }));
    },
    ctx(el, x, y) { if (el && el.apCtx) el.apCtx(x, y); else AP.menu.openFor(el, x, y); }
  };
  const underCursor = () => S.hover || document.elementFromPoint(S.cur.x, S.cur.y);
  const isBridgedFrame = el => !!el && el.id === 'fr' && !!el.dataset.bridge;
  const trainerNote = name => { if (S.appId === 'train') AP.tools.trainer.note(name); };

  /* ---- Actions: what each gesture does ---------------------------------------------- */
  let windowDrag = null, activeDrag = null;

  AP.actions = {
    click() {
      if (S.calStep >= 0) { AP.cal.hit(); return true; }
      if (S.deskOn && window.airpoint) { window.airpoint.click(); return true; }
      if (performance.now() < AP.shieldUntil) return false;
      ripple(S.cur.x, S.cur.y, 'var(--amber)');
      const el = S.hover;
      if (!el) {
        AP.menu.hide();
        const u = document.elementFromPoint(S.cur.x, S.cur.y);
        if (u && u.id === 'fr' && u.dataset.bridge) AP.browser.sendGesture('click');     // a plain click on a bridged page
        return true;
      }
      AP.log('Click: ' + AP.nameOf(el));
      AP.fire.click(el);
      trainerNote('Click');
      return true;
    },
    dblclick() {
      if (S.deskOn && window.airpoint) { (window.airpoint.doubleClick || window.airpoint.click)(); return; }
      if (performance.now() < AP.shieldUntil) return;
      const el = underCursor();
      ripple(S.cur.x, S.cur.y, '#fff');
      AP.log('Double-click');
      if (isBridgedFrame(el)) AP.browser.sendGesture('dblclick'); else if (el) AP.fire.dbl(el);
      trainerNote('Double-click');
    },
    context() {
      if (S.calStep >= 0) return;
      if (S.deskOn && window.airpoint) { (window.airpoint.rightClick || window.airpoint.click)(); return; }
      if (performance.now() < AP.shieldUntil) return;
      ripple(S.cur.x, S.cur.y, 'var(--blue)');
      AP.log('Right-click');
      const el = underCursor();
      if (isBridgedFrame(el)) AP.browser.sendGesture('context'); else AP.fire.ctx(el, S.cur.x, S.cur.y);
      trainerNote('Right-click');
    },
    /* dragging: a registered handler (whiteboard, trainer box …) or the window itself */
    dragStart(p) {
      const el = document.elementFromPoint(p.x, p.y);
      activeDrag = AP.drag.find(h => h.test(el)) || null;
      if (activeDrag) { activeDrag.start(p, el); AP.log('Drag'); return; }
      if (el && el.closest('#win') && !AP.winEl.classList.contains('full')) {
        windowDrag = { sx: p.x, sy: p.y, ox: AP.winPos.x, oy: AP.winPos.y };
        AP.log('Moving window');
      }
    },
    dragMove(p) {
      if (activeDrag) activeDrag.move(p);
      else if (windowDrag) AP.win.moveTo(windowDrag.ox + p.x - windowDrag.sx, windowDrag.oy + p.y - windowDrag.sy);
    },
    dragEnd(p) {
      if (activeDrag && activeDrag.end) activeDrag.end(p);
      activeDrag = null; windowDrag = null;
    },
    immediateDrag(p) {
      const el = document.elementFromPoint(p.x, p.y);
      if (!el) return false;
      const h = AP.drag.find(d => d.test(el));
      if (h) return !!h.immediate;
      return !!el.closest('.wh') && !el.closest('.tgt');           // grab the title bar and go
    }
  };

  function ripple(x, y, color) {
    const r = document.createElement('div');
    r.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:20px;height:20px;margin:-10px;border-radius:50%;border:3px solid ${color};z-index:98;pointer-events:none`;
    document.body.appendChild(r);
    if (r.animate) r.animate([{ transform: 'scale(.6)', opacity: 1 }, { transform: 'scale(3)', opacity: 0 }], { duration: 450 }).onfinish = () => r.remove();
    else setTimeout(() => r.remove(), 450);
  }

  /* ---- The click engine ------------------------------------------------------------------ */
  AP.engine = new ClickEngine({
    onPress(kind, t) {
      AP.hand.rewind(t - 130);                    // land where you aimed, not where the pinch dragged the finger
      S.pos.x = S.tgt.x; S.pos.y = S.tgt.y;
      computeCursor(true);
      return { x: S.tgt.x, y: S.tgt.y };
    },
    onClick: p => AP.actions.click(p),
    onDoubleClick: p => AP.actions.dblclick(p),
    onContext: p => AP.actions.context(p),
    onDragStart: p => AP.actions.dragStart(p),
    onDragMove: p => AP.actions.dragMove(p),
    onDragEnd: p => AP.actions.dragEnd(p),
    immediateDrag: p => AP.actions.immediateDrag(p),
    onState(state, kind) {
      cursor.classList.toggle('pin', state === 'down');
      cursor.classList.toggle('ctx', state === 'mid');
      cursor.classList.toggle('drag', state === 'drag');
    }
  }, () => cfg);

  /* ---- Pose (pointing / two fingers / fist / palm) ------------------------------------------- */
  AP.setGesture = g => {
    S.gesture = g;
    cursor.classList.toggle('fist', g === 'fist');
    $('#gs').textContent = { point: 'Pointing', scroll: 'Two fingers', fist: 'Fist \u00b7 moving window', palm: 'Open palm' }[g] || g;
    if (g !== 'scroll') AP.hand.twoMode = null;
    if (g === 'fist' && !AP.winEl.hidden && !AP.winEl.classList.contains('full')) windowDrag = { sx: S.pos.x, sy: S.pos.y, ox: AP.winPos.x, oy: AP.winPos.y, fist: true };
    else if (windowDrag && windowDrag.fist) windowDrag = null;
  };

  /* ---- Cursor position, snapping and hover target ---------------------------------------------- */
  const IGNORE_SNAP_WHEN_PRESSED = true;
  function pickTarget(x, y) {
    const e = document.elementFromPoint(x, y), r = AP.browser.probe(x, y, e);
    if (r !== undefined) return r;
    return e ? e.closest('.tgt') : null;
  }

  function computeCursor(force) {
    let x = S.pos.x, y = S.pos.y;
    const pressed = AP.engine.pressed && IGNORE_SNAP_WHEN_PRESSED && !force;
    const raw = document.elementFromPoint(x, y);
    const noSnap = raw && raw.closest && raw.closest('[data-nosnap]');     // title bar, drawing board …: the cursor must stay where it is
    if (!pressed && !noSnap && cfg.snap > 0) {
      const radius = 70 + 70 * cfg.snap;
      let best = null, bd = radius;
      const consider = (cx, cy) => { const d = Math.hypot(cx - x, cy - y); if (d < bd) { bd = d; best = [cx, cy]; } };
      $$('.tgt').forEach(el => {
        const r = el.getBoundingClientRect();
        if (!r.width || r.right < 0 || r.left > innerWidth || r.bottom < 0 || r.top > innerHeight) return;
        consider(r.left + r.width / 2, r.top + r.height / 2);
      });
      AP.browser.snapPoints().forEach(c => consider(c[0], c[1]));
      if (best) { const f = cfg.snap * Math.min(1, 1.5 * (1 - bd / radius)); x += (best[0] - x) * f; y += (best[1] - y) * f; }
    }
    S.cur.x = x; S.cur.y = y;
    if (!pressed) S.hover = pickTarget(x, y);
  }

  /* ---- Hover feedback + dwell click ------------------------------------------------------------------ */
  let shown = null, dwellEl = null, dwellT = 0;
  const mark = (el, on) => {
    if (!el) return;
    if (el.ownerDocument && el.ownerDocument !== document && el.style) el.style.outline = on ? '3px solid #ffc21a' : '';
    else if (el.classList) el.classList.toggle('hot', on);
  };
  function updateHover(now) {
    if (S.hover !== shown) {
      mark(shown, false); shown = S.hover; mark(shown, true);
      tip.textContent = AP.nameOf(shown);
      if (shown) AP.speak(AP.nameOf(shown));
      dwellEl = shown; dwellT = now;
    }
    if (cfg.dwell && shown && !AP.engine.pressed && S.calStep < 0) {
      const p = (now - dwellT) / 1200;
      cursor.style.setProperty('--p', Math.min(100, p * 100) + '%');
      if (p >= 1) { dwellT = now + 800; AP.actions.click(); }
    } else cursor.style.setProperty('--p', '0%');
  }

  /* ---- Frame loop --------------------------------------------------------------------------------------- */
  let last = performance.now(), keyboardFist = false;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    const J = AP.hand.JOY;
    if (S.hand && (J.vx || J.vy)) { S.tgt.x = clamp(S.tgt.x + J.vx * dt, 0, innerWidth); S.tgt.y = clamp(S.tgt.y + J.vy * dt, 0, innerHeight); }

    const k = 1 - Math.pow(cfg.smooth * 0.85, dt * 60);
    S.pos.x += (S.tgt.x - S.pos.x) * k; S.pos.y += (S.tgt.y - S.pos.y) * k;
    computeCursor();

    AP.engine.tick(now, S.pos);
    if (windowDrag && windowDrag.fist) AP.win.moveTo(windowDrag.ox + S.pos.x - windowDrag.sx, windowDrag.oy + S.pos.y - windowDrag.sy);
    AP.hand.applyScroll();
    updateHover(now);

    cursor.style.transform = dot.style.transform = `translate(${S.cur.x}px,${S.cur.y}px)`;
    const g = S.pinchGlow;
    ring.style.transform = `translate(${S.cur.x}px,${S.cur.y}px) scale(${1.7 - 0.7 * g})`;
    ring.style.opacity = g > 0.05 ? 0.15 + g * 0.7 : 0;
    cursor.classList.toggle('lost', S.hand && now - S.lastSeen > 400);
    warn.style.display = S.hand && now - S.lastSeen > 1200 ? 'block' : 'none';
    if (S.deskOn && window.airpoint && window.airpoint.move) window.airpoint.move(S.cur.x / innerWidth, S.cur.y / innerHeight);
    if (S.appId === 'train') AP.tools.trainer.live();
  }

  /* ---- Click dispatcher: one place that turns .tgt clicks into app actions ------------------------------------ */
  document.addEventListener('click', e => {
    if (!e.target.closest('#ctxm')) AP.menu.hide();
    const t = e.target.closest('.tgt');
    if (!t) return;
    const d = t.dataset, fn = d.act && AP.act[d.act];
    if (fn) fn(d.arg, t, e);
  });
  document.addEventListener('dblclick', e => {
    const t = e.target.closest('[data-dbl]');
    const fn = t && AP.act[t.dataset.dbl];
    if (fn) fn(t.dataset.arg, t, e);
  });

  /* ---- Mouse demo mode: the mouse speaks the same gesture language ------------------------------------------------ */
  AP.input = {
    mouseDown: b => { if (!S.hand) AP.engine.press(b === 2 ? 'mid' : 'index', performance.now(), { x: S.tgt.x, y: S.tgt.y }, { manual: true }); },
    mouseUp: () => { if (!S.hand) AP.engine.release(performance.now()); }
  };
  const isTextField = el => !!el.closest && !!el.closest('input,textarea,select');
  addEventListener('mousemove', e => { if (!S.hand) { S.tgt.x = e.clientX; S.tgt.y = e.clientY; } });
  addEventListener('mousedown', e => { if (!isTextField(e.target)) AP.input.mouseDown(e.button); });
  addEventListener('mouseup', e => { if (!isTextField(e.target) || AP.engine.pressed) AP.input.mouseUp(e.button); });
  // the engine is the only source of clicks, otherwise everything would fire twice
  ['click', 'dblclick'].forEach(type => addEventListener(type, e => {
    if (!S.hand && e.isTrusted && e.detail > 0 && e.target.closest && e.target.closest('.tgt,.wh') && !isTextField(e.target)) { e.stopImmediatePropagation(); e.preventDefault(); }
  }, true));
  addEventListener('contextmenu', e => { if (!isTextField(e.target)) e.preventDefault(); }, true);

  /* ---- Keyboard ---------------------------------------------------------------------------------------------------- */
  addEventListener('keydown', e => {
    const typing = isTextField(e.target);
    if (e.key === 'Escape') {
      if (AP.menu.isOpen()) AP.menu.hide();
      else if (S.calStep >= 0) AP.cal.cancel();
      else if (AP.winEl.classList.contains('full')) AP.win.toggleFull(true);
      return;
    }
    if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.key === 'f' || e.key === 'F') && !AP.winEl.hidden) { e.preventDefault(); AP.win.toggleFull(true); }       // a real key press may enter true full screen
    else if ((e.key === 'o' || e.key === 'O') && S.appId === 'files') AP.files.pickWithKey();
    else if (!S.hand) {
      if (e.key === 'Shift' && !keyboardFist) { keyboardFist = true; AP.setGesture('fist'); }
      else if (e.key === 'ArrowRight') AP.goPage(S.page + 1);
      else if (e.key === 'ArrowLeft') AP.goPage(S.page - 1);
    }
  });
  addEventListener('keyup', e => { if (e.key === 'Shift' && keyboardFist) { keyboardFist = false; AP.setGesture('point'); } });
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) document.body.classList.toggle('fullmode', AP.winEl.classList.contains('full')); });

  /* ---- Calibration: point at four corners and pinch ---------------------------------------------------------------- */
  const CORNERS = [[0.1, 0.14], [0.9, 0.14], [0.9, 0.86], [0.1, 0.86]], names = ['top-left', 'top-right', 'bottom-right', 'bottom-left'];
  let calPts = [];
  const ov = $('#calov'), tgt = $('#caltgt'), txt = $('#caltxt');
  function calShow() {
    const c = CORNERS[S.calStep];
    tgt.style.left = c[0] * 100 + '%'; tgt.style.top = c[1] * 100 + '%';
    txt.innerHTML = `<b>Step ${S.calStep + 1} of 4</b><br>Point at the ${names[S.calStep]} dot with your index finger, then pinch thumb + index.<br><small>Esc cancels</small>`;
  }
  AP.cal = {
    start() {
      if (!S.hand) return AP.toast('Calibration needs the camera. Press Enable camera first.');
      AP.win.close(); calPts = []; S.calStep = 0; ov.style.display = 'block'; calShow();
    },
    hit() {
      calPts.push({ x: S.raw.x, y: S.raw.y });
      if (++S.calStep < 4) return calShow();
      const [a, b, c, d] = calPts;
      const x0 = (a.x + d.x) / 2, x1 = (b.x + c.x) / 2, y0 = (a.y + b.y) / 2, y1 = (c.y + d.y) / 2;
      const sx = (x1 - x0) / 0.8, sy = (y1 - y0) / 0.72;           // the dots sit 10 % / 14 % in from the edges
      if (sx > 0.05 && sy > 0.05) {
        Object.assign(S.reg, { x0: clamp(x0 - 0.1 * sx, 0, 1), x1: clamp(x1 + 0.1 * sx, 0, 1), y0: clamp(y0 - 0.14 * sy, 0, 1), y1: clamp(y1 + 0.14 * sy, 0, 1) });
        AP.store.set('calibration', S.reg);
        AP.toast('Calibrated');
      } else AP.toast('Those points were too close together. Try again, reaching further.');
      this.cancel(true);
    },
    cancel() { S.calStep = -1; ov.style.display = 'none'; AP.hand.resetRelative(); }
  };

  /* ---- Start-up: load saved data first, then show the interface --------------------------------------------------------- */
  AP.act.camera = () => AP.hand.start();
  const tick = () => {
    const d = new Date();
    $('#clock').textContent = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    $('#date').textContent = d.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  };
  async function boot() {
    await AP.store.load();
    Object.assign(cfg, AP.store.get('settings', {}));
    const reg = AP.store.get('calibration', null);
    if (reg && reg.x1 > reg.x0 && reg.y1 > reg.y0) Object.assign(S.reg, reg);
    if (window.airpoint) S.deskOn = !!cfg.deskOn;
    AP.applyTheme();
    AP.renderGrid();
    AP.setGesture('point');
    tick(); setInterval(tick, 20000);
    requestAnimationFrame(frame);
    AP.log('Ready \u00b7 ' + (AP.store.server ? 'data saved to data/airpoint.json' : 'data saved in this browser') + ' \u00b7 mouse demo mode');
  }
  boot();
})();
