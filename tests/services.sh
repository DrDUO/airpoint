#!/usr/bin/env bash
# Service checks with curl: path traversal, wrong Host, cross-site calls, Range, validation.
# Start the server first:  bash tests/e2e/setup-fixtures.sh
B=${AIRPOINT_BASE:-http://127.0.0.1:8099}
fail=0
check() { if [ "$2" = "$3" ]; then echo "PASS $1"; else echo "FAIL $1 (got $2, want $3)"; fail=1; fi; }
code() { curl -s -o /dev/null -w "%{http_code}" "$@"; }

check "files: list roots"                 "$(code "$B/files.php?action=roots")" 200
check "files: ../ is refused"             "$(code "$B/files.php?action=list&root=desktop&path=../")" 403
check "files: unknown root"               "$(code "$B/files.php?action=list&root=nope")" 404
check "files: wrong Host header"          "$(code -H 'Host: evil.example' "$B/files.php?action=roots")" 403
check "files: cross-site request"         "$(code -H 'Sec-Fetch-Site: cross-site' "$B/files.php?action=roots")" 403
check "files: HTML is served as text"     "$(curl -sI "$B/files.php?action=get&root=desktop&path=readme.txt" | grep -ci 'text/plain')" 1
check "files: Range request"              "$(code -H 'Range: bytes=0-3' "$B/files.php?action=get&root=desktop&path=readme.txt")" 206
check "files: find photos"                "$(code "$B/files.php?action=find&root=pictures&kind=image")" 200
check "files: find needs a valid kind"    "$(code "$B/files.php?action=find&root=pictures&kind=exe")" 400
check "data: read"                        "$(code "$B/data.php")" 200
check "data: POST without header"         "$(code -X POST -d '{"set":{"note":"x"}}' "$B/data.php")" 400
check "data: unknown key"                 "$(code -X POST -H 'X-AirPoint: 1' -d '{"set":{"evil":"x"}}' "$B/data.php")" 400
check "data: invalid calibration"         "$(code -X POST -H 'X-AirPoint: 1' -d '{"set":{"calibration":{"x0":0.9,"x1":0.1,"y0":0,"y1":1}}}' "$B/data.php")" 400
check "data: cross-site POST"             "$(code -X POST -H 'X-AirPoint: 1' -H 'Sec-Fetch-Site: cross-site' -d '{"set":{"note":"x"}}' "$B/data.php")" 403
check "data: valid save"                  "$(code -X POST -H 'X-AirPoint: 1' -d '{"set":{"note":"ok"}}' "$B/data.php")" 200
exit $fail
