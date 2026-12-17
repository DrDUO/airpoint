<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="assets/img/logo-dark.png"><img src="assets/img/logo.png" alt="AirPoint – touchless gesture control" width="420"></picture></p>

<p align="center"><b>Point, click, double-click, right-click, drag, scroll and zoom with just your hand and a webcam.</b></p>

<p align="center"><img src="docs/screenshots/00-interface-3d-showcase.png" alt="AirPoint 3D interface" width="900"></p>

## What is AirPoint?

AirPoint is a touchless interface that runs in your browser. A webcam watches your hand, a hand-tracking model finds 21 landmarks, and a small interaction engine turns finger movements into the same actions a mouse gives you. It ships with a 3D glass desktop (dark and light themes) and 14 gesture-friendly apps, including a web browser, a file explorer, **Photos and Music that play the real folders on your computer**, a whiteboard and a gesture trainer.

No cloud, no account, **no database**, no install beyond PHP. Camera frames are processed locally in the browser, and your settings, notes and tasks are kept in a single JSON file.

## The gesture language

| Action | Hand | Mouse (no camera) |
|---|---|---|
| **Point** | Index finger out, others curled | Move |
| **Click** | Pinch thumb + index, release | Left click |
| **Double-click** | Pinch twice quickly | Double click |
| **Right-click** | Pinch thumb + middle finger, release | Right click |
| **Drag** | Pinch, hold, then move | Press and move |
| **Scroll / zoom** | Two fingers up: slide = scroll, spread = zoom | – |
| **Switch screen** | Open palm, swipe | ← → |
| **Pause / resume** | Hold open palm 1.5 s | – |
| **Full screen** | Double-click the title bar, **Full** button, or press **F** | F / F11 |

Details, thresholds and the state machine are in [docs/GESTURES.md](docs/GESTURES.md).

## Quick start

You need PHP 8+ (WAMP, XAMPP, or `php -S`) and a Chromium-based browser (Chrome or Edge recommended).

```bash
git clone <https://github.com/DrDUO/airpoint/> airpoint
cd airpoint
php -S localhost:8000          # or copy the folder into WAMP's www directory
```

Open **http://localhost:8000/** and use it with the mouse straight away (demo mode). Press **Enable camera** to switch to hand control. Camera access works on `localhost` without HTTPS.

> `index.php` must be served by PHP (the footer year is rendered server-side). Pure static hosting such as GitHub Pages will show the footer tag unprocessed, and `proxy.php` / `files.php` will not run there.

### Tune it in two minutes

1. Open **Gesture Trainer**. Pinch and watch the two live meters.
2. If clicks fire too easily or not at all, change **Settings → Pinch sensitivity**.
3. Optional: **Calibrate** (point at four corners) for absolute pointing.

## Your data: one JSON file, no database

Settings, calibration, notes and tasks are saved in **`data/airpoint.json`** by `data.php`. The file is validated, written atomically, ignored by Git, and blocked from direct browser access on Apache (`data/.htaccess`). If PHP cannot be reached, AirPoint falls back to the browser's `localStorage`, so nothing is lost. Back it up or move it by copying that one file.

## Photos, Music and Files from your computer

* **Photos** shows thumbnails of your Pictures folder (and sub-folders) and opens them large, with next/previous, slideshow, zoom and download. Thumbnails need PHP's GD extension (enabled by default in WAMP); without it the original images are used.
* **Music** lists the audio files in your Music folder and plays them (play/pause, next/previous, ±10 s, shuffle, repeat, volume). Browsers only allow sound after one real mouse click or key press on the page. Pressing **Enable camera** with the mouse counts.
* Use the buttons at the top of either app to switch to Desktop, Downloads or Documents.

### Files

The **Files** app lists Desktop, Documents, Downloads, Pictures, Music and Videos through `files.php`, read-only and localhost-only. Preview images, text, PDF, audio and video, download a file, or open it in a new tab.

* On **WAMP**, if Apache runs as a Windows service it may not know your user folder. Set it once in `config.php`: `$HOME_OVERRIDE = 'C:/Users/YourName';`
* Add more folders in `config.php` under `$extra_roots`.
* **Choose folder…** uses the browser's own folder picker (Chrome/Edge). Browsers only allow that after a real mouse click or key press (press **O**), never from a camera gesture.

## Troubleshooting: Photos, Music or Files are empty

1. Open **http://localhost/airpoint/files.php?action=diagnose** (use your own address). It shows your user folder, every path AirPoint tried, which folders it found, and what to do.
2. **"home_exists": false** (common on WAMP when Apache runs as a Windows service): set your real user folder at the top of `config.php`:
   ```php
   $HOME_OVERRIDE = 'C:/Users/YourName';
   ```
3. **One folder is missing** (for example Music in a different place or on OneDrive): put its full path first in that folder's list in `config.php`:
   ```php
   'music' => ['Music', "\xF0\x9F\x8E\xB5", ['C:/Users/YourName/Music', 'Music']],
   ```
4. Reload with **Ctrl+F5**. Photos and Music also show a yellow note when they cannot find their folder.
5. If PHP runs as a different Windows user than you, give that user read access to the folder, or start WAMP from your own account.

## Make your own pages gesture-ready

Add one line to any page you control and AirPoint can point at, click, double-click, right-click, scroll, zoom and type in it:

```html
<script src="airpoint-bridge.js" data-allow="http://localhost:8000"></script>
```

Open it in the Browser app (add it to `MY_SITES` in `assets/js/browser-app.js`). See `demo-site.html`.

## Themes

Dark and light, with a transparent logo that switches between its dark-lettered and light-lettered versions. **Theme: Auto** follows your system; click it (or Settings → Theme) to force Light or Dark. The choice is saved.

## Project structure

```
airpoint/
├── index.php                  landing page (meta tags, footer, scripts)
├── config.php                 folders AirPoint may show, allowed hosts, data folder
├── files.php                  read-only local files, photos, music (localhost only)
├── data.php                   settings / notes / tasks in data/airpoint.json (localhost only)
├── data/                      the JSON file lives here (not committed)
├── proxy.php                  fetches web pages for the Browser app (localhost only)
├── lib/guard.php              shared request guard
├── airpoint-bridge.js         add to your own pages to control them
├── demo-site.html             sample bridged page
├── assets/
│   ├── css/style.css
│   ├── img/                   logo + favicon
│   └── js/
│       ├── core.js            namespace, settings, JSON store, theme, helpers
│       ├── click-engine.js    pinch → click / double / right / drag (pure logic)
│       ├── hand-tracking.js   camera, MediaPipe, pose, filters
│       ├── browser-app.js     Browser app + on-screen keyboard
│       ├── files-app.js       Files app (server + picked folders)
│       ├── media-apps.js      Photos and Music (local folders)
│       ├── tools.js           Whiteboard, Timer, Tasks, Converter, Trainer
│       ├── apps.js            window manager, context menu, Photos/Music/Notes/Calc/Calendar/Settings/Help
│       └── main.js            wiring, frame loop, mouse demo mode, calibration
├── tests/click-engine.test.js 13 unit tests (node --test)
├── tests/services.sh          curl checks for files.php and data.php
├── tests/e2e/                 headless-browser tests (synthetic hand landmarks)
└── docs/                      architecture, features, gestures, security, 3D presentation, screenshots
```

## Tests

```bash
node --test tests/*.test.js     # Node 20+   (click engine, 13 tests)
bash tests/e2e/setup-fixtures.sh && bash tests/services.sh   # PHP services
python3 tests/e2e/storage-theme-media.e2e.py                  # storage, theme, Photos, Music (see tests/e2e/README.md)
```

The click engine is DOM-free, so it is tested with synthetic pinch frames: click, double-click, right-click, drag, debounce, hysteresis and cancellation.

## Documentation

| File | What is in it |
|---|---|
| [docs/FEATURES.md](docs/FEATURES.md) | What AirPoint is and its unique features |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Layers, data flow, diagrams, extension points |
| [docs/GESTURES.md](docs/GESTURES.md) | Gesture specification and tuning |
| [docs/SECURITY.md](docs/SECURITY.md) | Threat model and safeguards |
| [docs/presentation/AirPoint-3D-Architecture.html](docs/presentation/AirPoint-3D-Architecture.html) | Interactive 3D framework (open in a browser) |
| [docs/presentation/interface-showcase.html](docs/presentation/interface-showcase.html) | 3D interface showcase |

![3D architecture](docs/presentation/AirPoint-3D-Architecture.png)

## Screenshots

| | |
|---|---|
| ![Home](docs/screenshots/01-home-3d-pinch-click.png) | ![Right-click menu](docs/screenshots/02-right-click-menu.png) |
| ![Files](docs/screenshots/03-files-explorer.png) | ![Whiteboard](docs/screenshots/04-whiteboard.png) |
| ![Trainer](docs/screenshots/05-gesture-trainer.png) | ![Fullscreen browser](docs/screenshots/06-browser-fullscreen.png) |
| ![Photos](docs/screenshots/08-photos-local-folder.png) | ![Music](docs/screenshots/09-music-local-folder.png) |
| ![Light theme](docs/screenshots/10-light-theme.png) | ![Dashboard](docs/screenshots/07-dashboard.png) |

## Status and known limits

* The click engine, services and interface are covered by automated tests, including end-to-end runs in headless Chromium that feed synthetic hand landmarks through the real pipeline.
* Pinch thresholds (`pinch` 0.30 palm lengths, fist-vs-pinch guard) were set from geometry, not from a large set of real hands. Expect to adjust **Pinch sensitivity** for your camera and lighting.
* Hand tracking needs the MediaPipe model from a CDN on first load (internet required once).
* True browser full screen can only start from a real key press or mouse click (browser rule). Camera gestures maximise the window to fill the page; press **F** or **F11** for edge-to-edge.
* Sound needs one real click or key press on the page first (browser rule).
* Without PHP's GD extension, Photos shows full-size images instead of small thumbnails.
* `data.php` suits one user on one machine. Two people saving at once would overwrite each other's last change.
* `proxy.php` strips scripts, so JavaScript-heavy sites will not work there. Use the bridge for pages you control.

## Author

© AirPoint · Dosumu Ololade · Powered by [DUO](https://dosumuololade.netlify.app) All Rights Reserved.
