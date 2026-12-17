#!/usr/bin/env bash
# Creates a throw-away "home" folder with sample files and starts PHP on port 8099.
# Usage:  bash tests/e2e/setup-fixtures.sh   (then run the *.e2e.py files)
set -e
H=/tmp/airpoint-fakehome
D=/tmp/airpoint-data
rm -rf "$H" "$D"; mkdir -p "$H/Desktop/Projects" "$H/Documents" "$H/Pictures/Trip" "$H/Downloads" "$H/Music/Album"
echo "Hello from AirPoint" > "$H/Desktop/readme.txt"
echo "hi" > "$H/Desktop/Projects/todo.md"
cp "$(dirname "$0")/../../assets/img/logo.png" "$H/Pictures/photo.png"
cp "$(dirname "$0")/../../assets/img/favicon.png" "$H/Pictures/Trip/trip.png"
python3 - "$H" <<'PY'
import sys, wave, struct, math
for name, f in (("Album/01 Midnight Drive.wav", 220), ("Album/02 Sky Lines.wav", 330)):
    w = wave.open(sys.argv[1] + "/Music/" + name, "wb"); w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000)
    w.writeframes(b"".join(struct.pack("<h", int(8000 * math.sin(2 * math.pi * f * i / 8000))) for i in range(8000 * 6))); w.close()
PY
cd "$(dirname "$0")/../.."
AIRPOINT_HOME="$H" AIRPOINT_DATA_DIR="$D" php -S 127.0.0.1:8099 >/tmp/airpoint-php.log 2>&1 &
echo "AirPoint test server on http://127.0.0.1:8099  (stop it with: kill $!)"
