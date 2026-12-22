import assert from 'node:assert/strict'
import { test } from 'node:test'

import { plan } from './affected.mjs'

const none = {
  lint: false,
  unit: false,
  unitFilters: [],
  e2e: false,
  integration: false
}
const everything = {
  lint: true,
  unit: true,
  unitFilters: ['unit'],
  e2e: true,
  integration: true
}

const run = (files, options) => {
  const { reason, ...result } = plan(files, options)
  assert.ok(reason)
  return result
}

test('runs everything outside of pull requests', () => {
  assert.deepEqual(run([], { all: true }), everything)
})

test('skips everything for documentation and the demo', () => {
  assert.deepEqual(
    run([
      'README.md',
      'packages/sqip-plugin-blur/README.md',
      'demo-app/src/pages/index.astro',
      'renovate.json'
    ]),
    none
  )
})

test('runs everything when the core changes', () => {
  assert.deepEqual(run(['packages/sqip/src/sqip.ts']), everything)
})

test('runs everything for dependencies, config, fixtures and ci', () => {
  for (const file of [
    'package-lock.json',
    'package.json',
    'vitest.config.ts',
    'tsconfig.json',
    '__tests__/fixtures/beach.jpg',
    '.github/workflows/ci.yml',
    'some-new-file.ts'
  ]) {
    assert.deepEqual(run([file]), everything, file)
  }
})

test('plugin of the default chain', () => {
  assert.deepEqual(run(['packages/sqip-plugin-blur/src/sqip-plugin-blur.ts']), {
    lint: true,
    unit: true,
    unitFilters: ['packages/sqip-plugin-blur/__tests__/unit'],
    e2e: true,
    integration: true
  })
})

test('plugin outside of the default chain', () => {
  assert.deepEqual(
    run(['packages/sqip-plugin-pixels/src/sqip-plugin-pixels.ts']),
    {
      lint: true,
      unit: true,
      unitFilters: ['packages/sqip-plugin-pixels/__tests__/unit'],
      e2e: true,
      integration: false
    }
  )
})

test('tests of a package do not need linting', () => {
  assert.deepEqual(
    run(['packages/sqip-cli/__tests__/unit/sqip-cli.test.ts', 'README.md']),
    {
      lint: false,
      unit: true,
      unitFilters: ['packages/sqip-cli/__tests__/unit'],
      e2e: true,
      integration: false
    }
  )
})

test('bundler integration', () => {
  assert.deepEqual(run(['integrations/sqip-loader/src/index.ts']), {
    lint: true,
    unit: true,
    unitFilters: ['integrations/sqip-loader/__tests__/unit'],
    e2e: false,
    integration: true
  })
})

test('integration tests only', () => {
  assert.deepEqual(
    run(['integrations/__tests__/fixtures/astro-app/package.json']),
    { ...none, integration: true }
  )
})

test('several packages', () => {
  assert.deepEqual(
    run([
      'packages/sqip-plugin-potrace/src/sqip-plugin-potrace.ts',
      'packages/sqip-plugin-blurhash/package.json',
      'integrations/vite-plugin-sqip/src/index.ts'
    ]),
    {
      lint: true,
      unit: true,
      unitFilters: [
        'integrations/vite-plugin-sqip/__tests__/unit',
        'packages/sqip-plugin-blurhash/__tests__/unit',
        'packages/sqip-plugin-potrace/__tests__/unit'
      ],
      e2e: true,
      integration: true
    }
  )
})
