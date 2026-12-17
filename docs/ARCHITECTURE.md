# Architecture

![3D architecture](presentation/AirPoint-3D-Architecture.png)

Open [`presentation/AirPoint-3D-Architecture.html`](presentation/AirPoint-3D-Architecture.html) in a browser for the interactive 3D model (drag to rotate, explode view, data-flow animation).

## Seven layers

| # | Layer | Responsibility | Files |
|---|---|---|---|
| 7 | 3D glass interface | What the user sees: perspective desktop, HUD, cursor states | `assets/css/style.css`, `index.php` |
| 6 | Application layer | Window manager, context menu, 14 apps | `apps.js`, `tools.js`, `browser-app.js`, `files-app.js`, `media-apps.js` |
| 5 | **Interaction engine** | Pinch distances → click / double-click / right-click / drag | `click-engine.js`, `main.js` |
| 4 | Signal processing | Palm-unit normalisation, One-Euro filter, pose classifier, position history | `hand-tracking.js` |
| 3 | Perception | Webcam → MediaPipe → 21 landmarks | `hand-tracking.js` |
| 2 | Local services | Proxy, file / photo / music access, JSON data store, request guard, page bridge | `proxy.php`, `files.php`, `data.php`, `lib/guard.php`, `airpoint-bridge.js` |
| 1 | Host and runtime | Chromium browser, PHP 8, optional Electron shell | `index.php`, `config.php` |

## Data flow

```mermaid
flowchart LR
    CAM[Webcam] --> MP[MediaPipe HandLandmarker<br/>21 landmarks]
    MP --> AN[analyze<br/>pose + pinch ratios]
    AN --> F[One-Euro filter<br/>+ position history]
    AN --> CE{{ClickEngine<br/>state machine}}
    F --> CUR[Cursor<br/>smart / absolute / joystick]
    CUR --> SNAP[Magnetic snap<br/>+ hover target]
    CE -->|click| ACT[AP.actions]
    CE -->|double-click| ACT
    CE -->|right-click| ACT
    CE -->|drag| ACT
    SNAP --> ACT
    ACT --> APPS[Apps: data-act / data-dbl / data-ctx]
    ACT --> MENU[Context menu]
    ACT -->|postMessage| BR[airpoint-bridge.js<br/>in your page]
    APPS --> UI[3D glass UI]
    APPS -.->|fetch| FILES[files.php<br/>files · photos · music]
    APPS -.->|fetch| DATA[data.php<br/>data/airpoint.json]
    APPS -.->|iframe| PROXY[proxy.php]
    GUARD[lib/guard.php] --- FILES
    GUARD --- PROXY
    GUARD --- DATA
```

## What happens on a click

```mermaid
sequenceDiagram
    participant H as Hand
    participant T as hand-tracking.js
    participant E as ClickEngine
    participant M as main.js (AP.actions)
    participant A as App element
    H->>T: thumb meets index
    T->>E: update({ri, rm, ok})
    E->>E: confirm 30 ms
    E->>M: onPress(kind) → rewind cursor 130 ms
    Note over E: state = down, cursor frozen
    H->>T: fingers open
    T->>E: update(...)  (open ≥ 40 ms)
    E->>M: onClick(pos)
    M->>A: element.click()
    opt second pinch within 0.4 s
        E->>M: onDoubleClick(pos)
        M->>A: dispatch dblclick
    end
```

## Main modules

| Module | Public surface | Notes |
|---|---|---|
| `core.js` | `AP.cfg`, `AP.state`, `AP.store`, `AP.applyTheme`, `AP.log/toast/speak` | Settings, shared state, JSON-file storage, theme |
| `click-engine.js` | `new ClickEngine(handlers, getCfg)` → `update`, `tick`, `press`, `release`, `cancel`, `holding` | No DOM access; runs in Node for tests |
| `hand-tracking.js` | `AP.hand.start`, `rewind`, `applyScroll` | Owns camera, models and filters |
| `main.js` | `AP.actions`, `AP.engine`, `AP.cal`, `AP.input` | Frame loop, snapping, hover, mouse demo mode, keyboard |
| `apps.js` | `AP.win`, `AP.menu`, `AP.apps` | Window manager, context menu, simple apps |
| `browser-app.js` | `AP.browser`, `AP.kb` | Proxy or bridge pages, on-screen keyboard |
| `files-app.js` | `AP.files` | Server and picked-folder providers |
| `media-apps.js` | `AP.media.photos`, `AP.media.music` | Photos (grid, viewer, slideshow) and Music (player) on local folders |
| `tools.js` | `AP.tools.*` | Whiteboard, Timer, Tasks, Converter, Trainer |

## Storage

```mermaid
flowchart LR
    UI[AP.store.set / get] -->|batched 0.4 s| DP[data.php]
    DP -->|validate · lock · temp file + rename| JSON[(data/airpoint.json)]
    UI -.->|mirror| LS[(localStorage)]
    LS -.->|used if PHP unreachable| UI
```

Four keys only: `settings`, `calibration`, `note`, `tasks`. Each is validated and size limited. Older data in `localStorage` is imported into the file the first time it is created.

## One routing convention

Elements declare what they do with attributes; `main.js` has a single click dispatcher.

| Attribute | Meaning | Handler |
|---|---|---|
| `class="tgt"` | Can be pointed at (snapping, highlight, voice) | – |
| `data-act="name"` `data-arg="x"` | Click | `AP.act.name(arg, el, event)` |
| `data-dbl="name"` | Double-click | `AP.act.name(arg, el, event)` |
| `data-ctx="kind"` | Right-click | menu builder `kind` in `apps.js` |
| `data-nosnap` | Do not magnetically snap here (title bar, board) | – |

## Extension points

**Add an app.** Write `html()` (and optional `init()`), add one line to the `APPS` array in `apps.js`, register any actions on `AP.act`.

**Add a drag target.** `AP.drag.push({ test(el), start(p), move(p), end(p), immediate })`. Set `immediate: true` if dragging should start the moment you pinch.

**Add a context menu.** Put `data-ctx="myKind"` on an element and add `myKind: info => [{ label, run }]` to the `builders` in `apps.js`.

**Make a page gesture-ready.** Include `airpoint-bridge.js` (see README). The page can handle `airpoint:click` itself.

**Reuse the engine elsewhere.**

```js
const engine = new ClickEngine({ onClick, onDoubleClick, onContext, onDragStart, onDragMove, onDragEnd }, () => ({ pinch: 0.3, hold: 0.35, dbl: 0.4 }));
engine.update({ t: performance.now(), ri, rm, ok: true });   // each camera frame
engine.tick(performance.now(), cursorPos);                    // each animation frame
```

## Design decisions

| Decision | Reason |
|---|---|
| Pinch language instead of knock | Faster, more robust, supports hold / drag and a second button |
| Distances in palm lengths | Independent of how far you stand from the camera |
| Engine has no DOM | Testable in Node, reusable |
| Click on release (not press) | Allows drag and hold; matches mouse behaviour |
| Click and double-click both fire (click, click, dblclick) | Same as a real mouse, so apps behave predictably |
| Click shield after window open | Stops the second click of a double-click activating the new window |
| Knuckle anchor by default | Does not move when the thumb meets the finger |
| PHP services, not Node | Runs on the WAMP stack the project already uses |
| One JSON file, not a database | One user, one machine, four small documents: nothing to install, easy to back up. A database only pays off with several simultaneous users |
| Photo thumbnails made on demand with GD | A grid of full-size photos would be slow; falls back to the original when GD is missing |
| Music player keeps playing when the window closes | Audio lives outside the window, like a real player |
| Read-only file access | A gesture interface must not be able to delete your files |
| Browser full screen only from key press | Browser security rule; camera gestures maximise the page instead |

## Testing

| Level | How | What it covers |
|---|---|---|
| Unit | `node --test tests/*.test.js` | Click engine: click, double, right, drag, debounce, hysteresis, cancel, shield, mouse mode |
| Service | `bash tests/services.sh` (curl against `php -S`) | Path traversal, wrong Host, cross-site, Range requests, inert HTML, `data.php` validation |
| End to end | Headless Chromium with synthetic hand landmarks | Gestures through the real pipeline: click, double-click, right-click, menu choice, window drag, whiteboard, files, tasks, converter, settings, full screen, bridge, JSON storage and its fallback, theme and logo, Photos, Music |
