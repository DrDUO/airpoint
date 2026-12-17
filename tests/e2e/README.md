# End-to-end tests

These run the real app in headless Chromium and feed **synthetic hand landmarks** through the real pipeline (`analyze` → click engine → actions → apps), so click, double-click, right-click, drag and the apps are tested without a camera.

```bash
pip install playwright && playwright install chromium
bash tests/e2e/setup-fixtures.sh          # PHP server + sample files
python3 tests/e2e/gestures.e2e.py         # click, double-click, right-click, menu, window drag
python3 tests/e2e/fullscreen-bridge.e2e.py # full screen fills the viewport; bridged page gestures
python3 tests/e2e/apps.e2e.py             # Files, Whiteboard, Converter, Tasks, Settings
python3 tests/e2e/storage-theme-media.e2e.py   # JSON storage, theme, logo, Photos, Music (asserts)
bash tests/services.sh                    # curl checks of files.php and data.php
```

`hand-fixture.js` builds landmarks for three poses: `open`, `pinch` (thumb+index) and `mid` (thumb+middle).
The CDN used for the MediaPipe model is not needed by these tests.
