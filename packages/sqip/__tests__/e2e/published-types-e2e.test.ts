import { execFileSync } from 'child_process'
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync
} from 'fs'
import { tmpdir } from 'os'
import { join, resolve } from 'path'

// Packs every published library package like `npm publish` would and checks
// that consumers get its entry point and its TypeScript declarations.
// Run `npm run build` first. sqip-cli is left out: it only ships a CLI bin.

const ROOT = resolve(__dirname, '../../../..')
const PACKAGES = [
  'packages/sqip',
  'packages/sqip-plugin-blur',
  'packages/sqip-plugin-blurhash',
  'packages/sqip-plugin-data-uri',
  'packages/sqip-plugin-palette',
  'packages/sqip-plugin-pixels',
  'packages/sqip-plugin-potrace',
  'packages/sqip-plugin-primitive',
  'packages/sqip-plugin-shape-transform',
  'packages/sqip-plugin-shapes',
  'packages/sqip-plugin-svgo',
  'packages/sqip-plugin-triangle',
  'integrations/next-plugin-sqip',
  'integrations/sqip-webpack-loader',
  'integrations/vite-plugin-sqip'
]

interface PackResult {
  name: string
  filename: string
  files: { path: string }[]
}

// Outside the repo, so TypeScript cannot fall back to the workspace links
const tmp = mkdtempSync(join(tmpdir(), 'sqip-published-types-'))
afterAll(() => rmSync(tmp, { recursive: true, force: true }))

const packed = PACKAGES.map((dir) => {
  const cwd = join(ROOT, dir)
  const manifest = JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8'))
  const [result]: PackResult[] = JSON.parse(
    execFileSync(
      'npm',
      [
        'pack',
        '--json',
        '--ignore-scripts',
        // npm 10 runs prepare anyway, keep its output out of the JSON
        '--foreground-scripts=false',
        '--pack-destination',
        tmp
      ],
      { cwd, encoding: 'utf8' }
    )
  )
  return { dir, manifest, result }
})

describe('published packages', () => {
  test.each(packed)('$dir ships main and types', ({ manifest, result }) => {
    const files = result.files.map(({ path }) => path)
    const types = manifest.types ?? manifest.typings
    expect(types).toBeTruthy()
    expect(files).toContain(manifest.main)
    expect(files).toContain(types)
  })

  test('packed packages import under strict TypeScript', () => {
    const project = join(tmp, 'consumer')
    const names = packed.map(({ result }) => result.name)
    mkdirSync(join(project, 'node_modules'), { recursive: true })
    // Third party dependencies (sharp, webpack, vite, ...) come from the repo
    for (const entry of readdirSync(join(ROOT, 'node_modules'))) {
      if (entry.startsWith('.') || names.includes(entry)) continue
      symlinkSync(
        join(ROOT, 'node_modules', entry),
        join(project, 'node_modules', entry)
      )
    }
    for (const { result } of packed) {
      const dest = join(project, 'node_modules', result.name)
      mkdirSync(dest, { recursive: true })
      execFileSync('tar', [
        '-xzf',
        join(tmp, result.filename),
        '-C',
        dest,
        '--strip-components=1'
      ])
    }
    writeFileSync(
      join(project, 'index.ts'),
      packed
        .map(({ result }, i) => `import * as m${i} from '${result.name}'\n`)
        .join('') +
        `export const all = [${packed.map((_, i) => `m${i}`).join(', ')}]\n`
    )
    writeFileSync(
      join(project, 'package.json'),
      JSON.stringify({ type: 'module', private: true })
    )
    writeFileSync(
      join(project, 'tsconfig.json'),
      JSON.stringify({
        compilerOptions: {
          strict: true,
          noEmit: true,
          skipLibCheck: true,
          esModuleInterop: true,
          module: 'Node16',
          moduleResolution: 'Node16',
          target: 'ES2022'
        },
        files: ['index.ts']
      })
    )
    const tsc = join(ROOT, 'node_modules', 'typescript', 'bin', 'tsc')
    let output = ''
    try {
      execFileSync(process.execPath, [tsc, '-p', project], { encoding: 'utf8' })
    } catch (error) {
      output = (error as { stdout: string }).stdout
    }
    expect(output).toBe('')
    // Unpacks and type checks every package, slow on a busy machine
  }, 60_000)
})
