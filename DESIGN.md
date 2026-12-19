---
version: alpha
name: ZOZAC California Arcade
description: Crunchy pixel athletes and clear timing cues in a touch-first sports arcade.
colors:
  primary: "#152C44"
  snow: "#E4F4FA"
  sun: "#FFF3A6"
  ocean: "#123B56"
  white: "#FFF9EB"
typography:
  cue:
    fontFamily: system-ui
    fontSize: 12px
    fontWeight: 900
    lineHeight: 1.2
rounded:
  none: 0px
components:
  snow-cue:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.snow}"
    typography: "{typography.cue}"
    rounded: "{rounded.none}"
  surf-cue:
    backgroundColor: "{colors.ocean}"
    textColor: "{colors.white}"
    typography: "{typography.cue}"
    rounded: "{rounded.none}"
  surf-cue-active:
    backgroundColor: "{colors.sun}"
    textColor: "{colors.ocean}"
    typography: "{typography.cue}"
    rounded: "{rounded.none}"
---

## Overview

California Games supplies the pixel-sports character; Chrome Dino supplies the visual economy; Edge Surf informs Slalom's overhead movement. The playfield is the design surface. Menus outside the play loop retain their existing look.

## Colors

Quiet snow, water, timber and boardwalk tones set the venue. Reserve pale yellow and the highest contrast for action windows. Pair status colors with a shape, pose or explicit text.

## Typography

Use bold system sans-serif in the existing game shell and short canvas cues, with ample contrast over an opaque plate where the action sits behind text.

## Layout

Frame for a phone in portrait first. Use more height for the downhill view, but keep both steering pads reachable without scrolling. Desktop and landscape keep their wider composition. The athlete, next decision and outcome must stay inside the stage.

## Elevation & Depth

Use stepped scenery, world-anchored movement and shadows to imply depth; scenic detail must never suggest a collision. Remove decorative spray and bob under reduced motion where implemented, not the timing cue.

## Shapes

Author original silhouettes with large readable equipment: skis, skate deck, footbag and surfboard. Square sprite edges and small facial or costume accents are deliberate. There are no bundled raster assets; artwork is authored as Canvas paths/blocks and the Slalom bitmap literals in `js/events/slalom-art.js`.

## Components

- Slalom: skier/steer-pose, dark tree banks, next-gate arrows and the exact simulation aperture.
- Half-Pipe: timber bowl, lip target and skater animated to the same timing as the interactive window.
- Hacky Sack: boardwalk, shoe-level timing cue and distinguishable kicks/drops.
- Surfing: ocean break, lower/higher carving and a target on the wave face where a timed air can score.
- Coast Track: stepped coastal hills, moving packed grandstands and a rust track. A grid-snapped runner has separate block-start, launch, stride, hurdle-clearance, landing and stumble poses. World-fixed hurdle bars use the actual course markers; timing cues sit below the athlete and stay visible with reduced motion.

## Do's and Don'ts

- Make motion explain the control; use short text as a backup.
- Don’t reuse any reference art, names or logos as game assets.
- Don’t visually fake a gate or lip that differs from the simulation.
- Don’t rebalance or publish existing competitions as a side effect of an art change.
