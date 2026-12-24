// Run from the repo with `node demo-app/scripts/generate-loading-optimized.mjs`
// after generate-loading.mjs. Stored, so that building the demo needs no built packages.
import { readFile, writeFile } from 'node:fs/promises'
import { groupPreviews } from 'sqip'
import SvgoPlugin from 'sqip-plugin-svgo'

const generated = new URL('../generated/', import.meta.url)
const data = JSON.parse(await readFile(new URL('loading.json', generated), 'utf8'))
const svgo = new SvgoPlugin({
  pluginOptions: { colorLevels: 16 },
  options: {},
  sqipConfig: { input: '-', plugins: [] },
})

// The same previews as on the default page, so the byte counts compare like with like.
const optimize = (entries) => {
  const { css, classNames } = groupPreviews(entries.map(({ previews: [uri] }) =>
    svgo.apply(Buffer.from(decodeURIComponent(uri.slice(uri.indexOf(',') + 1))))
  ))
  return { css, classNames }
}
await writeFile(
  new URL('loading-optimized.json', generated),
  JSON.stringify({ photos: optimize(data.photos), crops: optimize(data.crops) }) + '\n'
)
