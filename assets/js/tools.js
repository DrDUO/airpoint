/* ==========================================================================
   AirPoint · tools
   Small apps that make the gesture language useful:
   Whiteboard · Timer · Tasks · Converter · Gesture Trainer
   Each registers  AP.tools.<name> = { html(), init() }.
   ========================================================================== */
(function () {
  'use strict';
  const { $, escape, state: S } = AP;

  /* ======================================================================
     Whiteboard – pinch on the canvas and move to draw (no hold needed)
     ====================================================================== */
  const COLORS = ['#ffffff', '#ffc21a', '#2f7bff', '#34d399', '#ff5a6e', '#c084fc'];
  const board = { color: COLORS[1], size: 4, erase: false, ctx: null, last: null };

  const toolsHtml = () => `
        ${COLORS.map(c => `<button class="sw tgt ${c === board.color && !board.erase ? 'sel' : ''}" style="background:${c}" data-act="bcolor" data-arg="${c}" data-name="Colour"></button>`).join('')}
        <button class="btn ghost tgt ${board.size === 2 ? 'sel' : ''}" data-act="bsize" data-arg="2" data-name="Thin">Thin</button>
        <button class="btn ghost tgt ${board.size === 4 ? 'sel' : ''}" data-act="bsize" data-arg="4" data-name="Medium">Medium</button>
        <button class="btn ghost tgt ${board.size === 10 ? 'sel' : ''}" data-act="bsize" data-arg="10" data-name="Thick">Thick</button>
        <button class="btn ghost tgt ${board.erase ? 'sel' : ''}" data-act="berase" data-name="Eraser">Eraser</button>
        <button class="btn ghost tgt" data-act="bclear" data-name="Clear board">Clear</button>
        <button class="btn tgt" data-act="bsave" data-name="Save picture">Save PNG</button>`;

  AP.tools.board = {
    html: () => `
      <div class="wbtools" id="wbTools">${toolsHtml()}</div>
      <canvas id="wbCanvas" data-ctx="board" data-nosnap></canvas>
      <small style="color:var(--mut)">Pinch thumb + index on the board and move to draw. Release to lift the pen. Right-click for options.</small>`,
    init() {
      const c = $('#wbCanvas'), dpr = window.devicePixelRatio || 1, r = c.getBoundingClientRect();
      c.width = Math.round(r.width * dpr); c.height = Math.round(r.height * dpr);
      board.ctx = c.getContext('2d'); board.ctx.scale(dpr, dpr);
      board.ctx.lineCap = board.ctx.lineJoin = 'round';
      AP.kb.target = null;
    },
    clear() { const c = $('#wbCanvas'); if (c) board.ctx.clearRect(0, 0, c.width, c.height); }
  };

  const at = p => { const r = $('#wbCanvas').getBoundingClientRect(); return { x: p.x - r.left, y: p.y - r.top }; };
  AP.drag.push({
    immediate: true,                                   // drawing starts the moment you pinch
    test: el => !!el && el.id === 'wbCanvas',
    start(p) { board.last = at(p); this.dot(board.last); },
    move(p) {
      const q = at(p), c = board.ctx;
      if (!c || !board.last) return;
      c.globalCompositeOperation = board.erase ? 'destination-out' : 'source-over';
      c.strokeStyle = board.color; c.lineWidth = board.erase ? board.size * 3 : board.size;
      c.beginPath(); c.moveTo(board.last.x, board.last.y); c.lineTo(q.x, q.y); c.stroke();
      board.last = q;
    },
    end() { board.last = null; },
    dot(q) {
      const c = board.ctx; c.globalCompositeOperation = board.erase ? 'destination-out' : 'source-over';
      c.fillStyle = board.color; c.beginPath(); c.arc(q.x, q.y, (board.erase ? board.size * 3 : board.size) / 2, 0, 7); c.fill();
    }
  });

  const redrawBoardTools = () => { const t = $('#wbTools'); if (t) t.innerHTML = toolsHtml(); };
  AP.act.bcolor = c => { board.color = c; board.erase = false; redrawBoardTools(); };
  AP.act.bsize = n => { board.size = +n; redrawBoardTools(); };
  AP.act.berase = () => { board.erase = !board.erase; redrawBoardTools(); };
  AP.act.bclear = () => AP.tools.board.clear();
  AP.act.bsave = () => {
    const src = $('#wbCanvas'), out = document.createElement('canvas');
    out.width = src.width; out.height = src.height;
    const x = out.getContext('2d'); x.fillStyle = '#0b1230'; x.fillRect(0, 0, out.width, out.height); x.drawImage(src, 0, 0);
    const a = document.createElement('a'); a.download = 'airpoint-board.png'; a.href = out.toDataURL('image/png'); a.click();
  };

  /* ======================================================================
     Timer – stopwatch and countdown
     ====================================================================== */
  const T = { sw: { run: false, base: 0, start: 0, laps: [] }, cd: { run: false, left: 0, end: 0 } };
  const fmt = (ms, tenths) => {
    const t = Math.max(0, Math.floor(ms / (tenths ? 100 : 1000))), tn = tenths ? t % 10 : 0, s = Math.floor(tenths ? t / 10 : t);
    const p = n => String(n).padStart(2, '0');
    return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}${tenths ? '.' + tn : ''}`;
  };
  const swMs = () => T.sw.base + (T.sw.run ? performance.now() - T.sw.start : 0);
  const cdMs = () => (T.cd.run ? Math.max(0, T.cd.end - performance.now()) : T.cd.left);

  setInterval(() => {
    const a = $('#swOut'), b = $('#cdOut');
    if (a) a.textContent = fmt(swMs(), true);
    if (T.cd.run && cdMs() <= 0) {
      T.cd.run = false; T.cd.left = 0;
      AP.toast('Time is up'); AP.speak('Time is up');
      try { const ac = new AudioContext(), o = ac.createOscillator(); o.frequency.value = 880; o.connect(ac.destination); o.start(); o.stop(ac.currentTime + 0.5); } catch (_) { /* audio needs a user gesture */ }
    }
    if (b) b.textContent = fmt(cdMs(), false);
  }, 100);

  AP.tools.timer = {
    html: () => `
      <div class="timer-grid">
        <div class="card glass"><h6>Stopwatch</h6><div class="timer-out" id="swOut">00:00:00.0</div>
          <div class="row"><button class="btn tgt" data-act="swgo" data-name="Start or stop">Start / Stop</button><button class="btn ghost tgt" data-act="swlap" data-name="Lap">Lap</button><button class="btn ghost tgt" data-act="swreset" data-name="Reset">Reset</button></div>
          <div class="laps" id="swLaps">${T.sw.laps.map((l, i) => `Lap ${i + 1}: ${l}`).join('<br>')}</div></div>
        <div class="card glass"><h6>Countdown</h6><div class="timer-out" id="cdOut">00:00:00</div>
          <div class="row">${[1, 5, 10, 25].map(m => `<button class="btn ghost tgt" data-act="cdset" data-arg="${m}" data-name="${m} minutes">${m} min</button>`).join('')}</div>
          <div class="row" style="margin-top:8px"><button class="btn tgt" data-act="cdgo" data-name="Start or pause">Start / Pause</button><button class="btn ghost tgt" data-act="cdreset" data-name="Reset">Reset</button></div></div>
      </div>`,
    init() { AP.kb.target = null; }
  };
  AP.act.swgo = () => { const s = T.sw; if (s.run) { s.base = swMs(); s.run = false; } else { s.start = performance.now(); s.run = true; } };
  AP.act.swlap = () => { if (swMs() > 0) { T.sw.laps.push(fmt(swMs(), true)); const l = $('#swLaps'); if (l) l.innerHTML = T.sw.laps.map((x, i) => `Lap ${i + 1}: ${x}`).join('<br>'); } };
  AP.act.swreset = () => { T.sw = { run: false, base: 0, start: 0, laps: [] }; const l = $('#swLaps'); if (l) l.innerHTML = ''; };
  AP.act.cdset = m => { T.cd = { run: false, left: m * 60000, end: 0 }; };
  AP.act.cdgo = () => { const c = T.cd; if (c.run) { c.left = cdMs(); c.run = false; } else if (c.left > 0) { c.end = performance.now() + c.left; c.run = true; } };
  AP.act.cdreset = () => { T.cd = { run: false, left: 0, end: 0 }; };

  /* ======================================================================
     Tasks – click = done, double-click = delete, right-click = menu
     ====================================================================== */
  const loadTasks = () => AP.store.get('tasks', []).map(t => Object.assign({}, t));
  const saveTasks = list => AP.store.set('tasks', list);

  function drawTasks() {
    const box = $('#taskList'), list = loadTasks();
    if (!box) return;
    box.innerHTML = list.length ? list.map((t, i) =>
      `<div class="task glass tgt ${t.done ? 'done' : ''}" data-act="ttoggle" data-arg="${i}" data-dbl="tdel" data-ctx="task" data-idx="${i}" data-name="${escape(t.text)}"><div class="ck">${t.done ? '\u2713' : ''}</div><span>${escape(t.text)}</span></div>`).join('')
      : '<div class="fm-empty">No tasks yet. Type one below and press Add.</div>';
  }
  AP.tools.tasks = {
    html: () => `<div class="bar"><input id="taskIn" placeholder="New task\u2026" spellcheck="false"><button class="btn tgt" data-act="tadd" data-name="Add task">Add</button></div>
      <div id="taskList"></div>
      <small style="color:var(--mut)">Click = done \u00b7 double-click = delete \u00b7 right-click = menu</small>
      ${AP.kb.html()}`,
    init() { AP.kb.target = '#taskIn'; AP.kb.enter = AP.act.tadd; drawTasks(); },
    menuFor: i => [
      { label: 'Mark done / not done', run: () => AP.act.ttoggle(i) },
      { label: 'Delete task', danger: true, run: () => AP.act.tdel(i) },
      { label: 'Clear all finished', run: () => { saveTasks(loadTasks().filter(t => !t.done)); drawTasks(); } }
    ]
  };
  AP.act.tadd = () => {
    const el = $('#taskIn'), text = el && el.value.trim();
    if (!text) return;
    const list = loadTasks(); list.push({ text, done: false }); saveTasks(list); el.value = ''; drawTasks();
  };
  AP.act.ttoggle = i => { const l = loadTasks(); if (l[+i]) { l[+i].done = !l[+i].done; saveTasks(l); drawTasks(); } };
  AP.act.tdel = i => { const l = loadTasks(); l.splice(+i, 1); saveTasks(l); drawTasks(); };

  /* ======================================================================
     Converter – tap the unit buttons to cycle through units
     ====================================================================== */
  const UNITS = {
    Length: { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.344, yd: 0.9144, ft: 0.3048, in: 0.0254 },
    Weight: { kg: 1, g: 0.001, t: 1000, lb: 0.45359237, oz: 0.0283495231 },
    Temperature: { '\u00b0C': 1, '\u00b0F': 1, K: 1 },
    Data: { B: 1, KB: 1024, MB: 1048576, GB: 1073741824, TB: 1099511627776 },
    Speed: { 'm/s': 1, 'km/h': 1 / 3.6, mph: 0.44704, kn: 0.514444 }
  };
  const CV = { cat: 'Length', from: 'km', to: 'mi', value: '1' };
  const toC = (v, u) => (u === '\u00b0F' ? (v - 32) * 5 / 9 : u === 'K' ? v - 273.15 : v);
  const fromC = (c, u) => (u === '\u00b0F' ? c * 9 / 5 + 32 : u === 'K' ? c + 273.15 : c);
  function convert() {
    const v = parseFloat(CV.value);
    if (isNaN(v)) return '\u2014';
    const out = CV.cat === 'Temperature' ? fromC(toC(v, CV.from), CV.to) : v * UNITS[CV.cat][CV.from] / UNITS[CV.cat][CV.to];
    return String(+out.toPrecision(8));
  }
  const cvDraw = () => { const b = $('#cvBox'); if (b) b.innerHTML = cvInner(); };
  const cvInner = () => `
    <div class="row" style="margin-bottom:10px">${Object.keys(UNITS).map(c => `<button class="btn ghost tgt ${c === CV.cat ? 'sel' : ''}" data-act="cvcat" data-arg="${c}" data-name="${c}">${c}</button>`).join('')}</div>
    <div class="conv-in">${escape(CV.value || '0')} ${escape(CV.from)}</div>
    <div class="row"><button class="btn tgt" data-act="cvunit" data-arg="from" data-name="Change from unit">${escape(CV.from)} \u25be</button><button class="btn ghost tgt" data-act="cvswap" data-name="Swap">\u21c4</button><button class="btn tgt" data-act="cvunit" data-arg="to" data-name="Change to unit">${escape(CV.to)} \u25be</button></div>
    <div class="conv-out">= ${escape(convert())} ${escape(CV.to)}</div>
    <div class="calc">${['7', '8', '9', '\u232b', '4', '5', '6', '\u00b1', '1', '2', '3', '.', '0', 'C'].map(k => `<button class="btn ghost tgt" data-act="cvkey" data-arg="${k}" data-name="${k}">${k}</button>`).join('')}</div>`;
  AP.tools.conv = { html: () => `<div id="cvBox">${cvInner()}</div>`, init() { AP.kb.target = null; } };
  AP.act.cvcat = c => { CV.cat = c; const u = Object.keys(UNITS[c]); CV.from = u[0]; CV.to = u[1] || u[0]; cvDraw(); };
  AP.act.cvunit = side => { const u = Object.keys(UNITS[CV.cat]); CV[side] = u[(u.indexOf(CV[side]) + 1) % u.length]; cvDraw(); };
  AP.act.cvswap = () => { [CV.from, CV.to] = [CV.to, CV.from]; cvDraw(); };
  AP.act.cvkey = k => {
    if (k === 'C') CV.value = '';
    else if (k === '\u232b') CV.value = CV.value.slice(0, -1);
    else if (k === '\u00b1') CV.value = CV.value.startsWith('-') ? CV.value.slice(1) : '-' + CV.value;
    else if (k === '.') { if (!CV.value.includes('.')) CV.value += CV.value ? '.' : '0.'; }
    else if (CV.value.length < 14) CV.value += k;
    cvDraw();
  };

  /* ======================================================================
     Gesture Trainer – practise every gesture and watch the live pinch meters
     ====================================================================== */
  const TR = { click: 0, dbl: 0, ctx: 0, drag: 0, last: 'Waiting for a gesture\u2026', box: { x: 0, y: 0 } };
  const trDraw = () => {
    [['#trC', TR.click], ['#trD', TR.dbl], ['#trR', TR.ctx], ['#trG', TR.drag]].forEach(([s, v]) => { const e = $(s); if (e) e.textContent = v; });
    const l = $('#trLast'); if (l) l.textContent = TR.last;
  };

  AP.tools.trainer = {
    html: () => `
      <p style="margin-top:0;color:var(--mut);font-size:13px">Practise on the pads. <b>Pinch thumb + index</b> to click, twice quickly to double-click, <b>thumb + middle</b> to right-click, and <b>pinch, hold, then move</b> to drag the box. With a mouse: left click, double click, right click, drag.</p>
      <div class="pads">
        <div class="pad glass tgt" data-act="trclick" data-name="Click pad"><span>Click</span><b id="trC">0</b></div>
        <div class="pad glass tgt" data-act="noop" data-dbl="trdbl" data-name="Double-click pad"><span>Double-click</span><b id="trD">0</b></div>
        <div class="pad glass tgt" data-act="noop" data-ctx="trainer" data-name="Right-click pad"><span>Right-click</span><b id="trR">0</b></div>
        <div class="pad glass" id="trArea" data-nosnap style="overflow:hidden;position:relative"><span>Drag the box</span><b id="trG">0</b>
          <div id="trBox" style="position:absolute;left:8px;top:8px;width:26px;height:26px;border-radius:8px;background:var(--amber)"></div></div>
      </div>
      <div class="meters">
        <div><small>Index pinch (click)</small><div class="meter"><i id="mI"></i></div></div>
        <div><small>Middle pinch (right-click)</small><div class="meter m"><i id="mM"></i></div></div>
      </div>
      <p id="trLast" style="font-size:13px;color:var(--amber)">${TR.last}</p>
      <small style="color:var(--mut)">The meters fill as your fingertips approach the thumb. A pinch registers when the bar passes the threshold set in Settings \u2192 Pinch sensitivity. Without a camera the meters stay empty.</small>`,
    init() { AP.kb.target = null; TR.box = { x: 0, y: 0 }; trDraw(); },
    note(name) { TR.last = 'Last gesture: ' + name; trDraw(); },
    live() {                       // called every frame while the trainer is open
      const a = $('#mI'), b = $('#mM');
      if (!a) return;
      const f = r => Math.round(AP.clamp(1 - (r - 0.08) / 0.82, 0, 1) * 100) + '%';
      a.style.width = S.hand ? f(S.meter.ri) : '0%'; b.style.width = S.hand ? f(S.meter.rm) : '0%';
    },
    menuFor: () => { TR.ctx++; trDraw(); return [{ label: 'Right-click works \u2714', run: () => {} }, { label: 'Reset counters', run: () => { TR.click = TR.dbl = TR.ctx = TR.drag = 0; trDraw(); } }]; }
  };
  AP.act.trclick = () => { TR.click++; trDraw(); };
  AP.act.trdbl = () => { TR.dbl++; trDraw(); };
  AP.act.noop = () => {};

  AP.drag.push({
    test: el => !!el && !!el.closest('#trBox'),
    start() { TR.box0 = { x: TR.box.x, y: TR.box.y }; TR.drag++; trDraw(); this.p0 = null; },
    move(p) {
      const area = $('#trArea'), box = $('#trBox');
      if (!area) return;
      if (!this.p0) this.p0 = p;
      const r = area.getBoundingClientRect();
      TR.box.x = AP.clamp(TR.box0.x + p.x - this.p0.x, 0, r.width - 42); TR.box.y = AP.clamp(TR.box0.y + p.y - this.p0.y, 0, r.height - 42);
      box.style.transform = `translate(${TR.box.x}px,${TR.box.y}px)`;
    },
    end() { this.p0 = null; }
  });
})();
