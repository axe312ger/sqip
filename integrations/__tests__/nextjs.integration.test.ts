import { describe, test, expect, beforeAll } from 'vitest'
import { execSync } from 'child_process'
import path from 'path'
import { fileURLToPath } from 'url'
import fs from 'fs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const fixtureDir = path.resolve(__dirname, 'fixtures/nextjs-app')
const buildDir = path.join(fixtureDir, '.next')

describe('sqip-webpack-loader Next.js integration', () => {
  beforeAll(() => {
    // Clean previous build artifacts
    fs.rmSync(buildDir, { recursive: true, force: true })

    // Install dependencies for the fixture app
    execSync('npm install', {
      cwd: fixtureDir,
      stdio: 'pipe',
      timeout: 120_000
    })

    // Run the build once for all tests
    execSync('npm run build', {
      cwd: fixtureDir,
      stdio: 'pipe',
      timeout: 120_000,
      env: { ...process.env, NODE_ENV: 'production' }
    })
  })

  test('next build succeeds with sqip-webpack-loader', () => {
    expect(fs.existsSync(buildDir)).toBe(true)
  })

  test('build output contains sqip placeholder data', () => {
    const html = fs.readFileSync(
      path.join(buildDir, 'server/app/index.html'),
      'utf8'
    )
    // Benchmark routes generate previews outside the loader; only check the smoke page.
    const pre = html.match(/<pre id="sqip-data">([^<]*)<\/pre>/)?.[1]
    expect(pre).toContain('&quot;dataURI&quot;:&quot;data:image/svg+xml')
  })
})
