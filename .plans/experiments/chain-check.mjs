import { readFile } from 'node:fs/promises'
import { sqip } from '../../packages/sqip/dist/sqip.js'
const input = await readFile('__tests__/fixtures/beach.jpg')
for (const options of [{}, { shape: 'custom', path: 'M.5 0 1 1 0 1z' }]) {
  const r = await sqip({ input, outputFileName: 'x', plugins: [{ name: 'shapes', options }, 'svgo', 'data-uri'] })
  console.log(r.content.toString().slice(0, 600)); console.log(Object.keys(r.metadata).join(','), r.metadata.dataURI.length)
}
