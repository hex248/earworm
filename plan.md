# earworm

A tool for agents to compose and render music for games and sites. Pieces are Blood files. A CLI renders and measures them, and a public showcase plays the same pieces live as WASM.

## Decisions

| Area | Choice |
|---|---|
| Pieces | Blood code, with tunes and chords as short text inside it |
| Sounds | Recorded CC0 instruments (VSCO 2 CE) and Blood synths |
| Output | Seamless loops and layers. WAV always, MP3 through ffmpeg when installed, and a manifest of loop points and layers |
| Checks | Broken bars and impossible notes are errors. Everything else is reported as a measurement, without judgement |
| Composing advice | In the agent guide, adapted from creative-web-guide's `games/sampled-music.md` |
| Showcase | A three.js scene of a worm mascot with HTML buttons, and each piece's source further down the page |
| Showcase controls | Layers on and off, plus tempo, key and room |
| Showcase samples | A small compressed pack per piece, holding only the recordings it plays |
| Audience | Public and open source, like murmur |
| Order | The showcase starts after the quarry theme's sound is approved |

## What a piece looks like

```blood
priv const TIME: earworm.Time = earworm.Time { bpm: 84.0, bars: 2 }

let tune = earworm.melody("F#5:1.5 E5:.5 D5:1 B4:1 | C#5:1.5 D5:.5 E5:2", TIME)?
let chords = earworm.harmony("Gmaj7 | A/G", TIME, earworm.Range {})?

let flute = earworm.Part.new("flute", TIME, reverb: 0.38, lufs: -23.0)
flute.sing(.Flute, tune, pan: -0.2)
```

See `pieces/quarry/main.blood` for a whole one. A piece is its own Blood package, and `earworm render quarry` builds and runs it.

## Layout

- `engine/`: the library. A piece becomes plain data (parts of timed notes) before anything is rendered.
- `tool/`: the `earworm` command.
- `pieces/`: one package per piece.
- `tools/catalogue/`: measures the sample library and writes `engine/catalogue.blood`.

## Built on Blood's `audio` package

- **Reuse:** WAV files, synths, reverb, limiter, loudness measurement and click checks.
- **Write ours:** notation, chord names and voice leading, performance (timing, phrasing, joined notes), layers and per-part balancing. The package's `Score` uses 16th-note step patterns and electronic voices, so it doesn't fit.
- **Sampler and reverb:** ours, ported from cog. The package's SFZ player took 14.5 s for 16 voices over 30 s. Ours renders the whole quarry theme (six parts, 91 s) in 2.1 s, so parts aren't cached.
- **Sample rate:** 44.1 kHz, the same as the recordings and cog's renders.

## Milestone 1: the quarry theme

Reference: `~/work/cog/music/out/`, a 91.43 s loop with six layers.

| Layer | LUFS |
|---|---|
| piano | -21.0 |
| strings | -22.9 |
| winds | -23.0 |
| pulse | -24.0 |
| chip | -27.0 |
| sparkle | -28.0 |
| full mix | -16.3, peak -1.0 dBFS |

1. [x] **Project setup:** Blood package, tests, and a pinned compiler version. Settle how the CLI builds and runs a user's piece.
2. [x] **Notation:** melodies, chord names, bar checks and precise errors.
3. [x] **Harmony:** voice leading that matches Cog's `lead()` on the quarry chords.
4. [x] **Samples:** download with hash checks, trim, level, pitch detection with octave voting, and hand-written timpani tunings.
5. [x] **Sampler:** fast playback with attack, release and pan. Measure it against the package's player.
6. [x] **Performance:** seeded loose timing, phrase swells, early strings and joined notes.
7. [x] **Mix:** reverb shares, per-part loudness, tail folded onto the loop start, and master.
8. [x] **CLI:** `render`, `info` and `analysis`, all with `--json`. It never plays audio.
9. [x] **Quarry theme:** port it, then compare each layer with the reference.
10. [x] **Listening round:** you compare the two versions and approve the sound.

**Result:** every layer matches cog's to below -109 dB, which can't be heard. The full mix differs at -50 dB, because cog's balance came from loudness readings rounded to 0.1 dB. Every loop join is far smaller than the music's own movement.

**A happy accident:** cog's voicing search failed on the D chord in bar 15, so the voices held the chord before it. That suspension is part of the tune as you know it, so the port writes it down as `G6/D`.

Done when each layer is within 0.5 LU of the reference, the loop join passes the click check, and you approve it by ear.

## Milestone 2: ready for agents

11. [x] **Measurements:** range, notes in key, steps and leaps, chord tones on the beat, rests, repeated bars and the loop join.
12. [x] **Export:** MP3 layers with loop padding, and the manifest.
13. [x] **Agent guide:** a skill and `llms.txt` covering the workflow, notation, instruments and composing lessons.
14. [x] **Trial:** a fresh agent composes a new piece using only the guide. Fix whatever trips it up.
15. [x] **Install:** installer, sample download, README and licence.

**The trial:** a fresh agent wrote `pieces/anvil_widow`, heavy boss music, from the guide alone. It found that recorded strings speak up to 0.2 s late, which hid fast notes, so notes can now start inside a recording (`skip`). It also led to ties, loudness for each layer, and range checks in `info`.

**Missing sounds it wanted:** trombone, tuba, choir, distorted guitar, metal hits and taiko. Added since, along with real short and tremolo strings, organ, mallets, bassoon, muted trumpet and percussion. Guitar and choir are synthesised, and the rest are VSCO recordings.

You approved the boss piece by ear.

## Milestone 3: showcase

16. [x] **WASM renderer:** runs in workers and returns layers. Level and timing match the native render.
17. [x] **Sample packs:** the recordings each piece uses, trimmed and compressed to 2.6 to 7 MB. Each pack covers every key and tempo the page offers.
18. [x] **Player:** a piece starts at once from an MP3 of its full mix, because rendering takes 2 to 5 seconds. The layers render meanwhile and swap in. Layers switch instantly by fading. Changing the tempo, key or room renders again in the background, then crossfades in at the same beat.
19. [x] **References and style scene:** lamplit clay. See `showcase/DESIGN.md`.
20. [x] **Worm drafts:** four drawn up, and two combined into the final one.
21. [x] **Page:** HTML buttons over the scene, and the piece's own source below it.

## Risks

- **Blood is pre-alpha** and breaks between versions. Pin the compiler and upgrade on purpose.
- **Blood's tasks can't be built for WASM** in 0.0.19. The showcase calls `Part.stem` and `Piece.mix` itself, with parts in separate workers. Each quarry part takes 1.3 s or less in WASM.
- **No agent can hear the result.** Measurements catch faults, but the listening rounds decide whether it's good.
- **The name hasn't been checked** for existing projects.
