#!/bin/sh
# builds what the showcase page downloads, into build/showcase. needs blood, ffmpeg and every recording.
set -eu
cd "$(dirname "$0")/.."

PATH="$PATH:$HOME/.blood/bin"
out=build/showcase
mkdir -p "$out"

blood build earworm.tool.main -o build/earworm
blood build showcase.pack.main -o build/pack
blood build showcase.render --cdylib --target wasm32-unknown-unknown -o "$out/render.wasm"

# the recordings each piece plays, for the browser to render from
build/pack build/packs
for wav in build/packs/*.wav; do
  piece=$(basename "$wav" .wav)
  ffmpeg -v error -y -i "$wav" -c:a libmp3lame -q:a 4 "$out/$piece.pack.mp3"
  cp "build/packs/$piece.json" "$out/$piece.pack.json"

  # the full mix, to play while the browser renders
  build/earworm export "$piece" --out build/export
  cp "build/export/$piece.mp3" "build/export/$piece.json" "$out/"
done
chmod -R a+r "$out"
