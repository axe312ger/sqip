// Decides which CI jobs need to run for a set of changed files.
//
// Usage: node .github/scripts/affected.mjs [--all] < list-of-changed-files
//
// Writes the plan to $GITHUB_OUTPUT and a summary to $GITHUB_STEP_SUMMARY.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

// Changes to these files never affect the result of a test.
const IGNORED = [
  /\.md$/,
  /^LICENSE/,
  /^\.gitignore$/,
  /^\.husky\//,
  /^\.circleci\//,
  /^renovate\.json$/,
  // Legacy demo and the demo app are built and deployed by Vercel
  /^demo\//,
  /^demo-app\//
]

const CORE = 'packages/sqip'

function readJSON(file) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, file), 'utf8'))
}

// Workspace directories, e.g. packages/sqip-plugin-blur
function listWorkspaces() {
  return ['packages', 'integrations'].flatMap((group) =>
    fs
      .readdirSync(path.join(ROOT, group), { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isDirectory() &&
          fs.existsSync(path.join(ROOT, group, entry.name, 'package.json'))
      )
      .map((entry) => `${group}/${entry.name}`)
  )
}

// Plugins of the default chain. The bundler integrations run them for real.
function listDefaultPlugins() {
  const { dependencies, devDependencies, peerDependencies } = readJSON(
    `${CORE}/package.json`
  )
  return Object.keys({
    ...dependencies,
    ...devDependencies,
    ...peerDependencies
  })
    .filter((name) => name.startsWith('sqip-plugin-'))
    .map((name) => `packages/${name}`)
}

export function plan(
  files,
  {
    all = false,
    workspaces = listWorkspaces(),
    defaultPlugins = listDefaultPlugins()
  } = {}
) {
  const everything = (reason) => ({
    reason,
    lint: true,
    unit: true,
    unitFilters: ['unit'],
    e2e: true,
    integration: true
  })

  if (all) {
    return everything('Not a pull request, running everything')
  }

  const relevant = files.filter(
    (file) => !IGNORED.some((pattern) => pattern.test(file))
  )

  if (!relevant.length) {
    return {
      reason: 'Only documentation or files without tests changed',
      lint: false,
      unit: false,
      unitFilters: [],
      e2e: false,
      integration: false
    }
  }

  const touched = new Set()
  for (const file of relevant) {
    const workspace = workspaces.find((dir) => file.startsWith(`${dir}/`))

    if (workspace) {
      touched.add(workspace)
      continue
    }
    if (file.startsWith('integrations/__tests__/')) {
      touched.add('integrations/__tests__')
      continue
    }
    // Dependencies, configuration, fixtures, CI itself or anything unknown
    return everything(`\`${file}\` affects the whole repository`)
  }

  // Every plugin, the cli and the integrations build on top of the core
  if (touched.has(CORE)) {
    return everything(`\`${CORE}\` is used by every other package`)
  }

  const dirs = [...touched].sort()
  const packages = dirs.filter((dir) => dir.startsWith('packages/'))
  const tested = dirs.filter((dir) => dir !== 'integrations/__tests__')

  return {
    reason: `Changed: ${dirs.map((dir) => `\`${dir}\``).join(', ')}`,
    lint: relevant.some((file) => /^[^/]+\/[^/]+\/src\//.test(file)),
    unit: tested.length > 0,
    unitFilters: tested.map((dir) => `${dir}/__tests__/unit`),
    // The e2e tests run the cli and the node api with the real plugins
    e2e: packages.length > 0,
    integration:
      dirs.some((dir) => dir.startsWith('integrations/')) ||
      packages.some((dir) => defaultPlugins.includes(dir))
  }
}

function main() {
  const all = process.argv.includes('--all')
  const files = all
    ? []
    : fs.readFileSync(0, 'utf8').split('\n').filter(Boolean)
  const result = plan(files, { all })

  const outputs = {
    lint: result.lint,
    unit: result.unit,
    'unit-filters': result.unitFilters.join(' '),
    e2e: result.e2e,
    integration: result.integration
  }
  const lines = Object.entries(outputs).map(([key, value]) => `${key}=${value}`)

  const summary = [
    '### CI plan',
    '',
    result.reason,
    '',
    '| Job | Runs |',
    '| --- | --- |',
    `| Lint | ${result.lint ? 'yes' : 'skipped'} |`,
    `| Unit tests | ${result.unit ? `\`${outputs['unit-filters']}\`` : 'skipped'} |`,
    `| E2E tests | ${result.e2e ? 'yes' : 'skipped'} |`,
    `| Integration tests | ${result.integration ? 'yes' : 'skipped'} |`,
    ''
  ].join('\n')

  console.log(result.reason)
  console.log(lines.join('\n'))

  if (process.env.GITHUB_OUTPUT) {
    fs.appendFileSync(process.env.GITHUB_OUTPUT, lines.join('\n') + '\n')
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, summary)
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main()
}
