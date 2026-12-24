import { describe, test, expect } from 'vitest'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const fixtureDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  'fixtures/nextjs-app'
)
const next = path.join(fixtureDir, 'node_modules/.bin/next')
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1' }

async function ready(server: ReturnType<typeof spawn>): Promise<string> {
  const deadline = Date.now() + 60_000
  let output = ''
  const collect = (chunk: Buffer) => {
    output += chunk.toString()
    process.stdout.write(chunk)
  }
  server.stdout!.on('data', collect)
  server.stderr!.on('data', collect)
  while (Date.now() < deadline) {
    if (server.exitCode !== null || server.signalCode !== null)
      throw new Error(`Next exited: ${server.exitCode}\n${output}`)
    const url = output.match(/Local:\s+(http:\/\/[^\s]+)/)?.[1]
    if (url) {
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(Math.max(1, deadline - Date.now()))
        })
        if (response.ok) return url
      } catch {
        /* server starting */
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }
  throw new Error(`Next did not start within 60s\n${output}`)
}

describe('next-plugin-sqip Next.js integration', () => {
  test('SSR and optimized images across dev and production bundlers', async () => {
    execFileSync('npm', ['install', '--ignore-scripts'], {
      cwd: fixtureDir,
      env,
      timeout: 120_000,
      stdio: 'inherit'
    })
    execFileSync('npm', ['run', 'benchmark:prepare'], {
      cwd: fixtureDir,
      env,
      timeout: 120_000,
      stdio: 'inherit'
    })
    for (const mode of ['dev', 'build'] as const) {
      for (const bundler of ['turbopack', 'webpack'] as const) {
        if (mode === 'build')
          execFileSync(next, ['build', `--${bundler}`], {
            cwd: fixtureDir,
            env,
            timeout: 180_000,
            stdio: 'inherit'
          })
        const args = mode === 'dev' ? ['dev', `--${bundler}`] : ['start']
        const server = spawn(
          next,
          [...args, '--hostname', '127.0.0.1', '--port', '0'],
          { cwd: fixtureDir, env, stdio: ['ignore', 'pipe', 'pipe'] }
        )
        try {
          const url = await ready(server)
          const html = await (await fetch(url)).text()
          for (const id of ['static', 'public']) {
            const section = html.match(
              new RegExp(`<div id="${id}">([\\s\\S]*?)</div>`)
            )?.[1]
            expect(section, `${mode}/${bundler}/${id}`).toContain(
              'data:image/svg+xml'
            )
            expect(section).toContain('width="320"')
            expect(section).toContain('height="200"')
            const src = section
              ?.match(/src="([^"]+)"/)?.[1]
              .replaceAll('&amp;', '&')
            expect(src).toContain('/_next/image?')
            const parsed = new URL(src!, url)
            expect(parsed.searchParams.get('url')).toMatch(
              id === 'static'
                ? /^\/_next\/static\/media\/test\..*\.jpg$/
                : /^\/test\.jpg$/
            )
            expect(parsed.searchParams.get('w')).toBe('640')
            const image = await fetch(new URL(src!, url))
            expect(image.status).toBe(200)
            expect(image.headers.get('content-type')).toMatch(/^image\//)
            const metadata = await sharp(
              Buffer.from(await image.arrayBuffer())
            ).metadata()
            expect([metadata.width, metadata.height]).toEqual([640, 400])
          }
          if (process.env.PLAYWRIGHT_MODULE) {
            execFileSync(
              'node',
              ['browser-check.mjs', url, `${mode}-${bundler}`],
              { cwd: fixtureDir, env, timeout: 60_000, stdio: 'inherit' }
            )
          }
        } finally {
          server.kill('SIGTERM')
          if (server.exitCode === null && server.signalCode === null) {
            const timer = setTimeout(() => server.kill('SIGKILL'), 5000)
            try {
              await once(server, 'exit')
            } finally {
              clearTimeout(timer)
            }
          }
        }
      }
    }
  }, 900_000)
})
