import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    include: ['src/**/*.{test,spec}.{ts,tsx}', 'tests/**/*.{test,spec}.{ts,tsx}'],
    coverage: {
      reporter: ['text', 'json', 'html'],
      exclude: ['node_modules/', 'out/', 'dist/']
    },
    environmentMatchGlobs: [
      ['tests/main/**', 'node'],
      ['tests/renderer/**', 'jsdom'],
      ['src/main/**', 'node'],
      ['src/renderer/**', 'jsdom']
    ],
    setupFiles: ['./tests/renderer/setup.ts']
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src/renderer'),
      '@main': resolve(__dirname, 'src/main')
    }
  }
})
