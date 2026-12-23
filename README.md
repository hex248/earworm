> This tool was created entirely with Claude Opus 5.6 and has not been reviewed by a human.

<img src="showcase/web/public/favicon.png" width="128" alt="A pink clay worm's head, wearing headphones" />

# [earworm](https://earworm.oliverbryan.com)

Compose looping music for games and sites as code. Built for agents, easy for humans to tweak.

A piece is a [Blood](https://github.com/anomalyco/blood) file. Its tunes, chords and drum patterns are short text at the top, and how they're played sits below. earworm performs it with a recorded orchestra and a few synths, and renders a seamless loop split into layers.

```blood
priv const TIME: earworm.Time = earworm.Time { bpm: 84.0, bars: 4 }
priv const HARMONY: str = "Gmaj7 | A/G | F#m7 | Bm7"
priv const MELODY: str = "F#5:1.5 E5:.5 D5:1 B4:1 | C#5:1.5 D5:.5 E5:2 | A5:1.5 F#5:.5 E5:1 C#5:1 | D5:3 -:1"

priv fn lead(melody: Vec<earworm.Note>) -> earworm.Part {
    let part = earworm.Part.new("lead", TIME, reverb: 0.38, lufs: -21.0)
    part.sing(.Flute, melody, pan: -0.15)
    part
}
```

```sh
earworm new night_market         # start a piece in pieces/night_market
earworm info night_market        # check the notation and measure the tunes
earworm render night_market      # out/night_market.wav, and a WAV per layer
earworm analysis out/*.wav       # loudness, balance, clicks and the loop join
earworm export night_market      # loop-safe MP3s and a manifest of loop points
```

## Install

earworm needs [Blood](https://github.com/anomalyco/blood#get-started), and ffmpeg if you want MP3s. Blood runs on macOS and Linux.

```sh
git clone https://github.com/hex248/earworm && cd earworm
./install.sh
earworm samples quarry   # downloads the recordings this piece plays
earworm render quarry
```

`earworm samples` alone downloads every recording, about 700 MB.

Run `earworm` from this folder, with `blood` on your PATH. Pieces live in `pieces/`.

## For agents

Give your agent [`skills/earworm/SKILL.md`](skills/earworm/SKILL.md). It covers the workflow, the notation, every instrument, how to compose something good, and how to read the measurements.

## What it does

- **Checks before it plays:** a bar that doesn't add up, an unknown chord or an unreachable note is an error that names the bar.
- **Measures tunes:** range, notes in key, chord tones on the beat, steps and leaps, repeated bars and the loop join.
- **Leads voices smoothly:** write chord symbols, and the inner voices move as little as possible.
- **Sounds played:** loose timing, phrases that swell, joined notes and a shared hall. The same seed always gives the same performance.
- **Loops without a seam:** the reverb's tail is folded onto the start.
- **Exports layers:** fade them in as a scene builds. Together they match the full mix.

## Showcase

[`showcase/`](showcase) is the source of [earworm.oliverbryan.com](https://earworm.oliverbryan.com), where a clay worm plays the pieces, rendered in your browser by the same Blood engine. You can fade each layer and change the tempo, key and room.

```sh
showcase/fetch.sh        # download the built music, or make it with showcase/build.sh
cd showcase/web
bun install && bun run dev
```

## Credits

- The orchestra is [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios, released under CC0. earworm downloads it and doesn't include it.
- The guitar, choir, bass, braam, kick and hats build on synths from Blood's `audio` package.

MIT licensed.
