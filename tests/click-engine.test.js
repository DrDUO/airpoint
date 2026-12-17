/* Run with:  node --test tests/
   Feeds synthetic "pinch distance" frames (60 fps) into the click engine
   and checks which mouse-like events come out. */
const test = require('node:test');
const assert = require('node:assert/strict');
const ClickEngine = require('../assets/js/click-engine.js');

const CFG = { pinch: 0.3, hold: 0.35, dbl: 0.4 };
const OPEN = 1.0, CLOSED = 0.1, FRAME = 16;

function rig(extra = {}) {
  const events = [];
  const engine = new ClickEngine({
    onClick: p => { events.push('click'); return true; },
    onDoubleClick: () => events.push('dblclick'),
    onContext: () => events.push('context'),
    onDragStart: () => events.push('dragstart'),
    onDragMove: () => events.push('dragmove'),
    onDragEnd: () => events.push('dragend'),
    ...extra
  }, () => CFG);
  let t = 1000, pos = { x: 100, y: 100 };
  const api = {
    events, engine,
    /** advance `ms` with the given thumb distances */
    run(ms, ri = OPEN, rm = OPEN, ok = true) {
      for (let end = t + ms; t < end; t += FRAME) { engine.update({ t, ri, rm, ok }); engine.tick(t, pos); }
    },
    move(x, y) { pos = { x, y }; },
    get now() { return t; }
  };
  return api;
}
const clean = ev => ev.filter(e => e !== 'dragmove');

test('quick index pinch = one click', () => {
  const r = rig();
  r.run(200); r.run(120, CLOSED); r.run(300);
  assert.deepEqual(clean(r.events), ['click']);
});

test('two quick pinches = click, click, dblclick', () => {
  const r = rig();
  r.run(200); r.run(110, CLOSED); r.run(140); r.run(110, CLOSED); r.run(300);
  assert.deepEqual(clean(r.events), ['click', 'click', 'dblclick']);
});

test('two pinches too far apart in time = two plain clicks', () => {
  const r = rig();
  r.run(200); r.run(110, CLOSED); r.run(700); r.run(110, CLOSED); r.run(300);
  assert.deepEqual(clean(r.events), ['click', 'click']);
});

test('middle-finger pinch = right click (context), never a click', () => {
  const r = rig();
  r.run(200); r.run(130, OPEN, CLOSED); r.run(300);
  assert.deepEqual(clean(r.events), ['context']);
});

test('when both fingers are near the thumb, the closer one wins', () => {
  const r = rig();
  r.run(200); r.run(130, 0.12, 0.2); r.run(300);
  assert.deepEqual(clean(r.events), ['click']);
});

test('pinch-and-hold becomes a drag, not a click', () => {
  const r = rig();
  r.run(200); r.run(100, CLOSED);
  r.move(100, 100);
  r.run(300, CLOSED);                    // passes the 350 ms hold time → drag starts
  r.move(180, 160); r.run(100, CLOSED);  // moving while dragging
  r.run(200);                            // open the fingers
  const ev = clean(r.events);
  assert.deepEqual(ev, ['dragstart', 'dragend']);
});

test('a long press that never moved still counts as a click', () => {
  const r = rig();
  r.run(200); r.run(500, CLOSED); r.run(300);
  assert.deepEqual(clean(r.events), ['dragstart', 'dragend', 'click']);
});

test('one-frame flicker of the pinch is ignored', () => {
  const r = rig();
  r.run(200); r.run(16, CLOSED); r.run(300);
  assert.deepEqual(clean(r.events), []);
});

test('a brief gap during a pinch does not release it (hysteresis + debounce)', () => {
  const r = rig();
  r.run(200); r.run(120, CLOSED); r.run(16, 0.35); r.run(120, CLOSED); r.run(300);
  assert.deepEqual(clean(r.events), ['click']);
});

test('losing the hand mid-pinch cancels without clicking', () => {
  const r = rig();
  r.run(200); r.run(100, CLOSED); r.run(100, CLOSED, OPEN, false); r.run(300);
  assert.deepEqual(clean(r.events), []);
});

test('immediateDrag handler starts a drag on press (whiteboard, title bar)', () => {
  const r = rig({ immediateDrag: () => true });
  r.run(200); r.run(120, CLOSED); r.run(300);
  assert.ok(clean(r.events).includes('dragstart'));
  assert.ok(!clean(r.events).includes('click') || r.events.indexOf('dragstart') === 0);
});

test('swallowed clicks (shield) never become double clicks', () => {
  const r = rig({ onClick: () => false });
  r.run(200); r.run(110, CLOSED); r.run(140); r.run(110, CLOSED); r.run(300);
  assert.deepEqual(clean(r.events), []);
});

test('mouse mode: press/release gives click; moving while pressed gives drag', () => {
  const r = rig();
  r.engine.press('index', 1000, { x: 100, y: 100 }, { manual: true });
  r.engine.release(1080);
  assert.deepEqual(clean(r.events), ['click']);

  const r2 = rig();
  r2.engine.press('index', 1000, { x: 100, y: 100 }, { manual: true });
  r2.engine.tick(1020, { x: 160, y: 140 });
  r2.engine.release(1100);
  assert.deepEqual(clean(r2.events), ['dragstart', 'dragend']);
});
