/* ==========================================================================
   AirPoint · Browser app
   Two ways to show a web page inside the window:
     1. proxy.php  – any public site is fetched through your own WAMP server,
                     scripts are stripped, so AirPoint can read the page's DOM.
     2. bridge     – pages YOU control include airpoint-bridge.js and talk to
                     AirPoint with postMessage (works with scripts and logins).
   ========================================================================== */
(function () {
  'use strict';
  const { $, state: S } = AP;

  const BOOKMARKS = [
    ['Wikipedia', 'https://en.wikipedia.org/wiki/Main_Page'],
    ['Hacker News', 'https://news.ycombinator.com'],
    ['NPR Text', 'https://text.npr.org'],
    ['Search', 'https://html.duckduckgo.com/html/']
  ];
  // Pages you control: add [name, address]. They must include airpoint-bridge.js.
  const MY_SITES = [['Demo site', 'demo-site.html']].map(([n, u]) => [n, new URL(u, location.href).href]);
  const BRIDGE_ORIGINS = new Set(MY_SITES.map(s => new URL(s[1]).origin));
  const MENU = BOOKMARKS.concat(MY_SITES.map(([n, u]) => [n + ' \u26a1', u]));
  const INTERACTIVE = 'a[href],button,input,select,textarea,summary,[role=button]';

  const B = (AP.browser = {});
  let history = [], hi = -1;
  let over = false, editing = false, ready = false, origin = '', bridgeTimer = 0;
  let mouseIn = { x: 0, y: 0 }, lastMove = 0, bridgeTarget = null, snapList = [];

  const isBridge = u => { try { return BRIDGE_ORIGINS.has(new URL(u).origin); } catch (_) { return false; } };
  const frame = () => $('#fr');
  const post = msg => {
    const f = frame();
    if (f && f.contentWindow && origin) f.contentWindow.postMessage(Object.assign({ airpoint: 1 }, msg), origin);
  };

  /* ---- On-screen keyboard (shared with Notes, Tasks, Converter) ----------- */
  AP.kb = {
    target: null, enter: null, intercept: null,
    html(rows) {
      const keys = rows || ['1234567890', 'qwertyuiop', 'asdfghjkl', 'zxcvbnm', './:-_?=&@'];
      return '<div class="kb">' + keys.map(r => '<div class="kr">' + [...r].map(k =>
        `<button class="btn ghost key tgt" data-act="key" data-arg="${k}" data-name="${k}">${k}</button>`).join('') + '</div>').join('') +
        '<div class="kr"><button class="btn ghost key tgt" data-act="key" data-arg="space" data-name="Space" style="width:140px">space</button>' +
        '<button class="btn ghost key tgt" data-act="key" data-arg="\u232b" data-name="Delete">\u232b</button>' +
        '<button class="btn key tgt" data-act="key" data-arg="\u23ce" data-name="Enter">\u23ce Go</button></div></div>';
    },
    type(k) {
      if (this.intercept && this.intercept(k)) return;
      if (k === '\u23ce') { if (this.enter) this.enter(); return; }
      const el = this.target && $(this.target);
      if (!el) return;
      el.value = k === '\u232b' ? el.value.slice(0, -1) : el.value + (k === 'space' ? ' ' : k);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  };
  AP.act.key = k => AP.kb.type(k);

  /* ---- Window content ------------------------------------------------------ */
  B.html = () => `<div class="web">
    <div class="bar">
      <button class="btn ghost tgt" data-act="nav" data-arg="-1" data-name="Back">\u2039</button>
      <button class="btn ghost tgt" data-act="nav" data-arg="1" data-name="Forward">\u203a</button>
      <button class="btn ghost tgt" data-act="nav" data-arg="0" data-name="Reload">\u27f3</button>
      <input id="url" placeholder="Type a web address or search\u2026" spellcheck="false">
      <button class="btn tgt" data-act="nav" data-arg="go" data-name="Go">Go</button>
      <button class="btn ghost tgt" data-act="kbtoggle" data-name="Keyboard">\u2328</button>
      <button class="btn ghost tgt" data-act="full" data-name="Full screen">\u26f6 Full</button>
    </div>
    <div class="bm">${MENU.map(b => `<button class="btn ghost tgt" data-act="go" data-arg="${AP.escape(b[1])}" data-name="${AP.escape(b[0])}">${AP.escape(b[0])}</button>`).join('')}</div>
    <div id="bnote" hidden></div>
    <iframe id="fr" sandbox="allow-same-origin" title="Web page"></iframe>
    <div id="kbw" hidden>${AP.kb.html()}</div>
  </div>`;

  B.init = () => {
    AP.kb.target = '#url';
    AP.kb.enter = () => go($('#url').value);
    AP.kb.intercept = k => { if (editing) { post({ t: 'key', k }); return true; } return false; };
    const f = frame();
    f.onload = onFrameLoad;
    if (history[hi]) load(history[hi]);
  };

  /* ---- Navigation ---------------------------------------------------------- */
  function go(u) {
    u = (u || '').trim();
    if (!u) return;
    if (!/^https?:\/\//i.test(u)) {
      u = /^[\w-]+(\.[\w-]+)+(\/|$|\?)/.test(u) ? 'https://' + u : 'https://html.duckduckgo.com/html/?q=' + encodeURIComponent(u);
    }
    history = history.slice(0, hi + 1); history.push(u); hi = history.length - 1;
    load(u);
  }

  function load(u) {
    const f = frame();
    if (!u || !f) return;
    $('#url').value = u; $('#bnote').hidden = true;
    bridgeTarget = null; snapList = []; over = false; editing = false; ready = false;
    clearTimeout(bridgeTimer);
    if (isBridge(u)) {
      origin = new URL(u).origin; f.dataset.bridge = 1; f.removeAttribute('sandbox'); f.src = u;
      bridgeTimer = setTimeout(() => {
        if (!ready) { $('#bnote').textContent = 'Bridge script not detected on this page. Add airpoint-bridge.js (see README) so AirPoint can point at things here.'; $('#bnote').hidden = false; }
      }, 3000);
    } else {
      delete f.dataset.bridge; origin = ''; f.setAttribute('sandbox', 'allow-same-origin');
      f.src = 'proxy.php?url=' + encodeURIComponent(u);
    }
  }

  const nav = d => {
    if (d === 'go') return go($('#url').value);
    if (d === '0') return load(history[hi]);
    const n = hi + +d;
    if (history[n]) { hi = n; load(history[n]); }
  };
  AP.act.nav = nav;
  AP.act.go = go;
  AP.act.kbtoggle = () => { $('#kbw').hidden = !$('#kbw').hidden; };
  /** Send a gesture to a bridged page at the current pointer position. */
  B.sendGesture = type => post({ t: type, x: mouseIn.x, y: mouseIn.y });
  B.back = () => nav('-1'); B.forward = () => nav('1'); B.reload = () => nav('0');
  B.go = go;

  /* ---- A page loaded through proxy.php ------------------------------------- */
  function onFrameLoad() {
    const f = frame();
    if (f.dataset.bridge) return;
    const fail = () => {
      $('#bnote').textContent = 'Could not load this page through the proxy. Check that proxy.php sits next to index.php on your WAMP server, and that the site allows it.';
      $('#bnote').hidden = false;
    };
    try {
      const d = f.contentDocument, meta = d && d.querySelector('meta[name=ap-url]');
      if (!meta) return fail();
      history[hi] = meta.content; $('#url').value = meta.content;

      // links and forms: let AirPoint navigate (clicks from the hand are synthetic, real ones are ignored)
      d.addEventListener('click', e => {
        const a = e.target.closest && e.target.closest('a[href]');
        if (!a) return;
        e.preventDefault();
        if (e.isTrusted) return;
        const h = a.getAttribute('href');
        if (h && h[0] === '#') { const t = d.getElementById(h.slice(1)); if (t) t.scrollIntoView(); return; }
        if (/^https?:/i.test(a.href)) go(a.href);
      }, true);
      d.addEventListener('submit', e => {
        const form = e.target; e.preventDefault();
        if ((form.method || 'get').toLowerCase() !== 'get') return;
        const u = new URL(form.action || d.baseURI);
        new FormData(form).forEach((v, k) => u.searchParams.set(k, v));
        go(u.href);
      }, true);

      // mouse demo mode: the iframe swallows mouse events, so forward them
      const rect = () => f.getBoundingClientRect();
      d.addEventListener('mousemove', e => { if (!S.hand) { const r = rect(); S.tgt.x = e.clientX + r.left; S.tgt.y = e.clientY + r.top; } });
      d.addEventListener('mousedown', e => { if (!S.hand) AP.input.mouseDown(e.button); });
      d.addEventListener('mouseup', e => { if (!S.hand) AP.input.mouseUp(e.button); });
      d.addEventListener('contextmenu', e => e.preventDefault());
    } catch (_) { fail(); }
  }

  /* ---- Pointer probing: what is under the cursor inside the frame? --------- */
  function bridgeMove(x, y, f) {
    const r = f.getBoundingClientRect();
    mouseIn = { x: Math.round(x - r.left), y: Math.round(y - r.top) };
    over = true;
    const n = performance.now();
    if (n - lastMove > 16) { lastMove = n; post({ t: 'move', x: mouseIn.x, y: mouseIn.y }); }
  }

  /** Called every frame by the main loop. Returns undefined when the point is not over the frame. */
  B.probe = (x, y, el) => {
    const f = el && el.id === 'fr' ? el : null;
    if (over && !(f && f.dataset.bridge)) { post({ t: 'leave' }); over = false; bridgeTarget = null; }
    if (!f) return undefined;
    if (f.dataset.bridge) { bridgeMove(x, y, f); return bridgeTarget; }
    try {
      const r = f.getBoundingClientRect(), inner = f.contentDocument.elementFromPoint(x - r.left, y - r.top);
      return (inner && inner.closest(INTERACTIVE)) || null;
    } catch (_) { return null; }
  };

  /** Snap points inside a bridged page, in main-window coordinates. */
  B.snapPoints = () => {
    const f = frame();
    if (!f || !f.dataset.bridge || !snapList.length) return [];
    const r = f.getBoundingClientRect();
    return snapList.map(c => [c[0] + r.left, c[1] + r.top]);
  };

  B.zoom = z => {
    const f = frame();
    if (!f || AP.winEl.hidden) return;
    if (f.dataset.bridge) post({ t: 'zoom', z });
    else try { f.contentDocument.documentElement.style.zoom = z; } catch (_) { /* cross-origin */ }
  };
  B.scroll = dy => {
    const f = frame();
    if (!f) return;
    if (f.dataset.bridge) post({ t: 'scroll', x: mouseIn.x, y: mouseIn.y, dy });
    else try { f.contentWindow.scrollBy(0, dy); } catch (_) { /* cross-origin */ }
  };

  /* A stand-in object for "the thing under the cursor" inside a bridged page.
     It speaks the same click / double click / context-menu language as a real element. */
  const standIn = name => name ? {
    ownerDocument: {}, tagName: 'X', dataset: { name }, style: {}, title: '', textContent: name,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    getAttribute() { return null; },
    click() { post({ t: 'click', x: mouseIn.x, y: mouseIn.y }); },
    apClick() { post({ t: 'click', x: mouseIn.x, y: mouseIn.y }); },
    apDbl() { post({ t: 'dblclick', x: mouseIn.x, y: mouseIn.y }); },
    apCtx() { post({ t: 'context', x: mouseIn.x, y: mouseIn.y }); }
  } : null;

  /* ---- Messages from airpoint-bridge.js ------------------------------------- */
  addEventListener('message', e => {
    const f = frame(), d = e.data;
    if (!f || !origin || e.source !== f.contentWindow || e.origin !== origin || !d || d.airpoint !== 1) return;
    if (d.t === 'ready') {
      AP.hand.resetZoom(); ready = true; $('#bnote').hidden = true;
      if (d.url) { $('#url').value = String(d.url); if (history[hi] !== undefined) history[hi] = String(d.url); }
    } else if (d.t === 'hover') bridgeTarget = standIn(String(d.name || '').slice(0, 80));
    else if (d.t === 'targets') snapList = Array.isArray(d.list) ? d.list.slice(0, 300).filter(c => Array.isArray(c)).map(c => [+c[0] || 0, +c[1] || 0]) : [];
    else if (d.t === 'edit') { editing = !!d.on; if (d.on) $('#kbw').hidden = false; }
    else if (d.t === 'mouse' && !S.hand) {
      const r = f.getBoundingClientRect();
      if (d.k === 'move') { S.tgt.x = +d.x + r.left; S.tgt.y = +d.y + r.top; }
      else if (d.k === 'down') AP.input.mouseDown(+d.b || 0);
      else AP.input.mouseUp(+d.b || 0);
    } else if (d.t === 'ctx') {
      const r = f.getBoundingClientRect();
      AP.menu.show(d.href ? 'link' : 'page', { href: String(d.href || ''), name: String(d.name || '') }, (+d.x || 0) + r.left, (+d.y || 0) + r.top);
    }
  });
})();
