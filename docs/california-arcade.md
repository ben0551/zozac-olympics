# California arcade — local gameplay slice

The original California Games is the confirmed reference for the new Summer disciplines: Half-Pipe Skateboarding, Hacky Sack (footbag), and Surfing. Chrome Dino is the legibility benchmark and Edge Surf the downhill motion reference. These are original mini-games using the existing round controller and score summary, not ports. Do not replace the existing Summer events, alter past sport scoring, touch the production board, or publish this preview.

| Sport | Player verb | Scoring contract | Round shape |
| --- | --- | --- | --- |
| Half-Pipe | Time a trick at each lip | Bank clean landed tricks; early/late inputs cannot score and a whiff does not end the entire run | A short fixed-length run; automatic travel and alternating lips |
| Hacky Sack | Kick when the sack reaches the shoe | Clean kicks build a streak and bonus; a drop ends the streak, not the round | A short fixed-length session with auto-serve after a drop |
| Surfing | Carve on the face and time tricks off the lip | Bank completed tricks and clean riding, not a wiped-out trick; give time to recover | A short fixed-length wave session |
| Downhill Slalom | Steer through gates | Keep the gate aperture, timing, physics, penalty and score exactly as before; shared rendering projection and collision window | Existing three rounds |

New Summer events use their own IDs and scores and appear in individual practice and on-device standings. Protect existing shared competition totals while the new roster/difficulty is tested; preview must not submit to the live scoreboard. Keep existing season tournament composition in this preview. Retain keyboard and touch support and render well in phone portrait, landscape and desktop.

## Direction contract

**THESIS:** Read the playfield at a glance; play like a pocket California sports cart, not a diagram with a gradient.

**OWN-WORLD:** Original hard-edged sprites and stepped terrain, stronger silhouettes than the backdrop, bright accents reserved for the next actionable cue. Distinct summer venues; glacial snow and dark pines for Slalom.

**STORY:** See athlete, next timing or steering target, and the outcome in the canvas without reading its HUD. Embedded prompts reinforce rather than substitute for motion.

**FIRST VIEWPORT:** Playfield takes the central visible space; keep thumb controls below at phone height. Place camera ahead of travel; avoid clipping the player at rest.

**FORM:** Local code-led extension of the existing mini-game shell. seed: none (pinned) — “California games was the one!”

**FINISH:** “unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance”. This preview is scoped to the four named slices, not the final rebuild of every existing sport.

## Finish review

**Verdict: ready for local playtest, not a public release.** The four new playfields were rendered in Chromium at 390×844 and 360×640 portrait, 844×390 landscape, and 1280×800 desktop. Controls stayed visible. At 390×844 the independent Summer stages are 488 CSS px tall and Slalom is 547 CSS px, versus approximately 273 CSS px in the original phone framing. Desktop/phone framing was emulated; a real handset playtest and arts approval remain open. Legacy menu styling and its design-detector findings are intentionally outside this gameplay slice.

Real keyboard/touch inputs scored in every round of the new Summer events; automation accelerated the unused roll-out after scoring on the final file build. Completed results survived browser reload, and the offline HTML made no HTTP requests. Nine Slalom replays (three policies across three rounds) matched the v0.4.0 simulation and scores, including clean and missed gates. The full suite passed 62 JavaScript tests and three local scoreboard tests. No global leaderboard or live deployment was changed.

## v0.5.1 — Coast Track

Hurdles and Dash share the same side-on venue and athlete, not the same actions. Hurdles scrolls right to left around a planted camera, with the actual next bar and the clearable jump window marked; landed and fallen bars use different silhouettes. Dash has a block start and a near-athlete rhythm cue tied to the existing beat check. Reduced motion stops decorative parallax without suppressing times, course movement or timing prompts. All artwork is original Canvas code in `js/events/track-art.js`.

Check the regression with `node --test tests/track-art.test.mjs`. Frame-by-frame replays against v0.5.0 covered three round indexes, three seeds, and three input patterns per event (27 replays each). Every simulated frame, finish and score matched. Javelin and Ski Jump are the remaining original playfields to redraw; production and the shared leaderboard are unchanged.

Chromium completed both three-round events through browser touch/keyboard controls and confirmed both results after reload. Tests pinned the clock in the intended input windows, then accelerated the remaining time; this is not a human timing or physical phone playtest. Four viewport checks (390×844, 360×640, 844×390 and 1280×800) kept controls visible. The 390×844 stage measures 488 CSS px versus 273 CSS px in the published build. The offline file made no HTTP requests, and the project suite passed 66 JS tests and three local scoreboard tests.
