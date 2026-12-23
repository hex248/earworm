# Showcase design

A plasticine worm, filmed in stop motion, plays earworm's pieces in its burrow.

## Decided

- **Look:** clay stop motion. A miniature set under studio lamps, animated in stepped frames.
- **Light:** lamplit for every piece. Dusk outside, with the bulb doing most of the work.
- **Clay:** as built in `web/src/render/clay.ts`. Approved.
- **Clouds** drift.
- **Handled clay:** prints are fixed to the clay and never slide. Small areas are pressed afresh every few seconds. Shifting the whole surface on every pose looked jarring.
- **Place:** one cutaway burrow, the same for every piece.
- **Worm:** chunky and friendly, with headphones. It takes the music very seriously, nods along, glances at the pointer, and looks mildly offended when a segment is muted.
- **Design:** pink and chunky, with a heavy eyebrow, a round nose and big cream studio headphones. Approved.
- **Segments:** each one moves to one layer. Quarry has six layers, so its sixth moves the head. The pairs are in `web/src/pieces.ts`. Fading a layer stills its segment.
- **Control:** clicking a segment and pressing its layer's button do the same thing. The buttons are plain HTML, not a Blood UI panel.
- **Settings:** tempo, key and room, for every piece. They reset when a piece stops.
- **Code:** the source of the piece that's playing is further down the page. A visitor's settings show up in it as the `piece.adjust` line that makes them.

## Working rules

- References live in `refs/`, which isn't committed.
- Browser checks are headless and muted.
- Judge everything through the real renderer.
- `build.sh` makes what the page downloads. `web/scripts/check-player.ts` plays every piece and checks the layers line up.
- `fetch.sh` downloads a released copy of what `build.sh` makes. Vercel uses it, because it has no Blood compiler or recordings.
