/* ==========================================================================
   AirPoint · Files app
   Browse the folders of your own computer by hand gesture.

   Two sources, same interface:
     server  – files.php on your local WAMP server serves Desktop, Documents,
               Downloads … (read-only, localhost only, see docs/SECURITY.md).
               Works with hand clicks.
     picked  – the browser's File System Access API (Chrome / Edge). The
               browser only opens its folder dialog after a REAL mouse click or
               key press (press O), never from a camera gesture.
   ========================================================================== */
(function () {
  'use strict';
  const { $, escape } = AP;
  const enc = encodeURIComponent;

  const EXT = {
    image: 'png jpg jpeg gif webp svg bmp avif ico',
    audio: 'mp3 wav ogg oga m4a aac flac opus',
    video: 'mp4 webm ogv mov m4v',
    pdf: 'pdf',
    text: 'txt md markdown json csv tsv log js mjs css html htm php py xml yml yaml ini cfg conf sql sh bat ts tsx jsx java c cpp h cs go rs rb'
  };
  const KIND = {};
  Object.keys(EXT).forEach(k => EXT[k].split(' ').forEach(e => { KIND[e] = k; }));
  const ICON = { dir: '\ud83d\udcc1', image: '\ud83d\uddbc\ufe0f', audio: '\ud83c\udfb5', video: '\ud83c\udfac', pdf: '\ud83d\udcd5', text: '\ud83d\udcc4', other: '\ud83d\udce6' };
  const extOf = n => (n.includes('.') ? n.split('.').pop().toLowerCase() : '');
  const kindOf = it => (it.type === 'dir' ? 'dir' : KIND[extOf(it.name)] || 'other');
  const join = (a, b) => (a ? a + '/' + b : b);
  const sizeText = n => (n == null ? '' : n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB');

  /* ---- Source 1: files.php ---------------------------------------------- */
  async function api(q) {
    let res;
    try { res = await fetch('files.php?' + new URLSearchParams(q)); }
    catch (_) { throw new Error('Cannot reach files.php. Run AirPoint from your local PHP/WAMP server.'); }
    const json = await res.json().catch(() => null);
    if (!json) throw new Error('files.php did not answer. Is PHP running? (HTTP ' + res.status + ')');
    if (!res.ok || !json.ok) throw new Error(json.error || 'HTTP ' + res.status);
    return json;
  }
  const server = {
    name: 'server',
    async places() { return (await api({ action: 'roots' })).roots; },
    list: (root, path) => api({ action: 'list', root, path }),
    async url(root, path, download) { return `files.php?action=get&root=${enc(root)}&path=${enc(path)}${download ? '&dl=1' : ''}`; },
    async text(root, path) { const r = await fetch(`files.php?action=text&root=${enc(root)}&path=${enc(path)}`); return r.text(); }
  };

  /* ---- Source 2: a folder picked in the browser ------------------------- */
  const handles = {};
  let pickCount = 0;
  const picked = {
    name: 'picked',
    async places() { return Object.entries(handles).map(([id, h]) => ({ id, label: h.name, icon: '\ud83d\udcc2' })); },
    async dir(root, path) { let h = handles[root]; for (const seg of path.split('/').filter(Boolean)) h = await h.getDirectoryHandle(seg); return h; },
    async list(root, path) {
      const dir = await this.dir(root, path), items = [];
      for await (const [name, entry] of dir.entries()) {
        if (name[0] === '.') continue;
        items.push({ name, type: entry.kind === 'directory' ? 'dir' : 'file', size: null });
        if (items.length >= 600) break;
      }
      items.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name, undefined, { numeric: true }) : a.type === 'dir' ? -1 : 1));
      const parts = path.split('/').filter(Boolean);
      return { ok: true, path, parent: parts.length ? parts.slice(0, -1).join('/') : null, items };
    },
    async file(root, path) {
      const parts = path.split('/').filter(Boolean), name = parts.pop();
      return (await (await this.dir(root, parts.join('/'))).getFileHandle(name)).getFile();
    },
    async url(root, path) { return URL.createObjectURL(await this.file(root, path)); },
    async text(root, path) { return (await this.file(root, path)).slice(0, 40000).text(); }
  };

  /* ---- Component state --------------------------------------------------- */
  const F = (AP.files = {});
  F.api = api;                // shared with the Photos and Music apps
  const M = { src: server, places: [], root: null, path: '', items: [], sel: -1, error: '', loading: true, prev: null };

  F.html = () => '<div class="fm" id="fm"></div>';

  F.init = async () => {
    AP.kb.target = null;
    M.sel = -1; M.prev = null; M.error = ''; M.loading = true; draw();
    try {
      M.places = await server.places().catch(() => []);
      if (!M.places.length && !Object.keys(handles).length) throw new Error('No local folders are available. Check config.php (see README).');
      if (!M.root || !M.places.concat(await picked.places()).some(p => p.id === M.root)) {
        M.src = M.places.length ? server : picked;
        M.root = (M.places[0] || (await picked.places())[0]).id; M.path = '';
      }
      await open(M.root, M.path);
    } catch (e) { M.error = e.message; M.loading = false; draw(); }
  };

  async function open(root, path) {
    M.loading = true; M.error = ''; draw();
    try {
      const data = await M.src.list(root, path);
      M.root = root; M.path = data.path || ''; M.items = data.items || []; M.sel = -1; M.prev = null;
    } catch (e) { M.error = e.message; }
    M.loading = false; draw();
  }

  /* ---- Drawing ------------------------------------------------------------- */
  function allPlaces() { return M.places.map(p => Object.assign({ src: 'server' }, p)).concat(Object.entries(handles).map(([id, h]) => ({ id, label: h.name, icon: '\ud83d\udcc2', src: 'picked' }))); }

  function draw() {
    const box = $('#fm');
    if (!box) return;
    const places = allPlaces();
    const side = places.map(p => `<button class="btn ghost tgt ${p.id === M.root ? 'sel' : ''}" data-act="froot" data-arg="${escape(p.id)}" data-src="${p.src}" data-name="${escape(p.label)}">${p.icon || ''} ${escape(p.label)}</button>`).join('') +
      '<button class="btn tgt" data-act="fpick" data-name="Choose a folder">\ud83d\udcc2 Choose folder\u2026</button>' +
      '<small style="color:var(--mut);font-size:11px">Needs a real click or the O key</small>';

    const segs = M.path.split('/').filter(Boolean);
    let acc = '';
    const place = places.find(p => p.id === M.root);
    const crumbs = `<button class="btn ghost tgt" data-act="fup" data-name="Up one folder">\u2191 Up</button>` +
      `<button class="btn ghost tgt" data-act="fgo" data-arg="" data-name="${escape(place ? place.label : 'Home')}">${escape(place ? place.label : 'Home')}</button>` +
      segs.map(s => { acc = join(acc, s); return `<span>\u203a</span><button class="btn ghost tgt" data-act="fgo" data-arg="${escape(acc)}" data-name="${escape(s)}">${escape(s)}</button>`; }).join('') +
      '<button class="btn ghost tgt" data-act="frefresh" data-name="Refresh">\u27f3</button>';

    let main;
    if (M.loading) main = '<div class="fm-empty">Loading\u2026</div>';
    else if (M.error) main = `<div class="fm-empty" style="color:var(--amber)">${escape(M.error)}</div>`;
    else if (!M.items.length) main = '<div class="fm-empty">This folder is empty.</div>';
    else main = '<div class="fm-grid">' + M.items.slice(0, 400).map((it, i) => {
      const k = kindOf(it);
      return `<div class="fi tgt glass ${i === M.sel ? 'on' : ''}" data-act="fclick" data-arg="${i}" data-dbl="fdbl" data-ctx="file" data-idx="${i}" data-name="${escape(it.name)}"><div class="e">${ICON[k]}</div><span>${escape(it.name)}</span></div>`;
    }).join('') + '</div>';

    box.className = 'fm' + (M.prev ? ' has-prev' : '');
    box.innerHTML = `<div class="fm-side">${side}</div><div class="fm-main"><div class="crumbs">${crumbs}</div>${main}</div>${M.prev ? `<div class="prev glass">${M.prev}</div>` : ''}`;
  }

  /* ---- Selecting and previewing ------------------------------------------- */
  const itemPath = i => join(M.path, M.items[i].name);

  async function preview(i) {
    const it = M.items[i], kind = kindOf(it), path = itemPath(i);
    M.sel = i;
    const head = `<b>${escape(it.name)}</b><div class="meta">${kind}${it.size != null ? ' \u00b7 ' + sizeText(it.size) : ''}</div>`;
    const tools = `<div class="row"><button class="btn ghost tgt" data-act="fdl" data-name="Download">Download</button><button class="btn ghost tgt" data-act="fext" data-name="Open in new tab">New tab</button><button class="btn ghost tgt" data-act="fclose" data-name="Close preview">Close</button></div>`;
    let body = '';
    try {
      const url = await M.src.url(M.root, path);
      if (kind === 'image') body = `<img class="zoomable" src="${url}" alt="${escape(it.name)}">`;
      else if (kind === 'video') body = `<video id="pv" src="${url}" preload="metadata"></video><button class="btn tgt" data-act="fmedia" data-name="Play or pause">\u25b6 / \u275a\u275a</button>`;
      else if (kind === 'audio') body = `<audio id="pv" src="${url}" preload="metadata"></audio><button class="btn tgt" data-act="fmedia" data-name="Play or pause">\u25b6 / \u275a\u275a</button>`;
      else if (kind === 'pdf') body = `<iframe src="${url}" title="${escape(it.name)}"></iframe>`;
      else if (kind === 'text') body = `<pre>${escape((await M.src.text(M.root, path)).slice(0, 12000))}</pre>`;
      else body = '<div class="meta">No preview for this file type. Use Download or New tab.</div>';
    } catch (e) { body = `<div class="meta" style="color:var(--amber)">${escape(e.message)}</div>`; }
    M.prev = head + body + tools;
    draw();
  }

  /* ---- Actions (called from data-act / data-dbl / context menu) ------------ */
  AP.act.fclick = async i => {
    i = +i;
    const it = M.items[i];
    if (!it) return;
    if (it.type === 'dir') { AP.shield(450); return open(M.root, itemPath(i)); }
    return preview(i);
  };
  AP.act.fdbl = i => { if (M.items[+i] && M.items[+i].type === 'file') AP.act.fext(+i); };
  AP.act.fgo = p => { AP.shield(300); open(M.root, p || ''); };
  AP.act.fup = () => { if (M.path) { AP.shield(300); open(M.root, M.path.split('/').slice(0, -1).join('/')); } };
  AP.act.frefresh = () => open(M.root, M.path);
  AP.act.fclose = () => { M.prev = null; M.sel = -1; draw(); };
  AP.act.froot = (id, el) => { M.src = el.dataset.src === 'picked' ? picked : server; AP.shield(300); open(id, ''); };
  AP.act.fmedia = () => { const m = $('#pv'); if (m) (m.paused ? m.play() : m.pause()); };
  AP.act.fdl = async i => {
    i = i === undefined || i === '' || isNaN(+i) ? M.sel : +i;
    if (!M.items[i]) return;
    const a = document.createElement('a');
    a.href = await M.src.url(M.root, itemPath(i), true); a.download = M.items[i].name;
    document.body.appendChild(a); a.click(); a.remove();
  };
  AP.act.fext = async i => {
    i = i === undefined || isNaN(+i) ? M.sel : +i;
    if (!M.items[i]) return;
    const w = window.open(await M.src.url(M.root, itemPath(i)), '_blank', 'noopener');
    if (!w) AP.toast('The browser blocked the new tab. Use the mouse once, or press Download.');
  };
  AP.act.fpick = async () => {
    if (!window.showDirectoryPicker) return AP.toast('This browser cannot pick folders. Use Chrome or Edge, or use the folders in the list.');
    try {
      const h = await window.showDirectoryPicker({ mode: 'read' });
      const id = 'picked' + (++pickCount); handles[id] = h;
      M.src = picked; await open(id, '');
    } catch (e) {
      if (e.name === 'AbortError') return;
      AP.toast(e.name === 'SecurityError' ? 'Browsers only open the folder dialog after a real click or key press. Press O on your keyboard.' : e.message);
    }
  };
  F.pickWithKey = () => AP.act.fpick();

  /* right-click menu for files and folders */
  F.menuFor = i => {
    const it = M.items[i];
    if (!it) return [];
    if (it.type === 'dir') return [{ label: 'Open folder', run: () => AP.act.fclick(i) }];
    return [
      { label: 'Preview', run: () => AP.act.fclick(i) },
      { label: 'Open in new tab', run: () => AP.act.fext(i) },
      { label: 'Download', run: () => AP.act.fdl(i) },
      { label: 'Copy path', run: () => copy(M.root + ':/' + itemPath(i)) }
    ];
  };
  F.menuBackground = () => [
    { label: 'Up one folder', run: () => AP.act.fup() },
    { label: 'Refresh', run: () => AP.act.frefresh() },
    { label: 'Choose folder\u2026 (needs real click)', run: () => AP.act.fpick() }
  ];
  function copy(text) {
    (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => AP.toast('Copied: ' + text), () => AP.toast(text));
  }
})();
