# ZOZAC Olympics

A touch-first browser arcade Olympics for Zoe and Zac. Two seasons, ten events
each, **five of them playable today**:

| Event | Season | You do | Rounds |
|---|---|---|---|
| 110 m Hurdles | Summer | Jump ten hurdles in rhythm | 8 |
| 100 m Dash | Summer | React to the gun, hold the stride beat | 6 |
| Javelin | Summer | Hold to wind up, release at full power | 5 |
| Downhill Slalom | Winter | Carve through every gate | 6 |
| Ski Jump | Winter | Take off at the lip, hold your skis flat | 5 |

The other fifteen are listed, disabled and labelled **Soon**.

Static site, no build step, no dependencies, no network calls. The whole thing
is one HTML file, one stylesheet and fourteen ES modules.

**Play it:** <https://ben0551.github.io/zozac-olympics/>

## Run it locally

Any static file server works — the JavaScript is served as ES modules, so
opening `index.html` from `file://` will not load.

```bash
npm start                 # python3 -m http.server 8000
# then open http://127.0.0.1:8000
```

## Test

```bash
npm test        # node --test tests/  — no dependencies
npm run balance # headless calibration across five modelled players
```

`npm test` covers the shared physics and scoring, asserts the descriptor
contract for every event, and drives each of the five events round by round with
a scripted player — including that a skilled player medals and that mistiming
scores worse than timing it right.

`npm run balance` machines five skill levels, plays every round of every event,
and prints the distribution each medal band was set from. Pass an id fragment to
calibrate one event: `node tools/balance.mjs 100m`.

## How it fits together

```
index.html            all six screens, one document
css/styles.css        all styling, no external fonts or images
js/core.js            integration, input bookkeeping, scoring primitives
js/draw.js            shared stadium scenery and the stick athlete
js/registry.js        the roster: which events exist and which are playable
js/storage.js         validated device-local save
js/ui.js              one driver for every event: screens, canvas, input
js/events/*.js        one module per event: physics, scoring, props
tests/                node:test suite
tools/balance.mjs     calibration harness
```

An event is a **descriptor**: metadata plus `create`, `step`, `score`, `draw` and
`hud`. `js/ui.js` knows nothing about hurdles or slalom — it asks the descriptor
what input to accept and what to draw. Adding an event means adding one file and
one line in the registry.

The physics is deterministic and frame-rate independent: `core.advance()` feeds
fixed 4 ms sub-steps whatever the browser hands us, so a race replays identically
at 30 fps, 60 fps, or after a tab hitch. That is what makes the events testable
in Node and calibratable by machine.

## Controls

| Input | Action |
|---|---|
| `Space` / `↑` / `Enter` | The action — jump, go, hold, take off |
| Tap / click the track | Same as space; hold for the hold events |
| `←` `→` or `A` `D` | Steer, on slalom |
| Tap the left or right of the piste, or the ◀ ▶ buttons | Steer, on slalom |
| `Esc` | Pause |

## Scoring

Every event scores each round, then the **event score is the mean of the round
scores**, rounded once. A lucky round cannot carry an event and a bad one cannot
sink it.

| Event | Round score | Gold / Silver / Bronze |
|---|---|---|
| Hurdles | `(22 − time)·120 + clean·80 + combo·40` | 1900 / 1350 / 780 |
| Dash | `(17 − time)·110 + reaction + rhythm%·620` | 1560 / 1400 / 1200 |
| Javelin | `(distance − 12)·46` | 4100 / 3800 / 3400 |
| Slalom | `(42 − time − penalties)·55` | 1550 / 1450 / 1300 |
| Ski jump | `(distance − 40)·38` | 4000 / 3900 / 3700 |

Bands are per event, because the scoring scales differ. All five were set from
the harness, not from feel.

### Calibration (`node tools/balance.mjs`, 12 seeds per skill level, event score median)

| Skill | Hurdles | Dash | Javelin | Slalom | Ski jump |
|---|---|---|---|---|---|
| Perfect | 2470 | 1640 | 4181 | 1576 | 4036 |
| Good | 2470 | 1580 | 4121 | 1567 | 4015 |
| Average | 2470 | 1580 | 3939 | 1430 | 3927 |
| Poor | 1812 | 1421 | 3635 | 1319 | 3831 |
| Mashing | 859 | 1112 | 2932 | 1290 | 3222 |

Every column is monotone in skill: a cleaner player always scores better than a
sloppier one. Two design bugs were found this way and fixed — a dash rhythm that
rewarded mashing over timing, and a javelin power curve that saturated so early
that over-holding cost almost nothing.

### Measured play time

Four seconds of countdown per round, then:

| Event | One round | Whole event |
|---|---|---|
| Hurdles | 11.4 s | ≈ 2 min |
| Dash | ~10 s | ≈ 1 min 25 s |
| Javelin | ~3 s | ≈ 35 s |
| Slalom | 13.4 s | ≈ 1 min 45 s |
| Ski jump | ~2 s | ≈ 30 s |

## Accessibility

- Every control is a real `<button>` with a visible focus ring.
- Screen changes move focus to the new heading; results are announced through an
  `aria-live` region.
- `prefers-reduced-motion` is honoured, with an in-app override that wins.
- Action targets are at least 52 px tall — 354 × 76 px on a 390 px phone.
- Nothing is mouse-only: every action has a keyboard equivalent, including
  steering.

## Browser support

Evergreen Chrome, Edge, Firefox and Safari 16+. Uses ES modules, `aspect-ratio`,
`dvh`, canvas 2D and `localStorage`.

## Deliberately not built

- **A leaderboard API.** The board on the hub is a hard-coded sample field and
  says so on screen. It reads and writes nothing.
- **The other fifteen events.** Listed, disabled, labelled.
- **Any account, analytics or telemetry.** Nothing leaves the device.

## Deployment

GitHub Pages, served from the repository root on `main`. No build, no publish
step — a push is a deploy. See `docs/decisions.md`.
