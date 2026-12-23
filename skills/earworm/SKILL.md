---
name: earworm
description: Compose looping music for games and sites as code, render it to WAV or layered MP3s, and measure it. Use when a project needs a theme, background music, boss music, a loop, or music that builds in layers.
license: MIT
---

# earworm

earworm turns a piece written in Blood into music. Tunes, chords and drum patterns are short text. Players are a recorded orchestra plus a few synths. Every piece loops seamlessly and comes out as separate layers, so a game can fade them in and out.

You can't hear the result. Compose with care, read the measurements, then ask the user to listen. Only their ear decides whether it's good.

## Workflow

Run everything from the earworm folder.

1. Ask what the music is for: the place or scene, the mood, how busy the sound effects are, and which moments it should build with.
2. Plan on paper first: tempo, metre, key, sections, chords, one strong tune, then which instruments and layers.
3. `earworm new boss_fight` writes a small working piece to `pieces/boss_fight/main.blood`. Replace its music with yours.
4. `earworm info boss_fight` checks the notation and every instrument's range, and measures the tunes. It's quick and needs no samples. Fix the notes before you render.
5. `earworm samples boss_fight` downloads the recordings it plays, if you don't have them.
6. `earworm render boss_fight` writes `out/boss_fight.wav` and one WAV per layer, with the loudness of each layer every four bars.
7. `earworm analysis out/boss_fight*.wav` measures balance, clicks and the loop join.
8. Ask the user to listen. Change what they ask for and repeat.
9. `earworm export boss_fight -o ../game/public/music` writes loop-safe MP3s and a manifest.

`info`, `render` and `analysis` take `--json`. Read the complete piece nearest to yours before writing: `quarry` is warm and wistful, `lantern_ferry` calm, `anvil_widow` heavy boss music, and `two_burglars_one_ladder` quick and silly. Each is in `pieces/NAME/main.blood`.

## A piece

`main.blood` has a `piece()` function that returns a `Piece`, and one function for each part. Keep the `main()` that `earworm new` wrote.

```blood
namespace boss_fight

priv const TIME: earworm.Time = earworm.Time { bpm: 96.0, meter: 4.0, bars: 4 }

priv const HARMONY: str = "Dm | Eb/D | Dm | C#dim7"
priv const MELODY: str = """
    D4:1.5 Eb4:.5 D4:1 A3:1 | Bb3:3 -:1 |
    D4:1.5 Eb4:.5 F4:1 G#4:1 | A4:3 -:1
    """

pub fn piece() -> earworm.Piece fails { earworm.BadScore } {
    let chords = earworm.harmony(HARMONY, TIME)?
    let melody = earworm.melody(MELODY, TIME)?

    let piece = earworm.Piece.new("boss_fight", TIME, lufs: -16.0)
    // these three only feed `earworm info`
    piece.in_key(earworm.key("D phrygian")?)
    piece.over(chords)
    piece.tune("melody", melody)

    piece.add(brass(melody))
    piece.add(drums()?)
    piece
}

priv fn brass(melody: Vec<earworm.Note>) -> earworm.Part {
    let part = earworm.Part.new("brass", TIME, reverb: 0.45, lufs: -21.0, seed: 1)
    part.sing(.Horn, melody, pan: -0.2)
    part.sing(.Trumpet, earworm.between(melody, TIME, 3, 5), pan: 0.2, gain: 0.6, up: 12)
    part
}

priv fn drums() -> earworm.Part fails { earworm.BadScore } {
    let part = earworm.Part.new("drums", TIME, reverb: 0.15, drive: 0.3, lufs: -19.0, seed: 2, loose: 0.003)
    part.drum(.Kick, 31, earworm.rhythm("X..x ..x. X..x ....", TIME, 1, 5)?)
    part.drum(.Snare, 54, earworm.rhythm(".... X... .... X.o.", TIME, 1, 5)?, gain: 0.8)
    part
}
```

A function that calls `harmony`, `melody`, `riff`, `rhythm` or `key` needs `fails { earworm.BadScore }`, and each call ends in `?`.

## Notation

**Time:** `Time { bpm, meter, bars }`. `meter` is beats in a bar and defaults to 4. For 6/8, use `meter: 6.0` and give the quaver tempo. Bars are numbered from 1, and ranges leave out their end: `1, 5` means bars 1 to 4.

| Text | Reads | Fills |
|---|---|---|
| `melody(text, TIME)` | `"F#5:1.5 E5:.5 -:2 \| C#5:4"`. Pitch, colon, beats. `-` rests. | Every bar of the piece |
| `riff(text, TIME, from, to)` | The same, repeated | The bars you give |
| `rhythm(text, TIME, from, to)` | `"X..x o.x."`. Characters share the bar equally: `X` accent, `x` stroke, `o` soft, `.` rest. Spaces are ignored. | The bars you give, repeating |
| `harmony(text, TIME)` | `"Gmaj7 \| A/G \| Asus4 A7"`. Chords in one bar share it equally. | Every bar of the piece |

- `|` splits bars and `%` repeats the bar before, in all four. A bar that doesn't add up is an error that names the bar.
- `~` holds the note before it for longer, even across a bar line: `C4:4 | ~:2 D4:2`.
- Beats can be fractions: `1/3` is a triplet.
- Middle C is `C4`, midi 60. Sharps are `#` and flats are `b`.
- Chord types: none (major), `m dim aug 6 m6 7 maj7 m7 mmaj7 m7b5 dim7 9 maj9 m9 7b9 add9 madd9 sus2 sus4 7sus4`. A slash sets the bass: `Eb/D`.
- Keys: a note, then `major`, `minor`, `harmonic minor`, `dorian`, `phrygian`, `phrygian dominant`, `lydian`, `mixolydian`, `locrian` or `diminished`.

`harmony` gives each chord a `bass` (midi 40 to 51) and four `voices`, low to high, that move as little as possible between chords. `maj7` chords can put two voices a semitone apart, which is tense when held: `add9` is smoother. The voices stay in midi 52 to 72, or `earworm.Range { low, high }` as a third argument. `c.note(midi)` holds a note for the whole chord, and `earworm.chord_at(chords, beat)` finds the chord under a beat, for patterns that run across several.

`between(notes, TIME, from, to)` keeps only the notes in those bars. Use it to hand a tune from one instrument to another.

## Parts

`Part.new(name, TIME, ...)` is one player or a group balanced together. All of these are optional:

| Option | Default | Meaning |
|---|---|---|
| `lufs` | -24 | The part's loudness before the piece is mastered. This is how you balance: `gain` only balances players inside one part. |
| `reverb` | 0.35 | Share of the hall: 0.15 for drums, 0.2 for bass, 0.4 for strings, 0.6 for a distant horn |
| `drive` | 0 | Distortion, 0 to 1. Thickens a part and flattens its peaks, so drums and bass can sit louder. |
| `layer` | its name | Parts that share a layer are exported as one file |
| `loose` | 0.009 | Seconds a player may stray from the beat. Use 0.002 to 0.004 for tight drums and 0 for a machine. |
| `seed` | 1 | Give every part its own, so they don't stray together |

Three ways to write notes:

- `part.sing(instrument, notes, ...)` plays a tune, swelling through each phrase and joining notes. Options: `gain`, `pan` (-1 left to 1 right), `up` (semitones), `attack`, `release` at the end of a phrase, and `joined`, the release in seconds between notes that touch (0.09). For quick, bouncing tunes, `play` each note at about 60% of its length instead.
- `part.drum(instrument, midi, hits, ...)` plays a rhythm at one pitch.
- `part.play(instrument, note, velocity, ...)` plays one note, for anything else. Velocity is 0 to 1, and `TIME.swell(note.beat)` gives a natural one.

`play` and `drum` take `gain`, `pan`, `attack` and `release`. All three also take `early` and `skip`, for slow instruments (below). These times are in seconds, but a note's `beat` and `beats` are in beats: `TIME.beats(0.5)` converts half a second.

```blood
for c in chords {
    // held low strings
    part.play(.Cellos, c.note(c.bass), 0.8, attack: 0.28, release: 0.45, early: 0.06)
    // short quavers on the bass note
    for i in 0..(c.beats * 2.0).to_u64() {
        let note = earworm.Note { beat: c.beat + i.to_f64() / 2.0, beats: 0.4, midi: c.bass }
        part.play(.CellosShort, note, 0.7, release: 0.1)
    }
}
```

Blood won't mix number types: `midi` is `i32`, `beat` and `beats` are `f64`, and list indexes are `u64`. Convert with `.to_f64()`, `.to_i32()` and `.to_u64()`. More that helps:

- Variables need no keyword to change: `let x = 1`, then `x += 1`. A function that changes an argument needs `mut`: `priv fn fill(mut part: earworm.Part)`.
- Copy a note with changes: `earworm.Note { midi: n.midi + 12, ..n }`.
- Build a list: `let out: Vec<earworm.Note> = []`, then `out.push(note)`.
- Place in the bar: `std.f64.rem_euclid(n.beat, TIME.meter)`. First beat of bar 5: `TIME.bar(5)`.
- Loop over chosen bars: `for bar in [1u64, 9, 17] { ... }`.
- `rhythm` gives hits with `beat`, `beats` and `velocity`, so a pattern can place chords too.
- Share code with a named `priv fn`. A closure stored in a variable is refused.
- A list of pairs needs its type and length: `let hits: [(u64, i32); 2] = [(1, 29), (9, 30)]`, then `for (bar, midi) in hits { ... }`.

## Instruments

Midi ranges that sound natural. Recorded instruments can go up to an octave past their nearest recording, but sound less like themselves. Synths can't leave their range.

**Strings**

| Name | Range | Good for |
|---|---|---|
| `Violins`, `Violas`, `Cellos` | 55 to 86, 48 to 86, 36 to 77 | Held chords and singing lines |
| `DoubleBass` | 28 to 59 | One bowed bass, under the cellos |
| `ViolinsShort`, `ViolasShort`, `CellosShort`, `DoubleBassShort` | as above | Biting short strokes: driving riffs, fast repeated notes |
| `ViolinsTremolo`, `ViolasTremolo`, `CellosTremolo` | as above | Trembling held notes: dread, suspense, shimmer |
| `PizzicatoViolins`, `Pizzicato` (cellos), `Bass` | 55 to 86, 36 to 77, 28 to 58 | Plucked: light, sneaky or funny |
| `Harp` | 28 to 100 | Rolling chords, runs into a section |

**Winds and brass**

| Name | Range | Good for |
|---|---|---|
| `Piccolo` | 79 to 105 | Whistling, tiny, bright |
| `Flute`, `Oboe`, `Clarinet` | 60 to 95, 58 to 88, 50 to 90 | Light, plaintive and rounded tunes |
| `Bassoon` | 34 to 75 | Grumpy or clownish low tunes |
| `Horn` | 34 to 76 | Noble or threatening tunes, low chords |
| `Trumpet`, `MutedTrumpet` | 53 to 83, 58 to 81 | Climaxes. Muted is nasal and comic. |
| `Trombone`, `Tuba` | 34 to 65, 34 to 58 | Weight and menace. Alone, the tuba is a waddle. |
| `PiccoloShort`, `FluteShort`, `OboeShort`, `ClarinetShort`, `BassoonShort`, `HornShort`, `TrumpetShort`, `TromboneShort`, `TubaShort` | close to the above | Bouncing accompaniments, stabs, chatter. `FluteShort` starts at 69. |

**Keys and mallets**

| Name | Range | Good for |
|---|---|---|
| `Piano`, `LoudPiano` | 21 to 108 | Anything. Low octaves on `LoudPiano` are menacing. |
| `Organ` | 24 to 84 | Ritual, villains, grandeur. It sounds an octave fuller than written, so keep chords open. |
| `Marimba`, `Xylophone` | 41 to 96, 67 to 108 | Warm and woody, or bony and funny |
| `Glockenspiel` | 79 to 108 | Bells on long notes |

**Drums and percussion**, all at midi 60 unless it says otherwise

- Weight: `GiantDrum`, `BassDrum`, `Toms` (60 low, 61 high), `Gong`, `Timpani` and `TimpaniRoll` (36 to 57)
- Kit: `SnareDrum`, `SnareRoll`, `Crash`, `Cymbal`, `CymbalSwell`
- Metal: `Anvil`, `BrakeDrum`, `Triangle`, `Cowbell`, `Sleighbells`, `Tambourine`
- Wood and rattles: `Woodblock`, `Claves`, `Guiro`, `Ratchet`, `Shaker` (60 to 67 are eight shakes)
- Comedy: `Slapstick`, `Vibraslap`, `Flexatone`. `WindChimes` sweep upwards.

**Synthesised**

| Name | Range | Sound |
|---|---|---|
| `Guitar { mute: 0.0, power: true }` | 28 to 76 | Two distorted guitars, left and right. `power` adds the fifth and octave. `mute: 0.8` is a palm-muted chug, with `release: 0.05`. |
| `Choir { vowel: .Ah }` | 36 to 84 | A wordless choir: `.Ah` open, `.Oh` dark, `.Oo` soft. Use `attack: 0.3` and `release: 0.6`. |
| `Growl { cutoff: 420.0, grit: 0.6 }` | 21 to 72 | Snarling saw bass over a solid sub |
| `Braam { swell: 0.5, rub: 0.0 }` | 22 to 72 | Giant film-trailer brass. `rub: 1.0` grinds. |
| `Kick`, `Boom { decay: 1.6 }` | 22 to 43, about 31 | Tight, hard kick, and a huge ringing drum |
| `Snare` | 48 to 60, about 54 | Cracking snare, tighter than `SnareDrum` |
| `Hat {}`, `Hat { open: true }` | 60 only | Metal hats |
| `Chip { duty: 0.25, decay: 2.2 }` | any | Handheld console |

All recordings have one dynamic, so velocity changes level and not tone. Short notes and drums have two takes that alternate, so repeated notes sound played. Chip leads are loud for their size, so give them a low `gain` or `lufs`. Hats are 13 dB or more quieter than a crash, so in a part with cymbals give them `gain: 4.0`.

**Slow instruments.** Held notes take time to speak, so tunes on them lag behind the beat unless they start early:

| | Heard after | Full after | For a tune |
|---|---|---|---|
| `Violins`, `Violas` | 0.2 s | 0.65 s | `early: 0.12` |
| `Cellos`, `Clarinet` | 0.1 s | 0.5 s, 0.16 s | `early: 0.08` |
| the tremolos | 0.08 s | 0.17 s | `early: 0.08` |
| `Horn` | 0.06 s | 0.11 s | `early: 0.06` |
| `ViolinsShort` | 0.06 s | 0.11 s | `early: 0.04` |
| everything else | 0.04 s or less | | not needed |

- Notes shorter than about half a second vanish on held strings. Use the `Short` instruments, or `Horn`, `Trumpet` and `Trombone` for anything longer.
- `early` moves the whole note, including its end. Lengthen a short note by the same amount.
- These times vary from note to note, even on one instrument. If a tune still limps, add a small `skip` to `sing`, which starts inside the recording: `0.08` for clarinet and horn, `0.15` for flute, `0.2` for cellos.
- `skip: 0.5` starts where any recording is at full strength. It suits a held sound that has to begin at once.
- Short notes need a gap. Keep a note plus its release shorter than the time to the next one, or they blur: for semiquavers at 100 bpm, `beats: 0.12` and `release: 0.05`.
- `CymbalSwell` peaks 3.6 s after it starts. Start it at `TIME.bar(9) - TIME.beats(3.6)`, lasting `TIME.beats(3.6)`, to peak on bar 9.

## Composing

**Tune**

- Write one strong tune and build everything from it. Its opening three or four notes should be recognisable alone, then return in other parts, slower, lower or in fragments.
- Reuse one rhythm throughout. That holds a tune together more than its pitches do.
- Write phrases of four bars that move, then hold a long note or rest.
- Save the highest note for the last section. `info` shows which bars reach it.
- Write a second line that moves while the tune holds and rests while it moves.

**Form**

- Loop 24 to 32 bars, in sections of eight, such as A A' B A''. Change each repeat's ending or its instruments. A short loop tires people quickly.
- Lead into each section with a swell, a roll, a run or a drum fill.
- Keep something in reserve. If every bar is full, nothing feels big. Drop to almost nothing before the largest moment.
- End on a chord that pulls back to bar 1, so the loop feels like an arrival.

**Harmony by mood**

- Warm and wistful: IV, V over the IV bass, iii, vi with sevenths and ninths (`Gmaj7 | A/G | F#m7 | Bm7`), reaching the home chord late. Borrow chords from outside the key for the middle section.
- Dread and danger: phrygian or phrygian dominant. Lean on the note a semitone above home (`Dm | Eb/D`), the tritone, and `dim7` chords. Hold one bass note while the chords clash over it.
- Heroic: minor, moving through VI and VII (`Dm | Bb | C | Dm`), with rising fourths and fifths in the tune.
- Unsettled: change the metre (5 or 7 beats), or keep the harmony between two homes.

**Arranging**

- Pass the tune between instruments so no repeat has the same colour. Double it in octaves for power.
- Let the accompaniment describe the scene: plucks for bubbles, alternating low and high for a clock, repeated low notes for pursuit.
- Keep low notes far apart. Below midi 48, play only roots, fifths and octaves, or it turns to mud. Let one part own the lowest octave.
- Pan players apart, but keep the kick, bass and lowest notes in the centre.
- Leave space for sound effects. Constant busy notes in the middle and high range tire players. If they must be constant, make them quiet and soft.

**Heaviness** comes from contrast, rhythm and weight, not from every part being loud:

- A riff in the bass, kick and low strings that lock together, with gaps. Silence between hits is what makes them hit.
- Low brass and cellos in octaves, and big drums on few beats.
- Muted guitar locked to the kick, with open power chords saved for the big moments.
- Accents off the beat, and a pattern that crosses the bar line, make a pulse feel dangerous.
- One or two real climaxes. The rest is threat.

**Quick and silly** comes from timing and contrast, not from funny noises alone:

- Put a big, clumsy instrument against a tiny, nimble one: tuba or bassoon under piccolo or xylophone.
- Bounce the accompaniment: a short low note on the beat and short high ones between, in major or mixolydian.
- Set up a pattern, then break it: a bar's silence, a wrong note a semitone out, a phrase that trips over itself.
- One comic sound at the end of a phrase is a punchline. Using it every bar kills the joke.

**Layers**

- One layer always plays and must work alone. The others join as the scene builds, so each should make sense on top of it.
- Three to six layers suit most games. Group by moment, such as `calm`, `threat` and `fight`, or by role, such as `drums` and `brass`.

## Reading the numbers

Nothing here is a verdict. Use the numbers to notice what you can't hear.

- **In key:** 90% or more is usual. Notes you borrow on purpose count against it, so tense music is often lower.
- **Chord tones on the beat:** 70% to 95% is usual. Much lower tends to sound wrong, and 100% can sound plain.
- **Steps:** mostly steps with a few leaps is easy to sing. Riffs leap more.
- **Different bars:** a low share means a lot of literal repetition.
- **Loop join:** the interval you hear when it repeats. Large leaps can work if a rest comes first.
- **LUFS every four bars:** the piece's shape, and each layer's. A flat line means it doesn't build. 3 to 6 LU between the quietest and loudest is a clear shape. Look for layers that vanish where you expect to hear them.
- **Part levels:** start with the tune at -21 LUFS, strings and harp at -23, a second line at -25, bells at -28 and sparkle at -30. For heavy music, put drums and bass near -19.
- **Piece loudness:** -17.5 LUFS leaves room for sound effects, -16 is present and -14 is loud. Peaks are never limited, so one part's peaks can hold the whole piece down. `render` then names the part and bar. Give that part some `drive`.
- **Balance** in `analysis`: if `sub` and `low` are far above `mid`, small speakers will play almost nothing. Double the bass line an octave or two up.
- **Clicks** should be 0. The loop join's jump should be no larger than the jumps elsewhere.

## Using it in a game

`export` writes `NAME.mp3` (everything), `NAME-LAYER.mp3` and `NAME.json`:

```json
{ "bpm": 96.0, "bars": 32, "loop_start": 0.5, "loop_end": 80.5, "full": "boss_fight.mp3",
  "layers": [{ "name": "drums", "file": "boss_fight-drums.mp3" }] }
```

Every file holds the loop with half a second of its own music at each end. Start playback at `loop_start` and loop between the two points, which hides the gap MP3 decoders add:

```js
const source = ctx.createBufferSource();
Object.assign(source, { buffer, loop: true, loopStart: m.loop_start, loopEnd: m.loop_end });
source.connect(gain).connect(ctx.destination);
source.start(when, m.loop_start);
```

Start every layer with the same `when`, then fade its gain over about 1.6 s. Layers played together at full gain match the full mix. Don't play the full mix and the layers at once.
