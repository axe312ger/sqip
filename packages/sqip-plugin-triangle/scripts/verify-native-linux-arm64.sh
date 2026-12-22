#!/bin/sh
# Run after building SQIP, both plugins, and their vendor binaries.
set -eu

repo=$(CDPATH= cd -- "$(dirname -- "$0")/../../.." && pwd)
packs=$(mktemp -d)
trap 'rm -rf "$packs"' 0
cd "$repo"
# npm 10 in node:22-slim runs prepare for workspace packs despite --ignore-scripts.
npm pack --ignore-scripts --pack-destination "$packs" \
  -w sqip -w sqip-plugin-primitive -w sqip-plugin-triangle
cp __tests__/fixtures/beach.jpg "$packs/"
# Match the workspace dependency overrides without installing the workspace.
node -p 'JSON.stringify({ private: true, overrides: require("./package.json").overrides })' \
  > "$packs/package.json"

docker run --rm -i --platform linux/arm64 \
  --mount "type=bind,source=$packs,target=/artifacts,readonly" node:22-slim sh -eu <<'CONTAINER'
node -e "require('node:assert/strict').deepEqual([process.platform, process.arch], ['linux', 'arm64'])"

work=$(mktemp -d)
cd "$work"
cp /artifacts/package.json .
npm install --ignore-scripts --legacy-peer-deps --no-audit --no-fund /artifacts/*.tgz

cat > smoke.mjs <<'NODE'
import assert from 'node:assert/strict'
import { sqip } from 'sqip'

for (const name of ['primitive', 'triangle']) {
  const { content, metadata } = await sqip({
    input: '/artifacts/beach.jpg',
    plugins: [name === 'primitive'
      ? { name, options: { numberOfPrimitives: 1, mode: 1 } }
      : name]
  })
  const svg = content.toString()
  assert.equal(metadata.type, 'svg')
  assert.match(svg, /^<svg\b/)
  assert.match(svg, /<(path|polygon)\b/)
  assert.match(svg, /<\/svg>\s*$/)
  console.log(`${process.argv[2]} ${name}: generated SVG`)
}
NODE

for name in primitive triangle; do
  test -x "node_modules/sqip-plugin-$name/$name-binaries/$name-linux-arm64"
  if command -v "$name" >/dev/null 2>&1; then
    echo "Unexpected PATH executable before bundled smoke: $name" >&2
    exit 1
  fi
done
node smoke.mjs bundled

mkdir bin
for name in primitive triangle; do
  mv "node_modules/sqip-plugin-$name/$name-binaries/$name-linux-arm64" "bin/$name"
done
PATH="$work/bin:$PATH" node smoke.mjs PATH
CONTAINER
