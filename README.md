# ZOZAC Olympics

A touch-first browser arcade Olympics for Zoe and Zac. Two seasons, ten events
each. One event is built and playable: **110 m Hurdles** — eight races, ten
hurdles, medals.

Static site, no build step, no dependencies, no network calls. Drop it on GitHub
Pages and it runs.

## Run it

Any static file server works — the JavaScript is served as ES modules, so
opening `index.html` from `file://` will not load.

```bash
npm start                 # python3 -m http.server 8000
# then open http://127.0.0.1:8000
```

Or, without npm:

```bash
python3 -m http.server 8000
```

## Test

```bash
npm test        # node --test tests/  — no dependencies
npm run balance # headless score calibration across five modelled players
```

`npm test` covers the physics, the scoring arithmetic, medal bands, hurdle
layout and the save-shape migration. `npm run balance` plays the whole event as
five modelled players and prints the score distribution the medal bands were set
from.

## What is in this slice

| Area | State |
|---|---|
| Nickname onboarding, saved on the device | Built |
| Summer / Winter navigation, ten events each | Built |
| Title, brief, race, round-result and event-result screens | Built |
| 110 m Hurdles — full eight-round event, scored and medalled | Built |
| Pointer, touch and keyboard parity | Built |
| Pause, restart, quit, reduced-motion support | Built |
| Local results, season and overall totals | Built |
| Leaderboard | **Placeholder** — sample rivals, no network |
| The other eighteen events | **Not built** — listed and labelled "Soon" |

Nothing is submitted anywhere. `js/storage.js` uses `localStorage` only.

## Controls

| Input | Action |
|---|---|
| `Space` / `↑` / `Enter` | Jump |
| Tap anywhere on the track | Jump |
| Click the track or the JUMP button | Jump |
| `Esc` | Pause |

## Scoring

One arithmetic, three contributions, per race:

```
timePoints  = max(0, round((22 - finishTime) * 120))
cleanPoints = cleanHurdles * 80
comboBonus  = longestCleanStreak * 40
raceTotal   = timePoints + cleanPoints + comboBonus
```

The **event score is the mean of all eight race totals**, rounded once. A single
lucky race cannot carry the event, and a single stumble cannot sink it.

| Medal | Event score |
|---|---|
| Gold | 1900+ |
| Silver | 1350+ |
| Bronze | 780+ |

### Calibration (`npm run balance`, 40 seeds per level)

| Modelled player | Race time (p25/med/p75) | Event score (p25/med/p75) | Clean hurdles per race |
|---|---|---|---|
| Perfect timing | 11.41 / 11.41 / 11.42 | 2470 / 2470 / 2470 | 10.0 |
| Good timing | 11.53 / 11.66 / 11.82 | 2080 / 2137 / 2191 | 8.2 |
| Average timing | 13.38 / 14.31 / 15.66 | 1083 / 1119 / 1185 | 2.4 |
| Random tapping | 17.22 / 19.21 / 21.17 | 585 / 723 / 839 | 3.5 |
| Poor timing | 20.25 / 22.18 / 23.83 | 105 / 151 / 210 | 0.4 |

Ordering is monotone in skill, which is the point: a cleaner rhythm always beats
a sloppier one.

Measured wall-clock for a full event: **≈1 min 40 s of racing** plus about four
seconds of countdown per round — roughly **2–3 minutes** for a competent player,
longer for a beginner. The brief's 3–5 minute target is reachable by widening the
programme to ten or twelve rounds; the scoring loop already fits inside it. See
`docs/decisions.md`.

## Structure

```
index.html          all screens, one document
css/styles.css      all styling, no external fonts or images
js/engine.js        pure race simulation — no DOM, deterministic
js/event.js         programme, hurdle layout, scoring, medal bands
js/season.js        season and event catalogue
js/storage.js       validated device-local save
js/ui.js            screens, canvas renderer, input
tests/              node:test suite for engine and scoring
tools/balance.mjs   headless calibration harness
docs/decisions.md   architecture and design decisions
```

## Accessibility

- Every interactive control is a real `<button>` with a visible focus ring.
- Screen changes move focus to the new heading; results are announced through an
  `aria-live` region.
- `prefers-reduced-motion` is honoured, with an in-app override that wins over
  the media query.
- Controls are at least 52 px tall; the jump target is 354 × 76 px on a 390 px
  phone viewport.
- Nothing is mouse-only: every action has a keyboard equivalent.

## Browser support

Evergreen Chrome, Edge, Firefox and Safari 16+. Uses ES modules, `aspect-ratio`,
`dvh`, canvas 2D and `localStorage`.

## Not in this slice

- A leaderboard API. The board on the hub is a hard-coded sample field and says
  so on screen; it does not read or write the network.
- The other eighteen events. They are listed so the shape of the games is
  visible, and every one is disabled and labelled "Soon".
- Any deployment. Nothing is pushed or published from this repository by the
  build itself.
