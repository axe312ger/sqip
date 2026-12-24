# Next production placeholder payloads

**Alpha recommendation: keep the thin `withSqip` / `?sqip` wrapper with native
`placeholder={metadata.dataURI}`.** For ten copies, linked CSS saved 13,920
raw bytes, but only 171 gzip bytes or 70 Brotli bytes on a cold document, with
an additional stylesheet request. At one copy the cold compressed difference
was 6 gzip bytes or 21 Brotli bytes. Standalone RSC was smaller with linked CSS
when that stylesheet was already cached; charging for a cold stylesheet made
navigation larger at both counts (e.g. 1,732 vs. 1,608 Brotli bytes at ten).
This fixture doesn't justify a second API by default. `groupPreviews` is on the
pinned local base, not on the published `sqip` release; shipping a CSS mode that
uses it would first require a published `sqip` version exposing the helper.
The wrapper recommendation needs no such export.

## Reproduce

From the repository root, using Node 24.18.0 / npm 11.16.0:

```sh
npm install
npm run build
cd integrations/__tests__/fixtures/nextjs-app
npm install
NEXT_TELEMETRY_DISABLED=1 npm run build
NEXT_TELEMETRY_DISABLED=1 ./node_modules/.bin/next start --hostname 127.0.0.1 --port 3100
```

In another shell from the repository root (stop `next start` after measuring):

```sh
cd integrations/__tests__/fixtures/nextjs-app
node benchmark/measure.mjs http://127.0.0.1:3100
```

The fixture build runs `npm run benchmark:prepare` before `next build --webpack`.
If invoking `next build` directly, run that preparation command first. The
benchmark routes use no `?sqip` imports; fixture `/` exercises `withSqip`, static and public `next/image` sources,
and the direct SVG placeholder, runnable from the root with
`NEXT_TELEMETRY_DISABLED=1 npm run test:integration -- integrations/__tests__/nextjs.integration.test.ts`.

The integration test runs dev and build/start serially with both Turbopack and
webpack. HTTP assertions run by default; opt into the browser hold/decode and
layout checks using an existing Playwright installation, for example:

```sh
PLAYWRIGHT_MODULE=/absolute/path/to/playwright NEXT_TELEMETRY_DISABLED=1 npm run test:integration -- integrations/__tests__/nextjs.integration.test.ts
```

Browser screenshots are written under the system temporary directory in
`sqip-next-browser`. Browser binaries are not installed by this fixture.

## What was measured

Next 16.5.3 (webpack), React/React DOM 19.3.1, Darwin arm64. All routes render
1 or 10 copies of the same optimized `next/image`, from the existing
`public/test.jpg`, with identical dimensions and no image priority. Preparation
runs local `sqip` on that JPEG at width 128 with four seeded shapes (`seed: 1`),
`blur`, `svgo` and `data-uri`. The measured 489-byte SVG has SHA-256
`f9e69dbb939457ed993c09fed680334e8dee5405ff0ed8aadc9749caeabd3bdc`.

- **Inline:** direct `placeholder={metadata.dataURI}` (mini SVG encoding).
- **Blur:** `placeholder="blur"` and `blurDataURL` with the same SVG in base64.
  Next adds an SVG filter wrapper; this is a secondary comparison, not the
  baseline for the alpha recommendation.
- **Linked:** the same SVG through the local workspace `groupPreviews`, passed
  ten copies; the linked route imports the resulting CSS and uses its classes.
  The measurement asserts one preview background rule, decodes its URL to the
  original SVG bytes, and asserts no SVG data URI in HTML, inline Flight or RSC.

Bytes below are **raw / gzip level 6 / Brotli quality 5**. The script downloads
identity bodies over localhost HTTP and compresses each body separately with
Node zlib; these are payload sizes, not a server/CDN compression claim. Inline
Flight is the substring of Next's Flight `<script>` elements (tags included),
sized on its own for comparison but **already counted in HTML**. Standalone
Flight is a separate `RSC: 1` request returning `text/x-component`. A cold
navigation would add only uncached linked CSS to RSC, not HTML or inline Flight.
JS chunks, image bodies, HTTP headers and request timings are not counted.
Compressed sizes can move slightly between builds even with the same SVG (e.g.
Next build IDs). This is one repeated image, not a corpus or a visual test.

| Arm / count |                HTML | Inline Flight subset |      Standalone RSC |      Linked CSS |     Cold HTML + CSS |
| ----------- | ------------------: | -------------------: | ------------------: | --------------: | ------------------: |
| Inline / 1  |  7933 / 2410 / 2193 |   5741 / 1772 / 1640 |  4734 / 1670 / 1541 |       0 / 0 / 0 |  7933 / 2410 / 2193 |
| Inline / 10 | 25452 / 2654 / 2295 |  12100 / 1897 / 1717 | 10797 / 1785 / 1608 |       0 / 0 / 0 | 25452 / 2654 / 2295 |
| Blur / 1    |  8709 / 2745 / 2528 |   5870 / 1953 / 1848 |  4859 / 1847 / 1739 |       0 / 0 / 0 |  8709 / 2745 / 2528 |
| Blur / 10   | 33297 / 3083 / 2636 |  13457 / 2101 / 1927 | 12111 / 1986 / 1814 |       0 / 0 / 0 | 33297 / 3083 / 2636 |
| Linked / 1  |  6772 / 2006 / 1809 |   5418 / 1561 / 1445 |  4380 / 1457 / 1337 | 789 / 398 / 363 |  7561 / 2404 / 2172 |
| Linked / 10 | 10743 / 2085 / 1862 |   6608 / 1604 / 1482 |  5372 / 1498 / 1369 | 789 / 398 / 363 | 11532 / 2483 / 2225 |
