/* ==========================================================================
   AirPoint · click engine
   Turns raw "how close is the thumb to the finger" numbers into mouse-like
   actions. It knows nothing about the DOM or the camera, so it can be unit
   tested in Node (see tests/click-engine.test.js).

   Gesture language (the same idea as modern spatial-computing interfaces):

     index  + thumb  pinch, quick release ........ click
     two quick index pinches ..................... double click
     middle + thumb  pinch, quick release ........ right click (context menu)
     index  + thumb  pinch, HOLD, then move ...... drag (windows, drawing …)

   State machine:   idle ─press→ down ─hold→ drag ─release→ idle
                          └────→ mid  (middle finger)  ─release→ context menu
   ========================================================================== */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ClickEngine = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const SLOP = 14;            // px of movement that starts a drag (mouse / unfrozen cursor)
  const CONFIRM_MS = 30;      // a pinch must persist this long before it counts (filters flicker)
  const RELEASE_MS = 40;      // …and must be open this long before it is released
  const COOL_MS = 70;         // dead time after a release
  const SETTLE_MS = 110;      // cursor stays frozen this long after release (fingers are still opening)
  const CONTEXT_MAX_MS = 900; // a middle pinch longer than this is ignored
  const DBL_RADIUS = 70;      // px: two clicks further apart than this are not a double click
  const RELEASE_FACTOR = 1.4; // hysteresis: a pinch opens at 1.4 × the closing distance

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

  class ClickEngine {
    /**
     * @param {object} h   handlers:
     *   onPress(kind, t, pos) -> pos?   called when a pinch closes; may return a corrected position
     *   immediateDrag(pos) -> bool      true if a press here should start dragging at once
     *   onClick(pos) -> bool            return false if the click was swallowed
     *   onDoubleClick(pos), onContext(pos)
     *   onDragStart(pos), onDragMove(pos), onDragEnd(pos)
     *   onState(state, kind)            for cursor styling
     * @param {function} getCfg returns { pinch, hold, dbl }  (hold and dbl in seconds)
     */
    constructor(h, getCfg) {
      this.h = h || {};
      this.getCfg = getCfg;
      this.reset();
    }

    reset() {
      this.state = 'idle';       // idle | down | mid | drag
      this.kind = null;          // index | mid
      this.t0 = 0;
      this.p0 = { x: 0, y: 0 };  // where the press happened
      this.pos = { x: 0, y: 0 };
      this.moved = false;
      this.manual = false;       // true when driven by a real mouse
      this.holdUntil = 0;
      this.coolUntil = 0;
      this.last = null;          // last emitted click, for double-click detection
      this.cand = null;
      this.candSince = 0;
      this.offSince = 0;
    }

    /** Cursor should stay frozen (fingers are moving to / from a pinch). */
    holding(t) { return this.state === 'down' || this.state === 'mid' || t < this.holdUntil; }
    get pressed() { return this.state !== 'idle'; }

    _emit() { if (this.h.onState) this.h.onState(this.state, this.kind); }

    /* ---- driven by the camera --------------------------------------------
       s = { t (ms), ri, rm, ok }   ri / rm = thumb→index / thumb→middle distance in palm lengths */
    update(s) {
      if (!s.ok) {
        this.cand = null; this.offSince = 0;
        if (this.pressed) this.cancel(s.t);
        return;
      }
      const thr = this.getCfg().pinch;
      const tIdx = this.state === 'down' || this.state === 'drag' ? thr * RELEASE_FACTOR : thr;
      const tMid = this.state === 'mid' ? thr * RELEASE_FACTOR : thr;
      const idx = s.ri < tIdx, mid = s.rm < tMid;

      if (this.state === 'idle') {
        // the finger closer to the thumb wins when both are near
        const want = idx && (!mid || s.ri <= s.rm) ? 'index' : mid ? 'mid' : null;
        if (want !== this.cand) { this.cand = want; this.candSince = s.t; }
        if (want && s.t - this.candSince >= CONFIRM_MS) { this.cand = null; this.press(want, s.t, this.pos); }
        return;
      }
      const stillClosed = this.state === 'mid' ? mid : idx;
      if (stillClosed) { this.offSince = 0; return; }
      if (!this.offSince) this.offSince = s.t;
      if (s.t - this.offSince >= RELEASE_MS) { this.offSince = 0; this.release(s.t); }
    }

    /* ---- driven every animation frame ------------------------------------ */
    tick(t, pos) {
      this.pos = { x: pos.x, y: pos.y };
      const cfg = this.getCfg();
      if (this.state === 'down') {
        if (t - this.t0 >= cfg.hold * 1000) this._startDrag();
        else if (this.manual && dist(pos, this.p0) > SLOP) this._startDrag();   // a mouse starts dragging as soon as it moves
      }
      if (this.state === 'drag') {
        if (dist(pos, this.p0) > SLOP) this.moved = true;
        if (this.h.onDragMove) this.h.onDragMove(pos);
      }
    }

    /* ---- press / release (also used directly by the mouse demo mode) ------ */
    press(kind, t, pos, opts) {
      if (this.state !== 'idle' || t < this.coolUntil) return false;
      const corrected = (this.h.onPress && this.h.onPress(kind, t, pos)) || pos;
      this.p0 = { x: corrected.x, y: corrected.y };
      this.pos = { x: corrected.x, y: corrected.y };
      this.t0 = t;
      this.kind = kind;
      this.moved = false;
      this.manual = !!(opts && opts.manual);
      this.state = kind === 'mid' ? 'mid' : 'down';
      this._emit();
      if (kind === 'index' && this.h.immediateDrag && this.h.immediateDrag(this.p0)) this._startDrag();
      return true;
    }

    release(t, pos) {
      if (this.state === 'idle') return;
      const was = this.state, dur = t - this.t0, p = pos || this.pos;
      this.state = 'idle';
      this.holdUntil = t + SETTLE_MS;
      this.coolUntil = t + COOL_MS;
      this._emit();

      if (was === 'drag') {
        if (this.h.onDragEnd) this.h.onDragEnd(p);
        if (!this.moved) this._click(t);                 // a long press that never moved is still a click
      } else if (was === 'down') {
        this._click(t);
      } else if (was === 'mid' && dur <= CONTEXT_MAX_MS) {
        if (this.h.onContext) this.h.onContext(this.p0);
      }
    }

    /** Abort without emitting a click (hand lost, gesture changed). */
    cancel(t) {
      if (this.state === 'drag' && this.h.onDragEnd) this.h.onDragEnd(this.pos);
      this.state = 'idle';
      this.holdUntil = t + SETTLE_MS;
      this.coolUntil = t + COOL_MS;
      this._emit();
    }

    _startDrag() {
      this.state = 'drag';
      this.moved = false;
      this._emit();
      if (this.h.onDragStart) this.h.onDragStart(this.p0);
    }

    _click(t) {
      const accepted = this.h.onClick ? this.h.onClick(this.p0) : true;
      if (accepted === false) return;
      const last = this.last, win = this.getCfg().dbl * 1000;
      if (last && t - last.t <= win && dist(last, this.p0) <= DBL_RADIUS) {
        this.last = null;
        if (this.h.onDoubleClick) this.h.onDoubleClick(this.p0);
      } else {
        this.last = { t, x: this.p0.x, y: this.p0.y };
      }
    }
  }

  return ClickEngine;
});
