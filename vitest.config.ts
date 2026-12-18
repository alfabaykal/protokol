import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/{worker,shared,client}/**/*.test.ts'],
    environment: 'node',
  },
})
