# Security notes

AirPoint is meant to run **on your own computer**. It includes two small PHP services that touch the network and the file system, so they are locked down.

## Local services

| Service | Does | Guard |
|---|---|---|
| `files.php` | Lists and previews files in folders you allow | `lib/guard.php`, folder allow-list, `realpath` containment, read-only |
| `data.php` | Stores settings, calibration, notes and tasks in `data/airpoint.json` | `lib/guard.php`, `X-AirPoint` header on writes, four allowed keys, validation and size limits, locked atomic writes |
| `proxy.php` | Fetches a web page for the Browser app and strips scripts | `lib/guard.php`, private/reserved IP ranges refused, no automatic redirects |

### `lib/guard.php` runs three independent checks

1. **Peer address**: the TCP connection must come from `127.0.0.1` or `::1`.
2. **Host header**: must be `localhost`, `127.0.0.1` or `[::1]` (stops DNS-rebinding, where a hostile site points its own name at your machine).
3. **Sec-Fetch-Site**: when the browser sends it, it must be `same-origin` or `none` (stops other websites making your browser call these services).

### `data.php` specifics

* Writes need the custom header `X-AirPoint: 1`, which a website cannot add to a cross-site request without the browser asking first (and the guard refuses cross-site anyway).
* Only `settings`, `calibration`, `note` and `tasks` are accepted. Anything else is rejected. Values are type-checked and limited (note 100 KB, 500 tasks, body 400 KB).
* The file is written to a temporary name and renamed under a lock, so a crash cannot leave a half-written file.
* `data/.htaccess` denies direct browser access on Apache. With `php -S` (no `.htaccess` support) the file would only be readable from your own machine, but keep it that way: do not expose the folder.
* `data/*` is in `.gitignore`, so your notes and tasks are never committed.

### `files.php` specifics

* Only the folders in `config.php` (`$roots`) can be reached. Anything else returns 404.
* Every path is resolved with `realpath()` and must remain inside its root; `..` and symlink escapes are refused (tested).
* Read-only: nothing is written, moved, deleted or executed.
* `find` (photos and music) walks sub-folders to a depth of 3, never follows symbolic links, and returns at most 400 results. `thumb` only accepts image files and limits the size it will decode.
* Hidden files (`.something`) and system names (`desktop.ini`, `$RECYCLE.BIN` …) are never listed.
* Files are served with their real type only for a short safe list (images, audio, video, PDF). Text and source files, including `.html` and `.php`, are sent as `text/plain` so they can never run. SVG is served with a `sandbox` Content-Security-Policy. Everything else downloads as `application/octet-stream`. `X-Content-Type-Options: nosniff` is always set.

## Camera

Video frames are processed in the browser. AirPoint does not upload or store them. The MediaPipe model and library are downloaded from a CDN on first use.

## Bridge (`airpoint-bridge.js`)

* Does nothing unless the page is inside an iframe.
* Requires `data-allow` to name the AirPoint origin; messages from any other origin are ignored, and replies go only to the allowed origin(s).
* Do not use `data-allow="*"` on pages with private data.

## Known limits and advice

* **Do not expose these services to a network.** Do not bind PHP to `0.0.0.0` or publish the folder on a public server. The guard is a second line of defence, not a substitute.
* `proxy.php` makes HTTP requests on your behalf. It already refuses private and reserved IP ranges (so it cannot be pointed at your router or other devices on your network), does not follow redirects automatically, and has a 20 second timeout. Keep it that way, and review it before using it in any shared environment.
* `proxy.php` turns off TLS certificate verification **only** when it cannot find a CA bundle on the server. Install a CA bundle (set `curl.cainfo` in `php.ini`) so verification is always on.
* The File System Access API (**Choose folder…**) is controlled by the browser: it asks you each time and AirPoint requests read-only access.
* This project has had a functional review and automated tests, not an independent security audit.

## Reporting a problem

Open an issue in the repository, or contact the author through the site linked in the README footer.
