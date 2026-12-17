/* ==========================================================================
   AirPoint · Photos and Music
   Both read the real folders of your computer through files.php:
     Photos  – thumbnails of the pictures in your Pictures folder (and sub-folders)
     Music   – the audio files in your Music folder, with a player
   Use the buttons at the top to switch to Desktop, Downloads, Documents …
   Needs the PHP services (see README). Read-only.
   ========================================================================== */
(function () {
  'use strict';
  const { $, escape, state: S } = AP;
  const enc = encodeURIComponent;
  const api = q => AP.files.api(q);
  const fileUrl = (root, path, dl) => `files.php?action=get&root=${enc(root)}&path=${enc(path)}${dl ? '&dl=1' : ''}`;
  const copy = text => (navigator.clipboard ? navigator.clipboard.writeText(text) : Promise.reject()).then(() => AP.toast('Copied: ' + text), () => AP.toast(text));
  const HINT = 'Make sure AirPoint runs from your PHP/WAMP server and the folder exists (see config.php).';
  const notice = (label, key) => `<div class="glass" style="padding:10px 14px;margin-bottom:10px;font-size:13px;color:var(--accent-text)">
      AirPoint cannot find your <b>${label}</b> folder, so it is showing another place. Open <a href="files.php?action=diagnose" target="_blank" rel="noopener">files.php?action=diagnose</a> to see what PHP can reach,
      then fix <code>${key}</code> (or <code>$HOME_OVERRIDE</code>) in <code>config.php</code>.</div>`;

  function sourceRow(places, current, act) {
    return places.map(p => `<button class="btn ghost tgt ${p.id === current ? 'sel' : ''}" data-act="${act}" data-arg="${escape(p.id)}" data-name="${escape(p.label)}">${p.icon || ''} ${escape(p.label)}</button>`).join('');
  }
  async function pickRoot(wanted) {
    const roots = (await api({ action: 'roots' })).roots;
    if (!roots.length) throw new Error('AirPoint found no folders on this computer. Open files.php?action=diagnose in your browser, then set $HOME_OVERRIDE in config.php (for example C:/Users/YourName). ' + HINT);
    const hit = roots.find(r => r.id === wanted);
    return { roots, root: (hit || roots[0]).id, missing: !hit };
  }

  /* ======================================================================
     PHOTOS
     ====================================================================== */
  const PER_PAGE = 18;
  const P = { roots: [], root: null, items: [], page: 0, idx: -1, loading: true, error: '', truncated: false, slide: 0, missing: false, chosen: false };
  const photoName = i => P.items[i].name;

  function drawPhotos() {
    const box = $('#phBox');
    if (!box) return;
    if (P.loading) { box.innerHTML = '<div class="fm-empty">Looking for photos\u2026</div>'; return; }
    if (P.error) { box.innerHTML = `<div class="fm-empty" style="color:var(--accent-text)">${escape(P.error)}</div>`; return; }
    const src = (P.missing ? notice('Pictures', "'pictures'") : '') + `<div class="row" style="margin-bottom:10px">${sourceRow(P.roots, P.root, 'phroot')}</div>`;

    if (P.idx >= 0 && P.items[P.idx]) {                                   // ---- one photo, large
      const it = P.items[P.idx];
      box.innerHTML = `
        <div class="row" style="margin-bottom:8px">
          <button class="btn tgt" data-act="phback" data-name="All photos">\u2039 All photos</button>
          <button class="btn ghost tgt" data-act="phnav" data-arg="-1" data-name="Previous photo">\u2039 Prev</button>
          <button class="btn ghost tgt" data-act="phnav" data-arg="1" data-name="Next photo">Next \u203a</button>
          <button class="btn ghost tgt ${P.slide ? 'sel' : ''}" data-act="phslide" data-name="Slideshow">${P.slide ? '\u275a\u275a Stop slideshow' : '\u25b6 Slideshow'}</button>
          <button class="btn ghost tgt" data-act="phdl" data-name="Download">Download</button>
        </div>
        <div class="ph-view" data-ctx="photo" data-idx="${P.idx}"><img class="zoomable tgt" data-dbl="phzoom" data-ctx="photo" data-idx="${P.idx}" data-name="${escape(it.name)}" src="${fileUrl(P.root, it.path)}" alt="${escape(it.name)}"></div>
        <small style="color:var(--mut)">${escape(it.name)} \u00b7 ${P.idx + 1} of ${P.items.length} \u00b7 spread two fingers or double-click to zoom \u00b7 right-click for options</small>`;
      return;
    }
    const pages = Math.max(1, Math.ceil(P.items.length / PER_PAGE)), from = P.page * PER_PAGE;
    const slice = P.items.slice(from, from + PER_PAGE);
    box.innerHTML = src + (P.items.length ? `
      <div class="row" style="margin-bottom:10px;align-items:center">
        <span style="color:var(--mut);font-size:13px">${P.items.length}${P.truncated ? '+' : ''} photos \u00b7 page ${P.page + 1} of ${pages}</span>
        <button class="btn ghost tgt" data-act="phpage" data-arg="-1" data-name="Previous page">\u2039</button>
        <button class="btn ghost tgt" data-act="phpage" data-arg="1" data-name="Next page">\u203a</button>
      </div>
      <div class="ph-grid">${slice.map((it, k) => `<div class="ph tgt" data-act="phopen" data-arg="${from + k}" data-ctx="photo" data-idx="${from + k}" data-name="${escape(it.name)}"><img loading="lazy" alt="" src="files.php?action=thumb&root=${enc(P.root)}&path=${enc(it.path)}&w=260"></div>`).join('')}</div>`
      : '<div class="fm-empty">No photos in this folder. Choose another place above.</div>');
  }

  async function loadPhotos(wanted) {
    P.loading = true; P.error = ''; P.idx = -1; P.page = 0; drawPhotos();
    try {
      const r = await pickRoot(wanted || (P.chosen ? P.root : 'pictures'));
      P.roots = r.roots; P.root = r.root; P.missing = r.missing && !P.chosen && !wanted;
      const j = await api({ action: 'find', root: P.root, kind: 'image', path: '', depth: 3, limit: 400 });
      P.items = j.items; P.truncated = j.truncated;
    } catch (e) { P.error = e.message; }
    P.loading = false; drawPhotos();
  }
  function stopSlide() { if (P.slide) { clearInterval(P.slide); P.slide = 0; } }

  AP.media = { photos: {}, music: {} };
  AP.media.photos.html = () => '<div id="phBox"></div>';
  AP.media.photos.init = () => { AP.kb.target = null; loadPhotos(); };
  AP.media.photos.leave = stopSlide;
  AP.media.photos.menuFor = d => {
    const i = +d.idx, it = P.items[i];
    if (!it) return [];
    return [
      { label: P.idx === i ? 'Back to all photos' : 'Open photo', run: () => (P.idx === i ? AP.act.phback() : AP.act.phopen(i)) },
      { label: 'Download', run: () => AP.act.phdl(i) },
      { label: 'Open in new tab', run: () => AP.act.phext(i) },
      { label: 'Copy path', run: () => copy(P.root + ':/' + it.path) }
    ];
  };
  AP.media.photos.menuBackground = () => P.idx >= 0
    ? [{ label: 'Next photo', run: () => AP.act.phnav(1) }, { label: 'Previous photo', run: () => AP.act.phnav(-1) }, { label: P.slide ? 'Stop slideshow' : 'Start slideshow', run: () => AP.act.phslide() }, { label: 'Back to all photos', run: () => AP.act.phback() }]
    : [{ label: 'Refresh', run: () => loadPhotos() }, { label: 'Next page', run: () => AP.act.phpage(1) }, { label: 'Previous page', run: () => AP.act.phpage(-1) }];

  AP.act.phroot = id => { AP.shield(300); P.chosen = true; loadPhotos(id); };
  AP.act.phopen = i => { AP.shield(450); P.idx = +i; drawPhotos(); };
  AP.act.phback = () => { stopSlide(); P.idx = -1; P.page = Math.floor(Math.max(0, P.page)); drawPhotos(); };
  AP.act.phnav = d => { if (!P.items.length) return; P.idx = (P.idx + +d + P.items.length) % P.items.length; drawPhotos(); };
  AP.act.phpage = d => { const pages = Math.max(1, Math.ceil(P.items.length / PER_PAGE)); P.page = (P.page + +d + pages) % pages; drawPhotos(); };
  AP.act.phslide = () => { if (P.slide) stopSlide(); else P.slide = setInterval(() => AP.act.phnav(1), 3500); drawPhotos(); };
  AP.act.phzoom = (a, el) => { const img = el && el.tagName === 'IMG' ? el : $('.ph-view img'); if (!img) return; const z = img.dataset.z === '2' ? 1 : 2; img.dataset.z = z; img.style.transform = `scale(${z})`; };
  AP.act.phdl = i => {
    i = i === undefined || isNaN(+i) ? P.idx : +i;
    if (!P.items[i]) return;
    const a = document.createElement('a'); a.href = fileUrl(P.root, P.items[i].path, true); a.download = P.items[i].name; document.body.appendChild(a); a.click(); a.remove();
  };
  AP.act.phext = i => {
    i = i === undefined || isNaN(+i) ? P.idx : +i;
    if (P.items[i] && !window.open(fileUrl(P.root, P.items[i].path), '_blank', 'noopener')) AP.toast('The browser blocked the new tab. Use the Download button instead.');
  };
  addEventListener('keydown', e => {
    if (S.appId !== 'photos' || P.idx < 0 || /INPUT|TEXTAREA/.test(e.target.tagName || '')) return;
    if (e.key === 'ArrowRight') AP.act.phnav(1); else if (e.key === 'ArrowLeft') AP.act.phnav(-1);
  });

  /* ======================================================================
     MUSIC
     ====================================================================== */
  const audio = new Audio();
  audio.preload = 'metadata';
  const M = { roots: [], root: null, items: [], idx: -1, loading: true, error: '', loaded: false, shuffle: false, repeat: 'off', truncated: false, missing: false, chosen: false };
  audio.volume = 0.8;

  const title = it => it.name.replace(/\.[^.]+$/, '');
  const folderOf = it => (it.path.includes('/') ? it.path.slice(0, it.path.lastIndexOf('/')) : '');
  const clock = t => (isFinite(t) ? Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0') : '0:00');

  function drawMusicNow() {
    const box = $('#muNow');
    if (!box) return;
    const it = M.items[M.idx], on = !audio.paused && !audio.ended;
    const pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
    box.innerHTML = `
      <div style="min-width:0"><h3 style="margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${it ? escape(title(it)) : 'Nothing playing'}</h3>
      <p style="color:var(--mut);margin:4px 0;font-size:13px">${it ? escape(folderOf(it) || 'Music') : 'Choose a track below'}</p>
      <div class="eq ${on ? 'on' : ''}">${'<i></i>'.repeat(14)}</div>
      <div class="mu-bar"><i style="width:${pct}%"></i></div>
      <div style="display:flex;justify-content:space-between;font-size:12px;color:var(--mut)"><span>${clock(audio.currentTime)}</span><span>${clock(audio.duration)}</span></div></div>
      <div class="mu-ctl">
        <button class="btn ghost tgt" data-act="mprev" data-name="Previous track">\u23ee</button>
        <button class="btn ghost tgt" data-act="mseek" data-arg="-10" data-name="Back 10 seconds">\u23ea 10</button>
        <button class="btn tgt" data-act="mtoggle" data-name="Play or pause">${on ? '\u275a\u275a Pause' : '\u25b6 Play'}</button>
        <button class="btn ghost tgt" data-act="mseek" data-arg="10" data-name="Forward 10 seconds">10 \u23e9</button>
        <button class="btn ghost tgt" data-act="mnext" data-name="Next track">\u23ed</button>
        <button class="btn ghost tgt ${M.shuffle ? 'sel' : ''}" data-act="mshuffle" data-name="Shuffle">\ud83d\udd00</button>
        <button class="btn ghost tgt ${M.repeat !== 'off' ? 'sel' : ''}" data-act="mrepeat" data-name="Repeat">${M.repeat === 'one' ? '\ud83d\udd02' : '\ud83d\udd01'}</button>
        <button class="btn ghost tgt" data-act="mvol" data-arg="-0.1" data-name="Quieter">\ud83d\udd09</button>
        <button class="btn ghost tgt" data-act="mvol" data-arg="0.1" data-name="Louder">\ud83d\udd0a ${Math.round(audio.volume * 100)}%</button>
      </div>`;
  }

  function drawMusicList() {
    const box = $('#muList'), src = $('#muSrc');
    if (!box) return;
    if (src) src.innerHTML = (M.missing ? notice('Music', "'music'") : '') + sourceRow(M.roots, M.root, 'muroot');
    if (M.loading) box.innerHTML = '<div class="fm-empty">Looking for music\u2026</div>';
    else if (M.error) box.innerHTML = `<div class="fm-empty" style="color:var(--accent-text)">${escape(M.error)}</div>`;
    else if (!M.items.length) box.innerHTML = '<div class="fm-empty">No music in this folder. Choose another place above.</div>';
    else box.innerHTML = M.items.map((it, i) => `<div class="trk glass tgt ${i === M.idx ? 'on' : ''}" data-act="mplay" data-arg="${i}" data-ctx="track" data-idx="${i}" data-name="${escape(title(it))}"><span class="n">${i === M.idx && !audio.paused ? '\u25b6' : i + 1}</span><span class="t">${escape(title(it))}</span><span class="f">${escape(folderOf(it))}</span></div>`).join('') + (M.truncated ? '<div class="fm-empty">Showing the first tracks only.</div>' : '');
  }

  async function loadMusic(wanted) {
    M.loading = true; M.error = ''; drawMusicList();
    try {
      const r = await pickRoot(wanted || (M.chosen ? M.root : 'music'));
      M.roots = r.roots; M.missing = r.missing && !M.chosen && !wanted; if (r.root !== M.root) M.idx = -1;
      M.root = r.root;
      const j = await api({ action: 'find', root: M.root, kind: 'audio', path: '', depth: 3, limit: 400 });
      if (M.idx >= 0) audio.pause();
      M.items = j.items; M.truncated = j.truncated; M.loaded = true;
    } catch (e) { M.error = e.message; }
    M.loading = false; drawMusicList(); drawMusicNow();
  }

  function playIndex(i) {
    const it = M.items[i];
    if (!it) return;
    M.idx = i; audio.src = fileUrl(M.root, it.path);
    audio.play().catch(() => AP.toast('The browser needs one real click or key press on this page before it will play sound. Click anywhere with the mouse once, then try again.'));
    drawMusicList(); drawMusicNow();
  }
  const step = d => {
    if (!M.items.length) return;
    if (M.shuffle && M.items.length > 1) { let n; do { n = Math.floor(Math.random() * M.items.length); } while (n === M.idx); return playIndex(n); }
    playIndex((M.idx + d + M.items.length) % M.items.length);
  };
  ['timeupdate', 'play', 'pause', 'loadedmetadata'].forEach(ev => audio.addEventListener(ev, () => { drawMusicNow(); if (ev !== 'timeupdate') drawMusicList(); }));
  audio.addEventListener('ended', () => {
    if (M.repeat === 'one') { audio.currentTime = 0; audio.play(); }
    else if (M.repeat === 'all' || M.idx < M.items.length - 1 || M.shuffle) step(1);
  });
  audio.addEventListener('error', () => { if (audio.src) AP.toast('This file could not be played.'); });

  AP.media.music.html = () => `<div class="glass mu-now" id="muNow"></div><div class="row" id="muSrc" style="margin:10px 0"></div><div id="muList"></div>`;
  AP.media.music.init = () => { AP.kb.target = null; drawMusicNow(); if (M.loaded && !M.error) drawMusicList(); else loadMusic(); };
  AP.media.music.menuFor = d => {
    const i = +d.idx, it = M.items[i];
    if (!it) return [];
    return [
      { label: 'Play', run: () => playIndex(i) },
      { label: 'Download', run: () => { const a = document.createElement('a'); a.href = fileUrl(M.root, it.path, true); a.download = it.name; document.body.appendChild(a); a.click(); a.remove(); } },
      { label: 'Copy path', run: () => copy(M.root + ':/' + it.path) }
    ];
  };
  AP.media.music.menuBackground = () => [
    { label: audio.paused ? 'Play' : 'Pause', run: () => AP.act.mtoggle() }, { label: 'Next track', run: () => step(1) },
    { label: 'Previous track', run: () => step(-1) }, { label: 'Refresh list', run: () => loadMusic() }
  ];

  AP.act.muroot = id => { AP.shield(300); M.chosen = true; loadMusic(id); };
  AP.act.mplay = i => playIndex(+i);
  AP.act.mtoggle = () => { if (M.idx < 0) return playIndex(0); if (audio.paused) audio.play().catch(() => AP.toast('Click once with the mouse so the browser allows sound.')); else audio.pause(); };
  AP.act.mnext = () => step(1);
  AP.act.mprev = () => { if (audio.currentTime > 4) audio.currentTime = 0; else step(-1); };
  AP.act.mseek = d => { if (audio.duration) audio.currentTime = AP.clamp(audio.currentTime + +d, 0, audio.duration); };
  AP.act.mshuffle = () => { M.shuffle = !M.shuffle; drawMusicNow(); };
  AP.act.mrepeat = () => { M.repeat = { off: 'all', all: 'one', one: 'off' }[M.repeat]; drawMusicNow(); };
  AP.act.mvol = d => { audio.volume = Math.round(AP.clamp(audio.volume + +d, 0, 1) * 10) / 10; drawMusicNow(); };
})();
