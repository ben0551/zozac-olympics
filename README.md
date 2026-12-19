# ZOZAC Olympics

A touch-first browser sports arcade across two seasons. This local California
Arcade preview has **eight playable events**, including three new Summer events:

| Event | Season | You do | Rounds |
|---|---|---|---|
| 110 m Hurdles | Summer | Jump ten hurdles in rhythm | 3 |
| 100 m Dash | Summer | React to the gun, hold the stride beat | 3 |
| Javelin | Summer | Hold to wind up, release at full power | 3 |
| Half-Pipe Skateboarding | Summer | Time tricks at the lips and land them | 3 |
| Hacky Sack | Summer | Time kicks and build a streak | 3 |
| Surfing | Summer | Carve the face and land airs off the crest | 3 |
| Downhill Slalom | Winter | Carve through every gate | 3 |
| Ski Jump | Winter | Take off at the lip, hold your skis flat | 3 |

The other fifteen are listed, disabled and labelled **Soon**.

Static client, with a small Python standard-library scoreboard API. Gameplay works offline; only the global board and sharing results use the network.

**Published edition:** <https://ben0551.github.io/zozac-olympics/>. The California
Arcade preview is available by running this checkout locally, not at that link.

The version displayed at the bottom of the page identifies the released HTML.
For each user-visible release, bump `package.json`, the visible label, and the
CSS and entry-script query strings in `index.html`. Also bump import query
strings along the path to every changed JavaScript module: entry-script query
strings do not automatically invalidate imported modules.

## Run it locally

Any static file server works — the JavaScript is served as ES modules, so
opening `index.html` from `file://` will not load.

```bash
npm start                 # static preview; all results stay on this device
# For direct scoreboard API development, use two terminals:
SCOREBOARD_DB=./scores.sqlite3 PORT=8787 python3 server/app.py
python3 server/dev_server.py # opens http://localhost:8000 and proxies /olympics-api/
```

The local SQLite test file is untracked and should not be committed. The dev proxy deliberately mirrors production's nginx path mapping. The three new events are local-only and do not change the shared scoreboard.

## Test

```bash
npm test        # node --test tests/  — no dependencies
npm run test:scoreboard # SQLite API integration tests
npm run balance # headless calibration across five modelled players
```

`npm test` covers the shared physics and scoring, asserts the descriptor
contract for every playable event, and exercises successful and missed actions.

`npm run balance` machines five skill levels, plays every round of the original five events,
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
| Tap / click the track | Action in single-button events; steer in Slalom and Surfing |
| `←` `→` or `A` `D` | Steer in Slalom or carve lower/higher in Surfing |
| Touch pads below the playfield | Steer or act; in Surfing use the centre button for airs |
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

Bands are per event, because the scoring scales differ. The original five were
set from the harness; the California events use provisional preview bands.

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

- **Verified competition.** There are no accounts or anti-cheat. The global scoreboard accepts untrusted submissions; nicknames and scores are player controlled. Do not use scores for prizes or adjudication.
- **The other fifteen events.** Listed, disabled, labelled.
- **Accounts, analytics or telemetry.** Nickname and best-score submissions leave the device for the shared board; no other personal data is sent.

## Deployment

The static app calls `/olympics-api/` on the same host. The API is not part of GitHub Pages: deploy `server/app.py` on the Oracle VM and configure nginx to proxy the isolated path, with IP-based rate limiting. See [`deploy/README.md`](deploy/README.md) for service, CORS, proxy, timeout, body-size and SQLite persistence setup. No deployment or service reload is performed by these instructions.
