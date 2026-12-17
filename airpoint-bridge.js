/*! AirPoint bridge 2.0
 *
 *  Put this on pages YOU control so AirPoint can point at, click, double-click,
 *  right-click, scroll, zoom and type in them.
 *
 *    <script src="airpoint-bridge.js" data-allow="http://localhost"></script>
 *
 *  data-allow = the address(es) of the AirPoint page that may control this page
 *               (comma separated, scheme + host + port, no path).
 *
 *  It does nothing unless the page is inside an iframe.
 *
 *  Your page can take over a gesture:
 *    document.addEventListener('airpoint:click', e => { e.preventDefault(); … });
 *  Normal DOM events (click, dblclick, contextmenu) are fired too.
 */
(() => {
  'use strict';

  if (window.top === window || window.__apBridge) return;
  window.__apBridge = 1;

  const me = document.currentScript;
  const allow = ((me && me.dataset.allow) || '').split(',').map(s => s.trim()).filter(Boolean);
  if (!allow.length) {
    console.warn('[AirPoint bridge] Add data-allow="http://your-airpoint-address" to the script tag.');
    return;
  }
  const isAllowed = origin => allow.includes('*') || allow.includes(origin);
  const post = msg => allow.forEach(o => {
    try { parent.postMessage(Object.assign({ airpoint: 1 }, msg), o); } catch (_) { /* wrong origin */ }
  });

  /* ---- What counts as something you can point at --------------------------- */
  const SELECTOR = [
    'a[href]', 'button', 'input:not([type=hidden])', 'select', 'textarea', 'summary', 'label',
    '[role=button]', '[role=link]', '[role=tab]', '[role=menuitem]', '[role=checkbox]', '[role=switch]',
    '[onclick]', '[contenteditable=""]', '[contenteditable=true]', '[data-airpoint=target]'
  ].join(',');

  const isEditable = el =>
    el.isContentEditable || el.tagName === 'TEXTAREA' ||
    (el.tagName === 'INPUT' && !/^(button|submit|checkbox|radio|reset|file|image|range|color)$/i.test(el.type));

  const labelOf = el => String(
    el.dataset.airpointName || el.getAttribute('aria-label') || el.title || el.alt ||
    (el.labels && el.labels[0] && el.labels[0].innerText) || el.placeholder ||
    (el.type !== 'password' && el.value) ||
    (el.innerText || el.textContent || '').trim() ||
    (el.querySelector && (el.querySelector('img[alt]') || {}).alt) || 'item'
  ).replace(/\s+/g, ' ').slice(0, 60);

  const roleOf = el =>
    el.tagName === 'A' ? 'Link'
    : el.tagName === 'BUTTON' || el.getAttribute('role') === 'button' ? 'Button'
    : isEditable(el) ? 'Field'
    : el.tagName === 'SELECT' ? 'Menu'
    : el.type === 'checkbox' ? 'Checkbox' : '';

  const describe = el => (roleOf(el) ? roleOf(el) + ': ' : '') + labelOf(el);

  const fireMouse = (el, type, x, y, extra) => el.dispatchEvent(new MouseEvent(type, Object.assign({
    bubbles: true, cancelable: true, view: window, clientX: x, clientY: y,
    button: 0, buttons: type === 'mouseup' ? 0 : 1
  }, extra)));

  /* ---- Highlight box drawn inside your page ------------------------------------ */
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483647;border:2px solid #ffc21a;border-radius:6px;box-shadow:0 0 16px rgba(255,194,26,.7);display:none';
  document.documentElement.appendChild(box);
  let current = null;

  (function follow() {
    requestAnimationFrame(follow);
    if (current && current.isConnected) {
      const r = current.getBoundingClientRect();
      box.style.cssText += `;display:block;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
    } else box.style.display = 'none';
  })();

  /* ---- Target lookup --------------------------------------------------------------- */
  const pick = (x, y) => {
    const el = document.elementFromPoint(x, y), hit = el && el.closest(SELECTOR);
    return hit && !hit.closest('[data-airpoint=ignore]') ? hit : null;
  };

  function setHover(el) {
    if (el === current) return;
    current = el;
    post({ t: 'hover', name: el ? describe(el) : '' });
  }

  /* ---- Gestures from AirPoint ------------------------------------------------------- */
  function activate(x, y) {
    const el = pick(x, y) || current || document.elementFromPoint(x, y);   // like a real mouse: a click lands on whatever is there
    if (!el) return null;
    // your page can take over: document.addEventListener('airpoint:click', e => { e.preventDefault(); … })
    if (!el.dispatchEvent(new CustomEvent('airpoint:click', { bubbles: true, cancelable: true, detail: { x, y } }))) return null;
    if (el.tagName === 'A' && el.target === '_blank' && el.href) { location.href = el.href; return null; }
    try { el.focus({ preventScroll: true }); } catch (_) { /* not focusable */ }
    fireMouse(el, 'mousedown', x, y);
    fireMouse(el, 'mouseup', x, y);
    if (isEditable(el)) post({ t: 'edit', on: true });
    else el.click();
    return el;
  }

  function dblclickAt(x, y) {
    const el = pick(x, y) || current;
    if (el) el.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, detail: 2 }));
  }

  function contextAt(x, y) {
    const el = pick(x, y) || current || document.elementFromPoint(x, y);
    if (!el) return;
    const link = el.closest && el.closest('a[href]');
    // if the page handles contextmenu itself (and cancels it) we stay out of the way
    const free = el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 2, buttons: 2 }));
    if (free) post({ t: 'ctx', x, y, href: link ? link.href : '', name: describe(el) });
  }

  function scrollAt(x, y, dy) {
    let el = document.elementFromPoint(x, y);
    while (el && el !== document.body && el !== document.documentElement) {
      if (/(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 2) { el.scrollTop += dy; return; }
      el = el.parentElement;
    }
    window.scrollBy(0, dy);
  }

  function typeKey(k) {
    const el = document.activeElement;
    if (!el || !isEditable(el)) return;
    if (k === '\u232b' || k === 'bs') document.execCommand('delete');
    else if (k === '\u23ce' || k === 'enter') {
      const go = el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true, cancelable: true }));
      if (go) {
        if (el.tagName === 'TEXTAREA' || el.isContentEditable) document.execCommand('insertLineBreak');
        else if (el.form) el.form.requestSubmit();
      }
    } else document.execCommand('insertText', false, k === 'space' ? ' ' : k);
  }

  /* ---- Messages: only from the allowed AirPoint page -------------------------------- */
  addEventListener('message', e => {
    const d = e.data;
    if (!isAllowed(e.origin) || e.source !== parent || !d || d.airpoint !== 1) return;
    if (d.t === 'move') setHover(pick(+d.x, +d.y));
    else if (d.t === 'leave') setHover(null);
    else if (d.t === 'click') activate(+d.x, +d.y);
    else if (d.t === 'dblclick') dblclickAt(+d.x, +d.y);
    else if (d.t === 'context') contextAt(+d.x, +d.y);
    else if (d.t === 'scroll') scrollAt(+d.x, +d.y, +d.dy || 0);
    else if (d.t === 'zoom') document.documentElement.style.zoom = Math.max(0.5, Math.min(3, +d.z || 1));
    else if (d.t === 'key') typeKey(String(d.k).slice(0, 8));
  });

  addEventListener('focusout', () => setTimeout(() => {
    if (!document.activeElement || !isEditable(document.activeElement)) post({ t: 'edit', on: false });
  }, 60));

  /* ---- Magnetic snapping: tell AirPoint where the buttons are ------------------------ */
  let snapTimer = 0;
  function sendTargets() {
    snapTimer = 0;
    const list = [];
    document.querySelectorAll(SELECTOR).forEach(el => {
      if (list.length >= 200) return;
      const r = el.getBoundingClientRect();
      if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > innerHeight || r.right < 0 || r.left > innerWidth) return;
      list.push([Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]);
    });
    post({ t: 'targets', list });
  }
  const scheduleTargets = () => { if (!snapTimer) snapTimer = setTimeout(sendTargets, 250); };
  addEventListener('scroll', scheduleTargets, true);
  addEventListener('resize', scheduleTargets);
  new MutationObserver(scheduleTargets).observe(document.documentElement, { childList: true, subtree: true, attributes: true });

  /* ---- Mouse stands in for the hand when you test without a camera ------------------- */
  if (me.dataset.forwardMouse !== 'off') {
    ['move', 'down', 'up'].forEach(kind =>
      addEventListener('mouse' + kind, e => { if (e.isTrusted) post({ t: 'mouse', k: kind, x: e.clientX, y: e.clientY, b: e.button }); }, true));
    // real clicks are replaced by AirPoint's own, otherwise everything would fire twice
    ['click', 'dblclick'].forEach(type =>
      addEventListener(type, e => { if (e.isTrusted && e.detail > 0) { e.preventDefault(); e.stopImmediatePropagation(); } }, true));
    addEventListener('contextmenu', e => { if (e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  }

  post({ t: 'ready', url: location.href, title: document.title });
  scheduleTargets();
})();
