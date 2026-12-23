#!/bin/sh
# builds the earworm command and links it into ~/.local/bin (or $EARWORM_BIN).
set -eu
cd "$(dirname "$0")"

PATH="$PATH:$HOME/.blood/bin"
bin="${EARWORM_BIN:-$HOME/.local/bin}"

if ! command -v blood >/dev/null; then
  echo "earworm needs Blood. Install it from https://github.com/anomalyco/blood, then run this again." >&2
  exit 1
fi

mkdir -p build "$bin"
blood build earworm.tool.main -o build/earworm
ln -sf "$PWD/build/earworm" "$bin/earworm"
echo "linked $bin/earworm"

case ":$PATH:" in
  *":$bin:"*) ;;
  *) echo "add $bin to your PATH to use it" ;;
esac
command -v ffmpeg >/dev/null || echo "install ffmpeg if you want to export MP3s"
echo "next: earworm samples   (downloads the orchestra, about 400 MB)"
