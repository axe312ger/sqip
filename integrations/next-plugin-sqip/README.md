# next-plugin-sqip

An early version of SQIP image placeholders for Next.js App Router. `withSqip`
generates a small SVG at compile time for each `?sqip` image import. Next Image
still loads and optimizes the real image and removes the placeholder when it
loads. Ordinary image imports are unchanged.

Tested with Next.js 16.5.3 (Turbopack and webpack, dev and production). Requires
Node.js 22.22.0 or newer.

## Setup

```sh
npm install next-plugin-sqip@beta
```

Wrap your existing `NextConfig`
object in `next.config.mjs`:

```js
import { withSqip } from 'next-plugin-sqip'

export default withSqip({
  // Keep your existing Next.js settings here.
})
```

## Options

Pass options as the second argument: `withSqip(nextConfig, { width: 96 })`.

| Option    | Default                                                                   | Description                                                                              |
| --------- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `width`   | `300`                                                                     | Width in pixels used to generate the preview                                             |
| `plugins` | The sqip default: 8 blurred shapes (`shapes`, `blur`, `svgo`, `data-uri`) | [SQIP plugins](https://github.com/axe312ger/sqip#plugins) to run, ending with `data-uri` |

For another look, install its SQIP plugin and list the whole chain:

```js
export default withSqip(nextConfig, {
  plugins: ['shapes', 'svgo', 'data-uri']
})
```

`data-uri` gets `encodeQuotes: true` unless you set it. Next.js sends every preview twice, and this way both copies compress as one.

Plugin options must be plain values, because Turbopack passes them on as JSON.

## TypeScript

Add a file such as `sqip-env.d.ts` to your app (not to Next's
generated `next-env.d.ts`):

```ts
/// <reference types="next-plugin-sqip/types" />
```

## Static imports

Use the ordinary import as `src` and the `?sqip` import as the placeholder.
Next Image gets the intrinsic dimensions from the ordinary import, so the
placeholder and loaded image reserve the same space.

```tsx
import Image from 'next/image'
import photo from './photo.jpg'
import preview from './photo.jpg?sqip'

export default function Page() {
  return (
    <Image
      src={photo}
      alt="Mountain trail"
      placeholder={preview.metadata.dataURI}
    />
  )
}
```

## Images in `public/`

Use the public URL as `src` and import the same local file with `?sqip`.
This example is `app/page.tsx`, with `app/` and `public/` at the project root.

```tsx
import Image from 'next/image'
import preview from '../public/photo.jpg?sqip'

export default function Page() {
  return (
    <Image
      src="/photo.jpg"
      alt="Mountain trail"
      width={1024}
      height={640}
      placeholder={preview.metadata.dataURI}
    />
  )
}
```

Set `width` and `height` to the real image dimensions. Use the SVG data URI
as `placeholder` directly; `placeholder="blur"` would wrap it in another SVG.

## Troubleshooting

- Use a local `.jpg`, `.jpeg`, `.png`, `.gif`, or `.webp` source with `?sqip`.
  A URL string alone does not generate a preview; it needs the companion import.
- If a custom image rule also processes `?sqip` imports, exclude that query
  from the other rule so only SQIP handles those imports.
- If generation fails, check the image path and file format in the loader error.
  If TypeScript cannot find the import, check that `sqip-env.d.ts` is included
  by your app's `tsconfig.json`.

## Page size

Previews are part of the page's HTML. A shared stylesheet saved only 171 bytes
with gzip on a page showing one image ten times, so this plugin keeps the simpler
setup. See the [measurements](https://github.com/axe312ger/sqip/blob/master/integrations/__tests__/fixtures/nextjs-app/benchmark/README.md).
