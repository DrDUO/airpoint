# Gesture specification

## Why pinch?

An earlier version clicked with a **double knock** of the index finger. It worked, but it has weaknesses that a pinch does not:

| | Double knock | Pinch |
|---|---|---|
| Speed | Two deliberate dips per click | One quick movement |
| Measurement | Finger bend seen from the front is noisy | Thumb-to-finger distance is robust |
| Cursor drift | The pointing finger moves while it clicks (needs a freeze-and-rewind workaround) | Anchor can sit on the knuckle, which stays still |
| Press and hold | Not possible (a knock is one event) | Natural: gives drag and selection |
| Right / double click | Nowhere natural to put them | Different finger = different button |

The knock is kept as an optional legacy method (**Settings → Knock click**). Pinch is the default, and follows the same idea used by modern spatial-computing interfaces.

## Gesture table

| Gesture | Recognised as | Result |
|---|---|---|
| Index finger out, others curled | `point` | Moves the cursor |
| Thumb tip touches index tip, released within the hold time | index pinch | **Click** |
| Two index pinches within `dbl` seconds (default 0.4) and 70 px | index pinch ×2 | **Click, click, double-click** (like a real mouse) |
| Thumb tip touches middle tip, released within 0.9 s | middle pinch | **Right-click** (context menu) |
| Index pinch held for `hold` seconds (default 0.35), then move | drag | Move window, draw on the board, drag the trainer box |
| Index and middle fingers out | `scroll` | Slide up / down = scroll, spread / close = zoom |
| Fist (held 0.5 s) | `fist` | Move the window (alternative to dragging) |
| Open palm swipe | `palm` | Switch screen |
| Open palm held 1.5 s | `palm` | Pause / resume tracking |

Pressing on the **title bar** or the **whiteboard** starts a drag immediately (no hold needed).

## Measuring a pinch

Distances are divided by **palm length** (wrist to middle-finger knuckle), so the same threshold works at any distance from the camera.

```
ri = distance(thumb tip, index tip)  / palm length     index pinch
rm = distance(thumb tip, middle tip) / palm length     middle pinch
```

| Setting | Default | Meaning |
|---|---|---|
| `pinch` | 0.30 | A pinch closes when the distance falls below this |
| release | 1.4 × `pinch` | A pinch opens above this (hysteresis stops flicker) |
| confirm | 30 ms | A pinch must persist this long to count |
| release debounce | 40 ms | Fingers must stay open this long to release |
| cooldown | 70 ms | Dead time after a release |
| `hold` | 0.35 s | Hold to start a drag |
| `dbl` | 0.40 s | Maximum gap for a double-click |

If both fingers are near the thumb, the closer one wins.

## State machine

```mermaid
stateDiagram-v2
    [*] --> idle
    idle --> down: index pinch confirmed
    idle --> mid: middle pinch confirmed
    down --> idle: release (quick) → click
    down --> drag: held ≥ hold, or title bar / board
    drag --> idle: release → drag end (+ click if it never moved)
    mid --> idle: release ≤ 0.9 s → context menu
    down --> idle: hand lost → cancel (no click)
    drag --> idle: hand lost → drag end
    mid --> idle: hand lost → cancel
```

## Making the click land where you aimed

Closing your fingers moves the hand slightly. AirPoint therefore:

1. keeps a 700 ms history of cursor positions,
2. when a pinch is confirmed, **rewinds** the cursor 130 ms,
3. **freezes** the cursor while the pinch is closed and for 110 ms after release,
4. by default steers with the **knuckle**, which barely moves during a pinch.

## Fist versus pinch

Curling the index finger toward the thumb can look like a fist to a simple classifier. A pose is treated as a fist only if the index finger is tightly bent (index tip to knuckle < 0.5 palm lengths). Otherwise it is read as a pinch posture. The constant is `FIST_FINGER_MIN` in `assets/js/hand-tracking.js`.

## Tuning

1. Open **Gesture Trainer** and watch the meters.
2. If clicks fire when you do not mean them, **lower** Pinch sensitivity. If you have to squeeze hard, **raise** it.
3. If double-click is hard, raise **Double-click speed**.
4. If drags start too soon or too late, change **Hold to drag**.
5. Good light and a plain background help more than any setting.

## Mouse equivalents (demo mode)

Left button = click, two quick clicks = double-click, right button = right-click, press and move = drag, **Shift** = fist, arrow keys = switch screen.
