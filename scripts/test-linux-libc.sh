#!/bin/sh
# Run on Linux x64 with glibc and a populated Bun cache.
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp package.json bun.lock bunfig.toml "$tmp"
cd "$tmp"
bun install --frozen-lockfile --ignore-scripts --offline
for package in @tailwindcss/oxide lightningcss @voidzero-dev/vite-plus @oxfmt/binding; do
    test -d "node_modules/$package-linux-x64-gnu"
    test ! -d "node_modules/$package-linux-x64-musl"
done
test -d node_modules/@tsrs/linux-x64-gnu
test ! -d node_modules/@tsrs/linux-x64-musl
