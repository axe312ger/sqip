import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    globals: true,
    // The generators are CPU heavy, 5 seconds is too short on a busy machine
    testTimeout: 60_000,
    include: [
      'packages/**/__tests__/**/*.test.ts',
      'integrations/**/__tests__/**/*.test.ts',
      'benchmark/**/__tests__/**/*.test.ts'
    ],
    // node_modules of the integration fixtures link back to our packages
    exclude: ['**/node_modules/**', '**/*.integration.test.ts'],
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts', 'integrations/*/src/**/*.ts'],
      exclude: ['packages/*/dist/**', 'integrations/*/dist/**', '**/wrapper.ts']
    },
    typecheck: {
      tsconfig: './tsconfig.json'
    }
  }
})
