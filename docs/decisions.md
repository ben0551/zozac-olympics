# Decisions

Architecture and design decisions for the ZOZAC Olympics client, with the reason
each one exists. Written for a reader who only has this repository.

---

## 1. One page, no build step, no dependencies

**Decision.** `index.html` holds every screen; the app is five ES modules loaded
directly by the browser. No bundler, no framework, no `node_modules` at runtime.

**Why.** The host is GitHub Pages serving static files, and the audience is two
kids on a phone. A build step is a second thing that can break and a second thing
to explain. Modules, `aspect-ratio`, `dvh` and canvas 2D are all baseline in
evergreen browsers, so nothing here needs transpiling.

**Cost.** No tree-shaking, no TypeScript, and modules require an HTTP origin —
`file://` will not load them. That is documented in the README.

---

## 2. The engine is pure and knows nothing about the DOM

**Decision.** Physics lives in `js/core.js` and in each event module, behind a
uniform descriptor (`create` / `step` / `score` / `draw` / `hud`). It never
touches `document`, never reads a clock and never schedules anything. `js/ui.js`
owns rendering, input and the animation loop; each event owns its own scoring.

**Why.** Determinism is what makes the game testable. The same script replays
identically in the browser, in `node --test` and in the balance harness, so the
physics can be asserted without a headless browser and the medal bands can be
calibrated from thousands of simulated races.

**Consequence.** Fixed 4 ms integration sub-steps inside `step()`, so a coupled
frame rate does not change the finish time — asserted in the test suite by
comparing a 0.25 s feed against a 1/120 s feed.

---

## 3. The event score is the mean of the eight rounds

**Decision.** Eight races make one event. The event score is
`round(sum of race totals / races completed)`, rounded once. It is **not** the
best round, and it is not the sum.

**Why.**

- *Best round* rewards one lucky race and makes the other seven decorative.
- *Sum of eight* makes the event score scale with the length of the programme,
  so adding rounds later silently breaks every medal threshold.
- *Mean* keeps the score on the same scale as a single race, so medal bands stay
  meaningful when the programme grows, and one stumble costs a real but
  survivable amount.

Because it is a mean, a missed round is **excluded** rather than counted as zero
— otherwise a crash on round three would be indistinguishable from playing it
badly. Covered by a test.

---

## 4. Medal bands are measured, not guessed

**Decision.** Gold 1900, silver 1350, bronze 780, set from `tools/balance.mjs`
output with 40 seeds per skill level.

**Why.** The first guess (gold 1000) put *random tapping* inside the gold band,
because a wide clean-clearance window made luck pay as well as skill. Narrowing
the clean window to ~0.12 s of the 0.46 s jump restored a monotone ordering:
perfect 2470 > good 2137 > average 1119 > random 723 > poor 151.

**Rule for the next event.** Run the harness before setting bands. Do not eyeball
a curve; measure the score distribution of four or five modelled players.

---

## 5. The clean-clearance window is deliberately narrow

**Decision.** A jump counts as clean only above 0.88 m of the 0.95 m apex — about
0.12 s of the 0.46 s airborne time. Below 0.42 m at the hurdle is a stumble.

**Why.** The play must reward rhythm, not tapping. At a 0.62 m threshold the
clean window was 0.26 s — more than half the jump — and timing stopped mattering.
The 0.12 s window is roughly a 120 ms reaction precision requirement, which is
tight for an adult and demanding but achievable for a child who finds the rhythm.

---

## 6. Hurdle spacing tightens; the number of hurdles does not

**Decision.** Ten hurdles in every round, at 15 m plus a spacing that shrinks
from 10.0 m to 7.8 m across the eight rounds. Jump arc, speed and scoring are
identical in every round.

**Why.** It keeps one mechanic to learn and changes only the rhythm. Adding
hurdles would also add score, which would make later rounds worth more and
distort the mean.

---

## 7. Results are stored best-per-event, not as a history

**Decision.** The save holds one record per event — the best score — plus the
nickname and settings.

**Why.** The first slice needs a working personal best and totals, and a history
log is a leaderboard problem, not a storage problem. Best-per-event also makes
the save idempotent: replaying the event cannot inflate a season total.

**Migration.** The save carries `schemaVersion` and is validated field by field
on load: unknown event ids are dropped, non-finite numbers rejected, medal ids
whitelisted, nickname sanitised and clamped. A save from a roster that has since
changed is migrated by event id, never by array position.

---

## 8. The leaderboard is a labelled placeholder, not a stub

**Decision.** The hub shows six hard-coded rival names with fixed scores, marked
"Sample field — local only" in the panel header and explained in a note beneath.

**Why.** A leaderboard that looks live but is not is worse than no leaderboard:
someone will believe it. The sample exists to lay out the panel and to give the
player's score a comparison, and it says what it is, on screen.

**Not done deliberately.** No network call, no adapter interface, no submission
queue. Those belong with a verified API and a documented contract, not before it.

---

## 9. Unbuilt events are listed and disabled

**Decision.** Seventeen further events appear in the roster with `playable:
false`, greyed out and labelled "Soon".

**Why.** The roster is the product's shape. Hiding it would make the app look
finished; faking it would make the app lie. Disabled cards show the plan without
promising a mechanic that does not exist.

---

## 10. Roster pages and the season total

**Decision.** Season total is the sum of best scores for that season's events;
overall total is the sum across both seasons.

**Why.** It matches how a real games works — you keep your best mark in each
event — and it composes: adding events later raises the ceiling without
invalidating old results.

---

## 11. Movement and input decisions

- **The athlete is drawn at 2.2× the world scale.** At true scale, a 10 m/s run
  across a 26 m window makes a 1.78 m athlete a 50 px streak on a phone. The zoom
  is a deliberate arcade convention, capped so the figure never exceeds 42 % of
  the stage height.
- **One jump per tap, no buffering.** Buffered input would let a player pre-queue
  a jump they could not see, which converts rhythm into mashing.
- **Jump is bound to `pointerdown`, not `click`.** A click waits for pointerup and
  costs the reaction time the mechanic depends on.
- **A hidden tab pauses the race.** The animation loop cannot be trusted to run
  in a background tab, and losing a race to a notification is not a skill test.
- **Screen changes move focus to the new heading,** which is programmatic focus
  and therefore draws no focus ring; real keyboard focus still does.

---

## Open questions for the next slice

1. **Event length.** Measured play is ~2–3 minutes per event; the brief says 3–5.
   Options: widen to 10–12 rounds, or add a second phase per round. This is a
   design decision, not an implementation one — the scoring loop already fits.
2. **Approval of the scoring and medal model** before it is cloned across the
   roster. The numbers here are calibrated for hurdles only.
3. **Leaderboard contract**, including nickname moderation, retention, and the
   anti-cheat level — all currently undefined by design.
4. **Roster mechanics** for the remaining eighteen events; each needs its own
   controls and its own calibration run.

---

## 12. Events are descriptors, not pages

**Decision.** Each event is one module exporting metadata plus `create`, `step`,
`score`, `draw` and `hud`. `js/ui.js` is a single driver: it asks the descriptor
what input it takes (`press`, `hold` or `steer`), what to draw, and what the HUD
says. It contains no reference to any particular sport.

**Why.** Five events were built in one night. The alternative — a screen per
sport — multiplies the surface area for every new event by the number of screens
(round result, event result, controls, pause), and the fifth event would have
been four copies of the first. With the descriptor contract the fifth event cost
one file and one registry line.

**Cost.** The descriptor interface is public and must stay stable; it is asserted
by a contract test that every playable event must pass. A new event that needs a
genuinely new input shape (say, dragging) extends the interface for everyone.

---

## 13. Medal bands are per event, and measured

**Decision.** Each descriptor carries its own bands, because each event's scoring
scale is unrelated: a javelin throw scores in the thousands, a slalom run in the
low hundreds.

**Why.** One global band would make four events trivially gold and one
impossible. The harness prints a suggested band per event (`gold` = the good
player's median, `bronze` = the average player's median) and the bands shipped
are those numbers, rounded.

**Two bugs it caught.** The dash's first rhythm implementation rewarded tapping
over timing — mashing scored *higher* than a perfect beat, because every press
that landed anywhere near a beat counted. And the javelin's power curve
saturated before full charge, so over-holding cost 55 points out of 4,200 and a
mashing player still won gold. Both were invisible by eye and obvious in a
distribution.

---

## 14. Slalom is drawn top-down, not side-on

**Decision.** The piste is drawn as a vertical corridor and the skier moves left
and right within it, while the camera runs down the hill.

**Why.** A side-on slalom has no readable left and right — steering would have
had to be faked. Top-down makes "pass the gate on this side" literal, which is
the whole mechanic, and it reuses the same horizontal canvas as everything else.

---

## 15. Event length is a session, not a snapshot

**Decision.** Each event is 5–8 rounds and every round counts toward the mean.
Measured wall clock: hurdles ≈ 2 min, slalom ≈ 1 min 45 s, dash ≈ 1 min 25 s,
javelin ≈ 35 s, ski jump ≈ 30 s.

**Why.** The brief asks for 3–5 minutes per event. Hurdles and slalom land close;
the throwing and jumping events come in short because a throw is three seconds.
The fix is more rounds, not longer rounds — an attempt should be short and sharp,
and a competition should be several of them. This remains an open question for
the design owner.
