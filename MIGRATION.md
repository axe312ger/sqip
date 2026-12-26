# Migration

## Migrating from v0 to v1

Most important notes:

- **Node.js >= 22.22 is now required** (v0 supported Node.js >= 8)
- The API is now async — `sqip()` returns a Promise
- The `filename` option has been renamed to `input` (supports files, globs, and Buffers)
- The new plugin-based system requires a different configuration — pass `plugins` array instead of flat options
- The result SVG is now a Buffer available as `result.content` (was `result.final_svg`)
- All other metadata is now available within `result.metadata` (includes `originalWidth`, `originalHeight`, `palette`, `type`, `dataURI`, etc.)
- Default plugins: `shapes` → `blur` → `svgo` → `data-uri`. They look a bit different from v0. For the look of v0 see below.
- `npm install sqip` also installs the default plugins (Yarn does not install peer dependencies, add them yourself: `sqip-plugin-shapes sqip-plugin-blur sqip-plugin-svgo sqip-plugin-data-uri`)

**Keep the previews of v0** (and of v1 before `1.0.0-beta.7`): run `npm install sqip-plugin-primitive` and pass the plugins:

```js
await sqip({
  input: 'photo.jpg',
  plugins: [
    { name: 'primitive', options: { numberOfPrimitives: 8, mode: 0 } },
    'blur',
    'svgo',
    'data-uri'
  ]
})
```

On the command line, install it next to the CLI: `npm install -g sqip-plugin-primitive`, then `sqip -i photo.jpg -p primitive -p blur -p svgo`

**old API**:

```js
;(async () => {
  const absolutePath = '/foo/bar/baz.jpg'

  const result = await new Promise((resolve, reject) => {
    try {
      const result = sqip({
        filename: absolutePath
        // other options
      })
      resolve(result)
    } catch (error) {
      reject(error)
    }
  })

  // Content
  console.log(result.final_svg)

  // Metadata
  console.log(result.width)
  console.log(result.height)
  console.log(result.type)
})()
```

**new API**:

```js
;(async () => {
  const absolutePath = '/foo/bar/baz.jpg'

  const result = await sqip({
    input: absolutePath
    // other options like output or plugin config
  })

  // Content (as buffer!)
  console.log(result.content)

  // Metadata
  console.log(result.metadata)
})()
```
