import { constants } from 'node:fs'
import { access, stat } from 'node:fs/promises'
import { relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { VariantConfig } from '../src/data/variants.js'

const app = fileURLToPath(new URL('../', import.meta.url))
const root = resolve(app, '..')
const logo = 'hashbite-consent-manager-logo.png'

function customShapePath(plugin: NonNullable<VariantConfig['sqipConfig']>['plugins'][number]) {
  if (typeof plugin === 'string' || plugin.name !== 'shapes' || plugin.options.shape !== 'custom') return
  const { path } = plugin.options
  if (typeof path === 'string' && path.trim()) return resolve(app, path)
  throw new Error('Configured custom shapes plugin requires a path')
}

export function resolveVariantPlugins(config: NonNullable<VariantConfig['sqipConfig']>) {
  return config.plugins.map(plugin => {
    if (typeof plugin === 'string') return plugin
    const path = customShapePath(plugin)
    return path ? { ...plugin, options: { ...plugin.options, path } } : plugin
  })
}

export async function preflightBenchmarkSources(
  originals: string[],
  selected: VariantConfig[],
  originalDir = resolve(root, 'demo/public/original'),
) {
  const required = new Map(originals.map(name => [resolve(originalDir, name), name === logo
    ? 'Place the original PNG here before running the full benchmark. It is git-ignored; do not commit it or use the processed reference as a substitute.'
    : 'Restore the original image here.']))
  for (const variant of selected) {
    for (const plugin of variant.sqipConfig?.plugins ?? []) {
      const path = customShapePath(plugin)
      if (path) required.set(path, 'Restore the configured custom shape here.')
    }
  }
  const problems = await Promise.all([...required].map(async ([path, hint]) => {
    try {
      await access(path, constants.R_OK)
      const info = await stat(path)
      if (info.isFile() && info.size > 0) return
    } catch {
      // Report all missing or unreadable source files together.
    }
    return `- ${relative(root, path)}: missing, unreadable, or empty. ${hint}`
  }))
  const failures = problems.filter(Boolean)
  if (failures.length) throw new Error(`Benchmark preflight failed before sampling:\n${failures.join('\n')}`)
}
