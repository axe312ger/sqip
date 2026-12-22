import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    include: ['integrations/__tests__/**/*.integration.test.ts'],
    testTimeout: 120_000,
    hookTimeout: 120_000,
    // The fixture apps are built one after another
    pool: 'forks',
    fileParallelism: false
  }
})
