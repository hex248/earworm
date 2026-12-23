#!/bin/sh
# downloads what build.sh makes, for hosts that don't have blood or the recordings.
# after changing a piece or the engine: run build.sh, attach a tar of build/showcase to a new release, and
# update these two lines.
set -eu
release=showcase-1
sum=fead8e2c0e57956b4581034873efe86f9de4a63a0057f5d46d0a178bcb2101d3

cd "$(dirname "$0")/.."
mkdir -p build/showcase
curl -fsSL --retry 3 -o build/pieces.tar.gz "https://github.com/hex248/earworm/releases/download/$release/pieces.tar.gz"
echo "$sum  build/pieces.tar.gz" | sha256sum -c -
tar -xzf build/pieces.tar.gz -C build/showcase
