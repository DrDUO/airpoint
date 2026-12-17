# AirPoint: what it is and what makes it different

## In one paragraph

AirPoint is a **touchless computer interface** that runs in a web browser. It watches your hand through an ordinary webcam and gives you the full vocabulary of a mouse (point, click, double-click, right-click, drag, scroll, zoom) without touching anything. It comes with a 3D glass desktop, a web browser and a file explorer you control by hand, and a set of everyday tools, and it can be added to your own web pages with a single script tag.

## Who it is for

| Situation | Why touchless helps |
|---|---|
| **Presentations and kiosks** | Control content from a distance, with no remote or clicker to lose. |
| **Hygiene-sensitive places** (kitchens, clinics, workshops, public screens) | Nothing to touch, nothing to sanitise. |
| **Accessibility** | An alternative to the mouse for people who find fine mouse control difficult. Dwell click and adjustable sensitivity are built in. |
| **Education and research** | An open, readable example of hand tracking, filtering and a gesture state machine. |
| **Product demos** | A memorable way to show an interface. |

## Unique features

### 1. A complete mouse vocabulary from one hand

Most gesture demos stop at "move" and "click". AirPoint adds everything else, using a pinch language that people learn in seconds:

| Action | Gesture |
|---|---|
| Click | Pinch thumb + index |
| Double-click | Pinch twice |
| Right-click | Pinch thumb + middle finger |
| Drag | Pinch, hold, move |
| Scroll / zoom | Two fingers |

### 2. A click engine you can trust

* **Lands where you aimed.** A short position history rewinds the cursor to where it was just before the pinch, so closing your fingers does not push the click off target.
* **Filters mistakes.** Debounce, hysteresis and a cooldown remove accidental and double-fired clicks.
* **Fist-vs-pinch guard.** Curling the index finger into a pinch is not mistaken for a fist.
* **Click shield.** The second click of a double-click cannot hit the window the first click just opened.
* **Unit tested.** The engine is DOM-free with 13 automated tests.

### 3. Steady, precise pointing

A One-Euro filter (smooth when slow, responsive when fast), three cursor modes (smart pointer, absolute with calibration, joystick), a pointer anchor that stays still while you pinch, and magnetic snapping to nearby buttons.

### 4. Your computer's files, photos and music, by hand

The **Photos** and **Music** apps read the real folders of your computer: browse thumbnails and view photos large with a slideshow, or play your music with a full set of controls. The read-only **Files** app covers everything else.

A read-only **Files** app browses Desktop, Documents, Downloads, Pictures, Music and Videos and previews images, text, PDF, audio and video. It is locked to your own machine and to the folders you allow. You can also pick any folder with the browser's own dialog.

### 5. A browser you can use by gesture

The **Browser** app loads sites through a local proxy and lets you click links, scroll, zoom and type with an on-screen keyboard. Pages you control can opt in with one script (`airpoint-bridge.js`) and then receive click, double-click, right-click, scroll, zoom and typing.

### 6. Fourteen built-in tools

Photos · Music · Notes · Calculator · Calendar · **Browser** · **Files** · **Whiteboard** · **Timer** · **Tasks** · **Converter** · **Gesture Trainer** · Help · Settings

The **Whiteboard** starts drawing the moment you pinch. The **Gesture Trainer** shows live pinch meters so you can tune sensitivity to your own hand and camera.

### 7. Right-click that means something

Every app has its own context menu: open a file, download it, copy its path, delete a task, maximise a window, go back in the browser.

### 8. A 3D interface that explains itself, in dark or light

A transparent logo that adapts to the theme, and a Theme switch (Auto, Light, Dark) that follows your system by default.


A perspective glass desktop where the target under your hand lifts toward you. The cursor ring changes with the gesture: amber while pinching, blue for right-click, green while dragging, and a shrinking ring as your fingers close.

### 9. Private and lightweight by design

* Frames are processed in the browser; nothing is uploaded.
* **No database.** Settings, notes and tasks live in one JSON file (`data/airpoint.json`) that you can back up, edit or move. If PHP is unavailable, the browser's storage takes over.
* No account, no build step. PHP serves the files.
* Every local service refuses requests that do not come from your own machine (see [SECURITY.md](SECURITY.md)).

### 10. Works without a camera

Everything speaks the same gesture language with a mouse (left click, double click, right click, press-and-move), so the interface can be demonstrated, tested and developed without a webcam.

## Technology summary

| Area | Choice |
|---|---|
| Hand tracking | MediaPipe HandLandmarker (GPU with CPU fallback), legacy Hands as second fallback |
| Signal processing | Palm-length normalisation, One-Euro filter, pose classifier, position history |
| Interaction | `ClickEngine` finite-state machine |
| UI | CSS 3D transforms, no framework, dark and light themes |
| Services | PHP 8 (`proxy.php`, `files.php`, `data.php`, `lib/guard.php`) |
| Storage | One JSON file (`data/airpoint.json`), localStorage fallback |
| Tests | Node built-in test runner |
