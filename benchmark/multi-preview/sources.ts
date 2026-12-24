// One entry per generator source; expandSources turns it into the sqip
// families (run by --regenerate) and the generators the benchmark measures.
import type { Generator, PluginEntry, SqipFamily, Stage } from './types.ts'

/** A sqip chain: plugins before svgo, optional final svgo, and the stages to measure. */
export interface SqipSource {
  name: string
  /** Report label of the whole chain (default: plugin names joined with " + "). */
  label?: string
  width: number
  plugins: PluginEntry[]
  /** sqip-plugin-svgo options of the chain's last step; absent = no svgo. */
  svgo?: Record<string, unknown>
  /** raw → `<name>-raw` (first plugin alone), chain → `<name>`, q16 → `<name>-q16` (svgo with colorLevels: 16). */
  stages: Stage[]
}

/** Checked-in SVG fixtures: as-is, through sqip-plugin-svgo, or through it with colorLevels: 16. */
export interface FixtureSource {
  name: string
  label: string
  fixture: string
  /** chain → `<name>` (as-is), svgo → `<name>-svgo`, q16 → `<name>-svgo-q16`. */
  stages: ('chain' | 'svgo' | 'q16')[]
}

export type Source = SqipSource | FixtureSource

const SUFFIX = { raw: '-raw', chain: '', q16: '-q16' } as const

export function expandSources(sources: Source[]): {
  families: SqipFamily[]
  generators: Generator[]
} {
  const families: SqipFamily[] = []
  const generators: Generator[] = []
  for (const s of sources) {
    if ('fixture' in s) {
      for (const stage of s.stages) {
        if (stage === 'chain') {
          generators.push({
            name: s.name,
            label: s.label,
            source: { fixture: s.fixture },
            strategies: 'all'
          })
        } else {
          const q16 = stage === 'q16'
          generators.push({
            name: `${s.name}-svgo${q16 ? '-q16' : ''}`,
            label: `${s.label} + svgo${q16 ? '{colorLevels:16}' : ''}`,
            source: {
              fixture: s.fixture,
              svgo: q16 ? { colorLevels: 16 } : {}
            },
            strategies: 'core',
            visualReference: s.name
          })
        }
      }
      continue
    }
    if (s.stages.includes('q16') && !s.svgo)
      throw new Error(`${s.name}: q16 needs an svgo step`)
    families.push({
      name: s.name,
      width: s.width,
      plugins: s.plugins,
      svgo: s.svgo
    })
    const chain =
      s.label ??
      [...s.plugins.map((p) => p.name), ...(s.svgo ? ['svgo'] : [])].join(' + ')
    for (const stage of s.stages) {
      const label =
        stage === 'raw'
          ? `${s.plugins[0].name} alone`
          : stage === 'q16'
            ? [...s.plugins.map((p) => p.name), 'svgo{colorLevels:16}'].join(
                ' + '
              )
            : chain
      generators.push({
        name: s.name + SUFFIX[stage],
        label,
        source: { family: s.name, stage },
        strategies: stage === 'chain' ? 'all' : 'core',
        ...(stage === 'q16' ? { visualReference: s.name } : {})
      })
    }
  }
  const names = generators.map((g) => g.name)
  const dup = names.find((n, i) => names.indexOf(n) !== i)
  if (dup) throw new Error(`Duplicate generator name: ${dup}`)
  return { families, generators }
}
